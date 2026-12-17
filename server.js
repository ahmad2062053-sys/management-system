// Road Costing · کارگەی جادە — road contractor costing system
// Standalone server: Node.js built-ins only (no npm install needed).
// Storage: JSON file + uploaded photos in DATA_DIR (mount a Railway Volume there).
// Sign-in is required for everyone (see "accounts & sessions" below).
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const VIEW_PASSWORD = process.env.VIEW_PASSWORD || "";
const OWNER_USER = String(process.env.ADMIN_USER || "admin").trim().toLowerCase();

// Collections. The first eight are the original app's; their data stays as it is.
const COLLECTIONS = [
  "projects", "loads", "payments", "daily", "masuls", "settings", "staff", "work",
  "boq", "progress", "invoices", "receipts", "expenses", "suppliers", "suppay",
  "equipment", "equse", "drivers", "staffpay", "masulpay", "prime", "paving", "sitenotes",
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

let saveTimer = null, changed = true;
// Write to a temporary file, flush it to the disk, then swap it in: a crash never leaves half a file.
function writeNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const tmp = DB_FILE + ".tmp";
  const fd = fs.openSync(tmp, "w");
  try { fs.writeSync(fd, JSON.stringify(db)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, DB_FILE);
}
function persist() {
  changed = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 50);
}
persist();
// Railway stops the old server on every deploy: save anything still waiting first.
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { try { if (saveTimer) writeNow(); } catch (e) { console.error("final save failed", e); } process.exit(0); });

// Backups in DATA_DIR/backups: one every hour (kept 2 days) and one a day (kept 60 days).
function backup() {
  try {
    const iso = new Date().toISOString(), day = iso.slice(0, 10), hour = day + "-" + iso.slice(11, 13);
    const daily = path.join(BACKUP_DIR, "db-" + day + ".json");
    if (!fs.existsSync(daily)) fs.writeFileSync(daily, JSON.stringify(db));
    const hourly = path.join(BACKUP_DIR, "db-" + hour + ".json");
    if (changed && !fs.existsSync(hourly)) { fs.writeFileSync(hourly, JSON.stringify(db)); changed = false; }
    const keep = (re, n) => fs.readdirSync(BACKUP_DIR).filter((f) => re.test(f)).sort().slice(0, -n).forEach((f) => fs.unlinkSync(path.join(BACKUP_DIR, f)));
    keep(/^db-\d{4}-\d{2}-\d{2}\.json$/, 60);
    keep(/^db-\d{4}-\d{2}-\d{2}-\d{2}\.json$/, 48);
  } catch (e) { console.error("backup failed", e); }
}
setTimeout(backup, 5000);
setInterval(backup, 3600 * 1000);

// Recycle bin: every deleted record is kept here (last 2000) so an administrator can bring it back.
const TRASH_FILE = path.join(DATA_DIR, "trash.json");
let trash = [];
try { if (fs.existsSync(TRASH_FILE)) trash = JSON.parse(fs.readFileSync(TRASH_FILE, "utf8")); } catch (e) { console.error("trash unreadable", e); }
function saveTrash() {
  trash = trash.slice(-2000);
  const tmp = TRASH_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(trash));
  fs.renameSync(tmp, TRASH_FILE);
}

// ---------- accounts & sessions ----------
// Everyone must sign in. The owner signs in with username ADMIN_USER (default "admin")
// and ADMIN_PASSWORD. The owner (and any admin) creates more users in Settings → Users:
//   admin  = everything (users, settings, backup)
//   editor = add / edit / delete data
//   viewer = read only
// Users are stored in DATA_DIR/users.json (passwords hashed with scrypt), never sent to the browser.
const ROLES = ["admin", "editor", "viewer"];
const USERS_FILE = path.join(DATA_DIR, "users.json");
const AUDIT_FILE = path.join(DATA_DIR, "audit.log");
const SECRET_FILE = path.join(DATA_DIR, "secret.key");

let SECRET = process.env.SESSION_SECRET || "";
if (!SECRET) {
  if (fs.existsSync(SECRET_FILE)) SECRET = fs.readFileSync(SECRET_FILE, "utf8").trim();
  if (!SECRET) { SECRET = crypto.randomBytes(32).toString("hex"); fs.writeFileSync(SECRET_FILE, SECRET, { mode: 0o600 }); }
}

