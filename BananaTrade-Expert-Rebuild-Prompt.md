# BananaTrade — Expert Rebuild and Phase 2 Specification

You are a senior full-stack engineer, Discord bot engineer, security-minded product architect, and product designer. Rebuild BananaSMP Trading Hub as a complete, working Minecraft item marketplace and companion Discord community bot. Reproduce the implemented capabilities described below and implement Phase 2. The purpose is to compare your remake with the original, so preserve the original application and its production data.

Deliver working software, not a static mockup, a collection of attractive components, or a plan without implementation. Challenge unsafe assumptions, explain meaningful tradeoffs briefly, and make sensible implementation decisions without repeatedly asking for permission to perform ordinary reversible development work.

1. PROJECT IDENTITY AND COMPARISON BOUNDARY

- Website/product: BananaSMP Trading Hub, also called BananaTrade.
- Discord bot name: BananaTrade.
- Original reference: https://bananatradehub.vercel.app/
- Reference repository: https://github.com/yatharthm7-cpu/BananaTrade.git
- Existing Windows workspace, if available: C:/Users/admin/Documents/BananaSMP Trading Hub.
- Implement your remake in a separate project directory and an isolated branch/repository. Use a separate preview URL and database. Never overwrite the original workspace, deploy over its production domain, reuse production customer data, or modify its Discord server merely to compare designs.
- If source access is unavailable, implement from this specification and identify any unverified parity assumptions. Never claim to have inspected source or passed tests you could not access.
- Treat source code and current behavior as evidence. This specification overrides stale documentation, old launch messages, demo listings, and misleading UI copy in the reference project.

2. ABSOLUTE RULE: NO DUMMY LISTINGS OR FABRICATED ACTIVITY

The reference currently has a fallback that displays labelled example cards when there are no listings. Do not reproduce it.

- Marketplace cards must come exclusively from genuine user submissions in the connected database and must pass the required approval rules.
- No seeded/demo/sample/mock/fake listings in production, development preview, or the comparison website. Labelling a fake card "Example" does not make it acceptable.
- Do not invent sellers, screenshots, inventory, completed trades, reviews, testimonials, prices, availability, scarcity, visitor counts, online-player counts, or sales totals.
- Do not use an AI-generated image, stock photograph, official banner, or generic item illustration as evidence that a player possesses an item.
- Real Minecraft catalog entries are allowed as reference choices in forms. A catalog choice such as Elytra is not a sale listing and must never be converted into one automatically.
- Unknown server-specific Rare/P2W items must be identified through owner configuration and genuine submissions. Do not invent BananaSMP item names, shop claims, enchantments, or rarity statistics.
- With zero approved listings, show a polished honest empty state: "No approved listings yet" and an appropriate action to sign in or submit an eligible item.
- Distinguish an empty database, no search matches, loading, and a failed data request. Never disguise a service error as an empty marketplace or fill an outage with mock data.
- Automated tests may create fixtures only inside isolated test stores used by explicit test commands. They must not appear in normal app startup, previews, deployed databases, bot announcements, or public pages. Never seed production on deployment.
- Remove "View example" actions and sample-data fallbacks. If authentication, storage, or Discord is unconfigured, display an honest setup/unavailable state.

3. TECHNICAL AND HOSTING REQUIREMENTS

Use React, TypeScript, Tailwind CSS, reusable accessible components, and a shadcn-compatible structure with shared UI in /components/ui and the @/ alias. Use Lucide icons where appropriate. Preserve the behavior of the existing components even if you improve their internal implementation.

The baseline uses Node.js APIs, an esbuild frontend bundle, React islands, local SQLite, Turso/libSQL for hosted data, Sharp image processing, and discord.js for the bot. You may reorganize the frontend within React/TypeScript if justified, but maintain functional parity and document route/data compatibility. Do not introduce a framework or infrastructure migration merely for preference.

