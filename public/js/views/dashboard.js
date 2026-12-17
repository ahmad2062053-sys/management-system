// Dashboard: company overview for the owner.
import { t, lang } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { kpi, card, seg, progress, empty, icon, badge, btn } from "../ui.js";
import { columns, legend, spark, stackRows } from "../charts.js";
import { esc, money, compact, num, pct, fmtDate, todayISO, periodRange, lastMonths, monthLabel, sum, tonnes, diffDays, addDays } from "../util.js";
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
  const mas = C.masulAccounts().filter((a) => a.balance > 0);
  if (mas.length) out.push(["info", "hat", t("alertMasulsOwed", { n: mas.length, v: money(sum(mas, (a) => a.balance)) }), "#/daily"]);
  const sup = C.supplierAccounts().filter((a) => a.balance > 0);
  if (sup.length) out.push(["info", "supplier", t("alertSuppliersOwed", { n: sup.length, v: money(sum(sup, (a) => a.balance)) }), "#/suppliers"]);
  return out;
}

// ---------- what was done on a day, project by project ----------
function dayPanel(s) {
  const yday = s.day === "yesterday", d = yday ? addDays(todayISO(), -1) : todayISO();
  const on = (x) => x.date === d;
  const by = {};
  const grp = (pid) => (by[pid || ""] = by[pid || ""] || { pid: pid || "", loads: [], work: [], equse: [], exps: [], daily: [], prime: [], paving: [], who: new Set() });
  const take = (col, key) => store.list(col).filter(on).forEach((x) => { const g = grp(x.project); g[key].push(x); const w = x.createdBy || x.updatedBy; if (w) g.who.add(w); });
  take("loads", "loads"); take("work", "work"); take("equse", "equse"); take("expenses", "exps"); take("daily", "daily"); take("prime", "prime"); take("paving", "paving");
  const groups = Object.values(by).map((g) => Object.assign(g, { cost: sum(g.loads, C.loadCost) + sum(g.daily, C.dailyCost) + sum(g.prime, C.primeCost) + sum(g.work, C.workCost) + sum(g.equse, C.equCost) + sum(g.exps, C.expCost) }))
    .sort((a, b) => (a.pid === "") - (b.pid === "") || b.cost - a.cost);
  const all = (k) => groups.flatMap((g) => g[k]);
  const L_ = all("loads"), W = all("work"), U = all("equse"), X = all("exps"), D = all("daily");
  const tn = sum(L_.filter((l) => l.unit !== "meter"), (l) => l.qty) + sum(D.filter((x) => x.unit !== "meter"), (x) => Number(x.qty) || 0);
  const staffN = new Set(W.map((w) => w.staff)).size, otH = sum(W, (w) => Number(w.ot) || 0);
  const machN = new Set(U.map((u) => u.equipment)).size;
  const sep = lang() === "en" ? ", " : "، ";
  const loadsTxt = (n) => num(n) + " " + t(n === 1 ? "loadWord1" : "loadsWord");
  const tile = (ic, label, value, sub, tone) => `<div class="dsum-i"><span class="dsum-ic ${tone}">${icon(ic)}</span><div class="dsum-b"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ""}</div></div>`;
  const tiles = `<div class="dsum">
    ${tile("truck", t("loads"), num(L_.length + sum(D, (x) => Number(x.count) || 0)), tn ? tonnes(tn) + " " + t("u_tonneShort") : "", "info")}
    ${tile("users", t("staff"), num(staffN), otH ? num(otH, 1) + " " + t("otHoursShort") : "", "good")}
    ${tile("equipment", t("equipment"), num(machN), U.length ? compact(sum(U, C.equCost)) : "", "")}
    ${tile("receipt", t("dayExpenses"), compact(sum(X, C.expCost)), X.length ? t("nItems", { n: X.length }) : "", "warn")}
    ${tile("money", t("dayTotalCost"), compact(sum(groups, (g) => g.cost)), "", "brand")}
  </div>`;
  const chip = (ic, text, tip) => `<span class="chip"${tip ? ` data-tip="${esc(tip)}"` : ""}>${icon(ic)}<span>${text}</span></span>`;
  const body = groups.length ? `<div class="dproj">${groups.map((g) => {
    const gt = sum(g.loads.filter((l) => l.unit !== "meter"), (l) => l.qty);
    const sn = new Set(g.work.map((w) => w.staff)).size, oh = sum(g.work, (w) => Number(w.ot) || 0);
    const machines = Array.from(new Set(g.equse.map((u) => C.nameOf("equipment", u.equipment)).filter(Boolean)));
    const meals = g.exps.filter((x) => x.meal), other = g.exps.filter((x) => !x.meal);
    const chips = [
      g.loads.length ? chip("truck", loadsTxt(g.loads.length) + (gt ? " · " + tonnes(gt) + " " + t("u_tonneShort") : ""), Array.from(new Set(g.loads.map((l) => L.matLabel(l.material)))).join(sep)) : "",
      ...["prime", "tack"].map((c) => { const xs = g.prime.filter((x) => C.coatOf(x) === c); return xs.length ? chip("spray", t("coat_" + c) + " · " + num(sum(xs, (x) => Number(x.area) || 0)) + " " + t("unit_m2"), xs.map((x) => [x.driver, x.bitT ? tonnes(x.bitT) + " " + t("u_tonneShort") : ""].filter(Boolean).join(" · ")).filter(Boolean).join("\n")) : ""; }),
      ...C.LAYERS.map((k) => { const xs = g.paving.filter((x) => C.layerOf(x) === k), tt = sum(xs, (x) => Number(x.tonnes) || 0); return xs.length ? chip("roller", t("layer_" + k) + " · " + num(sum(xs, (x) => Number(x.area) || 0)) + " " + t("unit_m2"), tt ? tonnes(tt) + " " + t("u_tonneShort") : "") : ""; }),
      sn ? chip("users", t("nStaff", { n: sn }) + (oh ? " · " + num(oh, 1) + " " + t("otHoursShort") : ""), g.work.map((w) => w.name).filter(Boolean).join(sep)) : "",
      machines.length ? chip("equipment", machines.map(esc).join(sep)) : "",
      meals.length ? chip("meal", Array.from(new Set(meals.map((m) => t("meal_" + m.meal)))).join(" + ") + " · " + compact(sum(meals, C.expCost))) : "",
      other.length ? chip("receipt", t("expenses") + " · " + compact(sum(other, C.expCost)), other.map((x) => L.expDesc(x) + ": " + money(x.amount, x.cur)).join("\n")) : "",
    ].join("");
    const notes = g.daily.map((x) => `<div class="dproj-note">${icon("daily")}<div><b><bdi>${esc(x.masul || t("dailyReport"))}</bdi></b>${x.count ? " · " + loadsTxt(Number(x.count)) : ""}${x.qty ? ` · <span class="nowrap">${x.unit === "meter" ? num(x.qty, 2) + " " + t("u_meterShort") : tonnes(x.qty) + " " + t("u_tonneShort")}</span>` : ""}${C.dailyCost(x) ? ` · <span class="nowrap">${compact(C.dailyCost(x))}</span>` : ""}${x.workers ? " · " + t("nStaff", { n: x.workers }) : ""}${x.note ? `<div>${esc(x.note)}</div>` : ""}</div></div>`).join("");
    const name = g.pid ? esc(C.projectName(g.pid)) : t("overheadShort");
    return `<div class="dproj-i">
      <a class="dproj-h" ${g.pid ? `href="#/project/${esc(g.pid)}"` : `href="#/expenses"`}><span class="li-ic">${icon(g.pid ? "road" : "receipt")}</span><b>${name}</b><span class="grow"></span><span class="dproj-c" data-tip="${esc(t("dayCost") + ": " + money(g.cost))}">${compact(g.cost)}</span></a>
      <div class="dproj-chips">${chips}</div>${notes}
      ${g.who.size ? `<div class="dproj-by">${icon("user")}${t("recordedBy", { u: Array.from(g.who).map((w) => `<bdi>${esc(w)}</bdi>`).join(sep) })}</div>` : ""}
    </div>`;
  }).join("")}</div>` : `<div class="dempty">${icon("clock")}<div><b>${t(yday ? "nothingYesterday" : "nothingToday")}</b><span>${t("nothingTodayHelp")}</span></div>${store.canEdit() && !yday ? `<button class="btn btn-primary btn-sm" data-act="quick">${icon("plus")}<span>${t("quickAdd")}</span></button>` : ""}</div>`;
  return card(t(yday ? "yesterdayOnSite" : "todayOnSite"), tiles + body, {
    cls: "today-card",
    sub: `<span dir="ltr">${fmtDate(d)}</span>`,
    actions: seg([["today", t("today")], ["yesterday", t("yesterday")]], yday ? "yesterday" : "today", "day") + btn(t("siteReportShort"), { kind: "primary", sm: true, icon: "download", act: "siteReport", data: { d } }),
  });
}

