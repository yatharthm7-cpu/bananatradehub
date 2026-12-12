// Discord-only sign-in, session lookup, and sign-out.
const { randomBytes } = require('node:crypto');
const { digest, fail, hexCookie, redirect } = require('../http');
const { transaction } = require('../db');
const { authorize } = require('../discord');

const SESSION_SECONDS = 86400;

module.exports = [
  {
    method: 'GET', path: '/api/session',
    async handle(ctx) {
      const { db, discord, sendTradeMessage } = ctx.app;
      const { user } = ctx;
      ctx.json({
        user: user || null,
        discordEnabled: Boolean(discord),
        inviteUrl: discord?.inviteUrl || null,
        notificationsAvailable: Boolean(sendTradeMessage),
        tradeNotifications: Boolean(user && await db.prepare('SELECT 1 FROM trade_notification_preferences WHERE user_id=?').get(user.id)),
        unreadNotifications: user ? (await db.prepare('SELECT count(*) AS count FROM notifications WHERE user_id=? AND read_at IS NULL').get(user.id)).count : 0,
        discord: user ? (await db.prepare('SELECT discord_id AS id,username,avatar,verified,checked FROM discord_links WHERE user_id=?').get(user.id)) || null : null,
      });
    },
  },
  {
    method: 'GET', path: '/api/discord/callback',
    async handle(ctx) {
      const { db, discord, identify, adminIds, setSession } = ctx.app;
      const { req, res, url, session } = ctx;
      if (!discord) fail(503, 'Discord sign-in is unavailable.');
      const nonce = hexCookie(req, 'banana_oauth');
      const state = url.searchParams.get('state');
      if (!nonce || !state || !(await db.prepare('DELETE FROM oauth_states WHERE state=? AND session=? AND expires>unixepoch()').run(digest(state), digest(nonce))).changes) {
        fail(403, 'This Discord sign-in expired. Start again from the marketplace.');
      }
      const finish = (result, admin = false) => redirect(res, (admin ? '/admin' : '/trades') + '?discord=' + result);
      const code = url.searchParams.get('code');
      if (!code) return finish('cancelled');
      let identity;
      try { identity = await identify(discord, code); } catch { return finish('failed'); }
      const admin = adminIds.has(identity.id);
      const nextToken = randomBytes(32).toString('hex');
      const signedIn = await transaction(db, async () => {
        const linked = await db.prepare('SELECT u.id,u.suspended FROM discord_links l JOIN users u ON u.id=l.user_id WHERE l.discord_id=?').get(identity.id);
        if (linked?.suspended) return false;
        // Keep existing account IDs and trade history. Older databases require email and password columns.
        const id = linked?.id ?? (await db.prepare("INSERT INTO users(email,ign,password) VALUES(?,'','')").run('discord:' + identity.id)).lastInsertRowid;
        await db.prepare('UPDATE users SET role=? WHERE id=?').run(admin ? 'admin' : 'member', id);
        await db.prepare(`INSERT INTO discord_links(user_id,discord_id,username,verified,avatar) VALUES(?,?,?,?,?)
          ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,verified=excluded.verified,avatar=excluded.avatar,checked=unixepoch()`)
          .run(id, identity.id, identity.username, Number(identity.verified), identity.avatar ?? null);
        if (session) await db.prepare('DELETE FROM sessions WHERE token=?').run(session);
        await db.prepare('DELETE FROM sessions WHERE expires<=unixepoch()').run();
        await db.prepare(`INSERT INTO sessions(token,user_id,expires,auth_method) VALUES(?,?,unixepoch()+${SESSION_SECONDS},'discord')`).run(digest(nextToken), id);
        return true;
      });
      if (!signedIn) return finish('suspended');
      setSession(res, nextToken, SESSION_SECONDS);
      return finish('linked', admin);
    },
  },
  {
    method: 'POST', path: '/api/discord/login', auth: 'none',
    async handle(ctx) {
      const { db, discord, clientAddress, rateLimit, secure } = ctx.app;
      if (!discord) fail(503, 'Discord sign-in is unavailable until the server owner configures it.');
      const expectedOrigin = new URL(discord.redirectUri).origin;
      if (ctx.req.headers.origin !== expectedOrigin) fail(400, 'Open the marketplace at ' + expectedOrigin + ' to sign in.');
      await rateLimit('login:' + digest(String(clientAddress(ctx.req) || 'unknown')), 20, 600);
      const state = randomBytes(32).toString('hex');
      const nonce = randomBytes(32).toString('hex');
      await db.prepare('DELETE FROM oauth_states WHERE expires<=unixepoch()').run();
      await db.prepare('INSERT INTO oauth_states VALUES(?,?,unixepoch()+600)').run(digest(state), digest(nonce));
      ctx.res.setHeader('Set-Cookie', 'banana_oauth=' + nonce + '; HttpOnly; SameSite=Lax; Path=/api/discord; Max-Age=600' + (secure ? '; Secure' : ''));
      ctx.json({ url: authorize(discord, state) });
    },
  },
  {
    method: 'POST', path: '/api/logout', auth: 'none',
    async handle(ctx) {
      if (ctx.session) await ctx.app.db.prepare('DELETE FROM sessions WHERE token=?').run(ctx.session);
      ctx.app.setSession(ctx.res, '', 0);
      ctx.json({ ok: true });
    },
  },
];
