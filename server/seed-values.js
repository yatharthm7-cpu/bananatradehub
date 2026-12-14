// Idempotent starter BoxPvP value list and initial change history.
const { transaction } = require('./db');

const STARTER_ITEMS = [
  { name: 'Dragon Egg', category: 'Rare', value: 9, demand: 'High', trend: 'up' },
  { name: 'Elytra', category: 'Rare', value: 4.5, demand: 'High', trend: 'up' },
  { name: 'Beacon', category: 'Rare', value: 2.2, demand: 'Mid', trend: 'down' },
  { name: 'Netherite Sword (Sharp V)', category: 'Gear', value: 2, demand: 'High', trend: 'stable' },
  { name: 'Legendary Crate Key', category: 'Keys', value: 1.4, demand: 'High', trend: 'up' },
  { name: 'Mending Book', category: 'Books', value: 0.9, demand: 'Mid', trend: 'stable' },
  { name: 'Totem of Undying', category: 'PvP', value: 0.5, demand: 'Mid', trend: 'down' },
  { name: 'Enchanted Golden Apple', category: 'PvP', value: 0.35, demand: 'High', trend: 'stable' },
  { name: 'Shulker Box', category: 'Utility', value: 0.3, demand: 'Low', trend: 'stable' },
  { name: 'Spawner (Zombie)', category: 'Utility', value: 0.25, demand: 'Low', trend: 'down' },
];

const STARTER_CHANGES = [
  { itemName: 'Beacon', oldValue: 2.5, newValue: 2.2, note: 'Supply increased from BoxPvP boss drops' },
  { itemName: 'Legendary Crate Key', oldValue: 1.2, newValue: 1.4, note: 'High seasonal crate demand' },
  { itemName: 'Totem of Undying', oldValue: 0.6, newValue: 0.5, note: 'Raid farm supply stabilized' },
  { itemName: 'Elytra', oldValue: 4, newValue: 4.5, note: 'End realm reset scarcity' },
];

async function ensureDefaultValues(db) {
  const seeded = await db.prepare("SELECT value FROM app_meta WHERE key='values_seeded'").get();
  if (!seeded) {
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
      await db.prepare("INSERT OR IGNORE INTO app_meta(key,value) VALUES('values_cc_v1','1')").run();
    });
    return;
  }

  // One-time migration for existing databases seeded with legacy 1000x coin values (e.g. Dragon Egg = 9000 -> 9 CC).
  const migrated = await db.prepare("SELECT value FROM app_meta WHERE key='values_cc_v1'").get();
  if (migrated) return;
  await transaction(db, async () => {
    const again = await db.prepare("SELECT value FROM app_meta WHERE key='values_cc_v1'").get();
    if (again) return;
    const legacyEgg = await db.prepare("SELECT value FROM value_items WHERE name='Dragon Egg'").get();
    if (legacyEgg && legacyEgg.value === 9000) {
      await db.prepare('UPDATE value_items SET value = ROUND(value / 1000.0, 2) WHERE value >= 100').run();
      await db.prepare('UPDATE value_changes SET old_value = ROUND(old_value / 1000.0, 2), new_value = ROUND(new_value / 1000.0, 2) WHERE old_value >= 100 OR new_value >= 100').run();
    }
    await db.prepare("INSERT OR IGNORE INTO app_meta(key,value) VALUES('values_cc_v1','1')").run();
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
    await db.prepare("INSERT OR IGNORE INTO app_meta(key,value) VALUES('middleman_fee_percent','15')").run();
    await db.prepare("INSERT OR IGNORE INTO app_meta(key,value) VALUES('currencies_seeded','1')").run();
  });
  // Migrate legacy default 5% fee to 15% (10-20% policy) once.
  const feeMigrated = await db.prepare("SELECT value FROM app_meta WHERE key='fee_10_20_v1'").get();
  if (!feeMigrated) {
    await db.prepare("UPDATE app_meta SET value='15' WHERE key='middleman_fee_percent' AND value='5'").run();
    await db.prepare("INSERT OR IGNORE INTO app_meta(key,value) VALUES('fee_10_20_v1','1')").run();
  }
}

module.exports = { ensureDefaultValues, ensureDefaultCurrencies };
