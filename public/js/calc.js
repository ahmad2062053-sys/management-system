// Business rules: costs, earned value, profit, balances. All totals are in IQD.
import * as store from "./store.js";
import { sum, inRange, todayISO, diffDays, monthKey, num } from "./util.js";
import { t } from "./i18n.js";

let ver = 0, idx = null;
store.onChange(() => { ver++; idx = null; });

export const cfg = () => store.settings();
export const rate = () => Number(cfg().usdRate) || 1310;
export const toIQD = (n, cur) => (Number(n) || 0) * (cur === "USD" ? rate() : 1);

const by = (arr, key) => {
  const m = {};
  arr.forEach((x) => { const k = x[key] || ""; (m[k] = m[k] || []).push(x); });
  return m;
};
function index() {
  if (idx) return idx;
  idx = {
    loads: by(store.list("loads"), "project"),
    work: by(store.list("work"), "project"),
    equse: by(store.list("equse"), "project"),
    exp: by(store.list("expenses"), "project"),
    daily: by(store.list("daily"), "project"),
    prime: by(store.list("prime"), "project"),
    paving: by(store.list("paving"), "project"),
    boq: by(store.list("boq"), "project"),
    prog: by(store.list("progress"), "project"),
    inv: by(store.list("invoices"), "project"),
    rec: by(store.list("receipts"), "project"),
  };
  return idx;
}
export const projectLoads = (pid) => index().loads[pid] || [];
export const projectWork = (pid) => index().work[pid] || [];
export const projectEquse = (pid) => index().equse[pid] || [];
export const projectExp = (pid) => index().exp[pid] || [];
export const projectDaily = (pid) => index().daily[pid] || [];
export const projectPrime = (pid) => index().prime[pid] || [];
export const projectPaving = (pid) => index().paving[pid] || [];
export const projectBoq = (pid) => (index().boq[pid] || []).slice().sort((a, b) => String(a.code || "").localeCompare(String(b.code || ""), undefined, { numeric: true }) || (a.createdAt || 0) - (b.createdAt || 0));
export const projectProg = (pid) => index().prog[pid] || [];
export const projectInv = (pid) => index().inv[pid] || [];
export const projectRec = (pid) => index().rec[pid] || [];