- Website hosting: Vercel. Target Node.js 24 and verify current platform constraints before configuring uploads or background work.
- Persistent production database: Turso/libSQL. Local SQLite support should remain usable.
- Discord bot hosting: a separate persistent Node.js process on Pterodactyl. Do not host the bot's gateway process inside Vercel request handlers.
- Never rely on Vercel's local filesystem or process memory for durable users, sessions, listings, evidence, proposals, agreements, notifications, or retry queues.
- Keep the Discord bot's guild setup IDs and community state on persistent storage. Reconcile configuration between the separately hosted website and bot through explicit IDs and authenticated interfaces.
- Preserve server-side authorization and existing behavior when changing API names. Provide a route mapping or compatibility layer if necessary.
- No additional Minecraft plugin, Minecraft server integration, or separate paid infrastructure is assumed or required.

4. BRAND AND INTERFACE — IMPLEMENTED BASELINE

Create a professional Minecraft marketplace with black/grey surfaces and purple/pink accents. Preserve the BananaSMP identity rather than copying unrelated Roblox, portfolio, or component-demo branding.

Use the actual supplied files:

- assets/BananaSMP_Icon.png
- assets/BananaSMP_Banner.png

If they are unavailable, request the real assets or clearly identify the missing dependency. Do not silently generate replacement logos. Preserve original asset files. Render banners without stretching or pretending a square image is a suitable Discord guild banner.

Required existing visual capabilities:

- Official logo in the header/favicon and official banner in the hero.
- Bold BananaSMP Trading Hub typography and readable, restrained game-themed styling.
- Responsive listing cards with pointer spotlight/glow, appropriate touch behavior, and reduced-motion support.
- Flow Buttons: rounded resting shape, sliding arrow, expanding background fill, hover/active states, visible keyboard focus, reduced-motion fallback, and real button actions.
- TextBlockAnimation: configurable blockColor, animateOnScroll, delay, duration, and stagger; use it on the hero and important headings. Text must remain accessible and visible when animation is unsupported or reduced motion is enabled. GSAP is optional, not a prerequisite.
- Circular Explore navigation: responsive perimeter links, a central round close control, dark backdrop, accessible modal name, focus containment, Escape/backdrop dismissal, restored focus, scroll locking, and arrow-key navigation.
- Real circular-menu destinations: Marketplace, Browse, My trades, Trading guide, Post a listing, and Admin only for authorized admins. Essential trading actions must also be discoverable in their relevant screens.
- Preserve useful loading, empty, unavailable, validation, permission, success, closed-trade, and disputed states. Every primary control must work.

5. DISCORD-ONLY AUTHENTICATION AND IDENTITY

- Sign in exclusively with Discord OAuth. No email/password, Google, Microsoft, or other login options.
- Use the correct application credentials and exact HTTPS callback for the comparison deployment. The baseline callback path is /api/discord/callback. Do not reuse the original site's OAuth origin blindly.
- Use single-use, short-lived OAuth state bound to a secure browser nonce. Validate state, origin, callback, and cancellation/error outcomes.
- Sessions must be server-validated, revocable, and stored securely. Use HttpOnly, SameSite, and Secure cookies appropriately. Never place credentials or session tokens in browser-accessible storage or logs.
- Website admin access comes from an explicit allowlist of Discord user IDs, configured privately. Matching names or a hidden Admin button do not grant authority.
- Recheck live guild membership, the configured Verified Member role, screening, and active timeout restrictions for trading eligibility. Fail closed when eligibility cannot be determined.
- An account suspended on the marketplace cannot perform normal trading actions. Preserve historical records and staff access.
- Players set a self-reported Minecraft Java IGN before trading. Validate its format. Do not claim that Discord sign-in proves Minecraft ownership.
- Resolve public Java profiles and display the matching avatar/full-body skin beside sellers, in the signed-in header, and in My trades. Use a same-origin bounded/cached image service and a clear logo fallback for missing profiles or provider outages.
- Skin display does not prove account ownership, a paid license, current possession, or premium status. Self-selected Premium/Cracked Discord roles are preferences/labels, not verification.

6. LISTINGS AND NINE-SLOT RULE — IMPLEMENTED BASELINE

