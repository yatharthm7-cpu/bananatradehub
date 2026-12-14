// BoxPvP item value list, value change history, watchlist alerts, and admin CRUD.
const { fail, field } = require('../http');
const { transaction } = require('../db');
const { ensureDefaultValues, ensureDefaultCurrencies } = require('../seed-values');
const { publicListings } = require('../services');

const CATEGORIES = new Set(['Rare', 'P2W', 'Gear', 'Keys', 'Books', 'PvP', 'Utility', 'Custom Kits', 'Crates', 'Tags', 'Seasonal']);
const DEMANDS = new Set(['High', 'Mid', 'Low']);

module.exports = [
  {
    method: 'GET', path: '/api/hub-stats', session: false,
    async handle(ctx) {
      const { db } = ctx.app;
      await ensureDefaultValues(db);
      await ensureDefaultCurrencies(db);
      const itemsValued = (await db.prepare('SELECT count(*) AS total FROM value_items').get()).total;
      const completedTrades = (await db.prepare("SELECT count(*) AS total FROM trades WHERE status='completed'").get()).total;
      const openListings = (await db.prepare(
        `SELECT count(*) AS total FROM listings l JOIN users u ON u.id=l.seller_id
         WHERE l.status='open' AND u.suspended=0 AND EXISTS(SELECT 1 FROM listing_proofs p WHERE p.listing_id=l.id)`,
      ).get()).total;
      const completedMiddleman = (await db.prepare("SELECT count(*) AS total FROM middleman_requests WHERE status='completed'").get()).total;
      const feeRow = await db.prepare("SELECT value FROM app_meta WHERE key='middleman_fee_percent'").get();
      const middlemanFeePercent = feeRow ? Number(feeRow.value) : 15;
      ctx.json({
        itemsValued,
        completedTrades,
        openListings,
        completedMiddleman,
        middlemanFeePercent,
      });
    },
  },
  {
    method: 'GET', path: '/api/currencies', session: false,
    async handle(ctx) {
      const { db } = ctx.app;
      await ensureDefaultCurrencies(db);
      const currencies = await db.prepare('SELECT * FROM currencies ORDER BY sort_order ASC, id ASC').all();
      const feeRow = await db.prepare("SELECT value FROM app_meta WHERE key='middleman_fee_percent'").get();
      ctx.json({ currencies, middlemanFeePercent: feeRow ? Number(feeRow.value) : 15 });
    },
  },
  {
    method: 'POST', path: '/api/admin/currencies', auth: 'admin', ignRequired: false,
    async handle(ctx) {
      const { db, audit } = ctx.app;
      const { body, user } = ctx;
      await ensureDefaultCurrencies(db);
      const id = Number(body.id);
      if (!Number.isInteger(id) || id < 1) fail(400, 'Specify a valid currency.');
      const existing = await db.prepare('SELECT * FROM currencies WHERE id=?').get(id);
      if (!existing) fail(404, 'Currency not found.');
      const name = field(body.name ?? existing.name, 'Currency name', 2, 48);
      const rate = existing.sort_order === 0 ? 1 : Number(body.rate);
      if (!Number.isFinite(rate) || rate < 0.01 || rate > 1_000_000) fail(400, 'Rate must be between 0.01 and 1,000,000.');
      try {
        await db.prepare('UPDATE currencies SET name=?, rate=? WHERE id=?').run(name, rate, id);
      } catch {
        fail(409, 'A currency with that name already exists.');
      }
      await audit(user, `Currency updated: ${name} (rate ${rate})`, id);
      ctx.json({ ok: true });
    },
  },
  {
    method: 'POST', path: '/api/admin/settings', auth: 'admin', ignRequired: false,
    async handle(ctx) {
      const { db, audit } = ctx.app;
      const { body, user } = ctx;
      await ensureDefaultCurrencies(db);
      const fee = Number(body.middlemanFeePercent);
      if (!Number.isFinite(fee) || fee < 0 || fee > 50) fail(400, 'Middleman fee must be between 0% and 50%.');
      await db.prepare(
        "INSERT INTO app_meta(key,value) VALUES('middleman_fee_percent',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      ).run(String(Math.round(fee * 100) / 100));
      await audit(user, `Middleman fee set to ${fee}%`, 0);
      ctx.json({ ok: true });
    },
  },
  {
    method: 'GET', path: '/api/values',
    async handle(ctx) {
      const { db } = ctx.app;
      await ensureDefaultValues(db);
      const items = await db.prepare('SELECT * FROM value_items ORDER BY value DESC, name ASC').all();
      const recentChanges = await db.prepare('SELECT * FROM value_changes ORDER BY id DESC LIMIT 50').all();
      const allChanges = await db.prepare('SELECT item_id, old_value, new_value FROM value_changes ORDER BY id ASC').all();
      const historyMap = new Map();
      for (const ch of allChanges) {
        if (!ch.item_id) continue;
        const arr = historyMap.get(ch.item_id) || [];
        if (arr.length === 0) arr.push(ch.old_value);
        arr.push(ch.new_value);
        historyMap.set(ch.item_id, arr);
      }
      const enriched = items.map(item => {
        const pts = historyMap.get(item.id) || [item.value];
        if (pts[pts.length - 1] !== item.value) pts.push(item.value);
        return { ...item, history: pts.slice(-8) };
      });
      const watchedIds = ctx.user
        ? (await db.prepare('SELECT item_id FROM value_watchlist WHERE user_id=?').all(ctx.user.id)).map(r => r.item_id)
        : [];
      ctx.json({ items: enriched, recentChanges, watchedIds });
    },
  },
  {
    method: 'GET', path: /^\/api\/values\/(\d+)$/,
    async handle(ctx, [, rawId]) {
      const { db } = ctx.app;
      await ensureDefaultValues(db);
      const id = Number(rawId);
      const item = await db.prepare('SELECT * FROM value_items WHERE id=?').get(id);
      if (!item) fail(404, 'Value item not found.');
      const history = await db.prepare('SELECT * FROM value_changes WHERE item_id=? ORDER BY id ASC').all(id);
      const needle = `%${item.name.toLowerCase()}%`;
      const openListings = await db.prepare(
        publicListings + ' AND (lower(l.item) LIKE ? OR lower(l.wants) LIKE ?) ORDER BY l.id DESC LIMIT 12',
      ).all(needle, needle);
      const watch = ctx.user
        ? (await db.prepare('SELECT target_value FROM value_watchlist WHERE user_id=? AND item_id=?').get(ctx.user.id, id)) || null
        : null;
      ctx.json({ item, history, openListings, watch });
    },
  },
  {
    method: 'POST', path: /^\/api\/values\/(\d+)\/watch$/, auth: 'user', ignRequired: false,
    async handle(ctx, [, rawId]) {
      const { db } = ctx.app;
      const { body, user } = ctx;
      await ensureDefaultValues(db);
      const id = Number(rawId);
      const item = await db.prepare('SELECT id FROM value_items WHERE id=?').get(id);
      if (!item) fail(404, 'Value item not found.');

      if (body.watched === false) {
        await db.prepare('DELETE FROM value_watchlist WHERE user_id=? AND item_id=?').run(user.id, id);
        return ctx.json({ ok: true, watched: false });
      }
      let targetValue = null;
      if (body.targetValue !== undefined && body.targetValue !== null && body.targetValue !== '') {
        targetValue = Math.round(Number(body.targetValue) * 100) / 100;
        if (!Number.isFinite(targetValue) || targetValue < 0.01 || targetValue > 100_000_000) {
          fail(400, 'Target value must be between 0.01 and 100,000,000 Compressed Coins.');
        }
      }
      await db.prepare(
        `INSERT INTO value_watchlist(user_id,item_id,target_value) VALUES(?,?,?)
         ON CONFLICT(user_id,item_id) DO UPDATE SET target_value=excluded.target_value`,
      ).run(user.id, id, targetValue);
      ctx.json({ ok: true, watched: true, targetValue });
    },
  },
  {
    method: 'GET', path: '/api/value-changes', session: false,
    async handle(ctx) {
      const { db } = ctx.app;
      await ensureDefaultValues(db);
      const changes = await db.prepare('SELECT * FROM value_changes ORDER BY id DESC LIMIT 100').all();
      ctx.json(changes);
    },
  },
  {
    method: 'POST', path: '/api/admin/values', auth: 'admin', ignRequired: false,
    async handle(ctx) {
      const { db, audit, pushNotification, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      await ensureDefaultValues(db);

      const name = field(body.name, 'Item name', 2, 64);
      if (!CATEGORIES.has(body.category)) fail(400, 'Choose a valid category.');
      if (!DEMANDS.has(body.demand)) fail(400, 'Choose High, Mid, or Low demand.');
      const value = Math.round(Number(body.value) * 100) / 100;
      if (!Number.isFinite(value) || value < 0.01 || value > 100_000_000) fail(400, 'Value must be between 0.01 and 100,000,000 Compressed Coins.');
      const tags = field(body.tags ?? '', 'Enchantment / item tags', 0, 200);
      const note = field(body.note ?? '', 'Update note', 0, 240);

      let savedId;
      let notifyWatchers = false;
      await transaction(db, async () => {
        const id = body.id ? Number(body.id) : null;
        if (id) {
          const existing = await db.prepare('SELECT * FROM value_items WHERE id=?').get(id);
          if (!existing) fail(404, 'Value item not found.');
          const trend = value === existing.value ? existing.trend : value > existing.value ? 'up' : 'down';
          try {
            await db.prepare('UPDATE value_items SET name=?, category=?, value=?, demand=?, trend=?, tags=?, updated=unixepoch() WHERE id=?')
              .run(name, body.category, value, body.demand, trend, tags, id);
          } catch {
            fail(409, 'An item with that name already exists.');
          }
          if (value !== existing.value) {
            const changeRes = await db.prepare('INSERT INTO value_changes(item_id,item_name,old_value,new_value,note,actor) VALUES(?,?,?,?,?,?)')
              .run(id, name, existing.value, value, note || 'Staff value update', user.id);
            const watchers = await db.prepare(
              `SELECT w.user_id FROM value_watchlist w JOIN users u ON u.id=w.user_id
               WHERE w.item_id=? AND u.suspended=0 AND (w.target_value IS NULL OR ? <= w.target_value)`,
            ).all(id, value);
            for (const watcher of watchers) {
              await pushNotification({
                userId: watcher.user_id,
                eventKey: `watch:${id}:${changeRes.lastInsertRowid}:u:${watcher.user_id}`,
                kind: 'value_alert',
                title: `${name} value updated`,
                body: `${name} moved from ${existing.value.toLocaleString()} to ${value.toLocaleString()} Compressed Coins.`,
                href: `/values/${id}`,
                dmMessage: `Watchlist alert: ${name} is now ${value.toLocaleString()} Compressed Coins (was ${existing.value.toLocaleString()}).`,
              });
            }
            notifyWatchers = watchers.length > 0;
          }
          await audit(user, `Value updated: ${name} (${existing.value} -> ${value})`, id);
          savedId = id;
        } else {
          let inserted;
          try {
            inserted = await db.prepare("INSERT INTO value_items(name,category,value,demand,trend,tags) VALUES(?,?,?,?,'stable',?)")
              .run(name, body.category, value, body.demand, tags);
          } catch {
            fail(409, 'An item with that name already exists.');
          }
          savedId = inserted.lastInsertRowid;
          await db.prepare('INSERT INTO value_changes(item_id,item_name,old_value,new_value,note,actor) VALUES(?,?,?,?,?,?)')
            .run(savedId, name, value, value, note || 'Added to BoxPvP Value List', user.id);
          await audit(user, `Value added: ${name} (${value})`, savedId);
        }
      });

      if (notifyWatchers) triggerQueues();
      ctx.json({ ok: true, id: savedId });
    },
  },
  {
    method: 'POST', path: /^\/api\/admin\/values\/(\d+)\/delete$/, auth: 'admin', ignRequired: false,
    async handle(ctx, [, rawId]) {
      const { db, audit } = ctx.app;
      const id = Number(rawId);
      await transaction(db, async () => {
        const existing = await db.prepare('SELECT * FROM value_items WHERE id=?').get(id);
        if (!existing) fail(404, 'Value item not found.');
        await db.prepare('DELETE FROM value_items WHERE id=?').run(id);
        await audit(ctx.user, `Value deleted: ${existing.name}`, id);
      });
      ctx.json({ ok: true });
    },
  },
];