// ---------- single entries ----------
export const loadCost = (l) => Math.round((Number(l.qty) || 0) * (Number(l.price) || 0));
export const share = (w) => (w.share == null ? 1 : Number(w.share));
export const workBase = (w) => Math.round((Number(w.wage) || 0) * share(w));
export const workOT = (w) => Math.round((Number(w.wage) || 0) / (Number(cfg().otDiv) || 8) * (Number(w.ot) || 0));
export const workCost = (w) => workBase(w) + workOT(w);
export const equCost = (u) => Math.round(toIQD((Number(u.qty) || 0) * (Number(u.rate) || 0), u.cur));
export const expCost = (e) => Math.round(toIQD(e.amount, e.cur));
// a daily report's haulage cost (loads brought by a person in charge): the amount, or quantity × price
export const dailyCost = (d) => Math.round(d.amount !== "" && d.amount != null ? Number(d.amount) || 0 : (Number(d.qty) || 0) * (Number(d.price) || 0));
// Spraying (prime / tack coat). A driver on our staff is paid through attendance, so only a hired
// driver's wage counts here; the litre prices of the first version still count for old entries.
export const primeWage = (x) => (x.staff ? 0 : Math.round((x.days == null || x.days === "" ? 1 : Number(x.days) || 0) * (Number(x.wage) || 0)));
export const primeMat = (x) => Math.round((Number(x.bit) || 0) * (Number(x.bitPrice) || 0) + (Number(x.ker) || 0) * (Number(x.kerPrice) || 0));
export const primeCost = (x) => primeWage(x) + primeMat(x);
export const coatOf = (x) => (x.coat === "tack" ? "tack" : "prime");
export const daysTxt = (n) => t(Number(n) === 1 ? "nDayWork1" : "nDaysWork", { n: num(n, 1) });
export function primeTotals(list) {
  const o = { n: list.length, area: 0, prime: 0, tack: 0, bitT: 0, kerB: 0, days: 0, wage: 0, mat: 0, cost: 0 };
  const dd = new Set();
  list.forEach((x) => {
    const a = Number(x.area) || 0;
    o.area += a; o[coatOf(x)] += a; o.bitT += Number(x.bitT) || 0; o.kerB += Number(x.kerB) || 0;
    dd.add((x.driver || "") + "|" + x.date); o.wage += primeWage(x); o.mat += primeMat(x);
  });
  o.days = dd.size; o.cost = o.wage + o.mat;
  return o;
}
// Tanker receipts (liquid bitumen, kerosene, gas, repair) are kept as expenses with a "tk" kind
export const TANK_KINDS = ["bitumen", "kerosene", "gas", "repair"];
export const tankRecs = () => store.list("expenses").filter((e) => e.tk);
export function tankTotals(list) {
  const o = { bitumen: 0, kerosene: 0, gas: 0, repair: 0, amount: 0, n: list.length, by: {} };
  list.forEach((e) => {
    const v = expCost(e);
    if (e.tk !== "repair") o[e.tk] += Number(e.qty) || 0; else o.repair += v;
    o.amount += v; o.by[e.tk] = (o.by[e.tk] || 0) + v;
  });
  return o;
}
// Road layers recorded by m²: sub-base (crushed stone), then the asphalt layers laid by the paver:
// stabilizer (on the prime coat), then binder (on the tack coat)
export const LAYERS = ["subbase", "stab", "binder"];
export const layerOf = (x) => (x.layer === "binder" ? "binder" : x.layer === "subbase" ? "subbase" : "stab");
export const isAsphalt = (k) => k === "stab" || k === "binder";
// What the contract of a project includes. Projects saved before this choice existed include everything.
export const scopeOf = (p) => ({ subbase: !p || p.inSub !== false, stab: !p || p.inStab !== false, binder: !p || p.inBinder !== false });
export const projectLayers = (p) => { const sc = scopeOf(p); return LAYERS.filter((k) => sc[k]); };
export function pavingTotals(list) {
  const o = { n: list.length, area: 0, t: 0, subbase: 0, stab: 0, binder: 0, subbaseT: 0, stabT: 0, binderT: 0, asph: 0, loads: 0, days: 0 };
  const dd = new Set();
  list.forEach((x) => {
    const a = Number(x.area) || 0, tn = Number(x.tonnes) || 0, k = layerOf(x);
    o.area += a; o.t += tn; o[k] += a; o[k + "T"] += tn; if (isAsphalt(k)) o.asph += a; o.loads += Number(x.loads) || 0; if (x.date) dd.add(x.date);
  });
  o.days = dd.size;
  return o;
}
export const isActive = (p) => p.active !== false;

// ---------- project contract & progress ----------
export function contractQty(p) { return Number(p.cqty) || (p.unit === "m2" ? Number(p.area) || 0 : 0); }
// Every delivery to a project: truck loads (one ticket each) and the daily reports of the people in charge
export function deliveries(pid) {
  const loads = pid ? projectLoads(pid) : store.list("loads"), daily = pid ? projectDaily(pid) : store.list("daily");
  return loads.map((l) => ({ date: l.date, project: l.project, material: l.material, unit: l.unit, qty: Number(l.qty) || 0, n: 1, cost: loadCost(l) }))
    .concat(daily.map((d) => ({ date: d.date, project: d.project, material: d.material, unit: d.unit, qty: Number(d.qty) || 0, n: Number(d.count) || 0, cost: dailyCost(d) })));
}
export const usesLoads = (p) => (p.progSrc ? p.progSrc === "loads" : p.unit === "tonne");

