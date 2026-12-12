const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createHash } = require('node:crypto');
const sharp = require('sharp');
const { openDatabase, openHostedDatabase } = require('../server/db');
const { createServer } = require('../server/app');

async function setup(t, driver, { sendTradeMessage = null } = {}) {
  const db = driver === 'SQLite'
    ? openDatabase(':memory:')
    : await openHostedDatabase({ client: require('@libsql/client').createClient({ url: 'file::memory:' }) });

  const png = await sharp({ create: { width: 320, height: 180, channels: 3, background: '#9871b2' } }).png().toBuffer();
  const image = 'data:image/png;base64,' + png.toString('base64');
  const actors = {};
  for (const [index, name] of ['seller', 'buyer', 'other', 'admin'].entries()) {
    const id = (await db.prepare("INSERT INTO users(email,ign,password) VALUES(?,?,'')").run('discord:' + name, name + 'IGN')).lastInsertRowid;
    const discordId = '22345678901234567' + index;
    const token = String(index + 5).repeat(64);
    await db.prepare('INSERT INTO discord_links(user_id,discord_id,username,verified) VALUES(?,?,?,1)').run(id, discordId, name);
    await db.prepare("INSERT INTO sessions(token,user_id,expires,auth_method) VALUES(?,?,unixepoch()+3600,'discord')").run(createHash('sha256').update(token).digest('hex'), id);
    actors[name] = { id, discordId, cookie: 'banana_session=' + token };
  }

  const discordConfig = { clientId: '123456789012345678', adminIds: [actors.admin.discordId], redirectUri: 'http://127.0.0.1/api/discord/callback' };
  let flushNow;
  const server = createServer({
    db,
    discord: discordConfig,
    sendTradeMessage,
    postListing: null,
    checkMember: async () => true,
    background: promise => { flushNow = promise; },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  discordConfig.redirectUri = origin + '/api/discord/callback';
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
  });

  const request = async (path, actor, body, expected = 200) => {
    const response = await fetch(origin + '/api' + path, {
      headers: {
        ...(actor ? { cookie: actors[actor].cookie } : {}),
        ...(body === undefined ? {} : { origin, 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
    });
    const data = await response.json();
    assert.equal(response.status, expected, path + ': ' + JSON.stringify(data));
    return data;
  };

  const listingPayload = {
    catalogId: 'elytra', category: 'Rare', quantity: 1, wants: 'Dragon egg',
    rarityReason: 'Found aboard an End ship.', enchantments: [{ name: 'Mending', level: 1 }],
    durability: 98, screenshot: image,
  };
  const offerPayload = {
    items: [{
      catalogId: 'dragon-egg', category: 'Rare', quantity: 1,
      rarityReason: 'Dragon egg acquired in-game.', enchantments: [], durability: null, screenshot: image,
    }],
  };

  async function createApprovedListing() {
    const { id } = await request('/listings', 'seller', listingPayload, 201);
    await request(`/listings/${id}/approve`, 'admin', { proofReviewed: true });
    return id;
  }

  return { db, actors, request, offerPayload, createApprovedListing, waitBackground: () => flushNow };
}

for (const driver of ['SQLite', 'Turso']) {
  test(`${driver}: persistent DB rate limit blocks excessive login attempts`, async t => {
    const h = await setup(t, driver);
    for (let i = 0; i < 20; i++) {
      await h.request('/discord/login', null, {}, 200);
    }
    await h.request('/discord/login', null, {}, 429);
  });

  test(`${driver}: transactional notifications, isolation, and durable DM outbox handle blocked DMs`, async t => {
    let failMode = 'permanent';
    const delivered = [];
    const h = await setup(t, driver, {
      sendTradeMessage: async (discordId, tradeId, message) => {
        if (failMode === 'permanent') throw Object.assign(new Error('Cannot send messages to this user'), { discordStatus: 403 });
        if (failMode === 'transient') throw Object.assign(new Error('Discord 502'), { discordStatus: 502 });
        delivered.push({ discordId, tradeId, message });
      },
    });

    await h.request('/preferences/trade-notifications', 'seller', { enabled: true });
    const listingId = await h.createApprovedListing();
    const { tradeId } = await h.request(`/listings/${listingId}/request`, 'buyer', h.offerPayload);
    await h.waitBackground();

    // Seller has 2 notifications (listing_approved + offer_received); outsider sees 0 and cannot mark seller's read
    const sellerNotifs = await h.request('/notifications', 'seller');
    assert.equal(sellerNotifs.unreadCount, 2);
    const otherNotifs = await h.request('/notifications', 'other');
    assert.equal(otherNotifs.unreadCount, 0);
    await h.request('/notifications/read', 'other', { id: sellerNotifs.items[0].id }, 404);

    // Durable DM failed permanently (403) without losing the trade or website notification
    const adminView = await h.request('/admin', 'admin');
    assert.equal(adminView.outbox.dm.length, 1);
    assert.equal(adminView.outbox.dm[0].state, 'failed');
    assert.equal(adminView.outbox.dm[0].last_error, 'Discord HTTP 403');

    // Admin retries once DMs are unblocked
    failMode = 'ok';
    await h.request('/admin/outbox/retry', 'admin', {});
    assert.equal(delivered.length, 1);
    const afterRetry = await h.request('/admin', 'admin');
    assert.equal(afterRetry.outbox.dm[0].state, 'sent');

    // Mark all read
    await h.request('/notifications/read', 'seller', { all: true });
    assert.equal((await h.request('/notifications', 'seller')).unreadCount, 0);
  });

  test(`${driver}: arrangements, receipt timestamps, idempotent completion, and meta polling`, async t => {
    const h = await setup(t, driver);
    const listingId = await h.createApprovedListing();
    const { tradeId } = await h.request(`/listings/${listingId}/request`, 'buyer', h.offerPayload);

    const metaBefore = await h.request(`/trades/${tradeId}?meta=1`, 'seller');
    await h.request(`/trades/${tradeId}/accept`, 'seller', { version: 0, agreementReviewed: true });
    const metaAfterAccept = await h.request(`/trades/${tradeId}?meta=1`, 'seller');
    assert.notEqual(metaBefore.stateKey, metaAfterAccept.stateKey);
    assert.equal(metaAfterAccept.status, 'accepted');

    // Propose & acknowledge private exchange arrangement
    await h.request(`/trades/${tradeId}/arrangement`, 'seller', {
      action: 'propose', location: '/warp spawn', meetingTime: '8:00 PM', timezone: 'UTC',
    });
    await h.request(`/trades/${tradeId}/arrangement`, 'seller', { action: 'acknowledge' }, 409);
    await h.request(`/trades/${tradeId}/arrangement`, 'buyer', { action: 'acknowledge' });
    const room = await h.request(`/trades/${tradeId}`, 'buyer');
    assert.equal(room.arrangement.location, '/warp spawn');
    assert.equal(room.arrangement.accepted_by, h.actors.buyer.id);

    // Receipt confirmation timestamps & idempotent completion
    await h.request(`/trades/${tradeId}/confirm`, 'buyer', {});
    await h.request(`/trades/${tradeId}/confirm`, 'buyer', {}); // duplicate no-op
    await h.request(`/trades/${tradeId}/confirm`, 'seller', {});
    const doneRoom = await h.request(`/trades/${tradeId}`, 'seller');
    assert.equal(doneRoom.trade.status, 'completed');
    assert.ok(doneRoom.trade.buyer_confirmed_at > 0);
    assert.ok(doneRoom.trade.seller_confirmed_at > 0);
    assert.ok(doneRoom.trade.completed_at > 0);
    const completedEvents = doneRoom.events.filter(e => e.label === 'Trade completed');
    assert.equal(completedEvents.length, 1);
  });

  test(`${driver}: mutual cancellation lifecycle and receipt/dispute race guards`, async t => {
    const h = await setup(t, driver);
    const listingId = await h.createApprovedListing();
    const { tradeId } = await h.request(`/listings/${listingId}/request`, 'buyer', h.offerPayload);
    await h.request(`/trades/${tradeId}/accept`, 'seller', { version: 0, agreementReviewed: true });

    // Request -> withdraw -> request -> decline -> request -> agree
    await h.request(`/trades/${tradeId}/cancellation`, 'buyer', { action: 'request', reason: 'Changed my mind about the timing.' });
    await h.request(`/trades/${tradeId}/confirm`, 'seller', {}, 409);
    await h.request(`/trades/${tradeId}/cancellation`, 'buyer', { action: 'withdraw' });
    await h.request(`/trades/${tradeId}/cancellation`, 'seller', { action: 'request', reason: 'Need to delay this trade.' });
    await h.request(`/trades/${tradeId}/cancellation`, 'buyer', { action: 'decline' });
    await h.request(`/trades/${tradeId}/cancellation`, 'buyer', { action: 'request', reason: 'Both agreed not to proceed.' });
    await h.request(`/trades/${tradeId}/cancellation`, 'seller', { action: 'agree' });

    const finalRoom = await h.request(`/trades/${tradeId}`, 'buyer');
    assert.equal(finalRoom.trade.status, 'cancelled');
    assert.equal(finalRoom.cancellation.status, 'agreed');
    // Listing was safely withdrawn and slot freed
    assert.deepEqual((await h.request('/me', 'seller')).slots, { used: 0, limit: 9 });

    // Cannot mutually cancel after either player confirmed receipt
    const listing2 = await h.createApprovedListing();
    const { tradeId: trade2 } = await h.request(`/listings/${listing2}/request`, 'buyer', h.offerPayload);
    await h.request(`/trades/${trade2}/accept`, 'seller', { version: 0, agreementReviewed: true });
    await h.request(`/trades/${trade2}/confirm`, 'buyer', {});
    await h.request(`/trades/${trade2}/cancellation`, 'seller', { action: 'request', reason: 'Too late to cancel.' }, 409);
  });
}
