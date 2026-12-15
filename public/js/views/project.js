// One project: overview, BOQ & progress, costs, loads, daily log, client money, report.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, icon, progress, tabs, kpi, card, kv, table, badge, filters, photo, status, confirmBox, toast, fail } from "../ui.js";
import { columns, hbars, legend } from "../charts.js";
import { esc, money, compact, num, pct, fmtDate, sum, monthLabel, inRange, byDateDesc, byDate, tonnes, addDays } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";
import { recCols } from "./prime.js";

const TABS = ["overview", "boq", "costs", "loads", "daily", "prime", "paving", "money"];

function projMonths(p, em, cm) {
  const keys = Object.keys(Object.assign({}, em, cm)).filter(Boolean).sort();
  return keys.slice(-8);
}

function overview(p, st) {
  const c = st.contract, cur = c.cur;
  const em = C.earnedByMonth(p), cm = C.costsByMonth(p.id);
  const months = projMonths(p, em, cm);
  const bd = C.breakdown(st.costs).map(([k, v]) => ({ label: L.costLabel(k), value: v, ic: icon(L.CAT_ICON[k] || "more") }));
  const behind = st.timePct != null && st.workPct != null && st.timePct - st.workPct > 0.2;
  const unitTxt = L.unitLabel(p.unit);
  const items = C.projectBoq(p.id);
  return `
  <div class="grid g-kpi">
    ${kpi({ label: t("contractValue"), value: compact(c.value, cur), sub: C.boqOn(p) ? t("nBoqItems", { n: items.length }) : num(C.contractQty(p), 2) + " " + unitTxt + " × " + money(p.price, cur), ic: "invoice", tone: "brand", tip: money(c.value, cur) })}
    ${kpi({ label: t("workDone"), value: compact(st.earnedAll), sub: st.workPct != null ? pct(st.workPct) + " " + t("ofContract") : t("setContractQty"), ic: "up", tone: "info", tip: money(st.earnedAll) })}
    ${kpi({ label: t("totalCosts"), value: compact(st.costs.total), sub: st.budget ? t("budget") + ": " + compact(st.budget) : t("costsSub"), ic: "receipt", tone: st.overBudget ? "bad" : "warn", tip: money(st.costs.total) })}
    ${kpi({ label: t("profit"), value: `<span class="${st.profit < 0 ? "v-bad" : "v-good"}">${compact(st.profit)}</span>`, sub: st.margin != null ? t("margin") + " " + pct(st.margin) : t("noWorkYet"), ic: st.profit < 0 ? "downTrend" : "up", tone: st.profit < 0 ? "bad" : "good", tip: money(st.profit) })}
    ${kpi({ label: t("received"), value: compact(st.money.received), sub: t("certified") + ": " + compact(st.money.certified), ic: "inbox", tone: "good", tip: money(st.money.received), href: "#/project/" + p.id + "/money" })}
    ${kpi({ label: t("receivable"), value: compact(st.money.receivable), sub: t("retentionHeld") + ": " + compact(st.money.retention), ic: "wallet", tone: st.money.receivable > 0 ? "warn" : "good", tip: money(st.money.receivable), href: "#/project/" + p.id + "/money" })}
  </div>
  <div class="grid g-2 mt">
    ${card(t("progress"), `
      <div class="pl"><span>${t("workDone")}</span><b>${st.workPct != null ? pct(st.workPct) : "—"}</b></div>${progress(st.workPct || 0, behind ? "warn" : "good")}
      <div class="pl"><span>${t("timeUsed")}</span><b>${st.timePct != null ? pct(st.timePct) : "—"}</b></div>${progress(st.timePct || 0, "brand")}
      <div class="mt">${st.timePct == null ? `<span class="muted">${t("setDatesForTime")}</span>` : behind ? status("warn", t("behindSchedule")) : status("good", t("onSchedule"))}
      ${st.daysLeft != null && C.isActive(p) ? " · " + (st.daysLeft >= 0 ? t("daysLeft", { n: st.daysLeft }) : `<span class="v-bad">${t("daysOver", { n: -st.daysLeft })}</span>`) : ""}</div>
      ${months.length ? `<div class="mt2">${legend([{ name: t("workDone"), color: "--series-1" }, { name: t("costs"), color: "--series-2" }])}<div class="mt">${columns({ labels: months.map((k) => monthLabel(k)), series: [{ name: t("workDone"), color: "--series-1", values: months.map((k) => em[k] || 0) }, { name: t("costs"), color: "--series-2", values: months.map((k) => cm[k] || 0) }], tipFmt: (v) => money(v), height: 200 })}</div></div>` : ""}
    `)}
    ${P.stagesCard(p)}
  </div>
  <div class="grid g-2 mt">
    ${card(t("costBreakdown"), bd.length ? hbars(bd, { fmt: (v) => compact(v), color: "--series-2" }) : empty({ ic: "receipt", title: t("noCostsYet") }), { sub: money(st.costs.total), actions: `<a class="btn btn-ghost btn-sm" href="#/project/${p.id}/costs">${t("details")}${icon("next", "flip")}</a>` })}
    ${card(t("projectInfo"), kv([
      [t("client"), esc(p.client || "")], [t("contractNo"), esc(p.contractNo || "")], [t("location"), esc([p.loc, P.govLabel(p.gov)].filter(Boolean).join(" · "))],
      [t("unitPrice"), p.price ? money(p.price, cur) + " / " + unitTxt : ""], [t("contractQty"), C.contractQty(p) ? num(C.contractQty(p), 2) + " " + unitTxt : ""],
      [t("roadArea"), p.area ? num(p.area, 2) + " " + t("unit_m2") : ""], [t("roadLength"), p.length ? num(p.length, 3) + " " + t("unit_km") : ""],
      [t("roadWidth"), p.width ? num(p.width, 2) + " " + t("unit_m") : ""], [t("asphaltThick"), p.thick ? num(p.thick, 1) + " cm" : ""],
      [t("contractDate"), p.cdate ? `<span dir="ltr">${fmtDate(p.cdate)}</span>` : ""], [t("startDate"), p.start ? `<span dir="ltr">${fmtDate(p.start)}</span>` : ""],
      [t("deadline"), p.deadline ? `<span dir="ltr">${fmtDate(p.deadline)}</span>` : ""], [t("warranty"), esc(p.war || "")],
      [t("retentionPct"), p.retention !== "" && p.retention != null ? num(p.retention, 2) + "%" : ""], [t("budget"), p.budget ? money(p.budget, cur) : ""],
    ]) + (p.note ? `<div class="mt muted">${esc(p.note)}</div>` : ""), { actions: store.canEdit() ? btn(t("edit"), { kind: "ghost", sm: true, icon: "edit", act: "edit" }) : "" })}
  </div>
  <div class="grid g-2 mt">
    ${card(t("contractPhoto"), p.photoId ? photo(p.photoId) : empty({ ic: "image", title: t("noPhoto") }))}
  </div>`;
}

