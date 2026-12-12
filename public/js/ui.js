// UI kit: buttons, cards, tables, dialogs, forms, filters, toasts, tooltips.
import { t } from "./i18n.js";
import { icon } from "./icons.js";
import { esc, fmtDate, parseDate, parseMoney, parseQty, num, $, $$, todayISO, nd, maskDate } from "./util.js";
import * as store from "./store.js";

export { icon };

// ---------- small pieces ----------
export function btn(label, o = {}) {
  const cls = ["btn", o.kind ? "btn-" + o.kind : "", o.sm ? "btn-sm" : "", !label ? "btn-icon" : "", o.cls || ""].join(" ");
  const data = Object.entries(o.data || {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join("");
  const tag = o.href ? "a" : "button";
  const href = o.href ? ` href="${esc(o.href)}"` : ` type="button"`;
  return `<${tag} class="${cls}"${href}${o.act ? ` data-act="${o.act}"` : ""}${data}${o.title || !label ? ` title="${esc(o.title || "")}" aria-label="${esc(o.title || "")}"` : ""}${o.disabled ? " disabled" : ""}>${o.icon ? icon(o.icon) : ""}${label ? `<span>${label}</span>` : ""}</${tag}>`;
}
export const badge = (text, tone = "") => `<span class="badge ${tone ? "b-" + tone : ""}">${text}</span>`;
export function status(tone, text) {
  const ic = { good: "ok", warn: "clock", bad: "alert", info: "clock" }[tone] || "ok";
  return `<span class="status s-${tone}">${icon(ic)}<span>${text}</span></span>`;
}
export function kpi({ label, value, sub, ic, tone, tip, href }) {
  const tag = href ? "a" : "div";
  return `<${tag} class="kpi${tone ? " k-" + tone : ""}"${href ? ` href="${href}"` : ""}${tip ? ` data-tip="${esc(tip)}"` : ""}>
    <div class="kpi-top"><span class="kpi-label">${label}</span>${ic ? `<span class="kpi-ic">${icon(ic)}</span>` : ""}</div>
    <div class="kpi-value">${value}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ""}</${tag}>`;
}
export function empty({ ic = "inbox", title, text, action }) {
  return `<div class="empty">${icon(ic)}<div class="empty-t">${title || t("nothingYet")}</div>${text ? `<div class="empty-x">${text}</div>` : ""}${action || ""}</div>`;
}
export function card(title, body, o = {}) {
  return `<section class="card ${o.cls || ""}">${title ? `<header class="card-h"><div><h3>${title}</h3>${o.sub ? `<div class="card-sub">${o.sub}</div>` : ""}</div>${o.actions ? `<div class="card-a">${o.actions}</div>` : ""}</header>` : ""}<div class="card-b${o.flush ? " flush" : ""}">${body}</div></section>`;
}
export function pageHead(title, o = {}) {
  return `<div class="page-h"><div class="page-ht">${o.back ? `<a class="back" href="${o.back}">${icon("prev", "flip")}</a>` : ""}<div><h1>${title}</h1>${o.sub ? `<div class="page-sub">${o.sub}</div>` : ""}</div></div>${o.actions ? `<div class="page-a">${o.actions}</div>` : ""}</div>`;
}
export function tabs(items, active) {
  return `<nav class="tabs" role="tablist">${items.map((x) => `<a role="tab" class="tab${x.key === active ? " on" : ""}" href="${x.href}"${x.key === active ? ' aria-selected="true"' : ""}>${x.ic ? icon(x.ic) : ""}<span>${x.label}</span>${x.count != null ? `<em>${x.count}</em>` : ""}</a>`).join("")}</nav>`;
}
export function seg(items, active, act) {
  return `<div class="seg">${items.map(([k, l]) => `<button type="button" class="${k === active ? "on" : ""}" data-act="${act}" data-v="${esc(k)}">${l}</button>`).join("")}</div>`;
}
export function progress(p, tone, label) {
  const w = Math.max(0, Math.min(100, Math.round((p || 0) * 100)));
  return `<div class="prog${tone ? " p-" + tone : ""}"${label ? ` data-tip="${esc(label)}"` : ""}><i style="width:${w}%"></i></div>`;
}
export function kv(rows) {
  return `<dl class="kv">${rows.filter((r) => r && r[1] !== "" && r[1] != null).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
}
export const photo = (id, cls = "") => (id ? `<img class="thumb ${cls}" src="/_blob/${esc(id)}" alt="" loading="lazy" data-act="viewPhoto" data-id="${esc(id)}">` : "");

// ---------- table ----------
// cols: [{label, get: row => html, cls: "num"|"", foot: html}]
export function table({ cols, rows, act, empty: emp, foot, limit, moreAct = "more", cls = "" }) {
  if (!rows.length) return emp || empty({});
  const shown = limit ? rows.slice(0, limit) : rows;
  const head = `<thead><tr>${cols.map((c) => `<th class="${c.cls || ""}">${c.label}</th>`).join("")}</tr></thead>`;
  const body = shown.map((r) => `<tr${act ? ` class="click" data-act="${act}" data-id="${esc(r.id)}"` : ""}>${cols.map((c) => `<td class="${c.cls || ""}" data-l="${esc(stripTags(c.label))}">${c.get(r)}</td>`).join("")}</tr>`).join("");
  const tf = foot ? `<tfoot><tr>${cols.map((c, i) => `<td class="${c.cls || ""}" data-l="${esc(stripTags(c.label))}">${foot[i] == null ? "" : foot[i]}</td>`).join("")}</tr></tfoot>` : "";
  const more = limit && rows.length > limit ? `<div class="more"><button class="btn btn-ghost btn-sm" data-act="${moreAct}">${t("showMore")} (${num(rows.length - limit)})</button></div>` : "";
  return `<div class="tbl-wrap"><table class="tbl ${cls}">${head}<tbody>${body}</tbody>${tf}</table></div>${more}`;
}
const stripTags = (s) => String(s).replace(/<[^>]+>/g, "");

// ---------- toasts ----------
export function toast(msg, tone = "good") {
  const root = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast t-" + tone;
  el.innerHTML = icon(tone === "bad" ? "alert" : "ok") + `<span>${esc(msg)}</span>`;
  root.appendChild(el);
  setTimeout(() => el.classList.add("out"), 2600);
  setTimeout(() => el.remove(), 3000);
}
export function fail(e) {
  const m = e && e.status === 403 ? t("noPermission") : e && e.status === 401 ? t("loginNeeded") : (e && e.message) || String(e);
  toast(t("saveFailed") + " · " + m, "bad");
}

// ---------- modal ----------
let modalStack = [];
export function modal({ title, body, foot, wide, cls = "", onClose }) {
  const wrap = document.createElement("div");
  wrap.className = "modal-bg";
  wrap.innerHTML = `<div class="modal ${wide ? "wide" : ""} ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header class="modal-h"><h2>${title}</h2><button type="button" class="btn btn-icon btn-ghost" data-close title="${t("close")}" aria-label="${t("close")}">${icon("x")}</button></header>
    <div class="modal-b">${body}</div>${foot ? `<footer class="modal-f">${foot}</footer>` : ""}</div>`;
  $("#modals").appendChild(wrap);
  document.body.classList.add("noscroll");
  const close = () => {
    wrap.remove();
    modalStack = modalStack.filter((m) => m !== api);
    if (!modalStack.length) document.body.classList.remove("noscroll");
    onClose && onClose();
  };
  const api = { el: wrap, close };
  modalStack.push(api);
  wrap.addEventListener("click", (e) => {
    if (e.target === wrap || e.target.closest("[data-close]")) close();
  });
  requestAnimationFrame(() => wrap.classList.add("open"));
  return api;
}
export const modalOpen = () => modalStack.length > 0;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modalStack.length) modalStack[modalStack.length - 1].close();
});

export function confirmBox(msg, o = {}) {
  return new Promise((res) => {
    let done = false;
    const m = modal({
      title: o.title || t("areYouSure"),
      body: `<p class="confirm-msg">${esc(msg)}</p>`,
      foot: `<button type="button" class="btn btn-ghost" data-close>${t("cancel")}</button><button type="button" class="btn ${o.danger === false ? "btn-primary" : "btn-danger"}" data-ok>${o.ok || t("delete")}</button>`,
      cls: "small",
      onClose: () => { if (!done) res(false); },
    });
    $("[data-ok]", m.el).onclick = () => { done = true; m.close(); res(true); };
  });
}

export function viewPhoto(id) {
  modal({ title: t("photo"), body: `<img class="photo-big" src="/_blob/${esc(id)}" alt=""><div class="photo-a"><a class="btn btn-ghost btn-sm" href="/_blob/${esc(id)}" target="_blank" rel="noopener">${icon("eye")}<span>${t("openFull")}</span></a></div>`, wide: true });
}

// ---------- forms ----------
// field: {k, label, type, req, span, opts, ph, hint, show(vals), min, def}
// types: text, textarea, select, list (text + suggestions), money, qty, int, pct, date, check, photo, cur
function optHtml(opts, v) {
  return opts.map((o) => {
    const [val, lab] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(val)}"${String(val) === String(v == null ? "" : v) ? " selected" : ""}>${esc(lab)}</option>`;
  }).join("");
}
function fieldHtml(f, v, uidp) {
  const id = uidp + f.k;
  const req = f.req ? " required" : "";
  const lab = `<label for="${id}">${f.label}${f.req ? ' <b class="req">*</b>' : ""}</label>`;
  const hint = f.hint ? `<div class="hint">${f.hint}</div>` : "";
  let inp = "";
  const common = `id="${id}" data-k="${f.k}" data-type="${f.type || "text"}"${f.ro ? " readonly" : ""}`;
  switch (f.type) {
    case "textarea":
      inp = `<textarea class="in" ${common} rows="${f.rows || 3}" placeholder="${esc(f.ph || "")}">${esc(v)}</textarea>`; break;
    case "select": {
      const opts = typeof f.opts === "function" ? f.opts() : f.opts;
      inp = `<select class="in" ${common}${req}>${f.blank !== false ? `<option value="">${f.blank || "—"}</option>` : ""}${optHtml(opts, v)}</select>`; break;
    }
    case "cur":
      inp = `<select class="in" ${common}>${optHtml([["IQD", t("iqdLong")], ["USD", t("usdLong")]], v || "IQD")}</select>`; break;
    case "list": {
      const opts = typeof f.opts === "function" ? f.opts() : f.opts || [];
      inp = `<input class="in" ${common} list="${id}_l" value="${esc(v)}" autocomplete="off" placeholder="${esc(f.ph || "")}"${req}><datalist id="${id}_l">${opts.map((o) => `<option value="${esc(o)}">`).join("")}</datalist>`; break;
    }
    case "money":
      inp = `<input class="in num" ${common} inputmode="decimal" dir="ltr" value="${v === "" || v == null ? "" : num(v, 2)}" placeholder="${esc(f.ph || "0")}"${req}>`; break;
    case "qty": case "pct": case "int":
      inp = `<input class="in num" ${common} inputmode="decimal" dir="ltr" value="${v === "" || v == null ? "" : String(f.type === "qty" && f.comma ? String(v).replace(".", ",") : v)}" placeholder="${esc(f.ph || "0")}"${req}>`; break;
    case "date":
      inp = `<div class="datef"><input class="in" ${common} inputmode="numeric" dir="ltr" maxlength="10" placeholder="dd/mm/yyyy" value="${esc(fmtDate(v))}"${req}><button type="button" class="datebtn" tabindex="-1" aria-label="${t("pickDate")}">${icon("calendar")}</button><input type="date" class="datepick" tabindex="-1" aria-hidden="true"></div>`; break;
    case "check":
      return `<div class="fld chk ${f.span ? "span" + f.span : ""}"${f.show ? ` data-show="${f.k}"` : ""}><label class="switch"><input type="checkbox" ${common}${v ? " checked" : ""}><span class="sw"></span><span>${f.label}</span></label>${hint}</div>`;
    case "photo":
      inp = `<div class="photof"><input type="hidden" ${common} value="${esc(v || "")}"><div class="photof-prev">${v ? `<img src="/_blob/${esc(v)}" alt="">` : icon("image")}</div><div class="photof-a"><label class="btn btn-ghost btn-sm">${icon("upload")}<span>${t("choosePhoto")}</span><input type="file" accept="image/*,application/pdf" hidden data-photo="${f.k}"></label>${v ? `<button type="button" class="btn btn-ghost btn-sm" data-photo-clear="${f.k}">${icon("x")}<span>${t("remove")}</span></button>` : ""}</div></div>`; break;
    default:
      inp = `<input class="in" ${common} value="${esc(v)}" placeholder="${esc(f.ph || "")}"${f.ltr ? ' dir="ltr"' : ""}${req}${f.max ? ` maxlength="${f.max}"` : ""}>`;
  }
  return `<div class="fld ${f.span ? "span" + f.span : ""}"${f.show ? ` data-show="${f.k}"` : ""}>${lab}${inp}${hint}</div>`;
}

