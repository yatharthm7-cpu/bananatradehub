// Shared queries and business helpers used by the route modules.
const { fail } = require('./http');

const LISTING_LIMIT = 9;

const allListings = `SELECT l.*, u.ign AS seller, p.details, p.review_note FROM listings l
  JOIN users u ON u.id=l.seller_id LEFT JOIN listing_proofs p ON p.listing_id=l.id`;
const publicListings = allListings + " WHERE l.status='open' AND u.suspended=0 AND p.listing_id IS NOT NULL";
const allTrades = `SELECT t.*,l.item,l.quantity,l.wants,l.seller_id,s.ign AS seller,b.ign AS buyer,
  d.status AS dispute_status,d.decision AS dispute_decision,
  COALESCE(p.terms,t.offer) AS current_offer, COALESCE(p.version,0) AS version,
  COALESCE(p.author,t.buyer_id) AS proposer
  FROM trades t JOIN listings l ON l.id=t.listing_id JOIN users s ON s.id=l.seller_id JOIN users b ON b.id=t.buyer_id
  LEFT JOIN disputes d ON d.trade_id=t.id
  LEFT JOIN trade_proposals p ON p.trade_id=t.id AND p.version=(SELECT MAX(version) FROM trade_proposals WHERE trade_id=t.id)`;
// Trades whose reservation must be preserved for staff review.
const heldTrades = `SELECT t.id FROM trades t LEFT JOIN disputes d ON d.trade_id=t.id
  WHERE d.status='open' OR (t.status='accepted' AND (t.buyer_done=1 OR t.seller_done=1))`;

const PERMANENT_DISCORD_STATUSES = new Set([400, 401, 403, 404]);

