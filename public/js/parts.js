// Shared forms and table columns used by several pages.
import { t } from "./i18n.js";
import * as store from "./store.js";
import * as C from "./calc.js";
import * as L from "./lists.js";
import { openForm, setField, badge, photo, icon, toast, card, progress } from "./ui.js";
import { esc, money, num, qty, fmtDate, todayISO, tonnes, sum, pct } from "./util.js";

const pv = (rows) => rows.map(([k, v, cls]) => `<div class="pv-row ${cls || ""}"><span>${k}</span><b>${v}</b></div>`).join("");
const keepOpt = (opts, v) => (v && !opts.some((o) => String(o[0]) === String(v)) ? opts.concat([[v, v]]) : opts);
const save = (col, id) => (vals) => store.put(col, id, Object.assign({}, id ? store.get(col, id) : {}, vals));
const remover = (col, id) => (id ? () => store.del(col, id) : null);

export const GOVS = ["Erbil", "Sulaymaniyah", "Duhok", "Halabja", "Kirkuk", "Nineveh", "Baghdad", "Basra", "Anbar", "Babil", "Karbala", "Najaf", "Diyala", "Saladin", "Wasit", "Maysan", "Dhi Qar", "Muthanna", "Qadisiyyah"];
export const govLabel = (g) => (GOVS.includes(g) ? t("gov_" + g) : g || "");

// ---------- projects ----------
export function projectForm(p = {}) {
  const id = p.id, s = store.settings();
  openForm({
    title: id ? t("editProject") : t("newProject"), wide: true,
    value: Object.assign({ cur: "IQD", unit: "m2", active: true, retention: s.retention, progSrc: "", inSub: true, inStab: true, inBinder: true }, p),
    fields: [
      { type: "section", label: t("secBasic") },
      { k: "name", label: t("projectName"), req: true },
      { k: "client", label: t("client"), ph: t("clientPh") },
      { k: "contractNo", label: t("contractNo") },
      { k: "gov", label: t("governorate"), type: "select", opts: GOVS.map((g) => [g, t("gov_" + g)]).concat(p.gov && !GOVS.includes(p.gov) ? [[p.gov, p.gov]] : []) },
      { k: "loc", label: t("location"), span: 2, ph: t("locationPh") },
      { type: "section", label: t("secScope"), hint: t("scopeHint") },
      { k: "inSub", label: t("layer_subbase"), type: "check" },
      { k: "inStab", label: t("layer_stab"), type: "check" },
      { k: "inBinder", label: t("layer_binder"), type: "check" },
      { type: "section", label: t("secContract") },
      { k: "unit", label: t("priceUnit"), type: "select", opts: L.projectUnitOpts(), blank: false },
      { k: "price", label: t("unitPrice"), type: "money", req: true },
      { k: "cur", label: t("currency"), type: "cur" },
      { k: "cqty", label: t("contractQty"), type: "qty", hint: t("contractQtyHint") },
      { k: "area", label: t("roadArea"), type: "qty" },
      { k: "length", label: t("roadLength"), type: "qty" },
      { k: "width", label: t("roadWidth"), type: "qty" },
      { k: "thick", label: t("asphaltThick"), type: "qty" },
      { k: "budget", label: t("budget"), type: "money", hint: t("budgetHint") },
      { k: "retention", label: t("retentionPct"), type: "pct" },
      { k: "progSrc", label: t("progSrc"), type: "select", opts: [["loads", t("progFromLoads")], ["manual", t("progManual")]], blank: t("progAuto"), span: 2 },
      { type: "section", label: t("secDates") },
      { k: "cdate", label: t("contractDate"), type: "date" },
      { k: "start", label: t("startDate"), type: "date" },
      { k: "deadline", label: t("deadline"), type: "date" },
      { k: "war", label: t("warranty"), ph: t("warrantyPh") },
      { type: "section", label: t("secOther") },
      { k: "photoId", label: t("contractPhoto"), type: "photo" },
      { k: "active", label: t("projectActive"), type: "check" },
      { k: "note", label: t("notes"), type: "textarea", span: 2 },
    ],
    preview: (v) => {
      const q = Number(v.cqty) || (v.unit === "m2" ? Number(v.area) || 0 : 0);
      return q && v.price ? pv([[t("contractValue"), money(q * v.price, v.cur), "total"]]) : "";
    },
    onSubmit: async (v) => {
      if (!v.inSub && !v.inStab && !v.inBinder) throw new Error(t("scopeNone"));
      const nid = await save("projects", id)(v);
      if (!id) location.hash = "#/project/" + nid;
    },
    onDelete: id ? async () => { await store.del("projects", id); location.hash = "#/projects"; } : null,
  });
}

// ---------- truck loads ----------
// Remember the last project used for a new load, so daily entry is faster.
const lastProject = () => { const id = localStorage.getItem("rc.lastProject"); const p = id && store.get("projects", id); return p && C.isActive(p) ? id : ""; };
export function loadForm(l = {}) {
  const id = l.id;
  openForm({
    title: id ? t("editLoad") : t("newLoad"),
    value: Object.assign({ date: todayISO(), unit: "tonne", project: id ? "" : lastProject() }, l),
    fields: [
      { k: "project", label: t("project"), type: "select", req: true, opts: C.projectOpts(true, l.project) },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "driver", label: t("driver"), type: "list", req: true, opts: C.driverNames },
      { k: "truck", label: t("truckNo"), ltr: true },
      { k: "material", label: t("material"), type: "select", opts: keepOpt(L.matOpts(), l.material) },
      { k: "unit", label: t("unit"), type: "select", opts: L.loadUnitOpts(), blank: false },
      { k: "qty", label: t("quantity"), type: "qty", req: true, comma: true, hint: t("qtyHint") },
      { k: "price", label: t("haulPrice"), type: "money", hint: t("haulPriceHint") },
      { k: "wasl", label: t("ticketNo"), ltr: true },
      { k: "note", label: t("note") },
    ],
    onInput: (v, root, key) => {
      if (key === "driver") { const tr = C.truckOf(v.driver); if (tr) { setField(root, "truck", tr); return true; } }
    },
    preview: (v) => (v.qty && v.price ? pv([[t("totalCost"), money(v.qty * v.price), "total"]]) : ""),
    onSubmit: (v) => { if (!id && v.project) localStorage.setItem("rc.lastProject", v.project); return save("loads", id)(v); },
    saveNew: (v) => ({ project: v.project, date: v.date, driver: v.driver, truck: v.truck, material: v.material, unit: v.unit, price: v.price }),
    onDelete: remover("loads", id),
  });
}
export function loadCols({ project = true, driver = true } = {}) {
  return [
    { label: t("date"), get: (l) => `<span class="nowrap" dir="ltr">${fmtDate(l.date)}</span>` },
    project && { label: t("project"), get: (l) => esc(C.projectName(l.project)) },
    driver && { label: t("driver"), get: (l) => `<div class="cell-2"><span class="t-main">${esc(l.driver)}</span><span class="t-sub" dir="ltr">${esc(l.truck || "")}</span></div>` },
    { label: t("material"), get: (l) => esc(L.matLabel(l.material)) },
    { label: t("ticketNo"), get: (l) => `<span dir="ltr">${esc(l.wasl || "")}</span>` },
    { label: t("quantity"), cls: "num", get: (l) => qty(l.qty, l.unit) + " " + L.loadUnit(l.unit) },
    { label: t("haulPrice"), cls: "num", get: (l) => (l.price ? num(l.price) : "—") },
    { label: t("total"), cls: "num", get: (l) => `<b>${num(C.loadCost(l))}</b>` },
  ].filter(Boolean);
}
export function loadTotals(rows) {
  const tn = sum(rows.filter((l) => l.unit !== "meter"), (l) => l.qty), mt = sum(rows.filter((l) => l.unit === "meter"), (l) => l.qty);
  return { n: rows.length, tn, mt, cost: sum(rows, C.loadCost), qtyText: [tn ? tonnes(tn) + " " + t("u_tonneShort") : "", mt ? num(mt, 2) + " " + t("u_meterShort") : ""].filter(Boolean).join(" + ") || "0" };
}

