// Prime coat after the sub-base: square metres per project, liquid bitumen, kerosene, the driver's days and wage.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import { pageHead, btn, empty, table, filters, card, icon } from "../ui.js";
import { esc, num, money, compact, fmtDate, inRange, byDateDesc, periodRange } from "../util.js";
import { hbars } from "../charts.js";
import * as P from "../parts.js";
import { report } from "../print.js";

function rows(s) {
  return store.list("prime").filter((x) => (!s.project || x.project === s.project) && (!s.driver || x.driver === s.driver) && inRange(x.date, s.from, s.to)).sort(byDateDesc);
}
const driverNames = () => Array.from(new Set(store.list("prime").map((x) => x.driver).filter(Boolean))).sort();
const m2 = (v) => num(v) + " " + t("unit_m2");
const m2h = (v) => `<span class="nowrap">${m2(v)}</span>`;
const litres = (v) => num(v) + " " + t("litreShort");

function byProject(list) {
  const g = {};
  list.forEach((x) => { const k = x.project || ""; (g[k] = g[k] || []).push(x); });
  return Object.entries(g).map(([pid, xs]) => Object.assign({ pid }, C.primeTotals(xs))).sort((a, b) => b.area - a.area);
}
function byDriver(list) {
  const g = {};
  list.forEach((x) => { const k = x.driver || "—"; (g[k] = g[k] || []).push(x); });
  return Object.entries(g).map(([name, xs]) => Object.assign({ name }, C.primeTotals(xs))).sort((a, b) => b.days - a.days);
}

