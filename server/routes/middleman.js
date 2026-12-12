// BoxPvP Middleman roster, request creation, live room state, staff progression, and private coordination chat.
const { fail, field } = require('../http');
const { transaction } = require('../db');

const FEE_PAYERS = new Set(['split', 'requester', 'counterpart']);

function canAccessRequest(user, reqRow) {
  if (!user || !reqRow) return false;
  if (user.role === 'admin') return true;
  if (reqRow.requester_id === user.id) return true;
  return Boolean(user.ign && reqRow.counterpart_ign.toLowerCase() === user.ign.toLowerCase());
}

module.exports = [
  {
    method: 'GET', path: '/api/middleman/roster', session: false,
    async handle(ctx) {
      const { db, adminIds } = ctx.app;
      const ids = Array.from(adminIds);
      if (!ids.length) return ctx.json([]);
      const placeholders = ids.map(() => '?').join(',');
      const staff = await db.prepare(
        `SELECT u.id, u.ign, l.username,
                (SELECT count(*) FROM middleman_requests m WHERE m.assigned_admin=u.id AND m.status='completed') AS completedDeals
         FROM users u JOIN discord_links l ON l.user_id=u.id
         WHERE u.suspended=0 AND l.discord_id IN (${placeholders})
         ORDER BY completedDeals DESC, u.id ASC`,
      ).all(...ids);
      ctx.json(staff);
    },
  },
  {
    method: 'GET', path: '/api/middleman', auth: 'user', ignRequired: false,
    async handle(ctx) {
      const { db } = ctx.app;
      const { user } = ctx;
      const rows = await db.prepare(
        `SELECT m.*, a.ign AS admin_ign
         FROM middleman_requests m
         LEFT JOIN users a ON a.id=m.assigned_admin
         WHERE m.requester_id=? OR (? <> '' AND lower(m.counterpart_ign)=lower(?))
         ORDER BY m.id DESC LIMIT 50`,
      ).all(user.id, user.ign || '', user.ign || '');
      ctx.json(rows);
    },
  },
  {
    method: 'GET', path: /^\/api\/middleman\/(\d+)$/, auth: 'user', ignRequired: false,
    async handle(ctx, [, rawId]) {
      const { db } = ctx.app;
      const { user, url } = ctx;
      const id = Number(rawId);
      const reqRow = await db.prepare(
        `SELECT m.*, a.ign AS admin_ign FROM middleman_requests m
         LEFT JOIN users a ON a.id=m.assigned_admin WHERE m.id=?`,
      ).get(id);
      if (!canAccessRequest(user, reqRow)) fail(404, 'Middleman request not found.');

      if (url.searchParams.get('meta') === '1') {
        const lastMsg = (await db.prepare('SELECT MAX(id) AS id FROM middleman_messages WHERE request_id=?').get(id))?.id || 0;
        const stateKey = [reqRow.status, reqRow.counterpart_confirmed, reqRow.items_held, reqRow.assigned_admin || 0, reqRow.updated, lastMsg].join(':');
        return ctx.json({ stateKey, status: reqRow.status, lastMessageId: lastMsg });
      }

      const messages = await db.prepare(
        `SELECT msg.*, u.ign AS author_ign FROM middleman_messages msg
         JOIN users u ON u.id=msg.author_id WHERE msg.request_id=? ORDER BY msg.id ASC`,
      ).all(id);
      ctx.json({ request: reqRow, messages });
    },
  },
  {
    method: 'POST', path: '/api/middleman', auth: 'user',
    async handle(ctx) {
      const { db, rateLimit, pushNotification, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      await rateLimit(`mm:${user.id}`, 10, 600);

      const counterpartIgn = field(body.counterpartIgn, "Other player's Minecraft IGN", 3, 16);
      if (!/^[a-zA-Z0-9_]+$/.test(counterpartIgn)) fail(400, 'Enter a valid Minecraft IGN for the other player.');
      if (counterpartIgn.toLowerCase() === user.ign.toLowerCase()) fail(400, 'Enter another player’s Minecraft IGN.');

      const itemsSummary = field(body.itemsSummary, 'Items being traded', 5, 500);
      const estimatedValue = body.estimatedValue === undefined || body.estimatedValue === '' ? 0 : Math.round(Number(body.estimatedValue) * 100) / 100;
      if (!Number.isFinite(estimatedValue) || estimatedValue < 0 || estimatedValue > 100_000_000) {
        fail(400, 'Estimated value must be between 0 and 100,000,000 Compressed Coins.');
      }
      const feePayer = body.feePayer || 'split';
      if (!FEE_PAYERS.has(feePayer)) fail(400, 'Choose a valid fee split option.');
      const notes = field(body.notes ?? '', 'Notes', 0, 500);

      let tradeId = null;
      if (body.tradeId !== undefined && body.tradeId !== null && body.tradeId !== '') {
        const parsed = Number(body.tradeId);
        if (!Number.isInteger(parsed) || parsed < 1) fail(400, 'Invalid trade ID.');
        const trade = await db.prepare(
          'SELECT t.id, t.buyer_id, l.seller_id FROM trades t JOIN listings l ON l.id=t.listing_id WHERE t.id=?',
        ).get(parsed);
        if (!trade || ![trade.buyer_id, trade.seller_id].includes(user.id)) fail(403, 'You can only link your own trades.');
        tradeId = parsed;
      }

      let id;
      await transaction(db, async () => {
        const res = await db.prepare(
          `INSERT INTO middleman_requests(requester_id,requester_ign,counterpart_ign,trade_id,items_summary,estimated_value,fee_payer,notes)
           VALUES(?,?,?,?,?,?,?,?)`,
        ).run(user.id, user.ign, counterpartIgn, tradeId, itemsSummary, estimatedValue, feePayer, notes);
        id = res.lastInsertRowid;

        await pushNotification({
          userId: user.id,
          eventKey: `mm:${id}:created:req`,
          kind: 'middleman_requested',
          title: 'Middleman request submitted',
          body: `Request #${id} with ${counterpartIgn} (${itemsSummary}) is awaiting staff.`,
          href: `/middleman/${id}`,
        });

        const counterpart = await db.prepare('SELECT id FROM users WHERE lower(ign)=lower(?) AND suspended=0').get(counterpartIgn);
        if (counterpart && counterpart.id !== user.id) {
          await pushNotification({
            userId: counterpart.id,
            eventKey: `mm:${id}:created:cp`,
            kind: 'middleman_requested',
            title: 'Middleman request includes you',
            body: `${user.ign} requested a staff middleman for: ${itemsSummary}.`,
            href: `/middleman/${id}`,
            tradeId,
            dmMessage: `${user.ign} opened Middleman Request #${id} with you (${itemsSummary}).`,
          });
        }
      });

      triggerQueues();
      ctx.json({ ok: true, id }, 201);
    },
  },
  {
    method: 'POST', path: /^\/api\/middleman\/(\d+)\/message$/, auth: 'user', ignRequired: false,
    async handle(ctx, [, rawId]) {
      const { db, rateLimit, pushNotification, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      const id = Number(rawId);
      await rateLimit(`mmmsg:${user.id}`, 25, 60);
      const message = field(body.body, 'Message', 1, 600);

      await transaction(db, async () => {
        const reqRow = await db.prepare('SELECT * FROM middleman_requests WHERE id=?').get(id);
        if (!canAccessRequest(user, reqRow)) fail(404, 'Middleman request not found.');
        if (!['pending', 'claimed'].includes(reqRow.status)) fail(409, 'This middleman room is closed.');

        const inserted = await db.prepare(
          'INSERT INTO middleman_messages(request_id,author_id,body,is_staff) VALUES(?,?,?,?)',
        ).run(id, user.id, message, user.role === 'admin' ? 1 : 0);

        const cp = await db.prepare('SELECT id FROM users WHERE lower(ign)=lower(?) AND suspended=0').get(reqRow.counterpart_ign);
        const targets = new Set([reqRow.requester_id, cp?.id, reqRow.assigned_admin].filter(Boolean));
        targets.delete(user.id);
        for (const targetId of targets) {
          await pushNotification({
            userId: targetId,
            eventKey: `mm:${id}:msg:${inserted.lastInsertRowid}:u:${targetId}`,
            kind: 'middleman_message',
            title: `Middleman Room #${id}`,
            body: `${user.ign || 'Staff'}: ${message.slice(0, 90)}`,
            href: `/middleman/${id}`,
          });
        }
      });

      triggerQueues();
      ctx.json({ ok: true });
    },
  },
  {
    method: 'POST', path: /^\/api\/middleman\/(\d+)\/(cancel|claim|hold|complete|confirm)$/, auth: 'user', ignRequired: false,
    async handle(ctx, [, rawId, action]) {
      const { db, audit, pushNotification, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      const id = Number(rawId);

      if (['claim', 'hold', 'complete'].includes(action)) await ctx.requireAdmin();

      await transaction(db, async () => {
        const reqRow = await db.prepare('SELECT * FROM middleman_requests WHERE id=?').get(id);
        if (!reqRow) fail(404, 'Middleman request not found.');

        if (action === 'confirm') {
          if (!user.ign || user.ign.toLowerCase() !== reqRow.counterpart_ign.toLowerCase()) {
            fail(403, 'Only the named counterpart can confirm participation.');
          }
          if (!['pending', 'claimed'].includes(reqRow.status)) fail(409, 'This request is closed.');
          await db.prepare('UPDATE middleman_requests SET counterpart_confirmed=1, updated=unixepoch() WHERE id=?').run(id);
          await pushNotification({
            userId: reqRow.requester_id,
            eventKey: `mm:${id}:cp_confirmed`,
            kind: 'middleman_updated',
            title: 'Counterpart confirmed',
            body: `${user.ign} confirmed participation in Middleman Request #${id}.`,
            href: `/middleman/${id}`,
          });
          return;
        }

        if (action === 'cancel') {
          const isAdmin = user.role === 'admin';
          if (!isAdmin && reqRow.requester_id !== user.id) fail(403, 'Only the requester or staff can cancel this request.');
          if (reqRow.status === 'completed' || reqRow.status === 'cancelled') fail(409, `This request is already ${reqRow.status}.`);
          if (!isAdmin && reqRow.status !== 'pending') fail(409, 'Ask staff to cancel a claimed middleman request.');
          const note = field(body.resolutionNote ?? '', 'Reason', 0, 300);
          await db.prepare("UPDATE middleman_requests SET status='cancelled', resolution_note=?, updated=unixepoch() WHERE id=?")
            .run(note || null, id);
          if (isAdmin) await audit(user, 'Middleman cancelled', id);
          await pushNotification({
            userId: reqRow.requester_id,
            eventKey: `mm:${id}:cancelled`,
            kind: 'middleman_updated',
            title: 'Middleman request cancelled',
            body: `Middleman Request #${id} (${reqRow.items_summary}) was cancelled.`,
            href: `/middleman/${id}`,
          });
          return;
        }

        if (action === 'claim') {
          if (reqRow.status !== 'pending') fail(409, 'Only pending middleman requests can be claimed.');
          await db.prepare("UPDATE middleman_requests SET status='claimed', assigned_admin=?, updated=unixepoch() WHERE id=?")
            .run(user.id, id);
          await audit(user, 'Middleman claimed', id);
          await pushNotification({
            userId: reqRow.requester_id,
            eventKey: `mm:${id}:claimed`,
            kind: 'middleman_updated',
            title: 'Staff middleman assigned',
            body: `${user.ign || 'Staff'} claimed Middleman Request #${id}.`,
            href: `/middleman/${id}`,
          });
          return;
        }

        if (action === 'hold') {
          if (reqRow.status !== 'claimed') fail(409, 'Claim the request before marking items held.');
          await db.prepare('UPDATE middleman_requests SET items_held=1, updated=unixepoch() WHERE id=?').run(id);
          await audit(user, 'Middleman items held', id);
          await pushNotification({
            userId: reqRow.requester_id,
            eventKey: `mm:${id}:held`,
            kind: 'middleman_updated',
            title: 'Items held by staff',
            body: `Staff confirmed holding items in-game for Middleman Request #${id}.`,
            href: `/middleman/${id}`,
          });
          return;
        }

        // complete
        if (!['pending', 'claimed'].includes(reqRow.status)) fail(409, 'This middleman request is already closed.');
        const note = field(body.resolutionNote ?? '', 'Resolution note', 0, 300);
        await db.prepare("UPDATE middleman_requests SET status='completed', assigned_admin=COALESCE(assigned_admin,?), resolution_note=?, updated=unixepoch() WHERE id=?")
          .run(user.id, note || null, id);
        await audit(user, 'Middleman completed', id);
        await pushNotification({
          userId: reqRow.requester_id,
          eventKey: `mm:${id}:completed`,
          kind: 'middleman_updated',
          title: 'Middleman deal completed',
          body: `Middleman Request #${id} (${reqRow.items_summary}) was marked completed.`,
          href: `/middleman/${id}`,
        });
      });

      triggerQueues();
      ctx.json({ ok: true });
    },
  },
];
