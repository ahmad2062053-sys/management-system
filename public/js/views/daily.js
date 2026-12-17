// Daily site log: loads per day per person in charge.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters, card, icon, toast, fail, confirmBox, modal, badge } from "../ui.js";
import { esc, num, money, compact, fmtDate, inRange, byDateDesc, byName, sum, tonnes, periodRange, $ } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

function rows(s) {
  return store.list("daily").filter((d) => (!s.project || d.project === s.project) && (!s.masul || d.masul === s.masul) && inRange(d.date, s.from, s.to)).sort(byDateDesc);
}
function groups(list) {
  const g = {};
  list.forEach((d) => {
    const x = (g[d.masul || "—"] = g[d.masul || "—"] || { name: d.masul || "—", days: new Set(), n: 0, t: 0, m: 0, projects: new Set() });
    x.days.add(d.date); x.n += Number(d.count) || 0; x.projects.add(d.project); x.v = (x.v || 0) + C.dailyCost(d);
    if (d.unit === "meter") x.m += Number(d.qty) || 0; else x.t += Number(d.qty) || 0;
  });
  return Object.values(g).sort((a, b) => b.n - a.n);
}
const qtxt = (x) => [x.t ? tonnes(x.t) + " " + t("u_tonneShort") : "", x.m ? num(x.m, 2) + " " + t("u_meterShort") : ""].filter(Boolean).join(" + ") || "—";

const qcell = (d) => (d.qty ? (d.unit === "meter" ? num(d.qty, 2) : tonnes(d.qty)) + " " + L.loadUnit(d.unit) : "");

