// Clean HTTP router & server factory for BananaSMP Trading Hub.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { openDatabase } = require('./db');
const { configuredDiscord, discordIdentity, verifiedMember, tradeMessenger, listingMessenger } = require('./discord');
const { createMinecraftSkins } = require('./minecraft-skins');
const { digest, fail, hexCookie, readBody, sendJson } = require('./http');
const { createServices } = require('./services');

const routes = [
  ...require('./routes/media'),
  ...require('./routes/auth'),
  ...require('./routes/account'),
  ...require('./routes/listings'),
  ...require('./routes/trades'),
  ...require('./routes/disputes'),
  ...require('./routes/admin'),
  ...require('./routes/values'),
  ...require('./routes/middleman'),
  ...require('./routes/players'),
  ...require('./routes/wfl'),
];

const distDir = path.join(__dirname, '..', 'dist');
const assetsDir = path.join(__dirname, '..', 'assets');
const staticFiles = {
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/app.js.map': ['app.js.map', 'application/json; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/logo.png': ['logo.png', 'image/png'],
  '/banner.png': ['banner.png', 'image/png'],
  '/banner-hero.png': ['banner-hero.png', 'image/png'],
};
const assetFallback = {
  '/logo.png': 'BananaSMP_Icon.png',
  '/banner.png': 'BananaSMP_Banner.png',
  '/banner-hero.png': 'BananaSMP_Banner.png',
};

const SPA_PATHS = new Set(['/', '/admin', '/trades', '/post', '/guide', '/verify', '/values', '/changes', '/calculator', '/trades-board', '/middleman', '/wfl']);

function readStatic(route) {
  const isSpaPage = SPA_PATHS.has(route) ||
    /^\/trade\/\d+$/.test(route) ||
    /^\/listing\/\d+$/.test(route) ||
    /^\/values\/\d+$/.test(route) ||
    /^\/middleman\/\d+$/.test(route) ||
    /^\/player\/[A-Za-z0-9_]{3,16}$/.test(route);
  if (isSpaPage) {
    const distHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(distHtml)) return ['text/html; charset=utf-8', fs.readFileSync(distHtml)];
    return ['text/html; charset=utf-8', fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'))];
  }
  const entry = staticFiles[route];
  if (!entry) return null;
  const distFile = path.join(distDir, entry[0]);
  if (fs.existsSync(distFile)) return [entry[1], fs.readFileSync(distFile)];
  const fallbackName = assetFallback[route];
  if (fallbackName) {
    const fallbackFile = path.join(assetsDir, fallbackName);
    if (fs.existsSync(fallbackFile)) return [entry[1], fs.readFileSync(fallbackFile)];
  }
  return null;
}

