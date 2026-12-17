// App shell: navigation, top bar (search, alerts, language, theme), user menu, routing, global actions.
import { t, setLang, lang, applyLang, LANGS } from "./i18n.js";
import * as store from "./store.js";
import * as C from "./calc.js";
import { icon, initTooltips, viewPhoto, modal, popover, closePop, avatar, setPageIcon } from "./ui.js";
import { $, $$, debounce, parseDate, esc, nd, fmtDate, maskDate, fmtWhen } from "./util.js";
import * as P from "./parts.js";
import { closeReport } from "./print.js";
import * as pwa from "./pwa.js";

import dashboard, { alerts as getAlerts } from "./views/dashboard.js";
import projects from "./views/projects.js";
import project from "./views/project.js";
import loads from "./views/loads.js";
import daily from "./views/daily.js";
import prime from "./views/prime.js";
import paving from "./views/paving.js";
import drivers from "./views/drivers.js";
import staff from "./views/staff.js";
import equipment from "./views/equipment.js";
import expenses from "./views/expenses.js";
import suppliers from "./views/suppliers.js";
import invoices from "./views/invoices.js";
import reports from "./views/reports.js";
import settings from "./views/settings.js";
import users, { roleLabel } from "./views/users.js";
import activity from "./views/activity.js";

const VIEWS = { dashboard, projects, project, loads, daily, prime, paving, drivers, driver: drivers, staff, equipment, expenses, suppliers, supplier: suppliers, invoices, reports, settings, users, activity };

// [group, [[route, icon, href, adminOnly, ticketsOnly]]]
const NAV = [
  ["navOverview", [["dashboard", "dashboard", "#/"]]],
  ["navProjects", [["projects", "road", "#/projects"], ["invoices", "invoice", "#/invoices"]]],
  ["navSite", [["daily", "daily", "#/daily"], ["prime", "spray", "#/prime"], ["paving", "roller", "#/paving"], ["loads", "truck", "#/loads", false, true], ["equipment", "equipment", "#/equipment"]]],
  ["navPeople", [["staff", "users", "#/staff"], ["drivers", "driver", "#/drivers", false, true]]],
  ["navFinance", [["expenses", "receipt", "#/expenses"], ["suppliers", "supplier", "#/suppliers"], ["reports", "reports", "#/reports"]]],
  ["navSystem", [["settings", "settings", "#/settings"], ["users", "shield", "#/users", true], ["activity", "activity", "#/activity", true]]],
];
// [route, icon, href, short label for the phone tab bar]
const TABBAR = [["dashboard", "dashboard", "#/"], ["projects", "road", "#/projects"], ["loads", "truck", "#/loads"], ["staff", "users", "#/staff", "staffTab"]];
const NAV_IC = Object.fromEntries(NAV.flatMap(([, items]) => items.map(([k, ic]) => [k, ic])));
const navOn = (x, admin) => (!x[3] || admin) && (!x[4] || store.tickets());
const tabbar = () => TABBAR.map((x) => (x[0] === "loads" && !store.tickets() ? ["daily", "daily", "#/daily", "dailyTab"] : x));
// [icon, label, open, "t": only with truck loads by ticket, "d": only without]
const QUICK_ALL = [
  ["clipboard", "siteReport", () => import("./siteday.js").then((m) => m.siteDayForm())],
  ["daily", "addDaily", () => P.dailyForm()], ["spray", "addPrime", () => P.primeForm()], ["roller", "addPaving", () => P.pavingForm()], ["truck", "addLoad", () => P.loadForm(), "t"], ["receipt", "addExpense", () => P.expenseForm()], ["meal", "addMeal", () => P.mealForm()],
  ["wallet", "payMasul", () => P.masulPayForm(), "d"], ["wallet", "payDriver", () => P.driverPayForm(), "t"], ["equipment", "addUsage", () => P.equseForm()], ["invoice", "newCert", () => P.invoiceForm()],
  ["inbox", "newReceipt", () => P.receiptForm()], ["road", "newProject", () => P.projectForm()],
];
const quickList = () => QUICK_ALL.filter((x) => !x[3] || (x[3] === "t") === store.tickets());