function boqTab(p, s) {
  const items = C.projectBoq(p.id), cur = p.cur || "IQD", ed = store.canEdit();
  const prog = C.projectProg(p.id).slice().sort(byDateDesc);
  const itemName = (id) => { const i = store.get("boq", id); return i ? (i.code ? i.code + " · " : "") + i.desc : t("mainItem"); };
  const progTable = card(t("progressLog"), table({
    rows: prog, act: ed ? "editProg" : null, limit: s.limit || 50,
    cols: [
      { label: t("date"), get: (g) => `<span dir="ltr">${fmtDate(g.date)}</span>` },
      { label: t("boqItem"), get: (g) => esc(itemName(g.item)) },
      { label: t("executedQty"), cls: "num", get: (g) => { const i = store.get("boq", g.item); return num(g.qty, 2) + " " + L.unitLabel(i ? i.unit : p.unit); } },
      { label: t("value"), cls: "num", get: (g) => { const i = store.get("boq", g.item); return money((Number(g.qty) || 0) * (i ? Number(i.rate) || 0 : Number(p.price) || 0), cur); } },
      { label: t("note"), get: (g) => esc(g.note || "") },
    ],
    empty: empty({ ic: "ruler", title: t("noProgressYet"), text: t("noProgressText") }),
  }), { flush: prog.length > 0, actions: ed ? btn(t("addProgress"), { kind: "primary", sm: true, icon: "plus", act: "addProg" }) : "" });

  if (!items.length) {
    const auto = C.usesLoads(p);
    const done = C.mainDone(p), cq = C.contractQty(p);
    return `<div class="callout info">${icon("layers")}<div>${t("noBoqText")}</div></div>
      ${card(t("mainItem"), kv([[t("unit"), L.unitLabel(p.unit)], [t("unitPrice"), money(p.price, cur)], [t("contractQty"), cq ? num(cq, 2) : t("notSet")], [t("executedQty"), num(done, 2) + (auto ? " · " + t("fromLoads") : "")], [t("workDone"), cq ? pct(done / cq) : "—"], [t("value"), money(done * (Number(p.price) || 0), cur)]]) + (cq ? `<div class="mt">${progress(done / cq, "good")}</div>` : ""),
        { actions: ed ? btn(t("addBoqItem"), { kind: "ghost", sm: true, icon: "plus", act: "addItem" }) + btn(t("addStandardItems"), { kind: "ghost", sm: true, icon: "layers", act: "template" }) : "" })}
      ${auto ? "" : `<div class="mt">${progTable}</div>`}`;
  }
  const rows = items.map((i) => { const d = C.itemDone(i); return Object.assign({}, i, { done: d, amt: (Number(i.qty) || 0) * (Number(i.rate) || 0), doneAmt: d * (Number(i.rate) || 0) }); });
  const tot = sum(rows, (r) => r.amt), totDone = sum(rows, (r) => r.doneAmt);
  return (C.boqOn(p) ? "" : `<div class="callout warn">${icon("alert")}<div>${t("boqNoPrices")}</div></div>`) + card(t("boq"), table({
    rows, act: ed ? "editItem" : null,
    cols: [
      { label: t("itemNo"), get: (i) => `<span dir="ltr">${esc(i.code || "")}</span>` },
      { label: t("description"), get: (i) => `<span class="t-main">${esc(i.desc)}</span>` },
      { label: t("unit"), get: (i) => L.unitLabel(i.unit) },
      { label: t("contractQty"), cls: "num", get: (i) => num(i.qty, 2) },
      { label: t("unitPrice"), cls: "num", get: (i) => num(i.rate, 2) },
      { label: t("amount"), cls: "num", get: (i) => num(i.amt) },
      { label: t("executedQty"), cls: "num", get: (i) => num(i.done, 2) },
      { label: t("progress"), get: (i) => `<div style="min-width:90px">${progress(i.qty ? i.done / i.qty : 0, i.qty && i.done > i.qty ? "bad" : "good")}<small class="muted">${i.qty ? pct(i.done / i.qty) : "—"}</small></div>` },
      { label: t("doneValue"), cls: "num", get: (i) => `<b>${num(i.doneAmt)}</b>` },
    ],
    foot: [t("total"), "", "", "", "", money(tot, cur), "", tot ? pct(totDone / tot) : "", money(totDone, cur)],
  }), { flush: true, sub: t("boqSub"), actions: ed ? btn(t("addBoqItem"), { kind: "ghost", sm: true, icon: "plus", act: "addItem" }) + btn(t("addProgress"), { kind: "primary", sm: true, icon: "ruler", act: "addProg" }) : "" })
    + `<div class="mt">${progTable}</div>`;
}

