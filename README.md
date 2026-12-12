# BananaSMP Trading Hub

BananaTrade Discord bot and the BananaSMP item marketplace. The bot requires Node.js 22+. Use Node.js 24 for the website.

## Marketplace · Step 1

From the project folder, run `npm run web` and open http://127.0.0.1:3000. Follow the Discord sign-in setup below before creating accounts.

Run `npm ci` after pulling dependency changes. `npm run web` builds the website assets before starting the server. To build and type-check without starting it, run `npm run web:build`.

The React listing grid is in `website/frontend/listing-grid.tsx`. Shared UI components live in `components/ui`, including `spotlight-card.tsx`. The shadcn configuration maps `@/components/ui` to that folder so imports and future CLI additions share one location. Tailwind and spotlight styles live in `website/frontend/spotlight.css`, while the rest of the marketplace uses `website/public/style.css`.

`components/ui/flow-button.tsx` contains the animated Flow Button, with its preview in `components/ui/flow-button-demo.tsx`. It uses `lucide-react` and accepts ordinary button properties such as `onClick`, `disabled`, and `type`. The live header keeps Discord as the only sign-in method. Listing cards also use the button. Keyboard focus and reduced-motion preferences are supported.

`components/ui/text-block-animation.tsx` provides the reusable block reveal (`blockColor`, `animateOnScroll`, `delay`, `duration`, and `stagger` in seconds). It uses the browser animation API and IntersectionObserver, so GSAP is not required. The marketplace hero and Browse listings heading use it. Reduced-motion settings leave text visible without animation. `components/ui/circular-navigation.tsx` supplies the Explore menu with real marketplace destinations, conditional admin navigation, native modal focus containment, Escape/backdrop dismissal, focus restoration, arrow-key navigation, and a viewport-sized circular layout. Navigation is presentation only; all existing server authorization checks remain in force.

Public Java skins appear beside seller names, in the signed-in header, and in My trades after an IGN is set. The same-origin `/api/minecraft/:ign/avatar` and `/api/minecraft/:ign/body` routes resolve the IGN through Minecraft's public Java profile API and fetch UUID-based PNG renders from Crafatar. Lookups are bounded, cached, and timed out. Missing profiles or provider outages show the official BananaSMP logo. No Microsoft sign-in, account-ownership claim, or Premium badge is added: a self-reported IGN can match someone else's account. No additional stock images are needed; official BananaSMP branding is retained.

Members sign in with Discord, post listings, and request trades. Accepting an offer reserves the listing. The trade closes when both players confirm the exchange. Minecraft names and delivery confirmations are self-reported. The admin panel can hide and restore listings, cancel active trades, suspend and reinstate members, and inspect the audit log.

Website data lives in `data/marketplace.sqlite`. Keep the database and its SQLite sidecar files private. The browser shows clearly labeled sample cards until live listings exist.

### Deploy the website on Vercel

1. Import the BananaTrade GitHub repository. Keep the repository root as the root directory, select **Other** for the framework preset and Node.js **24.x**. The checked-in `vercel.json` sets the build command, output folder, API routes and daily Trade Radar retry job.
2. Connect **Turso Cloud** from Vercel Marketplace. Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` if the integration has not added them. The website initializes its tables on the first API request. A new Turso database starts empty. The local database and screenshots are not copied by a deployment.
3. Set the website's production environment variables listed below, then redeploy. Keep values in Vercel Settings, not in the repository. Register the exact HTTPS callback in Discord Developer Portal → OAuth2 → Redirects, and use that same domain in the browser.
4. Check the marketplace, sign in with Discord, open `/admin`, and approve a real test listing with a screenshot. Verify it is saved and appears in Trade Radar. Use the configured production origin for sign-in, or configure a separate callback and database for previews.

| Variable | Value |
| --- | --- |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | BananaTrade Discord application's OAuth2 credentials |
| `DISCORD_REDIRECT_URI` | `https://YOUR-DOMAIN/api/discord/callback` |
| `DISCORD_TOKEN`, `GUILD_ID` | BananaTrade bot token and BananaSMP guild ID |
| `DISCORD_ADMIN_USER_IDS` | Comma-separated Discord user IDs allowed into `/admin` |
| `DISCORD_VERIFIED_ROLE_ID` | Verified Member role ID |
| `DISCORD_TRADE_FEED_CHANNEL_ID`, `DISCORD_TRADE_RADAR_ROLE_ID` | Trade Radar channel and role IDs |
| `CRON_SECRET` | A random secret, at least 16 characters, for the protected retry route |

