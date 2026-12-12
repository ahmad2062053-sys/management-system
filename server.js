// Road Costing · کارگەی جادە — road contractor costing system
// Standalone server: Node.js built-ins only (no npm install needed).
// Storage: JSON file + uploaded photos in DATA_DIR (mount a Railway Volume there).
// Roles: ADMIN_PASSWORD -> full edit. VIEW_PASSWORD (optional) -> view only.
// If VIEW_PASSWORD is empty, anyone with the link can view (read-only).
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const VIEW_PASSWORD = process.env.VIEW_PASSWORD || "";
const SECRET = process.env.SESSION_SECRET || crypto.createHash("sha256").update("rc:" + ADMIN_PASSWORD + ":" + VIEW_PASSWORD).digest("hex");

// Collections. The first eight are the original app's; their data stays as it is.
const COLLECTIONS = [
  "projects", "loads", "payments", "daily", "masuls", "settings", "staff", "work",
  "boq", "progress", "invoices", "receipts", "expenses", "suppliers", "suppay",
  "equipment", "equse", "drivers", "staffpay",
];
const PUB = path.join(__dirname, "public");
const DB_FILE = path.join(DATA_DIR, "db.json");
const BLOB_DIR = path.join(DATA_DIR, "blobs");
const BACKUP_DIR = path.join(DATA_DIR, "backups");

fs.mkdirSync(BLOB_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

// ---------- data ----------
let db = {};
if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
else if (fs.existsSync(path.join(__dirname, "seed.json"))) {
  db = JSON.parse(fs.readFileSync(path.join(__dirname, "seed.json"), "utf8"));
  console.log("First start: loaded seed.json");
}
COLLECTIONS.forEach((c) => (db[c] = db[c] || {}));

let saveTimer = null;
function writeNow() {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 50);
}
persist();

// Daily backup in DATA_DIR/backups (keeps the last 30 days).
function backup() {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const f = path.join(BACKUP_DIR, "db-" + day + ".json");
    if (!fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(db));
    const all = fs.readdirSync(BACKUP_DIR).filter((n) => /^db-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
    all.slice(0, Math.max(0, all.length - 30)).forEach((n) => fs.unlinkSync(path.join(BACKUP_DIR, n)));
  } catch (e) { console.error("backup failed", e); }
}
setTimeout(backup, 5000);
setInterval(backup, 6 * 3600 * 1000);

// ---------- auth ----------
function sign(role) {
  const v = role + "." + Date.now();
  return v + "." + crypto.createHmac("sha256", SECRET).update(v).digest("hex");
}
function roleOf(req) {
  const m = /(?:^|;\s*)rc=([^;]+)/.exec(req.headers.cookie || "");
  if (m) {
    const parts = decodeURIComponent(m[1]).split(".");
    if (parts.length === 3) {
      const v = parts[0] + "." + parts[1];
      const good = crypto.createHmac("sha256", SECRET).update(v).digest("hex");
      if (good.length === parts[2].length && crypto.timingSafeEqual(Buffer.from(good), Buffer.from(parts[2]))) {
        if (parts[0] === "admin") return "admin";
        if (parts[0] === "view") return "view";
      }
    }
  }
  return VIEW_PASSWORD ? null : "view";
}
function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
// Slow down password guessing: 10 failed tries per 15 minutes per address.
const fails = new Map();
function ipOf(req) { return String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim(); }
function tooMany(ip) {
  const f = fails.get(ip);
  if (!f) return false;
  if (Date.now() - f.t > 15 * 60 * 1000) { fails.delete(ip); return false; }
  return f.n >= 10;
}
function failed(ip) {
  const f = fails.get(ip);
  if (!f || Date.now() - f.t > 15 * 60 * 1000) fails.set(ip, { n: 1, t: Date.now() });
  else f.n++;
}

// ---------- realtime (SSE) ----------
const clients = new Set();
function emit(obj) {
  const msg = "data: " + JSON.stringify(obj) + "\n\n";
  clients.forEach((res) => res.write(msg));
}

// ---------- helpers ----------
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};
function send(res, code, body, type, req) {
  let buf = typeof body === "string" || Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(JSON.stringify(body));
  const headers = { "Content-Type": type || "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (req && buf.length > 1024 && /\bgzip\b/.test(req.headers["accept-encoding"] || "") && /text|json|javascript|svg/.test(headers["Content-Type"])) {
    buf = zlib.gzipSync(buf);
    headers["Content-Encoding"] = "gzip";
    headers["Vary"] = "Accept-Encoding";
  }
  res.writeHead(code, headers);
  res.end(buf);
}
function readBody(req, limit) {
  return new Promise((ok, bad) => {
    const chunks = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > limit) { bad(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => ok(Buffer.concat(chunks)));
    req.on("error", bad);
  });
}
function newId() { return crypto.randomBytes(16).toString("hex").slice(0, 20); }
function validDocPath(col, id) { return COLLECTIONS.includes(col) && /^[A-Za-z0-9_\-.]{1,120}$/.test(id || "x"); }
function isObj(o) { return o && typeof o === "object" && !Array.isArray(o); }