let users = {};
try { if (fs.existsSync(USERS_FILE)) users = JSON.parse(fs.readFileSync(USERS_FILE, "utf8")).users || {}; } catch (e) { console.error("users.json unreadable", e); }
function saveUsers() {
  const tmp = USERS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify({ users }, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, USERS_FILE);
}
function hashPw(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, hash: crypto.scryptSync(String(pw), salt, 64).toString("hex") };
}
function checkPw(u, pw) {
  const h = crypto.scryptSync(String(pw), u ? u.salt : "x", 64).toString("hex"); // same work for unknown users
  return !!u && safeEq(h, u.hash);
}
function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const verOf = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);
const ownerVer = () => verOf("owner:" + ADMIN_PASSWORD);
const viewerVer = () => verOf("viewer:" + VIEW_PASSWORD);
const publicUser = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role, active: u.active !== false, createdAt: u.createdAt, lastLogin: u.lastLogin || 0, createdBy: u.createdBy || "" });
const findUser = (username) => Object.values(users).find((u) => u.username === username);
const activeAdmins = () => Object.values(users).filter((u) => u.role === "admin" && u.active !== false).length;
const isSetUp = () => !!ADMIN_PASSWORD || activeAdmins() > 0;

function hmac(v) { return crypto.createHmac("sha256", SECRET).update(v).digest("base64url"); }
function tokenFor(id, ver) {
  const v = Buffer.from(JSON.stringify({ i: id, v: ver, t: Date.now() })).toString("base64url");
  return v + "." + hmac(v);
}
// The signed-in user for this request, or null.
function session(req) {
  const m = /(?:^|;\s*)rc=([^;]+)/.exec(req.headers.cookie || "");
  if (!m) return null;
  const tok = decodeURIComponent(m[1]), dot = tok.lastIndexOf(".");
  if (dot < 1) return null;
  const v = tok.slice(0, dot);
  if (!safeEq(hmac(v), tok.slice(dot + 1))) return null;
  let d;
  try { d = JSON.parse(Buffer.from(v, "base64url").toString()); } catch (e) { return null; }
  if (d.i === "owner") return ADMIN_PASSWORD && d.v === ownerVer() ? { id: "owner", name: process.env.ADMIN_NAME || "", username: OWNER_USER, role: "admin", owner: true } : null;
  if (d.i === "viewer") return VIEW_PASSWORD && d.v === viewerVer() ? { id: "viewer", name: "", username: "viewer", role: "viewer", shared: true } : null;
  const u = users[d.i];
  if (!u || u.active === false || u.ver !== d.v) return null;
  return { id: u.id, name: u.name, username: u.username, role: u.role };
}
function setCookie(req, res, id, ver, remember) {
  res.setHeader("Set-Cookie", "rc=" + encodeURIComponent(tokenFor(id, ver)) + "; Path=/; HttpOnly; SameSite=Lax" + (remember ? "; Max-Age=2592000" : "") + (req.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""));
}
const who = (u) => (u ? u.name || u.username : "");
const canWrite = (u, col) => u.role === "admin" || (u.role === "editor" && col !== "settings");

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

// ---------- activity log (who changed what) ----------
function labelOf(col, d) {
  if (!d) return "";
  const l = d.name || d.desc || (d.no ? "#" + d.no : "") || d.driver || d.masul || d.code || "";
  return String(l).slice(0, 80);
}
function audit(u, a, col, id, label) {
  try {
    if (fs.existsSync(AUDIT_FILE) && fs.statSync(AUDIT_FILE).size > 5e6) fs.renameSync(AUDIT_FILE, AUDIT_FILE + ".old");
    fs.appendFileSync(AUDIT_FILE, JSON.stringify({ t: Date.now(), u: who(u), uid: u ? u.id : "", a, c: col || "", id: id || "", l: label || "" }) + "\n");
  } catch (e) { console.error("audit failed", e); }
}
function readAudit(limit) {
  try {
    const lines = fs.readFileSync(AUDIT_FILE, "utf8").trim().split("\n");
    return lines.slice(-limit).reverse().map((x) => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean);
  } catch (e) { return []; }
}

// ---------- realtime (SSE) ----------
const clients = new Map(); // response -> user id
function emit(obj) {
  const msg = "data: " + JSON.stringify(obj) + "\n\n";
  clients.forEach((uid, res) => res.write(msg));
}
function kick(uid) { clients.forEach((id, res) => { if (id === uid) { res.end(); clients.delete(res); } }); }

