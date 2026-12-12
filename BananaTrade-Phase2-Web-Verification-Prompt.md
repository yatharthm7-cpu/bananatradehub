# BananaTrade — Website-Only Verification and Phase 2 Implementation Prompt

Act as a senior full-stack engineer, Discord bot engineer, and security-minded product architect. Continue the existing BananaSMP Trading Hub application. Audit the current implementation, then implement the changes below as working, integrated features. Preserve working functionality and data. Do not stop at a proposal, static mockup, or attractive controls without server behavior.

1. CONTEXT AND PRIORITIES

- Existing project: C:/Users/admin/Documents/BananaSMP Trading Hub.
- Reference repository: https://github.com/yatharthm7-cpu/BananaTrade.git
- Existing production website: https://bananatradehub.vercel.app/
- Website: React/TypeScript components, Tailwind/shadcn-compatible structure, Node.js APIs, Vercel hosting, Turso/libSQL persistence, local SQLite development support.
- Bot: BananaTrade, a separate Node.js/discord.js process hosted on Pterodactyl.
- Preserve /components/ui, the circular Explore menu, Flow Buttons, text-reveal animation, public Java skin display, official logo/banner, and the purple/pink/black/grey design.
- Phase 1 already implements structured offers with private screenshots, a guided trade room, both-player acceptance eligibility checks, atomic reservation, immutable agreements/evidence, and legacy-data handling. Inspect and extend it rather than duplicating it.
- If this task is applied to an isolated comparison remake, work in that remake's own directory, database, guild, and preview. Do not cross-connect it to the original production data or Discord server without authorization.

Implement in this order: website-only verification and audit embeds; persistent notification inbox/outbox; live trade updates; clearer receipt confirmation and exchange arrangements; mutual cancellation. Verify each increment before proceeding.

2. NEW VERIFICATION POLICY — SUPERSEDES THE OLD FLOW

Discord account verification must happen through the official website's Discord OAuth sign-in flow. There must be no independent Discord verification button or slash-command path that grants Verified Member access.

The user journey must be:

Welcome/rules message with official website link → website rules/onboarding → Sign in with Discord → Discord authorization → server-side eligibility checks → Verified Member assignment when eligible → recorded result → professional embed queued for the verification channel.

No separate manual "Verify" button is required after OAuth. Eligible members should complete verification automatically through this web flow. A rules-acceptance checkbox before initiating sign-in is appropriate; it is consent, not a second Discord verification mechanism.

Critical: do not create a circular dependency. An unverified guild member must be able to sign in and reach the website onboarding page. A missing Verified Member role blocks protected trading actions, not the OAuth entry point itself.

Keep authentication and verification separate. Discord authentication can succeed while community verification remains pending or blocked. Never report "verified" merely because a code exchange succeeded.

3. WEBSITE ONBOARDING AND ELIGIBILITY

Provide a polished /verify or equivalent website onboarding screen showing current rules, what Discord access means, requirements, and Sign in with Discord as the only authentication method.

Bind explicit rules acceptance and the current rules version to server-stored OAuth state. After the callback establishes the real Discord identity, associate that consent with the correct account. Do not accept a client-supplied user ID, username, role flag, or unbound consent timestamp as authority.

Preserve the existing eligibility policy unless the owner explicitly changes it:

- The Discord account is at least 24 hours old.
- The member has been in the configured guild for at least 10 minutes.
- Discord membership screening is complete where enabled.
- The account is not a bot.
- The member is not actively timed out.
- The marketplace account is not suspended or blocked.

Use authoritative Discord data and server time. The Verified Member role must not be required to pass these initial checks because this workflow is responsible for granting it.

If the authenticated user is not in the guild, show the configured legitimate invite and explain that they must join. Do not silently add guild-joining scopes or auto-join users without a separate requirement.

If account age, membership duration, or screening is incomplete, show the exact actionable pending reason and a server-calculated eligible time where possible. Keep protected trading actions unavailable. While the verification page is visible, a bounded authenticated eligibility refresh may complete the same website-originated verification automatically once conditions pass. Do not add a Discord-button bypass or require repeated pointless logouts.

OAuth cancellation, invalid state, replay, missing identity, or provider failure must not count as successful verification. Preserve single-use state, nonce binding, allowed origins, secure sessions, safe redirects, and rate limiting.

4. ROLE ASSIGNMENT AND AUTHORITATIVE STATE

