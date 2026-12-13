// Dashboard: company overview for the owner.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { kpi, card, seg, progress, empty, icon, badge, btn } from "../ui.js";
import { columns, hbars, legend, spark } from "../charts.js";
import { esc, money, compact, num, pct, fmtDate, todayISO, periodRange, lastMonths, monthLabel, sum, tonnes, diffDays } from "../util.js";
import { projStatus } from "../parts.js";

const greet = () => { const h = new Date().getHours(); return h >= 4 && h < 12 ? "goodMorning" : h >= 12 && h < 17 ? "goodAfternoon" : "goodEvening"; };

const PERIODS = () => [["month", t("thisMonth")], ["lastmonth", t("lastMonth")], ["year", t("thisYear")], ["all", t("allTime")]];

export function alerts(projects = store.list("projects")) {
  const out = [];
  projects.filter(C.isActive).forEach((p) => {
    const st = C.projectStats(p);
    if (st.daysLeft != null && st.daysLeft < 0) out.push(["bad", "alert", t("alertOverdue", { p: p.name, n: -st.daysLeft }), "#/project/" + p.id]);
    else if (st.daysLeft != null && st.daysLeft <= 14) out.push(["warn", "clock", t("alertDueSoon", { p: p.name, n: st.daysLeft }), "#/project/" + p.id]);
    if (st.overBudget) out.push(["bad", "downTrend", t("alertOverBudget", { p: p.name }), "#/project/" + p.id + "/costs"]);
    if (st.timePct != null && st.workPct != null && st.timePct - st.workPct > 0.2) out.push(["warn", "clock", t("alertBehind", { p: p.name, a: pct(st.workPct), b: pct(st.timePct) }), "#/project/" + p.id]);
  });
  const old = todayISO();
  store.list("invoices").forEach((i) => {
    if (i.status !== "approved") return;
    const d = diffDays(i.date || old, old);
    if (d > 30) out.push(["warn", "invoice", t("alertCertUnpaid", { no: i.no || "", p: C.projectName(i.project), n: d }), "#/invoices"]);
  });
  const drv = C.driverAccounts().filter((a) => a.balance > 0);
  if (drv.length) out.push(["info", "driver", t("alertDriversOwed", { n: drv.length, v: money(sum(drv, (a) => a.balance)) }), "#/drivers"]);
  const stf = C.payroll().filter((a) => a.balance > 0);
  if (stf.length) out.push(["info", "users", t("alertStaffOwed", { n: stf.length, v: money(sum(stf, (a) => a.balance)) }), "#/staff/payroll"]);
  const sup = C.supplierAccounts().filter((a) => a.balance > 0);
  if (sup.length) out.push(["info", "supplier", t("alertSuppliersOwed", { n: sup.length, v: money(sum(sup, (a) => a.balance)) }), "#/suppliers"]);
  return out;
}

function recent() {
  const rows = [];
  const add = (col, ic, text, sub, v, href) => store.list(col).forEach((x) => rows.push({ at: x.updatedAt || x.createdAt || 0, ic, text: text(x), sub: sub(x), v: v(x), href: href(x) }));
  add("loads", "truck", (l) => t("actLoad", { d: l.driver || "", p: C.projectName(l.project) }), (l) => fmtDate(l.date) + " · " + L.matLabel(l.material), (l) => (l.unit === "meter" ? num(l.qty, 2) : tonnes(l.qty)) + " " + L.loadUnit(l.unit), () => "#/loads");
  add("expenses", "receipt", (e) => e.desc || L.catLabel(e.cat), (e) => fmtDate(e.date) + " · " + (e.project ? C.projectName(e.project) : t("overheadGeneral")), (e) => money(e.amount, e.cur), () => "#/expenses");
  add("payments", "wallet", (p) => t("actDriverPay", { d: p.driver }), (p) => fmtDate(p.date), (p) => money(p.amount), (p) => "#/driver/" + encodeURIComponent(p.driver));
  add("receipts", "inbox", (r) => t("actReceipt", { p: C.projectName(r.project) }), (r) => fmtDate(r.date), (r) => money(r.amount, r.cur), () => "#/invoices/receipts");
  add("daily", "daily", (d) => t("actDaily", { m: d.masul || "", p: C.projectName(d.project) }), (d) => fmtDate(d.date), (d) => num(d.count) + " " + t("loadsWord"), () => "#/daily");
  add("invoices", "invoice", (i) => t("actCert", { no: i.no || "", p: C.projectName(i.project) }), (i) => fmtDate(i.date), (i) => money(i.amount, (store.get("projects", i.project) || {}).cur), () => "#/invoices");
  return rows.sort((a, b) => b.at - a.at).slice(0, 8);
}

