// Road layers: sub-base (crushed stone), then the asphalt laid by the paver: stabilizer (on the prime coat)
// and binder (on the tack coat, second layer). Square metres, thickness and asphalt tonnes per project and
// date, and where each road stands.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import { pageHead, btn, empty, table, filters, card } from "../ui.js";
import { esc, num, fmtDate, inRange, byDateDesc, periodRange, tonnes, pct } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

const inFilter = (s, x) => (!s.project || x.project === s.project) && inRange(x.date, s.from, s.to);
const entries = (s) => store.list("paving").filter((x) => inFilter(s, x) && (!s.layer || C.layerOf(x) === s.layer)).sort(byDateDesc);
const m2 = (v) => num(v) + " " + t("unit_m2");
const m2h = (v) => `<span class="nowrap">${m2(v)}</span>`;
const tn = (v) => tonnes(v) + " " + t("u_tonneShort");
const tnh = (v) => `<span class="nowrap">${tn(v)}</span>`;
const kg = (o) => (o.asph && o.t ? num((o.t * 1000) / o.asph) : "");
// the layers worth a column: those with records, else those in the contracts of the projects shown
const shownLayers = (s, tt) => C.LAYERS.filter((k) => (s.layer ? k === s.layer : tt[k] || (s.project && C.projectLayers(store.get("projects", s.project) || {}).includes(k))));
const sumi = (label, value) => `<div class="sum"><span>${label}</span><b>${value}</b></div>`;
const span = (xs) => ({ first: xs.reduce((a, x) => (!a || x.date < a ? x.date : a), ""), last: xs.reduce((a, x) => (x.date > a ? x.date : a), "") });
const dates = (x) => `<span dir="ltr" class="nowrap">${fmtDate(x.first)}${x.last && x.last !== x.first ? " – " + fmtDate(x.last) : ""}</span>`;
const roadPct = (pid, area) => { const p = store.get("projects", pid), road = p ? Number(p.area) || 0 : 0; return road ? area / road : null; };

function byProject(list) {
  const g = {};
  list.forEach((x) => { const k = x.project || ""; (g[k] = g[k] || []).push(x); });
  return Object.entries(g).map(([pid, xs]) => Object.assign({ pid, id: pid || "-" }, span(xs), C.pavingTotals(xs))).sort((a, b) => b.area - a.area);
}

function body(s, list, ed) {
  const tt = C.pavingTotals(list), P_ = byProject(list), L_ = shownLayers(s, tt);
  const sumbar = list.length ? `<div class="sumbar">${L_.map((k) => sumi(t("layer_" + k), m2h(tt[k]))).join("")}${tt.t ? sumi(t("pvTonnes"), tonnes(tt.t)) : ""}${sumi(t("workDays"), num(tt.days))}${kg(tt) ? sumi(t("kgPerM2"), kg(tt)) : ""}</div>` : "";
  const cell = (area, tons, pid) => {
    if (!area && !tons) return "";
    const r = roadPct(pid, area);
    const tip = [tons ? tn(tons) : "", r != null ? t("ofRoadArea", { p: pct(r) }) : ""].filter(Boolean).join(" · ");
    return `<div class="cell-2"${tip ? ` data-tip="${esc(tip)}"` : ""}>${m2h(area)}<span class="t-sub nowrap">${r != null ? pct(r) : tons ? tn(tons) : ""}</span></div>`;
  };
  const projCard = card(t("primeByProject"), P_.length ? table({
    rows: P_, act: "pickProject",
    cols: [
      { label: t("project"), get: (x) => `<div class="cell-2"><span class="t-main">${esc(x.pid ? C.projectName(x.pid) : "—")}</span><span class="t-sub">${dates(x)}</span></div>` },
      ...L_.map((k) => ({ label: t("layer_" + k).replace(/\s*\(.*\)\s*$/, ""), cls: "num", get: (x) => cell(x[k], x[k + "T"], x.pid) })),
    ],
  }) : `<span class="muted">${t("noRecords")}</span>`, { flush: P_.length > 0 });
  const p = s.project ? store.get("projects", s.project) : null;
  const side = p ? P.stagesCard(p, { title: t("roadStages") + " · " + esc(p.name) }) : "";
  return sumbar + `<div class="daily-grid">
      <div class="dg-acc">${projCard}</div>
      <div class="dg-main">${table({
        rows: list, act: "edit", limit: s.limit || 100, cols: P.pavingCols(),
        foot: L_.length === 1 || new Set(list.map(C.layerOf)).size === 1 ? [t("total"), "", m2h(tt.area), "", tt.t ? tnh(tt.t) : ""] : null,
        empty: empty({ ic: "roller", title: t("noPavingYet"), text: t("pavingEmptyText"), action: ed ? btn(t("addPaving"), { kind: "primary", icon: "plus", act: "add" }) : "" }),
      })}</div>
      ${side ? `<div class="dg-side">${side}</div>` : ""}
    </div>`;
}

