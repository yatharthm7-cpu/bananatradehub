// Public player profile lookup by Minecraft Java IGN (real DB stats + active listings).
const { fail } = require('../http');
const { publicListings } = require('../services');

module.exports = [
  {
    method: 'GET', path: /^\/api\/players\/([A-Za-z0-9_]{3,16})$/, session: false,
    async handle(ctx, [, ign]) {
      const { db, adminIds } = ctx.app;
      const account = await db.prepare(
        `SELECT u.id, u.ign, u.suspended, l.discord_id, l.username, l.verified
         FROM users u LEFT JOIN discord_links l ON l.user_id=u.id
         WHERE lower(u.ign)=lower(?) AND u.suspended=0`,
      ).get(ign);

      if (!account) {
        return ctx.json({
          registered: false,
          ign,
          role: null,
          verified: false,
          completedTrades: 0,
          completedMiddleman: 0,
          openListings: [],
        });
      }

      const completedTrades = (await db.prepare(
        `SELECT count(*) AS total FROM trades t JOIN listings l ON l.id=t.listing_id
         WHERE t.status='completed' AND (t.buyer_id=? OR l.seller_id=?)`,
      ).get(account.id, account.id)).total;

      const completedMiddleman = (await db.prepare(
        `SELECT count(*) AS total FROM middleman_requests
         WHERE status='completed' AND (requester_id=? OR lower(counterpart_ign)=lower(?))`,
      ).get(account.id, account.ign)).total;

      const openListings = await db.prepare(publicListings + ' AND l.seller_id=? ORDER BY l.id DESC LIMIT 24').all(account.id);

      ctx.json({
        registered: true,
        ign: account.ign,
        role: adminIds.has(account.discord_id) ? 'admin' : 'member',
        verified: Boolean(account.verified),
        completedTrades,
        completedMiddleman,
        openListings,
      });
    },
  },
];
