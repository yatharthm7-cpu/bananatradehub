// Staff moderation dashboard, user suspension, and outbox retry controls.
const { fail } = require('../http');
const { transaction } = require('../db');
const { allListings, allTrades, heldTrades } = require('../services');

module.exports = [
  {
    method: 'GET', path: '/api/admin', auth: 'admin',
    async handle(ctx) {
      const { db, adminIds } = ctx.app;
      const dmOutbox = await db.prepare(`SELECT id, event_key, trade_id, state, attempts, next_attempt, last_error, created
        FROM dm_outbox ORDER BY id DESC LIMIT 40`).all();
      const feedOutbox = await db.prepare('SELECT listing_id, delivered, retry_at FROM listing_feed ORDER BY listing_id DESC LIMIT 40').all();
      const middlemanRequests = await db.prepare(
        `SELECT m.*, a.ign AS admin_ign FROM middleman_requests m
         LEFT JOIN users a ON a.id=m.assigned_admin ORDER BY m.id DESC LIMIT 60`,
      ).all();
      ctx.json({
        listings: await db.prepare(allListings + ' ORDER BY l.id DESC').all(),
        trades: await db.prepare(allTrades + ' ORDER BY t.id DESC').all(),
        users: (await db.prepare('SELECT u.id,u.ign,u.suspended,l.username,l.discord_id FROM users u LEFT JOIN discord_links l ON l.user_id=u.id ORDER BY u.id DESC').all())
          .map(account => ({ ...account, role: adminIds.has(account.discord_id) ? 'admin' : 'member' })),
        audit: await db.prepare('SELECT a.*,u.ign FROM audit a JOIN users u ON u.id=a.actor ORDER BY a.id DESC LIMIT 100').all(),
        outbox: { dm: dmOutbox, feed: feedOutbox },
        middlemanRequests,
      });
    },
  },
  {
    method: 'POST', path: /^\/api\/admin\/users\/(\d+)\/(suspend|reinstate)$/, auth: 'admin',
    async handle(ctx, [, rawId, action]) {
      const { db, adminIds, hideListing, audit } = ctx.app;
      const { user } = ctx;
      const id = Number(rawId);
      const suspend = action === 'suspend';

      await transaction(db, async () => {
        const account = await db.prepare('SELECT u.id,l.discord_id FROM users u LEFT JOIN discord_links l ON l.user_id=u.id WHERE u.id=?').get(id);
        if (!account || adminIds.has(account.discord_id)) fail(403, 'Only member accounts can be moderated here.');
        await db.prepare('UPDATE users SET suspended=? WHERE id=?').run(Number(suspend), id);
        if (suspend) {
          await db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
          for (const listing of await db.prepare(`SELECT id FROM listings WHERE seller_id=? AND status IN ('open','reserved')
            AND id NOT IN (SELECT listing_id FROM trades WHERE id IN (${heldTrades}))`).all(id)) {
            await hideListing(listing.id);
          }
          await db.prepare(`UPDATE listings SET status='open' WHERE status='reserved' AND id IN
            (SELECT listing_id FROM trades WHERE buyer_id=? AND status='accepted' AND id NOT IN (${heldTrades}))`).run(id);
          await db.prepare(`UPDATE trades SET status='cancelled', updated_at=unixepoch() WHERE buyer_id=? AND status IN ('pending','accepted') AND id NOT IN (${heldTrades})`).run(id);
        }
        await audit(user, suspend ? 'Member suspended' : 'Member reinstated', id);
      });

      ctx.json({ ok: true });
    },
  },
  {
    method: 'POST', path: '/api/admin/outbox/retry', auth: 'admin',
    async handle(ctx) {
      const { db, flushAllQueues, audit } = ctx.app;
      await db.prepare("UPDATE dm_outbox SET state='retry', attempts=0, next_attempt=0, lease_until=0 WHERE state='failed'").run();
      await db.prepare('UPDATE listing_feed SET retry_at=0 WHERE delivered=0').run();
      await audit(ctx.user, 'Outbox retry triggered', 0);
      await flushAllQueues();
      ctx.json({ ok: true });
    },
  },
];