const states = {};
let route = { name: "dashboard", p: [] };
const go = (h) => { location.hash = h; };

function parseRoute() {
  const h = decodeURIComponent((location.hash || "#/").slice(1)).replace(/^\/+/, "");
  const parts = h.split("/").filter(Boolean);
  const name = parts[0] && VIEWS[parts[0]] ? parts[0] : "dashboard";
  return { name, p: parts.slice(1) };
}
function ctxFor(r) {
  const key = r.name + (r.name === "project" || r.name === "driver" || r.name === "supplier" ? ":" + (r.p[0] || "") : "");
  const s = (states[key] = states[key] || {});
  return { name: r.name, p: r.p, s, rerender: schedule, go };
}

// ---------- theme & language ----------
function theme() {
  let th = "";
  try { th = localStorage.getItem("rc.theme") || ""; } catch (e) {}
  if (!th) th = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  return th;
}
function applyTheme() {
  document.documentElement.dataset.theme = theme();
  pwa.paintThemeColor();
}
function toggleTheme() {
  try { localStorage.setItem("rc.theme", theme() === "dark" ? "light" : "dark"); } catch (x) {}
  applyTheme(); shell(); render();
}
function switchLang(k) { setLang(k); shell(); render(); }

// ---------- shell ----------
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const ownAccount = (me) => me.id && me.id !== "owner" && me.id !== "viewer";

function shell() {
  const me = store.meInfo(), s = store.settings(), admin = store.isAdmin(), dark = theme() === "dark";
  const who = me.name || me.username || "";
  $("#app").innerHTML = `
  <div class="shell">
    <aside class="side" aria-label="${t("menu")}">
      <a class="brand" href="#/">
        <div class="brand-mark">${s.logoId ? `<img src="/_blob/${esc(s.logoId)}" alt="">` : icon("road")}</div>
        <div style="min-width:0"><div class="brand-name">${esc(s.company || t("appName"))}</div><div class="brand-sub">${t("appTagline")}</div></div>
      </a>
      <nav class="nav">${NAV.map(([g, items]) => {
        const its = items.filter((x) => navOn(x, admin));
        return its.length ? `<div class="nav-g">${t(g)}</div>${its.map(([k, ic, href]) => `<a href="${href}" data-nav="${k}">${icon(ic)}<span>${t(k)}</span></a>`).join("")}` : "";
      }).join("")}</nav>
      <div class="side-foot">
        <button type="button" class="ucard" data-act="userMenu" aria-haspopup="menu" aria-expanded="false">${avatar(who)}<div class="ucard-b"><b>${esc(who)}</b><span>${roleLabel(me)}</span></div>${icon("more")}</button>
      </div>
    </aside>
    <div class="scrim" data-act="menu"></div>
    <div class="main">
      <header class="top">
        <button type="button" class="ibtn top-menu" data-act="menu" aria-label="${t("menu")}">${icon("menu")}</button>
        <div class="crumbs" id="crumbs"></div>
        <div class="top-a">
          <button type="button" class="top-search" data-act="search" aria-label="${t("searchAll")}">${icon("search")}<span>${t("searchAll")}</span><kbd>${isMac ? "⌘ K" : "Ctrl K"}</kbd></button>
          <span class="net" id="net"><i></i><span>${t("live")}</span></span>
          <button type="button" class="ibtn" data-act="alerts" id="bell" aria-haspopup="menu" aria-expanded="false" title="${t("alerts")}" aria-label="${t("alerts")}">${icon("bell")}</button>
          <button type="button" class="ibtn lang-btn hide-m" data-act="langMenu" aria-haspopup="menu" aria-expanded="false" title="${t("language")}">${icon("globe")}<span>${LANGS.find((l) => l[0] === lang())[1]}</span></button>
          <button type="button" class="ibtn hide-m" data-act="theme" title="${t(dark ? "lightMode" : "darkMode")}" aria-label="${t(dark ? "lightMode" : "darkMode")}">${icon(dark ? "sun" : "moon")}</button>
          ${me.canEdit ? `<button type="button" class="btn btn-primary btn-sm" data-act="quick" title="${t("quickAdd")}">${icon("plus")}<span>${t("quickAdd")}</span></button>` : `<span class="ro-pill" title="${t("viewOnlyHelp")}">${icon("lock")}<span>${t("viewOnly")}</span></span>`}
        </div>
      </header>
      <div class="offbar" id="offbar" role="status" hidden></div>
      <main class="view cardy-on" id="view"></main>
    </div>
    <nav class="tabbar">${tabbar().map(([k, ic, href, short]) => `<a href="${href}" data-nav="${k}">${icon(ic)}<span>${t(short || k)}</span></a>`).join("")}<button type="button" data-act="menu">${icon("menu")}<span>${t("more")}</span></button></nav>
  </div>`;
  alertsDirty = true;
}