// ---------- costs split by project ----------
function costsByProject(projects, from, to) {
  const groups = L.COST_GROUPS.map(([k, color]) => ({ k, color, name: k === "haul" || k === "labor" || k === "equip" ? t("cost_" + k) : t(k === "other" ? "otherCosts" : "cat_" + k), total: 0 }));
  const gi = Object.fromEntries(groups.map((g) => [g.k, g]));
  const rowOf = (label, href, c, ic) => {
    const parts = {};
    C.breakdown(c).forEach(([k, v]) => { const g = L.costGroup(k); parts[g] = (parts[g] || 0) + v; gi[g].total += v; });
    return { label, href, ic, total: c.total, parts };
  };
  const rows = projects.map((p) => rowOf(p.name, "#/project/" + p.id + "/costs", C.projectCosts(p.id, from, to), icon("road"))).filter((r) => r.total > 0).sort((a, b) => b.total - a.total);
  // general costs: company expenses that belong to no project
  const genExp = store.list("expenses").filter((e) => !e.project && (!from || e.date >= from) && (!to || e.date <= to));
  if (genExp.length) {
    const cats = {}; genExp.forEach((e) => { cats[e.cat || "other"] = (cats[e.cat || "other"] || 0) + C.expCost(e); });
    const tot = sum(Object.values(cats));
    if (tot > 0) rows.push(rowOf(t("overheadShort"), "#/expenses", { haul: 0, labor: 0, equip: 0, cats, total: tot }, icon("receipt")));
  }
  if (!rows.length) return empty({ ic: "receipt", title: t("noCostsPeriod") });
  const used = groups.filter((g) => g.total > 0);
  return `<div class="legend stk-legend">${used.map((g) => `<span><i style="background:var(${g.color})"></i>${esc(g.name)} <b>${compact(g.total)}</b></span>`).join("")}</div>`
    + `<div class="mt">${stackRows(rows, used, { tipFmt: (v) => money(v) })}</div>`;
}

