# Prompt for Claude Code

Copy everything below the line into the Claude Code session, and attach `road-costing.zip`.

---

I'm attaching `road-costing.zip`. It is my finished Road Costing web app (کارگەی جادە) — a road construction costing system for my asphalt plant, Kurdish + English. It was built in Claude chat as an artifact and has already been converted into a standalone Node.js app that is ready for Railway. Please do NOT rewrite or redesign it — only deploy it.

**What's inside**
- `server.js` — Node.js server, built-in modules only (no `npm install` needed). JSON-file database in `DATA_DIR`, uploaded photos in `DATA_DIR/blobs`, live updates via Server-Sent Events, password login (admin = edit, viewer = read-only).
- `public/index.html` — the full app UI (dashboard, projects, daily loads, staff/overtime, truck loads, driver accounts, PDF/PNG/CSV statements).
- `public/claude-shim.js` — replaces the old Claude artifact runtime (`claude.use(...)`) with calls to this server. Do not remove it or the `<script src="/claude-shim.js">` line in index.html.
- `public/login.html`, `seed.json` (my existing data, loaded only on first start), `package.json`, `railway.json`, `.gitignore`, `README.md`.

**What I want you to do**
1. Unzip it and make it the root of the repo.
2. Use **only one branch: `main`**. No feature branches, no PRs — commit directly to `main` and push to `main`. (If a repo already exists with other branches, still push to `main` only.)
3. Run it locally once to check it starts: `ADMIN_PASSWORD=test node server.js`, open `/healthz`, `/api/me`, and `/`. Don't commit the `data/` folder (it's in .gitignore).
4. Create the GitHub repo `road-costing` (private) if it doesn't exist, commit with a message like "Road Costing app – initial deploy", and push to `main`.
5. Deploy to Railway from that GitHub repo, branch `main`:
   - Variables: `ADMIN_PASSWORD` (ask me for it — don't invent one), `DATA_DIR=/data`, optional `VIEW_PASSWORD` for the owner.
   - Add a **Volume mounted at `/data`** — this is required, otherwise all data is lost on every redeploy.
   - Generate a public domain and give me the URL.
6. After deploy, check `https://<domain>/healthz` returns `{"ok":true}`, then tell me the link.

If you need GitHub or Railway access (gh login / railway login / tokens), tell me exactly what to do instead of skipping the step.
