# e-Cubix — Multi-Plant Live Stock Atelier

Production Next.js application for **e-Cubix** featuring:
- **6 Plant Heads / 7 Manufacturing Units:** Eurostar & Sunrise, Risingstar, Libra, Suntek, Moonlight, and Cubix Footcare.
- **TallyPrime `StkGrpSum.json` Ingestion:** Parses `dspaccbody.dspaccline` (`CB <CODE> <COLOR> <SIZE> MRP<PRICE>/-`) and flat JSON exports, normalizes Tally color abbreviations (`BLK`, `BRN`, `GRN`, `OLV`, `PPL`, `CRM`, `LAV`, `CHIKKU`, `GRP`), and shows a dry-run preview before publishing.
- **ImageKit (`sbesfskil`) Auto-Linker:** Matches stock items against the synced `/cubix` catalog (including XL/multi-shot `-_2_` / `-_3_` variants and manual alias overrides) and renders a clean swatch placeholder card whenever a photo isn't uploaded yet.
- **Whitelist + 365-Day Rotating Daily 2FA:** Phone + PIN/Password + server-computed IST daily access code (visible only in Super Admin console) with instant session revocation.
- **Dual-Database Mirror:** Runs on **Supabase Postgres** (with atomic per-plant replace via `publish_plant_stock`) and mirrors every update to a **private GitHub JSON repository** (`plants/<id>.json` + `catalog/live-stock.json`) with automatic read failover and 1-click restore. Runs locally in offline fallback mode (`.data/local-db.json`) when Supabase env vars are omitted.

## Quick Start (Local Development)

```bash
npm install
npm run dev
```

Open `http://localhost:3000/login` (use your `SEED_SUPER_ADMIN_PHONE` + `SEED_SUPER_ADMIN_PIN` from `.env.local` and check `DAILY_CODE_REQUIRED` or inspect today's code via `/admin` once logged in).

## Switching to Production Supabase + GitHub Mirror + ImageKit Sync

1. Create a Supabase project and execute [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor.
2. Fill `.env.local` (or Vercel/Cloudflare environment variables) based on [`.env.example`](.env.example).
3. Seed initial image catalog & whitelisted users into Supabase:
   ```bash
   node src/scripts/seed-supabase.mjs
   ```
4. Add a free cron job hitting `GET /api/health` (with `Authorization: Bearer <CRON_SECRET>`) every 3 days to prevent Supabase Free from pausing due to inactivity.

## Verification

```bash
npm run typecheck
npm test
npm run build
```

## Native Android App (`android/`)

A native Kotlin + Jetpack Compose Android app lives in [`android/`](android) (`applicationId: com.ecubix.atelier`) and connects to all `/api/*` endpoints using Bearer token authentication (`POST /api/auth/login` + `Authorization: Bearer <token>`):
- **Role-Based Screens:** Login (with configurable Server URL + `/api/health` tester), Live Catalog Storefront (categories, 7 plant filters, search, Saved & Bag tabs, WhatsApp share/copy + `/api/orders`), Plant Stock JSON Upload (with UTF-16 LE/UTF-8 Tally `StkGrpSum.json` decoding, dry-run preview, publish, and rollback), and Super Admin Console (Daily 2FA code, Whitelist user editor, ImageKit linker, and DB/GitHub mirror).

Build & run unit tests (run from `android/`):
```bash
./gradlew testDebugUnitTest assembleDebug
```