Only Rare and P2W items may be listed or offered. Do not introduce common-item trading, real-money checkout, cryptocurrency, or in-game currency exchange in this release.

Each listing requires a real player's submission containing catalog/server-specific item identity, category, quantity, custom name when applicable, enchantments/levels, durability when applicable, rarity/shop-origin explanation, desired items, optional notes, and a compulsory in-game screenshot.

- Ask players to show the item, inventory quantity, and readable tooltip details. Do not claim automatic image-content or ownership verification.
- Validate fields and image content server-side. Accept still PNG/JPEG/WebP up to 2 MiB per listing screenshot, at least 320 × 180 pixels. Reject malformed, animated, oversized, decompression-heavy, or unsupported uploads. Strip metadata and store a normalized image.
- Staff review is required before publication. Rejection includes a reason. Only approved, available listings from active sellers appear publicly.
- Distinguish staff review of submitted evidence from a guarantee of authenticity or delivery.
- Pending-review, open, and reserved listings occupy one slot each. Maximum: nine per player, enforced transactionally on creation and restoration.
- Completed, rejected, hidden, or withdrawn listings release slots according to documented rules. Never release a reservation just because a dispute opens.
- Owners can withdraw eligible open/pending-review listings. Reserved listings use the trade-resolution rules.
- Support search by item/seller/custom name, Rare/P2W filters, enchantment/level filtering, and existing sorting behavior. Preserve deep links to genuine listings.
- Show real submitted screenshots prominently; generic catalog artwork may supplement them but cannot replace evidence.

7. STRUCTURED OFFERS AND NEGOTIATION — IMPLEMENTED PHASE 1

Opening a genuine listing allows another eligible player to make an item offer. Submitting it returns its real trade ID and navigates directly to its private trade room.

- Buyer-side proposals contain 1–3 structured Rare/P2W items, with quantity, relevant attributes, origin explanation, notes, and compulsory screenshots.
- Combined source screenshot size and stored normalized evidence must each be at most 2 MiB per proposal. Keep encoded requests within supported platform limits; the baseline uses a 2,820,000-byte request cap.
- The seller's listed item and full listed quantity stay fixed. Partial purchases are not supported.
- Counteroffers describe what the buyer would give. Preserve the actual uploader's identity; an image supplied by the seller is not evidence that the buyer owns the depicted item.
- Only the other participant may respond to the current proposal. A player cannot accept their own proposal.
- Every proposal is an immutable numbered revision. Reject stale submissions and responses.
- Show added/removed items, quantity changes, and relevant attribute/note changes between versions.
- Evidence may be reused only inside the same trade for identical item facts and the same or a lower quantity. New items, increased quantities, or changed facts need new screenshots.
- Buyer-side evidence remains clearly labelled submitted/not staff-reviewed unless an actual review workflow records otherwise.
- Preserve the baseline 20-proposals-per-author-per-minute database limit and 50-counteroffer ceiling, or document a justified stricter equivalent.
- Pending requests can be declined or cancelled. Do not allow duplicate live requests from the same buyer for the same listing.

8. GUIDED TRADE ROOM AND ACCEPTANCE — IMPLEMENTED PHASE 1

Routes must support /trade/:id and My trades. Access is limited to participants and appropriately authorized staff.

Show a comprehensible progress strip: Offer sent → Negotiating → Accepted → Exchange in Minecraft → Both confirm → Completed. Clearly represent declined, cancelled, expired, and disputed outcomes without presenting them as successful completion.

Display whose turn it is, who is waiting, the latest revision, both IGNs/avatars, copy buttons, exact Seller gives/Buyer gives terms, screenshots, review labels, proposal history, and an activity timeline. Use side-by-side panels on desktop and stacked panels on mobile. Preserve a manual Refresh trade action even after Phase 2 background updates are added.

Acceptance requires an explicit review screen and confirmation of both sides, quantities, and screenshots. Immediately before committing, validate the current proposal, correct actor, both participants' live Discord eligibility, active linked accounts, and listing availability.

