// App shell: navigation, routing, rendering, global actions.
import { t, setLang, lang, applyLang, LANGS } from "./i18n.js";
import * as store from "./store.js";
import { icon, initTooltips, viewPhoto, modal } from "./ui.js";
import { $, $$, debounce, parseDate, esc, nd, fmtDate, maskDate } from "./util.js";
import * as P from "./parts.js";
import { closeReport } from "./print.js";

import dashboard from "./views/dashboard.js";
import projects from "./views/projects.js";
import project from "./views/project.js";
import loads from "./views/loads.js";
import daily from "./views/daily.js";
import drivers from "./views/drivers.js";
import staff from "./views/staff.js";
import equipment from "./views/equipment.js";
import expenses from "./views/expenses.js";
import suppliers from "./views/suppliers.js";
import invoices from "./views/invoices.js";
import reports from "./views/reports.js";
import settings from "./views/settings.js";

const VIEWS = { dashboard, projects, project, loads, daily, drivers, driver: drivers, staff, equipment, expenses, suppliers, supplier: suppliers, invoices, reports, settings };

const NAV = [
  ["navOverview", [["dashboard", "dashboard", "#/"]]],
  ["navProjects", [["projects", "road", "#/projects"], ["invoices", "invoice", "#/invoices"]]],
  ["navSite", [["daily", "daily", "#/daily"], ["loads", "truck", "#/loads"], ["equipment", "equipment", "#/equipment"]]],
  ["navPeople", [["staff", "users", "#/staff"], ["drivers", "driver", "#/drivers"]]],
  ["navFinance", [["expenses", "receipt", "#/expenses"], ["suppliers", "supplier", "#/suppliers"], ["reports", "reports", "#/reports"]]],
  ["navSystem", [["settings", "settings", "#/settings"]]],
];
const TABBAR = [["dashboard", "dashboard", "#/"], ["projects", "road", "#/projects"], ["loads", "truck", "#/loads"], ["staff", "users", "#/staff"]];

const states = {};
let route = { name: "dashboard", p: [] };

function parseRoute() {
  const h = decodeURIComponent((location.hash || "#/").slice(1)).replace(/^\/+/, "");
  const parts = h.split("/").filter(Boolean);
  const name = parts[0] && VIEWS[parts[0]] ? parts[0] : "dashboard";
  return { name, p: parts.slice(1) };
}
function ctxFor(r) {
  const key = r.name + (r.name === "project" || r.name === "driver" || r.name === "supplier" ? ":" + (r.p[0] || "") : "");
  const s = (states[key] = states[key] || {});
  return { name: r.name, p: r.p, s, rerender: schedule, go: (h) => (location.hash = h) };
}

// ---------- theme ----------
function theme() {
  let th = "";
  try { th = localStorage.getItem("rc.theme") || ""; } catch (e) {}
  if (!th) th = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  return th;
}
function applyTheme() { document.documentElement.dataset.theme = theme(); }