// ---------- daily log ----------
export function dailyForm(d = {}) {
  const id = d.id;
  const ms = store.list("masuls").map((m) => m.name).filter(Boolean).sort();
  const unitTxt = (u) => t(u === "meter" ? "u_meterShort" : "u_tonneShort");
  const qtyTxt = (v) => (v.unit === "meter" ? num(v.qty, 2) : tonnes(v.qty));
  openForm({
    title: id ? t("editDaily") : t("newDaily"),
    value: Object.assign({ date: todayISO(), unit: "tonne" }, d),
    fields: [
      { k: "project", label: t("project"), type: "select", req: true, opts: C.projectOpts(true, d.project) },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "masul", label: t("inCharge"), type: "select", req: true, opts: keepOpt(ms.map((x) => [x, x]), d.masul) },
      { k: "unit", label: t("unit"), type: "select", opts: L.loadUnitOpts(), blank: false },
      { k: "material", label: t("material"), type: "select", opts: keepOpt(L.matOpts(), d.material) },
      { k: "count", label: t("loadCount"), type: "int" },
      { k: "perLoad", label: t("perLoad"), type: "qty", hint: t("perLoadHint"), show: (v) => v.unit === "meter" },
      { k: "qty", label: t("quantity"), type: "qty", comma: true, hint: t("dailyQtyHint") },
      { k: "price", label: t("dailyPrice"), type: "money" },
      { k: "amount", label: t("dailyAmount"), type: "money", hint: t("dailyAmountHint") },
      { k: "workers", label: t("workersOnSite"), type: "int" },
      { k: "note", label: t("dailyNote"), type: "textarea", span: 2, ph: t("dailyNotePh") },
    ],
    onInput: (v, root, key) => {
      let changed = false;
      if (v.unit === "meter" && ["count", "perLoad", "unit"].includes(key) && v.count !== "" && v.perLoad !== "") {
        v.qty = Math.round(v.count * v.perLoad * 100) / 100; setField(root, "qty", v.qty, "qty"); changed = true;
      }
      if (["qty", "price", "count", "perLoad", "unit"].includes(key) && v.qty !== "" && v.price !== "") { setField(root, "amount", Math.round(v.qty * v.price), "money"); changed = true; }
      else if (key === "price" && v.price === "" && v.amount !== "") { setField(root, "amount", "", "money"); changed = true; }
      return changed;
    },
    preview: (v) => (v.qty ? pv([[t("quantity"), qtyTxt(v) + " " + unitTxt(v.unit)]].concat(v.price ? [[qtyTxt(v) + " " + unitTxt(v.unit) + " × " + num(v.price), money(v.amount !== "" ? v.amount : v.qty * v.price), "total"]] : [])) : ""),
    onSubmit: save("daily", id),
    saveNew: (v) => ({ project: v.project, date: v.date, masul: v.masul, material: v.material, unit: v.unit, perLoad: v.perLoad, price: v.price }),
    onDelete: remover("daily", id),
    note: !ms.length ? t("addInChargeFirst") : "",
  });
}
export function masulPayForm(p = {}) {
  const id = p.id;
  const ms = store.list("masuls").map((m) => m.name).filter(Boolean).sort();
  openForm({
    title: id ? t("editPayment") : t("payMasul"),
    value: Object.assign({ date: todayISO(), method: "cash" }, p),
    fields: [
      { k: "masul", label: t("inCharge"), type: "select", req: true, opts: keepOpt(ms.map((x) => [x, x]), p.masul) },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "amount", label: t("amountIQD"), type: "money", req: true },
      { k: "project", label: t("project"), type: "select", opts: C.projectOpts(false), blank: t("allProjects") },
      { k: "method", label: t("payMethod"), type: "select", opts: L.payMethodOpts(), blank: false },
      { k: "note", label: t("note") },
    ],
    preview: (v) => {
      if (!v.masul) return "";
      const a = C.masulAccounts().find((x) => x.name === v.masul);
      return a ? pv([[t("totalDue"), money(a.due)], [t("paid"), money(a.paid)], [t("remaining"), money(a.balance), "total"]]) : "";
    },
    onSubmit: save("masulpay", id),
    onDelete: remover("masulpay", id),
  });
}

// ---------- prime / tack coat ----------
const staffByName = (n) => { n = String(n || "").trim(); return n ? store.list("staff").find((x) => String(x.name || "").trim() === n) : null; };
const bitTxt = (x) => (x.bitT ? tonnes(x.bitT) + " " + t("u_tonneShort") : x.bit ? num(x.bit) + " " + t("litreShort") : "");
const kerTxt = (x) => (x.kerB ? num(x.kerB, 1) + " " + t("u_barrel") : x.ker ? num(x.ker) + " " + t("litreShort") : "");
export const coatBadge = (x) => badge(t("coat_" + C.coatOf(x)), C.coatOf(x) === "tack" ? "info" : "brand");
export const primeCols = ({ project = true } = {}) => [
  { label: t("date"), get: (x) => `<span class="nowrap" dir="ltr">${fmtDate(x.date)}</span>` },
  project ? { label: t("project"), get: (x) => `<div class="cell-2"><span class="t-main">${esc(C.projectName(x.project))}</span><span>${coatBadge(x)}</span></div>` }
    : { label: t("coat"), get: (x) => coatBadge(x) },
  { label: t("primeArea"), cls: "num", get: (x) => `<span class="nowrap"><b>${num(x.area)}</b> ${t("unit_m2")}</span>` },
  { label: t("tk_bitumen"), cls: "num", get: (x) => `<div class="cell-2"><span class="nowrap">${bitTxt(x)}</span><span class="t-sub">${kerTxt(x) ? t("tk_kerosene") + " " + kerTxt(x) : ""}</span></div>` },
  { label: t("primeDriver"), get: (x) => `<div class="cell-2"><span>${esc(x.driver || "")}</span><span class="t-sub">${x.driver ? (x.staff ? t("ourStaff") : C.primeWage(x) ? money(C.primeWage(x)) : "") : ""}</span></div>` },
];

