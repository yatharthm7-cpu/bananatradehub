# BananaSMP Trading Hub

A modern, staff-reviewed Rare & P2W Minecraft item marketplace for BananaSMP, featuring a modular Node.js API, SQLite/Turso dual-adapter persistence, and a 3D React + TypeScript + Three.js frontend.

## Architecture

| Layer | Location | Details |
| --- | --- | --- |
| **Backend API** | `server/` | Modular Node.js HTTP router (`server/app.js`, `server/routes/*`, `server/services.js`), Sharp image normalization, Discord REST v10 integration, and dual SQLite (`node:sqlite`) / Turso (`@libsql/client`) persistence (`server/db.js`). |
| **Frontend SPA** | `web/` | React 19 + TypeScript + Tailwind CSS v4 + Three.js WebGL 3D showcase (`HeroVoxelScene`), 3D perspective cards (`CardTilt3D`), `SpotlightCard`, `FlowButton`, `TextBlockAnimation`, and `CircularNavigation`. |
| **Shared Catalog** | `shared/catalog.json` | Reference Rare/P2W item choices used by listing and offer forms (never converted into fake listings). |
| **Vercel Entry** | `api/marketplace.js` | Serverless entrypoint wired via `vercel.json` to `dist/` and `/api/feed-retry` cron. |

## Features

- **BoxPvP Hub Sections**:
  - **Home** (`/`) with interactive Three.js 3D relic showcase (`HeroVoxelScene`), live DB stats (`/api/hub-stats`), trending value changes, and live Trade Board preview.
  - **Value List** (`/values`) with searchable, filterable BoxPvP coin valuations, demand tiers, trends, and 3D Card / Table view toggle.
  - **Value Changes** (`/changes`) tracking historical coin updates and staff notes.
  - **Trade Calculator** (`/calculator`) with live 3D Balance Scale (`TradeScale3D`), Win/Fair/Loss verdict, and 5% Middleman fee estimation.
  - **Trade Board** (`/trades-board`) showing staff-reviewed open listings in Table or 3D Card Grid view.
  - **Middleman** (`/middleman`) for submitting and tracking staff-coordinated middleman requests (5% fee).
- **Discord-only Sign-In & Eligibility**: Single-use OAuth state/nonce, `HttpOnly` SHA-256 session cookies, live guild/role/timeout checks, and admin allowlist.
- **Public Java Skins**: Same-origin bounded/cached `/api/minecraft/:ign/avatar` and `/api/minecraft/:ign/body` routes with official BananaSMP logo fallback.
- **Listings & Nine-Slot Rule**: Rare and P2W items only, compulsory 320×180+ WebP/PNG/JPEG screenshots (metadata stripped), staff review queue, and transactional 9-slot limit.
- **Structured Offers & Guided Trade Rooms**: 1–3 offered items with screenshots, immutable proposal revisions (`v0`–`v50`), atomic reservation, and SHA-256 frozen agreement snapshots.
- **Phase 2 Workflows**:
  - Persistent per-user **Notification Inbox** (`/api/notifications`) and **Durable DM Outbox** (`dm_outbox` with leases, backoff, and admin retry).
  - **Visibility-aware Live Polling** (`/api/trades/:id?meta=1`) that preserves unsent drafts and invalidates stale acceptance dialogs.
  - **Private Exchange Arrangements** (location/time/timezone proposals with counterpart acknowledgement).
  - **Clear Receipt Confirmations** (`I received the agreed items` with separate buyer/seller timestamps and idempotent completion).
  - **Mutual Cancellation** for accepted trades before any receipt is confirmed.
  - **Private Disputes** with HTTPS evidence links and staff resolution controls.

## Local Development

1. Install dependencies (Node.js 22+ / 24 recommended):
   ```bash
   npm ci
   ```
2. Copy `.env.example` to `.env` and fill in your Discord OAuth/guild settings.
3. Build and start the website:
   ```bash
   npm run web
   ```
   Open `http://127.0.0.1:3000`.
4. Run TypeScript check, production build, and automated tests:
   ```bash
   npm run typecheck
   npm run web:build
   npm test
   ```

## Vercel + Turso Deployment

1. Import the repository into Vercel with **Other** framework preset and Node.js **24.x**.
2. `vercel.json` runs `npm run web:build`, serves `dist/`, rewrites `/api/*` to `api/marketplace.js`, and configures the `/api/feed-retry` cron job.
3. Configure `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `CRON_SECRET`, and the `DISCORD_*` variables in Vercel Project Settings (with `DISCORD_REDIRECT_URI=https://YOUR-DOMAIN/api/discord/callback`).
