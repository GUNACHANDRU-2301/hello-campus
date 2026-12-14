# HELLO CAMPUS — Free Pilot Deployment & Operations Guide (Step H1)

This guide covers deploying **Hello Campus** on a zero-cost / low-cost pilot stack (**Neon PostgreSQL + Cloudflare R2 + Render + UptimeRobot + Expo EAS**) and migrating later to a dedicated paid VPS with no application code changes.

> **Important:** Provider quotas, storage caps, build limits, and idle sleep policies change frequently. Every free-tier limit noted below is a baseline guideline — **verify current terms** on each provider's pricing page before production cutover.

---

## Architecture Overview (Pilot)

- **Mobile App (`mobile/`)**: React Native / Expo app communicating strictly over `https://` in release builds (`apiConfig.ts` rejects `http://` when `__DEV__ === false`), storing tokens in `expo-secure-store`.
- **Backend API (`backend/`)**: Express + TypeScript + Prisma containerized via `backend/Dockerfile` (or native Node build), running behind Render's TLS reverse proxy (`TRUST_PROXY=1`).
- **Database (Neon)**: Separate **production** Neon branch isolated from `dev` and `test` branches.
- **Object Storage (Cloudflare R2)**: Strictly private S3-compatible bucket (`STORAGE_PROVIDER=r2`); files are never given public URLs and are streamed only after backend authorization checks via `GET /api/v1/files/:fileId/download`.
- **Keep-Alive (UptimeRobot)**: Periodic `GET /health` ping to detect outages and reduce free-tier cold starts.

---

## 1. Neon Production Branch Setup

1. Create a dedicated **production** branch (or separate production project) in Neon — never share `dev` or `test` databases with pilot/production users.
2. Copy both PostgreSQL connection strings from the Neon console (`sslmode=require`):
   - **Pooled connection string** (`-pooler` host) → set as `DATABASE_URL`.
   - **Direct connection string** (non-pooler host) → set as `DIRECT_URL` (used for Prisma schema migrations and `pg_dump` backups).
3. *Free-tier compute/storage caps & auto-suspend behavior: **verify current terms** on Neon.*

---

## 2. Cloudflare R2 Private Bucket Setup

Render free/ephemeral containers do not persist local `./uploads/` across deploys or restarts. Use Cloudflare R2 (`STORAGE_PROVIDER=r2`) in pilot/production:

1. Create a private R2 bucket (e.g., `hello-campus-pilot-files`). Do **not** enable public bucket access, custom public domains, or `r2.dev` public URLs.
2. Create an R2 **API Token** scoped exclusively to this bucket with **Object Read & Write** permissions.
3. Record the S3 API endpoint (`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`), bucket name, Access Key ID, and Secret Access Key.
4. *Free-tier storage, Class A/B operations, and zero-egress quotas: **verify current terms** on Cloudflare R2.*

---

## 3. Render Web Service Setup

1. Connect the repository and configure a **Web Service**:
   - **Root Directory**: `backend`
   - **Runtime**: `Docker` (uses `backend/Dockerfile`) **or** Node (`npm ci && npx prisma generate && npm run build`, Start Command: `npm run start`).
   - **Health Check Path**: `/health` (`GET /health` returns HTTP `200` without hammering PostgreSQL; exempted from global rate limiting).
   - **Readiness Endpoint**: `GET /ready` (pings PostgreSQL and returns `200` ready or `503` degraded).
2. *Free-tier monthly instance hours, RAM limits, and 15-minute idle spin-down: **verify current terms** on Render.* Note that mobile already includes `<WakingUpBanner />` (`> 2.5s`) for cold-start feedback.

---

## 4. Environment Variables Reference (NAMES ONLY)

Never commit `.env` files, print secrets in CI logs, or reuse dev secrets in production. Set these variables in the Render dashboard (**names only listed below**):