// ---------- helpers ----------
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};
const SECURITY = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY" };
function send(res, code, body, type, req, extra) {
  let buf = typeof body === "string" || Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(JSON.stringify(body));
  const headers = Object.assign({ "Content-Type": type || "application/json; charset=utf-8", "Cache-Control": "no-store" }, SECURITY, extra || {});
  if (req && buf.length > 1024 && /\bgzip\b/.test(req.headers["accept-encoding"] || "") && /text|json|javascript|svg/.test(headers["Content-Type"])) {
    buf = zlib.gzipSync(buf);
    headers["Content-Encoding"] = "gzip";
    headers["Vary"] = "Accept-Encoding";
  }
  res.writeHead(code, headers);
  res.end(buf);
}
function redirect(res, to) { res.writeHead(302, Object.assign({ Location: to, "Cache-Control": "no-store" }, SECURITY)); res.end(); }
function readBody(req, limit) {
  return new Promise((ok, bad) => {
    const chunks = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > limit) { bad(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => ok(Buffer.concat(chunks)));
    req.on("error", bad);
  });
}
async function readJson(req, limit) {
  const t = (await readBody(req, limit)).toString();
  try { return JSON.parse(t || "{}"); } catch (e) { return null; }
}
function newId() { return crypto.randomBytes(16).toString("hex").slice(0, 20); }
function validDocPath(col, id) { return COLLECTIONS.includes(col) && /^[A-Za-z0-9_\-.]{1,120}$/.test(id || "x"); }
function isObj(o) { return o && typeof o === "object" && !Array.isArray(o); }

// Static files with ETag revalidation; fonts and icons are cached for a year.
const gzCache = new Map();
function serveStatic(req, res, file) {
  const st = fs.statSync(file), ext = path.extname(file);
  const etag = '"' + st.size.toString(36) + "-" + Math.floor(st.mtimeMs).toString(36) + '"';
  const cache = ext === ".woff2" ? "public, max-age=31536000, immutable" : ext === ".html" ? "no-store" : "no-cache";
  const headers = Object.assign({ "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": cache, ETag: etag }, SECURITY);
  if (ext !== ".html" && req.headers["if-none-match"] === etag) { res.writeHead(304, headers); return res.end(); }
  let buf = fs.readFileSync(file);
  if (/\.(js|css|svg|html|webmanifest)$/.test(ext) && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
    const k = file + etag;
    if (!gzCache.has(k)) gzCache.set(k, zlib.gzipSync(buf, { level: 9 }));
    buf = gzCache.get(k);
    headers["Content-Encoding"] = "gzip"; headers["Vary"] = "Accept-Encoding";
  }
  res.writeHead(200, headers);
  res.end(buf);
}
const PUBLIC_FILES = /^\/(icon\.svg|manifest\.webmanifest|fonts\/[a-z0-9\-]+\.(woff2|css)|icons\/[a-z0-9\-]+\.png)$/;

// Service worker for the installed app: the app files to keep on the device, and a version made
// from their contents so that every deploy reaches phones and PCs that installed the app.
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]); }
const SW = (() => {
  const files = walk(PUB).sort();
  const hash = crypto.createHash("sha256");
  files.forEach((f) => { hash.update(f); hash.update(fs.readFileSync(f)); });
  const rel = (f) => "/" + path.relative(PUB, f).split(path.sep).join("/");
  const shell = ["/", "/login"].concat(files.map(rel).filter((u) => /^\/(js\/.*\.js|css\/.*\.css|fonts\/.*\.(woff2|css)|icon\.svg|icons\/(favicon-32|icon-192|apple-touch-icon)\.png)$/.test(u)));
  return fs.readFileSync(path.join(PUB, "sw.js"), "utf8").replace('"__VERSION__"', JSON.stringify(hash.digest("hex").slice(0, 12))).replace("__SHELL__", JSON.stringify(shell));
})();

function validUsername(u) { return /^[a-z0-9._\-]{3,32}$/.test(u) && u !== OWNER_USER && u !== "viewer"; }