// ---------- render ----------
let pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; render(); });
}
function render() {
  if (!store.isReady()) return;
  const v = VIEWS[route.name];
  const ctx = ctxFor(route);
  const navKey = v.nav ? v.nav(ctx) : route.name;
  $$("[data-nav]").forEach((a) => { const on = a.dataset.nav === navKey; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
  // keep focus & caret while live data re-renders the page
  const ae = document.activeElement, fid = ae && ae.id && $("#view").contains(ae) ? ae.id : null;
  let sel = null;
  try { sel = fid ? [ae.selectionStart, ae.selectionEnd] : null; } catch (e) {}
  let html;
  setPageIcon(NAV_IC[navKey]);
  if (v.admin && !store.isAdmin()) html = `<div class="callout">${icon("lock")}<div>${t("adminOnlyPage")}</div></div>`;
  else {
    try { html = v.render(ctx); }
    catch (e) { console.error(e); html = `<div class="callout">${icon("alert")}<div>${t("pageError")}<br><small dir="ltr">${esc(e.message)}</small></div></div>`; }
  }
  $("#view").innerHTML = html;
  const title = v.title ? v.title(ctx) : t(route.name);
  $("#crumbs").innerHTML = `<b>${title}</b>`;
  document.title = String(title).replace(/<[^>]+>/g, "") + " · " + (store.settings().company || t("appName"));
  try { v.mount && v.mount($("#view"), ctx); } catch (e) { console.error(e); }
  if (fid) {
    const el = document.getElementById(fid);
    if (el) { el.focus(); try { sel && el.setSelectionRange(sel[0], sel[1]); } catch (e) {} }
  }
  netState();
  paintBell();
}
let offTimer = 0;
function netState() {
  const n = $("#net");
  if (!n) return;
  const on = store.isOnline(), wait = store.isConnecting();
  n.classList.toggle("off", !on && !wait);
  n.classList.toggle("wait", wait);
  n.title = on ? t("liveHelp") : wait ? t("connecting") : t("offlineHelp");
  n.querySelector("span").textContent = on ? t("live") : wait ? t("connecting") : t("offline");
  // a short drop (server restart, lift, tunnel) is not worth a banner: wait a few seconds
  const bar = $("#offbar");
  clearTimeout(offTimer);
  if (on) { bar.hidden = true; return; }
  offTimer = setTimeout(() => {
    if (store.isOnline()) return;
    const at = store.offlineSince();
    bar.innerHTML = `${icon("offline")}<span>${at ? t("offlineBar", { d: fmtWhen(at) }) : t("offlineHelp")}</span>`;
    bar.hidden = false;
  }, wait ? 6000 : 3000);
}
function onRoute() {
  route = parseRoute();
  document.body.classList.remove("menu");
  closeReport();
  render();
  window.scrollTo(0, 0);
  // a short fade-in when moving to another page (not on live updates)
  const vw = $("#view");
  vw.classList.remove("enter"); void vw.offsetWidth; vw.classList.add("enter");
  clearTimeout(onRoute.t); onRoute.t = setTimeout(() => vw.classList.remove("enter"), 450);
}

// ---------- alerts bell ----------
let alertsDirty = true, alertList = [];
function paintBell() {
  const b = $("#bell");
  if (!b) return;
  if (alertsDirty) {
    alertsDirty = false;
    try { alertList = getAlerts(); } catch (e) { console.error(e); alertList = []; }
  }
  const n = alertList.filter((a) => a[0] === "bad" || a[0] === "warn").length;
  b.innerHTML = icon("bell") + (n ? `<em class="cnt">${n > 9 ? "9+" : n}</em>` : "");
  b.title = n ? t("alertsCount", { n }) : t("alerts");
}
function openAlerts(btn) {
  paintBell();
  const list = alertList;
  const html = `<div class="pop-h"><div class="grow"><b>${t("alerts")}</b><span>${list.length ? t("nItems", { n: list.length }) : t("allGood")}</span></div></div>` +
    (list.length
      ? `<div class="pop-sep"></div><div class="list">${list.map(([tone, ic, text, href]) => `<a class="li" href="${href}" role="menuitem"><span class="li-ic ${tone}">${icon(ic)}</span><div class="li-b"><div class="li-t">${esc(text)}</div></div></a>`).join("")}</div>`
      : `<div class="pop-empty">${icon("ok")}${t("noAlerts")}</div>`);
  popover(btn, html, { cls: "alerts-pop" });
}

// ---------- user & language menus ----------
const mi = (k, ic, label, extra = "", cls = "") => `<button type="button" class="pop-i ${cls}" data-pi="${k}" role="menuitem">${ic ? icon(ic) : `<i class="ic" aria-hidden="true"></i>`}<span>${label}</span>${extra}</button>`;
const langItems = () => LANGS.map(([k, l]) => mi("lang:" + k, "", `<span lang="${k === "ku" ? "ckb" : k}">${l}</span>`, lang() === k ? icon("check", "chk-on") : "")).join("");
function menuAction(k) {
  if (k.startsWith("lang:")) return switchLang(k.slice(5));
  switch (k) {
    case "password": return P.passwordDialog();
    case "users": return go("#/users");
    case "activity": return go("#/activity");
    case "settings": return go("#/settings");
    case "theme": return toggleTheme();
    case "install": return pwa.install();
    case "logout": return store.logout();
  }
}
function openUserMenu(btn) {
  const me = store.meInfo(), admin = store.isAdmin(), dark = theme() === "dark", who = me.name || me.username;
  const html = `<div class="pop-h">${avatar(who, "lg")}<div style="min-width:0"><b>${esc(who)}</b><span><span dir="ltr">@${esc(me.username)}</span> · ${roleLabel(me)}</span></div></div><div class="pop-sep"></div>
    ${ownAccount(me) ? mi("password", "key", t("changePassword")) : ""}
    ${admin ? mi("users", "shield", t("users")) + mi("activity", "activity", t("activity")) : ""}
    ${mi("settings", "settings", t("settings"))}
    ${pwa.standalone() ? "" : mi("install", "install", t("installApp"))}
    <div class="pop-sep"></div><div class="pop-t">${t("language")}</div>${langItems()}
    ${mi("theme", dark ? "sun" : "moon", t(dark ? "lightMode" : "darkMode"))}
    <div class="pop-sep"></div>${mi("logout", "logout", t("logout"), "", "danger")}`;
  popover(btn, html, { up: true, matchWidth: true, onClick: menuAction });
}
function openLangMenu(btn) {
  popover(btn, `<div class="pop-t">${t("language")}</div>${langItems()}`, { onClick: menuAction });
}

// ---------- quick add ----------
function quickAdd() {
  const Q = quickList();
  const m = modal({
    title: t("quickAdd"),
    body: `<div class="quick">${Q.map(([ic, k], i) => `<button type="button" class="quick-b" data-q="${i}">${icon(ic)}<span>${t(k)}</span></button>`).join("")}</div>`,
  });
  m.el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-q]");
    if (!b) return;
    m.close();
    Q[+b.dataset.q][2]();
  });
}

