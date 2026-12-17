// Report centre: company-wide printable reports.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, seg, filters, icon } from "../ui.js";
import { esc, money, num, pct, fmtDate, periodRange, lastMonths, monthLabel, sum, tonnes, inRange, todayISO, esc as e2 } from "../util.js";
import { report } from "../print.js";

const REPORTS = [
  ["pl", "reports", "rpPL", "rpPLSub"],
  ["monthly", "calendar", "rpMonthly", "rpMonthlySub"],
  ["costs", "receipt", "rpCosts", "rpCostsSub"],
  ["materials", "box", "rpMaterials", "rpMaterialsSub"],
  ["stages", "roller", "roadStages", "rpStagesSub"],
  ["masuls", "hat", "masulAccounts", "rpMasulsSub"],
  ["drivers", "driver", "rpDrivers", "rpDriversSub", true],
  ["payroll", "users", "rpPayroll", "rpPayrollSub"],
  ["suppliers", "supplier", "rpSuppliers", "rpSuppliersSub"],
  ["receivables", "inbox", "rpReceivables", "rpReceivablesSub"],
  ["equipment", "equipment", "rpEquipment", "rpEquipmentSub"],
  ["payables", "wallet", "rpPayables", "rpPayablesSub"],
];

function range(s) {
  const per = s.per || "month";
  return per === "custom" ? [s.from || "", s.to || ""] : per === "all" ? ["", ""] : periodRange(per);
}
const perText = (from, to) => (from || to ? `<span dir="ltr">${fmtDate(from) || "…"} – ${fmtDate(to) || "…"}</span>` : t("allTime"));

