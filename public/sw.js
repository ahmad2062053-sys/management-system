// Service worker: makes the installed app open at once and work with a weak or no connection.
// The server fills in VERSION and SHELL (see server.js), so every deploy installs fresh app files.
// Live data (/api/*) never goes through the cache; the last data seen is kept by the page (store.js).
const VERSION = "__VERSION__";
const SHELL = __SHELL__;
const STATIC = "rc-static-" + VERSION;
const PHOTOS = "rc-photos";
const MAX_PHOTOS = 200;

const OFFLINE_PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#15181e"><title>Road Costing</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#15181e;color:#eef0f3;font:16px/1.7 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;text-align:center;padding:24px}
b{display:block;font-size:19px;margin:16px 0 4px}p{margin:2px 0;color:#a9b0bc}button{margin-top:22px;font:inherit;font-weight:700;border:0;border-radius:12px;padding:12px 28px;background:#f5b400;color:#15181e}
</style></head><body><div><svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#f5b400" stroke-width="2" stroke-linecap="round"><path d="M4 22 9 2M20 22 15 2"/><path d="M12 3v3M12 10v3M12 17v3"/></svg>
<b dir="rtl">ئینتەرنێت نییە</b><p dir="rtl">لا يوجد اتصال بالإنترنت</p><p>No internet connection</p>
<button onclick="location.reload()">↻</button></div><script>addEventListener("online",()=>location.reload())</script></body></html>`;

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(STATIC);
    // app files need a signed-in cookie: anything that answers with the login page instead is skipped
    await Promise.all(SHELL.map(async (u) => {
      try {
        const r = await fetch(u, { cache: "no-cache", credentials: "same-origin", redirect: "manual" });
        if (r.ok && !r.redirected) await c.put(u, r);
      } catch (err) { /* offline while installing: filled in later */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    // take over open pages first, so no request can still reach the old worker and re-open its cache
    await self.clients.claim();
    for (const k of await caches.keys()) if (k !== STATIC && k !== PHOTOS) await caches.delete(k);
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p.startsWith("/api/") || p === "/sw.js" || p === "/healthz") return;
  if (req.mode === "navigate") return e.respondWith(page(e, p === "/login" ? "/login" : "/"));
  if (p.startsWith("/_blob/")) return e.respondWith(photo(req));
  e.respondWith(asset(req, url));
});

function good(r) { return r && r.ok && r.type === "basic" && !r.redirected; }

// pages: the app page opens from the cache at once and is refreshed in the background;
// the sign-in page always asks the server first
async function page(e, key) {
  const c = await caches.open(STATIC);
  const net = fetch(e.request).then(async (r) => { if (good(r)) await c.put(key, r.clone()); return r; });
  if (key === "/") {
    const hit = await c.match("/");
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  }
  try { return await net; }
  catch (err) {
    return (await c.match(key)) || (await c.match("/login")) || new Response(OFFLINE_PAGE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}

// app files, fonts, icons: from this version's cache, else from the network (and kept)
async function asset(req, url) {
  const c = await caches.open(STATIC);
  const hit = await c.match(url.pathname);
  if (hit) return hit;
  const r = await fetch(req);
  if (good(r) && !url.search) c.put(url.pathname, r.clone());
  return r;
}

// photos and receipts never change once uploaded: keep the most recent ones for offline viewing
async function photo(req) {
  const c = await caches.open(PHOTOS);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (good(r)) {
    await c.put(req, r.clone());
    const keys = await c.keys();
    for (let i = 0; i < keys.length - MAX_PHOTOS; i++) await c.delete(keys[i]);
  }
  return r;
}

self.addEventListener("message", (e) => {
  if (e.data === "skip-waiting") self.skipWaiting();
});
