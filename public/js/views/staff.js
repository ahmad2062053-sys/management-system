// Staff: daily attendance, payroll statements, staff list, payments.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import * as L from "../lists.js";
import { pageHead, btn, empty, table, filters, card, tabs, icon, toast, fail, badge, seg } from "../ui.js";
import { esc, money, num, fmtDate, todayISO, addDays, inRange, byDate, byDateDesc, byName, sum, periodRange, parseQty, $$ } from "../util.js";
import * as P from "../parts.js";
import { report } from "../print.js";

const TABS = ["attendance", "payroll", "list", "payments"];
const wid = (date, sid, two) => "w_" + date + "_" + sid + (two ? "_2" : "");

// ---------- attendance ----------
function dayEntries(date) {
  const ex = {}, ex2 = {};
  store.list("work").forEach((w) => {
    if (w.date !== date) return;
    if (w.id === wid(date, w.staff)) ex[w.staff] = w;
    else if (w.id === wid(date, w.staff, true)) ex2[w.staff] = w;
    else if (!ex[w.staff]) ex[w.staff] = w;
  });
  return { ex, ex2 };
}
function draftFor(s, date) {
  if (!s.draft || s.draft.date !== date) {
    const { ex, ex2 } = dayEntries(date);
    const rows = {};
    store.list("staff").forEach((st) => {
      const a = ex[st.id], b = ex2[st.id];
      rows[st.id] = { on: !!a, project: a ? a.project : "", share: a ? C.share(a) : 1, ot: a && a.ot ? a.ot : "", on2: !!b, project2: b ? b.project : "", share2: b ? C.share(b) : 0.5, ot2: b && b.ot ? b.ot : "" };
    });
    s.draft = { date, rows, dirty: false };
  }
  return s.draft;
}
const shareOpts = (v) => L.SHARES.map(([x, k]) => `<option value="${x}"${Number(v) === x ? " selected" : ""}>${t(k)}</option>`).join("");
const projOpts = (v, def) => C.projectOpts(true, v).map(([id, n]) => `<option value="${esc(id)}"${(v || def) === id ? " selected" : ""}>${esc(n)}</option>`).join("");