// Executed quantity of the main contract item (projects without a BOQ)
export function mainDone(p, from, to) {
  if (usesLoads(p)) return sum(deliveries(p.id).filter((l) => l.unit !== "meter" && inRange(l.date, from, to)), (l) => l.qty);
  return sum(projectProg(p.id).filter((g) => !g.item && inRange(g.date, from, to)), (g) => g.qty);
}
export function itemDone(item, from, to) {
  return sum(projectProg(item.project).filter((g) => g.item === item.id && inRange(g.date, from, to)), (g) => g.qty);
}
// The BOQ drives the numbers only once at least one item has a price;
// until then the main item (unit price × loads/measurements) is used.
export const boqOn = (p) => projectBoq(p.id).some((i) => Number(i.rate) > 0);
// Contract value in the project currency and in IQD
export function contract(p) {
  const items = projectBoq(p.id);
  const v = boqOn(p) ? sum(items, (i) => (Number(i.qty) || 0) * (Number(i.rate) || 0)) : contractQty(p) * (Number(p.price) || 0);
  return { cur: p.cur || "IQD", value: v, iqd: toIQD(v, p.cur) };
}
// Value of work done (earned) in a date range, in IQD
export function earned(p, from, to) {
  const items = projectBoq(p.id);
  const v = boqOn(p) ? sum(items, (i) => itemDone(i, from, to) * (Number(i.rate) || 0)) : mainDone(p, from, to) * (Number(p.price) || 0);
  return Math.round(toIQD(v, p.cur));
}
// Earned value by month: { "2026-11": iqd }
export function earnedByMonth(p) {
  const out = {}, add = (d, v) => { const k = monthKey(d); if (k) out[k] = (out[k] || 0) + v; };
  const items = projectBoq(p.id);
  const f = p.cur === "USD" ? rate() : 1;
  if (boqOn(p)) {
    const r = {}; items.forEach((i) => (r[i.id] = Number(i.rate) || 0));
    projectProg(p.id).forEach((g) => { if (g.item && r[g.item] != null) add(g.date, (Number(g.qty) || 0) * r[g.item] * f); });
  } else if (usesLoads(p)) {
    deliveries(p.id).forEach((l) => { if (l.unit !== "meter") add(l.date, l.qty * (Number(p.price) || 0) * f); });
  } else {
    projectProg(p.id).forEach((g) => { if (!g.item) add(g.date, (Number(g.qty) || 0) * (Number(p.price) || 0) * f); });
  }
  return out;
}

// ---------- the road's stages, in the order they are done ----------
// sub-base → prime coat → stabilizer → tack coat → binder. A stage is done when its m² reach the road area,
// or when the project is finished. Only the layers in the project's contract are listed (a prime coat goes
// under any asphalt, a tack coat between stabilizer and binder), plus any stage that already has records.
export function roadStages(p) {
  const pid = p.id, road = Number(p.area) || 0, del = deliveries(pid);
  const span = (dates) => dates.filter(Boolean).reduce((o, d) => ({ first: !o.first || d < o.first ? d : o.first, last: d > o.last ? d : o.last }), { first: "", last: "" });
  const delOf = (m) => { const xs = del.filter((d) => d.material === m); return { n: sum(xs, (d) => d.n), t: sum(xs.filter((d) => d.unit !== "meter"), (d) => d.qty), m: sum(xs.filter((d) => d.unit === "meter"), (d) => d.qty), dates: xs.map((d) => d.date) }; };
  const pr = projectPrime(pid), pv = projectPaving(pid);
  const stage = (key, label, xs, o = {}) => {
    const dl = o.mat ? delOf(o.mat) : null, area = o.noArea ? 0 : sum(xs, (x) => Number(x.area) || 0);
    const sp = span(xs.map((x) => x.date).concat(dl ? dl.dates : []));
    const started = xs.length > 0 || !!(dl && (dl.n || dl.t || dl.m));
    const pct = !o.noArea && road && xs.length ? area / road : null;
    const state = !started ? "not" : (pct != null && pct >= 0.995) || !isActive(p) ? "done" : "on";
    return Object.assign({ key, label, n: xs.length, area, t: sum(xs, (x) => Number(x.tonnes) || 0), del: dl, pct, state }, sp);
  };
  const sc = scopeOf(p), want = { subbase: sc.subbase, prime: sc.stab || sc.binder, stab: sc.stab, tack: sc.stab && sc.binder, binder: sc.binder };
  const out = [
    stage("subbase", t("layer_subbase"), pv.filter((x) => layerOf(x) === "subbase"), { mat: "Sub-base" }),
    stage("prime", t("coat_prime"), pr.filter((x) => coatOf(x) === "prime")),
    stage("stab", t("layer_stab"), pv.filter((x) => layerOf(x) === "stab"), { mat: "Stabilizer" }),
    stage("tack", t("coat_tack"), pr.filter((x) => coatOf(x) === "tack")),
    stage("binder", t("layer_binder"), pv.filter((x) => layerOf(x) === "binder"), { mat: "Binder" }),
  ].filter((x) => want[x.key] || x.state !== "not");
  // a layer can only be finished on top of a finished one
  for (let i = out.length - 2; i >= 0; i--) if (out[i + 1].state === "done") out[i].state = "done";
  return out;
}