// ---------- search everything (Ctrl/⌘ K) ----------
// Kurdish and Arabic keyboards write some letters differently (ي/ی, ك/ک, ە/ه …): fold them so either finds the other.
const FOLD = { "ي": "ی", "ى": "ی", "ێ": "ی", "ك": "ک", "ة": "ه", "ۀ": "ه", "ە": "ه", "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ؤ": "و", "ۆ": "و", "ڕ": "ر", "ڵ": "ل" };
const fold = (s) => nd(String(s || "")).toLowerCase().replace(/[ً-ٰٟـ‌‏‎]/g, "").replace(/[يىێكةۀەأإآٱؤۆڕڵ]/g, (c) => FOLD[c]);
const GROUPS = ["pages", "actions", "projects", "invoices", "drivers", "staff", "suppliers", "equipment"];
function buildIndex() {
  const out = [], admin = store.isAdmin(), me = store.meInfo(), dark = theme() === "dark";
  const add = (g, ic, title, sub, run, extra = "") => out.push({ g, ic, title: String(title || ""), sub: sub || "", run, k: fold([title, sub, extra].join(" ")), tk: fold(title) });
  NAV.forEach(([g, items]) => items.forEach((x) => { const [k, ic, href] = x; if (navOn(x, admin)) add("pages", ic, t(k), t(g), () => go(href), k); }));
  if (me.canEdit) quickList().forEach(([ic, k, fn]) => add("actions", ic, t(k), t("quickAdd"), fn));
  add("actions", dark ? "sun" : "moon", t(dark ? "lightMode" : "darkMode"), t("theme"), toggleTheme, "theme dark light");
  LANGS.forEach(([k, l]) => { if (k !== lang()) add("actions", "globe", l, t("language"), () => switchLang(k), "language " + k); });
  if (ownAccount(me)) add("actions", "key", t("changePassword"), t("account"), P.passwordDialog, "password");
  if (!pwa.standalone()) add("actions", "install", t("installApp"), t("account"), pwa.install, "install app home screen desktop iphone");
  add("actions", "logout", t("logout"), t("account"), () => store.logout(), "logout sign out");
  store.list("projects").slice().sort((a, b) => (C.isActive(b) - C.isActive(a)) || (b.updatedAt || 0) - (a.updatedAt || 0))
    .forEach((p) => add("projects", "road", p.name, [p.client, p.location].filter(Boolean).join(" · "), () => go("#/project/" + p.id), p.code || ""));
  store.list("invoices").slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
    .forEach((i) => add("invoices", "invoice", "#" + (i.no || "") + " · " + C.projectName(i.project), fmtDate(i.date), () => P.invoiceForm(store.get("invoices", i.id))));
  C.driverAccounts().forEach((a) => add("drivers", "driver", a.name, a.truck || "", () => go("#/driver/" + encodeURIComponent(a.name))));
  store.list("staff").forEach((s) => add("staff", "users", s.name, s.role || "", () => P.staffForm(store.get("staff", s.id))));
  store.list("suppliers").forEach((s) => add("suppliers", "supplier", s.name, s.phone || "", () => go("#/supplier/" + s.id)));
  store.list("equipment").forEach((e) => add("equipment", "equipment", e.name, e.plate || "", () => P.equipmentForm(store.get("equipment", e.id))));
  return out;
}
function hilite(text, q) {
  const s = String(text || "");
  const w = q.trim().split(/\s+/)[0];
  const i = w ? s.toLowerCase().indexOf(w.toLowerCase()) : -1;
  return i < 0 ? esc(s) : esc(s.slice(0, i)) + "<mark>" + esc(s.slice(i, i + w.length)) + "</mark>" + esc(s.slice(i + w.length));
}
function openSearch() {
  if (document.querySelector(".cmdk")) return;
  closePop();
  document.body.classList.remove("menu");
  const index = buildIndex();
  const m = modal({
    title: t("searchAll"), cls: "cmdk",
    body: `<div class="ck-in">${icon("search")}<input type="search" id="ck-q" placeholder="${esc(t("searchPh"))}" autocomplete="off" spellcheck="false" aria-label="${esc(t("searchAll"))}"><kbd>Esc</kbd></div>
      <div class="ck-res" id="ck-res" role="listbox"></div>
      <div class="ck-foot"><span><kbd>↑</kbd><kbd>↓</kbd>${t("ckMove")}</span><span><kbd>↵</kbd>${t("ckOpen")}</span><span><kbd>Esc</kbd>${t("close")}</span></div>`,
  });
  m.el.classList.add("cmdk-bg");
  const inp = $("#ck-q", m.el), res = $("#ck-res", m.el);
  let shown = [], sel = 0;
  const draw = () => {
    const q = inp.value;
    const toks = fold(q).split(/\s+/).filter(Boolean);
    let hits;
    if (!toks.length) hits = index.filter((x) => x.g === "pages" || (x.g === "actions" && x.ic !== "globe" && x.ic !== "logout" && x.ic !== "key") || x.g === "projects").filter((x, i, a) => x.g !== "projects" || a.filter((y) => y.g === "projects").indexOf(x) < 5);
    else {
      hits = index.filter((x) => toks.every((w) => x.k.includes(w)))
        .map((x) => ({ x, s: (x.tk.startsWith(toks[0]) ? 0 : x.tk.includes(toks[0]) ? 1 : 2) }))
        .sort((a, b) => GROUPS.indexOf(a.x.g) - GROUPS.indexOf(b.x.g) || a.s - b.s).map((h) => h.x);
      const per = {};
      hits = hits.filter((x) => (per[x.g] = (per[x.g] || 0) + 1) <= 8);
    }
    shown = hits.slice(0, 60);
    sel = 0;
    if (!shown.length) { res.innerHTML = `<div class="ck-none">${icon("search")}<div>${t("noMatchesFor", { q: esc(q) })}</div></div>`; return; }
    let html = "", g = "";
    shown.forEach((x, i) => {
      if (x.g !== g) { g = x.g; html += `<div class="ck-g">${t(g === "pages" ? "cmdPages" : g === "actions" ? "cmdActions" : g)}</div>`; }
      html += `<div class="ck-i${i === sel ? " on" : ""}" data-i="${i}" role="option"><span class="ck-ic">${icon(x.ic)}</span><div><b>${hilite(x.title, q)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</div>${icon("enter", "ck-go")}</div>`;
    });
    res.innerHTML = html;
  };
  const mark = (i) => {
    sel = Math.max(0, Math.min(shown.length - 1, i));
    $$(".ck-i", res).forEach((el) => el.classList.toggle("on", +el.dataset.i === sel));
    const el = res.querySelector(`.ck-i[data-i="${sel}"]`);
    el && el.scrollIntoView({ block: "nearest" });
  };
  const run = (i) => { const x = shown[i]; if (!x) return; m.close(); setTimeout(x.run, 0); };
  inp.addEventListener("input", draw);
  inp.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); mark(sel + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); mark(sel - 1); }
    else if (e.key === "Enter") { e.preventDefault(); run(sel); }
  });
  res.addEventListener("pointermove", (e) => { const it = e.target.closest(".ck-i"); if (it && +it.dataset.i !== sel) mark(+it.dataset.i); });
  res.addEventListener("click", (e) => { const it = e.target.closest(".ck-i"); if (it) run(+it.dataset.i); });
  draw();
  inp.focus(); // at once, so the first letters typed after Ctrl+K are not lost
}