function attendance(ctx) {
  const s = ctx.s;
  if (ctx.p[1] && /^\d{4}-\d{2}-\d{2}$/.test(ctx.p[1]) && s._fromLink !== ctx.p[1]) { s.date = ctx.p[1]; s._fromLink = ctx.p[1]; }
  const date = s.date || todayISO();
  const ed = store.canEdit();
  const staff = store.list("staff").filter((x) => x.active !== false).sort(byName);
  const dr = draftFor(s, date);
  const def = s.proj || (C.projectOpts(true)[0] || [""])[0];
  const cfg = store.settings();
  if (!C.projectOpts(true).length) return empty({ ic: "road", title: t("noActiveProjects"), text: t("addProjectFirst") });
  if (!staff.length) return empty({ ic: "users", title: t("noStaffYet"), text: t("addStaffFirst"), action: ed ? btn(t("newStaff"), { kind: "primary", icon: "plus", act: "addStaff" }) : "" });
  const dayTotal = sum(staff, (st) => {
    const r = dr.rows[st.id] || {}, w = Number(st.daily) || 0, div = Number(cfg.otDiv) || 8;
    return (r.on ? w * Number(r.share) + (w / div) * (parseQty(String(r.ot)) || 0) : 0) + (r.on2 ? w * Number(r.share2) + (w / div) * (parseQty(String(r.ot2)) || 0) : 0);
  });
  const recent = (() => {
    const m = {};
    store.list("work").forEach((w) => { const x = (m[w.date] = m[w.date] || { id: w.date, date: w.date, people: new Set(), ot: 0, cost: 0 }); x.people.add(w.staff); x.ot += Number(w.ot) || 0; x.cost += C.workCost(w); });
    return Object.values(m).sort(byDateDesc).slice(0, 14);
  })();
  return `<div class="filters">
      <label class="flt flt-date"><span>${t("date")}</span><input data-f="date" data-ftype="date" id="att_date" value="${fmtDate(date)}" inputmode="numeric" dir="ltr" maxlength="10"></label>
      <div class="row">${btn("", { kind: "ghost", icon: "prev", act: "dayPrev", title: t("prevDay"), cls: "flip" })}${btn(t("today"), { kind: "ghost", sm: true, act: "dayToday" })}${btn("", { kind: "ghost", icon: "next", act: "dayNext", title: t("nextDay"), cls: "flip" })}</div>
      <label class="flt"><span>${t("defaultProject")}</span><select data-f="proj" id="att_proj">${projOpts(def, def)}</select></label>
      <span class="grow"></span>
      ${ed ? btn(t("copyYesterday"), { kind: "ghost", icon: "copy", act: "copyPrev" }) : ""}
    </div>
    <div class="callout info">${icon("clock")}<div>${t("attendanceHelp", { h: cfg.otStart || 16, d: cfg.otDiv || 8 })}</div></div>
    <div class="att" id="att">${staff.map((st) => {
      const r = dr.rows[st.id] || { share: 1, share2: 0.5 }, i = esc(st.id);
      return `<div class="att-row${r.on ? " on" : ""}" data-sid="${i}">
        <label class="att-name"><input type="checkbox" data-a="on"${r.on ? " checked" : ""}${ed ? "" : " disabled"}><span>${esc(st.name)}<small>${esc(st.role || "")}${st.role ? " · " : ""}${money(st.daily)} / ${t("dayWord")}</small></span></label>
        <div><div class="att-mini">${t("project")}</div><select class="in" data-a="project"${ed ? "" : " disabled"}>${projOpts(r.project, def)}</select></div>
        <div><div class="att-mini">${t("dayPart")}</div><select class="in" data-a="share"${ed ? "" : " disabled"}>${shareOpts(r.share)}</select></div>
        <div><div class="att-mini">${t("otHours")}</div><input class="in" data-a="ot" inputmode="decimal" dir="ltr" placeholder="0" value="${esc(r.ot)}"${ed ? "" : " disabled"}></div>
        <div class="att-2${r.on2 ? " on2" : ""}">
          <label><input type="checkbox" data-a="on2"${r.on2 ? " checked" : ""}${ed ? "" : " disabled"}> ${t("secondProject")}</label>
          <select class="in" data-a="project2"${ed ? "" : " disabled"}>${projOpts(r.project2, def)}</select>
          <select class="in" data-a="share2"${ed ? "" : " disabled"}>${shareOpts(r.share2)}</select>
          <input class="in" data-a="ot2" inputmode="decimal" dir="ltr" placeholder="${t("otHours")}" value="${esc(r.ot2)}"${ed ? "" : " disabled"}>
        </div>
      </div>`;
    }).join("")}</div>
    <div class="row mt" style="justify-content:space-between">
      <div class="sum"><span>${t("dayCost")}</span><b id="att_total">${money(dayTotal)}</b></div>
      ${ed ? btn(t("saveAttendance"), { kind: "primary", icon: "check", act: "saveAtt" }) : ""}
    </div>
    <div class="mt2">${card(t("recentDays"), table({
      rows: recent, act: "pickDay",
      cols: [
        { label: t("date"), get: (x) => `<span dir="ltr">${fmtDate(x.date)}</span>` },
        { label: t("people"), cls: "num", get: (x) => num(x.people.size) },
        { label: t("otHours"), cls: "num", get: (x) => num(x.ot, 1) },
        { label: t("cost"), cls: "num", get: (x) => `<b>${num(x.cost)}</b>` },
      ],
      empty: `<div class="muted" style="padding:12px 18px">${t("noRecords")}</div>`,
    }), { flush: recent.length > 0 })}</div>`;
}