function run(key, s) {
  const [from, to] = range(s);
  const sub = perText(from, to) + (s.project ? " · " + esc(C.projectName(s.project)) : "");
  const projects = store.list("projects").filter((p) => !s.project || p.id === s.project);
  const R = (o) => report(Object.assign({ subtitle: sub }, o));
  switch (key) {
    case "pl": {
      const rows = projects.map((p) => { const st = C.projectStats(p, from, to); return { p, st }; }).filter((x) => x.st.earned || x.st.costs.total || C.isActive(x.p));
      const over = s.project ? null : C.allCosts(from, to).total - sum(store.list("projects"), (p) => C.projectCosts(p.id, from, to).total);
      const E = sum(rows, (x) => x.st.earned), K = sum(rows, (x) => x.st.costs.total);
      return R({
        title: t("rpPL"),
        blocks: [
          { cols: [{ label: t("project") }, { label: t("workDone"), cls: "num" }, { label: t("cost_haul"), cls: "num" }, { label: t("cost_labor"), cls: "num" }, { label: t("cost_equip"), cls: "num" }, { label: t("otherCosts"), cls: "num" }, { label: t("totalCosts"), cls: "num" }, { label: t("profit"), cls: "num" }, { label: t("margin"), cls: "num" }],
            rows: rows.map(({ p, st }) => [esc(p.name), num(st.earned), num(st.costs.haul), num(st.costs.labor), num(st.costs.equip), num(st.costs.exp), num(st.costs.total), num(st.profit), st.margin != null ? pct(st.margin) : "—"]),
            foot: [t("total"), num(E), num(sum(rows, (x) => x.st.costs.haul)), num(sum(rows, (x) => x.st.costs.labor)), num(sum(rows, (x) => x.st.costs.equip)), num(sum(rows, (x) => x.st.costs.exp)), num(K), num(E - K), E ? pct((E - K) / E) : "—"] },
          over != null ? { totals: [[t("projectsProfit"), money(E - K)], [t("overheadCosts"), "− " + money(over)], [t("netProfit"), money(E - K - over), true]] } : null,
        ].filter(Boolean),
        csv: { name: "profit_loss", rows: [[t("project"), t("workDone"), t("cost_haul"), t("cost_labor"), t("cost_equip"), t("otherCosts"), t("totalCosts"), t("profit")]].concat(rows.map(({ p, st }) => [p.name, st.earned, st.costs.haul, st.costs.labor, st.costs.equip, st.costs.exp, st.costs.total, st.profit])) },
        filename: "profit_loss",
      });
    }
    case "monthly": {
      const months = lastMonths(12);
      const em = {}; projects.forEach((p) => { const m = C.earnedByMonth(p); for (const k in m) em[k] = (em[k] || 0) + m[k]; });
      const cm = s.project ? C.costsByMonth(s.project) : C.costsByMonth();
      const rec = {}; store.list("receipts").filter((r) => !s.project || r.project === s.project).forEach((r) => { const k = (r.date || "").slice(0, 7); rec[k] = (rec[k] || 0) + C.toIQD(r.amount, r.cur || (store.get("projects", r.project) || {}).cur); });
      return R({
        title: t("rpMonthly"), subtitle: t("last12Months") + (s.project ? " · " + esc(C.projectName(s.project)) : ""),
        blocks: [{ cols: [{ label: t("month") }, { label: t("workDone"), cls: "num" }, { label: t("costs"), cls: "num" }, { label: t("profit"), cls: "num" }, { label: t("received"), cls: "num" }], rows: months.map((k) => [monthLabel(k, true), num(em[k] || 0), num(cm[k] || 0), num((em[k] || 0) - (cm[k] || 0)), num(rec[k] || 0)]), foot: [t("total"), num(sum(months, (k) => em[k] || 0)), num(sum(months, (k) => cm[k] || 0)), num(sum(months, (k) => (em[k] || 0) - (cm[k] || 0))), num(sum(months, (k) => rec[k] || 0))] }],
        csv: { name: "monthly", rows: [[t("month"), t("workDone"), t("costs"), t("profit"), t("received")]].concat(months.map((k) => [k, em[k] || 0, cm[k] || 0, (em[k] || 0) - (cm[k] || 0), rec[k] || 0])) },
        filename: "monthly_summary",
      });
    }
    case "costs": {
      const c = s.project ? C.projectCosts(s.project, from, to) : C.allCosts(from, to);
      const rows = C.breakdown(c);
      return R({
        title: t("rpCosts"),
        blocks: [{ cols: [{ label: t("costType") }, { label: t("amount"), cls: "num" }, { label: "%", cls: "num" }], rows: rows.map(([k, v]) => [L.costLabel(k), num(v), c.total ? pct(v / c.total) : ""]), foot: [t("total"), money(c.total), "100%"] }],
        csv: { name: "costs", rows: [[t("costType"), t("amount")]].concat(rows.map(([k, v]) => [L.costLabel(k), v])) },
        filename: "cost_breakdown",
      });
    }
    case "materials": {
      const g = {};
      C.deliveries().filter((l) => (!s.project || l.project === s.project) && inRange(l.date, from, to)).forEach((l) => {
        const k = l.project + "|" + (l.material || "—") + "|" + (l.unit || "tonne");
        const x = (g[k] = g[k] || { p: l.project, m: l.material, u: l.unit, n: 0, q: 0, v: 0 }); x.n += l.n; x.q += l.qty; x.v += l.cost;
      });
      const rows = Object.values(g).sort((a, b) => C.projectName(a.p).localeCompare(C.projectName(b.p)) || b.q - a.q);
      return R({
        title: t("rpMaterials"),
        blocks: [{ cols: [{ label: t("project") }, { label: t("material") }, { label: t("loadCount"), cls: "num" }, { label: t("quantity"), cls: "num" }, { label: t("haulCost"), cls: "num" }], rows: rows.map((x) => [esc(C.projectName(x.p)), esc(L.matLabel(x.m)), num(x.n), (x.u === "meter" ? num(x.q, 2) : tonnes(x.q)) + " " + L.loadUnit(x.u), num(x.v)]), foot: [t("total"), "", num(sum(rows, (x) => x.n)), "", money(sum(rows, (x) => x.v))] }],
        csv: { name: "materials", rows: [[t("project"), t("material"), t("loadCount"), t("unit"), t("quantity"), t("haulCost")]].concat(rows.map((x) => [C.projectName(x.p), L.matLabel(x.m), x.n, L.loadUnit(x.u), x.q, x.v])) },
        filename: "material_deliveries",
      });
    }
    case "stages": {
      // where each road stands today: every stage's quantity, share of the road area and state (all dates)
      const rows = projects.map((p) => ({ p, S: C.roadStages(p) })).filter((x) => C.isActive(x.p) || x.S.some((g) => g.state !== "not"));
      const st = { done: "stgDone", on: "stgOn", not: "stgNot" };
      const cell = (g) => {
        if (g.state === "not") return "—";
        if (!g.key) return `<small class="muted">${t("notInContract")}</small>`;
        const q = g.area ? num(g.area) + " " + t("unit_m2") : g.key === "subbase" && g.del && g.del.t ? tonnes(g.del.t) + " " + t("u_tonneShort") : "";
        return [q, g.pct != null && g.area ? pct(g.pct) : "", `<small>${t(st[g.state])}${g.last ? ` · <span dir="ltr">${fmtDate(g.last)}</span>` : ""}</small>`].filter(Boolean).join("<br>");
      };
      // one column per stage any listed project has; a project whose contract leaves a stage out says so
      const KEYS = ["subbase", "prime", "stab", "tack", "binder"].filter((k) => rows.some(({ S }) => S.some((g) => g.key === k)));
      const heads = KEYS.map((k) => { const g = rows.map(({ S }) => S.find((x) => x.key === k)).find(Boolean); return { label: String(g.label).replace(/\s*\(.*\)\s*$/, ""), cls: "num" }; });
      rows.forEach((r) => (r.S = KEYS.map((k) => r.S.find((g) => g.key === k) || {})));
      return R({
        title: t("roadStages"), subtitle: `<span dir="ltr">${fmtDate(todayISO())}</span>` + (s.project ? " · " + esc(C.projectName(s.project)) : ""),
        blocks: [{ cols: [{ label: t("project") }, { label: t("roadArea"), cls: "num" }].concat(heads), rows: rows.map(({ p, S }) => [esc(p.name), p.area ? num(p.area) : ""].concat(S.map(cell))) }],
        csv: { name: "road_stages", rows: [[t("project"), t("roadArea")].concat(heads.map((h) => h.label))].concat(rows.map(({ p, S }) => [p.name, p.area || ""].concat(S.map((g) => (g.area || (g.key === "subbase" && g.del ? g.del.t : "")) || "")))) },
        filename: "road_stages",
      });
    }
    case "masuls": {
      const rows = C.masulAccounts({ project: s.project, from, to }).filter((a) => a.n || a.t || a.mt || a.paid).sort((a, b) => b.balance - a.balance);
      const q = (a) => [a.t ? tonnes(a.t) + " " + t("u_tonneShort") : "", a.mt ? num(a.mt, 2) + " " + t("u_meterShort") : ""].filter(Boolean).join(" + ");
      const tot = { t: sum(rows, (a) => a.t), mt: sum(rows, (a) => a.mt) };
      return R({
        title: t("masulAccounts"),
        blocks: [{ cols: [{ label: t("inCharge") }, { label: t("days"), cls: "num" }, { label: t("loadCount"), cls: "num" }, { label: t("quantity"), cls: "num" }, { label: t("totalDue"), cls: "num" }, { label: t("paid"), cls: "num" }, { label: t("remaining"), cls: "num" }], rows: rows.map((a) => [esc(a.name), num(a.days.size), a.n ? num(a.n) : "", q(a), num(a.due), num(a.paid), num(a.balance)]), foot: [t("total"), "", num(sum(rows, (a) => a.n)), q(tot), num(sum(rows, (a) => a.due)), num(sum(rows, (a) => a.paid)), money(sum(rows, (a) => a.balance))] }],
        csv: { name: "people_in_charge", rows: [[t("inCharge"), t("days"), t("loadCount"), t("tonnes"), t("u_meter"), t("totalDue"), t("paid"), t("remaining")]].concat(rows.map((a) => [a.name, a.days.size, a.n, a.t, a.mt, a.due, a.paid, a.balance])) },
        filename: "people_in_charge",
      });
    }
    case "drivers": {
      const rows = C.driverAccounts({ project: s.project, from, to }).filter((a) => a.n || a.paid).sort((a, b) => b.balance - a.balance);
      return R({
        title: t("rpDrivers"),
        blocks: [{ cols: [{ label: t("driver") }, { label: t("truckNo") }, { label: t("loadCount"), cls: "num" }, { label: t("tonnes"), cls: "num" }, { label: t("totalDue"), cls: "num" }, { label: t("paid"), cls: "num" }, { label: t("remaining"), cls: "num" }], rows: rows.map((a) => [esc(a.name), esc(a.truck || ""), num(a.n), tonnes(a.t), num(a.due), num(a.paid), num(a.balance)]), foot: [t("total"), "", num(sum(rows, (a) => a.n)), tonnes(sum(rows, (a) => a.t)), num(sum(rows, (a) => a.due)), num(sum(rows, (a) => a.paid)), money(sum(rows, (a) => a.balance))] }],
        csv: { name: "drivers", rows: [[t("driver"), t("truckNo"), t("loadCount"), t("tonnes"), t("totalDue"), t("paid"), t("remaining")]].concat(rows.map((a) => [a.name, a.truck, a.n, a.t, a.due, a.paid, a.balance])) },
        filename: "driver_balances",
      });
    }
    case "payroll": {
      const rows = C.payroll({ from, to, project: s.project }).filter((a) => a.entries || a.paid);
      return R({
        title: t("rpPayroll"),
        blocks: [{ cols: [{ label: t("staffMember") }, { label: t("days"), cls: "num" }, { label: t("basePay"), cls: "num" }, { label: t("otHours"), cls: "num" }, { label: t("otPay"), cls: "num" }, { label: t("totalEarned"), cls: "num" }, { label: t("paid"), cls: "num" }, { label: t("remaining"), cls: "num" }], rows: rows.map((a) => [esc(a.name), num(a.days, 2), num(a.base), num(a.otH, 1), num(a.otPay), num(a.total), num(a.paid), num(a.balance)]), foot: [t("total"), num(sum(rows, (a) => a.days), 2), num(sum(rows, (a) => a.base)), num(sum(rows, (a) => a.otH), 1), num(sum(rows, (a) => a.otPay)), money(sum(rows, (a) => a.total)), num(sum(rows, (a) => a.paid)), money(sum(rows, (a) => a.balance))] }],
        csv: { name: "payroll", rows: [[t("staffMember"), t("days"), t("basePay"), t("otHours"), t("otPay"), t("totalEarned"), t("paid"), t("remaining")]].concat(rows.map((a) => [a.name, a.days, a.base, a.otH, a.otPay, a.total, a.paid, a.balance])) },
        filename: "payroll",
      });
    }
    case "suppliers": {
      const rows = C.supplierAccounts().filter((a) => a.bought || a.paid).sort((a, b) => b.balance - a.balance);
      return R({
        title: t("rpSuppliers"), subtitle: t("allTime"),
        blocks: [{ cols: [{ label: t("supplierName") }, { label: t("totalPurchases"), cls: "num" }, { label: t("onCredit"), cls: "num" }, { label: t("paid"), cls: "num" }, { label: t("remaining"), cls: "num" }], rows: rows.map((a) => [esc(a.name), num(a.bought), num(a.credit), num(a.paid), num(a.balance)]), foot: [t("total"), num(sum(rows, (a) => a.bought)), num(sum(rows, (a) => a.credit)), num(sum(rows, (a) => a.paid)), money(sum(rows, (a) => a.balance))] }],
        csv: { name: "suppliers", rows: [[t("supplierName"), t("totalPurchases"), t("onCredit"), t("paid"), t("remaining")]].concat(rows.map((a) => [a.name, a.bought, a.credit, a.paid, a.balance])) },
        filename: "supplier_balances",
      });
    }
    case "receivables": {
      const rows = projects.map((p) => Object.assign({ p, c: C.contract(p).iqd }, C.projectMoney(p))).filter((a) => a.certified || a.received);
      return R({
        title: t("rpReceivables"), subtitle: t("allTime"),
        blocks: [{ cols: [{ label: t("project") }, { label: t("client") }, { label: t("certified"), cls: "num" }, { label: t("netApproved"), cls: "num" }, { label: t("received"), cls: "num" }, { label: t("retentionHeld"), cls: "num" }, { label: t("receivable"), cls: "num" }], rows: rows.map((a) => [esc(a.p.name), esc(a.p.client || ""), num(a.certified), num(a.net), num(a.received), num(a.retention), num(a.receivable)]), foot: [t("total"), "", num(sum(rows, (a) => a.certified)), num(sum(rows, (a) => a.net)), num(sum(rows, (a) => a.received)), num(sum(rows, (a) => a.retention)), money(sum(rows, (a) => a.receivable))] }],
        filename: "receivables",
      });
    }
    case "equipment": {
      const g = {};
      store.list("equse").filter((u) => (!s.project || u.project === s.project) && inRange(u.date, from, to)).forEach((u) => { const x = (g[u.equipment] = g[u.equipment] || { q: 0, v: 0, days: new Set() }); x.q += Number(u.qty) || 0; x.v += C.equCost(u); x.days.add(u.date); });
      const fuel = {}; store.list("expenses").filter((x) => x.equipment && (!s.project || x.project === s.project) && inRange(x.date, from, to)).forEach((x) => { const f = (fuel[x.equipment] = fuel[x.equipment] || { l: 0, v: 0, m: 0 }); if (x.cat === "fuel") { f.l += Number(x.qty) || 0; f.v += C.expCost(x); } else f.m += C.expCost(x); });
      const ids = Array.from(new Set(Object.keys(g).concat(Object.keys(fuel))));
      const rows = ids.map((id) => ({ e: store.get("equipment", id) || { name: "?" }, u: g[id] || { q: 0, v: 0, days: new Set() }, f: fuel[id] || { l: 0, v: 0, m: 0 } }));
      return R({
        title: t("rpEquipment"),
        blocks: [{ cols: [{ label: t("machine") }, { label: t("days"), cls: "num" }, { label: t("usageQty"), cls: "num" }, { label: t("usageCost"), cls: "num" }, { label: t("fuelLiters"), cls: "num" }, { label: t("fuel"), cls: "num" }, { label: t("maintenance"), cls: "num" }, { label: t("total"), cls: "num" }], rows: rows.map((x) => [esc(x.e.name), num(x.u.days.size), num(x.u.q, 1), num(x.u.v), num(x.f.l), num(x.f.v), num(x.f.m), num(x.u.v + x.f.v + x.f.m)]), foot: [t("total"), "", "", num(sum(rows, (x) => x.u.v)), num(sum(rows, (x) => x.f.l)), num(sum(rows, (x) => x.f.v)), num(sum(rows, (x) => x.f.m)), money(sum(rows, (x) => x.u.v + x.f.v + x.f.m))] }],
        filename: "equipment",
      });
    }
    case "payables": {
      const d = C.driverAccounts().filter((a) => a.balance > 0), sp = C.supplierAccounts().filter((a) => a.balance > 0), st = C.payroll().filter((a) => a.balance > 0), ma = C.masulAccounts().filter((a) => a.balance > 0);
      const rows = d.map((a) => [t("driver"), esc(a.name), num(a.balance)]).concat(ma.map((a) => [t("inCharge"), esc(a.name), num(a.balance)])).concat(sp.map((a) => [t("supplier"), esc(a.name), num(a.balance)])).concat(st.map((a) => [t("staffMember"), esc(a.name), num(a.balance)]));
      const tot = sum(d, (a) => a.balance) + sum(ma, (a) => a.balance) + sum(sp, (a) => a.balance) + sum(st, (a) => a.balance);
      return R({
        title: t("rpPayables"), subtitle: t("allTime"),
        blocks: [{ cols: [{ label: t("type") }, { label: t("name") }, { label: t("remaining"), cls: "num" }], rows, foot: [t("total"), "", money(tot)] }, { totals: [[t("drivers"), money(sum(d, (a) => a.balance))], [t("peopleInCharge"), money(sum(ma, (a) => a.balance))], [t("suppliers"), money(sum(sp, (a) => a.balance))], [t("staff"), money(sum(st, (a) => a.balance))], [t("weOwe"), money(tot), true]] }],
        filename: "payables",
      });
    }
  }
}