// A driver on our staff: his day of spraying is a day of attendance (created once, never twice)
const wid = (date, sid) => "w_" + date + "_" + sid;
async function primeAttendance(old, cur, selfId) {
  const others = (x) => store.list("prime").some((p) => p.id !== selfId && p.staff === x.staff && p.date === x.date);
  if (old && old.staff) {
    const w = store.get("work", wid(old.date, old.staff));
    const moved = !cur || cur.staff !== old.staff || cur.date !== old.date;
    if (w && w.src === "prime" && !others(old)) {
      if (moved) await store.del("work", w.id);
      else if (cur.project && w.project !== cur.project) await store.put("work", w.id, Object.assign({}, w, { project: cur.project }));
    }
  }
  if (cur && cur.staff && cur.date) {
    const has = store.list("work").some((w) => w.staff === cur.staff && w.date === cur.date);
    const st = store.get("staff", cur.staff);
    if (!has && st) await store.put("work", wid(cur.date, cur.staff), { staff: st.id, name: st.name, wage: Number(st.daily) || 0, date: cur.date, project: cur.project, share: 1, ot: 0, src: "prime" });
  }
}
export function primeForm(x = {}) {
  const id = x.id;
  const prev = store.list("prime").slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const names = Array.from(new Set(store.list("staff").filter((s) => s.active !== false).map((s) => s.name).concat(prev.map((p) => p.driver)).filter(Boolean)));
  const last = prev[0] || {};
  openForm({
    title: id ? t("editPrime") : t("newPrime"),
    value: Object.assign(id ? {} : { date: todayISO(), coat: last.coat || "prime", driver: last.driver || "", wage: last.staff ? "" : last.wage || "" }, x, { coat: x.coat || (id ? "prime" : last.coat || "prime") }),
    fields: [
      { k: "project", label: t("project"), type: "select", req: true, opts: C.projectOpts(true, x.project) },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "coat", label: t("coat"), type: "select", blank: false, opts: [["prime", t("coat_prime")], ["tack", t("coat_tack")]] },
      { k: "area", label: t("primeArea"), type: "qty", req: true, hint: t("primeAreaHint") },
      { k: "bitT", label: t("bitT"), type: "qty", comma: true, hint: t("bitTHint") },
      { k: "kerB", label: t("kerB"), type: "qty", hint: t("kerBHint"), show: (v) => v.coat !== "tack" },
      { k: "driver", label: t("primeDriver"), type: "list", opts: names, hint: t("primeDriverHint") },
      { k: "wage", label: t("driverWage"), type: "money", hint: t("driverWageHint"), show: (v) => !staffByName(v.driver) },
      { k: "note", label: t("note"), type: "textarea", span: 2 },
    ],
    // a hired driver who worked before brings his daily wage with him
    onInput: (v, root, key) => {
      if (key !== "driver" || !v.driver || staffByName(v.driver)) return false;
      const p = prev.find((p) => p.driver === v.driver && p.wage && !p.staff);
      if (!p || p.wage === v.wage) return false;
      setField(root, "wage", p.wage, "money");
      return true;
    },
    preview: (v) => {
      const c = v.coat === "tack" ? "tack" : "prime", area = Number(v.area) || 0, rows = [[t("coat_" + c), t("coatMix_" + c)]];
      if (area) rows.push([t("primeArea"), num(area) + " " + t("unit_m2")]);
      if (area && v.bitT) rows.push([t("kgPerM2"), num((v.bitT * 1000) / area, 2)]);
      const st = staffByName(v.driver);
      if (!st && v.wage) rows.push([t("driverWage"), money(v.wage), "total"]);
      let note = "";
      if (st) {
        const has = store.list("work").some((w) => w.staff === st.id && w.date === v.date && !(w.src === "prime" && id && x.staff === st.id && x.date === v.date));
        note = `<div class="hint" style="margin-top:8px">${icon("users")} ${esc(t(has ? "staffDriverHas" : "staffDriverNote", { n: st.name, w: num(st.daily) }))}</div>`;
      }
      return pv(rows) + note;
    },
    onSubmit: async (v) => {
      const st = staffByName(v.driver);
      const doc = Object.assign({}, v, { staff: st ? st.id : "", wage: st ? "" : v.wage, driver: String(v.driver || "").trim() });
      const old = id ? store.get("prime", id) : null;
      await save("prime", id)(doc);
      await primeAttendance(old, doc, id);
    },
    saveNew: (v) => ({ project: v.project, date: v.date, coat: v.coat, driver: v.driver, wage: v.wage }),
    onDelete: id ? async () => { const old = store.get("prime", id); await store.del("prime", id); await primeAttendance(old, null, id); } : null,
  });
}

// Tanker receipts: liquid bitumen (and where it was loaded), kerosene, gas, repairs — each with its own receipt number
const TK_CAT = { bitumen: "materials", kerosene: "materials", gas: "fuel", repair: "maintenance" };
const TK_UNIT = { bitumen: "tonne", kerosene: "barrel", gas: "l" };
const TK_QK = { bitumen: "qtyT", kerosene: "qtyB", gas: "qtyL" };
export function tankRecForm(e = {}) {
  const id = e.id;
  const prevs = C.tankRecs().slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const sources = Array.from(new Set([t("ownPlant")].concat(prevs.map((p) => p.source)).filter(Boolean)));
  const mechanics = Array.from(new Set(prevs.map((p) => p.mechanic).filter(Boolean)));
  const value = Object.assign({ date: todayISO(), tk: "bitumen" }, e);
  if (e.tk && TK_QK[e.tk]) value[TK_QK[e.tk]] = e.qty;
  const qk = (v) => TK_QK[v.tk];
  openForm({
    title: id ? t("editTankRec") : t("newTankRec"),
    value,
    fields: [
      { k: "tk", label: t("tkKind"), type: "select", blank: false, opts: C.TANK_KINDS.map((k) => [k, t("tk_" + k)]) },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "qtyT", label: t("tkQty_bitumen"), type: "qty", comma: true, hint: t("bitTHint").split(" · ")[1], show: (v) => v.tk === "bitumen" },
      { k: "qtyB", label: t("tkQty_kerosene"), type: "qty", show: (v) => v.tk === "kerosene" },
      { k: "qtyL", label: t("tkQty_gas"), type: "qty", show: (v) => v.tk === "gas" },
      { k: "source", label: t("tkSource"), type: "list", opts: sources, hint: t("tkSourceHint"), show: (v) => v.tk === "bitumen" },
      { k: "mechanic", label: t("tkMechanic"), type: "list", opts: mechanics, show: (v) => v.tk === "repair" },
      { k: "work", label: t("tkWork"), show: (v) => v.tk === "repair" },
      { k: "price", label: t("tkPrice"), type: "money", show: (v) => v.tk !== "repair" },
      { k: "amount", label: t("amount"), type: "money", hint: t("tkAmountHint") },
      { k: "project", label: t("project"), type: "select", opts: C.projectOpts(true, e.project), blank: t("overheadGeneral") },
      { k: "ref", label: t("waslNo"), ltr: true },
      { k: "photoId", label: t("receiptPhoto"), type: "photo" },
      { k: "note", label: t("note"), span: 2 },
    ],
    onInput: (v, root, key) => {
      const q = qk(v);
      if (q && [q, "price", "tk"].includes(key) && v[q] !== "" && v[q] != null && v.price !== "") { setField(root, "amount", Math.round(v[q] * v.price), "money"); return true; }
      return false;
    },
    preview: (v) => { const q = qk(v); return q && v[q] && v.price ? pv([[t("amount"), money(Math.round(v[q] * v.price)), "total"]]) : ""; },
    onSubmit: (v) => {
      const q = qk(v);
      const doc = {
        tk: v.tk, date: v.date, project: v.project || "", cat: TK_CAT[v.tk], cur: "IQD", pay: "cash",
        qty: q ? v[q] : "", unit: TK_UNIT[v.tk] || "", price: v.tk === "repair" ? "" : v.price, amount: v.amount === "" ? 0 : v.amount,
        source: v.tk === "bitumen" ? String(v.source || "").trim() : "", mechanic: v.tk === "repair" ? String(v.mechanic || "").trim() : "", work: v.tk === "repair" ? v.work : "",
        desc: t("tk_" + v.tk), ref: v.ref, photoId: v.photoId, note: v.note,
      };
      return save("expenses", id)(doc);
    },
    saveNew: (v) => ({ tk: v.tk, date: v.date, project: v.project, source: v.source, price: v.price }),
    onDelete: remover("expenses", id),
  });
}