function recent() {
  const rows = [];
  const add = (col, ic, text, sub, v, href) => store.list(col).forEach((x) => rows.push({ at: x.updatedAt || x.createdAt || 0, ic, text: text(x), sub: sub(x), v: v(x), href: href(x) }));
  add("loads", "truck", (l) => t("actLoad", { d: l.driver || "", p: C.projectName(l.project) }), (l) => fmtDate(l.date) + " · " + L.matLabel(l.material), (l) => (l.unit === "meter" ? num(l.qty, 2) : tonnes(l.qty)) + " " + L.loadUnit(l.unit), () => "#/loads");
  add("expenses", "receipt", (e) => L.expDesc(e) || L.catLabel(e.cat), (e) => fmtDate(e.date) + " · " + (e.project ? C.projectName(e.project) : t("overheadGeneral")), (e) => money(e.amount, e.cur), () => "#/expenses");
  add("payments", "wallet", (p) => t("actDriverPay", { d: p.driver }), (p) => fmtDate(p.date), (p) => money(p.amount), (p) => "#/driver/" + encodeURIComponent(p.driver));
  add("receipts", "inbox", (r) => t("actReceipt", { p: C.projectName(r.project) }), (r) => fmtDate(r.date), (r) => money(r.amount, r.cur), () => "#/invoices/receipts");
  add("daily", "daily", (d) => t("actDaily", { m: d.masul || "", p: C.projectName(d.project) }), (d) => fmtDate(d.date), (d) => (C.dailyCost(d) ? money(C.dailyCost(d)) : num(d.count) + " " + t("loadsWord")), () => "#/daily");
  add("prime", "spray", (x) => t("coat_" + C.coatOf(x)) + " · " + C.projectName(x.project), (x) => fmtDate(x.date) + (x.driver ? " · " + x.driver : ""), (x) => num(x.area) + " " + t("unit_m2"), (x) => "#/project/" + x.project + "/prime");
  add("paving", "roller", (x) => t("layer_" + C.layerOf(x)) + " · " + C.projectName(x.project), (x) => fmtDate(x.date) + (x.station ? " · \u2066" + x.station + "\u2069" : ""), (x) => num(x.area) + " " + t("unit_m2"), (x) => "#/project/" + x.project + "/paving");
  add("invoices", "invoice", (i) => t("actCert", { no: i.no || "", p: C.projectName(i.project) }), (i) => fmtDate(i.date), (i) => money(i.amount, (store.get("projects", i.project) || {}).cur), () => "#/invoices");
  return rows.sort((a, b) => b.at - a.at).slice(0, 8);
}

