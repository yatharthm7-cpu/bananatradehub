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
    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      event_key TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      href TEXT NOT NULL,
      read_at INTEGER,
      created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS notifications_user_created ON notifications(user_id, id DESC);
    CREATE TABLE IF NOT EXISTS dm_outbox (
      id INTEGER PRIMARY KEY,
      event_key TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      discord_id TEXT NOT NULL,
      trade_id INTEGER REFERENCES trades(id),
      message TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt INTEGER NOT NULL DEFAULT 0,
      lease_until INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS dm_outbox_due ON dm_outbox(state, next_attempt);
    CREATE TABLE IF NOT EXISTS trade_arrangements (
      trade_id INTEGER PRIMARY KEY REFERENCES trades(id),
      location TEXT NOT NULL,
      meeting_time TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      proposed_by INTEGER NOT NULL REFERENCES users(id),
      accepted_by INTEGER REFERENCES users(id),
      updated INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE TABLE IF NOT EXISTS trade_cancellations (
      id INTEGER PRIMARY KEY,
      trade_id INTEGER NOT NULL REFERENCES trades(id),
      requested_by INTEGER NOT NULL REFERENCES users(id),
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      responded_by INTEGER REFERENCES users(id),
      created INTEGER NOT NULL DEFAULT (unixepoch()),
      resolved INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_pending_cancellation ON trade_cancellations(trade_id) WHERE status='pending';
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS value_items (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL DEFAULT 'Rare',
      value INTEGER NOT NULL,
      demand TEXT NOT NULL DEFAULT 'Mid',
      trend TEXT NOT NULL DEFAULT 'stable',
      updated INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE TABLE IF NOT EXISTS value_changes (
      id INTEGER PRIMARY KEY,
      item_id INTEGER REFERENCES value_items(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      old_value INTEGER NOT NULL,
      new_value INTEGER NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      actor INTEGER REFERENCES users(id),
      created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS value_changes_created ON value_changes(id DESC);
    CREATE TABLE IF NOT EXISTS middleman_requests (
      id INTEGER PRIMARY KEY,
      requester_id INTEGER NOT NULL REFERENCES users(id),
      requester_ign TEXT NOT NULL,
      counterpart_ign TEXT NOT NULL,
      trade_id INTEGER REFERENCES trades(id),
      items_summary TEXT NOT NULL,
      estimated_value INTEGER NOT NULL DEFAULT 0,
      fee_payer TEXT NOT NULL DEFAULT 'split',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      assigned_admin INTEGER REFERENCES users(id),
      resolution_note TEXT,
      created INTEGER NOT NULL DEFAULT (unixepoch()),
      updated INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS middleman_requester ON middleman_requests(requester_id, id DESC);
    CREATE TABLE IF NOT EXISTS middleman_messages (
      id INTEGER PRIMARY KEY,
      request_id INTEGER NOT NULL REFERENCES middleman_requests(id),
      author_id INTEGER NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      is_staff INTEGER NOT NULL DEFAULT 0,
      created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS mm_messages_req ON middleman_messages(request_id, id ASC);
    CREATE TABLE IF NOT EXISTS value_watchlist (
      user_id INTEGER NOT NULL REFERENCES users(id),
      item_id INTEGER NOT NULL REFERENCES value_items(id) ON DELETE CASCADE,
      target_value INTEGER,
      created INTEGER NOT NULL DEFAULT (unixepoch()),
      PRIMARY KEY(user_id, item_id)
    );
    CREATE INDEX IF NOT EXISTS watchlist_item ON value_watchlist(item_id);
    CREATE TABLE IF NOT EXISTS currencies (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      rate REAL NOT NULL DEFAULT 1,
      icon_kind TEXT NOT NULL DEFAULT 'gold',
      sort_order INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS wfl_posts (
      id INTEGER PRIMARY KEY,
      author_id INTEGER NOT NULL REFERENCES users(id),
      author_ign TEXT NOT NULL,
      give_summary TEXT NOT NULL,
      get_summary TEXT NOT NULL,
      give_total REAL NOT NULL DEFAULT 0,
      get_total REAL NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      created INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS wfl_posts_created ON wfl_posts(id DESC);
    CREATE TABLE IF NOT EXISTS wfl_votes (
      post_id INTEGER NOT NULL REFERENCES wfl_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      vote TEXT NOT NULL,
      created INTEGER NOT NULL DEFAULT (unixepoch()),
      PRIMARY KEY(post_id, user_id)
    );
  `;

// Additive, repeat-safe column migrations: [table, column, definition].
const columns = [
  ['sessions', 'auth_method', "TEXT NOT NULL DEFAULT 'legacy'"],
  ['discord_links', 'avatar', 'TEXT'],
  ['trades', 'buyer_confirmed_at', 'INTEGER'],
  ['trades', 'seller_confirmed_at', 'INTEGER'],
  ['trades', 'completed_at', 'INTEGER'],
  ['trades', 'updated_at', 'INTEGER NOT NULL DEFAULT 0'],
  ['middleman_requests', 'counterpart_confirmed', 'INTEGER NOT NULL DEFAULT 0'],
  ['middleman_requests', 'items_held', 'INTEGER NOT NULL DEFAULT 0'],
  ['value_items', 'tags', "TEXT NOT NULL DEFAULT ''"],
];

function openDatabase(file = path.join(__dirname, '..', 'data', 'marketplace.sqlite')) {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
  raw.exec(schema);
  for (const [table, column, definition] of columns) {
    if (!raw.prepare(`PRAGMA table_info(${table})`).all().some(existing => existing.name === column)) {
      raw.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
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
      for (const [table, column, definition] of columns) {
        const existing = await db.prepare(`PRAGMA table_info(${table})`).all();
        if (!existing.some(entry => entry.name === column)) {
          await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
        }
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
