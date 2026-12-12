// Discord integration for the website. Uses Discord's HTTP API directly, so no
// gateway process (bot) is required for sign-in, role checks, DMs, or Trade Radar.
const API = 'https://discord.com/api/v10';
const snowflake = value => /^\d{17,20}$/.test(value || '');

function configuredDiscord(env = process.env) {
  const { DISCORD_CLIENT_ID: clientId, DISCORD_CLIENT_SECRET: clientSecret, DISCORD_REDIRECT_URI: redirectUri, GUILD_ID: guildId } = env;
  if (!snowflake(clientId) || !clientSecret || !redirectUri || !snowflake(guildId)) return null;
  const url = new URL(redirectUri);
  if (url.pathname !== '/api/discord/callback' || url.search || url.hash || url.username || url.password ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)))) {
    throw new Error('Set DISCORD_REDIRECT_URI to the website callback URL.');
  }
  const adminIds = (env.DISCORD_ADMIN_USER_IDS || '').split(',').map(value => value.trim()).filter(Boolean);
  if (adminIds.some(value => !snowflake(value))) throw new Error('DISCORD_ADMIN_USER_IDS must contain Discord user IDs.');
  const feedChannelId = env.DISCORD_TRADE_FEED_CHANNEL_ID || null;
  const tradeRadarRoleId = env.DISCORD_TRADE_RADAR_ROLE_ID || null;
  if ([feedChannelId, tradeRadarRoleId].some(value => value && !snowflake(value))) throw new Error('Set numeric Trade Radar channel and role IDs.');
  const verifiedRoleId = env.DISCORD_VERIFIED_ROLE_ID;
  return {
    clientId, clientSecret, redirectUri, guildId, adminIds, feedChannelId, tradeRadarRoleId,
    botToken: env.DISCORD_TOKEN || null,
    inviteUrl: env.DISCORD_INVITE_URL || 'https://discord.gg/bananasmp',
    roleId: () => {
      if (!snowflake(verifiedRoleId)) throw new Error('Configure DISCORD_VERIFIED_ROLE_ID.');
      return verifiedRoleId;
    },
  };
}

function authorize(config, state) {
  return 'https://discord.com/oauth2/authorize?' + new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code',
    scope: 'identify guilds.members.read', state,
  });
}

async function discordIdentity(config, code, request = fetch) {
  const tokenResponse = await request(API + '/oauth2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId, client_secret: config.clientSecret,
      grant_type: 'authorization_code', code, redirect_uri: config.redirectUri,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!tokenResponse.ok) throw new Error('Discord authorization exchange failed.');
  const { access_token: accessToken } = await tokenResponse.json();
  if (!accessToken) throw new Error('Discord authorization exchange failed.');
  const get = route => request(API + route, { headers: { Authorization: 'Bearer ' + accessToken }, signal: AbortSignal.timeout(8000) });
  const [profile, membership] = await Promise.all([get('/users/@me'), get('/users/@me/guilds/' + config.guildId + '/member')]);
  if (!profile.ok || (!membership.ok && membership.status !== 404)) throw new Error('Discord membership lookup failed.');
  const user = await profile.json();
  const member = membership.ok ? await membership.json() : null;
  if (!snowflake(user.id) || typeof user.username !== 'string' || user.bot) throw new Error('Discord returned an invalid identity.');
  return {
    id: user.id, username: user.username, avatar: typeof user.avatar === 'string' ? user.avatar : null,
    verified: Boolean(member && !member.pending && member.roles?.includes(config.roleId())),
  };
}

async function botRequest(config, method, route, body) {
  if (!config?.botToken) throw new Error('Bot token missing.');
  const response = await fetch(API + route, {
    method,
    headers: { Authorization: 'Bot ' + config.botToken, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000), redirect: 'error',
  });
  if (!response.ok) throw Object.assign(new Error('Discord request failed.'), { discordStatus: response.status });
  return response.status === 204 ? null : response.json();
}

async function verifiedMember(config, userId) {
  if (!config?.botToken) throw new Error('Bot token missing.');
  let member;
  try { member = await botRequest(config, 'GET', '/guilds/' + config.guildId + '/members/' + userId); }
  catch (error) { if (error.discordStatus === 404) return false; throw error; }
  return Boolean(!member.pending && !(Date.parse(member.communication_disabled_until) > Date.now()) && member.roles?.includes(config.roleId()));
}

function tradeMessenger(config) {
  if (!config?.botToken) return null;
  return async (recipient, tradeId, message) => {
    const channel = await botRequest(config, 'POST', '/users/@me/channels', { recipient_id: recipient });
    const url = new URL('/trade/' + tradeId, config.redirectUri);
    await botRequest(config, 'POST', '/channels/' + channel.id + '/messages', {
      content: `**BananaSMP Trading Hub** · Trade #${tradeId}\n${message}\n<${url}>`,
      allowed_mentions: { parse: [] },
    });
  };
}

function listingMessenger(config) {
  if (!config?.botToken) return null;
  return async listing => {
    const channel = config.feedChannelId;
    const role = config.tradeRadarRoleId;
    if (!channel || !role) throw new Error('Trade Radar is not configured.');
    const url = new URL('/listing/' + listing.id, config.redirectUri);
    await botRequest(config, 'POST', '/channels/' + channel + '/messages', {
      content: `<@&${role}>`,
      embeds: [{
        title: listing.item, url: url.href, color: 0xc06bff,
        description: 'New staff-approved marketplace listing',
        fields: [
          { name: 'Category', value: listing.category, inline: true },
          { name: 'Quantity', value: String(listing.quantity), inline: true },
          { name: 'Seller IGN', value: listing.seller, inline: true },
          { name: 'Looking for', value: listing.wants },
        ],
      }],
      allowed_mentions: { parse: [], roles: [role] },
      nonce: `listing-${listing.id}`, enforce_nonce: true,
    });
  };
}

module.exports = { configuredDiscord, authorize, discordIdentity, verifiedMember, tradeMessenger, listingMessenger };