Create a dedicated website-verification record, scoped to Discord user, configured guild, current guild membership, and rules version. Suggested states: authenticated_pending, role_assignment_pending, verified, blocked, and revoked. Define transitions precisely rather than relying on arbitrary strings in UI code.

Store applicable timestamps, method=discord_oauth_website, rules acceptance/version, membership join timestamp, safe failure reason, and stable operation/event IDs. Do not store unnecessary OAuth credentials or mark Minecraft ownership as verified.

Grant only the configured Verified Member role. Validate the guild, member, role ID, role safety, Manage Roles permission, and bot hierarchy. Never grant Owner, Developer, Moderator, Middleman, or optional platform/preference roles as part of verification. Never solve permission problems by automatically granting Administrator.

Assign the role idempotently, then confirm the actual outcome before marking verification successful. Role assignment and database writes are separate systems: use persisted pending operations and reconciliation. Do not hold a database write transaction across long Discord network calls or pretend remote role assignment and a SQL commit are one atomic operation.

Handle role-already-present, concurrent callbacks, partial success, database failure after role assignment, bot outages, role deletion, hierarchy changes, and retry recovery. Never mark success when assignment failed. A previously assigned role alone must not be manufactured into a website-verification history record.

Protected website trading actions must require the applicable active website-verification record plus current Discord membership/role/timeout eligibility. Acceptance must recheck both participants. Removing access must not erase trade history or evidence.

When a member leaves or rejoins, do not silently reactivate a record from an earlier membership. Revalidate current membership and the website flow. A live guild owner can always change Discord permissions outside the application; do not claim the application can prevent all owner/admin platform overrides.

5. REMOVE OLD DISCORD VERIFICATION BYPASSES

Audit bot command registration, interaction handlers, setup panels, saved message IDs, greetings, FAQ/rules text, and onboarding links.

- Remove the role-granting /verify command from the configured guild's registered commands, without deleting unrelated commands.
- Disable its old role-granting handler and any public equivalent endpoint.
- Old/cached /verify interactions may reply with a short website redirect message, but must not grant the role.
- Old verification buttons must never continue assigning roles. Remove components from tracked bot-owned verification panels where appropriate; stale interactions must return the official website link without mutation.
- Ordinary /setup reruns must not recreate manual verification buttons or restore old grant handlers.
- Update welcome, rules, FAQ, guidance, and status messages to say verification is completed on the official website.
- Replace the old welcome destination that pointed users to a manual-verification channel. Use the official website verification URL. Prefer a plainly visible URL; do not introduce another interaction button that performs verification.
- Preserve the nine optional /roles choices and their zero-authority behavior. Verified-only bot features must use the new policy consistently rather than accepting a legacy role snapshot as proof of website completion.
- Do not break giveaways, polls, greetings, invite tracking, embeds, Components V2 containers, emoji import, Trade Radar, or bot readiness checks.

6. THE SEPARATE DISCORD VERIFICATION CHANNEL

Create or safely reuse a text channel named verification, optionally formatted as 🔐│verification, in the configured guild. Its new purpose is website sign-in/verification audit embeds, not manual role verification.

Use a persisted DISCORD_VERIFICATION_LOG_CHANNEL_ID. Do not identify the destination by name alone during each delivery, create duplicate channels on reruns, or accidentally post to another guild.

Default visibility: Owner, Developer, and appropriately authorized moderation staff can read the log; ordinary members cannot read sign-in activity or post there. The bot needs View Channel, Send Messages, Embed Links, and attachment permissions if local brand files are attached.

Public welcome/rules channels must remain available to newcomers and contain the website instructions. Do not make newcomers depend on a private audit channel to find the sign-in link.

If the current public verification channel is being repurposed, audit and explain the permission change and preserve existing unrelated content. Update only tracked bot-owned onboarding messages. Do not purge channel history or rebuild unrelated channels.

7. PROFESSIONAL EMBED FOR EACH COMPLETED WEBSITE SIGN-IN

Every successfully completed Discord OAuth sign-in must create one durable sign-in event and queue one corresponding professional embed. A returning user signing out and completing OAuth again creates a new event. A page reload, polling request, cookie/session refresh, retry, or replay of the same callback does not.

Use accurate event types:

- First eligible website verification: "Website verification completed".
- Returning verified member: "Website sign-in" with status "Already website-verified; access confirmed".
- Authenticated but ineligible member: "Website sign-in — verification pending" or an equally clear truthful status.
- A pending member later becoming eligible through the authenticated website workflow: a separate verification-completed event, not another invented login.

