// Drivers: balances list (#/drivers) and one driver's account statement (#/driver/NAME).
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters, card, kv, icon } from "../ui.js";
import { esc, money, num, fmtDate, inRange, byDate, byDateDesc, norm, sum, tonnes } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

function listView(ctx) {
  const s = ctx.s, q = norm(s.q), ed = store.canEdit();
  let rows = C.driverAccounts({ project: s.project, from: s.from, to: s.to }).filter((a) => a.n || a.paid || a.reg);
  if (q) rows = rows.filter((a) => norm(a.name + " " + a.truck).includes(q));
  if (s.owed === "owed") rows = rows.filter((a) => a.balance > 0);
  rows.sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
  rows.forEach((a) => (a.id = a.name));
  return pageHead(t("drivers"), {
    sub: t("driversSub"),
    actions: btn(t("print"), { icon: "print", act: "printAll" }) + (ed ? btn(t("newDriver"), { icon: "plus", act: "addDriver" }) + btn(t("payDriver"), { kind: "primary", icon: "wallet", act: "pay" }) : ""),
  }) + filters([
    { type: "search", k: "q", v: s.q, ph: t("searchDrivers") },
    { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
    { type: "select", k: "owed", label: t("show"), opts: [["owed", t("onlyOwed")]], all: t("allDrivers"), v: s.owed },
    { type: "date", k: "from", label: t("from"), v: s.from },
    { type: "date", k: "to", label: t("to"), v: s.to },
  ]) + `<div class="sumbar"><div class="sum"><span>${t("totalDue")}</span><b>${money(sum(rows, (a) => a.due))}</b></div><div class="sum"><span>${t("paid")}</span><b>${money(sum(rows, (a) => a.paid))}</b></div><div class="sum"><span>${t("remaining")}</span><b class="${sum(rows, (a) => a.balance) > 0 ? "v-bad" : ""}">${money(sum(rows, (a) => a.balance))}</b></div></div>`
    + table({
      rows, act: "open",
      cols: [
        { label: t("driver"), get: (a) => `<div class="cell-2"><span class="t-main">${esc(a.name)}</span><span class="t-sub" dir="ltr">${esc(a.truck || "")}</span></div>` },
        { label: t("loadCount"), cls: "num", get: (a) => num(a.n) },
        { label: t("quantity"), cls: "num", get: (a) => [a.t ? tonnes(a.t) + " " + t("u_tonneShort") : "", a.mt ? num(a.mt, 2) + " " + t("u_meterShort") : ""].filter(Boolean).join(" + ") || "—" },
        { label: t("lastLoad"), get: (a) => `<span dir="ltr">${fmtDate(a.last)}</span>` },
        { label: t("totalDue"), cls: "num", get: (a) => num(a.due) },
        { label: t("paid"), cls: "num", get: (a) => num(a.paid) },
        { label: t("remaining"), cls: "num", get: (a) => `<b class="${a.balance > 0 ? "v-bad" : a.balance < 0 ? "v-good" : ""}">${num(a.balance)}</b>` },
      ],
      foot: [t("total"), num(sum(rows, (a) => a.n)), "", "", num(sum(rows, (a) => a.due)), num(sum(rows, (a) => a.paid)), money(sum(rows, (a) => a.balance))],
      empty: empty({ ic: "driver", title: t("noDriversYet"), text: t("noDriversText") }),
    });
}

function info(name, s) {
  const loads = store.list("loads").filter((l) => l.driver === name && (!s.project || l.project === s.project) && inRange(l.date, s.from, s.to)).sort(byDate);
  const pays = store.list("payments").filter((p) => p.driver === name && (!s.project || p.project === s.project) && inRange(p.date, s.from, s.to)).sort(byDate);
  const due = sum(loads, C.loadCost), paid = sum(pays, (p) => p.amount);
  const g = {};
  loads.forEach((l) => { const k = (l.material || "—") + "|" + (l.unit || "tonne") + "|" + (l.price || 0); const x = (g[k] = g[k] || { m: l.material, u: l.unit, p: Number(l.price) || 0, n: 0, q: 0, v: 0 }); x.n++; x.q += Number(l.qty) || 0; x.v += C.loadCost(l); });
  return { loads, pays, due, paid, balance: due - paid, groups: Object.values(g) };
}

function detailView(ctx) {
  const name = ctx.p[0] || "", s = ctx.s, ed = store.canEdit();
  const reg = store.list("drivers").find((d) => d.name === name);
  const x = info(name, s);
  const truck = C.truckOf(name);
  return pageHead(esc(name), {
    back: "#/drivers",
    sub: [truck ? `<span dir="ltr">${esc(truck)}</span>` : "", reg && reg.phone ? `<a href="tel:${esc(reg.phone)}" dir="ltr">${esc(reg.phone)}</a>` : ""].filter(Boolean).join(" · ") || t("driverAccount"),
    actions: btn(t("statement"), { icon: "print", act: "printOne" }) + (ed ? btn(reg ? t("editDriver") : t("addDetails"), { icon: "edit", act: "editDriver" }) + btn(t("payDriver"), { kind: "primary", icon: "wallet", act: "payOne" }) : ""),
  }) + filters([
    { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
    { type: "date", k: "from", label: t("from"), v: s.from },
    { type: "date", k: "to", label: t("to"), v: s.to },
  ]) + `<div class="ticket-sum"><div><span>${t("totalDue")}</span><b>${money(x.due)}</b></div><div><span>${t("paid")}</span><b class="v-good">${money(x.paid)}</b></div><div><span>${t("remaining")}</span><b class="${x.balance > 0 ? "v-bad" : ""}">${money(x.balance)}</b></div></div>`
    + `<div class="grid g-2 mt">
      ${card(t("loads"), table({
        rows: x.loads.slice().sort(byDateDesc), act: "editLoad", limit: s.limit || 100,
        cols: P.loadCols({ driver: false }),
        empty: empty({ ic: "truck", title: t("noLoadsYet") }),
      }), { flush: x.loads.length > 0, sub: t("nRecords", { n: x.loads.length }) })}
      <div>
        ${card(t("byMaterial"), x.groups.length ? `<div class="list">${x.groups.map((g) => `<div class="li"><div class="li-ic">${icon("box")}</div><div class="li-b"><div class="li-t">${esc(L.matLabel(g.m))}</div><div class="li-s">${num(g.n)} ${t("loadsWord")} · ${(g.u === "meter" ? num(g.q, 2) : tonnes(g.q))} ${L.loadUnit(g.u)} × ${num(g.p)}</div></div><div class="li-v">${num(g.v)}</div></div>`).join("")}</div>` : `<span class="muted">${t("noRecords")}</span>`)}
        <div class="mt">${card(t("payments"), table({
          rows: x.pays.slice().sort(byDateDesc), act: ed ? "editPay" : null,
          cols: [
            { label: t("date"), get: (p) => `<span dir="ltr">${fmtDate(p.date)}</span>` },
            { label: t("note"), get: (p) => esc([p.project ? C.projectName(p.project) : "", p.method ? t("pm_" + p.method) : "", p.note].filter(Boolean).join(" · ")) },
            { label: t("amount"), cls: "num", get: (p) => `<b>${num(p.amount)}</b>` },
          ],
          empty: empty({ ic: "wallet", title: t("noPaymentsYet") }),
        }), { flush: x.pays.length > 0 })}</div>
        ${reg ? `<div class="mt">${card(t("driverDetails"), kv([[t("phone"), esc(reg.phone || "")], [t("truckNo"), esc(reg.truck || "")], [t("truckOwner"), esc(reg.owner || "")], [t("defaultHaulPrice"), reg.rate ? money(reg.rate) : ""], [t("note"), esc(reg.note || "")]]))}</div>` : ""}
      </div>
    </div>`;
}

function printStatement(name, s) {
  const x = info(name, s);
  const truck = C.truckOf(name);
  const text = [t("driverStatement") + ": " + name + (truck ? " (" + truck + ")" : ""), s.project ? t("project") + ": " + C.projectName(s.project) : "", s.from || s.to ? fmtDate(s.from) + " – " + fmtDate(s.to) : ""]
    .concat(x.groups.map((g) => L.matLabel(g.m) + ": " + g.n + " " + t("loadsWord") + " · " + (g.u === "meter" ? num(g.q, 2) : tonnes(g.q)) + " × " + num(g.p) + " = " + num(g.v)))
    .concat(["", t("totalDue") + ": " + money(x.due), t("paid") + ": " + money(x.paid), t("remaining") + ": " + money(x.balance)]).filter((l, i) => l !== "" || i > 2).join("\n");
  report({
    title: t("driverStatement"), subtitle: esc(name) + (truck ? ` · <span dir="ltr">${esc(truck)}</span>` : ""),
    meta: [[t("project"), s.project ? esc(C.projectName(s.project)) : t("allProjects")], [t("period"), s.from || s.to ? fmtDate(s.from) + " – " + fmtDate(s.to) : t("allTime")], [t("loadCount"), num(x.loads.length)]],
    blocks: [
      { title: t("loads"), cols: [{ label: "#" }, { label: t("date") }, { label: t("project") }, { label: t("material") }, { label: t("ticketNo") }, { label: t("quantity"), cls: "num" }, { label: t("haulPrice"), cls: "num" }, { label: t("total"), cls: "num" }], rows: x.loads.map((l, i) => [i + 1, fmtDate(l.date), esc(C.projectName(l.project)), esc(L.matLabel(l.material)), esc(l.wasl || ""), (l.unit === "meter" ? num(l.qty, 2) : tonnes(l.qty)) + " " + L.loadUnit(l.unit), num(l.price), num(C.loadCost(l))]), foot: ["", t("total"), "", "", "", P.loadTotals(x.loads).qtyText, "", money(x.due)] },
      x.pays.length ? { title: t("payments"), cols: [{ label: t("date") }, { label: t("note") }, { label: t("amount"), cls: "num" }], rows: x.pays.map((p) => [fmtDate(p.date), esc([p.project ? C.projectName(p.project) : "", p.note].filter(Boolean).join(" · ")), num(p.amount)]), foot: [t("total"), "", money(x.paid)] } : null,
      { totals: [[t("totalDue"), money(x.due)], [t("paid"), money(x.paid)], [t("remaining"), money(x.balance), true]] },
    ].filter(Boolean),
    signatures: [[t("driverSig"), name], [store.settings().sigAT || t("preparedBy"), store.settings().sigA], [store.settings().sigBT || t("approvedBy"), store.settings().sigB]],
    text, csv: { name: "driver_" + name, rows: [[t("date"), t("project"), t("material"), t("ticketNo"), t("unit"), t("quantity"), t("haulPrice"), t("total")]].concat(x.loads.map((l) => [fmtDate(l.date), C.projectName(l.project), L.matLabel(l.material), l.wasl, L.loadUnit(l.unit), l.qty, l.price, C.loadCost(l)])) },
    filename: "driver_" + name,
  });
}

export default {
  nav: () => "drivers",
  title: (ctx) => (ctx.name === "driver" ? esc(ctx.p[0] || "") : t("drivers")),
  render: (ctx) => (ctx.name === "driver" ? detailView(ctx) : listView(ctx)),
  actions: {
    open: (d) => (location.hash = "#/driver/" + encodeURIComponent(d.id)),
    addDriver: () => P.driverForm(),
    pay: () => P.driverPayForm(),
    payOne: (d, ctx) => P.driverPayForm({ driver: ctx.p[0], project: ctx.s.project || "" }),
    editPay: (d) => P.driverPayForm(store.get("payments", d.id)),
    editLoad: (d) => P.loadForm(store.get("loads", d.id)),
    editDriver: (d, ctx) => {
      const reg = store.list("drivers").find((x) => x.name === ctx.p[0]);
      P.driverForm(reg || { name: ctx.p[0], truck: C.truckOf(ctx.p[0]) });
    },
    printOne: (d, ctx) => printStatement(ctx.p[0], ctx.s),
    printAll: (d, ctx) => {
      const s = ctx.s;
      const rows = C.driverAccounts({ project: s.project, from: s.from, to: s.to }).filter((a) => a.n || a.paid).sort((a, b) => b.balance - a.balance);
      report({
        title: t("driverBalances"), subtitle: [s.project ? esc(C.projectName(s.project)) : t("allProjects"), s.from || s.to ? fmtDate(s.from) + " – " + fmtDate(s.to) : ""].filter(Boolean).join(" · "),
        blocks: [{ cols: [{ label: t("driver") }, { label: t("truckNo") }, { label: t("loadCount"), cls: "num" }, { label: t("totalDue"), cls: "num" }, { label: t("paid"), cls: "num" }, { label: t("remaining"), cls: "num" }], rows: rows.map((a) => [esc(a.name), esc(a.truck || ""), num(a.n), num(a.due), num(a.paid), num(a.balance)]), foot: [t("total"), "", num(sum(rows, (a) => a.n)), num(sum(rows, (a) => a.due)), num(sum(rows, (a) => a.paid)), money(sum(rows, (a) => a.balance))] }],
        csv: { name: "driver_balances", rows: [[t("driver"), t("truckNo"), t("loadCount"), t("totalDue"), t("paid"), t("remaining")]].concat(rows.map((a) => [a.name, a.truck, a.n, a.due, a.paid, a.balance])) },
        filename: "driver_balances",
      });
    },
  },
};
