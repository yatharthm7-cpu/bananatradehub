const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { ensureDefaultValues, ensureDefaultCurrencies } = require('../server/seed-values');
const { loadCommands, commandJson } = require('../bot/commands');
const { readBotConfig } = require('../bot/config');
const { getCurrenciesAndFee } = require('../bot/db');
const { parseTradeExpression } = require('../bot/embeds');

function mockInteraction({ userId = '111111111111111111', username = 'PlayerOne', subcommand = null, strings = {}, numbers = {}, integers = {}, customId = '' } = {}) {
  const replies = [];
  return {
    user: { id: userId, username },
    customId,
    replies,
    options: {
      getSubcommand: () => subcommand,
      getString: name => (name in strings ? strings[name] : null),
      getNumber: name => (name in numbers ? numbers[name] : null),
      getInteger: name => (name in integers ? integers[name] : null),
      getFocused: () => strings._focused || '',
    },
    reply: async payload => { replies.push({ type: 'reply', payload }); return payload; },
    update: async payload => { replies.push({ type: 'update', payload }); return payload; },
    respond: async list => { replies.push({ type: 'autocomplete', payload: list }); return list; },
  };
}

test('bot registers all 13 slash commands with valid Discord JSON', () => {
  const commands = loadCommands();
  const json = commandJson();
  assert.equal(commands.size, 13);
  assert.equal(json.length, 13);
  const names = new Set(json.map(c => c.name));
  assert.equal(names.size, 13);
  for (const expected of ['value', 'values', 'changes', 'calc', 'convert', 'trades', 'middleman', 'wfl', 'profile', 'link', 'server', 'admin', 'help']) {
    assert.ok(names.has(expected), `Missing command /${expected}`);
  }
});

test('bot trade parser calculates items and currencies in Compressed Coins', async t => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  await ensureDefaultValues(db);
  await ensureDefaultCurrencies(db);

  const items = await db.prepare('SELECT * FROM value_items').all();
  const { currencies } = await getCurrenciesAndFee(db);

  // 2x Elytra (9 CC) + 1 Compact (9 CC) = 18 CC
  const parsed = parseTradeExpression('2x Elytra, 1 Compact', items, currencies);
  assert.equal(parsed.total, 18);
  assert.equal(parsed.unknown.length, 0);

  // 1x Dragon Egg (9 CC) + 2 End (8 CC) + 1 CC = 18 CC
  const parsed2 = parseTradeExpression('1x Dragon Egg + 2 End + 1 CC', items, currencies);
  assert.equal(parsed2.total, 18);
  assert.equal(parsed2.unknown.length, 0);
});

test('bot commands link IGN, calculate trades, run middleman, vote W/F/L & enforce admin-only rates', async t => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  await ensureDefaultValues(db);
  await ensureDefaultCurrencies(db);

  const adminId = '999999999999999999';
  const config = readBotConfig({ DISCORD_ADMIN_USER_IDS: adminId, SITE_URL: 'https://bananatradehub.vercel.app' });
  const commands = loadCommands();
  const ctx = { db, config, client: null };

  // 1. /link
  const linkIx = mockInteraction({ strings: { ign: 'BananaTrader' } });
  await commands.get('link').execute(linkIx, ctx);
  assert.match(linkIx.replies[0].payload.embeds[0].data.title, /Linked/);

  // 2. /value autocomplete & lookup
  const acIx = mockInteraction({ strings: { _focused: 'dragon' } });
  await commands.get('value').autocomplete(acIx, ctx);
  assert.equal(acIx.replies[0].payload[0].value, 'Dragon Egg');

  const valIx = mockInteraction({ strings: { item: 'Dragon Egg' } });
  await commands.get('value').execute(valIx, ctx);
  assert.match(valIx.replies[0].payload.embeds[0].data.title, /Dragon Egg/);

  // 3. /calc
  const calcIx = mockInteraction({ strings: { give: '2x Elytra', get: '1x Dragon Egg' } });
  await commands.get('calc').execute(calcIx, ctx);
  assert.match(calcIx.replies[0].payload.embeds[0].data.title, /FAIR TRADE/);

  // 4. /middleman request + staff claim + complete
  const mmReqIx = mockInteraction({
    subcommand: 'request',
    strings: { counterpart_ign: 'Steve_PvP', items: '2x Elytra for Dragon Egg', fee_payer: 'split' },
    numbers: { estimated_cc: 9 },
  });
  await commands.get('middleman').execute(mmReqIx, ctx);
  assert.match(mmReqIx.replies[0].payload.embeds[0].data.title, /Middleman Request #1/);

  // Non-admin blocked from claiming
  const badClaimIx = mockInteraction({ subcommand: 'claim', integers: { id: 1 } });
  await commands.get('middleman').execute(badClaimIx, ctx);
  assert.match(badClaimIx.replies[0].payload.content, /Only authorized/);

  // Admin claims & completes
  const claimIx = mockInteraction({ userId: adminId, username: 'StaffOne', subcommand: 'claim', integers: { id: 1 } });
  await commands.get('middleman').execute(claimIx, ctx);
  assert.match(claimIx.replies[0].payload.embeds[0].data.title, /Claimed/);

  const doneIx = mockInteraction({ userId: adminId, username: 'StaffOne', subcommand: 'complete', integers: { id: 1 } });
  await commands.get('middleman').execute(doneIx, ctx);
  assert.match(doneIx.replies[0].payload.embeds[0].data.title, /Completed/);

  // 5. /wfl post + vote button
  const wflIx = mockInteraction({ strings: { give: '2x Elytra', get: '1x Dragon Egg', note: 'Fair?' } });
  await commands.get('wfl').execute(wflIx, ctx);
  assert.match(wflIx.replies[0].payload.embeds[0].data.title, /W \/ F \/ L Poll #1/);

  const voteIx = mockInteraction({ customId: 'wfl:1:win' });
  await commands.get('wfl').handleButton(voteIx, ctx);
  assert.match(voteIx.replies[0].payload.embeds[0].data.fields[2].value, /Win:\*\* 1/);

  // 6. /admin enforces admin-only fee & rate edits
  const nonAdminFee = mockInteraction({ subcommand: 'set-fee', numbers: { percent: 1 } });
  await commands.get('admin').execute(nonAdminFee, ctx);
  assert.match(nonAdminFee.replies[0].payload.content, /Administrator access required/);

  const adminFee = mockInteraction({ userId: adminId, username: 'StaffOne', subcommand: 'set-fee', numbers: { percent: 18 } });
  await commands.get('admin').execute(adminFee, ctx);
  const { middlemanFeePercent } = await getCurrenciesAndFee(db);
  assert.equal(middlemanFeePercent, 18);
});