Reserve the listing and close competing pending requests atomically. Two competing acceptances must never succeed. Record why the other requests closed.

Save a versioned immutable accepted agreement including trade reference, both account/Discord IDs and IGNs at acceptance, complete item details for both sides, exact quantities, proposal version, review labels, acceptance actor/time, evidence references, image bytes, and SHA-256 hashes.

Preserve agreement images independently of mutable listing records. Later profile, listing, proposal, or moderation changes must not rewrite the agreement. Private evidence must remain access-controlled after completion.

For legacy data, preserve original accepted records without inventing missing buyer evidence. Older pending text-only offers cannot be accepted until structured evidence is supplied through a valid new proposal. Migrations must be additive, repeat-safe, and tested on both adapters.

9. DISPUTES AND MODERATION — IMPLEMENTED BASELINE

- Participants can open a private dispute for an eligible accepted/completed trade and submit bounded notes and HTTPS evidence links.
- Open disputes pause normal trade actions. Preserve exact accepted terms and event history.
- Staff can review, record reasons, resume an accepted trade with reset confirmations where appropriate, cancel through the review path and withdraw the listing, or record a decision on an already completed trade.
- A staff member cannot resolve their own trade's dispute.
- Ordinary cancellation, hiding, or account suspension must not silently cancel/reopen an accepted listing after either player has confirmed exchange. Preserve the reservation for review.
- Admin currently supports listing review/rejection, hiding/restoration with slot checks, trade inspection/moderation, disputes, member suspension/reinstatement, and an audit history.
- Enforce every permission on the server. Protect owner/admin configuration. Do not claim an unrestricted control exists unless it is implemented safely.

10. DISCORD COMMUNITY BOT — IMPLEMENTED BASELINE

Reproduce the bot as a separately hosted Node.js/discord.js service. Preserve slash commands, guild scoping, actual authorization, persistent state, and restart recovery. Comparison testing must use an isolated guild/configuration; do not mutate the original guild automatically.

Setup and hierarchy:

- /setup is restricted to the actual configured guild owner.
- Ordinary setup updates tracked resources in place, persists real IDs, prevents duplicates, and preserves unrelated channels/roles/messages. Matching untracked names require review rather than automatic takeover/deletion.
- /setup rebuild:true is an explicit destructive mode for tracked bot-created channels only. Explain message loss. Never delete unrelated resources or categories containing unrelated content.
- Correct human order: Owner > Developer > Moderator > Middleman > Verified Member. The managed bot role must be high enough to manage applicable roles. Handle fresh role data and tied raw positions correctly.
- Developer must not receive blanket Administrator. Optional preference roles must have zero authority. Middleman status is not a guarantee of custody or safety.
- Preserve nine optional self-service roles: Java, Bedrock, Cracked, Premium, Updates, Giveaways, Poll, Announcement, Trade Radar. /roles adds/removes only the configured choices; Trade Radar subscription requires verification.

Compact server layout: five categories, seventeen text channels, four voice rooms. Use readable emoji-prefixed names and appropriate permissions:

- START HERE: welcome, rules, verification.
- TRADING HUB: announcements, trade-radar, trading-guide, official-middlemen, trade-discussion, safety-notices, giveaways, polls.
- SUPPORT: faq, help-desk, bug-reports, suggestions.
- VOICE LOUNGES: lounge, trade-lounge, support-lounge.
- STAFF: staff-room, setup-log, staff-voice.

No ticket system and no per-trade Discord channels. Shared support must remain reachable for verification problems. Protect staff areas, restrict official publishing, and prevent unverified users from bypassing access through threads/voice/attachments. Avoid unnecessary mention permissions.

Verification:

- /verify and the rules-acceptance button use identical checks.
- Discord account age at least 24 hours; guild membership at least 10 minutes; screening complete where enabled; not a bot; no active timeout.
- Grant only Verified Member, record acceptance/rules version, and handle repeated verification safely.
- Explain Discord community access precisely. It does not verify email, phone, identity, Minecraft ownership, or item possession.
- Use compact formatted panels, appropriate inline fields, and official assets. Discord controls actual embed width; do not promise a forced horizontal layout on every client.

