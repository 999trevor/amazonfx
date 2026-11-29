# AmazonFX

**Different Mindset. Same Mission.**

AmazonFX is a modular trading education and practice platform. It brings learning, practical tools, and personal trade journaling together so users can learn, practice, analyze, and improve.

> **Risk notice:** Trading involves substantial risk and may not be suitable for everyone. AmazonFX is an educational platform; it does not guarantee profits or provide guaranteed trading results.

## Project at a glance

| Area | Current implementation |
| --- | --- |
| Public experience | Responsive landing page |
| Member experience | Account registration and sign-in, profile editing, dashboard |
| Education | Course catalogue and scheduled-class listing |
| Practice | Browser-based trading calculators and session clocks |
| Reflection | Private, account-scoped trading journal |
| Administration | Admin-only overview, member-role management, course management, and class scheduling |
| Backend | Express API with MySQL/MariaDB |

The dashboard's market watch includes searchable symbols, a browser-saved watchlist (up to 8 instruments), interactive candlestick charts with selectable 60/120/250/500-candle history, fullscreen, a price scale, pan/zoom/crosshair, SMA/RSI indicators, and browser-local price alerts. Search and market data endpoints are rate-limited and use Twelve Data. The economic calendar uses the Fair Economy Forex Factory feed, is cached for 15 minutes, and displays event times in the browser's local timezone. Price alerts are checked while the dashboard is open. The Signal Center lets administrators publish manual trade ideas and update their status; members see a feed refreshed every 30 seconds. Signals are educational content, not personalized advice or automated trading.

## Technology

- **Frontend:** React 19, TypeScript, React Router, Vite, Tailwind CSS
- **API:** Node.js (20+), Express 5
- **Database:** MySQL or MariaDB (XAMPP is supported for local development)
- **Validation and security:** Zod, bcrypt, JWT, HttpOnly cookies, Helmet, CORS, and authentication rate limits

## Repository layout

```text
AmazonFX/
├── backend/
│   ├── src/
│   │   ├── routes/          # Authentication, courses, classes, journal, admin
│   │   ├── app.js           # Express middleware and API route mounting
│   │   ├── auth.js          # Session authentication and admin authorization
│   │   ├── config.js        # Environment configuration
│   │   ├── db.js            # MySQL connection pool
│   │   └── server.js        # API startup and shutdown
│   └── test/                # Node.js API tests
├── database/
│   ├── schema.sql           # Initial database schema
│   └── migrations/          # Changes for existing databases
├── frontend/
│   └── app/
│       ├── components/      # Feature-focused UI components
│       ├── lib/             # Shared frontend API configuration
│       └── routes/          # Public landing page and member dashboard
└── README2.md
```

## Requirements

- Node.js 20 or later and npm
- XAMPP with MySQL enabled, or another compatible MySQL/MariaDB server
- A modern browser

## Local development with XAMPP

### 1. Create the database

1. Start **MySQL** in the XAMPP Control Panel.
2. Open phpMyAdmin at `http://localhost/phpmyadmin`.
3. Import [`database/schema.sql`](./database/schema.sql). This creates the `amazonfx` database and its initial tables.
4. Apply the remaining SQL files in `database/migrations` in numeric order to the same database. Migration [`database/migrations/020_trade_signals.sql`](./database/migrations/020_trade_signals.sql) adds the Signal Center; [`database/migrations/021_course_payment_checkout.sql`](./database/migrations/021_course_payment_checkout.sql) adds payment lookup indexes; [`database/migrations/022_bot_storefront.sql`](./database/migrations/022_bot_storefront.sql) adds admin-managed bot listings; [`database/migrations/023_bot_purchases.sql`](./database/migrations/023_bot_purchases.sql) adds bot payments, monthly subscriptions, product package metadata, and secure delivery access; [`database/migrations/024_bot_performance_transparency.sql`](./database/migrations/024_bot_performance_transparency.sql) adds performance-test methodology and risk-disclosure fields; [`database/migrations/025_support_center.sql`](./database/migrations/025_support_center.sql) adds member support tickets and message threads; [`database/migrations/026_notification_delivery_controls.sql`](./database/migrations/026_notification_delivery_controls.sql) adds announcement, signal and support notification types and member preferences; [`database/migrations/029_bot_demo_video.sql`](./database/migrations/029_bot_demo_video.sql) adds optional YouTube/Vimeo setup videos to bot listings.

Some migrations modify existing data or schema and should only be applied once unless explicitly marked otherwise.

### Bot storefront administration

Administrators can open **Bots storefront** from `/admin` to create and edit listings, add reviewed specifications and test methodology, state the evidence type, period, data source, cost assumptions and product risks, optionally link an HTTPS test report, upload `.ex4`, `.ex5`, or `.zip` packages (maximum 25 MB), set monthly USD prices, and choose member visibility. The member dashboard displays published test disclosures beside the risks. The administrator-entered details are not independently audited and are not guarantees of future results.

