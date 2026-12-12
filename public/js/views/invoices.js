// Client side: payment certificates (مستخلصات), client payments, client accounts.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters, tabs, badge, kpi } from "../ui.js";
import { esc, money, num, compact, fmtDate, inRange, byDateDesc, sum, pct } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";
import { printCert } from "./project.js";

const TABS = ["certs", "receipts", "accounts"];
const pcur = (pid) => (store.get("projects", pid) || {}).cur || "IQD";

function certs(s) {
  const rows = store.list("invoices").filter((i) => (!s.project || i.project === s.project) && (!s.status || i.status === s.status) && inRange(i.date, s.from, s.to)).sort(byDateDesc);
  const ed = store.canEdit();
  return filters([
    { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
    { type: "select", k: "status", label: t("status"), opts: L.invStatusOpts(), v: s.status },
    { type: "date", k: "from", label: t("from"), v: s.from },
    { type: "date", k: "to", label: t("to"), v: s.to },
  ]) + table({
    rows, act: ed ? "edit" : "print", limit: s.limit || 100,
    cols: [
      { label: t("certNo"), get: (i) => `<b dir="ltr">#${esc(i.no || "")}</b>` },
      { label: t("project"), get: (i) => `<span class="t-main">${esc(C.projectName(i.project))}</span>` },
      { label: t("date"), get: (i) => `<span dir="ltr">${fmtDate(i.date)}</span>` },
      { label: t("workValue"), cls: "num", get: (i) => money(i.amount, pcur(i.project)) },
      { label: t("deductions"), cls: "num", get: (i) => { const n = C.invNet(i); return num(n.gross - n.net); } },
      { label: t("netPayable"), cls: "num", get: (i) => `<b>${money(C.invNet(i).net, pcur(i.project))}</b>` },
      { label: t("received"), cls: "num", get: (i) => { const r = sum(store.list("receipts").filter((x) => x.invoice === i.id), (x) => x.amount); return r ? num(r) : "—"; } },
      { label: t("status"), get: (i) => badge(t("st_" + (i.status || "draft")), L.INV_TONE[i.status || "draft"]) },
      { label: "", cls: "acts", get: (i) => btn("", { kind: "ghost", sm: true, icon: "print", act: "print", data: { id: i.id }, title: t("print") }) },
    ],
    empty: empty({ ic: "invoice", title: t("noCertsYet"), text: t("noCertsText"), action: ed ? btn(t("newCert"), { kind: "primary", icon: "plus", act: "add" }) : "" }),
  });
}
function receipts(s) {
  const rows = store.list("receipts").filter((r) => (!s.project || r.project === s.project) && inRange(r.date, s.from, s.to)).sort(byDateDesc);
  return filters([
    { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
    { type: "date", k: "from", label: t("from"), v: s.from },
    { type: "date", k: "to", label: t("to"), v: s.to },
  ]) + table({
    rows, act: store.canEdit() ? "editRec" : null, limit: s.limit || 100,
    cols: [
      { label: t("date"), get: (r) => `<span dir="ltr">${fmtDate(r.date)}</span>` },
      { label: t("project"), get: (r) => `<span class="t-main">${esc(C.projectName(r.project))}</span>` },
      { label: t("forCert"), get: (r) => { const i = store.get("invoices", r.invoice); return i ? "#" + esc(i.no || "") : "—"; } },
      { label: t("payMethod"), get: (r) => t("pm_" + (r.method || "cash")) + (r.ref ? ` <span class="t-sub" dir="ltr">${esc(r.ref)}</span>` : "") },
      { label: t("amount"), cls: "num", get: (r) => `<b>${money(r.amount, r.cur || pcur(r.project))}</b>` },
    ],
    foot: [t("total"), "", "", "", money(sum(rows, (r) => C.toIQD(r.amount, r.cur || pcur(r.project))))],
    empty: empty({ ic: "inbox", title: t("noReceiptsYet"), action: store.canEdit() ? btn(t("newReceipt"), { kind: "primary", icon: "plus", act: "addRec" }) : "" }),
  });
}
function accountRows() {
  return store.list("projects").map((p) => Object.assign({ id: p.id, p, c: C.contract(p).iqd, earned: C.earned(p) }, C.projectMoney(p)))
    .filter((a) => a.c || a.certified || a.received).sort((a, b) => b.receivable - a.receivable);
}
function accounts() {
  const rows = accountRows();
  return `<div class="grid g-kpi" style="margin-bottom:16px">
      ${kpi({ label: t("certified"), value: compact(sum(rows, (a) => a.certified)), ic: "invoice", tone: "info", tip: money(sum(rows, (a) => a.certified)) })}
      ${kpi({ label: t("received"), value: compact(sum(rows, (a) => a.received)), ic: "inbox", tone: "good", tip: money(sum(rows, (a) => a.received)) })}
      ${kpi({ label: t("receivable"), value: compact(sum(rows, (a) => a.receivable)), ic: "wallet", tone: "warn", tip: money(sum(rows, (a) => a.receivable)) })}
      ${kpi({ label: t("retentionHeld"), value: compact(sum(rows, (a) => a.retention)), ic: "lock", tip: money(sum(rows, (a) => a.retention)) })}
    </div>` + table({
    rows, act: "openProject",
    cols: [
      { label: t("project"), get: (a) => `<div class="cell-2"><span class="t-main">${esc(a.p.name)}</span><span class="t-sub">${esc(a.p.client || "")}</span></div>` },
      { label: t("contractValue"), cls: "num", get: (a) => num(a.c) },
      { label: t("workDone"), cls: "num", get: (a) => num(a.earned) },
      { label: t("certified"), cls: "num", get: (a) => num(a.certified) + (a.c ? `<div class="t-sub">${pct(a.certified / a.c)}</div>` : "") },
      { label: t("netApproved"), cls: "num", get: (a) => num(a.net) },
      { label: t("received"), cls: "num", get: (a) => num(a.received) },
      { label: t("retentionHeld"), cls: "num", get: (a) => num(a.retention) },
      { label: t("receivable"), cls: "num", get: (a) => `<b class="${a.receivable > 0 ? "v-bad" : ""}">${num(a.receivable)}</b>` },
    ],
    foot: [t("total"), num(sum(rows, (a) => a.c)), num(sum(rows, (a) => a.earned)), num(sum(rows, (a) => a.certified)), num(sum(rows, (a) => a.net)), num(sum(rows, (a) => a.received)), num(sum(rows, (a) => a.retention)), money(sum(rows, (a) => a.receivable))],
    empty: empty({ ic: "wallet", title: t("noRecords") }),
  });
}

export default {
  title: () => t("invoices"),
  fstate: (ctx) => ctx.s[ctx.s.cur || "certs"] || ctx.s,
  render(ctx) {
    const tab = TABS.includes(ctx.p[0]) ? ctx.p[0] : "certs";
    const s = (ctx.s[tab] = ctx.s[tab] || {});
    ctx.s.cur = tab;
    const ed = store.canEdit();
    return pageHead(t("invoices"), {
      sub: t("invoicesSub"),
      actions: (tab === "accounts" ? btn(t("print"), { icon: "print", act: "printAcc" }) : "") + (ed ? btn(t("newReceipt"), { icon: "inbox", act: "addRec" }) + btn(t("newCert"), { kind: "primary", icon: "plus", act: "add" }) : ""),
    }) + tabs([
      { key: "certs", label: t("certificates"), href: "#/invoices/certs", ic: "invoice", count: store.list("invoices").length },
      { key: "receipts", label: t("clientPayments"), href: "#/invoices/receipts", ic: "inbox" },
      { key: "accounts", label: t("clientAccounts"), href: "#/invoices/accounts", ic: "wallet" },
    ], tab) + (tab === "certs" ? certs(s) : tab === "receipts" ? receipts(s) : accounts());
  },
  actions: {
    add: (d, ctx) => P.invoiceForm(ctx.s.certs && ctx.s.certs.project ? { project: ctx.s.certs.project } : {}),
    edit: (d) => P.invoiceForm(store.get("invoices", d.id)),
    print: (d) => printCert(store.get("invoices", d.id)),
    addRec: (d, ctx) => P.receiptForm(ctx.s.receipts && ctx.s.receipts.project ? { project: ctx.s.receipts.project } : {}),
    editRec: (d) => P.receiptForm(store.get("receipts", d.id)),
    openProject: (d) => (location.hash = "#/project/" + d.id + "/money"),
    printAcc: () => {
      const rows = accountRows();
      report({
        title: t("clientAccounts"),
        blocks: [{ cols: [{ label: t("project") }, { label: t("client") }, { label: t("contractValue"), cls: "num" }, { label: t("certified"), cls: "num" }, { label: t("netApproved"), cls: "num" }, { label: t("received"), cls: "num" }, { label: t("retentionHeld"), cls: "num" }, { label: t("receivable"), cls: "num" }], rows: rows.map((a) => [esc(a.p.name), esc(a.p.client || ""), num(a.c), num(a.certified), num(a.net), num(a.received), num(a.retention), num(a.receivable)]), foot: [t("total"), "", num(sum(rows, (a) => a.c)), num(sum(rows, (a) => a.certified)), num(sum(rows, (a) => a.net)), num(sum(rows, (a) => a.received)), num(sum(rows, (a) => a.retention)), money(sum(rows, (a) => a.receivable))] }],
        csv: { name: "client_accounts", rows: [[t("project"), t("client"), t("contractValue"), t("certified"), t("netApproved"), t("received"), t("retentionHeld"), t("receivable")]].concat(rows.map((a) => [a.p.name, a.p.client, a.c, a.certified, a.net, a.received, a.retention, a.receivable])) },
        filename: "client_accounts",
      });
    },
  },
};