Use **Copy ID** with Discord Developer Mode to find the guild, channel, user and role IDs. The website's Trade Radar worker tries delivery after approval. Failed or interrupted posts remain queued in Turso for the next eligible attempt. The daily production cron runs as a fallback and is compatible with Vercel Hobby scheduling. Vercel does not run the Discord bot. Keep BananaTrade running on Pterodactyl with its bot credentials and existing setup data.

## Marketplace · Trade rooms

### Phase 1 · structured agreements

The guided trade room displays both sides, whose turn it is, progress, item facts, screenshots, and proposal history. New requests open their trade room directly. Use **Refresh trade** for updates in this phase; automatic background refresh and the persistent notification inbox are Phase 2 work.

Buyer-side proposals require 1–3 Rare/P2W catalog items and screenshots, with a combined 2 MiB limit for source screenshots and normalized evidence. The request cap remains 2,820,000 bytes to accommodate base64 encoding within the Vercel function body limit. Each screenshot must be a still PNG/JPEG/WebP of at least 320 × 180 pixels. Shared listing validation, image normalization, a 20-proposals-per-author-per-minute database check, and the existing 50-counteroffer ceiling apply. These controls do not automatically prove rarity, ownership, or quantity.

The seller's full listing quantity stays fixed. Either responder may build a counteroffer describing what the buyer will give. Evidence identifies its actual uploader and remains **not staff-reviewed** on the buyer side. Previously supplied evidence can be reused only in the same trade for identical item facts and the same or a lower quantity. Changed facts, increased quantities, and new items need replacement screenshots. Never treat an image supplied by a counteroffer's author as proof that the buyer owns that item.

Acceptance requires an explicit review confirmation, the latest proposal version, both participants' current Discord trading eligibility, active linked accounts, and an available listing. Reservation and closure of competing requests happen in one transaction. Accepted schema-version-2 records freeze both identities, exact item details, quantities, review labels, proposal version, acceptance timestamp/actor, screenshot bytes, and SHA-256 hashes. Historical proposal images and agreement images are participant/admin-only and remain private after completion.

Existing moderation paths now preserve reservations after either player has confirmed an exchange. A normal admin cancellation, listing hide, or account suspension must not automatically reopen or discard that recorded exchange. Use the dispute review path to resolve it. This guard does not introduce mutual cancellation, which remains Phase 2.

Initialization only adds tables/indexes and preserves existing data. Legacy accepted snapshots are not rewritten or filled with invented buyer evidence. Legacy pending text offers display a resubmission notice and cannot be accepted until the responding player sends a structured counteroffer, or the request is cancelled and resubmitted. This is an intentional compatibility rule. Keep historical evidence: accepted image copies are separate from mutable listing records and increase database storage use.

`test/trade-offers.test.js` checks eligibility revocation, suspension during acceptance, stale proposals, private images, snapshot immutability, aggregate upload limits, and competing acceptances with both database adapters. `test/marketplace-migrations.test.js` initializes an older database twice and verifies that original records survive.

Before calling the release production-ready, complete a real two-account Discord sign-in, listing approval, evidenced offer/counteroffer, acceptance, in-game exchange, both confirmations, and a separate dispute test. Automated and simulated sessions do not prove live guild permissions or delivery. Mutual cancellation, new receipt-confirmation wording/timestamps, durable DM delivery, and notification polling remain Phase 2.

Open **My trades → Open trade room** to see both sides of the offer, revisions, confirmations, and dispute activity. The listing's item and quantity stay fixed. Counteroffers change what the buyer gives. Only the other player can accept the current offer. A response to an older revision is rejected.

Browsing is public. Posting listings, making offers, and sending counteroffers require the current Discord Verified Member role. Run `/verify` in BananaSMP Discord first. The website checks Discord for each of these actions using the configured bot token. The Discord badge shows the last check. Minecraft IGNs are self-reported.

