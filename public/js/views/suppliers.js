// Suppliers: balances (credit purchases − payments) and statements.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters, card, kv } from "../ui.js";
import { esc, money, num, fmtDate, byDate, byDateDesc, norm, sum } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

function listView(ctx) {
  const s = ctx.s, q = norm(s.q), ed = store.canEdit();
  let rows = C.supplierAccounts();
  if (q) rows = rows.filter((a) => norm(a.name + " " + (a.s.phone || "")).includes(q));
  if (s.kind) rows = rows.filter((a) => a.s.kind === s.kind);
  rows.sort((a, b) => b.balance - a.balance || String(a.name).localeCompare(String(b.name)));
  return pageHead(t("suppliers"), {
    sub: t("suppliersSub"),
    actions: ed ? btn(t("newSupplier"), { icon: "plus", act: "add" }) + btn(t("paySupplier"), { kind: "primary", icon: "wallet", act: "pay" }) : "",
  }) + filters([
    { type: "search", k: "q", v: s.q, ph: t("searchSuppliers") },
    { type: "select", k: "kind", label: t("supplierKind"), opts: L.supKindOpts(), v: s.kind },
  ]) + `<div class="sumbar"><div class="sum"><span>${t("totalPurchases")}</span><b>${money(sum(rows, (a) => a.bought))}</b></div><div class="sum"><span>${t("onCredit")}</span><b>${money(sum(rows, (a) => a.credit))}</b></div><div class="sum"><span>${t("paid")}</span><b>${money(sum(rows, (a) => a.paid))}</b></div><div class="sum"><span>${t("weOwe")}</span><b class="${sum(rows, (a) => a.balance) > 0 ? "v-bad" : ""}">${money(sum(rows, (a) => a.balance))}</b></div></div>`
    + table({
      rows, act: "open",
      cols: [
        { label: t("supplierName"), get: (a) => `<div class="cell-2"><span class="t-main">${esc(a.name)}</span><span class="t-sub">${a.s.kind ? esc(t("sk_" + a.s.kind)) : ""}</span></div>` },
        { label: t("phone"), get: (a) => (a.s.phone ? `<span dir="ltr">${esc(a.s.phone)}</span>` : "") },
        { label: t("lastPurchase"), get: (a) => `<span dir="ltr">${fmtDate(a.last)}</span>` },
        { label: t("totalPurchases"), cls: "num", get: (a) => num(a.bought) },
        { label: t("onCredit"), cls: "num", get: (a) => num(a.credit) },
        { label: t("paid"), cls: "num", get: (a) => num(a.paid) },
        { label: t("remaining"), cls: "num", get: (a) => `<b class="${a.balance > 0 ? "v-bad" : ""}">${num(a.balance)}</b>` },
      ],
      foot: [t("total"), "", "", num(sum(rows, (a) => a.bought)), num(sum(rows, (a) => a.credit)), num(sum(rows, (a) => a.paid)), money(sum(rows, (a) => a.balance))],
      empty: empty({ ic: "supplier", title: t("noSuppliersYet"), text: t("noSuppliersText"), action: ed ? btn(t("newSupplier"), { kind: "primary", icon: "plus", act: "add" }) : "" }),
    });
}

function data(id) {
  const buys = store.list("expenses").filter((e) => e.supplier === id).sort(byDate);
  const pays = store.list("suppay").filter((p) => p.supplier === id).sort(byDate);
  const credit = sum(buys.filter((e) => e.pay === "credit"), C.expCost), paid = sum(pays, (p) => C.toIQD(p.amount, p.cur));
  return { buys, pays, credit, paid, balance: credit - paid, bought: sum(buys, C.expCost) };
}

