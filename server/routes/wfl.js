// Community W / F / L (Win / Fair / Loss) trade poll feed and voting.
const { fail, field } = require('../http');

const VOTES = new Set(['win', 'fair', 'loss']);

module.exports = [
  {
    method: 'GET', path: '/api/wfl',
    async handle(ctx) {
      const { db } = ctx.app;
      const posts = await db.prepare(
        `SELECT p.*,
                (SELECT count(*) FROM wfl_votes v WHERE v.post_id=p.id AND v.vote='win') AS wins,
                (SELECT count(*) FROM wfl_votes v WHERE v.post_id=p.id AND v.vote='fair') AS fairs,
                (SELECT count(*) FROM wfl_votes v WHERE v.post_id=p.id AND v.vote='loss') AS losses
         FROM wfl_posts p ORDER BY p.id DESC LIMIT 40`,
      ).all();

      const myVotes = new Map();
      if (ctx.user && posts.length) {
        const rows = await db.prepare('SELECT post_id, vote FROM wfl_votes WHERE user_id=?').all(ctx.user.id);
        for (const r of rows) myVotes.set(r.post_id, r.vote);
      }

      ctx.json(posts.map(p => ({ ...p, myVote: myVotes.get(p.id) || null })));
    },
  },
  {
    method: 'POST', path: '/api/wfl', auth: 'user', ignRequired: false,
    async handle(ctx) {
      const { db, rateLimit } = ctx.app;
      const { body, user } = ctx;
      await rateLimit(`wfl:${user.id}`, 8, 600);

      const giveSummary = field(body.giveSummary, 'You give', 2, 300);
      const getSummary = field(body.getSummary, 'You get', 2, 300);
      const giveTotal = Math.round((Number(body.giveTotal) || 0) * 100) / 100;
      const getTotal = Math.round((Number(body.getTotal) || 0) * 100) / 100;
      if (!Number.isFinite(giveTotal) || giveTotal < 0 || !Number.isFinite(getTotal) || getTotal < 0) {
        fail(400, 'Enter valid Compressed Coin totals.');
      }
      const note = field(body.note ?? '', 'Note', 0, 240);
      const displayAuthor = user.ign || 'Discord Member';

      const inserted = await db.prepare(
        'INSERT INTO wfl_posts(author_id,author_ign,give_summary,get_summary,give_total,get_total,note) VALUES(?,?,?,?,?,?,?)',
      ).run(user.id, displayAuthor, giveSummary, getSummary, giveTotal, getTotal, note);

      ctx.json({ ok: true, id: inserted.lastInsertRowid }, 201);
    },
  },
  {
    method: 'POST', path: /^\/api\/wfl\/(\d+)\/vote$/, auth: 'user', ignRequired: false,
    async handle(ctx, [, rawId]) {
      const { db } = ctx.app;
      const { body, user } = ctx;
      const id = Number(rawId);
      if (!VOTES.has(body.vote)) fail(400, 'Vote must be win, fair, or loss.');
      const post = await db.prepare('SELECT id FROM wfl_posts WHERE id=?').get(id);
      if (!post) fail(404, 'W/F/L post not found.');

      await db.prepare(
        `INSERT INTO wfl_votes(post_id,user_id,vote) VALUES(?,?,?)
         ON CONFLICT(post_id,user_id) DO UPDATE SET vote=excluded.vote`,
      ).run(id, user.id, body.vote);
      ctx.json({ ok: true });
    },
  },
  {
    method: 'POST', path: /^\/api\/wfl\/(\d+)\/delete$/, auth: 'user', ignRequired: false,
    async handle(ctx, [, rawId]) {
      const { db } = ctx.app;
      const { user } = ctx;
      const id = Number(rawId);
      const post = await db.prepare('SELECT author_id FROM wfl_posts WHERE id=?').get(id);
      if (!post) fail(404, 'W/F/L post not found.');
      if (user.role !== 'admin' && post.author_id !== user.id) fail(403, 'Only the author or staff can delete this post.');
      await db.prepare('DELETE FROM wfl_posts WHERE id=?').run(id);
      ctx.json({ ok: true });
    },
  },
];