// ---------- asphalt layers: stabilizer (on the prime coat) & binder (on the tack coat) ----------
export const layerBadge = (x) => badge(t("layer_" + C.layerOf(x)), C.layerOf(x) === "binder" ? "asphalt" : "");
export const pavingCols = ({ project = true } = {}) => [
  { label: t("date"), get: (x) => `<span class="nowrap" dir="ltr">${fmtDate(x.date)}</span>` },
  project ? { label: t("project"), get: (x) => `<div class="cell-2"><span class="t-main">${esc(C.projectName(x.project))}</span><span>${layerBadge(x)}</span></div>` }
    : { label: t("layer"), get: (x) => layerBadge(x) },
  { label: t("primeArea"), cls: "num", get: (x) => `<div class="cell-2"><span class="nowrap"><b>${num(x.area)}</b> ${t("unit_m2")}</span><span class="t-sub nowrap" dir="ltr">${esc(x.station || "")}</span></div>` },
  { label: t("pvThick"), cls: "num", get: (x) => (x.thick ? num(x.thick, 1) : "") },
  { label: t("pvTonnes"), cls: "num", get: (x) => `<div class="cell-2"><span class="nowrap">${x.tonnes ? tonnes(x.tonnes) + " " + t("u_tonneShort") : ""}</span><span class="t-sub nowrap">${x.loads ? num(x.loads) + " " + t(Number(x.loads) === 1 ? "loadWord1" : "loadsWord") : ""}</span></div>` },
];
// The road's stages in the order they are done, each with its dates, quantity and share of the road area
const STAGE_TAB = { subbase: "paving", prime: "prime", stab: "paving", tack: "prime", binder: "paving" };
const STAGE_TONE = { done: "good", on: "info", not: "" };
const STAGE_TXT = { done: "stgDone", on: "stgOn", not: "stgNot" };
// A 3D cut through the road: the layers stacked as they are built (sub-base at the bottom, binder on top).
// Each layer reaches as far along the road as its share of the road area; the dashed block is the whole road.
// Without a road area a started layer is drawn the length of the layer above it (or full and faint).
const LAYER_LOOK = {
  subbase: { h: 30, front: "#b89468", top: "#d4b78e", side: "#98764c", tex: "g" },
  prime: { h: 7, front: "#7b4b1f", top: "#a36d37", side: "#5c3714" },
  stab: { h: 22, front: "#4a4f58", top: "#666c77", side: "#373b42", tex: "s" },
  tack: { h: 7, front: "#342a20", top: "#4c3e31", side: "#221b14" },
  binder: { h: 18, front: "#2a2e35", top: "#3d424c", side: "#1b1e23", tex: "s" },
};
let roadN = 0;
function roadSvg(S, p) {
  const id = "rd" + ++roadN, x0 = 12, W = 206, B = 148, dx = 46, dy = 27;
  const f = S.map((x) => (x.state === "not" ? 0 : x.pct != null ? Math.max(0.04, Math.min(1, x.pct)) : x.state === "done" ? 1 : null));
  const faint = S.map(() => false);
  for (let i = f.length - 1; i >= 0; i--) if (f[i] === null) { const up = Math.max(0, ...f.slice(i + 1).map((v) => v || 0)); f[i] = up || 1; faint[i] = !up; }
  const P = (pts) => pts.map((q) => q.map((n) => Math.round(n * 10) / 10).join(",")).join(" ");
  const faces = (a, b, yt, yb) => ({ top: P([[a, yt], [b, yt], [b + dx, yt - dy], [a + dx, yt - dy]]), side: P([[b, yt], [b + dx, yt - dy], [b + dx, yb - dy], [b, yb]]) });
  const H = sum(S, (x) => LAYER_LOOK[x.key].h), end = x0 + W;
  const g = faces(x0, end, B - H, B);
  let y = B, layers = "";
  S.forEach((x, i) => {
    const L_ = LAYER_LOOK[x.key], yb = y, yt = y - L_.h; y = yt;
    if (!f[i]) return;
    const b = x0 + f[i] * W, fc = faces(x0, b, yt, yb);
    const tex = L_.tex ? `<rect x="${x0}" y="${yt}" width="${(b - x0).toFixed(1)}" height="${L_.h}" fill="url(#${id}${L_.tex})"/>` : "";
    const mark = x.key === "binder" ? `<line x1="${x0 + dx / 2 + 6}" y1="${(yt - dy / 2).toFixed(1)}" x2="${(b + dx / 2 - 4).toFixed(1)}" y2="${(yt - dy / 2).toFixed(1)}" stroke="#f5b400" stroke-width="1.8" stroke-dasharray="9 7" stroke-linecap="round"/>` : "";
    layers += `<g${faint[i] ? ' opacity=".55"' : ""}><polygon points="${fc.top}" fill="${L_.top}"/><polygon points="${fc.side}" fill="${L_.side}"/><rect x="${x0}" y="${yt}" width="${(b - x0).toFixed(1)}" height="${L_.h}" fill="${L_.front}"/>${tex}<line x1="${x0}" y1="${yt}" x2="${b.toFixed(1)}" y2="${yt}" stroke="#fff" stroke-opacity=".28" stroke-width=".8"/>${mark}</g>`;
  });
  const aria = t("roadStages") + ": " + S.map((x) => x.label + " " + (x.pct != null && x.area ? pct(x.pct) : t({ done: "stgDone", on: "stgOn", not: "stgNot" }[x.state]))).join("، ");
  return `<svg viewBox="0 ${B - H - dy - 10} ${end + dx + 8} ${H + dy + 26}" role="img" aria-label="${esc(aria)}">
    <defs>
      <filter id="${id}b" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="5"/></filter>
      <pattern id="${id}g" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.8" r="1" fill="#000" fill-opacity=".16"/><circle cx="5" cy="5.2" r=".8" fill="#fff" fill-opacity=".3"/><circle cx="5.4" cy="1.4" r=".55" fill="#000" fill-opacity=".12"/></pattern>
      <pattern id="${id}s" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="2" r=".7" fill="#fff" fill-opacity=".18"/><circle cx="4.5" cy="4.6" r=".55" fill="#fff" fill-opacity=".12"/></pattern>
    </defs>
    <ellipse cx="${x0 + (W + dx) / 2}" cy="${B - dy / 2 + 4}" rx="${(W + dx) / 2 + 6}" ry="${dy / 2 + 6}" fill="#0b0d10" fill-opacity="${f[0] ? ".28" : ".1"}" filter="url(#${id}b)"/>
    <g class="rd-ghost"><polygon points="${g.top}"/><polygon points="${g.side}"/><rect x="${x0}" y="${B - H}" width="${W}" height="${H}"/></g>
    ${layers}
  </svg>`;
}
// legend for the drawing: top layer first, a swatch in the layer's colour, its name and share of the road
function roadLegend(S) {
  return `<ul class="rd-leg">${S.slice().reverse().map((x) => {
    const L_ = LAYER_LOOK[x.key], off = x.state === "not";
    return `<li${off ? ' class="off"' : ""}><i style="background:${L_.top};border-color:${L_.side}"></i><b>${esc(String(x.label).replace(/\s*\(.*\)\s*$/, ""))}</b>${!off && x.pct != null ? `<span>${pct(x.pct)}</span>` : ""}</li>`;
  }).join("")}</ul>`;
}

