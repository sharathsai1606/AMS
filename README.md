# SV Prime Apartment Portal

A web application for running a small apartment block. It records what each flat pays towards maintenance, what the money is spent on and what is left, and every member can see those books. It also handles repair requests, complaints, disputes and documents. Online rent collection and maintenance-staff accounts are included but switched off by default.

![Administrator dashboard](docs/screenshots/admin-dashboard.png)

- [Features](#features)
- [Keeping the accounts](#keeping-the-accounts)
- [Technology](#technology)
- [Architecture](#architecture)
- [Roles and permissions](#roles-and-permissions)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Upgrading an existing database](#upgrading-an-existing-database)
- [API](#api)
- [Testing](#testing)
- [Screenshots](#screenshots)
- [Security](#security)
- [Known limitations](#known-limitations)

## Features

| Module | What it does |
|---|---|
| Apartment accounts | Opening balance, money in and out with a running balance, dues by flat, monthly statement (PDF, CSV, chat summary) |
| Sign-in | Members added by invitation, password reset, profile, change password. Public sign-up is optional |
| User management | Search, filter, invite, edit, deactivate and reactivate accounts |
| Flats and tenancies | Flats per block, owner assignment, one active tenancy per flat and per tenant |
| Maintenance fees | One monthly amount for all flats, adjustable per flat or per month, one-off collections, part payments, reversal, CSV export |
| Maintenance requests | Photos, priority, assignment, target dates, escalation, timeline, resident confirmation |
| Complaints | Raise, edit, comment, forward to admin, assign, confirm resolution |
| Disputes | Resident-to-resident disputes reviewed by an administrator |
| Rent payments | Month-by-month schedule, PayPal checkout, PDF receipts |
| Expenses | Categorised expenses with receipts, monthly and category reports, CSV export |
| Documents | Rental agreements and tenant documents, downloadable only by the people they concern |
| Notifications | In-app notifications with unread count and reminders |

## Keeping the accounts

1. **Add the members.** In User Management, invite each person, then assign flats. An invitation is an email with a link to set a password.
2. **Enter the opening balance.** In Accounts, enter the cash and bank total held on a given day. Entries dated before that day are treated as already included in it.
3. **Bill the month.** In Maintenance Fees, set the monthly amount and generate the charges. A single flat's charge can be changed or waived with a reason.
4. **Record money as it moves.** "Mark paid" takes full or part payments. Spending goes in Expenses, with the bill attached. Interest or hall fees go in Accounts as other income.
5. **Share the month.** Every member with a flat can open Accounts, download the statement or copy a summary.

Money records are never deleted. A wrong payment is reversed and a wrong expense or income is removed from the balance; both stay visible, struck through, with the reason.

Maintenance **fees** (money owed each month) and maintenance **requests** (repair jobs) are separate modules with separate data.

## Phone app

The portal installs on a phone as an app: its own icon, full screen, a bottom bar for the main screens, and the same accounts and data as on a computer.

- **Android (Chrome):** open the portal, then tap "Install the app on this device" on the sign-in or profile page, or use the browser menu.
- **iPhone (Safari):** tap Share, then "Add to Home Screen".
- On a phone the month's summary can be shared straight to another app, and large bill photos are shrunk before upload.
- It needs a connection. Offline it opens and says so. No account data is stored on the phone.

Phones install apps only from an `https` address, so members need the portal hosted with HTTPS. Serve `sw.js` with `Cache-Control: no-cache` there.

To try it before hosting, connect an Android phone by USB with USB debugging on, run the backend, then in the client folder:

```bash
npm run build
npm run preview
adb reverse tcp:4173 tcp:4173
```

Then open `http://localhost:4173` in Chrome on the phone. It works while the phone stays connected.

## Mobile app (React Native)

`apartment-maintenance-mobile` is an Expo app for members' phones, using the same server. See its [README](apartment-maintenance-mobile/README.md).

## Technology

| Layer | Tools |
|---|---|
| Frontend | React 19, Vite 7, React Router, Axios, Recharts, Lucide icons, PayPal React SDK |
| Backend | Node.js (20 or newer), Express 5, Mongoose 9, zod, JSON Web Tokens, bcrypt, Multer, Nodemailer, PDFKit, Helmet |
| Database | MongoDB |
| Tests | Vitest, Supertest, React Testing Library, Playwright |

## Architecture

```mermaid
flowchart LR
  Browser["React app<br/>:5173"] -->|"/api, session cookie"| API["Express API<br/>:5500"]
  API --> DB[(MongoDB)]
  API --> Files["Private upload folder"]
  API --> Mail["Gmail SMTP"]
  API --> PayPal["PayPal REST API"]
```

In development Vite forwards `/api` to the backend, so the browser talks to one origin.

### Folder structure

```
apartment-maintenance-backend/server/
  config/        environment and database connection
  models/        Mongoose schemas
  routes/        URL definitions, role checks, input validation
  controllers/   request handling
  services/      access rules, rent, PayPal, mail, files, notifications
  middleware/    authentication, validation, uploads, errors
  scripts/       create-admin, seed, migrate, integrity check
  tests/         API tests
apartment-maintenance-client/
  src/components/  layout, shared UI and per-role features
  src/pages/       sign-in pages and dashboards
  src/tests/       component tests
  e2e/             browser tests
docs/screenshots/
```

### Data model

```mermaid
erDiagram
  USER ||--o{ PROPERTY : owns
  PROPERTY ||--o{ TENANCY : has
  USER ||--o{ TENANCY : rents
  TENANCY ||--o{ PAYMENT : receives
  MAINTENANCE_SCHEDULE ||--o{ MAINTENANCE_RECORD : generates
  PROPERTY ||--o{ MAINTENANCE_RECORD : charged
  PROPERTY ||--o{ MAINTENANCE_REQUEST : concerns
  PROPERTY ||--o{ COMPLAINT : concerns
  USER ||--o{ DISPUTE : raises
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ DOCUMENT : uploads
  USER ||--o{ AUDIT_LOG : causes
```

`Expense`, `Setting` and `Counter` stand alone. `Maintenance` and `TenantPayment` hold data from the first version of the app; the first is read-only and the second is only used by the migration.

Who may see a record is decided from `Property.owner` and `Tenancy`. The flat number stored on a user is a display label and grants nothing.

### Maintenance request lifecycle

```mermaid
stateDiagram-v2
  [*] --> Submitted
  Submitted --> UnderReview: admin reviews
  Submitted --> Assigned: admin assigns
  UnderReview --> Assigned: admin assigns
  Assigned --> InProgress: work starts
  InProgress --> Resolved: resolution notes added
  Resolved --> Closed: resident or admin confirms
  Resolved --> Assigned: reopened
  Closed --> Assigned: reopened
  state "Under Review" as UnderReview
  state "In Progress" as InProgress
```

### Rent payment

```mermaid
sequenceDiagram
  participant T as Tenant
  participant A as API
  participant P as PayPal
  T->>A: Pay a month
  A->>A: Work out the amount from the tenancy
  A->>P: Create order
  A-->>T: Order ID
  T->>P: Approve
  T->>A: Capture order
  A->>P: Capture
  P-->>A: Result, amount, currency
  A->>A: Check they match, then mark paid
  A-->>T: Receipt
```

## Roles and permissions

| Role | Can do |
|---|---|
| Admin (committee) | Everything: members, flats, fees, expenses, opening balance, assignments, disputes, settings, audit log. May also own a flat |
| Owner | Reads the apartment accounts. Own flats only: tenants, fees, requests, complaints, disputes |
| Tenant | Reads the apartment accounts. Own tenancy only: complaints, requests, disputes, documents (and rent, when on) |
| Staff (off by default) | Only the requests and complaints assigned to them |

Only the committee can add people unless public sign-up is switched on, and sign-up never creates administrators or staff. Nobody sees the accounts until a flat is linked to them.

## Getting started

You need Node.js 20 or newer and a MongoDB server (local or hosted).

**1. Backend**

```bash
cd apartment-maintenance-backend/server
npm install
cp .env.example .env      # then fill in MONGO_URI and JWT_SECRET
```

> Check `MONGO_URI` before running anything. Seed, migrate and the server all act on whatever database it names.

**2. Data: choose one**

Demo data for development (refuses to run if the database holds any data):

```bash
npm run seed              # prints the password for the demo accounts
```

Demo sign-ins are `admin@`, `owner@` and `tenant@example.com` (plus `staff@` when `ENABLE_STAFF=true`). Set `SEED_PASSWORD` to choose the password.

Or an empty system with one administrator:

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-password' npm run create-admin
```

In PowerShell set the variables first: `$env:ADMIN_EMAIL='you@example.com'`.

**3. Run**

```bash
npm run dev                                    # backend on http://localhost:5500

cd ../../apartment-maintenance-client
npm install
npm run dev                                    # app on http://localhost:5173
```

**Production build:** `npm run build` in the client writes `dist/`. Serve it from the same origin as the API, or set `VITE_API_URL` before building. Run the API with `NODE_ENV=production` behind HTTPS (the session cookie is then marked secure), and set `FRONTEND_URL`, `CORS_ORIGINS` and `TRUST_PROXY`.

## Configuration

Backend (`apartment-maintenance-backend/server/.env`):

| Variable | Required | Purpose |
|---|---|---|
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Session signing key, at least 32 characters in production |
| `PORT` | | Default 5500 |
| `NODE_ENV` | | `development` or `production` |
| `SESSION_HOURS` | | Default 8 |
| `APP_TIMEZONE` | | Clock used for months and due dates, default `Asia/Kolkata` |
| `ALLOW_PUBLIC_SIGNUP` | | `true` lets anyone register. Default off |
| `ENABLE_STAFF` | | `true` enables maintenance-staff accounts. Default off |
| `ENABLE_RENT` | | `true` enables rent and PayPal screens. Default off |
| `FRONTEND_URL` | | Used in email links |
| `CORS_ORIGINS` | | Comma-separated allowed origins |
| `TRUST_PROXY` | | `1` behind a reverse proxy |
| `AUTH_RATE_LIMIT` | | Sign-in style requests per 15 minutes, default 30 |
| `EMAIL_USER`, `EMAIL_PASS` | for email | Gmail address and app password |
| `MAILBOXLAYER_KEY` | | Optional email address checking |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | for payments | PayPal REST app |
| `PAYPAL_MODE` | | `sandbox` unless set to exactly `live` |
| `PAYPAL_CURRENCY`, `PAYPAL_INR_PER_UNIT` | | Charge currency (default USD) and rupees per unit (default 83) |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | | Upload folder and size limit (default 5 MB) |

Frontend (`apartment-maintenance-client/.env`, optional): `VITE_API_URL`, `VITE_PROXY_TARGET`.

### MongoDB

Local: install MongoDB Community Server and use `mongodb://127.0.0.1:27017/sv_prime_dev`. Hosted (for example Atlas): create a database user, allow your server's IP address, and use the connection string it gives you. Indexes are created when the server starts.

### Email

Turn on 2-step verification for the Gmail account, create an app password, and set `EMAIL_USER` and `EMAIL_PASS`. Without them, development mode prints verification and reset links to the backend console.

### PayPal sandbox

1. In the PayPal developer dashboard create a sandbox REST app and copy its client ID and secret into `.env`.
2. Leave `PAYPAL_MODE=sandbox`.
3. Pay with a sandbox personal (buyer) account. No real money moves.

Rent is kept in rupees and converted to `PAYPAL_CURRENCY` at the fixed rate you configure. Review that rate before using live payments.

## Upgrading an existing database

Back up the database first. The migration only adds or fills fields and deletes nothing.

```bash
cd apartment-maintenance-backend/server
npm run migrate               # dry run: shows what would change and what needs a person to check
npm run migrate -- --apply    # write the changes
npm run check:integrity       # list records that point at missing accounts
```

Things to review in the output:

- **Administrator accounts.** The first version let anyone register as an admin. Confirm each one listed is genuine.
- **Flats claimed by several owners** are not assigned automatically.
- **Opening balance.** Fees marked paid before this version have no payment entry, so they do not appear in Accounts. Date the opening balance on the day you start using it.
- **Staff accounts** cannot sign in unless `ENABLE_STAFF=true`.
- **Rent rows** that cannot be matched to exactly one flat, owner and tenant must be set up by hand.
- A dispute that showed **"Against: N/A"** points at an account that no longer exists. The integrity check lists them. Accounts are now deactivated instead of deleted, and new disputes keep a copy of both names.

Behaviour changes from the first version:

- Payments are recorded only by the server. The old `/api/maintenance` write endpoints answer `410 Gone`.
- `POST /api/paypal/create-order` no longer accepts an amount.
- Signing out ends the account's sessions on every device.
- Only tenants raise complaints.
- `DELETE /api/users/:id` deactivates the account.

If any password, key or connection string was ever committed to version control, replace it. Removing the file in a later commit does not remove it from history.

## API

All paths start with `/api`. The browser uses an HttpOnly session cookie, and cookie-authenticated writes must send `X-Requested-With: XMLHttpRequest`. Other clients can send `Authorization: Bearer <token>` with the token returned by login. Errors are JSON with a `message`. Long lists take `page` and `limit`.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/check-email`, `register`, `login`, `logout`, `resend-verification`, `forgot-password`, `reset-password/:token`, `change-password`; `GET /auth/verify-email`, `session`, `me`; `PATCH /auth/me` |
| Users (admin) | `GET, POST /users`; `PUT, DELETE /users/:id`; `PATCH /users/:id/status`; `GET /users/count`; `GET /users/getAll` (residents get a directory without contact details) |
| Flats | `GET, POST /properties`; `GET, PUT /properties/:id` |
| Tenancies | `GET, POST /tenancies`; `GET /tenancies/candidates`; `PATCH /tenancies/:id`; `POST /tenancies/:id/end` |
| Owner | `GET /owner/dashboard`, `tenants-and-flats`, `payment-details/...`; legacy `/tenants` routes |
| Apartment accounts | `GET /accounts`, `/accounts/statement`; `PUT /accounts/opening`; `POST /accounts/income`; `DELETE /accounts/income/:id` |
| Maintenance fees | `GET /maintenance-schedules`; `POST /maintenance-schedules/generate`; `PUT /maintenance-schedules/default-amount`, `/:id/amount`; `GET /maintenance-records`, `summary`, `export`; `PUT /maintenance-records/:id/mark-paid`, `/:id/amount` |
| Maintenance requests | `GET, POST /maintenance-requests`; `GET, PATCH /:id`; `POST /:id/` `review`, `assign`, `accept`, `start`, `resolve`, `close`, `reopen`, `escalate`, `comments`, `notes`, `images` |
| Complaints | `GET /complaints`, `owner-view`, `admin/forwarded`, `/:id`; `POST /complaints/raise`, `/:id/forward`, `/:id/comment`; `PATCH /:id`, `/:id/tenant-resolution`; `PUT /:id/forward`, `/:id/status`, `/:id/assign` |
| Disputes | `GET, POST /disputes`; `GET /disputes/my`; `PATCH /disputes/:id/status`; `POST /disputes/:id/comments` |
| PayPal | `GET /paypal/config`; `POST /paypal/create-order`, `capture-order`, `cancel-order` |
| Payments | `GET /payments`, `export`, `rent-schedule`, `owner-summary`, `/:id/receipt`; `POST /payments/:id/reverse` |
| Expenses (admin) | `GET, POST /expenses`; `GET /expenses/export`; `PUT, DELETE /expenses/:id` |
| Documents | `GET, POST /documents`; `GET /documents/:id/download`; `DELETE /documents/:id` |
| Other | `GET /dashboard`, `/notifications`, `/notifications/unread-count`; `PATCH /notifications/read-all`, `/:id/read`; `GET, PUT /settings`; `GET /settings/audit-log`; `GET /health` |

## Testing

```bash
# API tests (backend folder)
npm test

# Component tests, lint and browser tests (client folder)
npm test
npm run lint
npm run test:e2e
```

| Suite | Tests | Covers |
|---|---|---|
| API | 93 | Sign-in flows, access between users, ledger and balances, complaints, disputes, fees, requests, payments, migration |
| Component | 14 | Routing by role, member-only sign-in, forms and shared UI |
| Browser | 45 | Every menu page for each role at desktop and phone width, with rent and staff on and off; accounts, dashboards, forms, downloads, workflows and the phone app |

All 152 passed on Windows 11 with Node 24 on 2 January 2027. None of them use your `.env`, database or PayPal account: they run against temporary databases, a stand-in PayPal server and an in-memory outbox.

- On Windows the API and browser tests use an installed MongoDB server. Elsewhere `mongodb-memory-server-core` fetches one.
- Browser tests use the installed Microsoft Edge. Set `PW_CHANNEL=chrome` to use Chrome.
- Set `SCREENSHOTS` to a folder path when running the browser tests to regenerate the images below.

## Screenshots

All data shown is fictional.

| | |
|---|---|
| ![Sign in](docs/screenshots/login.png) Sign in | ![Owner dashboard](docs/screenshots/owner-dashboard.png) Owner dashboard |
| ![Tenant dashboard](docs/screenshots/tenant-dashboard.png) Tenant dashboard | ![Maintenance requests](docs/screenshots/admin-maintenance-requests.png) Maintenance requests |
| ![Disputes](docs/screenshots/admin-disputes.png) Disputes | ![Maintenance fees](docs/screenshots/owner-maintenance-fees.png) Owner maintenance fees |
| ![Rent payments](docs/screenshots/tenant-rent-payments.png) Rent payments | ![Expenses](docs/screenshots/admin-expenses.png) Expenses |

<img src="docs/screenshots/tenant-phone.png" alt="Tenant dashboard on a phone" width="260">

## Security

- Passwords are hashed with bcrypt. Email tokens are random, stored hashed and expire (verification 24 hours, reset 1 hour, invitation 72 hours).
- Sessions are HttpOnly, SameSite=Lax cookies, revoked on sign-out, password change or deactivation.
- Every route checks role and ownership on the server. Records outside a user's scope are reported as not found.
- Input is validated and unknown fields are dropped.
- Sign-in and password endpoints are rate limited. Password reset does not reveal whether an account exists.
- Uploads are checked by content, stored outside any public folder and served only after an access check.
- Helmet headers, restricted CORS, and a content security policy on the production build.
- Payment amounts come from the server. A payment is marked paid only after the server captures it and checks the amount.
- Sensitive actions are written to an audit log.

## Known limitations

Not yet verified against real services:

- PayPal checkout has only been tested against a stand-in server. Try a full sandbox payment in the browser, including the PayPal button under the production content security policy, before relying on it.
- Real email delivery and Mailboxlayer checking have not been exercised.
- The migration has been tested on sample data shaped like the first version, not on a real database. Existing duplicate rows can stop a unique index from being built; check the server log after the first start.

Not built:

- Disputing a particular charge or expense (disputes are between residents only).
- A Play Store or App Store listing. The phone app is installed from the browser.
- Late fees, PayPal refunds and webhooks. A fee marked paid by the first version cannot be reversed from the screen.
- Rent history beyond the latest 60 months.
- Virus scanning of uploads, and shared storage for uploads or rate limits across several servers.
- Email or SMS reminders (reminders appear in the app only).
- Languages other than English, and a CI pipeline.

Possible next steps include PayPal webhooks, email reminders, object storage for uploads and a CI workflow.