Bot checkout uses Paystack in USD and manual monthly renewals; one successful payment grants one month of access. Set `PAYSTACK_SECRET_KEY` in the backend environment and configure Paystack's webhook URL as `https://<your-api-host>/api/bots/paystack/webhook`. M-Pesa is not offered for USD bot prices. A package download is available only to a member with an active subscription.

The `/admin` **Bot sales** dashboard summarizes completed-payment revenue by currency, revenue from the last 30 days, active subscriptions and subscriptions ending within seven days. It also shows sales by bot and the latest 50 payment attempts. The current payment records do not distinguish first purchases from renewals.

The storefront does not execute or connect to a live MT5 Expert Advisor. Merchant eligibility for USD charging must be verified with Paystack; checkout will remain unavailable until the server secret is configured.

### Member support center

Members can open the floating **Support** widget from anywhere in the dashboard to create requests and track replies in the same conversation. Administrators can review the **Support inbox** from `/admin`, reply to members, filter requests, and set a ticket to open, in progress, awaiting member, resolved, or closed. Members can reopen resolved requests by replying, but closed requests require a new ticket. Requests are private to the member and administrators.

### Notifications

The notification center stores in-app alerts in MySQL. It creates alerts for community comments and reactions, follows, forum replies and solutions, mentions, direct messages, new trade signals, support replies, and administrator announcements. Unread totals are refreshed in the dashboard header. Members can turn each in-app category on or off in notification settings. Administrators can send member-wide in-app announcements from `/admin` → **Notifications**; inactive accounts and members who opt out are excluded. Email preferences and delivery tables are legacy placeholders: no email provider or digest worker is configured, so notifications are not emailed.

### 2. Configure and start the API

Open a terminal in the project root and install the API dependencies:

```powershell
npm --prefix backend install
```

Create `backend/.env` with the settings below, then replace the JWT placeholder with a unique random secret of at least 32 characters. Set `DB_PASSWORD` to the password configured for your local MySQL user.

```dotenv
PORT=4000
FRONTEND_ORIGIN=http://localhost:5173
JWT_SECRET=replace-with-a-unique-random-secret-of-at-least-32-characters
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=amazonfx
DB_USER=root
DB_PASSWORD=
TWELVE_DATA_API_KEY=your_twelve_data_api_key
PAYSTACK_SECRET_KEY=
MPESA_ENV=sandbox
MPESA_CONSUMER_KEY=
MPESA_CONSUMER_SECRET=
MPESA_SHORTCODE=
MPESA_PASSKEY=
MPESA_CALLBACK_URL=https://your-public-api-host/api/payments/mpesa/callback
MPESA_TRANSACTION_TYPE=CustomerPayBillOnline
```

Set `TWELVE_DATA_API_KEY` to a key from your Twelve Data account. For paid course checkout, use provider test credentials first and set `PAYSTACK_SECRET_KEY` and the M-Pesa Daraja credentials. Configure the Paystack webhook in its dashboard as `https://your-public-api-host/api/payments/paystack/webhook`. M-Pesa requires a public HTTPS callback URL; local testing requires an HTTPS tunnel to `/api/payments/mpesa/callback`. Use `MPESA_ENV=production` only after configuring live merchant credentials. Provider credentials stay in the backend; never put them in frontend environment files, commit `.env`, or share their contents. Market requests are cached for five minutes to limit provider usage. Economic-calendar events are sourced from Fair Economy's Forex Factory JSON feed. Data availability and delay depend on the providers' availability and terms. Start both services from the project root:

```powershell
npm run dev
```

The API listens on `http://localhost:4000` and the frontend on `http://localhost:5173`. Press Ctrl+C once to stop both services.

### Course payments

Administrators can set paid course prices in KES or USD. USD prices remain displayed in USD and are converted to KES using the latest daily Central Bank of Kenya reference rate before Paystack checkout; the KES amount and rate date are shown to the member. Direct M-Pesa via Daraja is offered for KES courses only. The API records the original course price and converted payment amount, verifies provider transactions, and grants course access only after confirmation. Do not grant access based on screenshots or client-submitted payment claims.

### 3. Install frontend dependencies

```powershell
npm --prefix frontend install
```

Open `http://localhost:5173` after starting both services. The public landing page is `/`; the member dashboard is `/dashboard`.

The frontend uses `http://localhost:4000` as its default API URL. To use a different API URL, define `VITE_API_URL` in the frontend environment. For local development, use `localhost` consistently rather than switching between `localhost` and `127.0.0.1`: the API CORS origin must match the frontend origin.

## Administrator setup

1. Register a normal account through the app.
2. In phpMyAdmin, run the following query with that account's email:

   ```sql
   UPDATE amazonfx.users
   SET role = 'admin', updated_at = NOW()
   WHERE email = 'your-admin@example.com';
   ```