export default {
  title: () => t("prime"),
  render(ctx) {
    const s = ctx.s, ed = store.canEdit();
    const list = rows(s), tt = C.primeTotals(list), P_ = byProject(list), D = byDriver(list).filter((d) => d.name !== "—" || d.wage);
    const sumbar = `<div class="sumbar">
      <div class="sum"><span>${t("primeArea")}</span><b>${m2h(tt.area)}</b></div>
      <div class="sum"><span>${t("primeBit")}</span><b>${num(tt.bit)}</b></div>
      ${tt.ker ? `<div class="sum"><span>${t("primeKer")}</span><b>${num(tt.ker)}</b></div>` : ""}
      ${tt.area && tt.bit ? `<div class="sum"><span>${t("primeRate")}</span><b>${num(tt.bit / tt.area, 2)}</b></div>` : ""}
      <div class="sum"><span>${t("cost")}</span><b>${money(tt.cost)}</b></div>
      ${tt.area && tt.cost ? `<div class="sum"><span>${t("costPerM2")}</span><b>${money(Math.round(tt.cost / tt.area))}</b></div>` : ""}
    </div>`;
    const projCard = card(t("primeByProject"), P_.length ? hbars(P_.map((x) => ({ label: x.pid ? C.projectName(x.pid) : "—", value: x.area, ic: icon("road") })), { fmt: m2, color: "--series-1" })
      : `<span class="muted">${t("noRecords")}</span>`, { sub: tt.area ? t("total") + ": " + m2h(tt.area) : "" });
    const drvCard = D.length ? `<div class="mt">${card(t("primeDrivers"), `<div class="list">${D.map((d) => `<button type="button" class="li acc${s.driver === d.name ? " on" : ""}" data-act="pickDriver" data-v="${esc(d.name)}" style="width:100%;border:0;background:none;font:inherit;color:inherit;text-align:start;cursor:pointer">
        <span class="li-ic">${icon("driver")}</span>
        <div class="li-b"><div class="li-t">${esc(d.name)}</div><div class="li-s">${C.daysTxt(d.days)} · ${m2h(d.area)}</div></div>
        <div class="acc-v"><small>${t("primeWageTotal")}</small><b data-tip="${esc(money(d.wage))}">${compact(d.wage)}</b></div>
      </button>`).join("")}</div>`)}</div>` : "";
    return pageHead(t("prime"), {
      sub: t("primeSub"),
      actions: btn(t("print"), { icon: "print", act: "print" }) + (ed ? btn(t("addPrime"), { kind: "primary", icon: "plus", act: "add" }) : ""),
    }) + filters([
      { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
      { type: "select", k: "driver", label: t("primeDriver"), opts: driverNames().map((d) => [d, d]), v: s.driver },
      { type: "date", k: "from", label: t("from"), v: s.from },
      { type: "date", k: "to", label: t("to"), v: s.to },
    ], `<div class="row">${btn(t("thisMonth"), { kind: "ghost", sm: true, act: "month" })}${btn(t("clear"), { kind: "ghost", sm: true, act: "clear" })}</div>`)
      + (list.length ? sumbar : "")
      + `<div class="daily-grid">
        <div class="dg-acc">${projCard}</div>
        <div class="dg-main">${table({
          rows: list, act: "edit", limit: s.limit || 100, cols: P.primeCols(),
          foot: [t("total"), "", m2h(tt.area), litres(tt.bit), money(tt.cost)],
          empty: empty({ ic: "spray", title: t("noPrimeYet"), text: t("primeEmptyText"), action: ed ? btn(t("addPrime"), { kind: "primary", icon: "plus", act: "add" }) : "" }),
        })}</div>
        <div class="dg-side">${drvCard}</div>
      </div>`;
  },
  actions: {
    add: (d, ctx) => P.primeForm(ctx.s.project ? { project: ctx.s.project } : {}),
    edit: (d) => P.primeForm(store.get("prime", d.id)),
    pickDriver: (d, ctx) => { ctx.s.driver = ctx.s.driver === d.v ? "" : d.v; ctx.rerender(); },
    month: (d, ctx) => { [ctx.s.from, ctx.s.to] = periodRange("month"); ctx.rerender(); },
    clear: (d, ctx) => { ["project", "driver", "from", "to"].forEach((k) => (ctx.s[k] = "")); ctx.rerender(); },
    print: (d, ctx) => {
      const s = ctx.s, list = rows(s).slice().reverse(), tt = C.primeTotals(list), P_ = byProject(list), D = byDriver(list);
      const per = s.from || s.to ? fmtDate(s.from) + " – " + fmtDate(s.to) : "";
      const text = [t("primeReport") + (s.project ? " · " + C.projectName(s.project) : ""), per]
        .concat(P_.map((x) => (x.pid ? C.projectName(x.pid) : "—") + ": " + m2(x.area) + (x.bit ? " · " + litres(x.bit) : "")))
        .concat([t("total") + ": " + m2(tt.area) + (tt.cost ? " · " + money(tt.cost) : "")]).filter(Boolean).join("\n");
      report({
        title: t("primeReport"),
        subtitle: [s.project ? esc(C.projectName(s.project)) : t("allProjects"), per ? `<span dir="ltr">${per}</span>` : ""].filter(Boolean).join(" · "),
        meta: [[t("primeArea"), m2(tt.area)], [t("primeBit"), num(tt.bit)], [t("primeKer"), num(tt.ker)], [t("primeRate"), tt.area && tt.bit ? num(tt.bit / tt.area, 2) : ""], [t("cost"), tt.cost ? money(tt.cost) : ""], [t("costPerM2"), tt.area && tt.cost ? money(Math.round(tt.cost / tt.area)) : ""]],
        blocks: [
          { title: t("primeByProject"), cols: [{ label: t("project") }, { label: t("primeArea"), cls: "num" }, { label: t("primeBit"), cls: "num" }, { label: t("primeKer"), cls: "num" }, { label: t("primeRate"), cls: "num" }, { label: t("cost"), cls: "num" }], rows: P_.map((x) => [esc(x.pid ? C.projectName(x.pid) : "—"), num(x.area), num(x.bit), num(x.ker), x.area && x.bit ? num(x.bit / x.area, 2) : "", num(x.cost)]), foot: [t("total"), num(tt.area), num(tt.bit), num(tt.ker), tt.area && tt.bit ? num(tt.bit / tt.area, 2) : "", money(tt.cost)] },
          { title: t("primeDrivers"), cols: [{ label: t("primeDriver") }, { label: t("primeDays"), cls: "num" }, { label: t("primeArea"), cls: "num" }, { label: t("primeWageTotal"), cls: "num" }], rows: D.map((x) => [esc(x.name), num(x.days, 1), num(x.area), num(x.wage)]), foot: [t("total"), num(tt.days, 1), num(tt.area), money(tt.wage)] },
          { title: t("details"), cols: [{ label: t("date") }, { label: t("project") }, { label: t("primeDriver") }, { label: t("primeDays"), cls: "num" }, { label: t("primeArea"), cls: "num" }, { label: t("primeBit"), cls: "num" }, { label: t("primeKer"), cls: "num" }, { label: t("cost"), cls: "num" }], rows: list.map((x) => [fmtDate(x.date), esc(C.projectName(x.project)), esc(x.driver || ""), x.days ? num(x.days, 1) : "", num(x.area), x.bit ? num(x.bit) : "", x.ker ? num(x.ker) : "", num(C.primeCost(x))]), foot: [t("total"), "", "", num(tt.days, 1), num(tt.area), num(tt.bit), num(tt.ker), money(tt.cost)] },
        ],
        text,
        csv: { name: "prime_coat", rows: [[t("date"), t("project"), t("primeDriver"), t("primeDays"), t("dailyWage"), t("primeArea"), t("primeBit"), t("pricePerLitre"), t("primeKer"), t("pricePerLitre"), t("cost"), t("note")]].concat(list.map((x) => [fmtDate(x.date), C.projectName(x.project), x.driver, x.days, x.wage, x.area, x.bit, x.bitPrice, x.ker, x.kerPrice, C.primeCost(x), x.note])) },
        filename: "prime_coat",
      });
    },
  },
};
