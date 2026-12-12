// Private trade disputes, evidence links, and staff resolution.
const { fail, field } = require('../http');
const { transaction } = require('../db');
const { allTrades } = require('../services');

module.exports = [
  {
    method: 'GET', path: /^\/api\/disputes\/(\d+)$/,
    async handle(ctx, [, rawId]) {
      const { db } = ctx.app;
      const { user } = ctx;
      const trade = await db.prepare(allTrades + ' WHERE t.id=?').get(Number(rawId));
      if (!trade || (user.role !== 'admin' && ![trade.buyer_id, trade.seller_id].includes(user.id))) fail(404, 'Dispute not found.');
      const dispute = await db.prepare('SELECT * FROM disputes WHERE trade_id=?').get(trade.id);
      if (!dispute) fail(404, 'Dispute not found.');
      const evidence = await db.prepare(`SELECT e.*,u.ign FROM dispute_evidence e
        JOIN users u ON u.id=e.author WHERE e.trade_id=? ORDER BY e.id`).all(trade.id);
      ctx.json({ trade, dispute, evidence });
    },
  },
  {
    method: 'POST', path: /^\/api\/disputes\/(\d+)\/(open|evidence|resolve)$/,
    async handle(ctx, [, rawId, action]) {
      const { db, event, audit, notifyTradeParticipants, pushNotification, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      const id = Number(rawId);

      await transaction(db, async () => {
        const trade = await db.prepare(allTrades + ' WHERE t.id=?').get(id);
        const participant = trade && [trade.buyer_id, trade.seller_id].includes(user.id);
        if (!trade || (!participant && user.role !== 'admin')) fail(404, 'Trade not found.');

        if (action === 'open') {
          if (!participant) fail(403, 'Only trade participants can open a dispute.');
          if (!['accepted', 'completed'].includes(trade.status) || trade.dispute_status) fail(409, 'This trade is not eligible for a new dispute.');
          await db.prepare('INSERT INTO disputes(trade_id,opened_by,reason) VALUES(?,?,?)').run(id, user.id, field(body.reason, 'Reason', 10, 1500));
          await db.prepare("UPDATE trade_cancellations SET status='superseded', resolved=unixepoch() WHERE trade_id=? AND status='pending'").run(id);
          await event(id, user, 'Dispute opened');
          await notifyTradeParticipants(id, user.id, {
            eventKeySuffix: 'dispute:open',
            kind: 'dispute_opened',
            title: 'Dispute opened',
            body: `${user.ign} opened a private dispute on ${trade.item}.`,
            dmMessage: 'A dispute was opened.',
          });
          return;
        }

        if (trade.dispute_status !== 'open') fail(409, 'This dispute is closed or unavailable.');

        if (action === 'evidence') {
          const note = field(body.note, 'Evidence note', 3, 1500);
          let link = null;
          if (body.url) {
            const raw = field(body.url, 'Evidence URL', 8, 1000);
            try { link = new URL(raw); } catch { fail(400, 'Enter a valid HTTPS evidence link.'); }
            if (link.protocol !== 'https:' || link.username || link.password) fail(400, 'Enter a valid HTTPS evidence link.');
          }
          if ((await db.prepare('SELECT count(*) AS count FROM dispute_evidence WHERE trade_id=?').get(id)).count >= 40) {
            fail(409, 'This dispute has reached its evidence limit.');
          }
          const inserted = await db.prepare('INSERT INTO dispute_evidence(trade_id,author,note,url) VALUES(?,?,?,?)').run(id, user.id, note, link?.href || null);
          await notifyTradeParticipants(id, user.id, {
            eventKeySuffix: `dispute:ev:${inserted.lastInsertRowid}`,
            kind: 'dispute_evidence',
            title: 'Dispute evidence added',
            body: `${user.ign} added evidence to the dispute on ${trade.item}.`,
            dmMessage: 'Evidence was added to the dispute.',
          });
          return;
        }

        await ctx.requireAdmin();
        if (participant) fail(403, 'Another administrator must resolve a dispute involving your trade.');
        const allowed = trade.status === 'accepted' ? ['resume', 'cancel'] : ['record'];
        if (!allowed.includes(body.decision)) fail(400, 'Choose a decision available for this trade.');
        if (body.decision === 'resume' && await db.prepare('SELECT id FROM users WHERE id IN (?,?) AND suspended=1').get(trade.buyer_id, trade.seller_id)) {
          fail(409, 'Reinstate both players before resuming this trade.');
        }
        const resolution = field(body.resolution, 'Decision notes', 10, 1500);
        if (body.decision === 'cancel') {
          await db.prepare("UPDATE trades SET status='cancelled' WHERE id=?").run(id);
          await db.prepare("UPDATE listings SET status='withdrawn' WHERE id=? AND status='reserved'").run(trade.listing_id);
        } else if (body.decision === 'resume') {
          await db.prepare('UPDATE trades SET buyer_done=0, seller_done=0, buyer_confirmed_at=NULL, seller_confirmed_at=NULL WHERE id=?').run(id);
        }
        await db.prepare(`UPDATE disputes SET status='resolved', decision=?, resolution=?, resolved_by=?, resolved=unixepoch()
          WHERE trade_id=?`).run(body.decision, resolution, user.id, id);
        await audit(user, 'Dispute resolved: ' + body.decision, id);
        await event(id, user, 'Staff resolved dispute: ' + body.decision);
        for (const participantId of [trade.buyer_id, trade.seller_id]) {
          await pushNotification({
            userId: participantId,
            eventKey: `trade:${id}:dispute:resolved:u:${participantId}`,
            kind: 'dispute_resolved',
            title: 'Dispute resolved',
            body: `Staff recorded a dispute decision (${body.decision}) for ${trade.item}.`,
            href: `/trade/${id}`,
            tradeId: id,
            dmMessage: 'Staff recorded a dispute decision.',
          });
        }
      });

      triggerQueues();
      ctx.json({ ok: true });
    },
  },
];