function readFields(root, fields) {
  const vals = {}, errs = [];
  fields.forEach((f) => {
    if (f.type === "section") return;
    const el = root.querySelector(`[data-k="${f.k}"]`);
    if (!el) return;
    let v = el.type === "checkbox" ? el.checked : el.value.trim();
    if (f.type === "money") v = v === "" ? "" : parseMoney(v);
    else if (f.type === "qty" || f.type === "pct" || f.type === "int") v = v === "" ? "" : parseQty(v);
    else if (f.type === "date") v = v === "" ? "" : parseDate(v);
    vals[f.k] = v;
  });
  fields.forEach((f) => {
    if (f.type === "section") return;
    const el = root.querySelector(`[data-k="${f.k}"]`);
    if (!el) return;
    const fld = el.closest(".fld");
    const visible = !f.show || f.show(vals);
    let bad = false;
    if (visible) {
      const v = vals[f.k];
      const raw = el.type === "checkbox" ? "x" : el.value.trim();
      if (f.req && (v === "" || v == null || (typeof v === "number" && isNaN(v)) || (f.type === "check" && !v))) bad = true;
      if (raw !== "" && typeof v === "number" && isNaN(v)) bad = true;
      if (f.type === "date" && raw !== "" && !v) bad = true;
    }
    fld && fld.classList.toggle("bad", bad);
    if (bad) errs.push(f.label);
    if (!visible) vals[f.k] = f.type === "check" ? false : "";
    if (typeof vals[f.k] === "number" && isNaN(vals[f.k])) vals[f.k] = "";
  });
  return { vals, errs };
}

