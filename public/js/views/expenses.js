// Expenses & purchases: materials, fuel, rent, maintenance, subcontractors, overhead.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters, card, icon } from "../ui.js";
import { hbars } from "../charts.js";
import { esc, money, num, compact, fmtDate, inRange, byDateDesc, norm, sum, periodRange } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

function rows(s) {
  const q = norm(s.q);
  return store.list("expenses").filter((e) =>
    (!s.project || (s.project === "_none" ? !e.project : e.project === s.project)) && (!s.cat || e.cat === s.cat) &&
    (!s.supplier || e.supplier === s.supplier) && (!s.pay || e.pay === s.pay) && inRange(e.date, s.from, s.to) &&
    (!q || norm([e.desc, e.ref, e.note].join(" ")).includes(q))).sort(byDateDesc);
}

export default {
  title: () => t("expenses"),
  render(ctx) {
    const s = ctx.s, ed = store.canEdit();
    const list = rows(s);
    const total = sum(list, C.expCost);
    const byCat = {};
    list.forEach((e) => (byCat[e.cat || "other"] = (byCat[e.cat || "other"] || 0) + C.expCost(e)));
    const bars = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: L.catLabel(k), value: v, ic: icon(L.CAT_ICON[k] || "more") }));
    return pageHead(t("expenses"), {
      sub: t("expensesSub"),
      actions: btn(t("print"), { icon: "print", act: "print" }) + (ed ? btn(t("addMeal"), { icon: "meal", act: "meal" }) + btn(t("addExpense"), { kind: "primary", icon: "plus", act: "add" }) : ""),
    }) + filters([
      { type: "search", k: "q", v: s.q, ph: t("searchExpenses") },
      { type: "select", k: "project", label: t("project"), opts: [["_none", t("overheadGeneral")]].concat(C.projectOpts(false)), v: s.project },
      { type: "select", k: "cat", label: t("category"), opts: L.catOpts(), v: s.cat },
      { type: "select", k: "supplier", label: t("supplier"), opts: C.optsOf("suppliers", s.supplier), v: s.supplier },
      { type: "select", k: "pay", label: t("payMode"), opts: [["cash", t("payCash")], ["credit", t("payCredit")]], v: s.pay },
      { type: "date", k: "from", label: t("from"), v: s.from },
      { type: "date", k: "to", label: t("to"), v: s.to },
    ], `<div class="row">${btn(t("thisMonth"), { kind: "ghost", sm: true, act: "month" })}${btn(t("clear"), { kind: "ghost", sm: true, act: "clear" })}</div>`)
      + `<div class="grid g-2">
        <div>${table({
          rows: list, act: "edit", limit: s.limit || 100, cols: P.expenseCols(),
          foot: [t("total"), t("nRecords", { n: list.length }), "", "", "", money(total)],
          empty: empty({ ic: "receipt", title: t("noExpensesYet"), text: t("expensesEmptyText"), action: ed ? btn(t("addExpense"), { kind: "primary", icon: "plus", act: "add" }) : "" }),
        })}</div>
        ${card(t("byCategory"), bars.length ? hbars(bars, { fmt: (v) => compact(v), color: "--series-2", total }) : `<span class="muted">${t("noRecords")}</span>`, { sub: money(total) })}
      </div>`;
  },
  actions: {
    meal: (d, ctx) => P.mealForm(ctx.s.project && ctx.s.project !== "_none" ? { project: ctx.s.project } : {}),
    add: (d, ctx) => P.expenseForm(ctx.s.project && ctx.s.project !== "_none" ? { project: ctx.s.project } : {}),
    edit: (d) => P.expenseForm(store.get("expenses", d.id)),
    month: (d, ctx) => { [ctx.s.from, ctx.s.to] = periodRange("month"); ctx.rerender(); },
    clear: (d, ctx) => { ["q", "project", "cat", "supplier", "pay", "from", "to"].forEach((k) => (ctx.s[k] = "")); ctx.rerender(); },
    print: (d, ctx) => {
      const s = ctx.s, list = rows(s).slice().reverse(), total = sum(list, C.expCost);
      const byCat = {};
      list.forEach((e) => (byCat[e.cat || "other"] = (byCat[e.cat || "other"] || 0) + C.expCost(e)));
      report({
        title: t("expensesReport"),
        subtitle: [s.project ? (s.project === "_none" ? t("overheadGeneral") : esc(C.projectName(s.project))) : t("allProjects"), s.from || s.to ? `<span dir="ltr">${fmtDate(s.from)} – ${fmtDate(s.to)}</span>` : ""].filter(Boolean).join(" · "),
        blocks: [
          { title: t("byCategory"), cols: [{ label: t("category") }, { label: t("amount"), cls: "num" }, { label: "%", cls: "num" }], rows: Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => [L.catLabel(k), num(v), total ? Math.round((v / total) * 100) + "%" : ""]), foot: [t("total"), money(total), "100%"] },
          { title: t("details"), cols: [{ label: t("date") }, { label: t("description") }, { label: t("category") }, { label: t("project") }, { label: t("supplier") }, { label: t("invoiceRef") }, { label: t("amount"), cls: "num" }], rows: list.map((e) => [fmtDate(e.date), esc(L.expDesc(e)), L.catLabel(e.cat), e.project ? esc(C.projectName(e.project)) : t("overheadGeneral"), esc(C.nameOf("suppliers", e.supplier)), esc(e.ref || ""), money(e.amount, e.cur)]), foot: [t("total"), "", "", "", "", "", money(total)] },
        ],
        csv: { name: "expenses", rows: [[t("date"), t("description"), t("category"), t("project"), t("supplier"), t("quantity"), t("unit"), t("unitPriceShort"), t("amount"), t("currency"), t("inIQD"), t("payMode"), t("invoiceRef")]].concat(list.map((e) => [fmtDate(e.date), L.expDesc(e), L.catLabel(e.cat), e.project ? C.projectName(e.project) : t("overheadGeneral"), C.nameOf("suppliers", e.supplier), e.qty, L.unitLabel(e.unit), e.price, e.amount, e.cur || "IQD", C.expCost(e), e.pay === "credit" ? t("payCredit") : t("payCash"), e.ref])) },
        filename: "expenses",
      });
    },
  },
};
