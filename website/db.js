const { DatabaseSync } = require('node:sqlite');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');

const schema = `
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, ign TEXT NOT NULL,
      password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member',
      suspended INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL,
      auth_method TEXT NOT NULL DEFAULT 'legacy'
    );
    CREATE TABLE IF NOT EXISTS listings (
      id INTEGER PRIMARY KEY, seller_id INTEGER NOT NULL REFERENCES users(id),
      item TEXT NOT NULL, category TEXT NOT NULL, quantity INTEGER NOT NULL,
      wants TEXT NOT NULL, notes TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open',
      created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE TABLE IF NOT EXISTS trades (
      id INTEGER PRIMARY KEY, listing_id INTEGER NOT NULL REFERENCES listings(id),
      buyer_id INTEGER NOT NULL REFERENCES users(id), offer TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', buyer_done INTEGER NOT NULL DEFAULT 0,
      seller_done INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_live_request ON trades(listing_id,buyer_id)
      WHERE status IN ('pending','accepted');
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, actor INTEGER NOT NULL REFERENCES users(id),
      action TEXT NOT NULL, target INTEGER NOT NULL, created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE TABLE IF NOT EXISTS discord_links (
      user_id INTEGER PRIMARY KEY REFERENCES users(id), discord_id TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL, verified INTEGER NOT NULL, checked INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE TABLE IF NOT EXISTS oauth_states (
      state TEXT PRIMARY KEY, session TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS disputes (
      trade_id INTEGER PRIMARY KEY REFERENCES trades(id), opened_by INTEGER NOT NULL REFERENCES users(id),
      reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', decision TEXT, resolution TEXT,
      resolved_by INTEGER REFERENCES users(id), created INTEGER NOT NULL DEFAULT (unixepoch()),
      resolved INTEGER
    );
    CREATE TABLE IF NOT EXISTS dispute_evidence (
      id INTEGER PRIMARY KEY, trade_id INTEGER NOT NULL REFERENCES disputes(trade_id),
      author INTEGER NOT NULL REFERENCES users(id), note TEXT NOT NULL, url TEXT,
      created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE TABLE IF NOT EXISTS trade_proposals (
      trade_id INTEGER NOT NULL REFERENCES trades(id), version INTEGER NOT NULL,
      author INTEGER NOT NULL REFERENCES users(id), terms TEXT NOT NULL,
      created INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY(trade_id,version)
    );
    CREATE TABLE IF NOT EXISTS trade_events (
      id INTEGER PRIMARY KEY, trade_id INTEGER NOT NULL REFERENCES trades(id),
      actor INTEGER NOT NULL REFERENCES users(id), label TEXT NOT NULL,
      created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE TABLE IF NOT EXISTS listing_proofs (
      listing_id INTEGER PRIMARY KEY REFERENCES listings(id),
      details TEXT NOT NULL, image BLOB NOT NULL, review_note TEXT
    );
    CREATE TABLE IF NOT EXISTS trade_snapshots (
      trade_id INTEGER PRIMARY KEY REFERENCES trades(id), terms TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS trade_offer_items (
      trade_id INTEGER NOT NULL, version INTEGER NOT NULL, position INTEGER NOT NULL,
      details TEXT NOT NULL, image BLOB NOT NULL, submitted_by INTEGER NOT NULL REFERENCES users(id),
      created INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY(trade_id,version,position),
      FOREIGN KEY(trade_id,version) REFERENCES trade_proposals(trade_id,version)
    );
    CREATE INDEX IF NOT EXISTS offer_author_time ON trade_proposals(author,created);
    CREATE TABLE IF NOT EXISTS trade_agreement_evidence (
      trade_id INTEGER NOT NULL REFERENCES trades(id), side TEXT NOT NULL, position INTEGER NOT NULL,
      image BLOB NOT NULL, sha256 TEXT NOT NULL, PRIMARY KEY(trade_id,side,position)
    );
    CREATE TABLE IF NOT EXISTS trade_notification_preferences (
      user_id INTEGER PRIMARY KEY REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS listing_feed (
      listing_id INTEGER PRIMARY KEY REFERENCES listings(id),
      delivered INTEGER NOT NULL DEFAULT 0, retry_at INTEGER NOT NULL DEFAULT 0
    );
  `;

function openDatabase(file = path.join(__dirname, '..', 'data', 'marketplace.sqlite')) {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
  raw.exec(schema);
  if (!raw.prepare('PRAGMA table_info(sessions)').all().some(column => column.name === 'auth_method')) {
    raw.exec("ALTER TABLE sessions ADD COLUMN auth_method TEXT NOT NULL DEFAULT 'legacy'");
  }
  const active = new AsyncLocalStorage();
  let queue = Promise.resolve();
  function exclusive(work) {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  }
  const invoke = (sql, method, args) => {
    const work = () => raw.prepare(sql)[method](...args);
    return active.getStore() ? work() : exclusive(work);
  };
  return {
    prepare: sql => ({
      get: (...args) => invoke(sql, 'get', args),
      all: (...args) => invoke(sql, 'all', args),
      run: (...args) => invoke(sql, 'run', args),
    }),
    transaction: work => exclusive(async () => {
      raw.exec('BEGIN IMMEDIATE');
      try {
        const result = await active.run(true, work);
        raw.exec('COMMIT');
        return result;
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    }),
    close: () => raw.close(),
  };
}

async function openHostedDatabase({ url, authToken, client: suppliedClient }) {
  if (!suppliedClient && (!url || !authToken)) throw new Error('Configure TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.');
  const client = suppliedClient || require('@libsql/client/web').createClient({ url, authToken });
  const active = new AsyncLocalStorage();
  const execute = (sql, args) => (active.getStore() || client).execute({ sql, args });
  const db = {
    prepare: sql => ({
      get: async (...args) => (await execute(sql, args)).rows[0],
      all: async (...args) => (await execute(sql, args)).rows,
      run: async (...args) => {
        const result = await execute(sql, args);
        return { changes: result.rowsAffected, lastInsertRowid: result.lastInsertRowid === undefined ? undefined : Number(result.lastInsertRowid) };
      },
    }),
    async transaction(work) {
      const tx = await client.transaction('write');
      try {
        const result = await active.run(tx, work);
        await tx.commit();
        return result;
      } catch (error) {
        if (!tx.closed) await tx.rollback();
        throw error;
      } finally {
        tx.close();
      }
    },
    close: () => client.close(),
  };
  try {
    await client.batch(schema.split(';').map(sql => sql.trim()).filter(Boolean), 'write');
    await db.transaction(async () => {
      const columns = await db.prepare('PRAGMA table_info(sessions)').all();
      if (!columns.some(column => column.name === 'auth_method')) {
        await db.prepare("ALTER TABLE sessions ADD COLUMN auth_method TEXT NOT NULL DEFAULT 'legacy'").run();
      }
    });
    return db;
  } catch (error) {
    client.close();
    throw error;
  }
}

const transaction = (db, action) => db.transaction(action);
module.exports = { openDatabase, openHostedDatabase, transaction };