function bindFormBehaviour(root, fields, onInput) {
  // date: auto slashes + calendar picker
  $$(".datef", root).forEach((w) => {
    const inp = w.querySelector(".in"), pick = w.querySelector(".datepick");
    inp.addEventListener("input", (e) => {
      inp.value = maskDate(inp.value, !!(e.inputType && e.inputType.startsWith("insert")));
    });
    w.querySelector(".datebtn").addEventListener("click", () => {
      pick.value = parseDate(inp.value) || todayISO();
      try { pick.showPicker(); } catch (e) { pick.click(); }
    });
    pick.addEventListener("change", () => { if (pick.value) { inp.value = fmtDate(pick.value); inp.dispatchEvent(new Event("input", { bubbles: true })); } });
  });
  // money: format on blur
  $$('[data-type="money"]', root).forEach((el) => el.addEventListener("blur", () => {
    const v = parseMoney(el.value); if (el.value.trim() !== "" && isFinite(v)) el.value = num(v, 2);
  }));
  // photos
  root.addEventListener("change", async (e) => {
    const f = e.target.closest("[data-photo]");
    if (!f || !f.files[0]) return;
    const k = f.dataset.photo, box = f.closest(".photof");
    box.classList.add("busy");
    try {
      const id = await store.upload(f.files[0]);
      box.querySelector(`[data-k="${k}"]`).value = id;
      box.querySelector(".photof-prev").innerHTML = `<img src="/_blob/${esc(id)}" alt="">`;
    } catch (err) { fail(err); }
    box.classList.remove("busy");
  });
  root.addEventListener("click", (e) => {
    const c = e.target.closest("[data-photo-clear]");
    if (!c) return;
    const box = c.closest(".photof");
    box.querySelector(`[data-k="${c.dataset.photoClear}"]`).value = "";
    box.querySelector(".photof-prev").innerHTML = icon("image");
    c.remove();
  });
  const refresh = (e) => {
    let { vals } = readFieldsLoose(root, fields);
    if (onInput && onInput(vals, root, e && e.target && e.target.dataset ? e.target.dataset.k : null) === true) vals = readFieldsLoose(root, fields).vals;
    fields.forEach((f) => {
      if (!f.show) return;
      const el = root.querySelector(`[data-show="${f.k}"]`);
      if (el) el.hidden = !f.show(vals);
    });
    return vals;
  };
  root.addEventListener("input", refresh);
  root.addEventListener("change", refresh);
  return refresh();
}
// Set a field's value from a form hook
export function setField(root, k, v, type) {
  const el = root.querySelector(`[data-k="${k}"]`);
  if (!el) return;
  if (el.type === "checkbox") el.checked = !!v;
  else el.value = type === "money" ? (v === "" || v == null ? "" : num(v, 2)) : type === "date" ? fmtDate(v) : v == null ? "" : v;
}
// Read values without marking errors (for live previews)
function readFieldsLoose(root, fields) {
  const vals = {};
  fields.forEach((f) => {
    const el = root.querySelector(`[data-k="${f.k}"]`);
    if (!el) return;
    let v = el.type === "checkbox" ? el.checked : el.value.trim();
    if (f.type === "money") v = v === "" ? "" : parseMoney(v);
    else if (f.type === "qty" || f.type === "pct" || f.type === "int") v = v === "" ? "" : parseQty(v);
    else if (f.type === "date") v = parseDate(v);
    if (typeof v === "number" && isNaN(v)) v = "";
    vals[f.k] = v;
  });
  return { vals };
}