function ledger(p, from, to, type) {
  const f = (x) => inRange(x.date || "", from, to);
  const rows = [];
  if (!type || type === "haul") C.projectLoads(p.id).filter(f).forEach((l) => rows.push({ id: l.id, col: "loads", date: l.date, type: "haul", text: t("haulOf", { d: l.driver || "", m: L.matLabel(l.material) }), sub: (l.unit === "meter" ? num(l.qty, 2) : tonnes(l.qty)) + " " + L.loadUnit(l.unit) + (l.wasl ? " · #" + l.wasl : ""), v: C.loadCost(l), createdAt: l.createdAt }));
  if (!type || type === "haul") C.projectDaily(p.id).filter(f).filter((d) => C.dailyCost(d)).forEach((d) => rows.push({ id: d.id, col: "daily", date: d.date, type: "haul", text: (d.masul || t("dailyReport")) + (d.material ? " · " + L.matLabel(d.material) : ""), sub: (d.unit === "meter" ? num(d.qty, 2) : tonnes(d.qty)) + " " + L.loadUnit(d.unit) + (d.price ? " × " + num(d.price) : ""), v: C.dailyCost(d), createdAt: d.createdAt }));
  C.projectPrime(p.id).filter(f).forEach((x) => {
    const coat = t("coat_" + C.coatOf(x)), sub = num(x.area) + " " + t("unit_m2");
    if ((!type || type === "labor") && C.primeWage(x)) rows.push({ id: x.id, col: "prime", date: x.date, type: "labor", text: coat + (x.driver ? " · " + x.driver : ""), sub, v: C.primeWage(x), createdAt: x.createdAt });
    if ((!type || type === "materials") && C.primeMat(x)) rows.push({ id: x.id, col: "prime", date: x.date, type: "materials", text: coat, sub, v: C.primeMat(x), createdAt: x.createdAt });
  });
  if (!type || type === "labor") C.projectWork(p.id).filter(f).forEach((w) => rows.push({ id: w.id, col: "work", date: w.date, type: "labor", text: w.name || C.nameOf("staff", w.staff), sub: num(C.share(w), 2) + " " + t("dayWord") + (w.ot ? " + " + num(w.ot, 1) + " " + t("otHoursShort") : ""), v: C.workCost(w), createdAt: w.createdAt }));
  if (!type || type === "equip") C.projectEquse(p.id).filter(f).forEach((u) => rows.push({ id: u.id, col: "equse", date: u.date, type: "equip", text: C.nameOf("equipment", u.equipment), sub: num(u.qty, 2) + " × " + money(u.rate, u.cur), v: C.equCost(u), createdAt: u.createdAt }));
  C.projectExp(p.id).filter(f).forEach((e) => { if (!type || type === e.cat) rows.push({ id: e.id, col: "expenses", date: e.date, type: e.cat || "other", text: L.expDesc(e) || L.catLabel(e.cat), sub: C.nameOf("suppliers", e.supplier), v: C.expCost(e), createdAt: e.createdAt }); });
  return rows.sort(byDateDesc);
}

function costsTab(p, s) {
  const from = s.from || "", to = s.to || "";
  const c = C.projectCosts(p.id, from, to);
  const rows = ledger(p, from, to, s.type);
  const bd = C.breakdown(c).map(([k, v]) => ({ label: L.costLabel(k), value: v, ic: icon(L.CAT_ICON[k] || "more") }));
  const typeOpts = [["haul", t("cost_haul")], ["labor", t("cost_labor")], ["equip", t("cost_equip")]].concat(L.catOpts());
  const ed = store.canEdit();
  return filters([
    { type: "select", k: "type", label: t("costType"), opts: typeOpts, v: s.type },
    { type: "date", k: "from", label: t("from"), v: from },
    { type: "date", k: "to", label: t("to"), v: to },
  ]) + `<div class="grid g-2">
    ${card(t("costLedger"), table({
      rows, act: "openCost", limit: s.limit || 100,
      cols: [
        { label: t("date"), get: (r) => `<span class="nowrap" dir="ltr">${fmtDate(r.date)}</span>` },
        { label: t("costType"), get: (r) => badge(L.costLabel(r.type), r.type === "haul" ? "info" : r.type === "labor" ? "brand" : r.type === "equip" ? "warn" : "") },
        { label: t("description"), get: (r) => `<div class="cell-2"><span class="t-main">${esc(r.text)}</span><span class="t-sub">${esc(r.sub || "")}</span></div>` },
        { label: t("amount"), cls: "num", get: (r) => `<b>${num(r.v)}</b>` },
      ],
      foot: [t("total"), "", t("nRecords", { n: rows.length }), money(sum(rows, (r) => r.v))],
      empty: empty({ ic: "receipt", title: t("noCostsYet") }),
    }), { flush: rows.length > 0, actions: ed ? btn(t("addExpense"), { kind: "primary", sm: true, icon: "plus", act: "addExp" }) + btn(t("addUsage"), { kind: "ghost", sm: true, icon: "equipment", act: "addUse" }) : "" })}
    ${card(t("costBreakdown"), bd.length ? hbars(bd, { fmt: (v) => compact(v), color: "--series-2" }) : empty({ ic: "receipt", title: t("noCostsYet") }), { sub: money(c.total) })}
  </div>`;
}