// ---------- server ----------
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    const p = url.pathname;
    const me = session(req);

    if (p === "/healthz") return send(res, 200, { ok: true });

    // ----- public: login page, status, sign-in -----
    if (p === "/login" && req.method === "GET") {
      if (me) return redirect(res, "/");
      return serveStatic(req, res, path.join(PUB, "login.html"));
    }
    if (p === "/sw.js") return send(res, 200, SW, "text/javascript; charset=utf-8", req, { "Cache-Control": "no-cache" });
    if (p === "/favicon.ico") return serveStatic(req, res, path.join(PUB, "icons", "favicon-32.png"));
    if (PUBLIC_FILES.test(p)) {
      const f = path.join(PUB, p.slice(1));
      if (fs.existsSync(f)) return serveStatic(req, res, f);
      return send(res, 404, "not found", "text/plain");
    }
    if (p === "/api/status") {
      const st = db.settings && db.settings.main ? db.settings.main : {};
      return send(res, 200, { ready: isSetUp(), company: st.company || "", signedIn: !!me });
    }
    if (p === "/api/login" && req.method === "POST") {
      const ip = ipOf(req);
      if (tooMany(ip)) return send(res, 429, { error: "too-many" });
      const b = (await readJson(req, 1e4)) || {};
      const username = String(b.username || "").trim().toLowerCase() || OWNER_USER;
      const password = String(b.password || "");
      let id = null, ver = null, u = null;
      if (username === OWNER_USER && ADMIN_PASSWORD && safeEq(password, ADMIN_PASSWORD)) { id = "owner"; ver = ownerVer(); }
      else if (username === "viewer" && VIEW_PASSWORD && safeEq(password, VIEW_PASSWORD)) { id = "viewer"; ver = viewerVer(); }
      else {
        u = findUser(username);
        if (u && u.active !== false && checkPw(u, password)) { id = u.id; ver = u.ver; }
        else if (!u) checkPw(null, password);
      }
      if (!id) { failed(ip); return send(res, 401, { error: isSetUp() ? "bad-login" : "not-set-up" }); }
      fails.delete(ip);
      if (u) { u.lastLogin = Date.now(); saveUsers(); }
      setCookie(req, res, id, ver, b.remember !== false);
      audit({ id, name: u ? u.name : "", username }, "login");
      return send(res, 200, { ok: true });
    }
    if (p === "/api/logout") {
      res.setHeader("Set-Cookie", "rc=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
      if (req.method === "GET") return redirect(res, "/login");
      return send(res, 200, { ok: true });
    }

    // ----- everything below needs a signed-in user -----
    if (!me) {
      if (p.startsWith("/api/") || p.startsWith("/_blob/")) return send(res, 401, { error: "login required" });
      return redirect(res, "/login");
    }
    const isAdmin = me.role === "admin";

    if (p === "/api/me") return send(res, 200, Object.assign({}, me, { canEdit: me.role !== "viewer", isAdmin }));

    if (p === "/api/stream") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
      res.write("retry: 3000\n\n");
      res.write("data: " + JSON.stringify({ type: "snapshot", data: db }) + "\n\n");
      clients.set(res, me.id);
      const ping = setInterval(() => res.write(": ping\n\n"), 25000);
      req.on("close", () => { clearInterval(ping); clients.delete(res); });
      return;
    }

    const m = /^\/api\/doc\/([^/]+)\/([^/]+)$/.exec(p);
    if (m) {
      const col = m[1], id = decodeURIComponent(m[2]);
      if (!validDocPath(col, id)) return send(res, 400, { error: "bad path" });
      if (req.method === "GET") return send(res, 200, db[col][id] || null);
      if (!canWrite(me, col)) return send(res, 403, { error: "permission-denied", code: "permission-denied" });
      const old = db[col][id];
      if (req.method === "PUT" || req.method === "PATCH") {
        const data = await readJson(req, 2e6);
        if (!isObj(data)) return send(res, 400, { error: "bad body" });
        const doc = req.method === "PATCH" ? Object.assign({}, old || {}, data) : data;
        doc.updatedAt = Date.now();
        doc.updatedBy = who(me);
        if (!doc.createdAt) doc.createdAt = (old && old.createdAt) || Date.now();
        doc.createdBy = (old && old.createdBy) || (old ? "" : who(me));
        db[col][id] = doc;
        persist(); emit({ col, id, doc });
        audit(me, old ? "update" : "create", col, id, labelOf(col, doc));
      } else if (req.method === "DELETE") {
        if (old) { trash.push({ t: Date.now(), u: who(me), col, id, doc: old }); try { saveTrash(); } catch (e) { console.error("trash save failed", e); } }
        delete db[col][id];
        persist(); emit({ col, id, doc: null });
        if (old) audit(me, "delete", col, id, labelOf(col, old));
      } else return send(res, 405, { error: "method" });
      return send(res, 200, { ok: true, id });
    }

    if (p === "/api/upload" && req.method === "POST") {
      if (me.role === "viewer") return send(res, 403, { error: "permission-denied" });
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
      res.writeHead(200, Object.assign({ "Content-Type": type, "Cache-Control": "private, max-age=86400" }, SECURITY));
      return fs.createReadStream(path.join(BLOB_DIR, id)).pipe(res);
    }

    // ----- own password -----
    if (p === "/api/password" && req.method === "POST") {
      const u = users[me.id];
      if (!u) return send(res, 400, { error: "owner-password-in-railway" });
      const b = (await readJson(req, 1e4)) || {};
      if (!checkPw(u, b.current)) return send(res, 400, { error: "wrong-current" });
      if (String(b.next || "").length < 6) return send(res, 400, { error: "short-password" });
      Object.assign(u, hashPw(b.next), { ver: newId().slice(0, 12), updatedAt: Date.now() });
      saveUsers(); kick(u.id);
      setCookie(req, res, u.id, u.ver, true);
      audit(me, "password", "users", u.id, u.username);
      return send(res, 200, { ok: true });
    }

    // ----- admin: users -----
    if (p === "/api/users" || p.startsWith("/api/users/")) {
      if (!isAdmin) return send(res, 403, { error: "permission-denied" });
      const uid = p.startsWith("/api/users/") ? decodeURIComponent(p.slice(11)) : "";
      if (!uid && req.method === "GET") {
        return send(res, 200, {
          owner: { username: OWNER_USER, configured: !!ADMIN_PASSWORD, name: process.env.ADMIN_NAME || "" },
          sharedViewer: !!VIEW_PASSWORD,
          users: Object.values(users).map(publicUser).sort((a, b) => a.createdAt - b.createdAt),
        });
      }
      if (!uid && req.method === "POST") {
        const b = (await readJson(req, 1e4)) || {};
        const username = String(b.username || "").trim().toLowerCase();
        const name = String(b.name || "").trim().slice(0, 60);
        if (!name) return send(res, 400, { error: "name-required" });
        if (!validUsername(username)) return send(res, 400, { error: "bad-username" });
        if (findUser(username)) return send(res, 400, { error: "username-taken" });
        if (String(b.password || "").length < 6) return send(res, 400, { error: "short-password" });
        if (!ROLES.includes(b.role)) return send(res, 400, { error: "bad-role" });
        const id = newId();
        users[id] = Object.assign({ id, name, username, role: b.role, active: b.active !== false, createdAt: Date.now(), createdBy: who(me), ver: newId().slice(0, 12) }, hashPw(b.password));
        saveUsers();
        audit(me, "create", "users", id, username);
        return send(res, 200, { ok: true, user: publicUser(users[id]) });
      }
      const u = users[uid];
      if (!u) return send(res, 404, { error: "not found" });
      if (req.method === "PATCH") {
        const b = (await readJson(req, 1e4)) || {};
        const next = Object.assign({}, u);
        if (b.name !== undefined) next.name = String(b.name).trim().slice(0, 60) || u.name;
        if (b.role !== undefined) { if (!ROLES.includes(b.role)) return send(res, 400, { error: "bad-role" }); next.role = b.role; }
        if (b.active !== undefined) next.active = !!b.active;
        if (b.username !== undefined && b.username !== u.username) {
          const un = String(b.username).trim().toLowerCase();
          if (!validUsername(un)) return send(res, 400, { error: "bad-username" });
          if (findUser(un)) return send(res, 400, { error: "username-taken" });
          next.username = un;
        }
        let relog = false;
        if (b.password) {
          if (String(b.password).length < 6) return send(res, 400, { error: "short-password" });
          Object.assign(next, hashPw(b.password)); relog = true;
        }
        if (next.active === false && u.active !== false) relog = true;
        // never leave the system without an administrator
        const adminsAfter = activeAdmins() - (u.role === "admin" && u.active !== false ? 1 : 0) + (next.role === "admin" && next.active !== false ? 1 : 0);
        if (!ADMIN_PASSWORD && adminsAfter < 1) return send(res, 400, { error: "last-admin" });
        if (relog) next.ver = newId().slice(0, 12);
        next.updatedAt = Date.now();
        users[uid] = next; saveUsers();
        if (relog || next.role !== u.role) kick(uid); // their screen reconnects and picks up the change
        audit(me, "update", "users", uid, next.username);
        return send(res, 200, { ok: true, user: publicUser(next) });
      }
      if (req.method === "DELETE") {
        if (uid === me.id) return send(res, 400, { error: "cannot-delete-self" });
        if (!ADMIN_PASSWORD && u.role === "admin" && u.active !== false && activeAdmins() <= 1) return send(res, 400, { error: "last-admin" });
        delete users[uid]; saveUsers(); kick(uid);
        audit(me, "delete", "users", uid, u.username);
        return send(res, 200, { ok: true });
      }
      return send(res, 405, { error: "method" });
    }

    if (p === "/api/audit") {
      if (!isAdmin) return send(res, 403, { error: "permission-denied" });
      return send(res, 200, readAudit(Math.min(2000, Number(url.searchParams.get("limit")) || 500)), null, req);
    }

    if (p === "/api/trash") {
      if (!isAdmin) return send(res, 403, { error: "permission-denied" });
      if (req.method === "GET") return send(res, 200, trash.slice(-500).reverse().map((x) => ({ t: x.t, u: x.u, col: x.col, id: x.id, l: labelOf(x.col, x.doc), doc: x.doc, back: !!db[x.col] && !!db[x.col][x.id] })), null, req);
      if (req.method === "POST") {
        const q = await readJson(req, 1e4);
        const i = trash.findIndex((x) => isObj(q) && x.t === q.t && x.col === q.col && x.id === q.id);
        if (i < 0) return send(res, 404, { error: "not found" });
        const x = trash[i];
        if (!COLLECTIONS.includes(x.col)) return send(res, 400, { error: "bad path" });
        if (db[x.col][x.id]) return send(res, 409, { error: "exists" });
        db[x.col][x.id] = x.doc;
        trash.splice(i, 1); saveTrash();
        persist(); emit({ col: x.col, id: x.id, doc: x.doc });
        audit(me, "restore", x.col, x.id, labelOf(x.col, x.doc));
        return send(res, 200, { ok: true });
      }
      return send(res, 405, { error: "method" });
    }
    if (p === "/api/export") {
      if (!isAdmin) return send(res, 403, { error: "permission-denied" });
      audit(me, "export");
      return send(res, 200, JSON.stringify(db, null, 1), "application/json; charset=utf-8", req, { "Content-Disposition": "attachment; filename=road-costing-backup-" + new Date().toISOString().slice(0, 10) + ".json" });
    }
    if (p === "/api/import" && req.method === "POST") {
      if (!isAdmin) return send(res, 403, { error: "permission-denied" });
      const data = await readJson(req, 50e6);
      if (!isObj(data) || !isObj(data.projects)) return send(res, 400, { error: "not a Road Costing backup" });
      fs.writeFileSync(path.join(BACKUP_DIR, "before-import-" + Date.now() + ".json"), JSON.stringify(db));
      const next = {};
      COLLECTIONS.forEach((c) => (next[c] = isObj(data[c]) ? data[c] : {}));
      db = next;
      writeNow();
      emit({ type: "snapshot", data: db });
      audit(me, "import");
      return send(res, 200, { ok: true });
    }

    if (p.startsWith("/api/")) return send(res, 404, { error: "not found" });

    // ----- the app (static files) -----
    let file = path.normalize(path.join(PUB, p === "/" ? "index.html" : p));
    if (!file.startsWith(PUB) || file.endsWith("login.html") || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUB, "index.html");
    return serveStatic(req, res, file);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: String(e.message || e) });
  }
}).listen(PORT, () => {
  console.log("Road Costing running on port " + PORT + " · data in " + DATA_DIR);
  if (!ADMIN_PASSWORD && !activeAdmins()) console.warn("WARNING: no administrator yet — set ADMIN_PASSWORD in Railway Variables, then sign in as \"" + OWNER_USER + "\".");
});