export function formBody(fields, value, uidp = "f_") {
  return `<div class="form-grid">${fields.map((f) => f.type === "section" ? `<div class="form-sec span2">${f.label}</div>` : fieldHtml(f, value[f.k] != null ? value[f.k] : f.def != null ? (typeof f.def === "function" ? f.def() : f.def) : "", uidp)).join("")}</div>`;
}

// Open a form in a dialog. onSubmit(vals) may return a promise; return false to keep it open.
export function openForm({ title, fields, value = {}, onSubmit, onDelete, saveNew, preview, wide, submitLabel, note, onInput }) {
  const editable = store.canEdit();
  const body = (note ? `<div class="note">${note}</div>` : "") + `<form class="form" novalidate>${formBody(fields, value)}${preview ? `<div class="preview" data-preview></div>` : ""}<button type="submit" hidden></button></form>`;
  const foot = editable
    ? `${onDelete ? `<button type="button" class="btn btn-ghost btn-danger-text" data-del>${icon("trash")}<span>${t("delete")}</span></button>` : ""}<span class="grow"></span><button type="button" class="btn btn-ghost" data-close>${t("cancel")}</button>${saveNew ? `<button type="button" class="btn btn-ghost" data-savenew>${icon("plus")}<span>${t("saveAndNew")}</span></button>` : ""}<button type="button" class="btn btn-primary" data-save>${icon("check")}<span>${submitLabel || t("save")}</span></button>`
    : `<span class="grow"></span><span class="ro-note">${icon("lock")} ${t("viewOnly")}</span><button type="button" class="btn btn-ghost" data-close>${t("close")}</button>`;
  const m = modal({ title, body, foot, wide });
  const form = $("form", m.el);
  if (!editable) $$("input,select,textarea,button", form).forEach((x) => (x.disabled = true));
  const pv = $("[data-preview]", m.el);
  bindFormBehaviour(form, fields, (vals, root, key) => {
    let changed = false;
    if (onInput) changed = onInput(vals, root, key) === true;
    if (changed) vals = readFieldsLoose(root, fields).vals;
    if (preview) pv.innerHTML = preview(vals) || "";
    return changed;
  });
  if (window.matchMedia("(min-width: 900px)").matches) {
    const first = $("input.in:not([readonly]),select.in,textarea.in", form);
    first && setTimeout(() => first.focus(), 60);
  }
  let busy = false;
  const submit = async (again) => {
    if (busy) return;
    const { vals, errs } = readFields(form, fields);
    if (errs.length) { toast(t("checkFields") + ": " + errs.join("، "), "bad"); return; }
    busy = true;
    $$(".modal-f .btn", m.el).forEach((b) => (b.disabled = true));
    try {
      const r = await onSubmit(vals, again);
      if (r === false) return;
      toast(t("saved"));
      if (again && saveNew) {
        const next = saveNew(vals);
        m.close();
        openForm({ title, fields, value: next, onSubmit, onDelete: null, saveNew, preview, wide, submitLabel, note, onInput });
      } else m.close();
    } catch (e) { fail(e); }
    finally { busy = false; $$(".modal-f .btn", m.el).forEach((b) => (b.disabled = false)); }
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); submit(false); });
  const sv = $("[data-save]", m.el); sv && (sv.onclick = () => submit(false));
  const sn = $("[data-savenew]", m.el); sn && (sn.onclick = () => submit(true));
  const dl = $("[data-del]", m.el);
  dl && (dl.onclick = async () => {
    if (!(await confirmBox(t("deleteConfirm")))) return;
    try { await onDelete(); toast(t("deleted")); m.close(); } catch (e) { fail(e); }
  });
  return m;
}