export default {
  title: () => t("daily"),
  render(ctx) {
    const s = ctx.s, ed = store.canEdit();
    const list = rows(s);
    const ms = store.list("masuls").slice().sort(byName);
    const acc = C.masulAccounts({ project: s.project, from: s.from, to: s.to }).filter((a) => a.reg || a.due || a.paid).sort((a, b) => b.balance - a.balance || String(a.name).localeCompare(String(b.name)));
    const pays = store.list("masulpay").filter((p) => (!s.masul || p.masul === s.masul) && (!s.project || !p.project || p.project === s.project) && inRange(p.date, s.from, s.to)).sort(byDateDesc);
    const accCard = card(t("masulAccounts"), acc.length ? `<div class="list">${acc.map((a) => `
      <div class="li acc${s.masul === a.name ? " on" : ""}">
        <button type="button" class="li-ic" data-act="pickMasul" data-v="${esc(a.name)}" title="${esc(a.name)}">${icon("hat")}</button>
        <button type="button" class="li-b acc-b" data-act="pickMasul" data-v="${esc(a.name)}">
          <div class="li-t">${esc(a.name)}</div>
          <div class="li-s">${[a.n ? num(a.n) + " " + t("loadsWord") : "", a.t ? tonnes(a.t) + " " + t("u_tonneShort") : "", a.mt ? num(a.mt, 2) + " " + t("u_meterShort") : ""].filter(Boolean).join(" · ") || "—"}</div>
          <div class="acc-m"><span>${t("totalDue")} <b>${compact(a.due)}</b></span><span>${t("paid")} <b>${compact(a.paid)}</b></span></div>
        </button>
        <div class="acc-v"><small>${t("remaining")}</small><b class="${a.balance > 0 ? "v-bad" : ""}" data-tip="${esc(money(a.balance))}">${compact(a.balance)}</b>${ed ? `<button type="button" class="btn btn-sm" data-act="pay" data-v="${esc(a.name)}">${icon("wallet")}<span>${t("pay")}</span></button>` : ""}</div>
      </div>`).join("")}</div>` : `<span class="muted">${t("noRecords")}</span>`, { sub: t("masulAccountsSub") });
    const payCard = pays.length ? `<div class="mt">${card(t("masulPayments"), table({
      rows: pays, act: "editPay", limit: s.allPays ? 0 : 8, moreAct: "allPays",
      cols: [
        { label: t("date"), get: (p) => `<span class="nowrap" dir="ltr">${fmtDate(p.date)}</span>` },
        { label: t("inCharge"), get: (p) => `<span class="t-main">${esc(p.masul)}</span>` },
        { label: t("amount"), cls: "num", get: (p) => `<b>${num(p.amount)}</b>` },
      ],
      foot: [t("total"), "", money(sum(pays, (p) => p.amount))],
    }), { flush: true })}</div>` : "";
    const peopleCard = `<div class="mt">${card(t("peopleInCharge"), `<div class="chips">${ms.map((m) => `<span class="chip">${esc(m.name)}${ed ? `<button data-act="renameMasul" data-id="${esc(m.id)}" title="${t("renamePerson")}">${icon("edit")}</button><button data-act="delMasul" data-id="${esc(m.id)}" title="${t("delete")}">${icon("x")}</button>` : ""}</span>`).join("") || `<span class="muted">${t("noPeopleInCharge")}</span>`}</div>`, { sub: t("peopleInChargeSub"), actions: ed ? btn(t("add"), { kind: "ghost", sm: true, icon: "plus", act: "addMasul" }) : "" })}</div>`;
    return pageHead(t("daily"), {
      sub: t("dailySub"),
      actions: btn(t("print"), { icon: "print", act: "print" }) + btn(t("siteReport"), { icon: "download", act: "siteReport" }) + (ed ? btn(t("payMasul"), { icon: "wallet", act: "pay" }) + btn(t("addDaily"), { kind: "primary", icon: "plus", act: "add" }) : ""),
    }) + filters([
      { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
      { type: "select", k: "masul", label: t("inCharge"), opts: ms.map((m) => [m.name, m.name]), v: s.masul },
      { type: "date", k: "from", label: t("from"), v: s.from },
      { type: "date", k: "to", label: t("to"), v: s.to },
    ], `<div class="row">${btn(t("thisMonth"), { kind: "ghost", sm: true, act: "month" })}${btn(t("clear"), { kind: "ghost", sm: true, act: "clear" })}</div>`)
      + `<div class="daily-grid">
        <div class="dg-acc">${accCard}</div>
        <div class="dg-main">${table({
          rows: list, act: "edit", limit: s.limit || 100,
          cols: [
            { label: t("date"), get: (d) => `<span class="nowrap" dir="ltr">${fmtDate(d.date)}</span>` },
            { label: t("inCharge"), get: (d) => `<div class="cell-2"><span class="t-main">${esc(d.masul || "")}</span><span class="t-sub">${esc(C.projectName(d.project))}</span></div>` },
            { label: t("quantity"), cls: "num", get: (d) => `<div class="cell-2"><span>${qcell(d) || (d.count ? num(d.count) + " " + t("loadsWord") : "")}</span><span class="t-sub">${[qcell(d) && d.count ? num(d.count) + " " + t("loadsWord") : "", d.material ? esc(L.matLabel(d.material)) : ""].filter(Boolean).join(" · ")}</span></div>` },
            { label: t("dailyAmount"), cls: "num", get: (d) => { const v = C.dailyCost(d); return `<div class="cell-2">${v ? `<b>${num(v)}</b>` : d.qty ? badge(t("noPrice"), "warn") : ""}<span class="t-sub">${d.price ? "× " + num(d.price) : ""}</span></div>`; } },
          ],
          foot: [t("total"), "", qtxt(groups(list).reduce((a, x) => ({ t: a.t + x.t, m: a.m + x.m }), { t: 0, m: 0 })), money(sum(list, C.dailyCost))],
          empty: empty({ ic: "daily", title: t("noDailyYet"), text: t("dailyEmptyText"), action: ed ? btn(t("addDaily"), { kind: "primary", icon: "plus", act: "add" }) : "" }),
        })}</div>
        <div class="dg-side">${payCard}${peopleCard}</div>
      </div>`;
  },
  actions: {
    siteReport: async (d, ctx) => (await import("../siteday.js")).siteDayForm({ project: ctx.s.project || "" }),
    add: (d, ctx) => P.dailyForm(Object.assign({}, ctx.s.project ? { project: ctx.s.project } : {}, ctx.s.masul ? { masul: ctx.s.masul } : {})),
    pay: (d, ctx) => P.masulPayForm(Object.assign({}, d.v || ctx.s.masul ? { masul: d.v || ctx.s.masul } : {}, ctx.s.project ? { project: ctx.s.project } : {})),
    editPay: (d) => P.masulPayForm(store.get("masulpay", d.id)),
    allPays: (d, ctx) => { ctx.s.allPays = true; ctx.rerender(); },
    pickMasul: (d, ctx) => { ctx.s.masul = ctx.s.masul === d.v ? "" : d.v; ctx.rerender(); },
    renameMasul: (d) => {
      const x = store.get("masuls", d.id); if (!x) return;
      const m = modal({ title: t("renamePerson"), cls: "small", body: `<div class="fld"><label for="ms_r">${t("name")}</label><input class="in" id="ms_r" autocomplete="off" value="${esc(x.name)}"></div>`, foot: `<span class="grow"></span><button class="btn btn-ghost" data-close>${t("cancel")}</button><button class="btn btn-primary" data-ok>${t("save")}</button>` });
      const inp = $("#ms_r", m.el); setTimeout(() => { inp.focus(); inp.select(); }, 50);
      const go = async () => {
        const n = inp.value.trim(), old = x.name; if (!n || n === old) { m.close(); return; }
        if (store.list("masuls").some((y) => y.name === n && y.id !== x.id)) { toast(t("nameExists"), "bad"); return; }
        try {
          await store.put("masuls", x.id, Object.assign({}, x, { name: n }));
          // the daily reports and payments keep the name, so move them to the new one too
          for (const col of ["daily", "masulpay"]) for (const r of store.list(col).filter((r) => r.masul === old)) await store.put(col, r.id, Object.assign({}, r, { masul: n }));
          toast(t("renamed")); m.close();
        } catch (e) { fail(e); }
      };
      $("[data-ok]", m.el).onclick = go;
      inp.onkeydown = (e) => { if (e.key === "Enter") go(); };
    },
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
      const acc = C.masulAccounts({ project: s.project, from: s.from, to: s.to }).filter((a) => (!s.masul || a.name === s.masul) && (a.due || a.paid));
      const total = sum(list, C.dailyCost);
      const text = [t("dailyReport") + (s.project ? " · " + C.projectName(s.project) : ""), s.from || s.to ? fmtDate(s.from) + " – " + fmtDate(s.to) : ""]
        .concat(G.map((x) => x.name + ": " + [x.n ? num(x.n) + " " + t("loadsWord") : "", qtxt(x)].filter(Boolean).join(" · ") + (x.v ? " · " + money(x.v) : "")))
        .concat([t("total") + ": " + money(total)]).filter(Boolean).join("\n");
      report({
        title: s.masul ? t("statement") + " · " + esc(s.masul) : t("dailyReport"),
        subtitle: [s.project ? esc(C.projectName(s.project)) : t("allProjects"), s.from || s.to ? `<span dir="ltr">${fmtDate(s.from)} – ${fmtDate(s.to)}</span>` : ""].filter(Boolean).join(" · "),
        blocks: [
          { title: t("masulAccounts"), cols: [{ label: t("inCharge") }, { label: t("loadCount"), cls: "num" }, { label: t("quantity"), cls: "num" }, { label: t("totalDue"), cls: "num" }, { label: t("paid"), cls: "num" }, { label: t("remaining"), cls: "num" }], rows: acc.map((a) => [esc(a.name), num(a.n), qtxt({ t: a.t, m: a.mt }), num(a.due), num(a.paid), num(a.balance)]), foot: [t("total"), num(sum(acc, (a) => a.n)), "", num(sum(acc, (a) => a.due)), num(sum(acc, (a) => a.paid)), money(sum(acc, (a) => a.balance))] },
          { title: t("details"), cols: [{ label: t("date") }, { label: t("project") }, { label: t("inCharge") }, { label: t("loadCount"), cls: "num" }, { label: t("material") }, { label: t("quantity"), cls: "num" }, { label: t("dailyPrice"), cls: "num" }, { label: t("dailyAmount"), cls: "num" }], rows: list.map((x) => [fmtDate(x.date), esc(C.projectName(x.project)), esc(x.masul || ""), x.count ? num(x.count) : "", esc(x.material ? L.matLabel(x.material) : ""), qcell(x), x.price ? num(x.price) : "", num(C.dailyCost(x))]), foot: [t("total"), "", "", num(sum(list, (x) => x.count)), "", "", "", money(total)] },
        ].concat(s.masul ? [{ title: t("masulPayments"), cols: [{ label: t("date") }, { label: t("payMethod") }, { label: t("note") }, { label: t("amount"), cls: "num" }], rows: store.list("masulpay").filter((p) => p.masul === s.masul && inRange(p.date, s.from, s.to)).sort((a, b) => (a.date < b.date ? -1 : 1)).map((p) => [fmtDate(p.date), t("pm_" + (p.method || "cash")), esc(p.note || ""), num(p.amount)]) }] : []),
        text, csv: { name: "daily", rows: [[t("date"), t("project"), t("inCharge"), t("loadCount"), t("material"), t("unit"), t("quantity"), t("dailyPrice"), t("dailyAmount"), t("dailyNote")]].concat(list.map((x) => [fmtDate(x.date), C.projectName(x.project), x.masul, x.count, L.matLabel(x.material), L.loadUnit(x.unit), x.qty, x.price, C.dailyCost(x), x.note])) },
        filename: s.masul ? "statement_" + s.masul : "daily_report",
      });
    },
  },
};