Do not send "verified successfully" when the role is missing, the database state is pending, or eligibility failed. Invalid/denied OAuth attempts belong in restricted security diagnostics, not successful-login announcements.

Use the official BananaSMP logo as author/footer branding, the member's public Discord avatar as a thumbnail where appropriate, a tasteful purple/pink accent, compact paragraphs, readable inline fields, and a timestamp. Avoid a huge banner on every sign-in. Validate current Discord message/embed limits.

Suggested template, populated only from real server-side data:

Author: BananaSMP Trading Hub
Title: Website verification completed / Website sign-in / Verification pending
Description: <@{discord_user_id}> completed Discord sign-in through the official BananaSMP website.
Fields: Discord account; Discord user ID; actual access/verification status; account creation time; guild join time; event time; method=Discord OAuth on official website; rules version.
Optional field: Minecraft IGN, only when actually provided, explicitly labelled self-reported.
Footer: BananaSMP • Website verification • {non-secret audit reference}.

Use placeholders only in source templates/documentation, never as fabricated rendered event values. Omit unavailable optional fields rather than inventing them. Distinguish a successful sign-in from a successful verification in both title and status.

Never include email addresses, IP addresses, location, browser fingerprints, passwords, OAuth codes, access/refresh tokens, session cookies, bot tokens, internal secrets, or private trade evidence. Do not attach authentication URLs containing state or credentials. Use allowed_mentions with no automatic user/role/everyone pings.

8. RELIABLE VERIFICATION LOG DELIVERY

Persist the event and outbox job with a stable unique event key. Atomically relate the final recorded verification result and its notification event where possible. Send only committed outcomes.

Use safe claims/leases, bounded batches, retries/backoff, rate-limit handling, recorded message IDs, and reconciliation for ambiguous sends. Prevent concurrent workers and callback retries from creating duplicate jobs or granting repeated roles.

A failed log message must not destroy an established session or revoke an otherwise successful verification. Staff should see delivery failures through a private readiness/outbox view and be able to retry safely. Players should see meaningful access state, not internal queue implementation details.

Use Vercel-supported background execution for immediate attempts and persistent retry processing compatible with the actual plan. The existing Pterodactyl bot can be a continuous delivery worker via a restricted authenticated internal API if needed. Do not create an unnecessary extra hosting service or put an always-running gateway process in a Vercel function.

Discord cannot necessarily guarantee exactly-once external message delivery across every network/crash window. Minimize duplicates using provider-supported mechanisms and stable identities, and document any remaining ambiguity. Never claim perfect exactly-once delivery merely because a SQL uniqueness constraint exists.

9. LEGACY MEMBER CUTOVER

Existing manually verified members must not be silently labelled website-verified. Preserve accounts, listings, sessions where compatible, accepted agreements, disputes, and evidence.

Implement an owner-visible migration report showing which members have a current website-verification record, which are legacy, and the expected role/access changes. Default migration tools to dry-run.

Disable old verification-grant mechanisms immediately when the new application policy is enabled. Require website completion for new protected website actions. For strict Discord-channel enforcement, provide an explicit owner-run cutover for legacy Verified Member role holders. Do not bulk-strip roles as an unreviewed side effect of a deploy or setup rerun. Preserve unrelated and staff roles.

After an authorized strict cutover, the application must not provide a legacy/manual bypass. Describe any migration still awaiting owner action honestly; do not claim all historical users have completed website verification. Reconcile only the intended role, within the configured guild and approved policy.

Never falsely record rules consent for an old session. Existing Discord authentication does not prove acceptance of a newly introduced rules version.

10. PHASE 2 — PERSISTENT WEBSITE NOTIFICATIONS

Add an authenticated notification bell and inbox with durable unread counts, mark-read actions, pagination, event type, timestamps, and direct authorized trade/listing links.

Cover new offers, counteroffers, acceptance/decline, cancellation requests and decisions, receipt confirmation by the other player, completion, disputes/evidence/staff decisions, and listing approval/rejection. Include relevant onboarding status changes without spamming the account with every poll.

Write business events and inbox entries transactionally. Use unique event/recipient keys. Persist records across browser closure and serverless restarts. Enforce recipient ownership on reads and writes. Do not expose private activity through public counts or another account's inbox.

Keep Discord DMs explicitly opt-in. Website notifications must work when DMs are disabled or blocked. Do not add email notifications or another sign-in provider.

11. PHASE 2 — DURABLE TRADE DMs

