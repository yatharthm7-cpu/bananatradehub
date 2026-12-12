// The signed-in player's own dashboard data, settings, and notification inbox.
const { fail, field } = require('../http');
const { LISTING_LIMIT, allListings, allTrades } = require('../services');

module.exports = [
  {
    method: 'GET', path: '/api/me', auth: 'user',
    async handle(ctx) {
      const { db, slotsUsed } = ctx.app;
      const { user } = ctx;
      ctx.json({
        slots: { used: await slotsUsed(user.id), limit: LISTING_LIMIT },
        listings: await db.prepare(allListings + ' WHERE l.seller_id=? ORDER BY l.id DESC').all(user.id),
        trades: await db.prepare(allTrades + ' WHERE t.buyer_id=? OR l.seller_id=? ORDER BY t.id DESC').all(user.id, user.id),
      });
    },
  },
  {
    method: 'GET', path: '/api/notifications', auth: 'user',
    async handle(ctx) {
      const { db } = ctx.app;
      const { user, url } = ctx;
      const rawLimit = Number(url.searchParams.get('limit') || 30);
      const limit = Number.isInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 30;
      const before = Number(url.searchParams.get('before') || 0);
      const items = before > 0
        ? await db.prepare('SELECT id,kind,title,body,href,read_at,created FROM notifications WHERE user_id=? AND id<? ORDER BY id DESC LIMIT ?').all(user.id, before, limit)
        : await db.prepare('SELECT id,kind,title,body,href,read_at,created FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT ?').all(user.id, limit);
      const { unread } = await db.prepare('SELECT count(*) AS unread FROM notifications WHERE user_id=? AND read_at IS NULL').get(user.id);
      ctx.json({ unreadCount: unread, items });
    },
  },
  {
    method: 'POST', path: '/api/notifications/read', auth: 'user',
    async handle(ctx) {
      const { db } = ctx.app;
      const { body, user } = ctx;
      if (body.all === true) {
        await db.prepare('UPDATE notifications SET read_at=unixepoch() WHERE user_id=? AND read_at IS NULL').run(user.id);
        return ctx.json({ ok: true });
      }
      const id = Number(body.id);
      if (!Number.isInteger(id) || id < 1) fail(400, 'Specify a notification to mark read.');
      const res = await db.prepare('UPDATE notifications SET read_at=COALESCE(read_at,unixepoch()) WHERE id=? AND user_id=?').run(id, user.id);
      if (!res.changes) fail(404, 'Notification not found.');
      ctx.json({ ok: true });
    },
  },
  {
    method: 'POST', path: '/api/preferences/trade-notifications', auth: 'user',
    async handle(ctx) {
      const { db, sendTradeMessage } = ctx.app;
      const { body, user } = ctx;
      if (typeof body.enabled !== 'boolean') fail(400, 'Choose whether to receive Discord updates.');
      if (body.enabled && !sendTradeMessage) fail(503, 'Discord updates are unavailable.');
      if (body.enabled) await db.prepare('INSERT OR IGNORE INTO trade_notification_preferences VALUES(?)').run(user.id);
      else await db.prepare('DELETE FROM trade_notification_preferences WHERE user_id=?').run(user.id);
      ctx.json({ ok: true });
    },
  },
  {
    method: 'POST', path: '/api/profile', auth: 'user',
    async handle(ctx) {
      const { db } = ctx.app;
      const { body, user } = ctx;
      const ign = field(body.ign, 'Minecraft IGN', 3, 16);
      if (!/^[a-zA-Z0-9_]+$/.test(ign)) fail(400, 'Enter a valid Minecraft IGN.');
      if (user.ign) fail(409, 'Your Minecraft IGN has already been set.');
      await db.prepare('UPDATE users SET ign=? WHERE id=? AND ign=?').run(ign, user.id, '');
      ctx.json({ ok: true });
    },
  },
];