| Variable Name | Required In Prod | Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | Set to `production` |
| `PORT` | Optional | Defaults to `4000` (or platform-injected port) |
| `LOG_LEVEL` | Optional | Recommended: `info` |
| `TRUST_PROXY` | Optional | Set to `1` behind Render / single reverse proxy |
| `DATABASE_URL` | Yes | Neon pooled PostgreSQL URI (`sslmode=require`) |
| `DIRECT_URL` | Yes | Neon direct PostgreSQL URI for migrations & `pg_dump` |
| `CORS_ORIGINS` | Optional | Exact comma-separated `https://` origins (`*` and `http://` are rejected in `production`); leave empty if mobile-only |
| `JWT_ACCESS_SECRET` | Yes | Cryptographically random, min 32 chars, no placeholder text |
| `JWT_REFRESH_SECRET` | Yes | Distinct cryptographically random secret, min 32 chars |
| `JWT_ACCESS_TTL` | Optional | Default `15m` |
| `JWT_REFRESH_TTL_DAYS` | Optional | Default `7` |
| `RATE_LIMIT_WINDOW_MS` | Optional | Default `900000` (15 min) |
| `RATE_LIMIT_MAX_REQUESTS` | Optional | Default `300` |
| `AUTH_RATE_LIMIT_MAX_REQUESTS` | Optional | Default `15` |
| `STORAGE_PROVIDER` | Yes | Set to `r2` (`local` is for local dev only) |
| `MAX_UPLOAD_BYTES` | Optional | Default `10485760` (10 MB; announcement images cap at 5 MB / 3 files) |
| `R2_BUCKET` | When `r2` | Private R2 bucket name |
| `R2_ENDPOINT` | When `r2` | Must start with `https://` |
| `R2_ACCESS_KEY_ID` | When `r2` | Bucket-scoped R2 access key ID |
| `R2_SECRET_ACCESS_KEY` | When `r2` | Bucket-scoped R2 secret key |
| `R2_REGION` | Optional | Default `auto` |
| `SEED_SUPER_ADMIN_EMAIL` | Setup only | Used once during `seed:super-admin`, then remove or leave unset |
| `SEED_SUPER_ADMIN_PASSWORD` | Setup only | Temporary >= 12-char bootstrap password; clear after first login |
| `SEED_SUPER_ADMIN_NAME` | Setup only | Initial Super Admin display name |
| `FCM_ENABLED` | Optional | Set to `true` when FCM push delivery is enabled in production |
| `FIREBASE_PROJECT_ID` | When `FCM_ENABLED=true` | Firebase project ID for Admin SDK initialization |
| `FIREBASE_CLIENT_EMAIL` | When `FCM_ENABLED=true` | Firebase service-account `client_email` |
| `FIREBASE_PRIVATE_KEY` | When `FCM_ENABLED=true` | Firebase service-account PEM `private_key` (Render secret; preserve `\n` escapes or use base64 below) |
| `FIREBASE_SERVICE_ACCOUNT_JSON_BASE64` | Alternative (`FCM_ENABLED=true`) | Base64-encoded Firebase service-account JSON (single-line alternative to `FIREBASE_PRIVATE_KEY`; never commit JSON files) |

---

## 5. Safe Production Migrations & Initial Super Admin Seed

Never run `prisma migrate reset`, `prisma db push`, or `npm run seed:dev` against production (`seed:dev` blocks `NODE_ENV=production`).

1. **Apply forward migrations only** from a trusted admin shell or release job using the production `DATABASE_URL` / `DIRECT_URL`:
   ```bash
   cd backend
   npx prisma migrate deploy
   ```
2. **Verify migration state**:
   ```bash
   npx prisma migrate status
   ```