Extend or reuse the delivery architecture for trade DMs: event/recipient IDs, pending/claimed/sent/retry/permanent-failure states, safe leases, attempt counts, next-attempt times, safe failure summaries, and provider identifiers.

Send only committed events. Respect 429 retry timing, use bounded backoff for transient failures, and stop retry storms for permanent permission/DM failures. Failed DMs must never roll back a trade action or remove its inbox notification. Record staff-visible failures without leaking private message content or secrets.

Share infrastructure with verification logging where sensible, but keep event type, channel/recipient scope, authorization, and consent distinct.

12. PHASE 2 — AUTOMATIC UPDATES WITHOUT LOST DRAFTS

Refresh active trade status and notification counts while the page is visible. HTTP polling is acceptable. Use configurable intervals, one in-flight request per resource, cancellation on logout/navigation, retry backoff, and refresh on tab visibility restoration.

- Fetch lightweight metadata/version changes rather than image blobs and entire histories on every tick.
- Preserve typed proposals, selected files, dialog context, scroll position, and unsent edits. Do not replace the entire page on each update.
- If a proposal changes during acceptance review, visibly invalidate that review and require the new version. Server-side stale-version rejection remains mandatory.
- Update turn indicators, receipts, cancellation, and dispute restrictions consistently.
- Use accessible live announcements without repeatedly reading the entire page.
- Preserve the manual Refresh trade control and provide a useful recoverable network-error state.

13. PHASE 2 — RECEIPTS AND EXCHANGE ARRANGEMENTS

Change the completion action to "I received the agreed items." Before submission, show the exact items this participant should have received from the immutable agreement and require explicit acknowledgement.

Store separate receipt-confirmation timestamps. Complete the trade once, in a transaction, only when both participants have confirmed and no dispute/cancellation rule blocks it. Repeated requests must not duplicate events, notifications, completion counts, or slot release.

Add a private arrangement area for server/location and optional meeting time/timezone. Identify who proposed it and the other player's acknowledgement before labelling it agreed. Arrangement revisions do not change accepted item terms.

This records player statements and plans, not server-verified attendance or item delivery. Never automatically complete a trade because a timer expires.

14. PHASE 2 — MUTUAL CANCELLATION

Pending proposals retain participant cancellation.

For an accepted trade with neither receipt confirmed and no open dispute, add Request cancellation with a reason, counterpart agree/decline, and withdrawal of an unanswered request. Show the pending state clearly.

Resolve cancellation/receipt/dispute races transactionally. If either player already confirmed receipt, require dispute/staff review rather than ordinary cancellation. Do not silently reopen or discard the exchange.

Agreed cancellation closes once, preserves accepted terms/evidence/history, and releases the reservation safely. Prefer withdrawing the listing; the seller may submit a new listing for review instead of automatically republishing possibly outdated inventory. Enforce the nine-slot rule on any new submission.

Completed trades use dispute review. Admin controls must not bypass the same recorded-exchange safeguards. Notify both sides and make repeated requests idempotent.

15. EXISTING RULES THAT MUST REMAIN IN FORCE

- Discord is the only sign-in provider.
- The Minecraft server has no integration plugin. Do not add automatic delivery, escrow claims, inventory locking, duplication detection, ownership claims, or transaction reversal promises.
- IGNs and public Java skins remain self-reported/public appearance data, not ownership or license verification.
- Only Rare/P2W items, genuine submissions, compulsory evidence, and staff approval for public listings.
- No real-money checkout, common-item trading, or in-game currency trading in this release.
- Nine listing slots per player, enforced on the server; unresolved reservations/disputes must not accidentally free slots.
- Structured offers: 1–3 items, bounded combined screenshots, immutable proposal revisions, no accepting one's own/latest-outdated proposal, and a fixed full seller listing quantity.
- Acceptance rechecks both players, reserves atomically, and freezes both sides/identities/image bytes/hashes.
- Evidence stays private to participants/authorized staff where applicable; accepted records survive later mutable changes.
- No tickets or per-trade Discord channels. Preserve the compact community layout and role hierarchy.
- No dummy listings, fake sellers, generated proof images, fabricated activity, fake reviews, or sample-card fallbacks. Replace the existing empty-marketplace examples with a truthful empty state. Catalog choices are reference data, not inventory.
- Missing configuration/provider failures must be shown honestly, never replaced with simulated success.

16. CONFIGURATION, AUTHORIZATION, AND OPERATIONS

