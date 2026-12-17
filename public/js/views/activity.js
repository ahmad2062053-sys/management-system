// Activity log (administrators only): who added, changed or deleted what, and when.
import { t } from "../i18n.js";
import * as store from "../store.js";
import { pageHead, btn, card, icon, avatar, badge, filters, empty, seg, toast, fail, confirmBox } from "../ui.js";
import { esc, fmtDate, iso, todayISO, addDays, hhmm, norm } from "../util.js";

const VERB = { create: ["actCreate", "good"], update: ["actUpdate", "info"], delete: ["actDelete", "bad"], restore: ["actRestore", "good"], login: ["actLogin", ""], password: ["actPassword", ""], export: ["actExport", ""], import: ["actImport", "warn"] };
const KINDS = () => [["create", t("actCreate")], ["update", t("actUpdate")], ["delete", t("actDelete")], ["login", t("actLogin")], ["other", t("other")]];

let cache = { rows: null, busy: false, err: "", at: 0 };
async function load(ctx) {
  if (cache.busy) return;
  cache.busy = true;
  try { cache.rows = await store.call("GET", "/api/audit?limit=2000"); cache.err = ""; cache.at = Date.now(); }
  catch (e) { cache.err = e.message || String(e); }
  cache.busy = false;
  ctx && ctx.rerender();
}

// recycle bin: records that were deleted, newest first; an administrator can bring one back
let bin = { rows: null, busy: false, err: "" };
async function loadBin(ctx) {
  if (bin.busy) return;
  bin.busy = true;
  try { bin.rows = await store.call("GET", "/api/trash"); bin.err = ""; }
  catch (e) { bin.err = e.message || String(e); }
  bin.busy = false;
  ctx && ctx.rerender();
}
function binView(ctx) {
  if (!bin.rows && !bin.err) { loadBin(ctx); return `<div class="loading" style="min-height:30vh"><div class="spinner"></div></div>`; }
  if (bin.err) return `<div class="callout">${icon("alert")}<div>${esc(bin.err)}</div></div>`;
  if (!bin.rows.length) return empty({ ic: "trash", title: t("binEmpty"), text: t("binEmptyText") });
  let html = "", lastDay = "";
  bin.rows.forEach((r, i) => {
    const d = new Date(r.t), day = iso(d), x = r.doc || {};
    if (day !== lastDay) { html += `<div class="act-day">${dayLabel(day)}</div>`; lastDay = day; }
    const when = [x.date ? `<span dir="ltr">${fmtDate(x.date)}</span>` : "", x.project && store.get("projects", x.project) ? esc(store.get("projects", x.project).name) : ""].filter(Boolean).join(" · ");
    html += `<div class="act">${avatar(r.u || "?", "sm")}<div class="act-b"><div class="act-t"><b>${esc(r.u || "—")}</b> ${badge(t("actDelete"), "bad")} ${colName(r.col)}${r.l ? ` <q dir="auto">${esc(r.l)}</q>` : ""}</div><div class="act-s"><span dir="ltr">${hhmm(d)}</span>${when ? " · " + when : ""}</div></div>${r.back ? badge(t("binBack"), "good") : `<button class="btn btn-sm" data-act="restore" data-i="${i}">${icon("refresh")}<span>${t("binRestore")}</span></button>`}</div>`;
  });
  return `<div class="hint mb">${t("binHint")}</div>` + card("", `<div>${html}</div>`, {});
}

const colName = (c) => (c ? t("c_" + c) : "");
function dayLabel(day) {
  const today = todayISO();
  if (day === today) return t("today");
  if (day === addDays(today, -1)) return t("yesterday");
  return `<span dir="ltr">${fmtDate(day)}</span>`;
}