function detailView(ctx) {
  const sp = store.get("suppliers", ctx.p[0]);
  if (!sp) return pageHead(t("notFound"), { back: "#/suppliers" }) + empty({ ic: "supplier", title: t("notFound") });
  const x = data(sp.id), ed = store.canEdit();
  return pageHead(esc(sp.name), {
    back: "#/suppliers",
    sub: [sp.kind ? t("sk_" + sp.kind) : "", sp.phone ? `<a href="tel:${esc(sp.phone)}" dir="ltr">${esc(sp.phone)}</a>` : ""].filter(Boolean).join(" · "),
    actions: btn(t("statement"), { icon: "print", act: "print" }) + (ed ? btn(t("edit"), { icon: "edit", act: "edit" }) + btn(t("addPurchase"), { icon: "plus", act: "buy" }) + btn(t("paySupplier"), { kind: "primary", icon: "wallet", act: "payOne" }) : ""),
  }) + `<div class="ticket-sum"><div><span>${t("onCredit")}</span><b>${money(x.credit)}</b></div><div><span>${t("paid")}</span><b class="v-good">${money(x.paid)}</b></div><div><span>${t("remaining")}</span><b class="${x.balance > 0 ? "v-bad" : ""}">${money(x.balance)}</b></div></div>
    <div class="grid g-2 mt">
      ${card(t("purchases"), table({ rows: x.buys.slice().sort(byDateDesc), act: "editBuy", cols: P.expenseCols(), empty: empty({ ic: "receipt", title: t("noPurchasesYet") }) }), { flush: x.buys.length > 0, sub: t("totalPurchases") + ": " + money(x.bought) })}
      <div>
        ${card(t("payments"), table({
          rows: x.pays.slice().sort(byDateDesc), act: ed ? "editPay" : null,
          cols: [
            { label: t("date"), get: (p) => `<span dir="ltr">${fmtDate(p.date)}</span>` },
            { label: t("payMethod"), get: (p) => t("pm_" + (p.method || "cash")) + (p.note ? ` <span class="t-sub">${esc(p.note)}</span>` : "") },
            { label: t("amount"), cls: "num", get: (p) => `<b>${money(p.amount, p.cur)}</b>` },
          ],
          empty: empty({ ic: "wallet", title: t("noPaymentsYet") }),
        }), { flush: x.pays.length > 0 })}
        <div class="mt">${card(t("details"), kv([[t("phone"), esc(sp.phone || "")], [t("address"), esc(sp.address || "")], [t("note"), esc(sp.note || "")]]) || `<span class="muted">—</span>`)}</div>
      </div>
    </div>`;
}

export default {
  nav: () => "suppliers",
  title: (ctx) => (ctx.name === "supplier" ? esc(C.nameOf("suppliers", ctx.p[0]) || t("suppliers")) : t("suppliers")),
  render: (ctx) => (ctx.name === "supplier" ? detailView(ctx) : listView(ctx)),
  actions: {
    open: (d) => (location.hash = "#/supplier/" + d.id),
    add: () => P.supplierForm(),
    edit: (d, ctx) => P.supplierForm(store.get("suppliers", ctx.p[0])),
    pay: () => P.supPayForm(),
    payOne: (d, ctx) => P.supPayForm({ supplier: ctx.p[0] }),
    editPay: (d) => P.supPayForm(store.get("suppay", d.id)),
    buy: (d, ctx) => P.expenseForm({ supplier: ctx.p[0], pay: "credit" }),
    editBuy: (d) => P.expenseForm(store.get("expenses", d.id)),
    print: (d, ctx) => {
      const sp = store.get("suppliers", ctx.p[0]), x = data(sp.id);
      report({
        title: t("supplierStatement"), subtitle: esc(sp.name),
        meta: [[t("supplierKind"), sp.kind ? t("sk_" + sp.kind) : ""], [t("phone"), esc(sp.phone || "")], [t("address"), esc(sp.address || "")]],
        blocks: [
          { title: t("purchases"), cols: [{ label: t("date") }, { label: t("description") }, { label: t("project") }, { label: t("invoiceRef") }, { label: t("payMode") }, { label: t("amount"), cls: "num" }], rows: x.buys.map((e) => [fmtDate(e.date), esc(e.desc || ""), e.project ? esc(C.projectName(e.project)) : t("overheadGeneral"), esc(e.ref || ""), e.pay === "credit" ? t("payCredit") : t("payCash"), money(e.amount, e.cur)]), foot: [t("total"), "", "", "", "", money(x.bought)] },
          { title: t("payments"), cols: [{ label: t("date") }, { label: t("payMethod") }, { label: t("note") }, { label: t("amount"), cls: "num" }], rows: x.pays.map((p) => [fmtDate(p.date), t("pm_" + (p.method || "cash")), esc(p.note || ""), money(p.amount, p.cur)]), foot: [t("total"), "", "", money(x.paid)] },
          { totals: [[t("onCredit"), money(x.credit)], [t("paid"), money(x.paid)], [t("remaining"), money(x.balance), true]] },
        ],
        text: [t("supplierStatement") + ": " + sp.name, t("onCredit") + ": " + money(x.credit), t("paid") + ": " + money(x.paid), t("remaining") + ": " + money(x.balance)].join("\n"),
        signatures: [[t("supplierSig"), sp.name], [store.settings().sigAT || t("preparedBy"), store.settings().sigA]],
        filename: "supplier_" + sp.name,
      });
    },
  },
};
