// Guided trade rooms, counteroffers, acceptance, arrangements, receipts, and mutual cancellation.
const { createHash } = require('node:crypto');
const { fail, field } = require('../http');
const { transaction } = require('../db');
const { validateOffer, saveOffer, readOfferHistory } = require('../trade-offers');
const { allListings, allTrades } = require('../services');

module.exports = [
  {
    method: 'GET', path: /^\/api\/trades\/(\d+)$/, auth: 'user', ignRequired: false,
    async handle(ctx, [, rawId]) {
      const { db } = ctx.app;
      const { user, url } = ctx;
      const id = Number(rawId);
      const trade = await db.prepare(allTrades + ' WHERE t.id=?').get(id);
      if (!trade || (user.role !== 'admin' && ![trade.buyer_id, trade.seller_id].includes(user.id))) fail(404, 'Trade not found.');

      const arrangement = await db.prepare(`SELECT a.*, p.ign AS proposed_by_ign, ack.ign AS accepted_by_ign
        FROM trade_arrangements a JOIN users p ON p.id=a.proposed_by LEFT JOIN users ack ON ack.id=a.accepted_by
        WHERE a.trade_id=?`).get(id);
      const cancellation = await db.prepare(`SELECT c.*, r.ign AS requested_by_ign, res.ign AS responded_by_ign
        FROM trade_cancellations c JOIN users r ON r.id=c.requested_by LEFT JOIN users res ON res.id=c.responded_by
        WHERE c.trade_id=? ORDER BY c.id DESC LIMIT 1`).get(id);

      if (url.searchParams.get('meta') === '1') {
        const lastEvent = (await db.prepare('SELECT MAX(id) AS id FROM trade_events WHERE trade_id=?').get(id))?.id || 0;
        const stateKey = [
          trade.status, trade.version, trade.buyer_done, trade.seller_done,
          trade.dispute_status || '', cancellation?.id || 0, cancellation?.status || '',
          arrangement?.updated || 0, arrangement?.accepted_by || 0, lastEvent,
        ].join(':');
        return ctx.json({
          stateKey,
          status: trade.status,
          version: trade.version,
          lastEventId: lastEvent,
          buyerDone: Boolean(trade.buyer_done),
          sellerDone: Boolean(trade.seller_done),
          disputeStatus: trade.dispute_status || null,
          cancellationStatus: cancellation?.status || null,
        });
      }

      const listing = await db.prepare(allListings + ' WHERE l.id=?').get(trade.listing_id);
      const proposals = await readOfferHistory(db, trade.id);
      const dispute = trade.dispute_status ? await db.prepare('SELECT * FROM disputes WHERE trade_id=?').get(trade.id) : null;
      ctx.json({
        trade,
        listing: {
          item: listing.item, category: listing.category, quantity: listing.quantity, notes: listing.notes,
          details: JSON.parse(listing.details || 'null'),
          screenshot: `/api/listings/${listing.id}/screenshot`,
          reviewStatus: listing.details ? 'Staff-reviewed listing' : 'Legacy listing',
        },
        requiresEvidence: trade.status === 'pending' && !proposals.find(proposal => proposal.version === trade.version)?.items.length,
        snapshot: JSON.parse((await db.prepare('SELECT terms FROM trade_snapshots WHERE trade_id=?').get(trade.id))?.terms || 'null'),
        proposals,
        events: await db.prepare('SELECT e.*,u.ign FROM trade_events e JOIN users u ON u.id=e.actor WHERE e.trade_id=? ORDER BY e.id DESC').all(trade.id),
        arrangement: arrangement || null,
        cancellation: cancellation || null,
        dispute,
      });
    },
  },
  {
    method: 'POST', path: /^\/api\/trades\/(\d+)\/(accept|decline|counter|cancel|confirm|moderate)$/,
    upload: route => route.endsWith('/counter') ? 2_820_000 : undefined,
    async handle(ctx, [, rawId, action]) {
      const { db, discord, checkMember, event, audit, notifyTradeParticipants, pushNotification, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      const id = Number(rawId);
      if (action === 'moderate') await ctx.requireAdmin();
      if (action === 'counter') await ctx.requireVerified();

      let offeredItems;
      if (action === 'counter' || action === 'accept') {
        const pending = await db.prepare(allTrades + ' WHERE t.id=?').get(id);
        if (!pending || ![pending.seller_id, pending.buyer_id].includes(user.id)) fail(403, 'This trade belongs to other players.');
        if (pending.status !== 'pending' || pending.proposer === user.id) fail(409, 'It is the other player’s turn to respond.');
        if (body.version !== pending.version) fail(409, 'The offer changed. Refresh the trade room before responding.');
        if (pending.dispute_status === 'open') fail(409, 'This trade is paused while staff review the dispute.');
        if (action === 'counter') {
          offeredItems = await validateOffer(body, { db, tradeId: id, latestVersion: pending.version, actorId: user.id, field });
        } else {
          if (body.agreementReviewed !== true) fail(400, 'Review both sides and their screenshots before accepting.');
          if (!(await db.prepare('SELECT 1 FROM trade_offer_items WHERE trade_id=? AND version=?').get(id, pending.version))) {
            fail(409, 'This older offer needs structured items and screenshots. Send a counteroffer to continue.');
          }
          const accounts = await db.prepare('SELECT u.id,u.ign,u.suspended,l.discord_id FROM users u LEFT JOIN discord_links l ON l.user_id=u.id WHERE u.id IN (?,?)')
            .all(pending.seller_id, pending.buyer_id);
          if (accounts.length !== 2 || accounts.some(account => account.suspended || !account.ign || !account.discord_id)) {
            fail(403, 'Both players need active Discord-linked accounts and a Minecraft IGN.');
          }
          let verified;
          try { verified = await Promise.all(accounts.map(account => checkMember(discord, account.discord_id))); }
          catch { fail(503, 'Discord eligibility could not be checked. Try again shortly.'); }
          if (!verified.every(Boolean)) fail(403, 'Both players must currently have BananaSMP Discord trading access.');
        }
      }

      await transaction(db, async () => {
        const trade = await db.prepare(allTrades + ' WHERE t.id=?').get(id);
        if (!trade) fail(404, 'Trade not found.');
        const seller = trade.seller_id === user.id;
        if (action !== 'moderate' && !seller && trade.buyer_id !== user.id) fail(403, 'This trade belongs to other players.');
        if (trade.dispute_status === 'open') fail(409, 'This trade is paused while staff review the dispute.');
        if (!['pending', 'accepted'].includes(trade.status)) fail(409, 'This request is closed.');

        if (['accept', 'decline', 'counter'].includes(action)) {
          if (trade.proposer === user.id || trade.status !== 'pending') fail(409, 'It is the other player’s turn to respond.');
          if (body.version !== trade.version) fail(409, 'The offer changed. Refresh the trade room before responding.');
          if (action === 'counter') {
            if (trade.version >= 50) fail(409, 'This trade reached its counteroffer limit.');
            const nextVersion = trade.version + 1;
            await saveOffer(db, id, nextVersion, user.id, offeredItems);
            await event(id, user, 'Counteroffer v' + nextVersion);
            await notifyTradeParticipants(id, user.id, {
              eventKeySuffix: `counter:v${nextVersion}`,
              kind: 'counteroffer',
              title: 'Counteroffer received',
              body: `${user.ign} sent counteroffer v${nextVersion} on ${trade.item}.`,
              dmMessage: 'A counteroffer is waiting for you.',
            });
            return;
          }
          if (action === 'accept') {
            const listing = await db.prepare(allListings + ' WHERE l.id=?').get(trade.listing_id);
            if (!listing.details) fail(409, 'The listing must be resubmitted with screenshot evidence.');
            await ctx.requireUser();
            const accounts = await db.prepare('SELECT u.id,u.ign,u.suspended,l.discord_id FROM users u JOIN discord_links l ON l.user_id=u.id WHERE u.id IN (?,?)')
              .all(trade.seller_id, trade.buyer_id);
            if (accounts.length !== 2 || accounts.some(account => account.suspended || !account.ign)) fail(403, 'Both players must have active trading accounts.');
            const proofs = await db.prepare('SELECT position,details,image,submitted_by FROM trade_offer_items WHERE trade_id=? AND version=? ORDER BY position')
              .all(id, trade.version);
            if (!proofs.length) fail(409, 'This older offer needs structured items and screenshots.');
            const { changes } = await db.prepare("UPDATE listings SET status='reserved' WHERE id=? AND status='open'").run(trade.listing_id);
            if (!changes) fail(409, 'The listing is already reserved or unavailable.');

            const freezeEvidence = async (side, position, bytes) => {
              const image = Buffer.from(bytes);
              const sha256 = createHash('sha256').update(image).digest('hex');
              await db.prepare('INSERT INTO trade_agreement_evidence(trade_id,side,position,image,sha256) VALUES(?,?,?,?,?)').run(id, side, position, image, sha256);
              return { screenshot: `/api/trades/${id}/agreement/${side}/${position}/screenshot`, sha256 };
            };
            const sellerEvidence = await db.prepare('SELECT image FROM listing_proofs WHERE listing_id=?').get(listing.id);
            const sellerItem = {
              ...JSON.parse(listing.details), category: listing.category, quantity: listing.quantity, notes: listing.notes,
              reviewStatus: 'Staff-reviewed listing', ...await freezeEvidence('seller', 0, sellerEvidence.image),
            };
            const buyerItems = [];
            for (const proof of proofs) {
              buyerItems.push({
                ...JSON.parse(proof.details), submittedBy: proof.submitted_by,
                submittedByIgn: accounts.find(account => account.id === proof.submitted_by)?.ign || 'Trade participant',
                reviewStatus: 'Submitted · not staff-reviewed', ...await freezeEvidence('buyer', proof.position, proof.image),
              });
            }
            const accountSnapshot = accountId => {
              const account = accounts.find(entry => entry.id === accountId);
              return { id: account.id, ign: account.ign, discordId: account.discord_id };
            };
            await db.prepare('INSERT INTO trade_snapshots VALUES(?,?)').run(id, JSON.stringify({
              ...JSON.parse(listing.details), item: listing.item, category: listing.category, quantity: listing.quantity,
              notes: listing.notes, seller: trade.seller, buyer: trade.buyer, offer: trade.current_offer, version: trade.version,
              screenshot: sellerItem.screenshot, schemaVersion: 2, tradeId: id, acceptedAt: Math.floor(Date.now() / 1000),
              acceptedBy: user.id, participants: { seller: accountSnapshot(trade.seller_id), buyer: accountSnapshot(trade.buyer_id) },
              sellerItems: [sellerItem], buyerItems,
            }));
            const competing = await db.prepare("SELECT id, buyer_id FROM trades WHERE listing_id=? AND id<>? AND status='pending'").all(trade.listing_id, id);
            for (const request of competing) {
              await event(request.id, user, 'Request closed: seller accepted another offer');
              await pushNotification({
                userId: request.buyer_id,
                eventKey: `trade:${request.id}:closed_competing`,
                kind: 'trade_declined',
                title: 'Listing reserved by another player',
                body: `Your request on ${listing.item} closed because another offer was accepted.`,
                href: `/trade/${request.id}`,
              });
            }
            await db.prepare("UPDATE trades SET status='declined' WHERE listing_id=? AND id<>? AND status='pending'").run(trade.listing_id, id);
          }

          await db.prepare('UPDATE trades SET status=? WHERE id=?').run(action === 'accept' ? 'accepted' : 'declined', id);
          await event(id, user, action === 'accept' ? 'Offer accepted · v' + trade.version : 'Offer declined');
          if (action === 'accept') {
            await notifyTradeParticipants(id, user.id, {
              eventKeySuffix: 'accepted',
              kind: 'offer_accepted',
              title: 'Offer accepted',
              body: `${user.ign} accepted the trade on ${trade.item}. Coordinate your in-game exchange.`,
              dmMessage: 'Your offer was accepted.',
            });
          } else {
            await notifyTradeParticipants(id, user.id, {
              eventKeySuffix: 'declined',
              kind: 'trade_declined',
              title: 'Offer declined',
              body: `${user.ign} declined the offer on ${trade.item}.`,
              dmMessage: 'An offer was declined.',
            });
          }
          return;
        }

        if (action === 'confirm') {
          if (trade.status !== 'accepted') fail(409, 'Accept the trade before confirming delivery.');
          const pendingCancel = await db.prepare("SELECT id FROM trade_cancellations WHERE trade_id=? AND status='pending'").get(id);
          if (pendingCancel) fail(409, 'Respond to or withdraw the pending cancellation request before confirming receipt.');
          const side = seller ? 'seller_done' : 'buyer_done';
          const timeCol = seller ? 'seller_confirmed_at' : 'buyer_confirmed_at';
          if (trade[side]) return;
          await db.prepare(`UPDATE trades SET ${side}=1, ${timeCol}=unixepoch() WHERE id=?`).run(id);
          await event(id, user, 'Confirmed receipt of agreed items');
          await notifyTradeParticipants(id, user.id, {
            eventKeySuffix: `receipt:${side}`,
            kind: 'receipt_confirmed',
            title: 'Receipt confirmed',
            body: `${user.ign} confirmed receiving the agreed items for ${trade.item}.`,
            dmMessage: `${user.ign} confirmed receiving the agreed items.`,
          });
          if (seller ? trade.buyer_done : trade.seller_done) {
            const done = await db.prepare("UPDATE trades SET status='completed', completed_at=unixepoch() WHERE id=? AND status='accepted'").run(id);
            if (done.changes) {
              await db.prepare("UPDATE listings SET status='completed' WHERE id=?").run(trade.listing_id);
              await event(id, user, 'Trade completed');
              for (const participantId of [trade.buyer_id, trade.seller_id]) {
                await pushNotification({
                  userId: participantId,
                  eventKey: `trade:${id}:completed:u:${participantId}`,
                  kind: 'trade_completed',
                  title: 'Trade completed',
                  body: `Both players confirmed receipt for ${trade.item}.`,
                  href: `/trade/${id}`,
                  tradeId: id,
                  dmMessage: `Trade #${id} (${trade.item}) is now completed.`,
                });
              }
            }
          }
          return;
        }

        if (action !== 'moderate' && trade.status === 'accepted') fail(409, 'Use mutual cancellation or open a dispute for an accepted trade.');
        if (trade.status === 'accepted' && (trade.buyer_done || trade.seller_done)) {
          fail(409, 'A player already confirmed the exchange. Resolve this through dispute review before cancelling.');
        }
        await db.prepare("UPDATE trades SET status='cancelled' WHERE id=?").run(id);
        if (trade.status === 'accepted') await db.prepare("UPDATE listings SET status='open' WHERE id=? AND status='reserved'").run(trade.listing_id);
        if (action === 'moderate') await audit(user, 'Trade cancelled', id);
        await event(id, user, 'Trade cancelled');
        await notifyTradeParticipants(id, user.id, {
          eventKeySuffix: 'cancelled',
          kind: 'trade_cancelled',
          title: 'Trade cancelled',
          body: `${user.ign} cancelled the trade request on ${trade.item}.`,
          dmMessage: 'A trade request was cancelled.',
        });
      });

      triggerQueues();
      ctx.json({ ok: true });
    },
  },
  {
    method: 'POST', path: /^\/api\/trades\/(\d+)\/arrangement$/,
    async handle(ctx, [, rawId]) {
      const { db, event, notifyTradeParticipants, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      const id = Number(rawId);
      if (!['propose', 'acknowledge'].includes(body.action)) fail(400, 'Choose whether to propose or acknowledge an arrangement.');

      await transaction(db, async () => {
        const trade = await db.prepare(allTrades + ' WHERE t.id=?').get(id);
        if (!trade || ![trade.buyer_id, trade.seller_id].includes(user.id)) fail(404, 'Trade not found.');
        if (trade.status !== 'accepted') fail(409, 'Arrangements are only available for accepted trades.');
        if (trade.dispute_status === 'open') fail(409, 'This trade is paused while staff review the dispute.');

        if (body.action === 'propose') {
          const location = field(body.location, 'Server / location', 2, 120);
          const meetingTime = field(body.meetingTime ?? '', 'Meeting time', 0, 80);
          const timezone = field(body.timezone ?? '', 'Timezone', 0, 60);
          const notes = field(body.notes ?? '', 'Notes', 0, 300);
          await db.prepare(`INSERT INTO trade_arrangements(trade_id,location,meeting_time,timezone,notes,proposed_by,accepted_by,updated)
            VALUES(?,?,?,?,?,?,NULL,unixepoch())
            ON CONFLICT(trade_id) DO UPDATE SET location=excluded.location, meeting_time=excluded.meeting_time,
            timezone=excluded.timezone, notes=excluded.notes, proposed_by=excluded.proposed_by, accepted_by=NULL, updated=unixepoch()`)
            .run(id, location, meetingTime, timezone, notes, user.id);
          await event(id, user, 'Exchange arrangement proposed');
          await notifyTradeParticipants(id, user.id, {
            eventKeySuffix: `arrangement:prop:${Date.now()}`,
            kind: 'arrangement_proposed',
            title: 'Meeting arrangement proposed',
            body: `${user.ign} proposed meeting at "${location}".`,
            dmMessage: `${user.ign} proposed an exchange location: ${location}.`,
          });
        } else {
          const existing = await db.prepare('SELECT * FROM trade_arrangements WHERE trade_id=?').get(id);
          if (!existing) fail(404, 'No meeting arrangement has been proposed yet.');
          if (existing.proposed_by === user.id) fail(409, 'The other participant must acknowledge your proposal.');
          if (existing.accepted_by === user.id) return;
          await db.prepare('UPDATE trade_arrangements SET accepted_by=?, updated=unixepoch() WHERE trade_id=?').run(user.id, id);
          await event(id, user, 'Exchange arrangement acknowledged');
          await notifyTradeParticipants(id, user.id, {
            eventKeySuffix: `arrangement:ack:${existing.updated}`,
            kind: 'arrangement_acknowledged',
            title: 'Meeting arrangement agreed',
            body: `${user.ign} acknowledged your meeting arrangement.`,
            dmMessage: `${user.ign} acknowledged your meeting arrangement.`,
          });
        }
      });

      triggerQueues();
      ctx.json({ ok: true });
    },
  },
  {
    method: 'POST', path: /^\/api\/trades\/(\d+)\/cancellation$/,
    async handle(ctx, [, rawId]) {
      const { db, event, notifyTradeParticipants, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      const id = Number(rawId);
      if (!['request', 'withdraw', 'decline', 'agree'].includes(body.action)) fail(400, 'Choose a valid cancellation action.');

      await transaction(db, async () => {
        const trade = await db.prepare(allTrades + ' WHERE t.id=?').get(id);
        if (!trade || ![trade.buyer_id, trade.seller_id].includes(user.id)) fail(404, 'Trade not found.');
        if (trade.status !== 'accepted') fail(409, 'Mutual cancellation applies only to accepted trades.');
        if (trade.dispute_status === 'open') fail(409, 'This trade is paused while staff review the dispute.');
        if (trade.buyer_done || trade.seller_done) fail(409, 'A player already confirmed receipt. Open a dispute for staff review.');

        const pending = await db.prepare("SELECT * FROM trade_cancellations WHERE trade_id=? AND status='pending'").get(id);

        if (body.action === 'request') {
          if (pending) fail(409, 'A cancellation request is already pending.');
          const reason = field(body.reason, 'Cancellation reason', 5, 500);
          const inserted = await db.prepare('INSERT INTO trade_cancellations(trade_id,requested_by,reason) VALUES(?,?,?)').run(id, user.id, reason);
          await event(id, user, 'Mutual cancellation requested');
          await notifyTradeParticipants(id, user.id, {
            eventKeySuffix: `cancel:req:${inserted.lastInsertRowid}`,
            kind: 'cancellation_requested',
            title: 'Cancellation requested',
            body: `${user.ign} requested to cancel the trade on ${trade.item}.`,
            dmMessage: `${user.ign} requested mutual cancellation for Trade #${id}.`,
          });
          return;
        }

        if (!pending) fail(409, 'There is no pending cancellation request.');

        if (body.action === 'withdraw') {
          if (pending.requested_by !== user.id) fail(403, 'Only the requester can withdraw this cancellation request.');
          await db.prepare("UPDATE trade_cancellations SET status='withdrawn', resolved=unixepoch() WHERE id=? AND status='pending'").run(pending.id);
          await event(id, user, 'Cancellation request withdrawn');
          await notifyTradeParticipants(id, user.id, {
            eventKeySuffix: `cancel:withdraw:${pending.id}`,
            kind: 'cancellation_withdrawn',
            title: 'Cancellation request withdrawn',
            body: `${user.ign} withdrew their cancellation request.`,
            dmMessage: `${user.ign} withdrew their cancellation request.`,
          });
          return;
        }

        if (pending.requested_by === user.id) fail(409, 'Wait for the other participant to respond.');

        if (body.action === 'decline') {
          await db.prepare("UPDATE trade_cancellations SET status='declined', responded_by=?, resolved=unixepoch() WHERE id=? AND status='pending'").run(user.id, pending.id);
          await event(id, user, 'Cancellation request declined');
          await notifyTradeParticipants(id, user.id, {
            eventKeySuffix: `cancel:decline:${pending.id}`,
            kind: 'cancellation_declined',
            title: 'Cancellation declined',
            body: `${user.ign} declined your cancellation request on ${trade.item}.`,
            dmMessage: `${user.ign} declined your cancellation request.`,
          });
          return;
        }

        // Agree: close trade once and withdraw listing safely so seller must submit fresh proof if relisting.
        const agreed = await db.prepare("UPDATE trade_cancellations SET status='agreed', responded_by=?, resolved=unixepoch() WHERE id=? AND status='pending'").run(user.id, pending.id);
        if (!agreed.changes) return;
        await db.prepare("UPDATE trades SET status='cancelled' WHERE id=? AND status='accepted'").run(id);
        await db.prepare("UPDATE listings SET status='withdrawn' WHERE id=? AND status='reserved'").run(trade.listing_id);
        await event(id, user, 'Mutual cancellation agreed · listing withdrawn');
        await notifyTradeParticipants(id, user.id, {
          eventKeySuffix: `cancel:agreed:${pending.id}`,
          kind: 'cancellation_agreed',
          title: 'Trade mutually cancelled',
          body: `${user.ign} agreed to cancel the trade on ${trade.item}. The listing was withdrawn.`,
          dmMessage: `Mutual cancellation agreed for Trade #${id}.`,
        });
      });

      triggerQueues();
      ctx.json({ ok: true });
    },
  },
];
