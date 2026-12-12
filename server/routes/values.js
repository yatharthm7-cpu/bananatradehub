// BoxPvP item value list, value change history, hub stats, and admin CRUD.
const { fail, field } = require('../http');
const { transaction } = require('../db');
const { ensureDefaultValues } = require('../seed-values');

const CATEGORIES = new Set(['Rare', 'P2W', 'Gear', 'Keys', 'Books', 'PvP', 'Utility']);
const DEMANDS = new Set(['High', 'Mid', 'Low']);

module.exports = [
  {
    method: 'GET', path: '/api/hub-stats', session: false,
    async handle(ctx) {
      const { db } = ctx.app;
      await ensureDefaultValues(db);
      const itemsValued = (await db.prepare('SELECT count(*) AS total FROM value_items').get()).total;
      const completedTrades = (await db.prepare("SELECT count(*) AS total FROM trades WHERE status='completed'").get()).total;
      const openListings = (await db.prepare(
        `SELECT count(*) AS total FROM listings l JOIN users u ON u.id=l.seller_id
         WHERE l.status='open' AND u.suspended=0 AND EXISTS(SELECT 1 FROM listing_proofs p WHERE p.listing_id=l.id)`,
      ).get()).total;
      const completedMiddleman = (await db.prepare("SELECT count(*) AS total FROM middleman_requests WHERE status='completed'").get()).total;
      ctx.json({
        itemsValued,
        completedTrades,
        openListings,
        completedMiddleman,
        middlemanFeePercent: 5,
      });
    },
  },
  {
    method: 'GET', path: '/api/values', session: false,
    async handle(ctx) {
      const { db } = ctx.app;
      await ensureDefaultValues(db);
      const items = await db.prepare('SELECT * FROM value_items ORDER BY value DESC, name ASC').all();
      const recentChanges = await db.prepare('SELECT * FROM value_changes ORDER BY id DESC LIMIT 50').all();
      ctx.json({ items, recentChanges });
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
      const { db, audit } = ctx.app;
      const { body, user } = ctx;
      await ensureDefaultValues(db);

      const name = field(body.name, 'Item name', 2, 64);
      if (!CATEGORIES.has(body.category)) fail(400, 'Choose a valid category.');
      if (!DEMANDS.has(body.demand)) fail(400, 'Choose High, Mid, or Low demand.');
      const value = Number(body.value);
      if (!Number.isInteger(value) || value < 1 || value > 100_000_000) fail(400, 'Value must be between 1 and 100,000,000 coins.');
      const note = field(body.note ?? '', 'Update note', 0, 240);

      let savedId;
      await transaction(db, async () => {
        const id = body.id ? Number(body.id) : null;
        if (id) {
          const existing = await db.prepare('SELECT * FROM value_items WHERE id=?').get(id);
          if (!existing) fail(404, 'Value item not found.');
          const trend = value === existing.value ? existing.trend : value > existing.value ? 'up' : 'down';
          try {
            await db.prepare('UPDATE value_items SET name=?, category=?, value=?, demand=?, trend=?, updated=unixepoch() WHERE id=?')
              .run(name, body.category, value, body.demand, trend, id);
          } catch {
            fail(409, 'An item with that name already exists.');
          }
          if (value !== existing.value) {
            await db.prepare('INSERT INTO value_changes(item_id,item_name,old_value,new_value,note,actor) VALUES(?,?,?,?,?,?)')
              .run(id, name, existing.value, value, note || 'Staff value update', user.id);
          }
          await audit(user, `Value updated: ${name} (${existing.value} -> ${value})`, id);
          savedId = id;
        } else {
          let inserted;
          try {
            inserted = await db.prepare("INSERT INTO value_items(name,category,value,demand,trend) VALUES(?,?,?,?,'stable')")
              .run(name, body.category, value, body.demand);
          } catch {
            fail(409, 'An item with that name already exists.');
          }
          savedId = inserted.lastInsertRowid;
          await db.prepare('INSERT INTO value_changes(item_id,item_name,old_value,new_value,note,actor) VALUES(?,?,?,?,?,?)')
            .run(savedId, name, value, value, note || 'Added to BoxPvP Value List', user.id);
          await audit(user, `Value added: ${name} (${value})`, savedId);
        }
      });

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