export function stagesCard(p, { title = t("roadStages") } = {}) {
  const S = C.roadStages(p), base = "#/project/" + p.id + "/";
  const tn = (v) => tonnes(v) + " " + t("u_tonneShort");
  const li = (x, i) => {
    const dates = x.first ? `<span dir="ltr" class="nowrap">${fmtDate(x.first)}${x.last && x.last !== x.first ? " – " + fmtDate(x.last) : ""}</span>` : "";
    let v = "", sub = [];
    if (x.key === "subbase") {
      const got = x.del && (x.del.t || x.del.m) ? [x.del.t ? tn(x.del.t) : "", x.del.m ? num(x.del.m, 2) + " " + t("u_meterShort") : ""].filter(Boolean).join(" + ") : "";
      if (x.area) { v = num(x.area) + " " + t("unit_m2"); if (got) sub.push(t("pvDelivered") + " " + got); }
      else v = got;
      if (x.del && x.del.n) sub.push(num(x.del.n) + " " + t(x.del.n === 1 ? "loadWord1" : "loadsWord"));
    } else {
      if (x.area) v = num(x.area) + " " + t("unit_m2");
      if (x.t) sub.push(t("pvLaid") + " " + tn(x.t));
      if (x.del && x.del.t) sub.push(t("pvDelivered") + " " + tn(x.del.t));
    }
    const bar = x.pct != null && x.state !== "not" ? `<div class="stg-bar">${progress(x.pct, x.state === "done" ? "good" : "brand", t("ofRoadArea", { p: pct(x.pct) }))}<small>${t("ofRoadArea", { p: pct(x.pct) })}</small></div>` : "";
    return `<a class="stg s-${x.state}" href="${base + STAGE_TAB[x.key]}">
      <span class="stg-dot">${x.state === "done" ? icon("check") : i + 1}</span>
      <div class="stg-b"><div class="stg-t"><b>${x.label}</b>${badge(t(STAGE_TXT[x.state]), STAGE_TONE[x.state])}</div>${dates || sub.length ? `<div class="stg-s">${[dates].concat(sub.map((x) => `<span class="nowrap">${x}</span>`)).filter(Boolean).join("\u00a0· ")}</div>` : ""}${bar}</div>
      <div class="stg-v">${v}</div>
    </a>`;
  };
  const hint = !Number(p.area) && S.some((x) => x.state !== "not") ? `<div class="road3d-hint">${t("stgAreaHint")}</div>` : "";
  return card(title, `<div class="road3d"><div class="rd-row">${roadSvg(S, p)}${roadLegend(S)}</div>${hint}</div><div class="stages">${S.map(li).join("")}</div>`, { sub: t("roadStagesHint") + (Number(p.area) ? " · " + t("roadArea") + ": " + num(p.area) : "") });
}
export function pavingForm(x = {}) {
  const id = x.id;
  const prev = store.list("paving").slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const proj = (pid) => store.get("projects", pid) || {};
  // width and thickness come from the last entry of the same project and layer, else from the project
  // (the project's thickness is the asphalt's, so the sub-base only repeats its own last entry)
  const like = (v) => prev.find((p) => p.id !== id && p.project === v.project && C.layerOf(p) === C.layerOf(v)) || {};
  const widthOf = (v) => like(v).width || proj(v.project).width || "";
  const thickOf = (v) => like(v).thick || (C.isAsphalt(C.layerOf(v)) ? proj(v.project).thick : "") || "";
  // only the layers in the project's contract (plus the one being edited)
  const layersFor = (pid, keep) => { const ok = pid ? C.projectLayers(proj(pid)) : C.LAYERS.slice(); if (keep && !ok.includes(keep)) ok.push(keep); return ok.length ? ok : C.LAYERS.slice(); };
  const value = Object.assign(id ? {} : { date: todayISO(), layer: (prev[0] || {}).layer || "stab" }, x);
  if (!id) {
    const ok = layersFor(value.project);
    if (!ok.includes(C.layerOf(value))) value.layer = ok.includes("stab") ? "stab" : ok[0];
    if (value.width == null || value.width === "") value.width = widthOf(value);
    if (value.thick == null || value.thick === "") value.thick = thickOf(value);
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  const asph = (v) => C.isAsphalt(C.layerOf(v));
  openForm({
    title: id ? t("editPaving") : t("newPaving"),
    value,
    fields: [
      { k: "project", label: t("project"), type: "select", req: true, opts: C.projectOpts(true, x.project) },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "layer", label: t("layer"), type: "select", blank: false, opts: layersFor(value.project, id ? C.layerOf(value) : "").map((l) => [l, t("layer_" + l)]) },
      { k: "station", label: t("pvStation"), ltr: true, hint: t("pvStationHint") },
      { k: "len", label: t("pvLength"), type: "qty" },
      { k: "width", label: t("pvWidth"), type: "qty" },
      { k: "area", label: t("primeArea"), type: "qty", req: true, hint: t("pvAreaHint") },
      { k: "thick", label: t("pvThick"), type: "qty" },
      { k: "tonnes", label: t("pvTonnes"), type: "qty", comma: true, hint: t("pvTonnesHint"), show: asph },
      { k: "loads", label: t("loadCount"), type: "int", show: asph },
      { k: "note", label: t("note"), type: "textarea", span: 2 },
    ],
    onInput: (v, root, key) => {
      let ch = false, w = v.width;
      if (key === "project" && v.project) {
        const ok = layersFor(v.project, id ? C.layerOf(x) : ""), sel = root.querySelector('[data-k="layer"]');
        if (sel) {
          const cur = ok.includes(v.layer) ? v.layer : ok.includes("stab") ? "stab" : ok[0];
          sel.innerHTML = ok.map((l) => `<option value="${l}"${l === cur ? " selected" : ""}>${esc(t("layer_" + l))}</option>`).join("");
          sel.value = cur;
          if (cur !== v.layer) { v.layer = cur; ch = true; }
        }
      }
      if (!id && (key === "project" || key === "layer")) {
        const nw = widthOf(v), nt = thickOf(v);
        if (nw !== "" && String(nw) !== String(v.width)) { setField(root, "width", nw, "qty"); w = nw; ch = true; }
        if (nt !== "" && String(nt) !== String(v.thick)) { setField(root, "thick", nt, "qty"); ch = true; }
      }
      if (["len", "width", "project", "layer"].includes(key) && Number(v.len) > 0 && Number(w) > 0) {
        const a = r2(v.len * w);
        if (a !== v.area) { setField(root, "area", a, "qty"); ch = true; }
      }
      return ch;
    },
    preview: (v) => {
      const k = C.layerOf(v), area = Number(v.area) || 0, tn = C.isAsphalt(k) ? Number(v.tonnes) || 0 : 0, th = Number(v.thick) || 0;
      const rows = [[t("layer_" + k), t("layerOn_" + k)]];
      if (area) rows.push([t("primeArea"), num(area) + " " + t("unit_m2")]);
      if (area && th && !C.isAsphalt(k)) rows.push([t("pvVolume"), num((area * th) / 100, 1) + " " + t("unit_m3")]);
      if (area && tn) rows.push([t("kgPerM2"), num((tn * 1000) / area)]);
      if (area && tn && th) rows.push([t("pvDensity"), num(tn / ((area * th) / 100), 2)]);
      const road = Number(proj(v.project).area) || 0;
      if (v.project && area) {
        const done = sum(C.projectPaving(v.project).filter((y) => y.id !== id && C.layerOf(y) === k), (y) => Number(y.area) || 0) + area;
        rows.push([t("layer_" + k) + " · " + t("total"), num(done) + " " + t("unit_m2") + (road ? " · " + t("ofRoadArea", { p: pct(done / road) }) : ""), "total"]);
      }
      return pv(rows);
    },
    onSubmit: (v) => save("paving", id)(Object.assign({}, v, { layer: C.layerOf(v), station: String(v.station || "").trim() }, C.isAsphalt(C.layerOf(v)) ? {} : { tonnes: "", loads: "" })),
    saveNew: (v) => ({ project: v.project, date: v.date, layer: v.layer, width: v.width, thick: v.thick }),
    onDelete: remover("paving", id),
  });
}

