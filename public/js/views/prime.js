// Prime coat (on the sub-base) and tack coat (on the stabilizer, before the binder):
// square metres per project and date, the bitumen and kerosene that went into the tanker, the driver's days,
// and the tanker's receipts (liquid bitumen and where it was loaded, kerosene, gas, repairs).
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters, card, icon, seg, badge } from "../ui.js";
import { esc, num, money, compact, fmtDate, inRange, byDateDesc, periodRange, tonnes, sum } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

const inFilter = (s, x) => (!s.project || x.project === s.project) && inRange(x.date, s.from, s.to);
const sprays = (s) => store.list("prime").filter((x) => inFilter(s, x) && (!s.driver || x.driver === s.driver) && (!s.coat || C.coatOf(x) === s.coat)).sort(byDateDesc);
const recs = (s) => C.tankRecs().filter((e) => inFilter(s, e) && (!s.kind || e.tk === s.kind)).sort(byDateDesc);
const driverNames = () => Array.from(new Set(store.list("prime").map((x) => x.driver).filter(Boolean))).sort();
const m2 = (v) => num(v) + " " + t("unit_m2");
const m2h = (v) => `<span class="nowrap">${m2(v)}</span>`;
const tn = (v) => tonnes(v) + " " + t("u_tonneShort");
const bbl = (v) => num(v, 1) + " " + t("u_barrel");
const kg = (o) => (o.area && o.bitT ? num((o.bitT * 1000) / o.area, 2) : "");
const sumi = (label, value) => `<div class="sum"><span>${label}</span><b>${value}</b></div>`;
const TK_IC = { bitumen: "spray", kerosene: "fuel", gas: "fuel", repair: "settings" };

function byProject(list) {
  const g = {};
  list.forEach((x) => { const k = x.project || ""; (g[k] = g[k] || []).push(x); });
  return Object.entries(g).map(([pid, xs]) => Object.assign({ pid, id: pid || "-", first: xs.reduce((a, x) => (!a || x.date < a ? x.date : a), ""), last: xs.reduce((a, x) => (x.date > a ? x.date : a), "") }, C.primeTotals(xs))).sort((a, b) => b.area - a.area);
}
function byDriver(list) {
  const g = {};
  list.forEach((x) => { const k = x.driver || "—"; (g[k] = g[k] || []).push(x); });
  return Object.entries(g).map(([name, xs]) => Object.assign({ name, staff: xs.some((x) => x.staff), dates: Array.from(new Set(xs.map((x) => x.date))).sort(), projects: Array.from(new Set(xs.map((x) => x.project))) }, C.primeTotals(xs))).sort((a, b) => b.days - a.days);
}