// ---------- events ----------
function bind() {
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el || el.closest("#modals") || el.closest("#print-root") || el.closest(".pop")) return;
    const act = el.dataset.act;
    const v = VIEWS[route.name], ctx = ctxFor(route);
    if (v.actions && v.actions[act]) { e.preventDefault(); v.actions[act](el.dataset, ctx, el, e); return; }
    switch (act) {
      case "menu": closePop(); document.body.classList.toggle("menu"); break;
      case "lang": switchLang(el.dataset.v); break;
      case "theme": toggleTheme(); break;
      case "more": { const fs = v.fstate ? v.fstate(ctx) : ctx.s; fs.limit = (fs.limit || 100) + 200; render(); break; }
      case "viewPhoto": viewPhoto(el.dataset.id); break;
      case "quick": quickAdd(); break;
      case "search": openSearch(); break;
      case "alerts": openAlerts(el); break;
      case "userMenu": openUserMenu(el); break;
      case "langMenu": openLangMenu(el); break;
    }
  });
  const view = () => $("#view");
  const apply = (el) => {
    const ctx = ctxFor(route), view = VIEWS[route.name];
    const target = view.fstate ? view.fstate(ctx) : ctx.s;
    let v = el.type === "checkbox" ? el.checked : el.value;
    if (el.dataset.ftype === "date") {
      const d = parseDate(v);
      if (v && !d) return;
      v = d;
    }
    target[el.dataset.f] = v;
    target.limit = 0;
    render();
  };
  const typed = debounce(apply, 220);
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (!el.dataset || !el.dataset.f || !view().contains(el)) return;
    if (el.dataset.ftype === "date") {
      const x = maskDate(el.value, !!(e.inputType && e.inputType.startsWith("insert")));
      el.value = x;
      if (!x || parseDate(x)) typed(el);
      return;
    }
    if (el.tagName === "INPUT" && el.type !== "checkbox") typed(el);
  });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (!el.dataset || !el.dataset.f || !view().contains(el)) return;
    if (el.tagName === "SELECT" || el.type === "checkbox" || el.dataset.ftype === "date") apply(el);
  });
  window.addEventListener("hashchange", onRoute);
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "") || (e.target && e.target.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "k" || e.key === "K")) { e.preventDefault(); openSearch(); return; }
    if (e.key === "/" && !typing && !document.querySelector("#modals .modal-bg") && !document.body.classList.contains("previewing")) { e.preventDefault(); openSearch(); return; }
    if (e.key === "Escape" && document.body.classList.contains("menu") && !document.querySelector("#modals .modal-bg")) document.body.classList.remove("menu");
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { applyTheme(); });
}