// ---------- filter bar ----------
// items: {type:"search"|"select"|"date", k, label, opts, v, ph}
export function filters(items, extra = "") {
  return `<div class="filters">${items.map((f) => {
    if (f.type === "search") return `<div class="flt flt-search">${icon("search")}<input type="search" data-f="${f.k}" value="${esc(f.v || "")}" placeholder="${esc(f.ph || t("search"))}" id="flt_${f.k}"></div>`;
    if (f.type === "select") {
      const opts = typeof f.opts === "function" ? f.opts() : f.opts;
      return `<label class="flt"><span>${f.label}</span><select data-f="${f.k}" id="flt_${f.k}">${f.all !== false ? `<option value="">${f.all || t("all")}</option>` : ""}${optHtml(opts, f.v)}</select></label>`;
    }
    if (f.type === "date") return `<label class="flt flt-date"><span>${f.label}</span><input data-f="${f.k}" data-ftype="date" id="flt_${f.k}" value="${esc(fmtDate(f.v))}" placeholder="dd/mm/yyyy" inputmode="numeric" dir="ltr" maxlength="10"></label>`;
    return "";
  }).join("")}${extra}</div>`;
}
export function periodOpts() {
  return [["today", t("today")], ["week", t("last7")], ["month", t("thisMonth")], ["lastmonth", t("lastMonth")], ["quarter", t("last3m")], ["year", t("thisYear")], ["custom", t("customRange")]];
}