Only **Rare** and **P2W** listings are eligible. Pick an item from the catalog or identify a server-specific item, add structured gear details, and upload a readable in-game screenshot. PNG, JPEG, and WebP uploads can be up to 2 MB and must be at least 320 × 180 pixels. The server decodes and stores a WebP copy without image metadata. In **Admin → Item review**, check the item and screenshot before approving it. Rejections include a reason. Existing listings without proof need to be resubmitted to appear in the marketplace.

Accepted trades save the item details, screenshot reference, quantity, and final offer revision. Screenshots are visual evidence for staff review. Players can opt in under **My trades → Discord trade updates**. Delivery depends on Discord DM settings. Links use the configured website origin, so a localhost link only works on a machine running the website.

Each player has **nine listing slots**. Listings awaiting review, open listings, and reserved trades count toward the cap. Completed, rejected, hidden, or withdrawn listings free a slot. Staff can restore a listing only when its seller has room.

First-time approvals queue a listing alert in **📡│trade-radar**. Run `/roles role:Trade Radar enabled:True` after Discord verification to subscribe. The bot mentions only the Trade Radar role. The other optional roles are self-selected labels or notification preferences. Keep the website running to deliver and retry queued posts. The Discord bot needs permission to mention roles in the feed channel, and trade links need a shared website address to work on other players' devices.

## Marketplace · Step 2