function sprayTab(s, list, ed) {
  const tt = C.primeTotals(list), P_ = byProject(list), D = byDriver(list).filter((d) => d.name !== "—");
  const R = recs(Object.assign({}, s, { kind: "" })), rt = C.tankTotals(R);
  const sumbar = list.length ? `<div class="sumbar">${sumi(t("coat_prime"), m2h(tt.prime))}${sumi(t("coat_tack"), m2h(tt.tack))}${sumi(t("bitT"), tonnes(tt.bitT))}${tt.kerB ? sumi(t("kerB"), num(tt.kerB, 1)) : ""}${sumi(t("workDays"), num(tt.days))}${kg(tt) ? sumi(t("kgPerM2"), kg(tt)) : ""}</div>` : "";
  const projCard = card(t("primeByProject"), P_.length ? table({
    rows: P_, act: "pickProject",
    cols: [
      { label: t("project"), get: (x) => `<div class="cell-2"><span class="t-main">${esc(x.pid ? C.projectName(x.pid) : "—")}</span><span class="t-sub nowrap" dir="ltr">${fmtDate(x.first)}${x.last !== x.first ? " – " + fmtDate(x.last) : ""}</span></div>` },
      { label: t("coat_prime"), cls: "num", get: (x) => (x.prime ? m2h(x.prime) : "") },
      { label: t("coat_tack"), cls: "num", get: (x) => (x.tack ? m2h(x.tack) : "") },
      { label: t("tk_bitumen"), cls: "num", get: (x) => (x.bitT ? `<span class="nowrap">${tn(x.bitT)}</span>` : "") },
    ],
  }) : `<span class="muted">${t("noRecords")}</span>`, { flush: P_.length > 0 });
  const drvCard = D.length ? `<div class="mt">${card(t("primeDrivers"), `<div class="list">${D.map((d) => `<button type="button" class="li acc acc-row${s.driver === d.name ? " on" : ""}" data-act="pickDriver" data-v="${esc(d.name)}">
      <span class="li-ic">${icon("driver")}</span>
      <div class="li-b"><div class="li-t">${esc(d.name)} ${badge(d.staff ? t("ourStaff") : t("hiredDriver"), d.staff ? "good" : "")}</div><div class="li-s">${C.daysTxt(d.days)} · ${m2h(d.area)} · ${d.projects.map((p) => esc(C.projectName(p))).join("، ")}</div></div>
      ${d.wage ? `<div class="acc-v"><small>${t("driverWage")}</small><b data-tip="${esc(money(d.wage))}">${compact(d.wage)}</b></div>` : ""}
    </button>`).join("")}</div>`)}</div>` : "";
  const stockRow = (label, inn, used, fmt) => `<div class="stock-r"><b>${label}</b><div class="stock-v"><span><small>${t("tkIn")}</small>${fmt(inn)}</span><span><small>${t("tkUsed")}</small>${fmt(used)}</span><span class="${inn - used < 0 ? "v-bad" : ""}"><small>${t("tkLeft")}</small>${fmt(inn - used)}</span></div></div>`;
  const stockCard = rt.bitumen || rt.kerosene || tt.bitT || tt.kerB ? `<div class="mt">${card(t("tkStock"), stockRow(t("tk_bitumen"), rt.bitumen, tt.bitT, tn) + stockRow(t("tk_kerosene"), rt.kerosene, tt.kerB, bbl), { sub: t("tkStockHint") })}</div>` : "";
  return sumbar + `<div class="daily-grid">
      <div class="dg-acc">${projCard}</div>
      <div class="dg-main">${table({
        rows: list, act: "edit", limit: s.limit || 100, cols: P.primeCols(),
        foot: [t("total"), "", m2h(tt.area), tt.bitT ? `<span class="nowrap">${tn(tt.bitT)}</span>` : "", C.daysTxt(tt.days)],
        empty: empty({ ic: "spray", title: t("noPrimeYet"), text: t("primeEmptyText"), action: ed ? btn(t("addPrime"), { kind: "primary", icon: "plus", act: "add" }) : "" }),
      })}</div>
      <div class="dg-side">${drvCard}${stockCard}</div>
    </div>`;
}

export const recCols = ({ project = true } = {}) => [
  { label: t("date"), get: (e) => `<span class="nowrap" dir="ltr">${fmtDate(e.date)}</span>` },
  { label: t("tkKind"), get: (e) => `<div class="cell-2"><span class="t-main">${icon(TK_IC[e.tk] || "receipt")} ${t("tk_" + e.tk)}</span><span class="t-sub">${esc([e.source, e.mechanic, e.work].filter(Boolean).join(" · "))}</span></div>` },
  { label: t("quantity"), cls: "num", get: (e) => `<span class="nowrap">${L.tankQty(e)}</span>` },
  { label: t("waslNo"), get: (e) => (e.ref ? `<span dir="ltr">${esc(e.ref)}</span>` : "") },
  project ? { label: t("project"), get: (e) => `<span class="t-sub">${esc(e.project ? C.projectName(e.project) : t("overheadShort"))}</span>` } : null,
  { label: t("amount"), cls: "num", get: (e) => (C.expCost(e) ? `<b>${num(C.expCost(e))}</b>` : "") },
].filter(Boolean);

function receiptsTab(s, list, ed) {
  const rt = C.tankTotals(list);
  const sumbar = list.length ? `<div class="sumbar">${rt.bitumen ? sumi(t("tk_bitumen"), `<span class="nowrap">${tn(rt.bitumen)}</span>`) : ""}${rt.kerosene ? sumi(t("tk_kerosene"), bbl(rt.kerosene)) : ""}${rt.gas ? sumi(t("tk_gas"), num(rt.gas) + " " + t("litreShort")) : ""}${rt.repair ? sumi(t("tk_repair"), money(rt.repair)) : ""}${sumi(t("total"), money(rt.amount))}</div>` : "";
  return sumbar + table({
    rows: list, act: "editRec", limit: s.limit || 100, cols: recCols(),
    foot: [t("total"), "", "", "", "", money(rt.amount)],
    empty: empty({ ic: "receipt", title: t("noTankRecYet"), text: t("tankRecEmptyText"), action: ed ? btn(t("addTankRec"), { kind: "primary", icon: "plus", act: "addRec" }) : "" }),
  });
}