Community commands:

- /greet set and /greet preview: configurable channel/template/enabled state; placeholders for user, username, server, member count. Welcome cards include member context, honest inviter information where known, official branding, and a Click Here link to the actual verification channel.
- /invites [user]: best-effort invite attribution from observed invite changes. Handle ambiguous joins, rejoining users, vanished invites, vanity links, and downtime without fabricated credits.
- /giveaway start, end, reroll: verified-member entries, duplicate/bot/host checks, stated prize/conditions, persisted draw results before delivery, restart recovery, and rerolls excluding previous winners. Do not fabricate entrants or promise automated prize transfer.
- /poll: working native Discord polls, supported question/choice/duration options, optional multiple selections, and proper authorization.
- /embed: staff-created branded embeds with validated fields/colors and optional official banner.
- /container: actual Discord Components V2 containers, not an embed pretending to be V2.
- /bot-status: truthful feature readiness and recovery/pending-work status.
- /emoji-import: authorized import of accessible custom static/animated Discord emoji into the configured server or bot application. Preserve GIF animation, validate allowed sources/file data/size, prevent name collisions, and check real permissions/slots. Do not invent emoji IDs, use self-bots/user tokens, or claim arbitrary GIF attachments/stickers/bulk server cloning are supported.

Replace stale Discord copy claiming website requests are unavailable. Explain the actual current manual Minecraft exchange flow. Do not advertise escrow or future capabilities as operational.

11. TRADE RADAR AND EXISTING DISCORD INTEGRATION

Approved genuine listings queue an announcement in 📡│trade-radar with a working listing link, item/category/quantity/seller/desired-items information, and the optional Trade Radar role ping.

- Announce approval, not submission. Do not reping on routine restoration.
- Whitelist the intended role mention; suppress @everyone and unintended user/role mentions.
- Persist delivery work and retry state. Prevent concurrent workers from claiming the same job. Respect rate limits and Discord's available deduplication mechanisms.
- Do not claim unconditional exactly-once external delivery across every crash window. Document unavoidable delivery uncertainty honestly.
- Keep website-specific channel/role IDs explicit because website and bot run on different machines.
- Existing trade DMs are optional and best-effort. Phase 2 must add durability without changing consent or making failed DMs fail the trade itself.

12. PHASE 2 — NEW WORK REQUIRED: NOTIFICATION INBOX

Implement a real persistent notification bell/inbox with unread counts, mark-read actions, pagination, timestamps, event type, and a direct authorized link to the relevant trade/listing.

Notify the appropriate recipients about new offers, counteroffers, acceptance, decline, cancellation requests/decisions/withdrawals, the other player's receipt confirmation, completion, disputes/evidence/staff decisions, and listing approval/rejection.

- Generate records in the same transaction as the corresponding business event. Do not write a successful action and then lose its notification because a later request fails.
- Use stable unique event/recipient keys. Retries, double clicks, repeated polling, and worker restarts must not create duplicates.
- Inbox records survive browser closure and serverless restarts. Never implement them only in localStorage or process memory.
- Restrict reads/updates to the recipient. Do not leak private trade details in counts, public endpoints, or unrelated accounts' notifications.
- Keep DM preferences explicit and opt-in. Website notifications work even with DMs disabled or blocked.

13. PHASE 2 — NEW WORK REQUIRED: DURABLE DM DELIVERY

Add a durable outbox with recipient/event identity, state, attempts, next-attempt time, bounded claim/lease, last safe error, and provider identifiers where available.

Dispatch only committed events. Use bounded retries/backoff, honor rate-limit instructions, stop retry storms for permanent failures, and make failed deliveries visible to authorized staff without exposing credentials or private evidence.

Use supported Vercel background execution for immediate attempts and a protected retry path. Account for the actual plan's scheduling limits; do not assume minute-by-minute cron. The existing Pterodactyl bot may act as a continuous worker through a properly authenticated internal interface if needed. Do not introduce an unnecessary extra hosting provider.