// ---------- expenses ----------
export function expenseForm(e = {}) {
  if (e.meal) return mealForm(e);
  if (e.tk) return tankRecForm(e);
  const id = e.id;
  openForm({
    title: id ? t("editExpense") : t("newExpense"),
    value: Object.assign({ date: todayISO(), cur: "IQD", pay: "cash", cat: "materials" }, e),
    fields: [
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "project", label: t("project"), type: "select", opts: C.projectOpts(true, e.project), blank: t("overheadGeneral") },
      { k: "cat", label: t("category"), type: "select", req: true, opts: L.catOpts(), blank: false },
      { k: "desc", label: t("description"), req: true, ph: t("expDescPh") },
      { k: "qty", label: t("quantity"), type: "qty" },
      { k: "unit", label: t("unit"), type: "select", opts: L.unitOpts() },
      { k: "price", label: t("unitPriceShort"), type: "money" },
      { k: "amount", label: t("amount"), type: "money", req: true, hint: t("amountHint") },
      { k: "cur", label: t("currency"), type: "cur" },
      { k: "pay", label: t("payMode"), type: "select", blank: false, opts: [["cash", t("payCash")], ["credit", t("payCredit")]] },
      { k: "supplier", label: t("supplier"), type: "select", opts: C.optsOf("suppliers", e.supplier), show: (v) => true },
      { k: "equipment", label: t("machine"), type: "select", opts: C.optsOf("equipment", e.equipment), show: (v) => ["fuel", "maintenance", "equipRent"].includes(v.cat) },
      { k: "ref", label: t("invoiceRef"), ltr: true },
      { k: "photoId", label: t("receiptPhoto"), type: "photo" },
      { k: "note", label: t("note"), span: 2 },
    ],
    onInput: (v, root, key) => {
      if ((key === "qty" || key === "price") && v.qty !== "" && v.price !== "") { setField(root, "amount", Math.round(v.qty * v.price * 100) / 100, "money"); return true; }
    },
    preview: (v) => (v.amount && v.cur === "USD" ? pv([[t("inIQD"), money(C.toIQD(v.amount, "USD"))]]) : ""),
    onSubmit: (v) => { if (v.pay === "credit" && !v.supplier) { throw new Error(t("creditNeedsSupplier")); } return save("expenses", id)(v); },
    saveNew: (v) => ({ date: v.date, project: v.project, cat: v.cat, cur: v.cur, pay: v.pay, supplier: v.supplier }),
    onDelete: remover("expenses", id),
  });
}
// Workers' meals (breakfast, lunch, dinner): kept as a food expense, so they count in project costs.
const presentOn = (date, project) => new Set(store.list("work").filter((w) => w.date === date && w.project === project).map((w) => w.staff)).size;
const NEXT_MEAL = { breakfast: "lunch", lunch: "dinner", dinner: "breakfast" };
export function mealForm(e = {}) {
  const id = e.id, h = new Date().getHours();
  const value = Object.assign({ date: todayISO(), pay: "cash", meal: h < 11 ? "breakfast" : h < 17 ? "lunch" : "dinner", project: (C.projectOpts(true)[0] || [""])[0] }, e);
  let autoQty = !id && (value.qty == null || value.qty === "");
  if (autoQty && value.project) value.qty = presentOn(value.date, value.project) || "";
  openForm({
    title: id ? t("editMeal") : t("mealTitle"),
    value,
    fields: [
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "project", label: t("project"), type: "select", opts: C.projectOpts(true, e.project), blank: t("overheadGeneral") },
      { k: "meal", label: t("meal"), type: "select", req: true, blank: false, opts: L.mealOpts() },
      { k: "qty", label: t("mealPeople"), type: "int", hint: t("mealPeopleHint") },
      { k: "price", label: t("mealPrice"), type: "money" },
      { k: "amount", label: t("amount"), type: "money", req: true, hint: t("mealAmountHint") },
      { k: "pay", label: t("payMode"), type: "select", blank: false, opts: [["cash", t("payCash")], ["credit", t("payCredit")]] },
      { k: "supplier", label: t("mealPlace"), type: "select", opts: C.optsOf("suppliers", e.supplier) },
      { k: "photoId", label: t("receiptPhoto"), type: "photo" },
      { k: "note", label: t("note") },
    ],
    onInput: (v, root, key) => {
      let changed = false;
      if (key === "qty") autoQty = false;
      if (autoQty && (key === "date" || key === "project") && v.project && v.date) {
        const n = presentOn(v.date, v.project);
        if (n) { setField(root, "qty", n, "int"); v.qty = n; changed = true; }
      }
      if (["qty", "price", "date", "project"].includes(key) && v.qty !== "" && v.price !== "" && Number(v.price) > 0) { setField(root, "amount", Math.round(v.qty * v.price), "money"); changed = true; }
      return changed;
    },
    onSubmit: (v) => {
      if (v.pay === "credit" && !v.supplier) throw new Error(t("creditNeedsSupplier"));
      return save("expenses", id)(Object.assign(v, { cat: "food", cur: "IQD", unit: "no", desc: t("meal_" + v.meal) }));
    },
    saveNew: (v) => ({ date: v.date, project: v.project, meal: NEXT_MEAL[v.meal] || "lunch", qty: v.qty, pay: v.pay, supplier: v.supplier }),
    onDelete: remover("expenses", id),
  });
}
export function expenseCols({ project = true } = {}) {
  return [
    { label: t("date"), get: (e) => `<span class="nowrap" dir="ltr">${fmtDate(e.date)}</span>` },
    { label: t("description"), get: (e) => `<div class="cell-2"><span class="t-main">${esc(L.expDesc(e))}</span><span class="t-sub">${esc(L.catLabel(e.cat))}${e.qty ? " · " + (e.meal ? t("nPeople", { n: num(e.qty) }) : num(e.qty, 2) + " " + esc(L.unitLabel(e.unit))) : ""}</span></div>` },
    project && { label: t("project"), get: (e) => (e.project ? esc(C.projectName(e.project)) : `<span class="muted">${t("overheadGeneral")}</span>`) },
    { label: t("supplier"), get: (e) => esc(C.nameOf("suppliers", e.supplier)) + (e.pay === "credit" ? " " + badge(t("payCredit"), "warn") : "") },
    { label: "", get: (e) => (e.photoId ? `<span class="muted" title="${t("receiptPhoto")}">${icon("image")}</span>` : "") },
    { label: t("amount"), cls: "num", get: (e) => `<b>${money(e.amount, e.cur)}</b>` },
  ].filter(Boolean);
}

// ---------- driver payments ----------
export function driverPayForm(p = {}) {
  const id = p.id;
  openForm({
    title: id ? t("editPayment") : t("payDriver"),
    value: Object.assign({ date: todayISO(), method: "cash" }, p),
    fields: [
      { k: "driver", label: t("driver"), type: "list", req: true, opts: C.driverNames },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "amount", label: t("amountIQD"), type: "money", req: true },
      { k: "project", label: t("project"), type: "select", opts: C.projectOpts(false), blank: t("allProjects") },
      { k: "method", label: t("payMethod"), type: "select", opts: L.payMethodOpts(), blank: false },
      { k: "note", label: t("note") },
    ],
    onSubmit: save("payments", id),
    onDelete: remover("payments", id),
  });
}