export default {
  title: () => t("prime"),
  render(ctx) {
    const s = ctx.s, ed = store.canEdit(), tab = s.tab === "receipts" ? "receipts" : "spray";
    const list = sprays(s), R = recs(s);
    return pageHead(t("prime"), {
      sub: t("primeSub"),
      actions: btn(t("print"), { icon: "print", act: "print" }) + (ed ? btn(t("addTankRec"), { icon: "receipt", act: "addRec" }) + btn(t("addPrime"), { kind: "primary", icon: "plus", act: "add" }) : ""),
    }) + `<div class="row" style="margin-bottom:14px">${seg([["spray", t("sprayTab") + ` <em class="seg-n">${num(store.list("prime").filter((x) => inFilter(s, x)).length)}</em>`], ["receipts", t("receiptsTab") + ` <em class="seg-n">${num(C.tankRecs().filter((e) => inFilter(s, e)).length)}</em>`]], tab, "tab")}</div>`
      + filters([
        { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
        tab === "spray" ? { type: "select", k: "coat", label: t("coat"), opts: [["prime", t("coat_prime")], ["tack", t("coat_tack")]], v: s.coat } : { type: "select", k: "kind", label: t("tkKind"), opts: C.TANK_KINDS.map((k) => [k, t("tk_" + k)]), v: s.kind },
        tab === "spray" ? { type: "select", k: "driver", label: t("primeDriver"), opts: driverNames().map((d) => [d, d]), v: s.driver } : null,
        { type: "date", k: "from", label: t("from"), v: s.from },
        { type: "date", k: "to", label: t("to"), v: s.to },
      ].filter(Boolean), `<div class="row">${btn(t("thisMonth"), { kind: "ghost", sm: true, act: "month" })}${btn(t("clear"), { kind: "ghost", sm: true, act: "clear" })}</div>`)
      + (tab === "spray" ? sprayTab(s, list, ed) : receiptsTab(s, R, ed));
  },
  actions: {
    tab: (d, ctx) => { ctx.s.tab = d.v; ctx.rerender(); },
    add: (d, ctx) => P.primeForm(ctx.s.project ? { project: ctx.s.project } : {}),
    edit: (d) => P.primeForm(store.get("prime", d.id)),
    addRec: (d, ctx) => P.tankRecForm(Object.assign({}, ctx.s.project ? { project: ctx.s.project } : {}, ctx.s.kind ? { tk: ctx.s.kind } : {})),
    editRec: (d) => P.tankRecForm(store.get("expenses", d.id)),
    pickDriver: (d, ctx) => { ctx.s.driver = ctx.s.driver === d.v ? "" : d.v; ctx.rerender(); },
    pickProject: (d, ctx) => { const v = d.id === "-" ? "" : d.id; ctx.s.project = ctx.s.project === v ? "" : v; ctx.rerender(); },
    month: (d, ctx) => { [ctx.s.from, ctx.s.to] = periodRange("month"); ctx.rerender(); },
    clear: (d, ctx) => { ["project", "driver", "coat", "kind", "from", "to"].forEach((k) => (ctx.s[k] = "")); ctx.rerender(); },
    print: (d, ctx) => printPrime(ctx.s),
  },
};

// One report for the accounts: days, dates and projects of each driver; m² per project with dates;
// where the bitumen was loaded and how much went into the tanker; kerosene; the dates gas went into the tanker; repairs.
export function printPrime(s) {
  const list = sprays(Object.assign({}, s, { coat: "" })).slice().reverse(), tt = C.primeTotals(list), P_ = byProject(list), D = byDriver(list).filter((d) => d.name !== "—");
  const R = recs(Object.assign({}, s, { kind: "" })).slice().reverse(), rt = C.tankTotals(R);
  const of = (k) => R.filter((e) => e.tk === k);
  const per = s.from || s.to ? fmtDate(s.from) + " – " + fmtDate(s.to) : "";
  const recBlock = (k, cols, row) => (of(k).length ? { title: t("tk_" + k), cols: [{ label: t("date") }].concat(cols, [{ label: t("waslNo") }, { label: t("project") }, { label: t("amount"), cls: "num" }]), rows: of(k).map((e) => [fmtDate(e.date)].concat(row(e), [esc(e.ref || ""), esc(e.project ? C.projectName(e.project) : t("overheadShort")), num(C.expCost(e))])), foot: [t("total")].concat(cols.map((c, i) => (i === cols.length - 1 && k !== "repair" ? L.tankQty({ qty: sum(of(k), (e) => e.qty), unit: of(k)[0].unit }) : "")), ["", "", money(sum(of(k), C.expCost))]) } : null);
  const text = [t("primeReport") + (s.project ? " · " + C.projectName(s.project) : ""), per]
    .concat(P_.map((x) => (x.pid ? C.projectName(x.pid) : "—") + ": " + [x.prime ? t("coat_prime") + " " + m2(x.prime) : "", x.tack ? t("coat_tack") + " " + m2(x.tack) : "", x.bitT ? tn(x.bitT) : ""].filter(Boolean).join(" · ")))
    .concat(D.map((d) => d.name + ": " + C.daysTxt(d.days)))
    .filter(Boolean).join("\n");
  report({
    title: s.driver ? t("primeReport") + " · " + esc(s.driver) : t("primeReport"),
    subtitle: [s.project ? esc(C.projectName(s.project)) : t("allProjects"), per ? `<span dir="ltr">${per}</span>` : ""].filter(Boolean).join(" · "),
    meta: [[t("coat_prime"), m2(tt.prime)], [t("coat_tack"), m2(tt.tack)], [t("bitT"), tonnes(tt.bitT)], [t("kerB"), num(tt.kerB, 1)], [t("workDays"), num(tt.days)], [t("kgPerM2"), kg(tt)]],
    blocks: [
      { title: t("primeByProject"), cols: [{ label: t("project") }, { label: t("from") }, { label: t("to") }, { label: t("coat_prime"), cls: "num" }, { label: t("coat_tack"), cls: "num" }, { label: t("bitT"), cls: "num" }, { label: t("kerB"), cls: "num" }, { label: t("workDays"), cls: "num" }], rows: P_.map((x) => [esc(x.pid ? C.projectName(x.pid) : "—"), fmtDate(x.first), fmtDate(x.last), x.prime ? num(x.prime) : "", x.tack ? num(x.tack) : "", x.bitT ? tonnes(x.bitT) : "", x.kerB ? num(x.kerB, 1) : "", num(x.days)]), foot: [t("total"), "", "", num(tt.prime), num(tt.tack), tonnes(tt.bitT), num(tt.kerB, 1), num(tt.days)] },
      D.length ? { title: t("primeDrivers"), cols: [{ label: t("primeDriver") }, { label: t("workDays"), cls: "num" }, { label: t("date") }, { label: t("project") }, { label: t("driverWage"), cls: "num" }], rows: D.map((d) => [esc(d.name) + " · " + (d.staff ? t("ourStaff") : t("hiredDriver")), num(d.days), d.dates.map(fmtDate).join("، "), d.projects.map((p) => esc(C.projectName(p))).join("، "), d.wage ? num(d.wage) : ""]) } : null,
      { title: t("details"), cols: [{ label: t("date") }, { label: t("project") }, { label: t("coat") }, { label: t("primeArea"), cls: "num" }, { label: t("bitT"), cls: "num" }, { label: t("kerB"), cls: "num" }, { label: t("primeDriver") }], rows: list.map((x) => [fmtDate(x.date), esc(C.projectName(x.project)), t("coat_" + C.coatOf(x)), num(x.area), x.bitT ? tonnes(x.bitT) : "", x.kerB ? num(x.kerB, 1) : "", esc(x.driver || "")]), foot: [t("total"), "", "", num(tt.area), tonnes(tt.bitT), num(tt.kerB, 1), ""] },
      recBlock("bitumen", [{ label: t("tkSource") }, { label: t("quantity"), cls: "num" }], (e) => [esc(e.source || ""), L.tankQty(e)]),
      recBlock("kerosene", [{ label: t("quantity"), cls: "num" }], (e) => [L.tankQty(e)]),
      recBlock("gas", [{ label: t("quantity"), cls: "num" }], (e) => [L.tankQty(e)]),
      recBlock("repair", [{ label: t("tkMechanic") }, { label: t("tkWork") }], (e) => [esc(e.mechanic || ""), esc(e.work || "")]),
      R.length ? { totals: [[t("tk_bitumen"), money(rt.by.bitumen || 0)], [t("tk_kerosene"), money(rt.by.kerosene || 0)], [t("tk_gas"), money(rt.by.gas || 0)], [t("tk_repair"), money(rt.by.repair || 0)], [t("total"), money(rt.amount), true]], title: t("receiptsTab") } : null,
    ].filter(Boolean),
    text,
    csv: { name: "prime_tack_coat", rows: [[t("date"), t("project"), t("coat"), t("primeArea"), t("bitT"), t("kerB"), t("primeDriver"), t("note")]].concat(list.map((x) => [fmtDate(x.date), C.projectName(x.project), t("coat_" + C.coatOf(x)), x.area, x.bitT, x.kerB, x.driver, x.note])) },
    filename: "prime_tack_coat",
  });
}