// ---------- costs ----------
export function projectCosts(pid, from, to) {
  const f = (x) => inRange(x.date || "", from, to);
  const haul = sum(projectLoads(pid).filter(f), loadCost) + sum(projectDaily(pid).filter(f), dailyCost);
  const pr = projectPrime(pid).filter(f);
  const labor = sum(projectWork(pid).filter(f), workCost) + sum(pr, primeWage);
  const equip = sum(projectEquse(pid).filter(f), equCost);
  const cats = {};
  projectExp(pid).filter(f).forEach((e) => { cats[e.cat || "other"] = (cats[e.cat || "other"] || 0) + expCost(e); });
  if (sum(pr, primeMat)) cats.materials = (cats.materials || 0) + sum(pr, primeMat);
  const exp = sum(Object.values(cats));
  return { haul, labor, equip, cats, exp, total: haul + labor + equip + exp };
}
// Company-wide costs (projects + general overhead) in a range
export function allCosts(from, to) {
  const f = (x) => inRange(x.date || "", from, to);
  const haul = sum(store.list("loads").filter(f), loadCost) + sum(store.list("daily").filter(f), dailyCost);
  const pr = store.list("prime").filter(f);
  const labor = sum(store.list("work").filter(f), workCost) + sum(pr, primeWage);
  const equip = sum(store.list("equse").filter(f), equCost);
  const cats = {};
  store.list("expenses").filter(f).forEach((e) => { cats[e.cat || "other"] = (cats[e.cat || "other"] || 0) + expCost(e); });
  if (sum(pr, primeMat)) cats.materials = (cats.materials || 0) + sum(pr, primeMat);
  const exp = sum(Object.values(cats));
  return { haul, labor, equip, cats, exp, total: haul + labor + equip + exp };
}
// Breakdown list for charts: [{key, label key, value}]
export function breakdown(c) {
  const rows = [["haul", c.haul], ["labor", c.labor], ["equip", c.equip]];
  Object.entries(c.cats).forEach(([k, v]) => {
    if (k === "labor") rows[1][1] += v;
    else if (k === "equipRent") rows[2][1] += v;
    else rows.push([k, v]);
  });
  return rows.filter((r) => r[1] > 0).sort((a, b) => b[1] - a[1]);
}

// Monthly costs: { "2026-11": iqd }
export function costsByMonth(pid) {
  const out = {}, add = (d, v) => { const k = monthKey(d); if (k) out[k] = (out[k] || 0) + v; };
  const pick = (col, key) => (pid ? (index()[key][pid] || []) : store.list(col));
  pick("loads", "loads").forEach((l) => add(l.date, loadCost(l)));
  pick("daily", "daily").forEach((d) => add(d.date, dailyCost(d)));
  pick("prime", "prime").forEach((x) => add(x.date, primeCost(x)));
  pick("work", "work").forEach((w) => add(w.date, workCost(w)));
  pick("equse", "equse").forEach((u) => add(u.date, equCost(u)));
  pick("expenses", "exp").forEach((e) => add(e.date, expCost(e)));
  return out;
}

