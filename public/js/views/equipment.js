// Equipment: machines register and usage log (hours/days per project).
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters, tabs, badge } from "../ui.js";
import { esc, money, num, fmtDate, inRange, byDateDesc, byName, sum } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

const TABS = ["machines", "usage"];

function machines() {
  const st = C.equipmentStats();
  const rows = store.list("equipment").slice().sort((a, b) => ((b.active !== false) - (a.active !== false)) || byName(a, b));
  return table({
    rows, act: "editMachine",
    cols: [
      { label: t("machineName"), get: (e) => `<div class="cell-2"><span class="t-main">${esc(e.name)}</span><span class="t-sub">${e.type ? esc(t("eq_" + e.type)) : ""}${e.plate ? ` · <span dir="ltr">${esc(e.plate)}</span>` : ""}</span></div>` },
      { label: t("ownership"), get: (e) => (e.own === "rented" ? badge(t("rented"), "warn") + (e.ownerName ? ` <span class="t-sub">${esc(e.ownerName)}</span>` : "") : badge(t("owned"), "info")) },
      { label: t("rate"), cls: "num", get: (e) => (e.rate ? money(e.rate, e.cur) + " / " + t("u_" + (e.rateType || "hour")) : "—") },
      { label: t("usage"), cls: "num", get: (e) => num(st[e.id].qty, 1) + " " + t("u_" + (e.rateType || "hour")) },
      { label: t("usageCost"), cls: "num", get: (e) => num(st[e.id].cost) },
      { label: t("fuel"), cls: "num", get: (e) => (st[e.id].fuel ? num(st[e.id].fuelL) + " " + t("unit_l") + `<div class="t-sub">${num(st[e.id].fuel)}</div>` : "—") },
      { label: t("maintenance"), cls: "num", get: (e) => (st[e.id].maint ? num(st[e.id].maint) : "—") },
      { label: t("status"), get: (e) => (e.active !== false ? badge(t("active"), "good") : badge(t("inactive"))) },
    ],
    foot: [t("total"), "", "", "", money(sum(rows, (e) => st[e.id].cost)), money(sum(rows, (e) => st[e.id].fuel)), money(sum(rows, (e) => st[e.id].maint)), ""],
    empty: empty({ ic: "equipment", title: t("noMachinesYet"), text: t("noMachinesText"), action: store.canEdit() ? btn(t("newMachine"), { kind: "primary", icon: "plus", act: "addMachine" }) : "" }),
  });
}
function usageRows(s) {
  return store.list("equse").filter((u) => (!s.machine || u.equipment === s.machine) && (!s.project || u.project === s.project) && inRange(u.date, s.from, s.to)).sort(byDateDesc);
}
function usage(s) {
  const rows = usageRows(s);
  return filters([
    { type: "select", k: "machine", label: t("machine"), opts: C.optsOf("equipment", s.machine), v: s.machine },
    { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
    { type: "date", k: "from", label: t("from"), v: s.from },
    { type: "date", k: "to", label: t("to"), v: s.to },
  ], `<span class="grow"></span>${btn(t("print"), { icon: "print", act: "printUse" })}`) + table({
    rows, act: "editUse", limit: s.limit || 100, cols: P.equseCols(),
    foot: [t("total"), "", "", "", num(sum(rows, (u) => u.qty), 1), "", money(sum(rows, C.equCost))],
    empty: empty({ ic: "equipment", title: t("noUsageYet"), text: t("noUsageText"), action: store.canEdit() ? btn(t("addUsage"), { kind: "primary", icon: "plus", act: "addUse" }) : "" }),
  });
}

export default {
  title: () => t("equipment"),
  fstate: (ctx) => ctx.s[ctx.s.cur || "machines"] || ctx.s,
  render(ctx) {
    const tab = TABS.includes(ctx.p[0]) ? ctx.p[0] : "machines";
    const s = (ctx.s[tab] = ctx.s[tab] || {});
    ctx.s.cur = tab;
    const ed = store.canEdit();
    return pageHead(t("equipment"), {
      sub: t("equipmentSub"),
      actions: ed ? btn(t("newMachine"), { icon: "plus", act: "addMachine" }) + btn(t("addUsage"), { kind: "primary", icon: "plus", act: "addUse" }) : "",
    }) + tabs([
      { key: "machines", label: t("machines"), href: "#/equipment/machines", ic: "equipment", count: store.list("equipment").length },
      { key: "usage", label: t("usageLog"), href: "#/equipment/usage", ic: "clock" },
    ], tab) + (tab === "machines" ? `<div class="callout info">${t("fuelTip")}</div>` + machines() : usage(s));
  },
  actions: {
    addMachine: () => P.equipmentForm(),
    editMachine: (d) => P.equipmentForm(store.get("equipment", d.id)),
    addUse: (d, ctx) => P.equseForm((ctx.s.usage && ctx.s.usage.machine) ? { equipment: ctx.s.usage.machine } : {}),
    editUse: (d) => P.equseForm(store.get("equse", d.id)),
    printUse: (d, ctx) => {
      const s = ctx.s.usage || {}, rows = usageRows(s).slice().reverse();
      report({
        title: t("equipmentReport"), subtitle: [s.machine ? esc(C.nameOf("equipment", s.machine)) : t("allMachines"), s.project ? esc(C.projectName(s.project)) : "", s.from || s.to ? fmtDate(s.from) + " – " + fmtDate(s.to) : ""].filter(Boolean).join(" · "),
        blocks: [{ cols: [{ label: t("date") }, { label: t("machine") }, { label: t("project") }, { label: t("operator") }, { label: t("usageQty"), cls: "num" }, { label: t("rate"), cls: "num" }, { label: t("cost"), cls: "num" }], rows: rows.map((u) => [fmtDate(u.date), esc(C.nameOf("equipment", u.equipment)), esc(C.projectName(u.project)), esc(u.operator || ""), num(u.qty, 2), money(u.rate, u.cur), num(C.equCost(u))]), foot: [t("total"), "", "", "", num(sum(rows, (u) => u.qty), 1), "", money(sum(rows, C.equCost))] }],
        csv: { name: "equipment_usage", rows: [[t("date"), t("machine"), t("project"), t("operator"), t("usageQty"), t("rate"), t("currency"), t("cost")]].concat(rows.map((u) => [fmtDate(u.date), C.nameOf("equipment", u.equipment), C.projectName(u.project), u.operator, u.qty, u.rate, u.cur, C.equCost(u)])) },
        filename: "equipment_usage",
      });
    },
  },
};