3. Sign out and back in, then open the dashboard. The Admin navigation is shown to administrator accounts.

The API checks the user's current database role for admin requests. There is no public administrator registration route. The final administrator cannot be demoted through the admin interface.

## Available API routes

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Create a member account |
| `POST` | `/api/auth/login` | Public | Sign in and establish a session |
| `POST` | `/api/auth/logout` | Public | Clear the session cookie |
| `GET` | `/api/auth/me` | Signed in | Read the current account |
| `PATCH` | `/api/auth/me` | Signed in | Update the current profile |
| `GET` | `/api/courses` | Public | List published courses |
| `GET` | `/api/payments/methods?currency=KES` | Public | List checkout methods and their configuration availability for KES or USD |
| `POST` | `/api/payments/courses/:courseId/checkout` | Signed in | Start a Paystack or M-Pesa checkout |
| `GET` | `/api/payments/:reference/verify` | Payment owner | Verify checkout status; successful verification creates the course enrollment |
| `POST` | `/api/payments/paystack/webhook` | Paystack signature | Receive and verify Paystack payment notifications |
| `POST` | `/api/payments/mpesa/callback` | Daraja callback | Receive M-Pesa STK Push results and verify them with Daraja |
| `GET` | `/api/classes` | Public | List upcoming scheduled classes |
| `GET` | `/api/journal` | Signed in | List the current user's journal entries |
| `POST` | `/api/journal` | Signed in | Add a journal entry |
| `DELETE` | `/api/journal/:id` | Signed in | Delete an entry owned by the current user |
| `GET` | `/api/markets?interval=5min` | Public | Read cached live market candles from Twelve Data (`1min`, `5min`, `15min`, `1h`, or `1day`); optional `symbols=EUR/USD,GBP/USD` watchlist and `count=60,120,250,500` |
| `GET` | `/api/markets/calendar` | Public | Read cached weekly economic events from Fair Economy's Forex Factory feed |
| `GET` | `/api/markets/search?q=EUR/USD` | Public | Search Twelve Data symbols (rate-limited) |
| `GET` | `/api/signals` | Signed in | Read the latest published signals |
| `POST` | `/api/signals` | Admin | Publish a BUY/SELL signal with entry, stop loss, take profit, timeframe, and notes |
| `PATCH` | `/api/signals/:id/status` | Admin | Set a signal to active, take-profit hit, stop-loss hit, closed, or cancelled |
| `GET` | `/api/admin/overview` | Admin | Read platform overview counts |
| `/api/admin/users` | `GET`, `PATCH` | Admin | List members and change member roles |
| `/api/admin/courses` | `GET`, `POST`, `PATCH`, `DELETE` | Admin | Manage courses |
| `/api/admin/classes` | `GET`, `POST`, `PATCH`, `DELETE` | Admin | Manage scheduled classes |
| `GET` | `/api/health` | Public | Check whether the API process is responding |
| `GET` | `/api/ready` | Public | Check API and database readiness |

Authentication uses an eight-hour HttpOnly session cookie. Passwords are hashed; SQL queries use parameters; request bodies are validated. The trading calculators run in the browser and do not place trades.

## Development checks

Run these from the project root:

```powershell
npm --prefix frontend run typecheck
npm --prefix frontend run build
npm --prefix backend test
```

Or run `npm run typecheck` and `npm run build` from `frontend`, and `npm test` from `backend`.

## Troubleshooting

### The browser shows “Failed to fetch”

The frontend cannot connect to the API. Confirm:

1. The API terminal is still running and listening on port `4000`.
2. `http://localhost:4000/api/health` returns `{"status":"ok"}`.
3. `http://localhost:4000/api/ready` returns `{"status":"ready"}`.
4. MySQL is running in XAMPP and the values in `backend/.env` match your MySQL configuration.
5. `FRONTEND_ORIGIN` matches the address in the browser, typically `http://localhost:5173`.

An SQL role update changes the account's permissions in the database; it does not start the API. If the API cannot connect to MySQL, inspect the API terminal for the startup error.

### Admin features are unavailable after changing the role

Verify the account email and role in phpMyAdmin:

```sql
SELECT email, role
FROM amazonfx.users
WHERE email = 'your-admin@example.com';
```

Then sign out and sign in again to refresh the user state in the app.

### Classes fail to load

Verify that the `amazonfx.classes` table exists. If this is an existing database, import the classes migration and restart the API if it was stopped by a database startup error.

## Product direction

AmazonFX is being built as an educational and technology platform. Future capabilities may include expanded courses, progress tracking, quizzes, richer analytics, market-data integrations, and simulated bot backtesting. Any future market-data or payment integrations must follow provider licensing, secure server-side verification, and webhook validation requirements. Live-money automation is outside the current scope.

**Learn. Practice. Analyze. Improve.**