Reuse existing private Discord/Turso configuration. Add only necessary names such as DISCORD_VERIFICATION_LOG_CHANNEL_ID, a canonical WEBSITE_URL shared with the bot, current rules-version configuration, and a restricted internal bot API credential if that architecture is used.

Keep secrets out of Git, prompts, client bundles, embeds, logs, and browser storage. Do not ask the owner to paste tokens into public messages. Never send OAuth access/refresh tokens to the Discord log channel or Pterodactyl worker when a narrowly scoped operation is sufficient.

Use an authenticated internal API for cross-host reconciliation/worker actions. Restrict it to the configured guild, intended operations, and bounded payloads; protect against replay where appropriate. It must not become a public "verify arbitrary Discord ID" endpoint.

Use additive repeat-safe migrations compatible with local SQLite and hosted Turso. Persist verification records/events/role jobs, inbox/outbox, receipts, arrangements, cancellation requests, and audits. Preserve old accepted agreements, original evidence, and history. Do not reset or silently reseed production.

Add private readiness checks for role hierarchy/permissions, verified-role safety, log-channel access, canonical website/callback, database availability, and pending/failed jobs. Show actionable status without secret values.

Document backup/recovery of database and evidence together. Keep Vercel and Pterodactyl startup/deployment instructions accurate. Verify actual platform limits rather than assuming a cron frequency or long-lived process is available.

17. REQUIRED TESTS AND ACCEPTANCE CRITERIA

Add meaningful coverage and run the existing suite/build/type checks. The prior Phase 1 suite had 48 tests; maintain behavior rather than targeting a cosmetic count.

Verification tests must demonstrate:

- An unverified guild member can initiate and complete OAuth without already holding Verified Member.
- Eligible website sign-in grants only the configured role and records real rules consent and provenance.
- Underage accounts, recent joins, pending screening, timeouts, bots, suspended accounts, and non-members do not gain trading access and receive truthful actionable states.
- OAuth denial/replay/state mismatch cannot create success records, role grants, or successful-login embeds.
- Returning completed OAuth sign-ins produce distinct truthful events; reloads/polls/retries do not duplicate them.
- Concurrent callbacks and role/database partial failures reconcile safely.
- Failed log delivery does not invalidate successful authentication/verification and remains retryable.
- Old /verify, old buttons, cached interactions, and setup reruns cannot restore manual grant paths.
- Log-channel configuration is guild-scoped, repeat-safe, private by default, and mention-safe; embeds contain no credentials or invented values.
- Legacy migration dry-run is truthful and strict cutover does not fabricate website history or alter unrelated roles.
- Member rejoin and access revocation do not silently reuse an invalid prior-membership verification.

Phase 2 tests must demonstrate transactional/recipient-private inboxes, idempotent jobs, blocked DMs, delivery retries/leases, preserved drafts/files during polling, stale review rejection, exactly one logical completion, receipt timestamps, cancellation/receipt/dispute races, and reservation/slot safety.

Browser-check desktop/mobile, actual OAuth outcomes where permitted, keyboard dialogs, reduced motion, loading/empty/error states, and real file selection/upload. Distinguish mocked API tests from real Discord or in-game checks. Do not mark browser uploads passed when automation lacks file permissions.

Before claiming live readiness, test with real authorized Discord accounts and a suitable test guild: website-only verification, role assignment, professional sign-in embeds, repeat sign-in without refresh spam, blocked/pending cases, private inbox/DM behavior, an evidenced trade through both receipts, mutual cancellation, and a separate dispute. The actual Minecraft exchange remains a human-performed step; do not fabricate it.

18. IMPLEMENTATION AND DELIVERY

Start by auditing existing verification/authentication, grant paths, stored state, setup messages, and Phase 1 trading protections. Give a concise concrete implementation sequence, then implement and verify the increments above.

For each completed increment, report what changed, what users can do, evidence of verification, and material remaining gates. Provide runnable code, migrations, private environment-variable names without values, updated bot/site instructions, and a feature/test matrix.

Follow the existing authorized release workflow for the intended project. Verify repository, team, commit, environment, and deployment status before release. A comparison build must remain isolated. Guild permission cutover/bulk legacy role changes require an owner-reviewed report and explicit action; do not hide them inside deployment.

This new website-only verification policy supersedes the older prompt sections requiring a Discord verification button or role-granting /verify. Implement the actual policy change end to end, including old handlers, data checks, instructions, and setup behavior—not merely the appearance of a new embed.
