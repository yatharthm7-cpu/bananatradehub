// Images: Minecraft skins, listing screenshots, and private trade evidence.
const { fail, sendImage } = require('../http');
const { allListings, allTrades } = require('../services');

const isParticipant = (user, trade) => user && trade && (user.role === 'admin' || [trade.seller_id, trade.buyer_id].includes(user.id));
const serverStatusCache = { expires: 0, data: { host: 'play.bananasmp.net', online: false, players: 0, max: 0 } };

module.exports = [
  {
    method: 'GET', path: /^\/api\/minecraft\/([a-zA-Z0-9_]{3,16})\/(avatar|body|skin)$/, session: false,
    async handle(ctx, [, ign, view]) {
      const image = await ctx.app.minecraftSkins.image(ign, view);
      ctx.res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=1200', 'X-Content-Type-Options': 'nosniff' });
      ctx.res.end(image);
    },
  },
  {
    method: 'GET', path: /^\/api\/minecraft\//, session: false,
    handle() { fail(404, 'Minecraft appearance not found.'); },
  },
  {
    method: 'GET', path: /^\/api\/trades\/(\d+)\/proposals\/(\d+)\/items\/([0-2])\/screenshot$/,
    async handle(ctx, [, tradeId, version, position]) {
      const { db } = ctx.app;
      const trade = await db.prepare(allTrades + ' WHERE t.id=?').get(Number(tradeId));
      if (!isParticipant(ctx.user, trade)) fail(404, 'Evidence not found.');
      const evidence = await db.prepare('SELECT image FROM trade_offer_items WHERE trade_id=? AND version=? AND position=?')
        .get(Number(tradeId), Number(version), Number(position));
      if (!evidence) fail(404, 'Evidence not found.');
      sendImage(ctx.res, evidence.image);
    },
  },
  {
    method: 'GET', path: /^\/api\/trades\/(\d+)\/agreement\/(seller|buyer)\/([0-2])\/screenshot$/,
    async handle(ctx, [, tradeId, side, position]) {
      const { db } = ctx.app;
      const trade = await db.prepare(allTrades + ' WHERE t.id=?').get(Number(tradeId));
      if (!isParticipant(ctx.user, trade)) fail(404, 'Evidence not found.');
      const evidence = await db.prepare('SELECT image FROM trade_agreement_evidence WHERE trade_id=? AND side=? AND position=?')
        .get(Number(tradeId), side, Number(position));
      if (!evidence) fail(404, 'Evidence not found.');
      sendImage(ctx.res, evidence.image);
    },
  },
  {
    method: 'GET', path: /^\/api\/listings\/(\d+)\/screenshot$/,
    async handle(ctx, [, rawId]) {
      const { db } = ctx.app;
      const { user } = ctx;
      const id = Number(rawId);
      const listing = await db.prepare(allListings + ' WHERE l.id=?').get(id);
      if (!listing?.details) fail(404, 'Screenshot not found.');
      const publicListing = listing.status === 'open' && !(await db.prepare('SELECT suspended FROM users WHERE id=?').get(listing.seller_id)).suspended;
      const participant = user && await db.prepare('SELECT id FROM trades WHERE listing_id=? AND buyer_id=?').get(id, user.id);
      if (!publicListing && !(user && (user.role === 'admin' || user.id === listing.seller_id || participant))) fail(404, 'Screenshot not found.');
      sendImage(ctx.res, (await db.prepare('SELECT image FROM listing_proofs WHERE listing_id=?').get(id)).image);
    },
  },
  {
    method: 'GET', path: '/api/server-status', session: false,
    async handle(ctx) {
      const now = Date.now();
      if (serverStatusCache.expires > now) return ctx.json(serverStatusCache.data);
      try {
        const res = await fetch('https://api.mcsrvstat.us/3/play.bananasmp.net', {
          headers: { 'User-Agent': 'BananaSMPTradingHub/2.0' },
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) throw new Error('status');
        const payload = await res.json();
        const data = {
          host: 'play.bananasmp.net',
          online: Boolean(payload?.online),
          players: Number(payload?.players?.online || 0),
          max: Number(payload?.players?.max || 0),
        };
        serverStatusCache.data = data;
        serverStatusCache.expires = now + 60_000;
        return ctx.json(data);
      } catch {
        const fallback = { host: 'play.bananasmp.net', online: false, players: 0, max: 0 };
        serverStatusCache.data = fallback;
        serverStatusCache.expires = now + 30_000;
        return ctx.json(fallback);
      }
    },
  },
  {
    method: 'GET', path: /^\/api\/(feed-retry|delivery-retry)$/, session: false,
    async handle(ctx) {
      const { cronSecret, flushAllQueues } = ctx.app;
      if (!cronSecret || ctx.req.headers.authorization !== 'Bearer ' + cronSecret) fail(403, 'Forbidden.');
      await flushAllQueues();
      ctx.json({ ok: true });
    },
  },
];