// ---------- 3D: a card you can open leans a little under the pointer (mouse and pen only) ----------
function tilt() {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const SEL = "a.kpi, .pcard, .dproj-i";
  let cur = null, ev = null, raf = 0;
  const reset = (el) => { el.classList.remove("tilting"); el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); };
  document.addEventListener("pointermove", (e) => {
    const el = e.target.closest ? e.target.closest(SEL) : null;
    if (cur && cur !== el) { reset(cur); cur = null; }
    if (!el) return;
    cur = el; ev = e;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!cur || !ev || !cur.isConnected) return;
      const r = cur.getBoundingClientRect();
      const x = Math.max(-0.5, Math.min(0.5, (ev.clientX - r.left) / r.width - 0.5)), y = Math.max(-0.5, Math.min(0.5, (ev.clientY - r.top) / r.height - 0.5));
      cur.classList.add("tilting");
      cur.style.setProperty("--ry", (x * 7).toFixed(2) + "deg");
      cur.style.setProperty("--rx", (-y * 7).toFixed(2) + "deg");
    });
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { if (cur) { reset(cur); cur = null; } });
}

// ---------- boot ----------
async function boot() {
  applyLang();
  applyTheme();
  pwa.registerSW();
  $("#app").innerHTML = `<div class="loading"><div class="spinner"></div><div>${t("loading")}</div></div>`;
  try { await store.init(); }
  catch (e) {
    if (String(e.message) === "login") return;
    const noNet = navigator.onLine === false || e instanceof TypeError;
    $("#app").innerHTML = `<div class="loading">${icon("offline")}<div>${t(noNet ? "noConnection" : "loadFailed")}</div><button class="btn" onclick="location.reload()">${t("retry")}</button></div>`;
    window.addEventListener("online", () => location.reload(), { once: true });
    return;
  }
  shell();
  initTooltips();
  bind();
  tilt();
  const shellKey = () => [store.settings().company, store.settings().logoId, store.tickets()].join("|");
  let lastCompany = shellKey();
  store.onChange((cols) => {
    if (cols.includes("_me")) { shell(); render(); return; }
    if (cols.includes("settings") || cols.includes("*")) {
      const now = shellKey();
      if (now !== lastCompany) { lastCompany = now; shell(); }
    }
    if (cols.length === 1 && cols[0] === "_net") { netState(); return; }
    alertsDirty = true;
    const v = VIEWS[route.name];
    if (v.sticky && v.sticky(ctxFor(route))) { paintBell(); return; }
    schedule();
  });
  onRoute();
  pwa.maybeHint();
}
boot();
