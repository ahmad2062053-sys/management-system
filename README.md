# Road Costing · کارگەی جادە

Road construction costing app for **کارگەی قیری عبدالڕزاق ڕشید** — built by Eng. Ahmad Abdulghani (CodeX).

## What the system does

A complete costing system for a road contractor working in Iraq and the Kurdistan Region.
Kurdish (Sorani), Arabic and English · light and dark · phone and laptop · dates dd/mm/yyyy · IQD with optional USD.

| Module | Purpose |
|---|---|
| **Dashboard** | Work done vs costs (chart), profit, money owed to us and by us, cost breakdown, active projects with time/work progress, alerts (deadlines, behind schedule, over budget, unpaid certificates), today on site, recent activity |
| **Projects** | Contract setup (client, contract no., governorate, unit & unit price, contract quantity, road length/width/thickness, budget, retention, dates, warranty, contract photo). Each project has Overview · BOQ · Costs · Loads · Daily · Client money |
| **BOQ & progress** | Bill of quantities (14 standard road items in one click), measured progress per item, earned value. Projects without a BOQ use unit price × tonnes from loads or measured quantity |
| **Certificates & payments (مستخلص)** | Interim payment certificates with retention %, tax %, advance recovery, other deductions and net payable; printable certificate with quantities table; client receipts; client accounts |
| **Daily log** | Daily loads per project and person in charge, workers on site, notes |
| **Truck loads** | Every load from the ticket (wasl): driver, truck (auto-filled), material, tonnes (34,870 = 34.87 t) or m³, haul price |
| **Equipment** | Owned/rented machines (paver, roller, grader…), hourly/daily/monthly/trip rates, usage per project, fuel & repairs |
| **Staff** | Daily attendance sheet, overtime after 16:00 = daily wage ÷ 8 per hour, split day between two projects, payroll, advances/bonuses/deductions |
| **Drivers** | Driver accounts and printable statements, payments |
| **Expenses** | Materials, fuel, rent, repairs, food, fees… per project or company overhead, cash or on credit |
| **Suppliers** | Credit purchases, payments and balances |
| **Reports** | P&L by project, monthly summary, cost breakdown, materials delivered, driver balances, payroll, supplier balances, client receivables, equipment costs, everything we owe — print, PDF, Excel/CSV, WhatsApp text |
| **Settings** | Company name & logo, signatures, USD rate, default retention/tax, overtime rules, backup download/restore |
| **Users** (admin) | One account per person: administrator, editor (data entry) or viewer. Disable or delete accounts; disabled people are signed out at once |
| **Activity log** (admin) | Who added, edited or deleted what, and when; every sign-in. Every record also shows “last edited by” |

Also: search everything with **Ctrl K / ⌘ K** (pages, projects, certificates, drivers, staff, suppliers, machines, actions — Arabic-keyboard letters find Kurdish names), alerts bell, one-click language and theme switch, change your own password from the user menu.

## How it runs

- `server.js` — plain Node.js (no npm packages). Serves the app, stores data, sends live updates to every open phone/laptop, gzip, login rate-limit, daily automatic backups (`DATA_DIR/backups`, last 30 kept).
- `public/` — the app: `index.html`, `login.html`, `css/app.css`, `fonts/` (self-hosted Inter + Vazirmatn, OFL), `js/` (ES modules, no build step; `js/views/` has one file per module, `js/dict.js` has all translations).
- `seed.json` — the data entered in the first version. Loaded **only on the very first start**, when there is no database yet.
- Data is saved to `DATA_DIR/db.json` and photos to `DATA_DIR/blobs/`. Accounts are in `DATA_DIR/users.json` (scrypt password hashes, never plain text), the activity log in `DATA_DIR/audit.log`, the cookie-signing key in `DATA_DIR/secret.key`.

### Signing in and roles
Nobody can see anything without signing in.

- **Owner** — username `admin` (or `ADMIN_USER`) with the password in `ADMIN_PASSWORD`. Always an administrator; the password is changed in Railway → Variables.
- **Users** — the owner creates one account per person on the **Users** page and picks a role:
  - **Administrator** — everything, including company settings, users, activity log and backups.
  - **Editor** — adds, edits and deletes data (loads, attendance, expenses, certificates…), cannot change settings or users.
  - **Viewer** — sees and prints everything, changes nothing.
- **Shared viewer** (optional, old style) — username `viewer` with the password in `VIEW_PASSWORD`.

Wrong passwords are rate-limited (10 tries per 15 minutes per address). Changing a password or disabling an account signs that person out everywhere.

### Install it as an app (iPhone, Android, PC, Mac)
It installs like a normal app — own icon, full screen, no browser bars. **Settings → App on phone & computer** (or the user menu → Install app) shows the steps for the device in use.

- **iPhone / iPad:** open the link in **Safari** → Share → **Add to Home Screen** → Add. Sign in once inside the app (iPhone keeps the app's sign-in separate from Safari).
- **Android:** Chrome → menu → **Install app**.
- **Windows / Mac:** Chrome or Edge → the install icon in the address bar (or menu → Install Road Costing). Mac Safari: File → **Add to Dock**.

The installed app opens instantly and still opens with no internet, showing the last data saved on that device (read only, with a banner saying so). That copy is deleted when the person signs out. After every deploy the app updates itself the next time it is opened (or at once with the **Update** button).

How: `public/manifest.webmanifest`, `public/sw.js` (service worker — the server fills in the file list and a version made from the files, so every deploy reaches installed apps), `public/js/pwa.js` (install, updates), `public/icons/` (app icons and iPhone/iPad launch screens, made by `node tools/make-icons.js`).

## Environment variables

| Variable | Required | Example |
|---|---|---|
| `ADMIN_PASSWORD` | yes | a strong password (the owner signs in as `admin`) |
| `ADMIN_USER` | optional | owner's username, default `admin` |
| `ADMIN_NAME` | optional | owner's name shown in the app and the activity log |
| `VIEW_PASSWORD` | optional | a shared read-only login with username `viewer` |
| `DATA_DIR` | yes on Railway | `/data` (the Volume mount path) |
| `SESSION_SECRET` | optional | any long random string |
| `PORT` | set by Railway | — |

## Run locally

```bash
ADMIN_PASSWORD=admin node server.js
# open http://localhost:3000 and sign in as admin / admin
```

## Deploy on Railway

1. New Project → Deploy from GitHub repo → pick this repo (branch `main`).
2. Service → **Variables**: `ADMIN_PASSWORD`, `DATA_DIR=/data` (optional: `ADMIN_NAME`, `VIEW_PASSWORD`).
3. Service → **Volumes** → add a volume mounted at `/data` (**required**, otherwise data is lost on every redeploy).
4. Settings → Networking → **Generate Domain**.

Backup: Settings → Download backup (or `/api/export` while logged in as admin). Restore from Settings; the server keeps a copy of the data before every restore.
