// Data layer: live data from the server (Server-Sent Events) + save/delete calls.
import { uid } from "./util.js";

const data = {};
const cache = {};
const subs = new Set();
let me = { id: "", name: "", username: "", role: "viewer", canEdit: false, isAdmin: false };
let es = null, ready = false, online = false, readyResolve, meTimer = 0;
const readyP = new Promise((r) => (readyResolve = r));

export const DEFAULT_SETTINGS = {
  company: "", sigA: "", sigB: "", sigAT: "", sigBT: "", phone: "", address: "", logoId: "",
  usdRate: 1310, retention: 5, tax: 0, otStart: 16, otDiv: 8, overhead: 0,
};

function notify(cols) { subs.forEach((fn) => { try { fn(cols); } catch (e) { console.error(e); } }); }
export const onChange = (fn) => (subs.add(fn), () => subs.delete(fn));
export const isReady = () => ready;
export const isOnline = () => online;
export const whenReady = () => readyP;
export const role = () => me.role;
export const canEdit = () => !!me.canEdit;
export const isAdmin = () => !!me.isAdmin;
export const meInfo = () => me;

// Who am I? A 401 means the session ended (signed out, password changed, account disabled): go to the login page.
async function loadMe() {
  const r = await fetch("/api/me", { credentials: "same-origin", cache: "no-store" });
  if (r.status === 401) { location.href = "/login"; throw new Error("login"); }
  if (!r.ok) throw new Error("HTTP " + r.status);
  const next = await r.json();
  const changed = next.id !== me.id || next.role !== me.role || next.name !== me.name;
  me = next;
  return changed;
}
export async function init() {
  await loadMe();
  connect();
  return readyP;
}
export async function refreshMe() {
  try { if (await loadMe()) notify(["_me"]); } catch (e) { /* offline: keep the old one */ }
}

function connect() {
  if (es) es.close();
  es = new EventSource("/api/stream");
  es.onopen = () => { online = true; notify(["_net"]); };
  es.onerror = () => {
    online = false; notify(["_net"]);
    // the stream also drops when the session is ended on the server: check once, then let EventSource retry
    clearTimeout(meTimer);
    meTimer = setTimeout(refreshMe, 1500);
  };
  es.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === "snapshot") {
      Object.keys(data).forEach((k) => delete data[k]);
      Object.assign(data, m.data || {});
      Object.keys(cache).forEach((k) => delete cache[k]);
      online = true;
      if (!ready) { ready = true; readyResolve(); } else refreshMe();
      notify(["*"]);
      return;
    }
    if (!m.col) return;
    const col = (data[m.col] = data[m.col] || {});
    if (m.doc) col[m.id] = m.doc; else delete col[m.id];
    delete cache[m.col];
    notify([m.col]);
  };
}

// list("loads") -> array of docs with their id
export function list(col) {
  if (!cache[col]) cache[col] = Object.entries(data[col] || {}).map(([id, d]) => Object.assign({}, d, { id }));
  return cache[col];
}
export function get(col, id) {
  const d = data[col] && data[col][id];
  return d ? Object.assign({}, d, { id }) : null;
}
export function settings() {
  return Object.assign({}, DEFAULT_SETTINGS, get("settings", "main") || {});
}

export async function call(method, url, body) {
  const r = await fetch(url, {
    method, credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && !url.startsWith("/api/password")) { location.href = "/login"; }
  if (!r.ok) {
    const err = new Error(j.error || "HTTP " + r.status);
    err.status = r.status;
    err.code = j.error || "";
    throw err;
  }
  return j;
}
export async function logout() {
  try { await fetch("/api/logout", { method: "POST", credentials: "same-origin" }); } catch (e) {}
  if (es) es.close();
  location.href = "/login";
}

function local(col, id, doc) {
  const c = (data[col] = data[col] || {});
  const old = c[id];
  if (doc) c[id] = doc; else delete c[id];
  delete cache[col];
  notify([col]);
  return old;
}

// Save a whole document (create or replace). Returns the id.
export async function put(col, id, doc) {
  id = id || uid();
  const clean = Object.assign({}, doc);
  delete clean.id;
  const old = data[col] && data[col][id];
  if (!clean.createdAt) clean.createdAt = (old && old.createdAt) || Date.now();
  local(col, id, Object.assign({}, clean, { updatedAt: Date.now() }));
  try { await call("PUT", "/api/doc/" + col + "/" + encodeURIComponent(id), clean); }
  catch (e) { local(col, id, old); throw e; }
  return id;
}
export async function patch(col, id, part) {
  const old = data[col] && data[col][id];
  local(col, id, Object.assign({}, old || {}, part));
  try { await call("PATCH", "/api/doc/" + col + "/" + encodeURIComponent(id), part); }
  catch (e) { local(col, id, old); throw e; }
}
export async function del(col, id) {
  const old = local(col, id, null);
  try { await call("DELETE", "/api/doc/" + col + "/" + encodeURIComponent(id)); }
  catch (e) { local(col, id, old); throw e; }
}

// Upload a photo. Large photos are shrunk to 1600px JPEG first (saves mobile data).
export async function upload(file) {
  let body = file, type = file.type || "application/octet-stream";
  if (/^image\/(jpeg|png|webp)$/.test(type) && file.size > 400 * 1024) {
    try {
      const img = await createImageBitmap(file);
      const s = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      body = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
      type = "image/jpeg";
    } catch (e) { /* keep original */ }
  }
  const r = await fetch("/api/upload", { method: "POST", credentials: "same-origin", headers: { "Content-Type": type }, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "upload failed");
  return j.id;
}

export async function importBackup(obj) { return call("POST", "/api/import", obj); }