// ---------- client certificates (مستخلص) ----------
export function invoiceForm(i = {}) {
  const id = i.id, s = store.settings();
  const p0 = i.project ? store.get("projects", i.project) : null;
  const nextNo = (pid) => String(store.list("invoices").filter((x) => x.project === pid).length + 1);
  openForm({
    title: id ? t("editCert") : t("newCert"), wide: true,
    value: Object.assign({ date: todayISO(), status: "submitted", retPct: p0 && p0.retention !== "" && p0.retention != null ? p0.retention : s.retention, taxPct: s.tax, no: i.project && !id ? nextNo(i.project) : "" }, i),
    fields: [
      { k: "project", label: t("project"), type: "select", req: true, opts: C.projectOpts(false, i.project) },
      { k: "no", label: t("certNo"), req: true, ltr: true },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "status", label: t("status"), type: "select", opts: L.invStatusOpts(), blank: false },
      { k: "from", label: t("periodFrom"), type: "date" },
      { k: "to", label: t("periodTo"), type: "date" },
      { k: "amount", label: t("workValue"), type: "money", req: true, span: 2, hint: t("workValueHint") },
      { type: "section", label: t("deductions") },
      { k: "retPct", label: t("retentionPct"), type: "pct" },
      { k: "taxPct", label: t("taxPct"), type: "pct" },
      { k: "advance", label: t("advanceRecovery"), type: "money" },
      { k: "other", label: t("otherDeductions"), type: "money" },
      { k: "otherNote", label: t("otherDeductionsNote"), span: 2 },
      { k: "photoId", label: t("certPhoto"), type: "photo" },
      { k: "note", label: t("note"), type: "textarea" },
    ],
    onInput: (v, root, key) => {
      if (key === "project" && v.project && !id) {
        const p = store.get("projects", v.project);
        setField(root, "no", nextNo(v.project));
        if (p && p.retention !== "" && p.retention != null) setField(root, "retPct", p.retention);
        return true;
      }
      if ((key === "project" || key === "from" || key === "to") && v.project && !id) {
        const p = store.get("projects", v.project);
        if (p && (v.from || v.to)) {
          const val = C.earned(p, v.from, v.to) / (p.cur === "USD" ? C.rate() : 1);
          if (val > 0) { setField(root, "amount", Math.round(val), "money"); return true; }
        }
      }
    },
    preview: (v) => {
      if (!v.amount) return "";
      const p = store.get("projects", v.project), cur = (p && p.cur) || "IQD", n = C.invNet(v);
      return pv([[t("workValue"), money(n.gross, cur)], [t("retention") + " (" + num(v.retPct || 0, 2) + "%)", "− " + money(n.ret, cur)], [t("tax") + " (" + num(v.taxPct || 0, 2) + "%)", "− " + money(n.tax, cur)], [t("advanceRecovery"), "− " + money(n.adv, cur)], [t("otherDeductions"), "− " + money(n.oth, cur)], [t("netPayable"), money(n.net, cur), "total"]]);
    },
    onSubmit: save("invoices", id),
    onDelete: remover("invoices", id),
  });
}
export function receiptForm(r = {}) {
  const id = r.id;
  const invOpts = () => store.list("invoices").filter((i) => !r.project || i.project === r.project).map((i) => [i.id, C.projectName(i.project) + " · #" + (i.no || "") + " · " + fmtDate(i.date)]);
  openForm({
    title: id ? t("editReceipt") : t("newReceipt"),
    value: Object.assign({ date: todayISO(), method: "transfer", cur: r.project ? (store.get("projects", r.project) || {}).cur || "IQD" : "IQD" }, r),
    fields: [
      { k: "project", label: t("project"), type: "select", req: true, opts: C.projectOpts(false, r.project) },
      { k: "invoice", label: t("forCert"), type: "select", opts: invOpts, blank: t("none") },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "amount", label: t("amount"), type: "money", req: true },
      { k: "cur", label: t("currency"), type: "cur" },
      { k: "method", label: t("payMethod"), type: "select", opts: L.payMethodOpts(), blank: false },
      { k: "ref", label: t("chequeNo"), ltr: true },
      { k: "note", label: t("note") },
    ],
    onSubmit: save("receipts", id),
    onDelete: remover("receipts", id),
  });
}

// ---------- BOQ & progress ----------
export function boqForm(b) {
  const id = b.id, p = store.get("projects", b.project) || {};
  openForm({
    title: id ? t("editItem") : t("newItem"),
    value: Object.assign({ unit: "m2" }, b),
    fields: [
      { k: "code", label: t("itemNo"), ltr: true },
      { k: "unit", label: t("unit"), type: "select", opts: L.unitOpts(), blank: false },
      { k: "desc", label: t("description"), req: true, span: 2 },
      { k: "qty", label: t("contractQty"), type: "qty", req: true },
      { k: "rate", label: t("unitPrice") + " (" + (p.cur || "IQD") + ")", type: "money", req: true },
      { k: "note", label: t("note"), span: 2 },
    ],
    preview: (v) => (v.qty && v.rate ? pv([[t("amount"), money(v.qty * v.rate, p.cur), "total"]]) : ""),
    onSubmit: (v) => store.put("boq", id, Object.assign({}, id ? store.get("boq", id) : {}, v, { project: b.project })),
    saveNew: (v) => ({ project: b.project, unit: v.unit }),
    onDelete: remover("boq", id),
  });
}
export function progressForm(g) {
  const id = g.id, p = store.get("projects", g.project) || {};
  const items = C.projectBoq(g.project);
  openForm({
    title: id ? t("editProgress") : t("addProgress"),
    value: Object.assign({ date: todayISO() }, g),
    note: t("progressNote"),
    fields: [
      items.length
        ? { k: "item", label: t("boqItem"), type: "select", req: true, opts: items.map((i) => [i.id, (i.code ? i.code + " · " : "") + i.desc + " (" + L.unitLabel(i.unit) + ")"]) }
        : { k: "item", label: t("boqItem"), type: "select", opts: [], blank: t("mainItem") + " (" + L.unitLabel(p.unit) + ")" },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "qty", label: t("executedQty"), type: "qty", req: true },
      { k: "note", label: t("note") },
    ],
    onSubmit: (v) => store.put("progress", id, Object.assign({}, id ? store.get("progress", id) : {}, v, { project: g.project })),
    saveNew: (v) => ({ project: g.project, date: v.date }),
    onDelete: remover("progress", id),
  });
}