3. **Seed RBAC roles/permissions & first Super Admin** (idempotent; safely sets permissions without overwriting existing passwords):
   - Provide `SEED_SUPER_ADMIN_EMAIL`, `SEED_SUPER_ADMIN_PASSWORD` (>= 12 chars), and `SEED_SUPER_ADMIN_NAME` temporarily in shell or Render one-off job.
   - Run:
     ```bash
     npm run seed:super-admin
     ```
   - Log in as Super Admin, **immediately rotate the password** (enforced by `mustRotatePassword: true`), and remove `SEED_SUPER_ADMIN_PASSWORD` from deployment env vars.

---

## 6. UptimeRobot Monitoring

1. Create an **HTTP(s)** monitor targeting `https://<YOUR_RENDER_SERVICE>/health`.
2. Alert contacts: email / Slack notification on downtime.
3. Optional second check: `https://<YOUR_RENDER_SERVICE>/ready` (keep-alive vs DB wake trade-off depends on Neon compute hours).
4. *Free-tier monitor count and minimum check interval (e.g., 5 minutes): **verify current terms** on UptimeRobot.*

---

## 7. PostgreSQL Backups (`pg_dump`) & Restore Verification

1. **Take a compressed logical backup** against the Neon **direct** connection URI:
   ```bash
   pg_dump "$DIRECT_URL" --format=custom --no-owner --no-acl --file="hello-campus-$(date +%F).dump"
   ```
   Encrypt/store backup files off-host safely (never in Git).
2. **Test restore regularly (mandatory before relying on any backup)**:
   - Create a temporary **scratch** branch in Neon (`restore-drill`).
   - Run restore against the scratch branch URI (never against production):
     ```bash
     pg_restore --clean --if-exists --no-owner --no-acl --dbname="$SCRATCH_DIRECT_URL" hello-campus-YYYY-MM-DD.dump
     ```
   - Verify table row counts (`users`, `students`, `attendance_records`, `stored_files`, `announcements`, `notifications`) and confirm `GET /ready` passes against the restored scratch branch, then delete the scratch branch.

---

## 8. Building an Android APK with EAS Free Tier

1. Install / log in with EAS CLI from `mobile/`:
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. `mobile/eas.json` defines:
   - **`preview`**: builds an installable internal **APK** (`"android": { "buildType": "apk" }`) for pilot device testing.
   - **`production`**: builds a Play Store **AAB** (`"app-bundle"`).
3. Configure `EXPO_PUBLIC_API_BASE_URL` for EAS builds using your **HTTPS** Render backend URL (for example via EAS environment variable / secret: `EXPO_PUBLIC_API_BASE_URL=https://<your-backend>.onrender.com`). Release builds reject `http://` URLs automatically in `mobile/src/config/apiConfig.ts`.
4. **Configure `GOOGLE_SERVICES_JSON` for Firebase / FCM (Secret File Env Var):**
   - `mobile/google-services.json` is gitignored (`mobile/.gitignore`) so it is never committed to Git and will not be uploaded in the EAS source archive.
   - Upload `mobile/google-services.json` to Expo EAS as a **Secret File** environment variable named `GOOGLE_SERVICES_JSON` for all three build environments (`development`, `preview`, and `production`), either in the Expo Dashboard (**Project Settings -> Environment Variables**) or via EAS CLI from `mobile/`:
     ```bash
     npx eas-cli env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret --environment development
     npx eas-cli env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret --environment preview
     npx eas-cli env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret --environment production
     ```
   - EAS mounts the secret file at runtime on the build worker and sets `process.env.GOOGLE_SERVICES_JSON` to its temporary path for `app.config.ts` / `android.googleServicesFile` resolution.
5. Run release-bundle hygiene check locally first, then trigger the APK build:
   ```bash
   cd mobile
   npm run verify:release
   npx eas build -p android --profile preview
   ```
6. Download the APK from the EAS build link onto pilot Android devices.
7. *Free-tier monthly Android/iOS build limits and queue priority: **verify current terms** on Expo EAS.*

---

## 9. Moving to a Paid VPS Later