// ---------- client money (certificates & payments) ----------
export function invNet(i) {
  const g = Number(i.amount) || 0;
  const ret = g * (Number(i.retPct) || 0) / 100;
  const tax = g * (Number(i.taxPct) || 0) / 100;
  const adv = Number(i.advance) || 0, oth = Number(i.other) || 0;
  return { gross: g, ret, tax, adv, oth, net: g - ret - tax - adv - oth };
}
export function projectMoney(p) {
  const cur = p.cur || "IQD";
  const inv = projectInv(p.id).filter((i) => i.status && i.status !== "draft");
  const certified = sum(inv, (i) => toIQD(i.amount, cur));
  const approved = inv.filter((i) => i.status === "approved" || i.status === "paid");
  const net = sum(approved, (i) => toIQD(invNet(i).net, cur));
  const retention = sum(inv, (i) => toIQD(invNet(i).ret, cur));
  const received = sum(projectRec(p.id), (r) => toIQD(r.amount, r.cur || cur));
  return { certified, net, retention, received, receivable: Math.max(0, net - received) };
}

// ---------- project summary ----------
export function projectStats(p, from, to) {
  const c = contract(p);
  const earnedAll = earned(p);
  const e = from || to ? earned(p, from, to) : earnedAll;
  const costs = projectCosts(p.id, from, to);
  const money = projectMoney(p);
  const today = todayISO();
  let timePct = null, daysLeft = null;
  if (p.deadline) daysLeft = diffDays(today, p.deadline);
  if (p.start && p.deadline) {
    const total = diffDays(p.start, p.deadline);
    timePct = total > 0 ? Math.max(0, Math.min(1, diffDays(p.start, today) / total)) : null;
  }
  const workPct = c.iqd > 0 ? Math.min(1, earnedAll / c.iqd) : null;
  const budget = toIQD(p.budget, p.cur);
  return {
    contract: c, earned: e, earnedAll, costs, money,
    profit: e - costs.total, margin: e > 0 ? (e - costs.total) / e : null,
    workPct, timePct, daysLeft, budget, overBudget: budget > 0 && projectCosts(p.id).total > budget,
  };
}

// ---------- drivers ----------
export function driverAccounts({ project, from, to } = {}) {
  const m = {};
  const get = (name) => (m[name] = m[name] || { name, truck: "", n: 0, t: 0, mt: 0, due: 0, paid: 0, last: "" });
  store.list("drivers").forEach((d) => { if (d.name) { const a = get(d.name); a.truck = d.truck || ""; a.reg = d; } });
  store.list("loads").forEach((l) => {
    if (!l.driver || (project && l.project !== project) || !inRange(l.date, from, to)) return;
    const a = get(l.driver);
    a.n++; if (l.unit === "meter") a.mt += Number(l.qty) || 0; else a.t += Number(l.qty) || 0;
    a.due += loadCost(l);
    if (!a.truck && l.truck) a.truck = l.truck;
    if (l.date > a.last) a.last = l.date;
  });
  store.list("payments").forEach((p) => {
    if (!p.driver || (project && p.project !== project) || !inRange(p.date, from, to)) return;
    get(p.driver).paid += Number(p.amount) || 0;
  });
  return Object.values(m).map((a) => Object.assign(a, { balance: a.due - a.paid }));
}
export function driverNames() {
  const s = new Set();
  store.list("drivers").forEach((d) => d.name && s.add(d.name));
  store.list("loads").forEach((l) => l.driver && s.add(l.driver));
  return Array.from(s).sort((a, b) => a.localeCompare(b));
}
export function truckOf(name) {
  const d = store.list("drivers").find((x) => x.name === name);
  if (d && d.truck) return d.truck;
  const l = store.list("loads").filter((x) => x.driver === name && x.truck).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  return l ? l.truck : "";
}