export default {
  title: () => t("reports"),
  render(ctx) {
    const s = ctx.s, per = s.per || "month";
    return pageHead(t("reports"), { sub: t("reportsSub") })
      + `<div class="row" style="margin-bottom:12px">${seg([["month", t("thisMonth")], ["lastmonth", t("lastMonth")], ["quarter", t("last3m")], ["year", t("thisYear")], ["all", t("allTime")], ["custom", t("customRange")]], per, "per")}</div>`
      + filters([{ type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), all: t("allProjects"), v: s.project }]
        .concat(per === "custom" ? [{ type: "date", k: "from", label: t("from"), v: s.from }, { type: "date", k: "to", label: t("to"), v: s.to }] : []))
      + `<div class="grid g-3">${REPORTS.filter((r) => !r[4] || store.tickets()).map(([k, ic, tk, sk]) => `<button type="button" class="pcard" style="text-align:start;cursor:pointer;font:inherit;color:inherit" data-act="run" data-k="${k}">
          <div class="row" style="gap:12px"><div class="li-ic">${icon(ic)}</div><div style="flex:1;min-width:0"><h3 style="font-size:15px">${t(tk)}</h3><div class="muted" style="font-size:13px">${t(sk)}</div></div>${icon("print")}</div>
        </button>`).join("")}</div>`;
  },
  actions: {
    per: (d, ctx) => { ctx.s.per = d.v; ctx.rerender(); },
    run: (d, ctx) => run(d.k, ctx.s),
  },
};