When campus usage outgrows free-tier limits (e.g., Hetzner / DigitalOcean / AWS Lightsail):

1. Provision a Linux VPS with Docker + Docker Compose and point your domain (`api.yourdomain.edu`) via DNS `A`/`AAAA` record.
2. Place **Caddy** or **Nginx** in front of the `backend/Dockerfile` container for automatic Let's Encrypt TLS (`https://`) terminating on port `443` and forwarding to container port `4000`.
3. Keep `TRUST_PROXY=1`, `NODE_ENV=production`, `STORAGE_PROVIDER=r2` (continue reading the exact same R2 bucket without moving files), and either keep Neon paid Postgres or migrate PostgreSQL using `pg_dump` / `pg_restore` into managed/self-hosted PostgreSQL with automated off-site encrypted snapshots.
4. Zero mobile code changes are needed if you keep `api.yourdomain.edu` stable via DNS/CNAME from pilot day 1.

---

## 10. Admin Web Portal (`/admin-web`) — Local & Production Notes

1. **Local Development**: run `npm run dev` in `admin-web/` (Vite serves on `http://localhost:5173` and proxies `/api`, `/health`, and `/ready` to `http://localhost:4000` with no CORS adjustment required).
2. **Production Static Hosting**: run `npm run build` in `admin-web/` with `VITE_API_BASE_URL=https://<your-backend-origin>` (production builds reject non-HTTPS or credential-bearing URLs) and include the Admin Web `https://` origin in backend `CORS_ORIGINS`.
3. **Token Storage Choice**: `admin-web/src/api/tokenMemory.ts` keeps both the access token and rotated refresh token strictly in JS runtime memory (zero `localStorage` / `sessionStorage` writes) using `/api/v1/auth/refresh` rotation within active tabs. Full page reload clears memory and prompts sign-in; cross-reload persistence without `localStorage` would require adding an `HttpOnly; SameSite=Strict; Secure` cookie flow later.

---

## 11. FCM Push Outbox Reliability & Render Free-Tier Limitations

1. **Atomic Claiming & Batched Drain**:
   - Outbox rows in `push_delivery_outbox` are claimed atomically inside a PostgreSQL transaction using `FOR UPDATE SKIP LOCKED` (`status = 'PENDING'` → `'PROCESSING'` with `locked_at` / `locked_by` lease metadata), preventing duplicate sends across concurrent flush triggers.
   - Stale `PROCESSING` leases older than 2 minutes (`120_000 ms`) are automatically recovered back to `PENDING` (or marked `FAILED` if `attempts + 1 >= 5`).
   - `triggerFlush()` drains in non-blocking batches of `50` (up to `20` batches / `1,000` rows per drain cycle) without delaying announcement, assignment, attendance, or timetable API responses.
   - An in-process periodic worker polls every `30s` while the server is awake to process scheduled exponential-backoff retries (`30s`, `60s`, `120s`, `240s`).
2. **Render Free-Tier Sleep Limitation**:
   - On Render's free tier, the web container spins down after ~15 minutes of inactivity. **In-process timers do not run while Render is asleep**, so any retry or backlog scheduled while the container is sleeping is delayed until the service wakes.
   - **Automatic Wake Recovery**: When the service wakes, pending/overdue rows and stale leases resume automatically via (a) startup drain in `server.ts`, (b) `GET /ready` when PostgreSQL is reachable, and (c) throttled (30s cooldown) non-blocking wake triggers on `/api/v1/*` requests.
   - Optional UptimeRobot checks on `/ready` (subject to Neon compute-hour budget) keep wake latency bounded; true always-on guaranteed sub-minute retry SLA requires an always-on paid instance or dedicated background worker.
3. **Migration Requirement Before Deploy**:
   - Always run `npx prisma migrate deploy` (including `20261212000000_push_outbox_processing_lease` adding `'PROCESSING'`, `locked_at`, and `locked_by`) **before** starting the updated backend against production.
