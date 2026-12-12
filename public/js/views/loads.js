// All truck loads (wasl / tickets).
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters } from "../ui.js";
import { esc, money, num, fmtDate, inRange, byDateDesc, norm, tonnes, periodRange } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

function rows(s) {
  const q = norm(s.q);
  return store.list("loads").filter((l) =>
    (!s.project || l.project === s.project) && (!s.driver || l.driver === s.driver) && (!s.mat || l.material === s.mat) &&
    inRange(l.date, s.from, s.to) && (!q || norm([l.wasl, l.truck, l.driver, l.note].join(" ")).includes(q))).sort(byDateDesc);
}

export default {
  title: () => t("loads"),
  render(ctx) {
    const s = ctx.s;
    const list = rows(s);
    const tt = P.loadTotals(list);
    const ed = store.canEdit();
    return pageHead(t("loads"), {
      sub: t("loadsSub"),
      actions: btn(t("print"), { icon: "print", act: "print" }) + (ed ? btn(t("addLoad"), { kind: "primary", icon: "plus", act: "add" }) : ""),
    }) + filters([
      { type: "search", k: "q", v: s.q, ph: t("searchLoads") },
      { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
      { type: "select", k: "driver", label: t("driver"), opts: C.driverNames().map((d) => [d, d]), v: s.driver },
      { type: "select", k: "mat", label: t("material"), opts: L.matOpts(), v: s.mat },
      { type: "date", k: "from", label: t("from"), v: s.from },
      { type: "date", k: "to", label: t("to"), v: s.to },
    ], `<div class="row">${btn(t("thisMonth"), { kind: "ghost", sm: true, act: "month" })}${btn(t("clear"), { kind: "ghost", sm: true, act: "clear" })}</div>`)
      + `<div class="sumbar"><div class="sum"><span>${t("loadCount")}</span><b>${num(tt.n)}</b></div><div class="sum"><span>${t("tonnes")}</span><b>${tonnes(tt.tn)}</b></div>${tt.mt ? `<div class="sum"><span>${t("u_meter")}</span><b>${num(tt.mt, 2)}</b></div>` : ""}<div class="sum"><span>${t("haulCost")}</span><b>${money(tt.cost)}</b></div></div>`
      + table({
        rows: list, act: "edit", cols: P.loadCols(), limit: s.limit || 100,
        foot: [t("total"), "", "", "", "", tt.qtyText, "", money(tt.cost)],
        empty: empty({ ic: "truck", title: t("noLoadsYet"), text: t("loadsEmptyText"), action: ed ? btn(t("addLoad"), { kind: "primary", icon: "plus", act: "add" }) : "" }),
      });
  },
  actions: {
    add: (d, ctx) => P.loadForm(ctx.s.project ? { project: ctx.s.project } : {}),
    edit: (d) => P.loadForm(store.get("loads", d.id)),
    month: (d, ctx) => { [ctx.s.from, ctx.s.to] = periodRange("month"); ctx.rerender(); },
    clear: (d, ctx) => { ["q", "project", "driver", "mat", "from", "to"].forEach((k) => (ctx.s[k] = "")); ctx.rerender(); },
    print: (d, ctx) => {
      const s = ctx.s, list = rows(s).slice().reverse(), tt = P.loadTotals(list);
      report({
        title: t("loadsReport"),
        subtitle: [s.project ? esc(C.projectName(s.project)) : t("allProjects"), s.from || s.to ? `<span dir="ltr">${fmtDate(s.from)} – ${fmtDate(s.to)}</span>` : ""].filter(Boolean).join(" · "),
        meta: [[t("driver"), esc(s.driver || t("all"))], [t("material"), s.mat ? esc(L.matLabel(s.mat)) : t("all")], [t("loadCount"), num(tt.n)], [t("quantity"), tt.qtyText], [t("haulCost"), money(tt.cost)]],
        blocks: [{
          cols: [{ label: "#" }, { label: t("date") }, { label: t("project") }, { label: t("driver") }, { label: t("truckNo") }, { label: t("material") }, { label: t("ticketNo") }, { label: t("quantity"), cls: "num" }, { label: t("haulPrice"), cls: "num" }, { label: t("total"), cls: "num" }],
          rows: list.map((l, i) => [i + 1, fmtDate(l.date), esc(C.projectName(l.project)), esc(l.driver), esc(l.truck || ""), esc(L.matLabel(l.material)), esc(l.wasl || ""), (l.unit === "meter" ? num(l.qty, 2) : tonnes(l.qty)) + " " + L.loadUnit(l.unit), num(l.price), num(C.loadCost(l))]),
          foot: ["", t("total"), "", "", "", "", "", tt.qtyText, "", money(tt.cost)],
        }],
        csv: { name: "loads", rows: [[t("date"), t("project"), t("driver"), t("truckNo"), t("material"), t("ticketNo"), t("unit"), t("quantity"), t("haulPrice"), t("total")]].concat(list.map((l) => [fmtDate(l.date), C.projectName(l.project), l.driver, l.truck, L.matLabel(l.material), l.wasl, L.loadUnit(l.unit), l.qty, l.price, C.loadCost(l)])) },
        signatures: false, filename: "loads",
      });
    },
  },
};