async function saveAttendance(ctx) {
  const s = ctx.s, date = s.date || todayISO(), dr = draftFor(s, date);
  const { ex, ex2 } = dayEntries(date);
  const def = s.proj || (C.projectOpts(true)[0] || [""])[0];
  const ops = [];
  for (const st of store.list("staff")) {
    const r = dr.rows[st.id];
    if (!r) continue;
    const one = (on, two, project, share, ot, old) => {
      const id = old ? old.id : wid(date, st.id, two);
      if (on) {
        const doc = { staff: st.id, name: st.name, wage: old ? old.wage : Number(st.daily) || 0, date, project: project || def, share: Number(share), ot: parseQty(String(ot)) || 0, createdAt: old ? old.createdAt : Date.now() };
        if (!old || old.project !== doc.project || C.share(old) !== doc.share || (Number(old.ot) || 0) !== doc.ot) ops.push(() => store.put("work", id, doc));
      } else if (old) ops.push(() => store.del("work", id));
    };
    one(r.on, false, r.project, r.share, r.ot, ex[st.id]);
    one(r.on && r.on2, true, r.project2, r.share2, r.ot2, ex2[st.id]);
  }
  try {
    for (const op of ops) await op();
    s.draft = null;
    toast(t("attendanceSaved", { n: ops.length }));
    ctx.rerender();
  } catch (e) { fail(e); }
}

