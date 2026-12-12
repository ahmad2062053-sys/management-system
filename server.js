// Road Costing · کارگەی جادە — standalone server (Node built-ins only, no npm deps)
// Storage: JSON file + uploaded photos in DATA_DIR (mount a Railway Volume there).
// Roles: ADMIN_PASSWORD -> can edit. VIEW_PASSWORD (optional) -> view only.
// If VIEW_PASSWORD is empty, anyone with the link can view (read-only).
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const VIEW_PASSWORD = process.env.VIEW_PASSWORD || "";
const SECRET = process.env.SESSION_SECRET || crypto.createHash("sha256").update("rc:" + ADMIN_PASSWORD + ":" + VIEW_PASSWORD).digest("hex");
const COLLECTIONS = ["projects", "loads", "payments", "daily", "masuls", "settings", "staff", "work"];
const PUB = path.join(__dirname, "public");
const DB_FILE = path.join(DATA_DIR, "db.json");
const BLOB_DIR = path.join(DATA_DIR, "blobs");

fs.mkdirSync(BLOB_DIR, { recursive: true });

// ---------- data ----------
let db = {};
if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
else if (fs.existsSync(path.join(__dirname, "seed.json"))) {
  db = JSON.parse(fs.readFileSync(path.join(__dirname, "seed.json"), "utf8"));
  console.log("First start: loaded seed.json");
}
COLLECTIONS.forEach((c) => (db[c] = db[c] || {}));
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DB_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  }, 50);
}
persist();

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

// ---------- realtime (SSE) ----------
const clients = new Set();
function broadcast(col) {
  const msg = "data: " + JSON.stringify({ col, docs: db[col] }) + "\n\n";
  clients.forEach((res) => res.write(msg));
}

// ---------- helpers ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
function send(res, code, body, type) {
  res.writeHead(code, { "Content-Type": type || "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, limit) {
  return new Promise((ok, bad) => {
    const chunks = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > limit) { bad(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => ok(Buffer.concat(chunks)));
    req.on("error", bad);
  });
}
function newId() { return crypto.randomBytes(10).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || String(Date.now()); }
function validDocPath(col, id) { return COLLECTIONS.includes(col) && /^[A-Za-z0-9_\-.]{1,120}$/.test(id || "x"); }

// ---------- server ----------
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    const p = url.pathname;
    const role = roleOf(req);

    if (p === "/healthz") return send(res, 200, { ok: true });

    if (p === "/login" && req.method === "GET") return send(res, 200, fs.readFileSync(path.join(PUB, "login.html")), TYPES[".html"]);
    if (p === "/api/login" && req.method === "POST") {
      const { password } = JSON.parse((await readBody(req, 1e4)).toString() || "{}");
      let r = null;
      if (ADMIN_PASSWORD && safeEq(password, ADMIN_PASSWORD)) r = "admin";
      else if (VIEW_PASSWORD && safeEq(password, VIEW_PASSWORD)) r = "view";
      if (!r) return send(res, 401, { error: "wrong password" });
      res.setHeader("Set-Cookie", "rc=" + encodeURIComponent(sign(r)) + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000" + (req.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""));
      return send(res, 200, { role: r });
    }
    if (p === "/api/logout") {
      res.setHeader("Set-Cookie", "rc=; Path=/; Max-Age=0");
      res.writeHead(302, { Location: "/login" }); return res.end();
    }

    if (!role) {
      if (p.startsWith("/api/") || p.startsWith("/_blob/")) return send(res, 401, { error: "login required" });
      res.writeHead(302, { Location: "/login" }); return res.end();
    }

    if (p === "/api/me") return send(res, 200, { role, canEdit: role === "admin", hasAdmin: !!ADMIN_PASSWORD });

    if (p === "/api/stream") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
      res.write("retry: 3000\n\n");
      COLLECTIONS.forEach((c) => res.write("data: " + JSON.stringify({ col: c, docs: db[c] }) + "\n\n"));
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
        db[col][id] = req.method === "PATCH" ? Object.assign({}, db[col][id] || {}, data) : data;
      } else if (req.method === "DELETE") delete db[col][id];
      else return send(res, 405, { error: "method" });
      persist(); broadcast(col);
      return send(res, 200, { ok: true, id });
    }

    if (p === "/api/upload" && req.method === "POST") {
      if (role !== "admin") return send(res, 403, { error: "permission-denied" });
      const buf = await readBody(req, 15e6);
      const id = newId();
      const type = String(req.headers["content-type"] || "application/octet-stream").slice(0, 100);
      fs.writeFileSync(path.join(BLOB_DIR, id), buf);
      fs.writeFileSync(path.join(BLOB_DIR, id + ".type"), type);
      return send(res, 200, { id });
    }
    if (p.startsWith("/_blob/")) {
      const id = p.slice(7);
      if (!/^[a-z0-9]{1,40}$/.test(id) || !fs.existsSync(path.join(BLOB_DIR, id))) return send(res, 404, "not found", "text/plain");
      const type = fs.existsSync(path.join(BLOB_DIR, id + ".type")) ? fs.readFileSync(path.join(BLOB_DIR, id + ".type"), "utf8") : "application/octet-stream";
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "private, max-age=86400" });
      return fs.createReadStream(path.join(BLOB_DIR, id)).pipe(res);
    }

    if (p === "/api/export" && role === "admin") {
      res.setHeader("Content-Disposition", "attachment; filename=road-costing-backup.json");
      return send(res, 200, JSON.stringify(db, null, 1));
    }

    // static
    let file = path.normalize(path.join(PUB, p === "/" ? "index.html" : p));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUB, "index.html");
    return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || "application/octet-stream");
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e.message || e) });
  }
}).listen(PORT, () => {
  console.log("Road Costing running on port " + PORT + " · data in " + DATA_DIR);
  if (!ADMIN_PASSWORD) console.warn("WARNING: ADMIN_PASSWORD is not set — nobody can edit. Set it in Railway Variables.");
});