// ---------- shell ----------
function shell() {
  const me = store.meInfo();
  const s = store.settings();
  $("#app").innerHTML = `
  <div class="shell">
    <aside class="side" aria-label="${t("menu")}">
      <a class="brand" href="#/">
        <div class="brand-mark">${s.logoId ? `<img src="/_blob/${esc(s.logoId)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:10px">` : icon("road")}</div>
        <div><div class="brand-name">${esc(s.company || t("appName"))}</div><div class="brand-sub">${t("appTagline")}</div></div>
      </a>
      <nav class="nav">${NAV.map(([g, items]) => `<div class="nav-g">${t(g)}</div>${items.map(([k, ic, href]) => `<a href="${href}" data-nav="${k}">${icon(ic)}<span>${t(k)}</span></a>`).join("")}`).join("")}</nav>
      <div class="side-foot">
        <div class="side-row">${LANGS.map(([k, l]) => `<button class="side-btn${lang() === k ? " on" : ""}" data-act="lang" data-v="${k}">${l}</button>`).join("")}</div>
        <div class="side-row">
          <button class="side-btn" data-act="theme">${icon(theme() === "dark" ? "sun" : "moon")}<span>${t(theme() === "dark" ? "lightMode" : "darkMode")}</span></button>
          ${me.canEdit ? `<a class="side-btn" href="/api/logout">${icon("logout")}<span>${t("logout")}</span></a>` : `<a class="side-btn" href="/login">${icon("login")}<span>${t("login")}</span></a>`}
        </div>
        <div class="who"><div class="who-av">${icon(me.canEdit ? "user" : "eye")}</div><div><b>${t(me.canEdit ? "roleAdmin" : "roleViewer")}</b><span>${t(me.canEdit ? "roleAdminSub" : "roleViewerSub")}</span></div></div>
      </div>
    </aside>
    <div class="scrim" data-act="menu"></div>
    <div class="main">
      <header class="top">
        <button class="btn btn-ghost btn-icon top-menu" data-act="menu" aria-label="${t("menu")}">${icon("menu")}</button>
        <div class="crumbs" id="crumbs"></div>
        <div class="top-a">
          <span class="net" id="net"><i></i><span>${t("live")}</span></span>
          ${me.canEdit ? `<button class="btn btn-primary btn-sm" data-act="quick">${icon("plus")}<span>${t("quickAdd")}</span></button>` : `<span class="ro-pill">${icon("lock")}${t("viewOnly")}</span>`}
        </div>
      </header>
      <main class="view cardy-on" id="view"></main>
    </div>
    <nav class="tabbar">${TABBAR.map(([k, ic, href]) => `<a href="${href}" data-nav="${k}">${icon(ic)}<span>${t(k)}</span></a>`).join("")}<button data-act="menu">${icon("menu")}<span>${t("more")}</span></button></nav>
  </div>`;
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
  $$("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === navKey));
  // keep focus & caret while live data re-renders the page
  const ae = document.activeElement, fid = ae && ae.id && $("#view").contains(ae) ? ae.id : null;
  let sel = null;
  try { sel = fid ? [ae.selectionStart, ae.selectionEnd] : null; } catch (e) {}
  let html;
  try { html = v.render(ctx); }
  catch (e) { console.error(e); html = `<div class="callout">${icon("alert")}<div>${t("pageError")}<br><small dir="ltr">${esc(e.message)}</small></div></div>`; }
  $("#view").innerHTML = html;
  $("#crumbs").innerHTML = `<b>${v.title ? v.title(ctx) : t(route.name)}</b>`;
  document.title = (v.title ? v.title(ctx) : t(route.name)).replace(/<[^>]+>/g, "") + " · " + (store.settings().company || t("appName"));
  try { v.mount && v.mount($("#view"), ctx); } catch (e) { console.error(e); }
  if (fid) {
    const el = document.getElementById(fid);
    if (el) { el.focus(); try { sel && el.setSelectionRange(sel[0], sel[1]); } catch (e) {} }
  }
  netState();
}
function netState() {
  const n = $("#net");
  if (!n) return;
  const on = store.isOnline();
  n.classList.toggle("off", !on);
  n.querySelector("span").textContent = on ? t("live") : t("offline");
}
function onRoute() {
  route = parseRoute();
  document.body.classList.remove("menu");
  closeReport();
  render();
  window.scrollTo(0, 0);
}

// ---------- quick add ----------
function quickAdd() {
  const items = [
    ["truck", "addLoad", () => P.loadForm()], ["daily", "addDaily", () => P.dailyForm()], ["receipt", "addExpense", () => P.expenseForm()],
    ["wallet", "payDriver", () => P.driverPayForm()], ["equipment", "addUsage", () => P.equseForm()], ["invoice", "newCert", () => P.invoiceForm()],
    ["inbox", "newReceipt", () => P.receiptForm()], ["road", "newProject", () => P.projectForm()],
  ];
  const m = modal({
    title: t("quickAdd"),
    body: `<div class="quick">${items.map(([ic, k], i) => `<button type="button" class="quick-b" data-q="${i}">${icon(ic)}<span>${t(k)}</span></button>`).join("")}</div>`,
  });
  m.el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-q]");
    if (!b) return;
    m.close();
    items[+b.dataset.q][2]();
  });
}

// ---------- events ----------
function bind() {
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el || el.closest("#modals") || el.closest("#print-root")) return;
    const act = el.dataset.act;
    const v = VIEWS[route.name], ctx = ctxFor(route);
    if (v.actions && v.actions[act]) { e.preventDefault(); v.actions[act](el.dataset, ctx, el, e); return; }
    switch (act) {
      case "menu": document.body.classList.toggle("menu"); break;
      case "lang": setLang(el.dataset.v); shell(); render(); break;
      case "theme": try { localStorage.setItem("rc.theme", theme() === "dark" ? "light" : "dark"); } catch (x) {} applyTheme(); shell(); render(); break;
      case "more": { const fs = v.fstate ? v.fstate(ctx) : ctx.s; fs.limit = (fs.limit || 100) + 200; render(); break; }
      case "viewPhoto": viewPhoto(el.dataset.id); break;
      case "quick": quickAdd(); break;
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
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("menu") && !document.querySelector("#modals .modal-bg")) document.body.classList.remove("menu"); });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { applyTheme(); });
}

// ---------- boot ----------
async function boot() {
  applyLang();
  applyTheme();
  $("#app").innerHTML = `<div class="loading"><div class="spinner"></div><div>${t("loading")}</div></div>`;
  try { await store.init(); }
  catch (e) {
    if (String(e.message) !== "login") $("#app").innerHTML = `<div class="loading">${icon("offline")}<div>${t("loadFailed")}</div><button class="btn" onclick="location.reload()">${t("retry")}</button></div>`;
    return;
  }
  shell();
  initTooltips();
  bind();
  let lastCompany = store.settings().company + "|" + store.settings().logoId;
  store.onChange((cols) => {
    if (cols.includes("settings") || cols.includes("*")) {
      const now = store.settings().company + "|" + store.settings().logoId;
      if (now !== lastCompany) { lastCompany = now; shell(); }
    }
    if (cols.length === 1 && cols[0] === "_net") { netState(); return; }
    const v = VIEWS[route.name];
    if (v.sticky && v.sticky(ctxFor(route))) return;
    schedule();
  });
  onRoute();
}
boot();