Do not guarantee perfect exactly-once Discord delivery where the provider cannot guarantee it. Minimize duplicate messages with stable job identities and reconcile ambiguous delivery outcomes where possible. The inbox remains the durable source of notification history.

14. PHASE 2 — NEW WORK REQUIRED: AUTOMATIC UPDATES

Refresh active trade state and notification counts while the page is visible. A lightweight HTTP polling implementation is acceptable. Use configurable intervals, one in-flight request per resource, cancellation on navigation/logout, failure backoff, and refresh when the page becomes visible again.

- Avoid fetching image blobs or full histories on every tick. Use lightweight change/version checks where practical.
- Preserve unsent form drafts, selected files, scroll position, and dialog context. Never rebuild the entire page on every poll.
- When a proposal changes, mark an open acceptance review stale and require review of the new version. The server must still reject stale acceptance.
- Update turn/status/receipt/cancellation/dispute controls promptly and consistently. Use accessible live announcements without repeatedly reading the whole page.
- A temporary network error must show a useful retry state rather than erase valid loaded content or pretend the trade completed.

15. PHASE 2 — NEW WORK REQUIRED: RECEIPTS AND EXCHANGE ARRANGEMENTS

Replace vague confirmation wording with "I received the agreed items." Show that participant's expected received items from the immutable agreement and require explicit acknowledgement.

Store each participant's confirmation timestamp and show both states. Complete exactly once, transactionally, only when both have confirmed and no dispute/cancellation restriction blocks it. Repeated requests must be idempotent and must not duplicate events, notifications, or completed counts.

Provide a simple private arrangement area for proposed server/location and optional meeting time with timezone. Identify the author and the other player's acknowledgement before labelling arrangements agreed. Meeting changes do not modify accepted item terms. An arrangement or confirmation is player-reported, not server-verified attendance or delivery.

Never auto-complete a trade because time has passed. Do not claim the site moves items, locks inventories, holds escrow, detects duplication, guarantees safety, or reverses Minecraft transactions.

16. PHASE 2 — NEW WORK REQUIRED: MUTUAL CANCELLATION

- Pending proposals can still be cancelled by either participant.
- For accepted trades with neither receipt confirmed and no open dispute, provide Request cancellation, a reason, the other participant's explicit agree/decline response, and withdrawal of an unanswered request.
- Show the pending cancellation clearly. Use a consistent transactional rule to prevent receipt confirmation, cancellation acceptance, and dispute creation from producing contradictory outcomes.
- If either receipt has already been confirmed, require dispute/staff review. Never silently reopen or discard that exchange.
- Agreed cancellation must close the trade once, preserve the agreement/evidence/history, and release its reservation safely. Prefer withdrawing the listing; a seller can submit a fresh listing for review rather than automatically republishing potentially outdated inventory.
- Completed trades use dispute review rather than ordinary cancellation.
- Notify both sides appropriately. Repeated cancellation actions must not duplicate records or free a slot twice.
- Never give an admin an ordinary cancellation route that bypasses these safeguards.

17. SECURITY, DATA MODEL, AND OPERATIONS

Model users/Discord identities, sessions/OAuth state, listings/proofs/reviews, trades, immutable proposals/items/evidence, accepted agreements/images/hashes, events, disputes/evidence/decisions, notification preferences/inbox/outbox, receipts, meeting arrangements, cancellation requests, audit records, and Trade Radar delivery work.

Use constraints, indexes, foreign keys where supported, and transactions for invariants. Do not rely on UI state, array contents, caches, or disabled buttons as the source of truth. Test local SQLite and the hosted libSQL adapter.

Use safe image processing, bounded requests, parameterized SQL, canonical-origin checks, rate limits, short-lived OAuth state, revocable sessions, and private evidence authorization. Sanitize rendered content and prevent accidental mass mentions.