export default {
  title: () => t("dashboard"),
  render(ctx) {
    const s = ctx.s;
    const period = s.period || "month";
    const [from, to] = period === "all" ? ["", ""] : periodRange(period);
    const st = store.settings();
    const projects = store.list("projects");
    const active = projects.filter(C.isActive);
    const costs = C.allCosts(from, to);
    const earned = sum(projects, (p) => C.earned(p, from, to));
    const profit = earned - costs.total;
    const money_ = projects.map(C.projectMoney);
    const receivable = sum(money_, (m) => m.receivable);
    const received = sum(store.list("receipts").filter((r) => (!from || r.date >= from) && (!to || r.date <= to)), (r) => C.toIQD(r.amount, r.cur || (store.get("projects", r.project) || {}).cur));
    const contractActive = sum(active, (p) => C.contract(p).iqd);
    const owed = sum(C.driverAccounts(), (a) => Math.max(0, a.balance)) + sum(C.supplierAccounts(), (a) => Math.max(0, a.balance)) + sum(C.payroll(), (a) => Math.max(0, a.balance));

    if (!projects.length) {
      return `<div class="page-h"><div><h1>${t("welcome")}${st.company ? " · " + esc(st.company) : ""}</h1><div class="page-sub">${t("welcomeSub")}</div></div></div>
        ${empty({ ic: "road", title: t("noProjectsYet"), text: t("startWithProject"), action: store.canEdit() ? btn(t("newProject"), { kind: "primary", icon: "plus", act: "newProject" }) : "" })}`;
    }

    // monthly chart: last 6 months
    const months = lastMonths(6);
    const em = {}; projects.forEach((p) => { const m = C.earnedByMonth(p); for (const k in m) em[k] = (em[k] || 0) + m[k]; });
    const cm = C.costsByMonth();
    const chart = columns({
      labels: months.map((k) => monthLabel(k)),
      series: [{ name: t("workDone"), color: "--series-1", values: months.map((k) => em[k] || 0) }, { name: t("costs"), color: "--series-2", values: months.map((k) => cm[k] || 0) }],
      tipFmt: (v) => money(v),
    });
    const bd = C.breakdown(costs).map(([k, v]) => ({ label: L.costLabel(k), value: v, ic: icon(L.CAT_ICON[k] || "more") }));

    // today on site
    const today = todayISO();
    const lt = store.list("loads").filter((l) => l.date === today);
    const wt = store.list("work").filter((w) => w.date === today);
    const dt = store.list("daily").filter((d) => d.date === today);
    const ut = store.list("equse").filter((u) => u.date === today);

    const al = alerts(projects);
    const rc = recent();
    const activeSorted = active.map((p) => ({ p, st: C.projectStats(p) })).sort((a, b) => (a.st.daysLeft == null ? 1e9 : a.st.daysLeft) - (b.st.daysLeft == null ? 1e9 : b.st.daysLeft));

    return `
    <div class="page-h">
      <div><h1 class="hello"><span>${t(greet())}</span>${st.company ? `<b>${esc(st.company)}</b>` : ""}</h1><div class="page-sub">${t("todayIs")} <span dir="ltr">${fmtDate(today)}</span> · ${t("nActiveProjects", { n: active.length })}</div></div>
      <div class="page-a">${seg(PERIODS(), period, "period")}</div>
    </div>
    <div class="grid g-kpi">
      ${kpi({ label: t("activeProjects"), value: num(active.length), sub: t("contractValue") + ": " + compact(contractActive), ic: "road", tone: "brand", href: "#/projects" })}
      ${kpi({ label: t("workDone"), value: compact(earned), sub: t("workDoneSub"), ic: "up", tone: "info", tip: money(earned) + "\n" + t("trend6m"), spark: spark(months.map((k) => em[k] || 0), "--series-1") })}
      ${kpi({ label: t("totalCosts"), value: compact(costs.total), sub: t("costsSub"), ic: "receipt", tone: "warn", tip: money(costs.total) + "\n" + t("trend6m"), spark: spark(months.map((k) => cm[k] || 0), "--series-2") })}
      ${kpi({ label: t("profit"), value: `<span class="${profit < 0 ? "v-bad" : "v-good"}">${compact(profit)}</span>`, sub: earned > 0 ? t("margin") + " " + pct(profit / earned) : t("noWorkYet"), ic: profit < 0 ? "downTrend" : "up", tone: profit < 0 ? "bad" : "good", tip: money(profit) })}
      ${kpi({ label: t("receivable"), value: compact(receivable), sub: t("receivedInPeriod") + ": " + compact(received), ic: "inbox", tone: "info", tip: money(receivable), href: "#/invoices/accounts" })}
      ${kpi({ label: t("weOwe"), value: compact(owed), sub: t("weOweSub"), ic: "wallet", tone: owed > 0 ? "warn" : "good", tip: money(owed), href: "#/reports" })}
    </div>

    <div class="grid g-2 mt">
      ${card(t("workVsCosts"), legend([{ name: t("workDone"), color: "--series-1" }, { name: t("costs"), color: "--series-2" }]) + `<div class="mt">${chart}</div>`, { sub: t("last6Months") })}
      ${card(t("costBreakdown"), bd.length ? hbars(bd, { fmt: (v) => compact(v), color: "--series-2" }) : empty({ ic: "receipt", title: t("noCostsPeriod") }), { sub: PERIODS().find((x) => x[0] === period)[1] + " · " + money(costs.total) })}
    </div>

    <div class="grid g-2 mt">
      ${card(t("activeProjects"), activeSorted.length ? `<div class="list">${activeSorted.slice(0, 8).map(({ p, st: x }) => `
        <a class="li" href="#/project/${p.id}">
          <div class="li-ic">${icon("road")}</div>
          <div class="li-b"><div class="row" style="justify-content:space-between"><span class="li-t">${esc(p.name)}</span>${projStatus(p, x)}</div>
            <div class="pl"><span>${t("workDone")} <b>${x.workPct != null ? pct(x.workPct) : "—"}</b></span><span>${x.daysLeft != null ? (x.daysLeft >= 0 ? t("daysLeft", { n: x.daysLeft }) : t("daysOver", { n: -x.daysLeft })) : t("noDeadline")}</span></div>
            ${progress(x.workPct || 0, x.timePct != null && x.workPct != null && x.timePct - x.workPct > 0.2 ? "warn" : "good", t("workDone") + " " + (x.workPct != null ? pct(x.workPct) : "—") + (x.timePct != null ? "\n" + t("timeUsed") + " " + pct(x.timePct) : ""))}
          </div>
          <div class="li-v ${x.profit < 0 ? "v-bad" : ""}" data-tip="${t("profit")}: ${money(x.profit)}">${compact(x.profit)}</div>
        </a>`).join("")}</div>` : empty({ ic: "road", title: t("noActiveProjects") }), { actions: `<a class="btn btn-ghost btn-sm" href="#/projects">${t("viewAll")}${icon("next", "flip")}</a>` })}
      ${card(t("alerts"), al.length ? `<div class="list">${al.slice(0, 8).map(([tone, ic, text, href]) => `<a class="li" href="${href}"><div class="li-ic ${tone}">${icon(ic)}</div><div class="li-b"><div class="li-s" style="color:var(--ink-2)">${esc(text)}</div></div></a>`).join("")}</div>` : `<div class="empty" style="border:0">${icon("ok")}<div class="empty-t">${t("allGood")}</div></div>`, { sub: al.length ? t("nItems", { n: al.length }) : "" })}
    </div>

    <div class="grid g-2e mt">
      ${card(t("todayOnSite"), `<div class="grid g-2e" style="gap:10px">
          <div class="sum"><span>${t("loadsToday")}</span><b>${num(lt.length)}</b> <small class="muted">${tonnes(sum(lt.filter((l) => l.unit !== "meter"), (l) => l.qty))} ${t("u_tonneShort")}</small></div>
          <div class="sum"><span>${t("workersToday")}</span><b>${num(new Set(wt.map((w) => w.staff)).size)}</b> <small class="muted">${num(sum(wt, (w) => w.ot), 1)} ${t("otHoursShort")}</small></div>
          <div class="sum"><span>${t("dailyReports")}</span><b>${num(dt.length)}</b> <small class="muted">${num(sum(dt, (d) => d.count))} ${t("loadsWord")}</small></div>
          <div class="sum"><span>${t("machineUse")}</span><b>${num(sum(ut, (u) => u.qty), 1)}</b> <small class="muted">${compact(sum(ut, C.equCost))}</small></div>
        </div>`, { sub: fmtDate(today), actions: store.canEdit() ? `<button class="btn btn-ghost btn-sm" data-act="quick">${icon("plus")}<span>${t("quickAdd")}</span></button>` : "" })}
      ${card(t("recentActivity"), rc.length ? `<div class="list">${rc.map((r) => `<a class="li" href="${r.href}"><div class="li-ic">${icon(r.ic)}</div><div class="li-b"><div class="li-t">${esc(r.text)}</div><div class="li-s">${esc(r.sub)}</div></div><div class="li-v">${esc(r.v || "")}</div></a>`).join("")}</div>` : empty({}))}
    </div>`;
  },
  actions: {
    period: (d, ctx) => { ctx.s.period = d.v; ctx.rerender(); },
    newProject: async () => { (await import("../parts.js")).projectForm(); },
  },
};