export default {
  admin: true,
  title: () => t("activity"),
  nav: () => "activity",
  render(ctx) {
    const s = ctx.s;
    // a fresh copy each time the page is opened, then on demand
    const toggle = `<div class="mb">${seg([["log", t("activity")], ["bin", icon("trash") + " " + t("recycleBin")]], s.view || "log", "view")}</div>`;
    if (s.view === "bin") return pageHead(t("recycleBin"), { sub: t("binSub"), actions: btn(t("refresh"), { icon: "refresh", act: "reloadBin" }) }) + toggle + binView(ctx);
    if (!cache.rows && !cache.err) { load(ctx); return pageHead(t("activity"), { sub: t("activitySub") }) + toggle + `<div class="loading" style="min-height:30vh"><div class="spinner"></div></div>`; }
    if (!s.opened) { s.opened = true; if (Date.now() - cache.at > 5000) load(ctx); }
    const head = pageHead(t("activity"), { sub: t("activitySub"), actions: btn(t("refresh"), { icon: "refresh", act: "reload" }) }) + toggle;
    if (cache.err) return head + `<div class="callout">${icon("alert")}<div>${esc(cache.err)}</div></div>`;
    const all = cache.rows || [];
    const people = Array.from(new Set(all.map((r) => r.u).filter(Boolean))).sort();
    const q = norm(s.q);
    const rows = all.filter((r) => {
      if (s.user && r.u !== s.user) return false;
      if (s.kind) { const k = ["create", "update", "delete", "login"].includes(r.a) ? r.a : "other"; if (k !== s.kind) return false; }
      if (q && !norm([r.u, r.l, colName(r.c)].join(" ")).includes(q)) return false;
      return true;
    });
    const bar = filters([
      { type: "search", k: "q", v: s.q, ph: t("activitySearch") },
      { type: "select", k: "user", label: t("user"), opts: people.map((p) => [p, p]), v: s.user },
      { type: "select", k: "kind", label: t("actionType"), opts: KINDS(), v: s.kind },
    ]);
    if (!rows.length) return head + bar + empty({ ic: "activity", title: all.length ? t("noMatches") : t("noActivity"), text: all.length ? "" : t("noActivityHelp") });
    const limit = s.limit || 200;
    let html = "", lastDay = "";
    rows.slice(0, limit).forEach((r) => {
      const d = new Date(r.t), day = iso(d);
      if (day !== lastDay) { html += `<div class="act-day">${dayLabel(day)}</div>`; lastDay = day; }
      const [vk, tone] = VERB[r.a] || ["actOther", ""];
      const what = [colName(r.c), r.l ? `<q dir="auto">${esc(r.l)}</q>` : ""].filter(Boolean).join(" ");
      html += `<div class="act">${avatar(r.u || "?", "sm")}<div class="act-b"><div class="act-t"><b>${esc(r.u || "—")}</b> ${badge(t(vk), tone)} ${what}</div><div class="act-s"><span dir="ltr">${hhmm(d)}</span></div></div></div>`;
    });
    const more = rows.length > limit ? `<div class="more"><button class="btn btn-ghost btn-sm" data-act="more">${t("showMore")} (${rows.length - limit})</button></div>` : "";
    return head + bar + card("", `<div>${html}</div>${more}`, {});
  },
  actions: {
    reload: (d, ctx) => load(ctx),
    reloadBin: (d, ctx) => { bin.rows = null; loadBin(ctx); },
    view: (d, ctx) => { ctx.s.view = d.v; if (d.v === "bin") bin.rows = null; ctx.rerender(); },
    restore: async (d, ctx) => {
      const r = (bin.rows || [])[Number(d.i)];
      if (!r) return;
      if (!(await confirmBox(t("binRestoreQ"), { ok: t("binRestore"), danger: false, title: t("binRestore") }))) return;
      try { await store.call("POST", "/api/trash", { t: r.t, col: r.col, id: r.id }); toast(t("binRestored")); bin.rows = null; cache.at = 0; loadBin(ctx); }
      catch (e) { fail(e); }
    },
  },
};
