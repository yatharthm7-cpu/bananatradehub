const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createHash } = require('node:crypto');
const { openDatabase, openHostedDatabase } = require('../server/db');
const { createServer } = require('../server/app');

async function setup(t, driver) {
  const db = driver === 'SQLite'
    ? openDatabase(':memory:')
    : await openHostedDatabase({ client: require('@libsql/client').createClient({ url: 'file::memory:' }) });

  const actors = {};
  for (const [index, name] of ['seller', 'buyer', 'outsider', 'admin'].entries()) {
    const id = (await db.prepare("INSERT INTO users(email,ign,password) VALUES(?,?,'')").run('discord:' + name, name + 'IGN')).lastInsertRowid;
    const discordId = '32345678901234567' + index;
    const token = String(index + 1).repeat(64);
    await db.prepare('INSERT INTO discord_links(user_id,discord_id,username,verified) VALUES(?,?,?,1)').run(id, discordId, name);
    await db.prepare("INSERT INTO sessions(token,user_id,expires,auth_method) VALUES(?,?,unixepoch()+3600,'discord')").run(createHash('sha256').update(token).digest('hex'), id);
    actors[name] = { id, discordId, cookie: 'banana_session=' + token };
  }

  const server = createServer({
    db,
    discord: { clientId: '123456789012345678', adminIds: [actors.admin.discordId], redirectUri: 'http://127.0.0.1/api/discord/callback' },
    sendTradeMessage: null,
    postListing: null,
    checkMember: async () => true,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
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

  return { db, actors, request };
}

for (const driver of ['SQLite', 'Turso']) {
  test(`${driver}: starter BoxPvP value list seeds idempotently and admin updates record value changes`, async t => {
    const h = await setup(t, driver);

    const first = await h.request('/values');
    assert.equal(first.items.length, 10);
    assert.equal(first.recentChanges.length, 4);

    // Second read does not duplicate starter seed
    const second = await h.request('/values');
    assert.equal(second.items.length, 10);
    assert.equal(second.recentChanges.length, 4);

    // Non-admin blocked from editing values
    await h.request('/admin/values', 'seller', { name: 'Test Item', category: 'Rare', value: 100, demand: 'Low' }, 403);

    // Admin adds a new item and updates an existing item (in Compressed Coins)
    const added = await h.request('/admin/values', 'admin', {
      name: 'Netherite Chestplate', category: 'Gear', value: 1.8, demand: 'High', note: 'Added to BoxPvP list',
    });
    assert.ok(added.id > 0);

    const elytra = first.items.find(i => i.name === 'Elytra');
    await h.request('/admin/values', 'admin', {
      id: elytra.id, name: 'Elytra', category: 'Rare', value: 5, demand: 'High', note: 'Weekend event demand',
    });

    const after = await h.request('/values');
    assert.equal(after.items.length, 11);
    const updatedElytra = after.items.find(i => i.id === elytra.id);
    assert.equal(updatedElytra.value, 5);
    assert.equal(updatedElytra.trend, 'up');

    const changes = await h.request('/value-changes');
    assert.equal(changes[0].item_name, 'Elytra');
    assert.equal(changes[0].old_value, 4.5);
    assert.equal(changes[0].new_value, 5);

    const stats = await h.request('/hub-stats');
    assert.equal(stats.itemsValued, 11);
    assert.equal(stats.middlemanFeePercent, 15);

    // Currencies & global fee setting
    const curRes = await h.request('/currencies');
    assert.equal(curRes.currencies.length, 3);
    assert.equal(curRes.currencies[0].name, 'Compressed Coin');
    await h.request('/admin/currencies', 'seller', { id: curRes.currencies[1].id, name: 'Hack', rate: 2 }, 403);
    await h.request('/admin/currencies', 'admin', { id: curRes.currencies[1].id, name: 'Compact Compressed Coin', rate: 10 });
    await h.request('/admin/settings', 'admin', { middlemanFeePercent: 4 });
    const updatedCur = await h.request('/currencies');
    assert.equal(updatedCur.currencies[1].rate, 10);
    assert.equal(updatedCur.middlemanFeePercent, 4);
  });

  test(`${driver}: middleman requests enforce ownership, notifications, and admin claim/completion`, async t => {
    const h = await setup(t, driver);

    // Cannot request middleman with yourself
    await h.request('/middleman', 'seller', {
      counterpartIgn: 'sellerIGN', itemsSummary: 'Elytra for Dragon Egg', estimatedValue: 9000, feePayer: 'split',
    }, 400);

    const created = await h.request('/middleman', 'seller', {
      counterpartIgn: 'buyerIGN', itemsSummary: '2x Elytra for Dragon Egg', estimatedValue: 9000, feePayer: 'split',
    }, 201);
    assert.ok(created.id > 0);

    // Both requester and counterpart see the request; outsider does not
    const sellerList = await h.request('/middleman', 'seller');
    const buyerList = await h.request('/middleman', 'buyer');
    const outsiderList = await h.request('/middleman', 'outsider');
    assert.equal(sellerList.length, 1);
    assert.equal(buyerList.length, 1);
    assert.equal(outsiderList.length, 0);

    // Outsider cannot cancel
    await h.request(`/middleman/${created.id}/cancel`, 'outsider', {}, 403);
    // Non-admin cannot claim
    await h.request(`/middleman/${created.id}/claim`, 'buyer', {}, 403);

    // Admin claims and completes
    await h.request(`/middleman/${created.id}/claim`, 'admin', {});
    // Requester cannot cancel directly once claimed by staff
    await h.request(`/middleman/${created.id}/cancel`, 'seller', {}, 409);

    await h.request(`/middleman/${created.id}/complete`, 'admin', { resolutionNote: 'Both sides confirmed in-game.' });
    const finalStats = await h.request('/hub-stats');
    assert.equal(finalStats.completedMiddleman, 1);
  });

  test(`${driver}: watchlist alerts, player profiles, and live middleman rooms enforce permissions`, async t => {
    const h = await setup(t, driver);

    // 1. Value detail & watchlist alert on price drop
    const { items } = await h.request('/values');
    const elytra = items.find(i => i.name === 'Elytra');
    assert.ok(elytra.history.length >= 2);

    await h.request(`/values/${elytra.id}/watch`, 'buyer', { targetValue: 4 });
    const detail = await h.request(`/values/${elytra.id}`, 'buyer');
    assert.equal(detail.watch.target_value, 4);

    // Update above target does not notify; update at/below target notifies buyer
    await h.request('/admin/values', 'admin', {
      id: elytra.id, name: 'Elytra', category: 'Rare', value: 4.2, demand: 'High', note: 'Minor dip',
    });
    assert.equal((await h.request('/notifications', 'buyer')).unreadCount, 0);

    await h.request('/admin/values', 'admin', {
      id: elytra.id, name: 'Elytra', category: 'Rare', value: 3.9, demand: 'High', note: 'Target reached',
    });
    const buyerNotifs = await h.request('/notifications', 'buyer');
    assert.equal(buyerNotifs.unreadCount, 1);
    assert.equal(buyerNotifs.items[0].href, `/values/${elytra.id}`);

    // 2. Live Middleman Room: confirm, claim, hold, chat, complete, and roster
    const { id: mmId } = await h.request('/middleman', 'seller', {
      counterpartIgn: 'buyerIGN', itemsSummary: 'Elytra for Beacon', estimatedValue: 4000, feePayer: 'split',
    }, 201);
    await h.request(`/middleman/${mmId}`, 'outsider', undefined, 404);
    await h.request(`/middleman/${mmId}/confirm`, 'outsider', {}, 403);
    await h.request(`/middleman/${mmId}/confirm`, 'buyer', {});
    await h.request(`/middleman/${mmId}/claim`, 'admin', {});
    await h.request(`/middleman/${mmId}/hold`, 'admin', {});
    await h.request(`/middleman/${mmId}/message`, 'buyer', { body: 'At /warp spawn now' });
    await h.request(`/middleman/${mmId}/message`, 'outsider', { body: 'Sneaking in' }, 404);
    const room = await h.request(`/middleman/${mmId}`, 'seller');
    assert.equal(room.request.counterpart_confirmed, 1);
    assert.equal(room.request.items_held, 1);
    assert.equal(room.messages.length, 1);
    await h.request(`/middleman/${mmId}/complete`, 'admin', {});

    const roster = await h.request('/middleman/roster');
    assert.equal(roster.length, 1);
    assert.equal(roster[0].completedDeals, 1);

    // 3. Player profile counts
    const buyerProfile = await h.request('/players/buyerIGN');
    assert.equal(buyerProfile.registered, true);
    assert.equal(buyerProfile.completedMiddleman, 1);
    const unknownProfile = await h.request('/players/NotRegistered99');
    assert.equal(unknownProfile.registered, false);
    assert.equal(unknownProfile.completedTrades, 0);

    // 4. Community W/F/L feed, voting, and custom item tags
    const kit = await h.request('/admin/values', 'admin', {
      name: 'Banana Lord Kit', category: 'Custom Kits', value: 12.5, demand: 'High', tags: 'Season 4, Full Prot V',
    });
    assert.ok(kit.id > 0);
    const wfl = await h.request('/wfl', 'buyer', {
      giveSummary: '1x Compact Compressed Coin', getSummary: '2x Elytra', giveTotal: 9, getTotal: 9, note: 'Quick deal',
    }, 201);
    await h.request(`/wfl/${wfl.id}/vote`, 'seller', { vote: 'win' });
    await h.request(`/wfl/${wfl.id}/vote`, 'buyer', { vote: 'fair' });
    await h.request(`/wfl/${wfl.id}/delete`, 'outsider', {}, 403);
    const feed = await h.request('/wfl', 'buyer');
    assert.equal(feed.length, 1);
    assert.equal(feed[0].wins, 1);
    assert.equal(feed[0].fairs, 1);
    assert.equal(feed[0].myVote, 'fair');
    await h.request(`/wfl/${wfl.id}/delete`, 'buyer', {});
    assert.equal((await h.request('/wfl')).length, 0);
  });
}