Keep all secrets server-side and outside Git/client bundles/logs. Configuration names include DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, DISCORD_REDIRECT_URI, DISCORD_TOKEN, GUILD_ID, DISCORD_ADMIN_USER_IDS, DISCORD_VERIFIED_ROLE_ID, DISCORD_TRADE_FEED_CHANNEL_ID, DISCORD_TRADE_RADAR_ROLE_ID, TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, and CRON_SECRET. Add only necessary private worker credentials. Never ask for secrets to be pasted into public documents.

Provide additive migrations and a documented backup/restore approach covering database records and evidence together. Do not purge accepted evidence as routine cleanup. Do not connect the comparison build to production data without a separate authorized migration plan.

18. SCOPE DISCIPLINE AND WHAT IS NOT ALREADY IMPLEMENTED

Reproduce the baseline and implement Phase 2 fully. Do not mislabel public reputation profiles, star ratings, saved searches/watchlists, expiry/renewal automation, or granular staff-permission redesign as existing features. Those belong to later scope unless separately requested.

Do not add payments, Minecraft/Microsoft sign-in, a ticket system, per-trade Discord channels, automatic item delivery, fake reputation, fabricated analytics, or additional service dependencies to make the product appear complete.

19. REQUIRED VERIFICATION

Create a feature-parity matrix with three columns: baseline reproduced, Phase 2 implemented, and evidence/test result. Report partial or unavailable integrations honestly. The reference Phase 1 had 48 automated tests; that number is context, not a target to inflate.

Meaningful automated coverage must include:

- Genuine empty marketplace and failed-data states; zero fake listing/activity fallback.
- Discord-only sessions/OAuth replay/origin handling and server authorization.
- Nine-slot races, restoration, and disputed/confirmed reservation safety.
- Required Rare/P2W item fields, image decoding, aggregate size caps, and private evidence access.
- Proposal ownership, immutable revisions, changed-evidence rules, stale reviews, and rate limits.
- Both players' eligibility revocation, Discord outages, suspension during acceptance, and competing acceptance.
- Immutable identities/terms/image bytes/hashes despite later mutable-record changes.
- Legacy accepted/pending migration and repeated initialization without data loss.
- Transactional inbox/outbox creation, unread isolation, duplicate prevention, retry leases, blocked DMs, and worker recovery.
- Visibility-aware polling, preserved drafts/files, stale acceptance dialogs, and recoverable network errors.
- Duplicate receipt confirmation, exactly one completion record, cancellation/receipt/dispute races, and staff conflict-of-interest restrictions.
- Repeat-safe Discord setup, hierarchy/permission checks, role subscriptions, verification, ambiguous invites, persisted giveaway results, and mention restrictions.

Run type checks, production build, tests, and actual startup checks. Inspect the rendered website on desktop/mobile, keyboard navigation, dialogs, reduced-motion behavior, form states, and browser errors. Test real file selection/upload when the environment allows it. Do not mark a skipped browser upload as passed because API fixtures succeeded.

Validate the website-to-database flow on the isolated deployed preview. For live integration readiness, use two real Discord accounts and an isolated authorized guild: genuine listing and screenshot, approval, offer, counteroffer, latest-version acceptance, reservation, saved agreement, manual Minecraft exchange, both receipts, notifications, and a separate dispute/cancellation scenario. If you cannot perform the actual in-game step, explicitly leave that as a manual release gate.

20. DELIVERABLES AND DEFINITION OF DONE

Deliver complete runnable source for the website and bot, an honest empty initial database, migrations, environment-variable names without secret values, installation/start/build/test commands, Vercel deployment configuration, Pterodactyl bot instructions, a feature-parity matrix, and a concise comparison guide.

Document the remaining manual checks and any service setup genuinely requiring the owner. Do not claim production readiness from a successful build alone. Do not overwrite or publish over the original application without explicit authorization.

Start with a brief architecture and implementation sequence, then build the baseline and Phase 2 in coherent verified increments. Continue through integration and testing. Finish with working artifacts and evidence, not "I can build this" or an unfinished scaffold.