function loadsTab(p, s) {
  const rows = C.projectLoads(p.id).filter((l) => (!s.driver || l.driver === s.driver) && (!s.mat || l.material === s.mat) && inRange(l.date, s.from, s.to)).sort(byDateDesc);
  const tt = P.loadTotals(rows);
  const drivers = Array.from(new Set(C.projectLoads(p.id).map((l) => l.driver).filter(Boolean))).sort();
  return filters([
    { type: "select", k: "driver", label: t("driver"), opts: drivers.map((d) => [d, d]), v: s.driver },
    { type: "select", k: "mat", label: t("material"), opts: L.matOpts(), v: s.mat },
    { type: "date", k: "from", label: t("from"), v: s.from },
    { type: "date", k: "to", label: t("to"), v: s.to },
  ]) + `<div class="sumbar"><div class="sum"><span>${t("loadCount")}</span><b>${num(tt.n)}</b></div><div class="sum"><span>${t("quantity")}</span><b>${tt.qtyText}</b></div><div class="sum"><span>${t("haulCost")}</span><b>${money(tt.cost)}</b></div></div>`
    + table({ rows, act: "editLoad", cols: P.loadCols({ project: false }), limit: s.limit || 100, empty: empty({ ic: "truck", title: t("noLoadsYet"), action: store.canEdit() ? btn(t("addLoad"), { kind: "primary", icon: "plus", act: "addLoad" }) : "" }) });
}

