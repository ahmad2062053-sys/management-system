// Daily site log: loads per day per person in charge.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters, card, icon, toast, fail, confirmBox, modal } from "../ui.js";
import { esc, num, fmtDate, inRange, byDateDesc, byName, sum, tonnes, periodRange, $ } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

function rows(s) {
  return store.list("daily").filter((d) => (!s.project || d.project === s.project) && (!s.masul || d.masul === s.masul) && inRange(d.date, s.from, s.to)).sort(byDateDesc);
}
function groups(list) {
  const g = {};
  list.forEach((d) => {
    const x = (g[d.masul || "—"] = g[d.masul || "—"] || { name: d.masul || "—", days: new Set(), n: 0, t: 0, m: 0, projects: new Set() });
    x.days.add(d.date); x.n += Number(d.count) || 0; x.projects.add(d.project);
    if (d.unit === "meter") x.m += Number(d.qty) || 0; else x.t += Number(d.qty) || 0;
  });
  return Object.values(g).sort((a, b) => b.n - a.n);
}
const qtxt = (x) => [x.t ? tonnes(x.t) + " " + t("u_tonneShort") : "", x.m ? num(x.m, 2) + " " + t("u_meterShort") : ""].filter(Boolean).join(" + ") || "—";

export default {
  title: () => t("daily"),
  render(ctx) {
    const s = ctx.s, ed = store.canEdit();
    const list = rows(s), G = groups(list);
    const ms = store.list("masuls").slice().sort(byName);
    return pageHead(t("daily"), {
      sub: t("dailySub"),
      actions: btn(t("print"), { icon: "print", act: "print" }) + (ed ? btn(t("addDaily"), { kind: "primary", icon: "plus", act: "add" }) : ""),
    }) + filters([
      { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
      { type: "select", k: "masul", label: t("inCharge"), opts: ms.map((m) => [m.name, m.name]), v: s.masul },
      { type: "date", k: "from", label: t("from"), v: s.from },
      { type: "date", k: "to", label: t("to"), v: s.to },
    ], `<div class="row">${btn(t("thisMonth"), { kind: "ghost", sm: true, act: "month" })}${btn(t("clear"), { kind: "ghost", sm: true, act: "clear" })}</div>`)
      + `<div class="grid g-2">
        <div>${table({
          rows: list, act: "edit", limit: s.limit || 100,
          cols: [
            { label: t("date"), get: (d) => `<span class="nowrap" dir="ltr">${fmtDate(d.date)}</span>` },
            { label: t("project"), get: (d) => esc(C.projectName(d.project)) },
            { label: t("inCharge"), get: (d) => `<span class="t-main">${esc(d.masul || "")}</span>` },
            { label: t("loadCount"), cls: "num", get: (d) => `<b>${num(d.count)}</b>` },
            { label: t("material"), get: (d) => esc(L.matLabel(d.material)) },
            { label: t("quantity"), cls: "num", get: (d) => (d.qty ? (d.unit === "meter" ? num(d.qty, 2) : tonnes(d.qty)) + " " + L.loadUnit(d.unit) : "") },
            { label: t("dailyNote"), get: (d) => `<span class="t-sub">${esc(d.note || "")}</span>` },
          ],
          foot: [t("total"), "", "", num(sum(list, (d) => d.count)), "", "", ""],
          empty: empty({ ic: "daily", title: t("noDailyYet"), text: t("dailyEmptyText"), action: ed ? btn(t("addDaily"), { kind: "primary", icon: "plus", act: "add" }) : "" }),
        })}</div>
        <div>
          ${card(t("byPersonInCharge"), G.length ? `<div class="list">${G.map((x) => `<div class="li"><div class="li-ic">${icon("hat")}</div><div class="li-b"><div class="li-t">${esc(x.name)}</div><div class="li-s">${t("nDays", { n: x.days.size })} · ${qtxt(x)}</div></div><div class="li-v">${num(x.n)} ${t("loadsWord")}</div></div>`).join("")}</div>` : `<span class="muted">${t("noRecords")}</span>`)}
          <div class="mt">${card(t("peopleInCharge"), `<div class="chips">${ms.map((m) => `<span class="chip">${esc(m.name)}${ed ? `<button data-act="delMasul" data-id="${esc(m.id)}" title="${t("delete")}">${icon("x")}</button>` : ""}</span>`).join("") || `<span class="muted">${t("noPeopleInCharge")}</span>`}</div>`, { sub: t("peopleInChargeSub"), actions: ed ? btn(t("add"), { kind: "ghost", sm: true, icon: "plus", act: "addMasul" }) : "" })}</div>
        </div>
      </div>`;
  },
  actions: {
    add: (d, ctx) => P.dailyForm(ctx.s.project ? { project: ctx.s.project } : {}),
    edit: (d) => P.dailyForm(store.get("daily", d.id)),
    month: (d, ctx) => { [ctx.s.from, ctx.s.to] = periodRange("month"); ctx.rerender(); },
    clear: (d, ctx) => { ["project", "masul", "from", "to"].forEach((k) => (ctx.s[k] = "")); ctx.rerender(); },
    addMasul: () => {
      const m = modal({ title: t("addPersonInCharge"), cls: "small", body: `<div class="fld"><label for="ms_n">${t("name")}</label><input class="in" id="ms_n" autocomplete="off"></div>`, foot: `<span class="grow"></span><button class="btn btn-ghost" data-close>${t("cancel")}</button><button class="btn btn-primary" data-ok>${t("save")}</button>` });
      const inp = $("#ms_n", m.el); setTimeout(() => inp.focus(), 50);
      const go = async () => {
        const n = inp.value.trim(); if (!n) return;
        if (store.list("masuls").some((x) => x.name === n)) { toast(t("nameExists"), "bad"); return; }
        try { await store.put("masuls", null, { name: n }); toast(t("saved")); m.close(); } catch (e) { fail(e); }
      };
      $("[data-ok]", m.el).onclick = go;
      inp.onkeydown = (e) => { if (e.key === "Enter") go(); };
    },
    delMasul: async (d) => {
      const x = store.get("masuls", d.id);
      if (!x || !(await confirmBox(t("removePersonConfirm", { n: x.name })))) return;
      try { await store.del("masuls", d.id); toast(t("deleted")); } catch (e) { fail(e); }
    },
    print: (d, ctx) => {
      const s = ctx.s, list = rows(s).slice().reverse(), G = groups(list);
      const text = [t("dailyReport") + (s.project ? " · " + C.projectName(s.project) : ""), s.from || s.to ? fmtDate(s.from) + " – " + fmtDate(s.to) : ""].concat(G.map((x) => x.name + ": " + num(x.n) + " " + t("loadsWord") + " · " + t("nDays", { n: x.days.size }) + " · " + qtxt(x))).concat([t("total") + ": " + num(sum(list, (x) => x.count)) + " " + t("loadsWord")]).filter(Boolean).join("\n");
      report({
        title: t("dailyReport"),
        subtitle: [s.project ? esc(C.projectName(s.project)) : t("allProjects"), s.from || s.to ? `<span dir="ltr">${fmtDate(s.from)} – ${fmtDate(s.to)}</span>` : ""].filter(Boolean).join(" · "),
        blocks: [
          { title: t("byPersonInCharge"), cols: [{ label: t("inCharge") }, { label: t("days"), cls: "num" }, { label: t("loadCount"), cls: "num" }, { label: t("quantity"), cls: "num" }], rows: G.map((x) => [esc(x.name), num(x.days.size), num(x.n), qtxt(x)]), foot: [t("total"), num(new Set(list.map((x) => x.date)).size), num(sum(list, (x) => x.count)), qtxt(G.reduce((a, x) => ({ t: a.t + x.t, m: a.m + x.m }), { t: 0, m: 0 }))] },
          { title: t("details"), cols: [{ label: t("date") }, { label: t("project") }, { label: t("inCharge") }, { label: t("loadCount"), cls: "num" }, { label: t("material") }, { label: t("quantity"), cls: "num" }, { label: t("dailyNote") }], rows: list.map((x) => [fmtDate(x.date), esc(C.projectName(x.project)), esc(x.masul || ""), num(x.count), esc(L.matLabel(x.material)), x.qty ? (x.unit === "meter" ? num(x.qty, 2) : tonnes(x.qty)) : "", esc(x.note || "")]) },
        ],
        text, csv: { name: "daily", rows: [[t("date"), t("project"), t("inCharge"), t("loadCount"), t("material"), t("unit"), t("quantity"), t("dailyNote")]].concat(list.map((x) => [fmtDate(x.date), C.projectName(x.project), x.masul, x.count, L.matLabel(x.material), L.loadUnit(x.unit), x.qty, x.note])) },
        filename: "daily_report",
      });
    },
  },
};