function createHandler({
  db = openDatabase(), secure = false, discord = null, identify = discordIdentity,
  checkMember = verifiedMember, sendTradeMessage = tradeMessenger(discord), postListing = listingMessenger(discord),
  background = promise => void promise, cronSecret = null, clientAddress = req => req.socket.remoteAddress,
  minecraftSkins = createMinecraftSkins(),
} = {}) {
  const adminIds = new Set(discord?.adminIds || []);
  const services = createServices({ db, sendTradeMessage, postListing, background });

  function setSession(res, token, seconds) {
    res.setHeader('Set-Cookie', `banana_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}${secure ? '; Secure' : ''}`);
  }

  const app = {
    ...services, discord, identify, checkMember, sendTradeMessage, postListing,
    background, cronSecret, clientAddress, minecraftSkins, adminIds, secure, setSession,
  };

  const handler = async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob: https://cdn.discordapp.com; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");

    const json = (payload, status = 200) => sendJson(res, payload, status);

    try {
      const url = new URL(req.url, 'http://localhost');
      const route = url.pathname;

      if (!route.startsWith('/api/')) {
        if (req.method !== 'GET') fail(404, 'Page not found.');
        const asset = readStatic(route);
        if (!asset) fail(404, 'Page not found.');
        res.writeHead(200, { 'Content-Type': asset[0] });
        return res.end(asset[1]);
      }

      const matchRoute = routes.find(entry => {
        if (entry.method !== req.method) return false;
        return typeof entry.path === 'string' ? entry.path === route : entry.path.test(route);
      });

      let token = null;
      let session = null;
      let current = null;
      let user = null;

      const loadSession = async () => {
        token = hexCookie(req, 'banana_session');
        session = token && digest(token);
        current = session && await db.prepare(`SELECT u.id,u.ign,l.discord_id FROM sessions s JOIN users u ON u.id=s.user_id
          JOIN discord_links l ON l.user_id=u.id
          WHERE s.token=? AND s.auth_method='discord' AND s.expires>unixepoch() AND u.suspended=0`).get(session);
        user = current && { id: current.id, ign: current.ign, role: adminIds.has(current.discord_id) ? 'admin' : 'member' };
      };

      if (matchRoute?.session !== false) await loadSession();

      const requireUser = async () => {
        if (!user) fail(401, 'Sign in to continue.');
        const stillValid = await db.prepare(`SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id
          WHERE s.token=? AND s.expires>unixepoch() AND u.suspended=0`).get(session);
        if (!stillValid) fail(401, 'Sign in to continue.');
      };
      const requireAdmin = async () => {
        await requireUser();
        if (user.role !== 'admin') fail(403, 'Administrator access required.');
      };
      const requireVerified = async () => {
        let verified;
        try { verified = await checkMember(discord, current.discord_id); }
        catch { fail(503, 'Discord verification is temporarily unavailable. Try again shortly.'); }
        await requireUser();
        await db.prepare('UPDATE discord_links SET verified=?,checked=unixepoch() WHERE user_id=?').run(Number(verified), user.id);
        if (!verified) fail(403, 'Verify in BananaSMP Discord to unlock listings and offers.');
      };

      if (req.method === 'GET') {
        if (!matchRoute) fail(404, 'Endpoint not found.');
        if (matchRoute.auth === 'user') await requireUser();
        if (matchRoute.auth === 'admin') await requireAdmin();
        const params = typeof matchRoute.path === 'string' ? [route] : matchRoute.path.exec(route);
        return await matchRoute.handle({ req, res, url, app, user, session, json, requireUser, requireAdmin, requireVerified }, params);
      }

      if (req.method !== 'POST') fail(405, 'Method not allowed.');
      const origin = req.headers.origin;
      const expectedOrigin = secure && discord ? new URL(discord.redirectUri).origin : `${secure ? 'https' : 'http'}://${req.headers.host}`;
      if (origin !== expectedOrigin || req.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Invalid request origin.');

      const uploadLimit = typeof matchRoute?.upload === 'function' ? matchRoute.upload(route) : matchRoute?.upload;
      const body = await readBody(req, uploadLimit);

      if (matchRoute?.auth === 'none') {
        const params = typeof matchRoute.path === 'string' ? [route] : matchRoute.path.exec(route);
        return await matchRoute.handle({ req, res, url, body, app, user, session, json, requireUser, requireAdmin, requireVerified }, params);
      }

      await requireUser();
      const skipIgn = matchRoute?.ignRequired === false || route === '/api/profile' || route === '/api/preferences/trade-notifications' || route.startsWith('/api/notifications/');
      if (!skipIgn && !user.ign) fail(409, 'Set your Minecraft IGN in My trades first.');

      if (!matchRoute) fail(404, 'Endpoint not found.');
      if (matchRoute.auth === 'admin') await requireAdmin();
      const params = typeof matchRoute.path === 'string' ? [route] : matchRoute.path.exec(route);
      return await matchRoute.handle({ req, res, url, body, app, user, session, json, requireUser, requireAdmin, requireVerified }, params);
    } catch (error) {
      if (!error.status) console.error('Marketplace request failed:', error.code || error.name, error.message);
      if (!res.headersSent) json({ error: error.status ? error.message : 'Something went wrong.' }, error.status || 500);
      else res.end();
    }
  };

  return {
    handler,
    flushListingFeed: services.flushListingFeed,
    flushDmOutbox: services.flushDmOutbox,
    flushAllQueues: services.flushAllQueues,
    feedEnabled: Boolean(postListing),
  };
}

function createServer(options) {
  const { handler, flushAllQueues, feedEnabled } = createHandler(options);
  const server = http.createServer(handler);
  if (feedEnabled || options?.sendTradeMessage) {
    let timer;
    server.once('listening', () => {
      timer = setInterval(() => void flushAllQueues(), 15000);
      timer.unref();
    });
    server.once('close', () => clearInterval(timer));
  }
  return server;
}

if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
  const port = Number(process.env.WEB_PORT || 3000);
  createServer({ discord: configuredDiscord() }).listen(port, '127.0.0.1', () => {
    console.log(`BananaSMP Trading Hub listening on http://127.0.0.1:${port}`);
  });
}

module.exports = { createServer, createHandler };
