const { openDatabase, openHostedDatabase, transaction } = require('../server/db');
const { ensureDefaultValues, ensureDefaultCurrencies } = require('../server/seed-values');

async function openBotDatabase(env = process.env) {
  const db = env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN
    ? await openHostedDatabase({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN })
    : openDatabase();
  await ensureDefaultValues(db);
  await ensureDefaultCurrencies(db);
  return db;
}

async function getCurrenciesAndFee(db) {
  await ensureDefaultCurrencies(db);
  const currencies = await db.prepare('SELECT id, name, rate, icon_kind, sort_order FROM currencies ORDER BY sort_order ASC, id ASC').all();
  const feeRow = await db.prepare("SELECT value FROM app_meta WHERE key='middleman_fee_percent'").get();
  const middlemanFeePercent = feeRow ? Number(feeRow.value) : 15;
  return { currencies, middlemanFeePercent };
}

async function getLinkedUser(db, discordId) {
  return db.prepare(`
    SELECT u.id, u.ign, u.role, u.suspended, d.discord_id, d.username, d.verified
    FROM discord_links d
    JOIN users u ON u.id = d.user_id
    WHERE d.discord_id = ?
  `).get(String(discordId));
}

async function linkDiscordIgn(db, discordUser, ign, { isAdmin = false, verified = true } = {}) {
  const cleanIgn = String(ign || '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(cleanIgn)) {
    throw new Error('Minecraft IGN must be 3–16 letters, numbers, or underscores.');
  }

  return transaction(db, async () => {
    const existing = await db.prepare(`
      SELECT u.id, u.ign, u.role FROM discord_links d JOIN users u ON u.id = d.user_id WHERE d.discord_id = ?
    `).get(String(discordUser.id));

    const taken = await db.prepare('SELECT id FROM users WHERE LOWER(ign) = LOWER(?)').get(cleanIgn);
    if (taken && (!existing || taken.id !== existing.id)) {
      throw new Error(`IGN **${cleanIgn}** is already linked to another account.`);
    }

    if (existing) {
      await db.prepare('UPDATE users SET ign = ?, role = ? WHERE id = ?')
        .run(cleanIgn, isAdmin ? 'admin' : existing.role, existing.id);
      await db.prepare('UPDATE discord_links SET username = ?, verified = ?, checked = unixepoch() WHERE user_id = ?')
        .run(discordUser.username || 'player', verified ? 1 : 0, existing.id);
      return { id: existing.id, ign: cleanIgn, updated: true };
    }

    const email = `discord:${discordUser.id}`;
    const res = await db.prepare("INSERT INTO users(email, ign, password, role) VALUES(?, ?, '', ?)")
      .run(email, cleanIgn, isAdmin ? 'admin' : 'member');
    const userId = Number(res.lastInsertRowid);
    await db.prepare('INSERT INTO discord_links(user_id, discord_id, username, verified) VALUES(?, ?, ?, ?)')
      .run(userId, String(discordUser.id), discordUser.username || 'player', verified ? 1 : 0);
    return { id: userId, ign: cleanIgn, updated: false };
  });
}

async function ensureStaffAccount(db, discordUser) {
  const existing = await getLinkedUser(db, discordUser.id);
  if (existing) {
    if (existing.role !== 'admin') {
      await db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(existing.id);
    }
    return existing;
  }
  const safeIgn = (discordUser.username || 'Staff').replace(/[^A-Za-z0-9_]/g, '').slice(0, 14) || 'Staff';
  const uniqueIgn = `${safeIgn}_${String(discordUser.id).slice(-2)}`.slice(0, 16);
  await linkDiscordIgn(db, discordUser, uniqueIgn, { isAdmin: true, verified: true });
  return getLinkedUser(db, discordUser.id);
}

module.exports = {
  openBotDatabase,
  getCurrenciesAndFee,
  getLinkedUser,
  linkDiscordIgn,
  ensureStaffAccount,
};
