# AmazonFX

AmazonFX is a forex education and practice platform. Members can study courses, use market tools, keep a private trade journal, and view trade ideas published by administrators.

> **Risk notice:** Forex trading involves substantial risk. AmazonFX is for educational purposes; signals are manually published ideas, not personalized financial advice, guaranteed results, or automated trades.

## What you can do

- **Learn:** Browse courses and scheduled classes.
- **Practice:** Use trading calculators and session clocks.
- **Analyze:** View Twelve Data market charts, search symbols, save a watchlist, use indicators and price alerts, and check the economic calendar.
- **Review:** Keep a private trading journal.
- **Share signals:** Admins publish and update BUY/SELL ideas; signed-in members can view the signal feed.
- **Administer:** Manage members, courses, classes, and trade signals.

See [README2.md](./README2.md) for the detailed feature list, API routes, and troubleshooting.

## Requirements

- Node.js 20 or newer and npm
- MySQL or MariaDB (XAMPP is supported)
- A Twelve Data API key for market data

## Run locally

### 1. Set up the database

Start MySQL, create/import the database using [`database/schema.sql`](./database/schema.sql), then apply the SQL files in [`database/migrations/`](./database/migrations/) in numeric order. Apply each migration once. Migration `020_trade_signals.sql` adds trade signals; `021_course_payment_checkout.sql` adds payment lookup indexes for course checkout; `022_bot_storefront.sql` adds the admin-managed bot listings; `023_bot_purchases.sql` adds Paystack bot checkout, monthly access, and secure package downloads; `024_bot_performance_transparency.sql` adds test methodology and risk disclosures; `029_bot_demo_video.sql` adds an optional YouTube/Vimeo setup-video link for each bot; `030_class_capacity_integrity.sql` backfills missing class capacities and enforces a non-null capacity; `031_bot_demo_video_uploads.sql` adds optional MP4/WebM demo-video uploads; `035_course_payment_currency_conversion.sql` stores the original USD course price and the KES exchange rate used at checkout.

Fresh databases use the corrected analytics views in migration `013_analytics_trending.sql`. For an existing database where migration 013 was partially applied, verify the required tables and columns on a restorable clone, then apply `028_repair_analytics_views.sql` to replace the affected views. Do not apply it to a production database without a verified backup and schema review.
For existing databases, back up and review migration 030 before applying it.

### 2. Configure and run the API

From the project root, install the backend dependencies and copy the example environment file:

```sh
npm --prefix backend install
cp backend/.env.example backend/.env
```

On Windows PowerShell, use `Copy-Item backend/.env.example backend/.env` instead of `cp`.

Edit `backend/.env`:

- Set `JWT_SECRET` to a unique random secret of at least 32 characters.
- Set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` for your database.
- Set `TWELVE_DATA_API_KEY` to your Twelve Data key. Keep it in the backend `.env` file; never put it in frontend code or commit it.
- Paystack course and bot checkout use InlineJS with a server-initialized access code. Set `PAYSTACK_SECRET_KEY` (`sk_test_...` or `sk_live_...`) in `backend/.env`; the secret stays backend-only. The `PAYSTACK_PUBLIC_KEY` setting is optional for this access-code flow. Set `PAYSTACK_SUPPORTED_CURRENCIES` only to currencies enabled for your merchant account.
- For paid course checkout, configure `PAYSTACK_SECRET_KEY` in `backend/.env` and add KES to `PAYSTACK_SUPPORTED_CURRENCIES` if the merchant supports it. USD-priced courses remain displayed in USD and are charged in KES using the latest daily Central Bank of Kenya reference rate; the checkout shows the converted KES amount and records the rate used. M-Pesa remains an optional fallback for whole-number KES prices; configure its Daraja credentials (`MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`) and set `MPESA_CALLBACK_URL` to the public HTTPS URL for `/api/payments/mpesa/callback`. A local server needs an HTTPS tunnel to receive M-Pesa callbacks. Keep all provider credentials in `backend/.env`; never put secret keys in frontend code or share them in chat.
- Keep `FRONTEND_ORIGIN` set to the frontend's origin, normally `http://localhost:5173`.
- The connection pool defaults to 10 connections and a queue of 50 per API instance, with startup-enforced maximums of 32 connections and 250 queued requests per instance. Set `DB_POOL_CONNECTION_LIMIT` and `DB_POOL_QUEUE_LIMIT` only after measuring database capacity: divide the database's available connection budget (after reserving connections for administration and other services) by the planned API instance count, and keep each instance below that allocation. Increase the queue only when measurements show temporary connection contention and acceptable request latency; a larger queue does not add database capacity.
- Keep `JWT_SECRET` identical across API instances so sessions work across load-balanced requests.
- Bot packages are stored on local disk by default. `BOT_PACKAGE_STORAGE_DIR` can point to a durable shared filesystem mount. Separate hosts need shared object storage or a shared mount before they can reliably serve uploaded bot packages.
- Admins can upload APK, EX4, EX5, or ZIP bot packages up to 25 MB. Members can download a package only while their bot subscription is active; Android APK installation and publisher verification remain the member/admin's responsibility.
- Bot demo videos can be uploaded by admins as MP4 or WebM files up to 100 MB. Uploaded videos use the browser's native controls and are stored in `BOT_DEMO_VIDEO_STORAGE_DIR` (by default, a `demo-videos` subdirectory of the bot package storage directory). Back up this directory and use durable shared storage when hosting multiple API instances. Existing YouTube/Vimeo links continue to work when no uploaded video is present.
- Market-data caches and in-memory rate-limit state are local to each API process. Multiple instances will not share either; keep one instance until hosting is selected and any shared cache or rate-limit store is justified by measured traffic.

Before hosting, load-test a staging deployment backed by a disposable database and synthetic data. Do not run capacity tests against the configured development database or production.

Install frontend dependencies once, then start the API and frontend together from the project root:

```sh
npm --prefix frontend install
npm run dev
```

Account security:
- Password changes are available from Dashboard → Settings.
- TOTP-based two-factor authentication can be enabled from Dashboard → Settings.
- Password reset email delivery requires SMTP settings in `backend/.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`). Without SMTP configuration, reset requests remain generic and are not emailed.
- Google sign-in requires a Google OAuth web client ID. Set the same ID as `GOOGLE_CLIENT_ID` in `backend/.env` and `VITE_GOOGLE_CLIENT_ID` in `frontend/.env.development` (or the frontend environment file used for deployment), then add the frontend origin to that OAuth client's authorized JavaScript origins in Google Cloud Console. The client ID is public; do not put a client secret in frontend configuration. Google-created accounts use the member role, and existing TOTP protection still applies.

The API listens at `http://localhost:4000`; check `/api/health` for API status and `/api/ready` for database readiness. Open the frontend at `http://localhost:5173`. Press Ctrl+C once to stop both services.

## Set up an administrator

Register a regular account in the app, then promote that account using its email in MySQL:

```sql
UPDATE amazonfx.users
SET role = 'admin', updated_at = NOW()
WHERE email = 'your-admin@example.com';
```

Sign out and back in. Open the admin area at `/admin` to manage the platform and publish signals. Do not expose administrator credentials or grant admin roles to untrusted users.

Admins set each course's price currency to KES or USD. USD-priced courses are charged in KES at the latest daily Central Bank of Kenya reference rate, shown before checkout. Members are offered Paystack first for paid courses, with direct Daraja M-Pesa as an optional KES fallback. Configure gateway credentials before accepting real payments, and test with provider sandbox credentials first.

## Checks

Run these from the project root:

```sh
npm --prefix frontend run typecheck
npm --prefix frontend run build
npm --prefix backend test
```
