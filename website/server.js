const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const { openDatabase, transaction } = require('./db');
const { configuredDiscord, authorize, discordIdentity, verifiedMember, tradeMessenger, listingMessenger } = require('./discord');
const { listingDetails, screenshot } = require('./listing-proof');
const { createMinecraftSkins } = require('./minecraft-skins');
const { validateOffer, saveOffer, readOfferHistory, summary: offerSummary } = require('./trade-offers');
const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/admin': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['../dist/app.js', 'text/javascript; charset=utf-8'],
  '/spotlight.css': ['../dist/spotlight.css', 'text/css; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/items.svg': ['items.svg', 'image/svg+xml'],
  '/mark.svg': ['mark.svg', 'image/svg+xml'],
  '/logo.png': ['../../assets/BananaSMP_Icon.png', 'image/png'],
  '/banner.png': ['../../assets/BananaSMP_Banner.png', 'image/png'],
};
const digest = token => createHash('sha256').update(token).digest('hex');
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
function field(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) fail(400, `${label} must be ${min}–${max} characters.`);
  return value.trim();
}
function getToken(req) {
  return /(?:^|;\s*)banana_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
}
async function readBody(req, limit = 16384) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) fail(415, 'JSON is required.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) fail(413, 'Request too large.');
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks, size).toString('utf8')); } catch { fail(400, 'Invalid JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, 'Invalid request body.');
  return value;
}

const LISTING_LIMIT = 9;
function createHandler({ db = openDatabase(), secure = false, discord = null, identify = discordIdentity,
  checkMember = verifiedMember, sendTradeMessage = tradeMessenger(discord), postListing = listingMessenger(discord),
  background = promise => void promise, cronSecret = null, clientAddress = req => req.socket.remoteAddress,
  minecraftSkins = createMinecraftSkins() } = {}) {
  const attempts = new Map();
  const adminIds = new Set(discord?.adminIds || []);
  const allListings = `SELECT l.*, u.ign AS seller, p.details, p.review_note FROM listings l
    JOIN users u ON u.id=l.seller_id LEFT JOIN listing_proofs p ON p.listing_id=l.id`;
  const publicListings = allListings + " WHERE l.status='open' AND u.suspended=0 AND p.listing_id IS NOT NULL";
  const slotsUsed = async id => (await db.prepare(`SELECT count(*) AS used FROM listings l LEFT JOIN listing_proofs p ON p.listing_id=l.id
    WHERE l.seller_id=? AND (l.status='reserved' OR (l.status IN ('review','open') AND p.listing_id IS NOT NULL))`).get(id)).used;
  async function requireSlot(id) {
    if ((await slotsUsed(id)) >= LISTING_LIMIT) fail(409, 'All 9 listing slots are occupied. Withdraw an open or pending listing to free a slot.');
  }
  let posting = false;
  async function flushListingFeed() {
    if (!postListing || posting) return;
    posting = true;
    try {
      const jobs = await db.prepare('SELECT listing_id FROM listing_feed WHERE delivered=0 AND retry_at<=unixepoch() ORDER BY listing_id LIMIT 5').all();
      for (const { listing_id: id } of jobs) {
        const claim = await db.prepare(`UPDATE listing_feed SET retry_at=unixepoch()+300
          WHERE listing_id=? AND delivered=0 AND retry_at<=unixepoch()`).run(id);
        if (!claim.changes) continue;
        const listing = (await db.prepare(publicListings + ' AND l.id=?').get(id));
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
  const allTrades = `SELECT t.*,l.item,l.quantity,l.wants,l.seller_id,s.ign AS seller,b.ign AS buyer,
    d.status AS dispute_status,d.decision AS dispute_decision,
    COALESCE(p.terms,t.offer) AS current_offer, COALESCE(p.version,0) AS version,
    COALESCE(p.author,t.buyer_id) AS proposer
    FROM trades t JOIN listings l ON l.id=t.listing_id JOIN users s ON s.id=l.seller_id JOIN users b ON b.id=t.buyer_id
    LEFT JOIN disputes d ON d.trade_id=t.id
    LEFT JOIN trade_proposals p ON p.trade_id=t.id AND p.version=(SELECT MAX(version) FROM trade_proposals WHERE trade_id=t.id)`;
  const event = async (id, user, label) => (await db.prepare('INSERT INTO trade_events(trade_id,actor,label) VALUES(?,?,?)').run(id, user.id, label));
  async function notifyTrade(tradeId, actorId, message) {
    if (!sendTradeMessage) return;
    const recipients = (await db.prepare(`SELECT link.discord_id FROM trades t JOIN listings l ON l.id=t.listing_id
      JOIN users u ON u.id IN (t.buyer_id,l.seller_id) JOIN discord_links link ON link.user_id=u.id
      JOIN trade_notification_preferences p ON p.user_id=u.id
      WHERE t.id=? AND u.id<>? AND u.suspended=0`).all(tradeId, actorId));
    for (const recipient of recipients) {
      background(Promise.resolve().then(() => sendTradeMessage(recipient.discord_id, tradeId, message))
        .catch(() => console.error('Discord trade update could not be delivered.')));
    }
  }
  const audit = async (user, action, id) => (await db.prepare('INSERT INTO audit(actor,action,target) VALUES(?,?,?)').run(user.id, action, id));
  async function hideListing(id, status = 'hidden') {
    await db.prepare('UPDATE listings SET status=? WHERE id=?').run(status, id);
    await db.prepare("UPDATE trades SET status='cancelled' WHERE listing_id=? AND status IN ('pending','accepted')").run(id);
  }
  function cookie(res, token, seconds) {
    res.setHeader('Set-Cookie', `banana_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}${secure ? '; Secure' : ''}`);
  }
  const handler = async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const json = (payload, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(payload));
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      const route = url.pathname;
      const appearance = /^\/api\/minecraft\/([a-zA-Z0-9_]{3,16})\/(avatar|body)$/.exec(route);
      if (route.startsWith('/api/minecraft/')) {
        if (req.method !== 'GET' || !appearance) fail(404, 'Minecraft appearance not found.');
        const image = await minecraftSkins.image(appearance[1], appearance[2]);
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=1200', 'X-Content-Type-Options': 'nosniff' });
        return res.end(image);
      }
      if (route === '/api/feed-retry') {
        if (req.method !== 'GET' || !cronSecret || req.headers.authorization !== 'Bearer ' + cronSecret) fail(403, 'Forbidden.');
        await flushListingFeed();
        return json({ ok: true });
      }
      if (!route.startsWith('/api/')) {
        const page = /^\/trade\/\d+$/.test(route) ? '/' : route;
        if (req.method !== 'GET' || !Object.hasOwn(files, page)) fail(404, 'Page not found.');
        const [filename, type] = files[page];
        res.writeHead(200, { 'Content-Type': type });
        return res.end(fs.readFileSync(path.join(__dirname, 'public', filename)));
      }
      const token = getToken(req);
      const session = token && digest(token);
      const findUser = async () => session && (await db.prepare(`SELECT u.id,u.ign,l.discord_id FROM sessions s JOIN users u ON u.id=s.user_id
        JOIN discord_links l ON l.user_id=u.id
        WHERE s.token=? AND s.auth_method='discord' AND s.expires>unixepoch() AND u.suspended=0`).get(session));
      const current = (await findUser());
      const user = current && { id: current.id, ign: current.ign, role: adminIds.has(current.discord_id) ? 'admin' : 'member' };
      const requireUser = async () => { if (!user || !(await findUser())) fail(401, 'Sign in to continue.'); };
      const requireAdmin = async () => { (await requireUser()); if (user.role !== 'admin') fail(403, 'Administrator access required.'); };
      async function requireVerified() {
        let verified;
        try { verified = await checkMember(discord, current.discord_id); }
        catch { fail(503, 'Discord verification is temporarily unavailable. Try again shortly.'); }
        await requireUser();
        await db.prepare('UPDATE discord_links SET verified=?,checked=unixepoch() WHERE user_id=?').run(Number(verified), user.id);
        if (!verified) fail(403, 'Run /verify in BananaSMP Discord to unlock listings and offers.');
      }
      if (req.method === 'GET') {
        const offerProof = /^\/api\/trades\/(\d+)\/proposals\/(\d+)\/items\/([0-2])\/screenshot$/.exec(route);
        const agreementProof = /^\/api\/trades\/(\d+)\/agreement\/(seller|buyer)\/([0-2])\/screenshot$/.exec(route);
        if (offerProof || agreementProof) {
          const match = offerProof || agreementProof;
          const trade = await db.prepare(allTrades + ' WHERE t.id=?').get(Number(match[1]));
          if (!user || !trade || (user.role !== 'admin' && ![trade.seller_id, trade.buyer_id].includes(user.id))) fail(404, 'Evidence not found.');
          const evidence = offerProof
            ? await db.prepare('SELECT image FROM trade_offer_items WHERE trade_id=? AND version=? AND position=?').get(Number(match[1]), Number(match[2]), Number(match[3]))
            : await db.prepare('SELECT image FROM trade_agreement_evidence WHERE trade_id=? AND side=? AND position=?').get(Number(match[1]), match[2], Number(match[3]));
          if (!evidence) fail(404, 'Evidence not found.');
          res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store' });
          return res.end(Buffer.from(evidence.image));
        }
        const proof = /^\/api\/listings\/(\d+)\/screenshot$/.exec(route);
        if (proof) {
          const id = Number(proof[1]);
          const listing = (await db.prepare(allListings + ' WHERE l.id=?').get(id));
          if (!listing?.details) fail(404, 'Screenshot not found.');
          const publicListing = listing.status === 'open' && !(await db.prepare('SELECT suspended FROM users WHERE id=?').get(listing.seller_id)).suspended;
          const participant = user && (await db.prepare('SELECT id FROM trades WHERE listing_id=? AND buyer_id=?').get(id, user.id));
          if (!publicListing && !(user && (user.role === 'admin' || user.id === listing.seller_id || participant))) fail(404, 'Screenshot not found.');
          res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store' });
          return res.end(Buffer.from((await db.prepare('SELECT image FROM listing_proofs WHERE listing_id=?').get(id)).image));
        }
        const room = /^\/api\/trades\/(\d+)$/.exec(route);
        if (room) {
          await requireUser();
          const trade = (await db.prepare(allTrades + ' WHERE t.id=?').get(Number(room[1])));
          if (!trade || (user.role !== 'admin' && ![trade.buyer_id, trade.seller_id].includes(user.id))) fail(404, 'Trade not found.');
          const listing = await db.prepare(allListings + ' WHERE l.id=?').get(trade.listing_id);
          const proposals = await readOfferHistory(db, trade.id);
          return json({
            trade,
            listing: { item: listing.item, category: listing.category, quantity: listing.quantity, notes: listing.notes,
              details: JSON.parse(listing.details || 'null'), screenshot: `/api/listings/${listing.id}/screenshot`, reviewStatus: listing.details ? 'Staff-reviewed listing' : 'Legacy listing' },
            requiresEvidence: trade.status === 'pending' && !proposals.find(proposal => proposal.version === trade.version)?.items.length,
            snapshot: JSON.parse((await db.prepare('SELECT terms FROM trade_snapshots WHERE trade_id=?').get(trade.id))?.terms || 'null'),
            proposals,
            events: (await db.prepare('SELECT e.*,u.ign FROM trade_events e JOIN users u ON u.id=e.actor WHERE e.trade_id=? ORDER BY e.id DESC').all(trade.id)),
          });
        }
        if (route === '/api/session') return json({
          user: user || null, discordEnabled: Boolean(discord),
          notificationsAvailable: Boolean(sendTradeMessage),
          tradeNotifications: Boolean(user && (await db.prepare('SELECT 1 FROM trade_notification_preferences WHERE user_id=?').get(user.id))),
          discord: user ? (await db.prepare('SELECT username,verified,checked FROM discord_links WHERE user_id=?').get(user.id)) || null : null,
        });
        if (route === '/api/discord/callback') {
          if (!discord) fail(503, 'Discord sign-in is unavailable.');
          const nonce = /(?:^|;\s*)banana_oauth=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
          const state = url.searchParams.get('state');
          if (!nonce || !state || !(await db.prepare('DELETE FROM oauth_states WHERE state=? AND session=? AND expires>unixepoch()').run(digest(state), digest(nonce))).changes) {
            fail(403, 'This Discord sign-in expired. Start again from the marketplace.');
          }
          const finish = (result, admin = false) => {
            res.writeHead(303, { Location: (admin ? '/admin#' : '/#desk?') + 'discord=' + result, 'Cache-Control': 'no-store' });
            return res.end();
          };
          const code = url.searchParams.get('code');
          if (!code) return finish('cancelled');
          let identity;
          try { identity = await identify(discord, code); } catch { return finish('failed'); }
          const admin = adminIds.has(identity.id);
          const nextToken = randomBytes(32).toString('hex');
          const signedIn = (await transaction(db, async () => {
            const linked = (await db.prepare('SELECT u.id,u.suspended FROM discord_links l JOIN users u ON u.id=l.user_id WHERE l.discord_id=?').get(identity.id));
            if (linked?.suspended) return false;
            // Keep existing account IDs and trade history. Older databases require email and password columns.
            const id = linked?.id ?? (await db.prepare("INSERT INTO users(email,ign,password) VALUES(?,'','')").run('discord:' + identity.id)).lastInsertRowid;
            await db.prepare('UPDATE users SET role=? WHERE id=?').run(admin ? 'admin' : 'member', id);
            (await db.prepare('INSERT INTO discord_links(user_id,discord_id,username,verified) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,verified=excluded.verified,checked=unixepoch()')
              .run(id, identity.id, identity.username, Number(identity.verified)));
            if (session) (await db.prepare('DELETE FROM sessions WHERE token=?').run(session));
            await db.prepare('DELETE FROM sessions WHERE expires<=unixepoch()').run();
            await db.prepare("INSERT INTO sessions(token,user_id,expires,auth_method) VALUES(?,?,unixepoch()+86400,'discord')").run(digest(nextToken), id);
            return true;
          }));
          if (!signedIn) return finish('suspended');
          cookie(res, nextToken, 86400);
          return finish('linked', admin);
        }
        const disputeMatch = /^\/api\/disputes\/(\d+)$/.exec(route);
        if (disputeMatch) {
          await requireUser();
          const trade = (await db.prepare(allTrades + ' WHERE t.id=?').get(Number(disputeMatch[1])));
          if (!trade || (user.role !== 'admin' && ![trade.buyer_id, trade.seller_id].includes(user.id))) fail(404, 'Dispute not found.');
          const dispute = (await db.prepare('SELECT * FROM disputes WHERE trade_id=?').get(trade.id));
          if (!dispute) fail(404, 'Dispute not found.');
          return json({ trade, dispute, evidence: (await db.prepare(`SELECT e.*,u.ign FROM dispute_evidence e
            JOIN users u ON u.id=e.author WHERE e.trade_id=? ORDER BY e.id`).all(trade.id)) });
        }
        if (route === '/api/listings') return json((await db.prepare(publicListings + ' ORDER BY l.id DESC LIMIT 250').all()));
        const publicListing = /^\/api\/listings\/(\d+)$/.exec(route);
        if (publicListing) {
          const listing = (await db.prepare(publicListings + ' AND l.id=?').get(Number(publicListing[1])));
          if (!listing) fail(404, 'This listing is no longer available.');
          return json(listing);
        }
        if (route === '/api/me') {
          await requireUser();
          return json({
            slots: { used: (await slotsUsed(user.id)), limit: LISTING_LIMIT },
            listings: (await db.prepare(allListings + ' WHERE l.seller_id=? ORDER BY l.id DESC').all(user.id)),
            trades: (await db.prepare(allTrades + ' WHERE t.buyer_id=? OR l.seller_id=? ORDER BY t.id DESC').all(user.id, user.id)),
          });
        }
        if (route === '/api/admin') {
          await requireAdmin();
          return json({
            listings: (await db.prepare(allListings + ' ORDER BY l.id DESC').all()),
            trades: (await db.prepare(allTrades + ' ORDER BY t.id DESC').all()),
            users: (await db.prepare('SELECT u.id,u.ign,u.suspended,l.username,l.discord_id FROM users u LEFT JOIN discord_links l ON l.user_id=u.id ORDER BY u.id DESC').all())
              .map(account => ({ ...account, role: adminIds.has(account.discord_id) ? 'admin' : 'member' })),
            audit: (await db.prepare('SELECT a.*,u.ign FROM audit a JOIN users u ON u.id=a.actor ORDER BY a.id DESC LIMIT 100').all()),
          });
        }
        fail(404, 'Endpoint not found.');
      }
      if (req.method !== 'POST') fail(405, 'Method not allowed.');
      const origin = req.headers.origin;
      const expectedOrigin = secure && discord ? new URL(discord.redirectUri).origin : `${secure ? 'https' : 'http'}://${req.headers.host}`;
      if (origin !== expectedOrigin || req.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Invalid request origin.');
      const largeUpload = route === '/api/listings' || /^\/api\/listings\/\d+\/request$/.test(route) || /^\/api\/trades\/\d+\/counter$/.test(route);
      const body = await readBody(req, largeUpload ? 2_820_000 : undefined);
      if (route === '/api/discord/login') {
        if (!discord) fail(503, 'Discord sign-in is unavailable until the server owner configures it.');
        const expectedOrigin = new URL(discord.redirectUri).origin;
        if (origin !== expectedOrigin) fail(400, 'Open the marketplace at ' + expectedOrigin + ' to sign in.');
        const now = Date.now();
        for (const [address, record] of attempts) if (record.until <= now) attempts.delete(address);
        const ip = clientAddress(req);
        const attempt = attempts.get(ip) || { count: 0, until: now + 600000 };
        if (++attempt.count > 20) fail(429, 'Too many attempts. Try again in 10 minutes.');
        attempts.set(ip, attempt);
        const state = randomBytes(32).toString('hex');
        const nonce = randomBytes(32).toString('hex');
        await db.prepare('DELETE FROM oauth_states WHERE expires<=unixepoch()').run();
        await db.prepare('INSERT INTO oauth_states VALUES(?,?,unixepoch()+600)').run(digest(state), digest(nonce));
        res.setHeader('Set-Cookie', 'banana_oauth=' + nonce + '; HttpOnly; SameSite=Lax; Path=/api/discord; Max-Age=600' + (secure ? '; Secure' : ''));
        return json({ url: authorize(discord, state) });
      }
      if (route === '/api/logout') {
        if (token) (await db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token)));
        cookie(res, '', 0);
        return json({ ok: true });
      }
      await requireUser();
      if (route === '/api/preferences/trade-notifications') {
        if (typeof body.enabled !== 'boolean') fail(400, 'Choose whether to receive Discord updates.');
        if (body.enabled && !sendTradeMessage) fail(503, 'Discord updates are unavailable.');
        if (body.enabled) (await db.prepare('INSERT OR IGNORE INTO trade_notification_preferences VALUES(?)').run(user.id));
        else (await db.prepare('DELETE FROM trade_notification_preferences WHERE user_id=?').run(user.id));
        return json({ ok: true });
      }
      if (route === '/api/profile') {
        const ign = field(body.ign, 'Minecraft IGN', 3, 16);
        if (!/^[a-zA-Z0-9_]+$/.test(ign)) fail(400, 'Enter a valid Minecraft IGN.');
        if (user.ign) fail(409, 'Your Minecraft IGN has already been set.');
        await db.prepare('UPDATE users SET ign=? WHERE id=? AND ign=?').run(ign, user.id, '');
        return json({ ok: true });
      }
      if (!user.ign) fail(409, 'Set your Minecraft IGN in My trades first.');
      const disputeAction = /^\/api\/disputes\/(\d+)\/(open|evidence|resolve)$/.exec(route);
      if (disputeAction) {
        const [, rawId, action] = disputeAction;
        const id = Number(rawId);
        (await transaction(db, async () => {
          const trade = (await db.prepare(allTrades + ' WHERE t.id=?').get(id));
          const participant = trade && [trade.buyer_id, trade.seller_id].includes(user.id);
          if (!trade || (!participant && user.role !== 'admin')) fail(404, 'Trade not found.');
          if (action === 'open') {
            if (!participant) fail(403, 'Only trade participants can open a dispute.');
            if (!['accepted', 'completed'].includes(trade.status) || trade.dispute_status) fail(409, 'This trade is not eligible for a new dispute.');
            await db.prepare('INSERT INTO disputes(trade_id,opened_by,reason) VALUES(?,?,?)').run(id, user.id, field(body.reason, 'Reason', 10, 1500));
            await event(id, user, 'Dispute opened');
            return;
          }
          if (trade.dispute_status !== 'open') fail(409, 'This dispute is closed or unavailable.');
          if (action === 'evidence') {
            const note = field(body.note, 'Evidence note', 3, 1500);
            let link = null;
            if (body.url) {
              const raw = field(body.url, 'Evidence URL', 8, 1000);
              try { link = new URL(raw); } catch { fail(400, 'Enter a valid HTTPS evidence link.'); }
              if (link.protocol !== 'https:' || link.username || link.password) fail(400, 'Enter a valid HTTPS evidence link.');
            }
            if ((await db.prepare('SELECT count(*) AS count FROM dispute_evidence WHERE trade_id=?').get(id)).count >= 40) fail(409, 'This dispute has reached its evidence limit.');
            await db.prepare('INSERT INTO dispute_evidence(trade_id,author,note,url) VALUES(?,?,?,?)').run(id, user.id, note, link?.href || null);
            return;
          }
          await requireAdmin();
          if (participant) fail(403, 'Another administrator must resolve a dispute involving your trade.');
          const allowed = trade.status === 'accepted' ? ['resume', 'cancel'] : ['record'];
          if (!allowed.includes(body.decision)) fail(400, 'Choose a decision available for this trade.');
          if (body.decision === 'resume' && (await db.prepare('SELECT id FROM users WHERE id IN (?,?) AND suspended=1').get(trade.buyer_id, trade.seller_id))) fail(409, 'Reinstate both players before resuming this trade.');
          const resolution = field(body.resolution, 'Decision notes', 10, 1500);
          if (body.decision === 'cancel') {
            await db.prepare("UPDATE trades SET status='cancelled' WHERE id=?").run(id);
            await db.prepare("UPDATE listings SET status='withdrawn' WHERE id=? AND status='reserved'").run(trade.listing_id);
          } else if (body.decision === 'resume') {
            await db.prepare('UPDATE trades SET buyer_done=0,seller_done=0 WHERE id=?').run(id);
          }
          (await db.prepare(`UPDATE disputes SET status='resolved', decision=?, resolution=?, resolved_by=?, resolved=unixepoch()
            WHERE trade_id=?`).run(body.decision, resolution, user.id, id));
          await audit(user, 'Dispute resolved: ' + body.decision, id);
          await event(id, user, 'Staff resolved dispute: ' + body.decision);
        }));
        await notifyTrade(id, user.id, { open: 'A dispute was opened.', evidence: 'Evidence was added to the dispute.', resolve: 'Staff recorded a dispute decision.' }[action]);
        return json({ ok: true });
      }
      if (route === '/api/listings') {
        await requireSlot(user.id);
        await requireVerified();
        const details = listingDetails(body, field);
        const wants = field(body.wants, 'Looking for', 2, 100);
        const notes = field(body.notes ?? '', 'Notes', 0, 500);
        if (!Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 100000) fail(400, 'Enter a quantity from 1 to 100,000.');
        const image = await screenshot(body.screenshot);
        await requireUser();
        const id = (await transaction(db, async () => {
          await requireSlot(user.id);
          const { lastInsertRowid } = (await db.prepare("INSERT INTO listings(seller_id,item,category,quantity,wants,notes,status) VALUES(?,?,?,?,?,?,'review')")
            .run(user.id, details.item, body.category, body.quantity, wants, notes));
          await db.prepare('INSERT INTO listing_proofs(listing_id,details,image) VALUES(?,?,?)').run(lastInsertRowid, JSON.stringify(details), image);
          return lastInsertRowid;
        }));
        return json({ id, status: 'review' }, 201);
      }
      const listingMatch = /^\/api\/listings\/(\d+)\/(request|withdraw|hide|restore|approve|reject)$/.exec(route);
      if (listingMatch) {
        const [, rawId, action] = listingMatch;
        const id = Number(rawId);
        if (['hide', 'restore', 'approve', 'reject'].includes(action)) (await requireAdmin());
        if (action === 'request') await requireVerified();
        let offeredItems;
        if (action === 'request') {
          const available = await db.prepare("SELECT l.id FROM listings l JOIN users u ON u.id=l.seller_id WHERE l.id=? AND l.status='open' AND u.suspended=0 AND l.seller_id<>?").get(id, user.id);
          if (!available) fail(409, 'This listing is unavailable.');
          offeredItems = await validateOffer(body, { db, actorId: user.id, field });
        }
        const newTrade = (await transaction(db, async () => {
          const listing = (await db.prepare(`SELECT l.*,u.suspended,p.details FROM listings l JOIN users u ON u.id=l.seller_id
            LEFT JOIN listing_proofs p ON p.listing_id=l.id WHERE l.id=?`).get(id));
          if (!listing) fail(404, 'Listing not found.');
          if (action === 'request') {
            if (listing.status !== 'open' || listing.suspended || !listing.details) fail(409, 'This listing is unavailable.');
            if (listing.seller_id === user.id) fail(400, 'Choose another player’s listing.');
            if ((await db.prepare("SELECT id FROM trades WHERE listing_id=? AND buyer_id=? AND status IN ('pending','accepted')").get(id, user.id))) fail(409, 'You already requested this listing.');
            const tradeId = (await db.prepare('INSERT INTO trades(listing_id,buyer_id,offer) VALUES(?,?,?)').run(id, user.id, offerSummary(offeredItems.map(item => item.details)))).lastInsertRowid;
            await saveOffer(db, tradeId, 0, user.id, offeredItems);
            await event(tradeId, user, 'Offer sent · v0');
            return tradeId;
          } else if (action === 'approve' || action === 'reject') {
            if (listing.status !== 'review' || listing.suspended || !listing.details) fail(409, 'This listing cannot be reviewed.');
            if (action === 'approve' && body.proofReviewed !== true) fail(400, 'Confirm you checked the item, eligibility, and screenshot.');
            const note = action === 'reject' ? field(body.reason, 'Rejection reason', 3, 300) : null;
            await db.prepare('UPDATE listing_proofs SET review_note=? WHERE listing_id=?').run(note, id);
            await db.prepare('UPDATE listings SET status=? WHERE id=?').run(action === 'approve' ? 'open' : 'rejected', id);
            if (action === 'approve') (await db.prepare('INSERT INTO listing_feed(listing_id) VALUES(?)').run(id));
            await audit(user, action === 'approve' ? 'Listing approved' : 'Listing rejected', id);
          } else if (action === 'withdraw') {
            if (listing.seller_id !== user.id) fail(403, 'This listing belongs to another player.');
            if (!['open', 'review'].includes(listing.status)) fail(409, 'Only open or submitted listings can be withdrawn.');
            await hideListing(id, 'withdrawn');
          } else if (action === 'hide') {
            if (!['open', 'reserved'].includes(listing.status)) fail(409, 'Only active listings can be hidden.');
            if ((await db.prepare(`SELECT t.id FROM trades t LEFT JOIN disputes d ON d.trade_id=t.id
              WHERE t.listing_id=? AND (d.status='open' OR (t.status='accepted' AND (t.buyer_done=1 OR t.seller_done=1)))`).get(id))) fail(409, 'Use dispute review to resolve the recorded exchange before hiding this listing.');
            await hideListing(id);
            await audit(user, 'Listing hidden', id);
          } else {
            if (listing.status !== 'hidden' || listing.suspended || !listing.details) fail(409, 'Only previously approved listings from active members can be restored.');
            await requireSlot(listing.seller_id);
            await db.prepare("UPDATE listings SET status='open' WHERE id=?").run(id);
            await audit(user, 'Listing restored', id);
          }
        }));
        if (newTrade) (await notifyTrade(newTrade, user.id, 'A new offer is waiting for you.'));
        if (action === 'approve') background(flushListingFeed().catch(() => console.error('Could not process the Trade Radar queue.')));
        return json({ ok: true, ...(newTrade ? { tradeId: newTrade } : {}) });
      }
      const tradeMatch = /^\/api\/trades\/(\d+)\/(accept|decline|counter|cancel|confirm|moderate)$/.exec(route);
      if (tradeMatch) {
        const [, rawId, action] = tradeMatch;
        const id = Number(rawId);
        if (action === 'moderate') (await requireAdmin());
        if (action === 'counter') await requireVerified();
        let offeredItems;
        if (action === 'counter' || action === 'accept') {
          const pending = await db.prepare(allTrades + ' WHERE t.id=?').get(id);
          if (!pending || ![pending.seller_id, pending.buyer_id].includes(user.id)) fail(403, 'This trade belongs to other players.');
          if (pending.status !== 'pending' || pending.proposer === user.id) fail(409, 'It is the other player’s turn to respond.');
          if (body.version !== pending.version) fail(409, 'The offer changed. Refresh the trade room before responding.');
          if (pending.dispute_status === 'open') fail(409, 'This trade is paused while staff review the dispute.');
          if (action === 'counter') offeredItems = await validateOffer(body, { db, tradeId: id, latestVersion: pending.version, actorId: user.id, field });
          else {
            if (body.agreementReviewed !== true) fail(400, 'Review both sides and their screenshots before accepting.');
            if (!(await db.prepare('SELECT 1 FROM trade_offer_items WHERE trade_id=? AND version=?').get(id, pending.version))) fail(409, 'This older offer needs structured items and screenshots. Send a counteroffer to continue.');
            const accounts = await db.prepare('SELECT u.id,u.ign,u.suspended,l.discord_id FROM users u LEFT JOIN discord_links l ON l.user_id=u.id WHERE u.id IN (?,?)').all(pending.seller_id, pending.buyer_id);
            if (accounts.length !== 2 || accounts.some(account => account.suspended || !account.ign || !account.discord_id)) fail(403, 'Both players need active Discord-linked accounts and a Minecraft IGN.');
            let verified;
            try { verified = await Promise.all(accounts.map(account => checkMember(discord, account.discord_id))); }
            catch { fail(503, 'Discord eligibility could not be checked. Try again shortly.'); }
            if (!verified.every(Boolean)) fail(403, 'Both players must currently have BananaSMP Discord trading access.');
          }
        }
        (await transaction(db, async () => {
          const trade = (await db.prepare(allTrades + ' WHERE t.id=?').get(id));
          if (!trade) fail(404, 'Trade not found.');
          const seller = trade.seller_id === user.id;
          if (action !== 'moderate' && !seller && trade.buyer_id !== user.id) fail(403, 'This trade belongs to other players.');
          if (trade.dispute_status === 'open') fail(409, 'This trade is paused while staff review the dispute.');
          if (!['pending', 'accepted'].includes(trade.status)) fail(409, 'This request is closed.');
          if (['accept', 'decline', 'counter'].includes(action)) {
            if (trade.proposer === user.id || trade.status !== 'pending') fail(409, 'It is the other player’s turn to respond.');
            if (body.version !== trade.version) fail(409, 'The offer changed. Refresh the trade room before responding.');
            if (action === 'counter') {
              if (trade.version >= 50) fail(409, 'This trade reached its counteroffer limit.');
              await saveOffer(db, id, trade.version + 1, user.id, offeredItems);
              await event(id, user, 'Counteroffer v' + (trade.version + 1));
              return;
            }
            if (action === 'accept') {
              const listing = (await db.prepare(allListings + ' WHERE l.id=?').get(trade.listing_id));
              if (!listing.details) fail(409, 'The listing must be resubmitted with screenshot evidence.');
              await requireUser();
              const accounts = await db.prepare('SELECT u.id,u.ign,u.suspended,l.discord_id FROM users u JOIN discord_links l ON l.user_id=u.id WHERE u.id IN (?,?)').all(trade.seller_id, trade.buyer_id);
              if (accounts.length !== 2 || accounts.some(account => account.suspended || !account.ign)) fail(403, 'Both players must have active trading accounts.');
              const proofs = await db.prepare('SELECT position,details,image,submitted_by FROM trade_offer_items WHERE trade_id=? AND version=? ORDER BY position').all(id, trade.version);
              if (!proofs.length) fail(409, 'This older offer needs structured items and screenshots.');
              const { changes } = (await db.prepare("UPDATE listings SET status='reserved' WHERE id=? AND status='open'").run(trade.listing_id));
              if (!changes) fail(409, 'The listing is already reserved or unavailable.');
              const freezeEvidence = async (side, position, bytes) => {
                const image = Buffer.from(bytes);
                const sha256 = createHash('sha256').update(image).digest('hex');
                await db.prepare('INSERT INTO trade_agreement_evidence(trade_id,side,position,image,sha256) VALUES(?,?,?,?,?)').run(id, side, position, image, sha256);
                return { screenshot: `/api/trades/${id}/agreement/${side}/${position}/screenshot`, sha256 };
              };
              const sellerEvidence = await db.prepare('SELECT image FROM listing_proofs WHERE listing_id=?').get(listing.id);
              const sellerItem = { ...JSON.parse(listing.details), category: listing.category, quantity: listing.quantity, notes: listing.notes,
                reviewStatus: 'Staff-reviewed listing', ...await freezeEvidence('seller', 0, sellerEvidence.image) };
              const buyerItems = [];
              for (const proof of proofs) buyerItems.push({ ...JSON.parse(proof.details), submittedBy: proof.submitted_by,
                submittedByIgn: accounts.find(account => account.id === proof.submitted_by)?.ign || 'Trade participant',
                reviewStatus: 'Submitted · not staff-reviewed', ...await freezeEvidence('buyer', proof.position, proof.image) });
              const accountSnapshot = accountId => { const account = accounts.find(account => account.id === accountId); return { id: account.id, ign: account.ign, discordId: account.discord_id }; };
              (await db.prepare('INSERT INTO trade_snapshots VALUES(?,?)').run(id, JSON.stringify({
                ...JSON.parse(listing.details), item: listing.item, category: listing.category, quantity: listing.quantity,
                notes: listing.notes, seller: trade.seller, buyer: trade.buyer, offer: trade.current_offer, version: trade.version,
                screenshot: sellerItem.screenshot, schemaVersion: 2, tradeId: id, acceptedAt: Math.floor(Date.now() / 1000),
                acceptedBy: user.id, participants: { seller: accountSnapshot(trade.seller_id), buyer: accountSnapshot(trade.buyer_id) },
                sellerItems: [sellerItem], buyerItems,
              })));
              const competing = await db.prepare("SELECT id FROM trades WHERE listing_id=? AND id<>? AND status='pending'").all(trade.listing_id, id);
              for (const request of competing) await event(request.id, user, 'Request closed: seller accepted another offer');
              await db.prepare("UPDATE trades SET status='declined' WHERE listing_id=? AND id<>? AND status='pending'").run(trade.listing_id, id);
            }
            await db.prepare('UPDATE trades SET status=? WHERE id=?').run(action === 'accept' ? 'accepted' : 'declined', id);
            await event(id, user, action === 'accept' ? 'Offer accepted · v' + trade.version : 'Offer declined');
          } else if (action === 'confirm') {
            if (trade.status !== 'accepted') fail(409, 'Accept the trade before confirming delivery.');
            const side = seller ? 'seller_done' : 'buyer_done';
            if (trade[side]) return;
            await db.prepare(`UPDATE trades SET ${side}=1 WHERE id=?`).run(id);
            await event(id, user, 'Confirmed in-game exchange');
            if (seller ? trade.buyer_done : trade.seller_done) {
              await db.prepare("UPDATE trades SET status='completed' WHERE id=?").run(id);
              await db.prepare("UPDATE listings SET status='completed' WHERE id=?").run(trade.listing_id);
            }
          } else {
            if (action !== 'moderate' && trade.status === 'accepted') fail(409, 'Ask staff to cancel an accepted trade.');
            if (trade.status === 'accepted' && (trade.buyer_done || trade.seller_done)) fail(409, 'A player already confirmed the exchange. Resolve this through dispute review before cancelling.');
            await db.prepare("UPDATE trades SET status='cancelled' WHERE id=?").run(id);
            if (trade.status === 'accepted') (await db.prepare("UPDATE listings SET status='open' WHERE id=? AND status='reserved'").run(trade.listing_id));
            if (action === 'moderate') (await audit(user, 'Trade cancelled', id));
            await event(id, user, 'Trade cancelled');
          }
        }));
        if (action === 'counter' || action === 'accept') (await notifyTrade(id, user.id, action === 'counter' ? 'A counteroffer is waiting for you.' : 'Your offer was accepted.'));
        return json({ ok: true });
      }
      const accountMatch = /^\/api\/admin\/users\/(\d+)\/(suspend|reinstate)$/.exec(route);
      if (accountMatch) {
        await requireAdmin();
        const id = Number(accountMatch[1]);
        const suspend = accountMatch[2] === 'suspend';
        (await transaction(db, async () => {
          const account = (await db.prepare('SELECT u.id,l.discord_id FROM users u LEFT JOIN discord_links l ON l.user_id=u.id WHERE u.id=?').get(id));
          if (!account || adminIds.has(account.discord_id)) fail(403, 'Only member accounts can be moderated here.');
          await db.prepare('UPDATE users SET suspended=? WHERE id=?').run(Number(suspend), id);
          if (suspend) {
            await db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
            const held = `SELECT t.id FROM trades t LEFT JOIN disputes d ON d.trade_id=t.id
              WHERE d.status='open' OR (t.status='accepted' AND (t.buyer_done=1 OR t.seller_done=1))`;
            for (const listing of (await db.prepare(`SELECT id FROM listings WHERE seller_id=? AND status IN ('open','reserved')
              AND id NOT IN (SELECT listing_id FROM trades WHERE id IN (${held}))`).all(id))) (await hideListing(listing.id));
            (await db.prepare(`UPDATE listings SET status='open' WHERE status='reserved' AND id IN
              (SELECT listing_id FROM trades WHERE buyer_id=? AND status='accepted' AND id NOT IN (${held}))`).run(id));
            await db.prepare(`UPDATE trades SET status='cancelled' WHERE buyer_id=? AND status IN ('pending','accepted') AND id NOT IN (${held})`).run(id);
          }
          await audit(user, suspend ? 'Member suspended' : 'Member reinstated', id);
        }));
        return json({ ok: true });
      }
      fail(404, 'Endpoint not found.');
    } catch (error) {
      if (!error.status) console.error('Marketplace request failed:', error.code || error.name);
      if (!res.headersSent) json({ error: error.status ? error.message : 'Something went wrong.' }, error.status || 500);
      else res.end();
    }
  };
  return { handler, flushListingFeed, feedEnabled: Boolean(postListing) };
}

function createServer(options) {
  const { handler, flushListingFeed, feedEnabled } = createHandler(options);
  const server = http.createServer(handler);
  if (feedEnabled) {
    let timer;
    server.once('listening', () => {
      timer = setInterval(() => void flushListingFeed().catch(() => console.error('Could not process the Trade Radar queue.')), 15000);
      timer.unref();
    });
    server.once('close', () => clearInterval(timer));
  }
  return server;
}
if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
  const port = Number(process.env.WEB_PORT || 3000);
  createServer({ discord: configuredDiscord() }).listen(port, '127.0.0.1', () => console.log(`BananaSMP marketplace listening on http://127.0.0.1:${port}`));
}
module.exports = { createServer, createHandler };