// ---------- staff ----------
export function payroll({ from, to, staff, project } = {}) {
  const m = {};
  store.list("staff").forEach((s) => (m[s.id] = { id: s.id, name: s.name, s, days: 0, base: 0, otH: 0, otPay: 0, total: 0, paid: 0, entries: 0 }));
  store.list("work").forEach((w) => {
    if ((staff && w.staff !== staff) || (project && w.project !== project) || !inRange(w.date, from, to)) return;
    const a = m[w.staff] || (m[w.staff] = { id: w.staff, name: w.name, days: 0, base: 0, otH: 0, otPay: 0, total: 0, paid: 0, entries: 0 });
    a.days += share(w); a.base += workBase(w); a.otH += Number(w.ot) || 0; a.otPay += workOT(w); a.total += workCost(w); a.entries++;
  });
  store.list("staffpay").forEach((p) => {
    if ((staff && p.staff !== staff) || !inRange(p.date, from, to) || !m[p.staff]) return;
    const v = Number(p.amount) || 0;
    if (p.kind === "deduction") m[p.staff].total -= v;
    else if (p.kind === "bonus") m[p.staff].total += v;
    else m[p.staff].paid += v;
  });
  return Object.values(m).map((a) => Object.assign(a, { balance: a.total - a.paid }));
}

// ---------- people in charge of drivers (masul): what they brought, what we owe them ----------
export function masulAccounts({ project, from, to } = {}) {
  const m = {};
  const get = (name) => (m[name] = m[name] || { name, n: 0, t: 0, mt: 0, days: new Set(), due: 0, paid: 0, last: "" });
  store.list("masuls").forEach((x) => { if (x.name) get(x.name).reg = x; });
  store.list("daily").forEach((d) => {
    if (!d.masul || (project && d.project !== project) || !inRange(d.date, from, to)) return;
    const a = get(d.masul);
    a.n += Number(d.count) || 0; a.days.add(d.date); a.due += dailyCost(d);
    if (d.unit === "meter") a.mt += Number(d.qty) || 0; else a.t += Number(d.qty) || 0;
    if (d.date > a.last) a.last = d.date;
  });
  store.list("masulpay").forEach((p) => { if (p.masul && (!project || !p.project || p.project === project) && inRange(p.date, from, to)) get(p.masul).paid += Number(p.amount) || 0; });
  return Object.values(m).map((a) => Object.assign(a, { balance: a.due - a.paid }));
}

// ---------- suppliers ----------
export function supplierAccounts() {
  const m = {};
  store.list("suppliers").forEach((s) => (m[s.id] = { id: s.id, name: s.name, s, bought: 0, credit: 0, paid: 0, n: 0, last: "" }));
  store.list("expenses").forEach((e) => {
    if (!e.supplier || !m[e.supplier]) return;
    const a = m[e.supplier], v = expCost(e);
    a.bought += v; a.n++;
    if (e.pay === "credit") a.credit += v;
    if (e.date > a.last) a.last = e.date;
  });
  store.list("suppay").forEach((p) => { if (m[p.supplier]) m[p.supplier].paid += toIQD(p.amount, p.cur); });
  return Object.values(m).map((a) => Object.assign(a, { balance: a.credit - a.paid }));
}

// ---------- equipment ----------
export function equipmentStats() {
  const m = {};
  store.list("equipment").forEach((e) => (m[e.id] = { e, qty: 0, cost: 0, fuelL: 0, fuel: 0, maint: 0 }));
  store.list("equse").forEach((u) => { if (m[u.equipment]) { m[u.equipment].qty += Number(u.qty) || 0; m[u.equipment].cost += equCost(u); } });
  store.list("expenses").forEach((x) => {
    if (!x.equipment || !m[x.equipment]) return;
    if (x.cat === "fuel") { m[x.equipment].fuel += expCost(x); m[x.equipment].fuelL += Number(x.qty) || 0; }
    else if (x.cat === "maintenance") m[x.equipment].maint += expCost(x);
  });
  return m;
}

// ---------- names ----------
export function projectName(id) { const p = store.get("projects", id); return p ? p.name : id ? "?" : ""; }
export function projectOpts(onlyActive, keep) {
  return store.list("projects").filter((p) => !onlyActive || isActive(p) || p.id === keep)
    .sort((a, b) => (isActive(b) - isActive(a)) || String(a.name).localeCompare(String(b.name))).map((p) => [p.id, p.name]);
}
export const nameOf = (col, id) => { const d = store.get(col, id); return d ? d.name : ""; };
export const optsOf = (col, keep) => store.list(col).filter((x) => x.active !== false || x.id === keep).sort((a, b) => String(a.name).localeCompare(String(b.name))).map((x) => [x.id, x.name]);
