# Road Costing · کارگەی جادە

Road construction costing app for **کارگەی قیری عبدالڕزاق ڕشید** — built by Eng. Ahmad Abdulghani (CodeX).
Kurdish (Sorani) + English, mobile and laptop, dates as dd/mm/yyyy.

## What the app does

| Tab | Purpose |
|---|---|
| **Dashboard · داشبۆرد** | Owner view per project: days left to deadline, today's loads, total loads/quantity, project timeline, loads per day |
| **Projects · پڕۆژەکان** | Contract setup: name, location, unit (m² or tonne), price per unit, IQD/USD, road area, contract date, start date, deadline, warranty, contract photo. Finish & archive, print/report |
| **Daily · ڕۆژانە** | Daily loads per project with person in charge (Dedawan & Mawlan, Safa, Omar) and number of loads |
| **Staff · کارمەندان** | Staff with daily wage; work days per project; overtime after 4 pm = daily wage ÷ 8 per hour; two projects in one day = one daily wage; statements by date range (copy text / PDF / PNG / CSV) |
| **Loads · بارەکان** | Every truck load from the wasl: date, driver, truck no. (auto-filled), material (Sub-base / Stabilizer / Binder, never mixed), tonnes (e.g. 34,870) or metres, price per tonne per delivery batch |
| **Driver account · حیسابی شۆفێر** | Driver statement as a ticket: loads table, total cost, paid, remaining, signatures; payments recorded at any time |

Settings: company name on reports, names under the signature lines.

## How it runs

- `server.js` — plain Node.js (no npm packages needed). Serves the app, stores data, sends live updates to every open phone/laptop.
- `public/index.html` — the whole app UI (originally built as a Claude artifact).
- `public/claude-shim.js` — replaces the Claude artifact runtime (`claude.use("db" | "user" | "assets" | "downloads")`) with this server's API, so the UI works unchanged.
- `public/login.html` — password login.
- `seed.json` — the data already entered in the Claude version (3 projects, 9 loads, 3 people in charge, 4 staff, 12 work days, settings). Loaded **only on the very first start**, when there is no database yet.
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

Backup: while logged in as admin, open `/api/export` to download all data as JSON.
