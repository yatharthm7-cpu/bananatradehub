// BoxPvP Middleman request creation, listing, and staff claim/completion.
const { fail, field } = require('../http');
const { transaction } = require('../db');

const FEE_PAYERS = new Set(['split', 'requester', 'counterpart']);

module.exports = [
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
    method: 'POST', path: '/api/middleman', auth: 'user',
    async handle(ctx) {
      const { db, rateLimit, pushNotification, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      await rateLimit(`mm:${user.id}`, 10, 600);

      const counterpartIgn = field(body.counterpartIgn, "Other player's Minecraft IGN", 3, 16);
      if (!/^[a-zA-Z0-9_]+$/.test(counterpartIgn)) fail(400, 'Enter a valid Minecraft IGN for the other player.');
      if (counterpartIgn.toLowerCase() === user.ign.toLowerCase()) fail(400, 'Enter another player’s Minecraft IGN.');

      const itemsSummary = field(body.itemsSummary, 'Items being traded', 5, 500);
      const estimatedValue = body.estimatedValue === undefined || body.estimatedValue === '' ? 0 : Number(body.estimatedValue);
      if (!Number.isInteger(estimatedValue) || estimatedValue < 0 || estimatedValue > 100_000_000) {
        fail(400, 'Estimated value must be an integer between 0 and 100,000,000 coins.');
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
          href: '/middleman',
        });

        const counterpart = await db.prepare('SELECT id FROM users WHERE lower(ign)=lower(?) AND suspended=0').get(counterpartIgn);
        if (counterpart && counterpart.id !== user.id) {
          await pushNotification({
            userId: counterpart.id,
            eventKey: `mm:${id}:created:cp`,
            kind: 'middleman_requested',
            title: 'Middleman request includes you',
            body: `${user.ign} requested a staff middleman for: ${itemsSummary}.`,
            href: '/middleman',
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
    method: 'POST', path: /^\/api\/middleman\/(\d+)\/(cancel|claim|complete)$/, auth: 'user', ignRequired: false,
    async handle(ctx, [, rawId, action]) {
      const { db, audit, pushNotification, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      const id = Number(rawId);

      if (action === 'claim' || action === 'complete') await ctx.requireAdmin();

      await transaction(db, async () => {
        const reqRow = await db.prepare('SELECT * FROM middleman_requests WHERE id=?').get(id);
        if (!reqRow) fail(404, 'Middleman request not found.');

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
            href: '/middleman',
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
            href: '/middleman',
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
          href: '/middleman',
        });
      });

      triggerQueues();
      ctx.json({ ok: true });
    },
  },
];