// ---------- equipment usage ----------
export function equseForm(u = {}) {
  const id = u.id;
  openForm({
    title: id ? t("editUsage") : t("newUsage"),
    value: Object.assign({ date: todayISO(), cur: "IQD" }, u),
    fields: [
      { k: "equipment", label: t("machine"), type: "select", req: true, opts: C.optsOf("equipment", u.equipment) },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "project", label: t("project"), type: "select", req: true, opts: C.projectOpts(true, u.project) },
      { k: "qty", label: t("usageQty"), type: "qty", req: true, hint: t("usageQtyHint") },
      { k: "rate", label: t("rate"), type: "money", req: true },
      { k: "cur", label: t("currency"), type: "cur" },
      { k: "operator", label: t("operator") },
      { k: "note", label: t("note") },
    ],
    onInput: (v, root, key) => {
      if (key === "equipment") { const e = store.get("equipment", v.equipment); if (e) { setField(root, "rate", e.rate, "money"); setField(root, "cur", e.cur || "IQD"); return true; } }
    },
    preview: (v) => (v.qty && v.rate ? pv([[t("cost"), money(v.qty * v.rate, v.cur), "total"]]) : ""),
    onSubmit: save("equse", id),
    saveNew: (v) => ({ date: v.date, project: v.project, equipment: v.equipment, rate: v.rate, cur: v.cur, operator: v.operator }),
    onDelete: remover("equse", id),
  });
}
export function equseCols({ project = true, machine = true } = {}) {
  return [
    { label: t("date"), get: (u) => `<span class="nowrap" dir="ltr">${fmtDate(u.date)}</span>` },
    machine && { label: t("machine"), get: (u) => `<span class="t-main">${esc(C.nameOf("equipment", u.equipment))}</span>` },
    project && { label: t("project"), get: (u) => esc(C.projectName(u.project)) },
    { label: t("operator"), get: (u) => esc(u.operator || "") },
    { label: t("usageQty"), cls: "num", get: (u) => { const e = store.get("equipment", u.equipment); return num(u.qty, 2) + " " + (e ? t("u_" + (e.rateType || "hour")) : ""); } },
    { label: t("rate"), cls: "num", get: (u) => money(u.rate, u.cur) },
    { label: t("cost"), cls: "num", get: (u) => `<b>${money(C.equCost(u))}</b>` },
  ].filter(Boolean);
}

// ---------- registers ----------
export function driverForm(d = {}) {
  const id = d.id;
  openForm({
    title: id ? t("editDriver") : t("newDriver"),
    value: Object.assign({ active: true }, d),
    fields: [
      { k: "name", label: t("driverName"), req: true },
      { k: "phone", label: t("phone"), ltr: true },
      { k: "truck", label: t("truckNo"), ltr: true },
      { k: "owner", label: t("truckOwner") },
      { k: "rate", label: t("defaultHaulPrice"), type: "money" },
      { k: "active", label: t("active"), type: "check" },
      { k: "note", label: t("note"), span: 2 },
    ],
    onSubmit: async (v) => {
      const old = id ? store.get("drivers", id) : null;
      if (!id && store.list("drivers").some((x) => x.name === v.name)) throw new Error(t("nameExists"));
      await save("drivers", id)(v);
      // keep the driver's loads and payments together when the name changes
      if (old && old.name && old.name !== v.name) {
        for (const l of store.list("loads").filter((x) => x.driver === old.name)) await store.patch("loads", l.id, { driver: v.name });
        for (const p of store.list("payments").filter((x) => x.driver === old.name)) await store.patch("payments", p.id, { driver: v.name });
      }
    },
    onDelete: remover("drivers", id),
  });
}
export function supplierForm(s = {}) {
  const id = s.id;
  openForm({
    title: id ? t("editSupplier") : t("newSupplier"),
    value: s,
    fields: [
      { k: "name", label: t("supplierName"), req: true },
      { k: "kind", label: t("supplierKind"), type: "select", opts: L.supKindOpts() },
      { k: "phone", label: t("phone"), ltr: true },
      { k: "address", label: t("address") },
      { k: "note", label: t("note"), span: 2 },
    ],
    onSubmit: save("suppliers", id),
    onDelete: remover("suppliers", id),
  });
}
export function supPayForm(p = {}) {
  const id = p.id;
  openForm({
    title: id ? t("editPayment") : t("paySupplier"),
    value: Object.assign({ date: todayISO(), cur: "IQD", method: "cash" }, p),
    fields: [
      { k: "supplier", label: t("supplier"), type: "select", req: true, opts: C.optsOf("suppliers", p.supplier) },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "amount", label: t("amount"), type: "money", req: true },
      { k: "cur", label: t("currency"), type: "cur" },
      { k: "method", label: t("payMethod"), type: "select", opts: L.payMethodOpts(), blank: false },
      { k: "note", label: t("note") },
    ],
    onSubmit: save("suppay", id),
    onDelete: remover("suppay", id),
  });
}
export function equipmentForm(e = {}) {
  const id = e.id;
  openForm({
    title: id ? t("editMachine") : t("newMachine"),
    value: Object.assign({ own: "owned", rateType: "hour", cur: "IQD", active: true }, e),
    fields: [
      { k: "name", label: t("machineName"), req: true, ph: t("machineNamePh") },
      { k: "type", label: t("machineType"), type: "select", opts: L.eqTypeOpts() },
      { k: "plate", label: t("plateNo"), ltr: true },
      { k: "own", label: t("ownership"), type: "select", blank: false, opts: [["owned", t("owned")], ["rented", t("rented")]] },
      { k: "ownerName", label: t("rentedFrom"), show: (v) => v.own === "rented" },
      { k: "rateType", label: t("rateType"), type: "select", blank: false, opts: L.rateTypeOpts() },
      { k: "rate", label: t("rate"), type: "money", hint: t("machineRateHint") },
      { k: "cur", label: t("currency"), type: "cur" },
      { k: "active", label: t("active"), type: "check" },
      { k: "note", label: t("note"), span: 2 },
    ],
    onSubmit: save("equipment", id),
    onDelete: remover("equipment", id),
  });
}
export function staffForm(s = {}) {
  const id = s.id;
  openForm({
    title: id ? t("editStaff") : t("newStaff"),
    value: Object.assign({ active: true }, s),
    fields: [
      { k: "name", label: t("staffName"), req: true },
      { k: "role", label: t("jobTitle"), ph: t("jobTitlePh") },
      { k: "daily", label: t("dailyWage"), type: "money", req: true },
      { k: "phone", label: t("phone"), ltr: true },
      { k: "start", label: t("startDate"), type: "date" },
      { k: "active", label: t("active"), type: "check" },
      { k: "note", label: t("note"), span: 2 },
    ],
    note: id ? t("wageChangeNote") : "",
    onSubmit: save("staff", id),
    onDelete: remover("staff", id),
  });
}
export function staffPayForm(p = {}) {
  const id = p.id;
  openForm({
    title: id ? t("editPayment") : t("payStaff"),
    value: Object.assign({ date: todayISO(), kind: "salary" }, p),
    fields: [
      { k: "staff", label: t("staffMember"), type: "select", req: true, opts: C.optsOf("staff", p.staff) },
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "kind", label: t("payKind"), type: "select", opts: L.staffPayOpts(), blank: false },
      { k: "amount", label: t("amountIQD"), type: "money", req: true },
      { k: "note", label: t("note"), span: 2 },
    ],
    onSubmit: save("staffpay", id),
    onDelete: remover("staffpay", id),
  });
}

export const projStatus = (p, st) => {
  if (!C.isActive(p)) return badge(t("finished"));
  if (st && st.daysLeft != null && st.daysLeft < 0) return badge(t("overdue"), "bad");
  if (st && st.daysLeft != null && st.daysLeft <= 14) return badge(t("dueSoon"), "warn");
  return badge(t("active"), "good");
};
export { photo };

// Change your own password (accounts created in the Users page; the owner's password lives in Railway).
export function passwordDialog() {
  openForm({
    title: t("changePassword"), editable: true, submitLabel: t("changePassword"), doneText: t("passwordChanged"),
    fields: [
      { k: "current", label: t("currentPassword"), type: "password", req: true, span: 2, auto: "current-password" },
      { k: "next", label: t("newPassword"), type: "password", req: true, min: 6, span: 2, hint: t("passwordHint") },
      { k: "again", label: t("repeatPassword"), type: "password", req: true, span: 2 },
    ],
    onSubmit: async (v) => {
      if (v.next !== v.again) { toast(t("passwordsDiffer"), "bad"); return false; }
      await store.call("POST", "/api/password", { current: v.current, next: v.next });
    },
  });
}
