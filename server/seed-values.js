// Idempotent starter BoxPvP value list and initial change history.
const { transaction } = require('./db');

const STARTER_ITEMS = [
  { name: 'Dragon Egg', category: 'Rare', value: 9000, demand: 'High', trend: 'up' },
  { name: 'Elytra', category: 'Rare', value: 4500, demand: 'High', trend: 'up' },
  { name: 'Beacon', category: 'Rare', value: 2200, demand: 'Mid', trend: 'down' },
  { name: 'Netherite Sword (Sharp V)', category: 'Gear', value: 2000, demand: 'High', trend: 'stable' },
  { name: 'Legendary Crate Key', category: 'Keys', value: 1400, demand: 'High', trend: 'up' },
  { name: 'Mending Book', category: 'Books', value: 900, demand: 'Mid', trend: 'stable' },
  { name: 'Totem of Undying', category: 'PvP', value: 500, demand: 'Mid', trend: 'down' },
  { name: 'Enchanted Golden Apple', category: 'PvP', value: 350, demand: 'High', trend: 'stable' },
  { name: 'Shulker Box', category: 'Utility', value: 300, demand: 'Low', trend: 'stable' },
  { name: 'Spawner (Zombie)', category: 'Utility', value: 250, demand: 'Low', trend: 'down' },
];

const STARTER_CHANGES = [
  { itemName: 'Beacon', oldValue: 2500, newValue: 2200, note: 'Supply increased from BoxPvP boss drops' },
  { itemName: 'Legendary Crate Key', oldValue: 1200, newValue: 1400, note: 'High seasonal crate demand' },
  { itemName: 'Totem of Undying', oldValue: 600, newValue: 500, note: 'Raid farm supply stabilized' },
  { itemName: 'Elytra', oldValue: 4000, newValue: 4500, note: 'End realm reset scarcity' },
];

async function ensureDefaultValues(db) {
  const seeded = await db.prepare("SELECT value FROM app_meta WHERE key='values_seeded'").get();
  if (seeded) return;

  await transaction(db, async () => {
    const again = await db.prepare("SELECT value FROM app_meta WHERE key='values_seeded'").get();
    if (again) return;
    const count = (await db.prepare('SELECT count(*) AS total FROM value_items').get()).total;
    if (count === 0) {
      const idByName = new Map();
      for (const item of STARTER_ITEMS) {
        const res = await db.prepare(
          'INSERT INTO value_items(name,category,value,demand,trend) VALUES(?,?,?,?,?)',
        ).run(item.name, item.category, item.value, item.demand, item.trend);
        idByName.set(item.name, res.lastInsertRowid);
      }
      for (const change of STARTER_CHANGES) {
        await db.prepare(
          'INSERT INTO value_changes(item_id,item_name,old_value,new_value,note) VALUES(?,?,?,?,?)',
        ).run(idByName.get(change.itemName) || null, change.itemName, change.oldValue, change.newValue, change.note);
      }
    }
    await db.prepare("INSERT OR IGNORE INTO app_meta(key,value) VALUES('values_seeded','1')").run();
  });
}

const STARTER_CURRENCIES = [
  { name: 'Compressed Coin', rate: 1, icon_kind: 'gold', sort_order: 0 },
  { name: 'Compact Compressed Coin', rate: 9, icon_kind: 'raw', sort_order: 1 },
  { name: 'Compressed End Coin', rate: 4, icon_kind: 'purple', sort_order: 2 },
];

async function ensureDefaultCurrencies(db) {
  const seeded = await db.prepare("SELECT value FROM app_meta WHERE key='currencies_seeded'").get();
  if (seeded) return;
  await transaction(db, async () => {
    const again = await db.prepare("SELECT value FROM app_meta WHERE key='currencies_seeded'").get();
    if (again) return;
    const count = (await db.prepare('SELECT count(*) AS total FROM currencies').get()).total;
    if (count === 0) {
      for (const c of STARTER_CURRENCIES) {
        await db.prepare('INSERT INTO currencies(name,rate,icon_kind,sort_order) VALUES(?,?,?,?)')
          .run(c.name, c.rate, c.icon_kind, c.sort_order);
      }
    }
    await db.prepare("INSERT OR IGNORE INTO app_meta(key,value) VALUES('middleman_fee_percent','5')").run();
    await db.prepare("INSERT OR IGNORE INTO app_meta(key,value) VALUES('currencies_seeded','1')").run();
  });
}

module.exports = { ensureDefaultValues, ensureDefaultCurrencies };
