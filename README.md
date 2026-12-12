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

## How it runs

- `server.js` — plain Node.js (no npm packages). Serves the app, stores data, sends live updates to every open phone/laptop, gzip, login rate-limit, daily automatic backups (`DATA_DIR/backups`, last 30 kept).
- `public/` — the app: `index.html`, `login.html`, `css/app.css`, `js/` (ES modules, no build step; `js/views/` has one file per module, `js/dict.js` has all translations).
- `seed.json` — the data entered in the first version. Loaded **only on the very first start**, when there is no database yet.
- Data is saved to `DATA_DIR/db.json` and photos to `DATA_DIR/blobs/`.

### Roles
- **ADMIN_PASSWORD** → Ahmad: can add / edit / delete.
- **VIEW_PASSWORD** (optional) → owner: view only. If empty, anyone with the link can view (read-only), but nobody can change anything without the admin password.

## Environment variables

| Variable | Required | Example |
|---|---|---|
| `ADMIN_PASSWORD` | yes | a strong password |
| `VIEW_PASSWORD` | optional | password for the owner |
| `DATA_DIR` | yes on Railway | `/data` (the Volume mount path) |
| `SESSION_SECRET` | optional | any long random string |
| `PORT` | set by Railway | — |

## Run locally

```bash
ADMIN_PASSWORD=admin node server.js
# open http://localhost:3000
```

## Deploy on Railway

1. New Project → Deploy from GitHub repo → pick this repo (branch `main`).
2. Service → **Variables**: `ADMIN_PASSWORD`, `DATA_DIR=/data` (and `VIEW_PASSWORD` if wanted).
3. Service → **Volumes** → add a volume mounted at `/data` (**required**, otherwise data is lost on every redeploy).
4. Settings → Networking → **Generate Domain**.

Backup: Settings → Download backup (or `/api/export` while logged in as admin). Restore from Settings; the server keeps a copy of the data before every restore.
