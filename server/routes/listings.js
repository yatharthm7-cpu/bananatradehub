// Public listings, listing submission, offers, and listing moderation.
const { fail, field } = require('../http');
const { transaction } = require('../db');
const { listingDetails, screenshot } = require('../listing-proof');
const { validateOffer, saveOffer, summary: offerSummary } = require('../trade-offers');
const { allListings, publicListings } = require('../services');

const UPLOAD_LIMIT = 2_820_000;

module.exports = [
  {
    method: 'GET', path: '/api/listings',
    async handle(ctx) {
      ctx.json(await ctx.app.db.prepare(publicListings + ' ORDER BY l.id DESC LIMIT 250').all());
    },
  },
  {
    method: 'GET', path: /^\/api\/listings\/(\d+)$/,
    async handle(ctx, [, id]) {
      const listing = await ctx.app.db.prepare(publicListings + ' AND l.id=?').get(Number(id));
      if (!listing) fail(404, 'This listing is no longer available.');
      ctx.json(listing);
    },
  },
  {
    method: 'POST', path: '/api/listings', upload: UPLOAD_LIMIT,
    async handle(ctx) {
      const { db, requireSlot } = ctx.app;
      const { body, user } = ctx;
      await requireSlot(user.id);
      await ctx.requireVerified();
      const details = listingDetails(body, field);
      const wants = field(body.wants, 'Looking for', 2, 100);
      const notes = field(body.notes ?? '', 'Notes', 0, 500);
      if (!Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 100000) fail(400, 'Enter a quantity from 1 to 100,000.');
      const image = await screenshot(body.screenshot);
      await ctx.requireUser();
      const id = await transaction(db, async () => {
        await requireSlot(user.id);
        const { lastInsertRowid } = await db.prepare("INSERT INTO listings(seller_id,item,category,quantity,wants,notes,status) VALUES(?,?,?,?,?,?,'review')")
          .run(user.id, details.item, body.category, body.quantity, wants, notes);
        await db.prepare('INSERT INTO listing_proofs(listing_id,details,image) VALUES(?,?,?)').run(lastInsertRowid, JSON.stringify(details), image);
        return lastInsertRowid;
      });
      ctx.json({ id, status: 'review' }, 201);
    },
  },
  {
    method: 'POST', path: /^\/api\/listings\/(\d+)\/(request|withdraw|hide|restore|approve|reject)$/,
    upload: route => route.endsWith('/request') ? UPLOAD_LIMIT : undefined,
    async handle(ctx, [, rawId, action]) {
      const { db, requireSlot, hideListing, event, audit, pushNotification, notifyTradeParticipants, triggerQueues } = ctx.app;
      const { body, user } = ctx;
      const id = Number(rawId);
      if (['hide', 'restore', 'approve', 'reject'].includes(action)) await ctx.requireAdmin();
      let offeredItems;
      if (action === 'request') {
        await ctx.requireVerified();
        const available = await db.prepare("SELECT l.id FROM listings l JOIN users u ON u.id=l.seller_id WHERE l.id=? AND l.status='open' AND u.suspended=0 AND l.seller_id<>?").get(id, user.id);
        if (!available) fail(409, 'This listing is unavailable.');
        offeredItems = await validateOffer(body, { db, actorId: user.id, field });
      }
      const newTrade = await transaction(db, async () => {
        const listing = await db.prepare(`SELECT l.*,u.suspended,p.details FROM listings l JOIN users u ON u.id=l.seller_id
          LEFT JOIN listing_proofs p ON p.listing_id=l.id WHERE l.id=?`).get(id);
        if (!listing) fail(404, 'Listing not found.');
        if (action === 'request') {
          if (listing.status !== 'open' || listing.suspended || !listing.details) fail(409, 'This listing is unavailable.');
          if (listing.seller_id === user.id) fail(400, 'Choose another player’s listing.');
          if (await db.prepare("SELECT id FROM trades WHERE listing_id=? AND buyer_id=? AND status IN ('pending','accepted')").get(id, user.id)) fail(409, 'You already requested this listing.');
          const tradeId = (await db.prepare('INSERT INTO trades(listing_id,buyer_id,offer) VALUES(?,?,?)').run(id, user.id, offerSummary(offeredItems.map(item => item.details)))).lastInsertRowid;
          await saveOffer(db, tradeId, 0, user.id, offeredItems);
          await event(tradeId, user, 'Offer sent · v0');
          await notifyTradeParticipants(tradeId, user.id, {
            eventKeySuffix: 'offer:v0',
            kind: 'offer_received',
            title: 'New offer received',
            body: `${user.ign} sent an offer for your ${listing.item}.`,
            dmMessage: 'A new offer is waiting for you.',
          });
          return tradeId;
        }
        if (action === 'approve' || action === 'reject') {
          if (listing.status !== 'review' || listing.suspended || !listing.details) fail(409, 'This listing cannot be reviewed.');
          if (action === 'approve' && body.proofReviewed !== true) fail(400, 'Confirm you checked the item, eligibility, and screenshot.');
          const note = action === 'reject' ? field(body.reason, 'Rejection reason', 3, 300) : null;
          await db.prepare('UPDATE listing_proofs SET review_note=? WHERE listing_id=?').run(note, id);
          await db.prepare('UPDATE listings SET status=? WHERE id=?').run(action === 'approve' ? 'open' : 'rejected', id);
          if (action === 'approve') {
            await db.prepare('INSERT INTO listing_feed(listing_id) VALUES(?)').run(id);
            await pushNotification({
              userId: listing.seller_id,
              eventKey: `listing:${id}:approved`,
              kind: 'listing_approved',
              title: 'Listing approved',
              body: `Your ${listing.item} listing is now live on the marketplace.`,
              href: `/listing/${id}`,
            });
          } else {
            await pushNotification({
              userId: listing.seller_id,
              eventKey: `listing:${id}:rejected`,
              kind: 'listing_rejected',
              title: 'Listing rejected',
              body: `Your ${listing.item} listing was not approved: ${note}`,
              href: '/trades',
            });
          }
          await audit(user, action === 'approve' ? 'Listing approved' : 'Listing rejected', id);
        } else if (action === 'withdraw') {
          if (listing.seller_id !== user.id) fail(403, 'This listing belongs to another player.');
          if (!['open', 'review'].includes(listing.status)) fail(409, 'Only open or submitted listings can be withdrawn.');
          await hideListing(id, 'withdrawn');
        } else if (action === 'hide') {
          if (!['open', 'reserved'].includes(listing.status)) fail(409, 'Only active listings can be hidden.');
          if (await db.prepare(`SELECT t.id FROM trades t LEFT JOIN disputes d ON d.trade_id=t.id
            WHERE t.listing_id=? AND (d.status='open' OR (t.status='accepted' AND (t.buyer_done=1 OR t.seller_done=1)))`).get(id)) {
            fail(409, 'Use dispute review to resolve the recorded exchange before hiding this listing.');
          }
          await hideListing(id);
          await audit(user, 'Listing hidden', id);
        } else {
          if (listing.status !== 'hidden' || listing.suspended || !listing.details) fail(409, 'Only previously approved listings from active members can be restored.');
          await requireSlot(listing.seller_id);
          await db.prepare("UPDATE listings SET status='open' WHERE id=?").run(id);
          await audit(user, 'Listing restored', id);
        }
        return undefined;
      });
      if (newTrade || action === 'approve') triggerQueues();
      ctx.json({ ok: true, ...(newTrade ? { tradeId: newTrade } : {}) });
    },
  },
];

module.exports.allListings = allListings;