function createServices({ db, sendTradeMessage, postListing, background }) {
  const slotsUsed = async id => (await db.prepare(`SELECT count(*) AS used FROM listings l LEFT JOIN listing_proofs p ON p.listing_id=l.id
    WHERE l.seller_id=? AND (l.status='reserved' OR (l.status IN ('review','open') AND p.listing_id IS NOT NULL))`).get(id)).used;

  async function requireSlot(id) {
    if ((await slotsUsed(id)) >= LISTING_LIMIT) fail(409, 'All 9 listing slots are occupied. Withdraw an open or pending listing to free a slot.');
  }

  const event = async (tradeId, user, label) => {
    await db.prepare('INSERT INTO trade_events(trade_id,actor,label) VALUES(?,?,?)').run(tradeId, user.id, label);
    await db.prepare('UPDATE trades SET updated_at=unixepoch() WHERE id=?').run(tradeId);
  };
  const audit = (user, action, target) => db.prepare('INSERT INTO audit(actor,action,target) VALUES(?,?,?)').run(user.id, action, target);

  async function hideListing(id, status = 'hidden') {
    await db.prepare('UPDATE listings SET status=? WHERE id=?').run(status, id);
    await db.prepare("UPDATE trades SET status='cancelled', updated_at=unixepoch() WHERE listing_id=? AND status IN ('pending','accepted')").run(id);
  }

  /**
   * Transactionally write an in-app notification and, if opted in, a durable DM outbox job.
   * Uses INSERT OR IGNORE on unique event_key so retries/double-clicks never create duplicates.
   */
  async function pushNotification({ userId, eventKey, kind, title, body, href, tradeId = null, dmMessage = null }) {
    await db.prepare(`INSERT OR IGNORE INTO notifications(user_id,event_key,kind,title,body,href) VALUES(?,?,?,?,?,?)`)
      .run(userId, eventKey, kind, title, body, href);

    if (dmMessage && sendTradeMessage) {
      const target = await db.prepare(`SELECT l.discord_id FROM users u
        JOIN discord_links l ON l.user_id=u.id
        JOIN trade_notification_preferences p ON p.user_id=u.id
        WHERE u.id=? AND u.suspended=0`).get(userId);
      if (target?.discord_id) {
        await db.prepare(`INSERT OR IGNORE INTO dm_outbox(event_key,user_id,discord_id,trade_id,message) VALUES(?,?,?,?,?)`)
          .run(eventKey, userId, target.discord_id, tradeId, dmMessage);
      }
    }
  }

  /** Notify the other trade participant(s) transactionally. */
  async function notifyTradeParticipants(tradeId, actorId, { eventKeySuffix, kind, title, body, dmMessage }) {
    const row = await db.prepare(`SELECT t.buyer_id, l.seller_id FROM trades t JOIN listings l ON l.id=t.listing_id WHERE t.id=?`).get(tradeId);
    if (!row) return;
    const recipients = [row.buyer_id, row.seller_id].filter(id => id !== actorId);
    for (const recipientId of recipients) {
      await pushNotification({
        userId: recipientId,
        eventKey: `trade:${tradeId}:${eventKeySuffix}:u:${recipientId}`,
        kind,
        title,
        body,
        href: `/trade/${tradeId}`,
        tradeId,
        dmMessage: dmMessage ?? body,
      });
    }
  }

  /** Durable DM outbox worker with bounded leases and exponential backoff. */
  let flushingDm = false;
  async function flushDmOutbox() {
    if (!sendTradeMessage || flushingDm) return;
    flushingDm = true;
    try {
      const jobs = await db.prepare(`SELECT id, discord_id, trade_id, message, attempts FROM dm_outbox
        WHERE state IN ('pending','retry') AND next_attempt<=unixepoch() AND lease_until<=unixepoch()
        ORDER BY id LIMIT 5`).all();
      for (const job of jobs) {
        const claim = await db.prepare(`UPDATE dm_outbox SET state='claimed', lease_until=unixepoch()+120
          WHERE id=? AND state IN ('pending','retry') AND next_attempt<=unixepoch() AND lease_until<=unixepoch()`).run(job.id);
        if (!claim.changes) continue;
        try {
          await sendTradeMessage(job.discord_id, job.trade_id, job.message);
          await db.prepare("UPDATE dm_outbox SET state='sent', lease_until=0, last_error=NULL WHERE id=?").run(job.id);
        } catch (error) {
          const nextAttempts = job.attempts + 1;
          const permanent = PERMANENT_DISCORD_STATUSES.has(error?.discordStatus) || nextAttempts >= 5;
          const safeError = error?.discordStatus ? `Discord HTTP ${error.discordStatus}` : 'Delivery failed';
          const delay = Math.min(3600, 30 * Math.pow(2, job.attempts));
          await db.prepare(`UPDATE dm_outbox SET state=?, attempts=?, next_attempt=unixepoch()+?, lease_until=0, last_error=? WHERE id=?`)
            .run(permanent ? 'failed' : 'retry', nextAttempts, permanent ? 0 : delay, safeError, job.id);
        }
      }
    } finally { flushingDm = false; }
  }

  /** Trade Radar: deliver queued approval announcements. Jobs stay queued on failure. */
  let posting = false;
  async function flushListingFeed() {
    if (!postListing || posting) return;
    posting = true;
    try {
      const jobs = await db.prepare('SELECT listing_id FROM listing_feed WHERE delivered=0 AND retry_at<=unixepoch() ORDER BY listing_id LIMIT 5').all();
      for (const { listing_id: id } of jobs) {
        const claim = await db.prepare('UPDATE listing_feed SET retry_at=unixepoch()+300 WHERE listing_id=? AND delivered=0 AND retry_at<=unixepoch()').run(id);
        if (!claim.changes) continue;
        const listing = await db.prepare(publicListings + ' AND l.id=?').get(id);
        if (!listing) {
          await db.prepare('UPDATE listing_feed SET delivered=1 WHERE listing_id=?').run(id);
          continue;
        }
        try {
          await postListing(listing);
          await db.prepare('UPDATE listing_feed SET delivered=1 WHERE listing_id=?').run(id);
        } catch {
          await db.prepare('UPDATE listing_feed SET retry_at=unixepoch()+60 WHERE listing_id=?').run(id);
          console.error('Trade Radar delivery failed. The listing remains queued.');
        }
      }
    } finally { posting = false; }
  }

  async function flushAllQueues() {
    await Promise.all([
      flushListingFeed().catch(() => console.error('Could not process the Trade Radar queue.')),
      flushDmOutbox().catch(() => console.error('Could not process the DM outbox.')),
    ]);
  }

  function triggerQueues() {
    background(flushAllQueues());
  }

  /** Persistent fixed-window rate limit that works across serverless instances. */
  async function rateLimit(key, limit, windowSeconds) {
    await db.prepare('DELETE FROM rate_limits WHERE reset<=unixepoch()').run();
    await db.prepare(`INSERT INTO rate_limits(key,count,reset) VALUES(?,1,unixepoch()+?)
      ON CONFLICT(key) DO UPDATE SET count=count+1`).run(key, windowSeconds);
    const { count } = await db.prepare('SELECT count FROM rate_limits WHERE key=?').get(key);
    if (count > limit) fail(429, 'Too many attempts. Try again in a few minutes.');
  }

  return {
    db, slotsUsed, requireSlot, event, audit, hideListing,
    pushNotification, notifyTradeParticipants, flushDmOutbox, flushListingFeed, flushAllQueues, triggerQueues, rateLimit,
  };
}

module.exports = { createServices, LISTING_LIMIT, allListings, publicListings, allTrades, heldTrades };