export default {
  title: () => t("dashboard"),
  render(ctx) {
    const s = ctx.s;
    const period = s.period || "month";
    const [from, to] = period === "all" ? ["", ""] : periodRange(period);
    const st = store.settings(), today = todayISO();
    const projects = store.list("projects");
    const active = projects.filter(C.isActive);
    const costs = C.allCosts(from, to);
    const earned = sum(projects, (p) => C.earned(p, from, to));
    const profit = earned - costs.total;
    const money_ = projects.map(C.projectMoney);
    const receivable = sum(money_, (m) => m.receivable);
    const received = sum(store.list("receipts").filter((r) => (!from || r.date >= from) && (!to || r.date <= to)), (r) => C.toIQD(r.amount, r.cur || (store.get("projects", r.project) || {}).cur));
    const contractActive = sum(active, (p) => C.contract(p).iqd);
    const owed = sum(C.driverAccounts(), (a) => Math.max(0, a.balance)) + sum(C.supplierAccounts(), (a) => Math.max(0, a.balance)) + sum(C.payroll(), (a) => Math.max(0, a.balance)) + sum(C.masulAccounts(), (a) => Math.max(0, a.balance));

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


    const al = alerts(projects);
    const rc = recent();
    const activeSorted = active.map((p) => ({ p, st: C.projectStats(p) })).sort((a, b) => (a.st.daysLeft == null ? 1e9 : a.st.daysLeft) - (b.st.daysLeft == null ? 1e9 : b.st.daysLeft));

    return `
    <div class="page-h">
      <div><h1 class="hello"><span>${t(greet())}</span>${st.company ? `<b>${esc(st.company)}</b>` : ""}</h1><div class="page-sub">${t("todayIs")} <span dir="ltr">${fmtDate(today)}</span> · ${t("nActiveProjects", { n: active.length })}</div></div>
      <div class="page-a">${seg(PERIODS(), period, "period")}</div>
    </div>
    ${dayPanel(s)}
    <div class="grid g-kpi mt">
      ${kpi({ label: t("activeProjects"), value: num(active.length), sub: t("contractValue") + ": " + compact(contractActive), ic: "road", tone: "brand", href: "#/projects" })}
      ${kpi({ label: t("workDone"), value: compact(earned), sub: t("workDoneSub"), ic: "up", tone: "info", tip: money(earned) + "\n" + t("trend6m"), spark: spark(months.map((k) => em[k] || 0), "--series-1") })}
      ${kpi({ label: t("totalCosts"), value: compact(costs.total), sub: t("costsSub"), ic: "receipt", tone: "warn", tip: money(costs.total) + "\n" + t("trend6m"), spark: spark(months.map((k) => cm[k] || 0), "--series-2") })}
      ${kpi({ label: t("profit"), value: `<span class="${profit < 0 ? "v-bad" : "v-good"}">${compact(profit)}</span>`, sub: earned > 0 ? t("margin") + " " + pct(profit / earned) : t("noWorkYet"), ic: profit < 0 ? "downTrend" : "up", tone: profit < 0 ? "bad" : "good", tip: money(profit) })}
      ${kpi({ label: t("receivable"), value: compact(receivable), sub: t("receivedInPeriod") + ": " + compact(received), ic: "inbox", tone: "info", tip: money(receivable), href: "#/invoices/accounts" })}
      ${kpi({ label: t("weOwe"), value: compact(owed), sub: t(store.tickets() || C.driverAccounts().some((a) => a.balance > 0) ? "weOweSub" : "weOweSubD"), ic: "wallet", tone: owed > 0 ? "warn" : "good", tip: money(owed), href: "#/reports" })}
    </div>

    <div class="grid g-2 mt">
      ${card(t("workVsCosts"), legend([{ name: t("workDone"), color: "--series-1" }, { name: t("costs"), color: "--series-2" }]) + `<div class="mt">${chart}</div>`, { sub: t("last6Months") })}
      ${card(t("costsByProject"), costsByProject(projects, from, to), { sub: PERIODS().find((x) => x[0] === period)[1] + " · " + money(costs.total), actions: `<span class="muted hide-m" style="font-size:12px">${t("costsByProjectHint")}</span>` })}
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

    <div class="mt">
      ${card(t("recentActivity"), rc.length ? `<div class="list">${rc.map((r) => `<a class="li" href="${r.href}"><div class="li-ic">${icon(r.ic)}</div><div class="li-b"><div class="li-t">${esc(r.text)}</div><div class="li-s">${esc(r.sub)}</div></div><div class="li-v">${esc(r.v || "")}</div></a>`).join("")}</div>` : empty({}))}
    </div>`;
  },
  actions: {
    period: (d, ctx) => { ctx.s.period = d.v; ctx.rerender(); },
    day: (d, ctx) => { ctx.s.day = d.v; ctx.rerender(); },
    siteReport: async (d) => (await import("../siteday.js")).siteDayForm({ date: d.d }),
    newProject: async () => { (await import("../parts.js")).projectForm(); },
  },
};