// ---------- server ----------
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    const p = url.pathname;
    const role = roleOf(req);

    if (p === "/healthz") return send(res, 200, { ok: true });

    if (p === "/login" && req.method === "GET") return send(res, 200, fs.readFileSync(path.join(PUB, "login.html")), TYPES[".html"], req);
    if (p === "/api/login" && req.method === "POST") {
      const ip = ipOf(req);
      if (tooMany(ip)) return send(res, 429, { error: "too many attempts, wait 15 minutes" });
      const { password } = JSON.parse((await readBody(req, 1e4)).toString() || "{}");
      let r = null;
      if (ADMIN_PASSWORD && safeEq(password, ADMIN_PASSWORD)) r = "admin";
      else if (VIEW_PASSWORD && safeEq(password, VIEW_PASSWORD)) r = "view";
      if (!r) { failed(ip); return send(res, 401, { error: "wrong password" }); }
      fails.delete(ip);
      res.setHeader("Set-Cookie", "rc=" + encodeURIComponent(sign(r)) + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000" + (req.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""));
      return send(res, 200, { role: r });
    }
    if (p === "/api/logout") {
      res.setHeader("Set-Cookie", "rc=; Path=/; Max-Age=0");
      res.writeHead(302, { Location: "/login" }); return res.end();
    }

    // Public static assets the login page needs.
    if (/^\/(icon\.svg|manifest\.webmanifest)$/.test(p)) {
      return send(res, 200, fs.readFileSync(path.join(PUB, p.slice(1))), TYPES[path.extname(p)], req);
    }

    if (!role) {
      if (p.startsWith("/api/") || p.startsWith("/_blob/")) return send(res, 401, { error: "login required" });
      res.writeHead(302, { Location: "/login" }); return res.end();
    }

    if (p === "/api/me") return send(res, 200, { role, canEdit: role === "admin", hasAdmin: !!ADMIN_PASSWORD, viewNeedsLogin: !!VIEW_PASSWORD });

    if (p === "/api/stream") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
      res.write("retry: 3000\n\n");
      res.write("data: " + JSON.stringify({ type: "snapshot", data: db }) + "\n\n");
      clients.add(res);
      const ping = setInterval(() => res.write(": ping\n\n"), 25000);
      req.on("close", () => { clearInterval(ping); clients.delete(res); });
      return;
    }

    const m = /^\/api\/doc\/([^/]+)\/([^/]+)$/.exec(p);
    if (m) {
      const col = m[1], id = decodeURIComponent(m[2]);
      if (!validDocPath(col, id)) return send(res, 400, { error: "bad path" });
      if (req.method === "GET") return send(res, 200, db[col][id] || null);
      if (role !== "admin") return send(res, 403, { error: "permission-denied", code: "permission-denied" });
      if (req.method === "PUT" || req.method === "PATCH") {
        const data = JSON.parse((await readBody(req, 2e6)).toString() || "{}");
        if (!isObj(data)) return send(res, 400, { error: "bad body" });
        const doc = req.method === "PATCH" ? Object.assign({}, db[col][id] || {}, data) : data;
        doc.updatedAt = Date.now();
        if (!doc.createdAt) doc.createdAt = (db[col][id] && db[col][id].createdAt) || Date.now();
        db[col][id] = doc;
        persist(); emit({ col, id, doc });
      } else if (req.method === "DELETE") {
        delete db[col][id];
        persist(); emit({ col, id, doc: null });
      } else return send(res, 405, { error: "method" });
      return send(res, 200, { ok: true, id });
    }

    if (p === "/api/upload" && req.method === "POST") {
      if (role !== "admin") return send(res, 403, { error: "permission-denied" });
      const buf = await readBody(req, 15e6);
      const id = newId();
      const type = String(req.headers["content-type"] || "application/octet-stream").slice(0, 100);
      if (!/^image\/(png|jpeg|webp|gif)$|^application\/pdf$/.test(type)) return send(res, 400, { error: "only images or PDF" });
      fs.writeFileSync(path.join(BLOB_DIR, id), buf);
      fs.writeFileSync(path.join(BLOB_DIR, id + ".type"), type);
      return send(res, 200, { id });
    }
    if (p.startsWith("/_blob/")) {
      const id = p.slice(7);
      if (!/^[a-z0-9]{1,40}$/.test(id) || !fs.existsSync(path.join(BLOB_DIR, id))) return send(res, 404, "not found", "text/plain");
      const type = fs.existsSync(path.join(BLOB_DIR, id + ".type")) ? fs.readFileSync(path.join(BLOB_DIR, id + ".type"), "utf8") : "application/octet-stream";
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" });
      return fs.createReadStream(path.join(BLOB_DIR, id)).pipe(res);
    }

    if (p === "/api/export") {
      if (role !== "admin") return send(res, 403, { error: "permission-denied" });
      res.setHeader("Content-Disposition", "attachment; filename=road-costing-backup-" + new Date().toISOString().slice(0, 10) + ".json");
      return send(res, 200, JSON.stringify(db, null, 1), "application/json; charset=utf-8", req);
    }
    if (p === "/api/import" && req.method === "POST") {
      if (role !== "admin") return send(res, 403, { error: "permission-denied" });
      const data = JSON.parse((await readBody(req, 50e6)).toString() || "{}");
      if (!isObj(data) || !isObj(data.projects)) return send(res, 400, { error: "not a Road Costing backup" });
      fs.writeFileSync(path.join(BACKUP_DIR, "before-import-" + Date.now() + ".json"), JSON.stringify(db));
      const next = {};
      COLLECTIONS.forEach((c) => (next[c] = isObj(data[c]) ? data[c] : {}));
      db = next;
      writeNow();
      emit({ type: "snapshot", data: db });
      return send(res, 200, { ok: true });
    }

    if (p.startsWith("/api/")) return send(res, 404, { error: "not found" });

    // static
    let file = path.normalize(path.join(PUB, p === "/" ? "index.html" : p));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUB, "index.html");
    return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || "application/octet-stream", req);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e.message || e) });
  }
}).listen(PORT, () => {
  console.log("Road Costing running on port " + PORT + " · data in " + DATA_DIR);
  if (!ADMIN_PASSWORD) console.warn("WARNING: ADMIN_PASSWORD is not set — nobody can edit. Set it in Railway Variables.");
});