function primeTab(p, s) {
  const rows = C.projectPrime(p.id).filter((x) => inRange(x.date, s.from, s.to)).sort(byDateDesc), tt = C.primeTotals(rows);
  const recs = C.tankRecs().filter((e) => e.project === p.id && inRange(e.date, s.from, s.to)).sort(byDateDesc);
  const sm = (label, value) => `<div class="sum"><span>${label}</span><b>${value}</b></div>`;
  return filters([
    { type: "date", k: "from", label: t("from"), v: s.from },
    { type: "date", k: "to", label: t("to"), v: s.to },
  ]) + (rows.length ? `<div class="sumbar">${sm(t("coat_prime"), num(tt.prime) + " " + t("unit_m2"))}${sm(t("coat_tack"), num(tt.tack) + " " + t("unit_m2"))}${sm(t("bitT"), tonnes(tt.bitT))}${tt.kerB ? sm(t("kerB"), num(tt.kerB, 1)) : ""}${sm(t("workDays"), num(tt.days))}</div>` : "")
    + table({
      rows, act: "editPrime", cols: P.primeCols({ project: false }), limit: s.limit || 100,
      foot: [t("total"), "", `<span class="nowrap">${num(tt.area)} ${t("unit_m2")}</span>`, tt.bitT ? tonnes(tt.bitT) + " " + t("u_tonneShort") : "", C.daysTxt(tt.days)],
      empty: empty({ ic: "spray", title: t("noPrimeYet"), text: t("primeEmptyText"), action: store.canEdit() ? btn(t("addPrime"), { kind: "primary", icon: "plus", act: "addPrime" }) : "" }),
    })
    + (recs.length ? `<div class="mt">${card(t("receiptsTab"), table({ rows: recs, act: "editTankRec", cols: recCols({ project: false }), foot: [t("total"), "", "", "", money(sum(recs, C.expCost))] }), { flush: true })}</div>` : "");
}
function pavingTab(p, s) {
  const rows = C.projectPaving(p.id).filter((x) => inRange(x.date, s.from, s.to)).sort(byDateDesc), tt = C.pavingTotals(rows);
  const road = Number(p.area) || 0;
  const sm = (label, value, sub) => `<div class="sum"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const lay = (k) => sm(t("layer_" + k), `<span class="nowrap">${num(tt[k])} ${t("unit_m2")}</span>`, [road && tt[k] ? pct(tt[k] / road) : "", tt[k + "T"] ? tonnes(tt[k + "T"]) + " " + t("u_tonneShort") : ""].filter(Boolean).map((x) => `<span class="nowrap">${x}</span>`).join("\u00a0· "));
  return filters([
    { type: "date", k: "from", label: t("from"), v: s.from },
    { type: "date", k: "to", label: t("to"), v: s.to },
  ]) + (rows.length ? `<div class="sumbar">${lay("stab")}${lay("binder")}${sm(t("pvTonnes"), tonnes(tt.t))}${sm(t("workDays"), num(tt.days))}</div>` : "")
    + `<div class="daily-grid"><div class="dg-main">${table({
      rows, act: "editPaving", cols: P.pavingCols({ project: false }), limit: s.limit || 100,
      foot: [t("total"), "", `<span class="nowrap">${num(tt.area)} ${t("unit_m2")}</span>`, "", tt.t ? `<span class="nowrap">${tonnes(tt.t)} ${t("u_tonneShort")}</span>` : ""],
      empty: empty({ ic: "roller", title: t("noPavingYet"), text: t("pavingEmptyText"), action: store.canEdit() ? btn(t("addPaving"), { kind: "primary", icon: "plus", act: "addPaving" }) : "" }),
    })}</div><div class="dg-acc">${P.stagesCard(p)}</div></div>`;
}
function dailyTab(p, s) {
  const rows = store.list("daily").filter((d) => d.project === p.id && inRange(d.date, s.from, s.to)).sort(byDateDesc);
  return filters([{ type: "date", k: "from", label: t("from"), v: s.from }, { type: "date", k: "to", label: t("to"), v: s.to }])
    + table({
      rows, act: "editDaily", limit: s.limit || 100,
      cols: [
        { label: t("date"), get: (d) => `<span dir="ltr">${fmtDate(d.date)}</span>` },
        { label: t("inCharge"), get: (d) => `<span class="t-main">${esc(d.masul || "")}</span>` },
        { label: t("loadCount"), cls: "num", get: (d) => num(d.count) },
        { label: t("material"), get: (d) => esc(L.matLabel(d.material)) },
        { label: t("quantity"), cls: "num", get: (d) => (d.qty ? (d.unit === "meter" ? num(d.qty, 2) : tonnes(d.qty)) + " " + L.loadUnit(d.unit) : "") },
        { label: t("dailyPrice"), cls: "num", get: (d) => (d.price ? num(d.price) : "") },
        { label: t("dailyAmount"), cls: "num", get: (d) => (C.dailyCost(d) ? `<b>${num(C.dailyCost(d))}</b>` : "") },
        { label: t("dailyNote"), get: (d) => `<span class="t-sub">${esc(d.note || "")}</span>` },
      ],
      foot: [t("total"), "", num(sum(rows, (d) => d.count)), "", "", "", money(sum(rows, C.dailyCost)), ""],
      empty: empty({ ic: "daily", title: t("noDailyYet"), action: store.canEdit() ? btn(t("addDaily"), { kind: "primary", icon: "plus", act: "addDaily" }) : "" }),
    });
}

function moneyTab(p, st) {
  const cur = p.cur || "IQD", ed = store.canEdit();
  const inv = C.projectInv(p.id).slice().sort(byDate);
  const rec = C.projectRec(p.id).slice().sort(byDateDesc);
  const m = st.money;
  return `<div class="grid g-kpi">
      ${kpi({ label: t("contractValue"), value: compact(st.contract.value, cur), ic: "invoice", tone: "brand", tip: money(st.contract.value, cur) })}
      ${kpi({ label: t("certified"), value: compact(m.certified), sub: t("nCerts", { n: inv.filter((i) => i.status !== "draft").length }), ic: "invoice", tone: "info", tip: money(m.certified) })}
      ${kpi({ label: t("netApproved"), value: compact(m.net), sub: t("afterDeductions"), ic: "ok", tone: "good", tip: money(m.net) })}
      ${kpi({ label: t("received"), value: compact(m.received), ic: "inbox", tone: "good", tip: money(m.received) })}
      ${kpi({ label: t("receivable"), value: compact(m.receivable), ic: "wallet", tone: m.receivable > 0 ? "warn" : "good", tip: money(m.receivable) })}
      ${kpi({ label: t("retentionHeld"), value: compact(m.retention), sub: t("retentionSub"), ic: "lock", tip: money(m.retention) })}
    </div>
    <div class="mt">${card(t("certificates"), table({
      rows: inv, act: ed ? "editInv" : "printInv",
      cols: [
        { label: t("certNo"), get: (i) => `<b dir="ltr">#${esc(i.no || "")}</b>` },
        { label: t("date"), get: (i) => `<span dir="ltr">${fmtDate(i.date)}</span>` },
        { label: t("period"), get: (i) => (i.from || i.to ? `<span dir="ltr" class="t-sub">${fmtDate(i.from)} – ${fmtDate(i.to)}</span>` : "") },
        { label: t("workValue"), cls: "num", get: (i) => num(i.amount) },
        { label: t("deductions"), cls: "num", get: (i) => { const n = C.invNet(i); return num(n.gross - n.net); } },
        { label: t("netPayable"), cls: "num", get: (i) => `<b>${num(C.invNet(i).net)}</b>` },
        { label: t("status"), get: (i) => badge(t("st_" + (i.status || "draft")), L.INV_TONE[i.status || "draft"]) },
        { label: "", cls: "acts", get: (i) => btn("", { kind: "ghost", sm: true, icon: "print", act: "printInv", data: { id: i.id }, title: t("print") }) },
      ],
      foot: [t("total"), "", "", num(sum(inv, (i) => (i.status !== "draft" ? Number(i.amount) || 0 : 0))), "", num(sum(inv, (i) => (i.status !== "draft" ? C.invNet(i).net : 0))), "", ""],
      empty: empty({ ic: "invoice", title: t("noCertsYet"), text: t("noCertsText") }),
    }), { flush: inv.length > 0, sub: t("certsSub"), actions: ed ? btn(t("newCert"), { kind: "primary", sm: true, icon: "plus", act: "addInv" }) : "" })}</div>
    <div class="mt">${card(t("clientPayments"), table({
      rows: rec, act: ed ? "editRec" : null,
      cols: [
        { label: t("date"), get: (r) => `<span dir="ltr">${fmtDate(r.date)}</span>` },
        { label: t("forCert"), get: (r) => { const i = store.get("invoices", r.invoice); return i ? "#" + esc(i.no || "") : "—"; } },
        { label: t("payMethod"), get: (r) => t("pm_" + (r.method || "cash")) + (r.ref ? ` <span class="t-sub" dir="ltr">${esc(r.ref)}</span>` : "") },
        { label: t("note"), get: (r) => esc(r.note || "") },
        { label: t("amount"), cls: "num", get: (r) => `<b>${money(r.amount, r.cur || cur)}</b>` },
      ],
      foot: [t("total"), "", "", "", money(m.received)],
      empty: empty({ ic: "inbox", title: t("noReceiptsYet") }),
    }), { flush: rec.length > 0, actions: ed ? btn(t("newReceipt"), { kind: "primary", sm: true, icon: "plus", act: "addRec" }) : "" })}</div>`;
}

// ---------- printable documents ----------
export function printCert(i) {
  const p = store.get("projects", i.project) || {}, cur = p.cur || "IQD", n = C.invNet(i);
  const prev = C.projectInv(p.id).filter((x) => x.status !== "draft" && x.id !== i.id && (x.date < i.date || (x.date === i.date && (x.createdAt || 0) < (i.createdAt || 0))));
  const prevGross = sum(prev, (x) => Number(x.amount) || 0);
  const items = C.projectBoq(p.id);
  const blocks = [];
  if (C.boqOn(p) && (i.from || i.to)) {
    blocks.push({
      title: t("workInPeriod"),
      cols: [{ label: t("itemNo") }, { label: t("description") }, { label: t("unit") }, { label: t("contractQty"), cls: "num" }, { label: t("prevQty"), cls: "num" }, { label: t("thisQty"), cls: "num" }, { label: t("totalQty"), cls: "num" }, { label: t("unitPrice"), cls: "num" }, { label: t("amount"), cls: "num" }],
      rows: items.map((it) => {
        const before = i.from ? C.itemDone(it, "", prevDay(i.from)) : 0, now = C.itemDone(it, i.from, i.to);
        return [esc(it.code || ""), esc(it.desc), L.unitLabel(it.unit), num(it.qty, 2), num(before, 2), num(now, 2), num(before + now, 2), num(it.rate, 2), num(now * (Number(it.rate) || 0))];
      }),
    });
  } else if (!C.boqOn(p) && (i.from || i.to)) {
    // single main item: unit price × executed quantity (loads or measurements)
    const before = i.from ? C.mainDone(p, "", prevDay(i.from)) : 0, now = C.mainDone(p, i.from, i.to), cq = C.contractQty(p);
    blocks.push({
      title: t("workInPeriod"),
      cols: [{ label: t("description") }, { label: t("unit") }, { label: t("contractQty"), cls: "num" }, { label: t("prevQty"), cls: "num" }, { label: t("thisQty"), cls: "num" }, { label: t("totalQty"), cls: "num" }, { label: t("unitPrice"), cls: "num" }, { label: t("amount"), cls: "num" }],
      rows: [[esc(p.name || t("mainItem")) + (C.usesLoads(p) ? ` <small>(${t("fromLoads")})</small>` : ""), L.unitLabel(p.unit), cq ? num(cq, 2) : "—", num(before, 2), num(now, 2), num(before + now, 2), num(p.price, 2), num(now * (Number(p.price) || 0))]],
    });
  }
  blocks.push({ title: t("certSummary"), totals: [
    [t("contractValue"), money(C.contract(p).value, cur)],
    [t("prevCerts"), money(prevGross, cur)],
    [t("workValue") + " (" + t("thisCert") + ")", money(n.gross, cur)],
    [t("cumulative"), money(prevGross + n.gross, cur)],
    [t("retention") + " " + num(i.retPct || 0, 2) + "%", "− " + money(n.ret, cur)],
    [t("tax") + " " + num(i.taxPct || 0, 2) + "%", "− " + money(n.tax, cur)],
    [t("advanceRecovery"), "− " + money(n.adv, cur)],
    [t("otherDeductions") + (i.otherNote ? " (" + esc(i.otherNote) + ")" : ""), "− " + money(n.oth, cur)],
    [t("netPayable"), money(n.net, cur), true],
  ] });
  report({
    title: t("certTitle") + " #" + esc(i.no || ""), subtitle: esc(p.name || ""),
    meta: [[t("project"), esc(p.name || "")], [t("client"), esc(p.client || "")], [t("contractNo"), esc(p.contractNo || "")], [t("date"), fmtDate(i.date)], [t("period"), i.from || i.to ? fmtDate(i.from) + " – " + fmtDate(i.to) : ""], [t("status"), t("st_" + (i.status || "draft"))]],
    blocks, note: esc(i.note || ""),
    signatures: [[t("contractorSig"), store.settings().sigA], [t("engineerSig"), ""], [t("clientSig"), ""]],
    filename: "certificate_" + (i.no || "") + "_" + (p.name || ""),
  });
}
const prevDay = (d) => addDays(d, -1);

export function printProject(p, from = "", to = "") {
  const st = C.projectStats(p, from, to), cur = p.cur || "IQD";
  const c = st.costs;
  const loads = C.deliveries(p.id).filter((l) => inRange(l.date, from, to));
  const byMat = {};
  loads.forEach((l) => { const k = (l.material || "—") + "|" + (l.unit || "tonne"); const x = (byMat[k] = byMat[k] || { m: l.material, u: l.unit, n: 0, q: 0, v: 0 }); x.n += l.n; x.q += l.qty; x.v += l.cost; });
  const labor = C.payroll({ from, to, project: p.id }).filter((a) => a.entries);
  const days = new Set(loads.map((l) => l.date)).size;
  const items = C.projectBoq(p.id);
  const text = [
    t("projectReport") + ": " + p.name, (from || to ? fmtDate(from) + " – " + fmtDate(to) : t("allTime")),
    t("contractValue") + ": " + money(st.contract.value, cur), t("workDone") + ": " + money(st.earned) + (st.workPct != null ? " (" + pct(st.workPct) + ")" : ""),
    t("totalCosts") + ": " + money(c.total), t("profit") + ": " + money(st.profit),
    t("loadCount") + ": " + num(sum(loads, (l) => l.n)) + " · " + P.loadTotals(loads).qtyText,
    t("received") + ": " + money(st.money.received) + " · " + t("receivable") + ": " + money(st.money.receivable),
  ].join("\n");
  report({
    title: t("projectReport"), subtitle: esc(p.name) + (from || to ? ` · <span dir="ltr">${fmtDate(from)} – ${fmtDate(to)}</span>` : ""),
    meta: [[t("client"), esc(p.client || "")], [t("location"), esc([p.loc, P.govLabel(p.gov)].filter(Boolean).join(" · "))], [t("contractNo"), esc(p.contractNo || "")], [t("startDate"), fmtDate(p.start)], [t("deadline"), fmtDate(p.deadline)], [t("status"), C.isActive(p) ? t("active") : t("finished")]],
    blocks: [
      { kv: [[t("contractValue"), money(st.contract.value, cur)], [t("workDone"), money(st.earned) + (st.workPct != null ? " · " + pct(st.workPct) : "")], [t("timeUsed"), st.timePct != null ? pct(st.timePct) : "—"], [t("totalCosts"), money(c.total)], [t("profit"), money(st.profit)], [t("margin"), st.margin != null ? pct(st.margin) : "—"], [t("certified"), money(st.money.certified)], [t("received"), money(st.money.received)], [t("receivable"), money(st.money.receivable)]] },
      { title: t("costBreakdown"), cols: [{ label: t("costType") }, { label: t("amount"), cls: "num" }, { label: "%", cls: "num" }], rows: C.breakdown(c).map(([k, v]) => [L.costLabel(k), num(v), c.total ? pct(v / c.total) : ""]), foot: [t("total"), money(c.total), "100%"] },
      items.length ? { title: t("boq"), cols: [{ label: t("itemNo") }, { label: t("description") }, { label: t("unit") }, { label: t("contractQty"), cls: "num" }, { label: t("executedQty"), cls: "num" }, { label: "%", cls: "num" }, { label: t("doneValue"), cls: "num" }], rows: items.map((i) => { const d = C.itemDone(i); return [esc(i.code || ""), esc(i.desc), L.unitLabel(i.unit), num(i.qty, 2), num(d, 2), i.qty ? pct(d / i.qty) : "", num(d * (Number(i.rate) || 0))]; }) } : null,
      { title: t("roadStages"), cols: [{ label: "#" }, { label: t("layer") }, { label: t("from") }, { label: t("to") }, { label: t("quantity"), cls: "num" }, { label: "%", cls: "num" }, { label: t("status") }],
        rows: C.roadStages(p).map((x, i) => [num(i + 1), x.label, fmtDate(x.first), fmtDate(x.last), x.key === "subbase" ? (x.del && x.del.t ? tonnes(x.del.t) + " " + t("u_tonneShort") : "") : x.area ? num(x.area) + " " + t("unit_m2") + (x.t ? " · " + tonnes(x.t) + " " + t("u_tonneShort") : "") : "", x.pct != null && x.area ? pct(x.pct) : "", t({ done: "stgDone", on: "stgOn", not: "stgNot" }[x.state])]) },
      { title: t("loadsByMaterial") + ` (${t("nDays", { n: days })})`, cols: [{ label: t("material") }, { label: t("loadCount"), cls: "num" }, { label: t("quantity"), cls: "num" }, { label: t("haulCost"), cls: "num" }], rows: Object.values(byMat).map((x) => [esc(L.matLabel(x.m)), num(x.n), (x.u === "meter" ? num(x.q, 2) : tonnes(x.q)) + " " + L.loadUnit(x.u), num(x.v)]), foot: [t("total"), num(sum(loads, (l) => l.n)), P.loadTotals(loads).qtyText, money(sum(loads, (l) => l.cost))] },
      { title: t("laborSummary"), cols: [{ label: t("staffMember") }, { label: t("days"), cls: "num" }, { label: t("otHours"), cls: "num" }, { label: t("total"), cls: "num" }], rows: labor.map((a) => [esc(a.name), num(a.days, 2), num(a.otH, 1), num(a.total)]), foot: [t("total"), num(sum(labor, (a) => a.days), 2), num(sum(labor, (a) => a.otH), 1), money(sum(labor, (a) => a.total))] },
    ].filter(Boolean),
    text, csv: { name: "project_" + p.name, rows: [[t("date"), t("costType"), t("description"), t("amount")]].concat(ledger(p, from, to).map((r) => [fmtDate(r.date), L.costLabel(r.type), r.text + (r.sub ? " · " + r.sub : ""), Math.round(r.v)])) },
    filename: "project_" + p.name,
  });
}

export default {
  nav: () => "projects",
  fstate: (ctx) => ctx.s[ctx.s.cur || "overview"] || ctx.s,
  title: (ctx) => { const p = store.get("projects", ctx.p[0]); return p ? esc(p.name) : t("projects"); },
  render(ctx) {
    const p = store.get("projects", ctx.p[0]);
    if (!p) return pageHead(t("notFound"), { back: "#/projects" }) + empty({ ic: "road", title: t("projectNotFound") });
    const tab = TABS.includes(ctx.p[1]) ? ctx.p[1] : "overview";
    const s = (ctx.s[tab] = ctx.s[tab] || {});
    ctx.s.cur = tab;
    const st = C.projectStats(p);
    const ed = store.canEdit();
    const head = pageHead(esc(p.name), {
      back: "#/projects",
      sub: [p.client, [p.loc, P.govLabel(p.gov)].filter(Boolean).join(" · ")].filter(Boolean).map(esc).join(" · ") + " " + P.projStatus(p, st),
      actions: btn(t("report"), { icon: "print", act: "print" }) + (ed ? btn(t("edit"), { icon: "edit", act: "edit" }) + btn(C.isActive(p) ? t("finishProject") : t("reopenProject"), { kind: "ghost", icon: C.isActive(p) ? "archive" : "refresh", act: "toggle" }) : ""),
    });
    const base = "#/project/" + p.id + "/";
    const tb = tabs([
      { key: "overview", label: t("overview"), href: base + "overview", ic: "dashboard" },
      { key: "boq", label: t("boqShort"), href: base + "boq", ic: "layers" },
      { key: "costs", label: t("costs"), href: base + "costs", ic: "receipt" },
      store.tickets() ? { key: "loads", label: t("loads"), href: base + "loads", ic: "truck", count: C.projectLoads(p.id).length } : null,
      { key: "daily", label: t("daily"), href: base + "daily", ic: "daily" },
      { key: "prime", label: t("prime"), href: base + "prime", ic: "spray", count: C.projectPrime(p.id).length || undefined },
      { key: "paving", label: t("paving"), href: base + "paving", ic: "roller", count: C.projectPaving(p.id).length || undefined },
      { key: "money", label: t("clientMoney"), href: base + "money", ic: "wallet" },
    ].filter(Boolean), tab);
    const body = tab === "overview" ? overview(p, st) : tab === "boq" ? boqTab(p, s) : tab === "costs" ? costsTab(p, s) : tab === "loads" ? loadsTab(p, s) : tab === "daily" ? dailyTab(p, s) : tab === "prime" ? primeTab(p, s) : tab === "paving" ? pavingTab(p, s) : moneyTab(p, st);
    const tabAct = ed ? { loads: btn(t("addLoad"), { kind: "primary", icon: "plus", act: "addLoad", sm: true }), daily: btn(t("addDaily"), { kind: "primary", icon: "plus", act: "addDaily", sm: true }), prime: btn(t("addPrime"), { kind: "primary", icon: "plus", act: "addPrime", sm: true }), paving: btn(t("addPaving"), { kind: "primary", icon: "plus", act: "addPaving", sm: true }) }[tab] || "" : "";
    return head + tb + (tabAct ? `<div class="row" style="justify-content:flex-end;margin:-6px 0 12px">${tabAct}</div>` : "") + body;
  },
  actions: {
    edit: (d, ctx) => P.projectForm(store.get("projects", ctx.p[0])),
    print: (d, ctx) => { const p = store.get("projects", ctx.p[0]); const s = ctx.s[ctx.s.cur] || {}; printProject(p, s.from || "", s.to || ""); },
    toggle: async (d, ctx) => {
      const p = store.get("projects", ctx.p[0]);
      const ok = await confirmBox(C.isActive(p) ? t("finishConfirm") : t("reopenConfirm"), { danger: false, ok: C.isActive(p) ? t("finishProject") : t("reopenProject"), title: esc(p.name) });
      if (!ok) return;
      try { await store.patch("projects", p.id, { active: !C.isActive(p) }); toast(t("saved")); } catch (e) { fail(e); }
    },
    addItem: (d, ctx) => P.boqForm({ project: ctx.p[0] }),
    editItem: (d) => P.boqForm(store.get("boq", d.id)),
    addProg: (d, ctx) => P.progressForm({ project: ctx.p[0] }),
    editProg: (d) => P.progressForm(store.get("progress", d.id)),
    template: async (d, ctx) => {
      if (!(await confirmBox(t("templateConfirm"), { danger: false, ok: t("addStandardItems") }))) return;
      try {
        for (const [code, k, unit] of L.BOQ_TEMPLATE) await store.put("boq", null, { project: ctx.p[0], code, desc: t(k), unit, qty: 0, rate: 0 });
        toast(t("saved"));
      } catch (e) { fail(e); }
    },
    addExp: (d, ctx) => P.expenseForm({ project: ctx.p[0] }),
    addUse: (d, ctx) => P.equseForm({ project: ctx.p[0] }),
    openCost: (d, ctx) => {
      const p = store.get("projects", ctx.p[0]);
      const r = ledger(p, "", "").find((x) => x.id === d.id);
      if (!r) return;
      if (r.col === "loads") P.loadForm(store.get("loads", r.id));
      else if (r.col === "equse") P.equseForm(store.get("equse", r.id));
      else if (r.col === "daily") P.dailyForm(store.get("daily", r.id));
      else if (r.col === "prime") P.primeForm(store.get("prime", r.id));
      else if (r.col === "expenses") P.expenseForm(store.get("expenses", r.id));
      else if (r.col === "work") { const w = store.get("work", r.id); location.hash = "#/staff/attendance/" + (w ? w.date : ""); }
    },
    addLoad: (d, ctx) => P.loadForm({ project: ctx.p[0] }),
    addPrime: (d, ctx) => P.primeForm({ project: ctx.p[0] }),
    editPrime: (d) => P.primeForm(store.get("prime", d.id)),
    editTankRec: (d) => P.tankRecForm(store.get("expenses", d.id)),
    addPaving: (d, ctx) => P.pavingForm({ project: ctx.p[0] }),
    editPaving: (d) => P.pavingForm(store.get("paving", d.id)),
    editLoad: (d) => P.loadForm(store.get("loads", d.id)),
    addDaily: (d, ctx) => P.dailyForm({ project: ctx.p[0] }),
    editDaily: (d) => P.dailyForm(store.get("daily", d.id)),
    addInv: (d, ctx) => P.invoiceForm({ project: ctx.p[0] }),
    editInv: (d) => P.invoiceForm(store.get("invoices", d.id)),
    printInv: (d) => printCert(store.get("invoices", d.id)),
    addRec: (d, ctx) => P.receiptForm({ project: ctx.p[0] }),
    editRec: (d) => P.receiptForm(store.get("receipts", d.id)),
  },
};