export default {
  title: () => t("paving"),
  render(ctx) {
    const s = ctx.s, ed = store.canEdit(), list = entries(s);
    return pageHead(t("paving"), {
      sub: t("pavingSub"),
      actions: btn(t("print"), { icon: "print", act: "print" }) + (ed ? btn(t("addPaving"), { kind: "primary", icon: "plus", act: "add" }) : ""),
    }) + filters([
      { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
      { type: "select", k: "layer", label: t("layer"), opts: C.LAYERS.map((l) => [l, t("layer_" + l)]), v: s.layer },
      { type: "date", k: "from", label: t("from"), v: s.from },
      { type: "date", k: "to", label: t("to"), v: s.to },
    ], `<div class="row">${btn(t("thisMonth"), { kind: "ghost", sm: true, act: "month" })}${btn(t("clear"), { kind: "ghost", sm: true, act: "clear" })}</div>`)
      + body(s, list, ed);
  },
  actions: {
    add: (d, ctx) => P.pavingForm(Object.assign({}, ctx.s.project ? { project: ctx.s.project } : {}, ctx.s.layer ? { layer: ctx.s.layer } : {})),
    edit: (d) => P.pavingForm(store.get("paving", d.id)),
    pickProject: (d, ctx) => { const v = d.id === "-" ? "" : d.id; ctx.s.project = ctx.s.project === v ? "" : v; ctx.rerender(); },
    month: (d, ctx) => { [ctx.s.from, ctx.s.to] = periodRange("month"); ctx.rerender(); },
    clear: (d, ctx) => { ["project", "layer", "from", "to"].forEach((k) => (ctx.s[k] = "")); ctx.rerender(); },
    print: (d, ctx) => printPaving(ctx.s),
  },
};

// m² and tonnes of each layer per project with the first and last date, then every day's entry
export function printPaving(s) {
  const list = entries(s).slice().reverse(), tt = C.pavingTotals(list), P_ = byProject(list), L_ = shownLayers(s, tt);
  const lab = (k) => t("layer_" + k).replace(/\s*\(.*\)\s*$/, "");
  const per = s.from || s.to ? fmtDate(s.from) + " – " + fmtDate(s.to) : "";
  const title = t("pavingReport") + (s.layer ? " · " + t("layer_" + s.layer) : "");
  const p = s.project ? store.get("projects", s.project) : null;
  const pc = (pid, a) => { const r = roadPct(pid, a); return a && r != null ? pct(r) : ""; };
  const text = [title + (p ? " · " + p.name : ""), per]
    .concat(P_.map((x) => (x.pid ? C.projectName(x.pid) : "—") + ": " + C.LAYERS.map((k) => (x[k] ? lab(k) + " " + m2(x[k]) + (x[k + "T"] ? " (" + tn(x[k + "T"]) + ")" : "") : "")).filter(Boolean).join(" · ")))
    .filter(Boolean).join("\n");
  const stages = p ? C.roadStages(p) : [];
  report({
    title,
    subtitle: [p ? esc(p.name) : t("allProjects"), per ? `<span dir="ltr">${per}</span>` : ""].filter(Boolean).join(" · "),
    meta: L_.map((k) => [lab(k), m2(tt[k])]).concat([[t("pvTonnes"), tt.t ? tonnes(tt.t) : ""], [t("workDays"), num(tt.days)], [t("kgPerM2"), kg(tt)]]),
    blocks: [
      p ? { title: t("roadStages"), cols: [{ label: "#" }, { label: t("layer") }, { label: t("from") }, { label: t("to") }, { label: t("quantity"), cls: "num" }, { label: "%", cls: "num" }, { label: t("status") }],
        rows: stages.map((x, i) => [num(i + 1), x.label, fmtDate(x.first), fmtDate(x.last), x.area ? m2(x.area) + (x.t ? " · " + tn(x.t) : "") : x.key === "subbase" && x.del && x.del.t ? tn(x.del.t) : "", x.pct != null && x.area ? pct(x.pct) : "", t({ done: "stgDone", on: "stgOn", not: "stgNot" }[x.state])]) } : null,
      { title: t("primeByProject"),
        cols: [{ label: t("project") }, { label: t("from") }, { label: t("to") }].concat(...L_.map((k) => [{ label: lab(k) + " (" + t("unit_m2") + ")", cls: "num" }].concat(C.isAsphalt(k) ? [{ label: t("u_tonneShort"), cls: "num" }] : [], [{ label: "%", cls: "num" }])), [{ label: t("workDays"), cls: "num" }]),
        rows: P_.map((x) => [esc(x.pid ? C.projectName(x.pid) : "—"), fmtDate(x.first), fmtDate(x.last)].concat(...L_.map((k) => [x[k] ? num(x[k]) : ""].concat(C.isAsphalt(k) ? [x[k + "T"] ? tonnes(x[k + "T"]) : ""] : [], [pc(x.pid, x[k])])), [num(x.days)])),
        foot: [t("total"), "", ""].concat(...L_.map((k) => [num(tt[k])].concat(C.isAsphalt(k) ? [tonnes(tt[k + "T"])] : [], [""])), [num(tt.days)]) },
      { title: t("details"), cols: [{ label: t("date") }, { label: t("project") }, { label: t("layer") }, { label: t("pvStation") }, { label: t("primeArea"), cls: "num" }, { label: t("pvThick"), cls: "num" }, { label: t("pvTonnes"), cls: "num" }, { label: t("loadCount"), cls: "num" }, { label: t("note") }],
        rows: list.map((x) => [fmtDate(x.date), esc(C.projectName(x.project)), lab(C.layerOf(x)), `<span dir="ltr">${esc(x.station || "")}</span>`, num(x.area), x.thick ? num(x.thick, 1) : "", x.tonnes ? tonnes(x.tonnes) : "", x.loads ? num(x.loads) : "", esc(x.note || "")]),
        foot: [t("total"), "", "", "", new Set(list.map(C.layerOf)).size === 1 ? num(tt.area) : "", "", tt.t ? tonnes(tt.t) : "", tt.loads ? num(tt.loads) : "", ""] },
    ].filter(Boolean),
    text,
    csv: { name: "road_layers", rows: [[t("date"), t("project"), t("layer"), t("pvStation"), t("pvLength"), t("pvWidth"), t("primeArea"), t("pvThick"), t("pvTonnes"), t("loadCount"), t("note")]].concat(list.map((x) => [fmtDate(x.date), C.projectName(x.project), t("layer_" + C.layerOf(x)), x.station, x.len, x.width, x.area, x.thick, x.tonnes, x.loads, x.note])) },
    filename: "road_layers",
  });
}