// ---------- payroll ----------
function range(s) {
  const per = s.per || "month";
  return per === "custom" ? [s.from || "", s.to || ""] : per === "all" ? ["", ""] : periodRange(per);
}
function payroll(ctx) {
  const s = ctx.s, [from, to] = range(s);
  const rows = C.payroll({ from, to, staff: s.staff, project: s.project }).filter((a) => a.entries || a.paid || (a.s && a.s.active !== false && !s.staff)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return `<div class="row" style="margin-bottom:12px">${seg([["month", t("thisMonth")], ["lastmonth", t("lastMonth")], ["year", t("thisYear")], ["custom", t("customRange")]], s.per || "month", "per")}</div>`
    + filters([
      { type: "select", k: "staff", label: t("staffMember"), opts: C.optsOf("staff", s.staff), v: s.staff },
      { type: "select", k: "project", label: t("project"), opts: C.projectOpts(false), v: s.project },
    ].concat((s.per || "month") === "custom" ? [{ type: "date", k: "from", label: t("from"), v: s.from }, { type: "date", k: "to", label: t("to"), v: s.to }] : []),
      `<span class="grow"></span>${btn(t("statement"), { icon: "print", act: "printPay" })}`)
    + `<div class="muted" style="margin:-6px 0 12px;font-size:13px">${t("period")}: <span dir="ltr">${fmtDate(from) || "…"} – ${fmtDate(to) || "…"}</span></div>`
    + table({
      rows, act: "pickStaff",
      cols: [
        { label: t("staffMember"), get: (a) => `<div class="cell-2"><span class="t-main">${esc(a.name)}</span><span class="t-sub">${esc((a.s && a.s.role) || "")}</span></div>` },
        { label: t("days"), cls: "num", get: (a) => num(a.days, 2) },
        { label: t("dailyWage"), cls: "num", get: (a) => (a.s ? num(a.s.daily) : "") },
        { label: t("basePay"), cls: "num", get: (a) => num(a.base) },
        { label: t("otHours"), cls: "num", get: (a) => num(a.otH, 1) },
        { label: t("otPay"), cls: "num", get: (a) => num(a.otPay) },
        { label: t("totalEarned"), cls: "num", get: (a) => `<b>${num(a.total)}</b>` },
        { label: t("paid"), cls: "num", get: (a) => num(a.paid) },
        { label: t("remaining"), cls: "num", get: (a) => `<b class="${a.balance > 0 ? "v-bad" : ""}">${num(a.balance)}</b>` },
      ],
      foot: [t("total"), num(sum(rows, (a) => a.days), 2), "", num(sum(rows, (a) => a.base)), num(sum(rows, (a) => a.otH), 1), num(sum(rows, (a) => a.otPay)), money(sum(rows, (a) => a.total)), num(sum(rows, (a) => a.paid)), money(sum(rows, (a) => a.balance))],
      empty: empty({ ic: "users", title: t("noRecords") }),
    });
}
function printPayroll(ctx) {
  const s = ctx.s, [from, to] = range(s);
  const rows = C.payroll({ from, to, staff: s.staff, project: s.project }).filter((a) => a.entries || a.paid);
  const per = `<span dir="ltr">${fmtDate(from) || "…"} – ${fmtDate(to) || "…"}</span>`;
  const blocks = [{ title: t("summary"), cols: [{ label: t("staffMember") }, { label: t("days"), cls: "num" }, { label: t("basePay"), cls: "num" }, { label: t("otHours"), cls: "num" }, { label: t("otPay"), cls: "num" }, { label: t("totalEarned"), cls: "num" }, { label: t("paid"), cls: "num" }, { label: t("remaining"), cls: "num" }], rows: rows.map((a) => [esc(a.name), num(a.days, 2), num(a.base), num(a.otH, 1), num(a.otPay), num(a.total), num(a.paid), num(a.balance)]), foot: [t("total"), num(sum(rows, (a) => a.days), 2), num(sum(rows, (a) => a.base)), num(sum(rows, (a) => a.otH), 1), num(sum(rows, (a) => a.otPay)), money(sum(rows, (a) => a.total)), num(sum(rows, (a) => a.paid)), money(sum(rows, (a) => a.balance))] }];
  let work = [];
  if (s.staff) {
    work = store.list("work").filter((w) => w.staff === s.staff && (!s.project || w.project === s.project) && inRange(w.date, from, to)).sort(byDate);
    blocks.push({ title: t("dailyDetail"), cols: [{ label: t("date") }, { label: t("project") }, { label: t("dayPart"), cls: "num" }, { label: t("otHours"), cls: "num" }, { label: t("basePay"), cls: "num" }, { label: t("otPay"), cls: "num" }, { label: t("total"), cls: "num" }], rows: work.map((w) => [fmtDate(w.date), esc(C.projectName(w.project)), num(C.share(w), 2), num(w.ot, 1), num(C.workBase(w)), num(C.workOT(w)), num(C.workCost(w))]) });
    const pays = store.list("staffpay").filter((p) => p.staff === s.staff && inRange(p.date, from, to)).sort(byDate);
    if (pays.length) blocks.push({ title: t("payments"), cols: [{ label: t("date") }, { label: t("payKind") }, { label: t("note") }, { label: t("amount"), cls: "num" }], rows: pays.map((p) => [fmtDate(p.date), t("sp_" + (p.kind || "salary")), esc(p.note || ""), num(p.amount)]) });
  }
  const one = s.staff ? rows[0] : null;
  if (one) blocks.push({ totals: [[t("totalEarned"), money(one.total)], [t("paid"), money(one.paid)], [t("remaining"), money(one.balance), true]] });
  const text = [t("payrollStatement") + (one ? ": " + one.name : ""), (fmtDate(from) || "…") + " – " + (fmtDate(to) || "…"), s.project ? t("project") + ": " + C.projectName(s.project) : ""].filter(Boolean)
    .concat(rows.map((a) => a.name + ": " + num(a.days, 2) + " " + t("dayWord") + " + " + num(a.otH, 1) + " " + t("otHoursShort") + " = " + money(a.total) + (a.paid ? " · " + t("paid") + " " + money(a.paid) + " · " + t("remaining") + " " + money(a.balance) : "")))
    .concat(rows.length > 1 ? [t("total") + ": " + money(sum(rows, (a) => a.total))] : []).join("\n");
  report({
    title: t("payrollStatement"), subtitle: (one ? esc(one.name) + " · " : "") + per,
    meta: [[t("project"), s.project ? esc(C.projectName(s.project)) : t("allProjects")], [t("otRule"), t("otRuleText", { h: store.settings().otStart || 16, d: store.settings().otDiv || 8 })]],
    blocks, text,
    signatures: one ? [[t("employeeSig"), one.name], [store.settings().sigAT || t("preparedBy"), store.settings().sigA], [store.settings().sigBT || t("approvedBy"), store.settings().sigB]] : true,
    csv: { name: "payroll", rows: s.staff ? [[t("date"), t("project"), t("dayPart"), t("otHours"), t("basePay"), t("otPay"), t("total")]].concat(work.map((w) => [fmtDate(w.date), C.projectName(w.project), C.share(w), w.ot || 0, C.workBase(w), C.workOT(w), C.workCost(w)])) : [[t("staffMember"), t("days"), t("basePay"), t("otHours"), t("otPay"), t("totalEarned"), t("paid"), t("remaining")]].concat(rows.map((a) => [a.name, a.days, a.base, a.otH, a.otPay, a.total, a.paid, a.balance])) },
    filename: "payroll",
  });
}

// ---------- list & payments ----------
function staffList(ctx) {
  const rows = store.list("staff").slice().sort((a, b) => ((b.active !== false) - (a.active !== false)) || byName(a, b));
  return table({
    rows, act: "editStaff",
    cols: [
      { label: t("staffName"), get: (x) => `<span class="t-main">${esc(x.name)}</span>` },
      { label: t("jobTitle"), get: (x) => esc(x.role || "") },
      { label: t("phone"), get: (x) => (x.phone ? `<span dir="ltr">${esc(x.phone)}</span>` : "") },
      { label: t("startDate"), get: (x) => `<span dir="ltr">${fmtDate(x.start)}</span>` },
      { label: t("dailyWage"), cls: "num", get: (x) => `<b>${num(x.daily)}</b>` },
      { label: t("status"), get: (x) => (x.active !== false ? badge(t("active"), "good") : badge(t("inactive"))) },
    ],
    empty: empty({ ic: "users", title: t("noStaffYet"), action: store.canEdit() ? btn(t("newStaff"), { kind: "primary", icon: "plus", act: "addStaff" }) : "" }),
  });
}
function payments(ctx) {
  const s = ctx.s;
  const rows = store.list("staffpay").filter((p) => (!s.staff || p.staff === s.staff) && inRange(p.date, s.from, s.to)).sort(byDateDesc);
  return filters([
    { type: "select", k: "staff", label: t("staffMember"), opts: C.optsOf("staff", s.staff), v: s.staff },
    { type: "date", k: "from", label: t("from"), v: s.from },
    { type: "date", k: "to", label: t("to"), v: s.to },
  ]) + table({
    rows, act: store.canEdit() ? "editPay" : null, limit: s.limit || 100,
    cols: [
      { label: t("date"), get: (p) => `<span dir="ltr">${fmtDate(p.date)}</span>` },
      { label: t("staffMember"), get: (p) => `<span class="t-main">${esc(C.nameOf("staff", p.staff))}</span>` },
      { label: t("payKind"), get: (p) => badge(t("sp_" + (p.kind || "salary")), p.kind === "advance" ? "warn" : p.kind === "deduction" ? "bad" : p.kind === "bonus" ? "good" : "info") },
      { label: t("note"), get: (p) => esc(p.note || "") },
      { label: t("amount"), cls: "num", get: (p) => `<b>${num(p.amount)}</b>` },
    ],
    foot: [t("total"), "", "", "", money(sum(rows, (p) => (p.kind === "deduction" || p.kind === "bonus" ? 0 : p.amount)))],
    empty: empty({ ic: "wallet", title: t("noPaymentsYet") }),
  });
}

export default {
  title: () => t("staff"),
  render(ctx) {
    const tab = TABS.includes(ctx.p[0]) ? ctx.p[0] : "attendance";
    const s = (ctx.s[tab] = ctx.s[tab] || {});
    const sub = Object.assign({}, ctx, { s, p: ctx.p });
    ctx.s.cur = tab;
    const ed = store.canEdit();
    const acts = { list: ed ? btn(t("newStaff"), { kind: "primary", icon: "plus", act: "addStaff" }) : "", payments: ed ? btn(t("payStaff"), { kind: "primary", icon: "plus", act: "addPay" }) : "", payroll: ed ? btn(t("payStaff"), { icon: "wallet", act: "addPay" }) : "" }[tab] || "";
    return pageHead(t("staff"), { sub: t("staffSub"), actions: acts })
      + tabs([
        { key: "attendance", label: t("attendance"), href: "#/staff/attendance", ic: "calendar" },
        { key: "payroll", label: t("payroll"), href: "#/staff/payroll", ic: "coins" },
        { key: "list", label: t("staffList"), href: "#/staff/list", ic: "users", count: store.list("staff").filter((x) => x.active !== false).length },
        { key: "payments", label: t("payments"), href: "#/staff/payments", ic: "wallet" },
      ], tab)
      + (tab === "attendance" ? attendance(sub) : tab === "payroll" ? payroll(sub) : tab === "list" ? staffList(sub) : payments(sub));
  },
  mount(root, ctx) {
    const att = root.querySelector("#att");
    if (!att) return;
    const s = ctx.s.attendance, cfg = store.settings();
    const upd = (e) => {
      const el = e.target, row = el.closest("[data-sid]");
      if (!row || !el.dataset.a) return;
      const r = s.draft.rows[row.dataset.sid] = s.draft.rows[row.dataset.sid] || {};
      r[el.dataset.a] = el.type === "checkbox" ? el.checked : el.value;
      if (["ot", "project", "share"].includes(el.dataset.a) && el.value && !r.on) { r.on = true; row.querySelector('[data-a="on"]').checked = true; }
      if (el.dataset.a === "on" && !r.on && r.on2) { r.on2 = false; const c2 = row.querySelector('[data-a="on2"]'); if (c2) c2.checked = false; }
      row.classList.toggle("on", !!r.on);
      const a2 = row.querySelector(".att-2"); if (a2) a2.classList.toggle("on2", !!r.on2);
      s.draft.dirty = true;
      let tot = 0;
      store.list("staff").forEach((st) => {
        const x = s.draft.rows[st.id] || {}, w = Number(st.daily) || 0, div = Number(cfg.otDiv) || 8;
        if (x.on) tot += w * Number(x.share || 1) + (w / div) * (parseQty(String(x.ot || "")) || 0);
        if (x.on && x.on2) tot += w * Number(x.share2 || 0.5) + (w / div) * (parseQty(String(x.ot2 || "")) || 0);
      });
      const el2 = root.querySelector("#att_total"); if (el2) el2.textContent = money(tot);
    };
    att.addEventListener("input", upd);
    att.addEventListener("change", upd);
  },
  fstate: (ctx) => ctx.s[ctx.s.cur || "attendance"] || ctx.s,
  sticky: (ctx) => ctx.s.cur === "attendance" && ctx.s.attendance && ctx.s.attendance.draft && ctx.s.attendance.draft.dirty,
  actions: {
    addStaff: () => P.staffForm(),
    editStaff: (d) => P.staffForm(store.get("staff", d.id)),
    addPay: (d, ctx) => P.staffPayForm({ staff: (ctx.s.payroll && ctx.s.payroll.staff) || "" }),
    editPay: (d) => P.staffPayForm(store.get("staffpay", d.id)),
    saveAtt: (d, ctx) => saveAttendance(Object.assign({}, ctx, { s: ctx.s.attendance })),
    dayPrev: (d, ctx) => { const s = ctx.s.attendance; s.date = addDays(s.date || todayISO(), -1); ctx.rerender(); },
    dayNext: (d, ctx) => { const s = ctx.s.attendance; s.date = addDays(s.date || todayISO(), 1); ctx.rerender(); },
    dayToday: (d, ctx) => { ctx.s.attendance.date = todayISO(); ctx.rerender(); },
    pickDay: (d, ctx) => { ctx.s.attendance.date = d.id; window.scrollTo(0, 0); ctx.rerender(); },
    copyPrev: (d, ctx) => {
      const s = ctx.s.attendance, date = s.date || todayISO();
      // find the latest earlier day with attendance
      const prev = store.list("work").filter((w) => w.date < date).map((w) => w.date).sort().pop();
      if (!prev) { toast(t("noEarlierDay"), "bad"); return; }
      const src = draftFor({}, prev);
      s.draft = { date, rows: JSON.parse(JSON.stringify(src.rows)), dirty: true };
      toast(t("copiedFrom", { d: fmtDate(prev) }));
      ctx.rerender();
    },
    per: (d, ctx) => { ctx.s.payroll.per = d.v; ctx.rerender(); },
    pickStaff: (d, ctx) => { ctx.s.payroll.staff = d.id; ctx.rerender(); },
    printPay: (d, ctx) => printPayroll(Object.assign({}, ctx, { s: ctx.s.payroll })),
  },
};