In the Discord Developer Portal, open your application and add `http://127.0.0.1:3000/api/discord/callback` under OAuth2 redirects. Set `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, and `DISCORD_REDIRECT_URI` in your local `.env`. The website uses the existing `GUILD_ID` and the Verified Member role saved by bot setup. If that setup data is on another machine, set `DISCORD_VERIFIED_ROLE_ID` explicitly.

Set `DISCORD_ADMIN_USER_IDS` to your numeric Discord user ID. Separate multiple IDs with commas. Restart with `npm run web`, open the exact origin used in the redirect, and click **Sign in with Discord**. Players authorize their Discord account, then set a Minecraft IGN before trading. Admins open **/admin**.

Signing in refreshes the Discord role snapshot. Website admin permissions come from the Discord ID allowlist. Existing accounts with a saved Discord link keep their listings and trades. Older accounts without a link need a separate account recovery process before their history can be associated with a Discord identity.

Players can open one private dispute per accepted or completed trade and attach notes and HTTPS evidence links. An open dispute pauses normal trade actions. Admins review cases from the **Disputes** tab. They can resume an accepted trade with fresh confirmations, cancel it and withdraw the listing, or record a decision on a completed trade. Decisions and notes remain visible to participants. Evidence files stay wherever the participant hosts them.

## Start

1. Run `npm ci` when installing the project on a new machine.
2. Fill `.env` with `DISCORD_TOKEN`, `GUILD_ID`, and optionally `DEVELOPER_USER_ID`. Never share the token. Preserve `.env` and `data/` when updating.
3. Install the bot with `bot` and `applications.commands` scopes.
4. Enable **Server Members Intent** in Discord Developer Portal → application → Bot. This is required for greetings and invite join/leave tracking. Message Content Intent is not needed. The bot detects the setting on startup and keeps other commands available when member events are disabled.
5. Run `npm start`. Startup registers all ten slash commands. Keep it running. Restart after code or intent changes.
6. As the actual server owner, run `/setup` to create/update panels, roles, and channels.

`npm run check` inspects the configured target without changing it. `npm run commands:register` refreshes commands without starting the bot. `npm run plan` shows the offline layout. `npm run setup` runs setup locally.

## Commands

| Command | Access | Purpose |
| --- | --- | --- |
| `/verify` or verification button | Members | Accept rules and unlock Discord access |
| `/invites [user]` | Members | Best-effort tracked invite totals |
| `/greet set channel text [enabled]` | Owner / Developer / Moderator | Save welcome channel and greeting template |
| `/greet preview` | Owner / Developer / Moderator | Preview greeting privately |
| `/giveaway start prize minutes [winners] [channel]` | Owner / Developer / Moderator | Start a giveaway |
| `/giveaway end message-id` | Owner / Developer / Moderator | Finish and draw winners |
| `/giveaway reroll message-id` | Owner / Developer / Moderator | Draw different winners |
| `/poll question answers [hours] [multiple] [channel]` | Owner / Developer / Moderator | Native Discord poll; separate answers with `|` |
| `/embed title body [channel] [color] [banner]` | Owner / Developer / Moderator | Publish a branded embed |
| `/container title body [channel] [color] [banner]` | Owner / Developer / Moderator | Publish a real Components V2 container |
| `/bot-status` | Owner / Developer / Moderator | Show feature readiness and pending giveaways |
| `/emoji-import source [name] [destination]` | Owner / Developer | Copy static or animated emoji |
| `/setup [rebuild]` | Actual guild owner only | Configure server layout |

Command options are entered through Discord's slash-command UI. Guild IDs and saved role IDs are checked; matching role names alone do not authorize commands. Moderators can publish content but cannot run setup or import emoji. Commands may be visible to unauthorized members; their handlers deny the action. Server Settings → Integrations can additionally restrict command visibility.

### Discord verification

Verification is **rules acceptance and Discord access**, not proof of email, phone, real-world identity, or Minecraft ownership. The member must:

- Have a Discord account at least **24 hours old**.
- Have joined this server at least **10 minutes ago**.
- Complete Discord membership screening, if enabled.
- Not be a bot or currently timed out.

The button and `/verify` use the same checks. Only the tracked Verified Member role is granted; repeated verification does not add other roles. Acceptance time and rules version are saved locally. The server's HIGH verification setting remains an additional Discord platform control. Existing admins and the real guild owner bypass channel restrictions.

Minecraft accounts are not linked. Members supply their **self-reported IGN when trading**. Neither a Verified Member role nor an IGN proves that someone controls a Minecraft account. Website trading requests and escrow are still unavailable. Discord cannot detect duplicated items or eliminate middleman custody risk.

### Greetings and invites

Default greetings go to the setup-owned welcome channel. Use `/greet set` to change the channel, template, or enabled state. Supported placeholders: `{user}`, `{username}`, `{server}`, `{count}`. For example: `Welcome {user} to {server}! Read the rules and verify to unlock the hub.` New greetings use a reference-style welcome with the member avatar, member count, known inviter or an honest unknown label, and next steps. Click Here! is a direct link button to the current verification channel. /greet preview shows the full card privately. Only the joining member can be mentioned; mass mentions are suppressed.

Invite tracking begins when this version of the bot is online. It compares invite-use counters and only credits a single observed increment on a known invite. Concurrent/ambiguous joins, vanity links, deleted one-use links, and missing data receive no credit. Rejoins never produce another referral credit for the same Discord account. Leave events update active status while the bot is online. Historical joins and missed downtime events are not reconstructed. This is not a fraud-proof referral or rewards system.

### Giveaways

Default channel: giveaways. Duration: 1 minute to 30 days. Up to 20 winners and 20 active giveaways. Each verified member can enter once. Bots, timed-out members, and the giveaway host cannot enter. Entries are stored locally.

At the end, membership and Verified Member access are checked again. Winners are sampled without replacement using Node's cryptographic randomness. Results are saved **before** message delivery. A failed delivery retries the same draw instead of silently choosing different winners. Rerolls exclude all previous winners. If the bot was offline at the deadline, it processes the giveaway when it starts again. A deleted message/channel marks the giveaway unavailable. The host is responsible for delivering the prize; no payout is automated.

### Polls, embeds, and Components V2

Polls are native Discord polls: 2–10 distinct answers, each up to 55 characters, duration 1–768 hours, optional multiple selection. Discord handles voting and expiry. The bot needs **Send Polls** permission.

`/embed` and `/container` accept a title, body, optional six-digit hex color, optional destination channel, and optional banner. Type `\n` in the body for a line break. The logo is attached automatically; `banner:true` also attaches the supplied banner. Both suppress mass mentions. `/container` uses the actual Components V2 flag and container/section/text/media components, rather than simulating a container with an embed.

## Layout and roles

| Category | Channels |
| --- | --- |
| START HERE | welcome · rules · verification |
| TRADING HUB | announcements · trading-guide · official-middlemen · trade-discussion · safety-notices · giveaways · polls |
| SUPPORT | faq · help-desk · bug-reports · suggestions |
| VOICE LOUNGES | lounge · trade-lounge · support-lounge |
| STAFF | staff-room · setup-log · staff-voice |

**17 text channels, 4 voice rooms, 5 categories.** Names use Unicode emoji followed by `│` and the channel name. Application custom emoji appear in bot content, using the supplied catalog and real IDs fetched from Discord.

Human hierarchy: **Owner > Developer > Moderator > Middleman > Verified Member**. The managed BananaTrade role remains above them for role management. No human role gets blanket Administrator from setup. Developer has audit visibility without guild/role administration. Middleman has no moderation authority. Owner and optional configured Developer are assigned by setup; Middleman assignments remain manual.

Newcomers can read START HERE and use shared support channels. Support has 30-second slowmode; unverified users cannot attach files or embed links. Verified members can discuss trades and join voice rooms. Official announcement/giveaway/poll channels are read-only for ordinary members but their buttons and polls remain interactive. Staff areas remain private.

## Bot permissions

Setup needs Manage Server, Manage Channels, Manage Roles, View Audit Log, Manage Messages, Moderate Members, Kick Members, Ban Members, View Channels, Read Message History, Send Messages, Embed Links, Attach Files, Add Reactions, Connect, Speak, Video/Stream, Use Voice Activity, Use Application Commands, and Send Polls. Server emoji imports additionally need Create Expressions and a free emoji slot. Administrator is not required, though an existing Administrator bot role is supported.

The bot must be above the human roles it manages. Discord can return tied raw role positions; setup normalizes them before ordering the human roles. It does not try to move the bot above itself.

## Setup safety and assets

Ordinary `/setup` updates tracked objects in place, refreshes branded panels, and does not delete unrelated content. Matching untracked names stop for review. Setup saves a private guild/role/channel configuration snapshot before mutation. This is not a backup of messages. Setup is sequential; a failed run may leave partial changes, with saved IDs allowing a rerun. Do not run a CLI setup and slash setup concurrently.

`/setup rebuild:true` **permanently deletes all tracked bot-created channels and their messages**, then recreates them. Roles and unrelated channels remain. It refuses to delete a category containing unrelated channels. Use normal `/setup` when you want to preserve history.

Default panels use a compact logo in the author line, shorter copy, and inline fields where appropriate. Large thumbnails are omitted from default panels. The verification panel explicitly includes the supplied banner beneath its two-column information. Both supplied PNGs remain available to custom embeds/containers with banner:true. Discord controls card width and may stack fields on mobile. The icon is also applied to the guild. The file named Banner is square and contains a white rectangle; its original content is preserved. It is used as an embed image, not automatically as the guild's wide banner. Guild banner application remains disabled unless `APPLY_BANNER=true`, a suitable 16:9 replacement is supplied, and the guild supports banners.

## Local emoji import

`npm run emoji:add -- "<a:name:REAL_EMOJI_ID>" new_name --server` imports into the configured server. Omit `--server` for the bot application. Static mentions and direct Discord CDN `.png`, `.gif`, or `.webp` emoji links are accepted. Animation is preserved, files are limited to 256 KiB, and existing names are not overwritten. No source-server user token is used. Ordinary GIF attachments, stickers, and bulk server cloning are outside this importer.

## Validation and operation

`npm test` covers permission boundaries, verification checks, invite ambiguity/rejoins, giveaway persistence/recovery/rerolls, branding payloads, and conservative setup/rebuild behavior. Offline checks do not substitute for a real user clicking the verification button or entering a giveaway.

`scripts/live-check.js` briefly connects the bot, reads back the verification panel, and sends temporary branded embed, V2 container, and poll checks only in the setup-owned private setup-log channel, then deletes its own test messages and disconnects. It does not keep the bot running. Use `/bot-status` after restarting your normal bot process to check ongoing readiness.

Preserve `data/`: it contains setup IDs, greeting settings, acceptance records, referral records, and giveaways. Run one bot instance per guild to avoid duplicate greetings and conflicting giveaway timers. Invite tracking cannot account for joins/leaves while the bot is offline.

Official references: [Permissions](https://docs.discord.com/developers/topics/permissions), [Application commands](https://docs.discord.com/developers/interactions/application-commands), [Components V2](https://docs.discord.com/developers/components/reference), [Polls](https://docs.discord.com/developers/resources/poll).