// ---------- tooltip ----------
let tipEl = null, tipTimer = null;
export function initTooltips() {
  tipEl = document.createElement("div");
  tipEl.className = "tip";
  tipEl.setAttribute("role", "tooltip");
  document.body.appendChild(tipEl);
  const show = (el, x, y) => {
    tipEl.innerHTML = el.dataset.tip.split("\n").map(esc).join("<br>");
    tipEl.classList.add("on");
    const r = tipEl.getBoundingClientRect();
    let left = x - r.width / 2, top = y - r.height - 14;
    if (top < 6) top = y + 18;
    left = Math.max(6, Math.min(window.innerWidth - r.width - 6, left));
    tipEl.style.transform = `translate(${left}px, ${top}px)`;
  };
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const el = e.target.closest && e.target.closest("[data-tip]");
    if (!el) { tipEl.classList.remove("on"); return; }
    show(el, e.clientX, e.clientY);
  });
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    const el = e.target.closest && e.target.closest("[data-tip]");
    clearTimeout(tipTimer);
    if (!el) { tipEl.classList.remove("on"); return; }
    show(el, e.clientX, e.clientY);
    tipTimer = setTimeout(() => tipEl.classList.remove("on"), 2500);
  });
  document.addEventListener("scroll", () => tipEl.classList.remove("on"), true);
}
