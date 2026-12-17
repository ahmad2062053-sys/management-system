// The engineer's daily site report: everything recorded for one day, as one printable page (and PDF).
// Date and weekday at the top; per project the work done (m² of each layer, prime/tack coats), the
// materials that arrived, the staff present with their part of the day and overtime hours, the
// machines; then the day's problems and notes for the employer; the engineer at the bottom.
// The notes are kept (collection "sitenotes", one per day and project) so the report can be made again.
import { t, lang } from "./i18n.js";
import * as store from "./store.js";
import * as C from "./calc.js";
import * as L from "./lists.js";
import { openForm } from "./ui.js";
import { esc, num, fmtDate, todayISO, sum, tonnes } from "./util.js";
import { report } from "./print.js";

const noteId = (date, project) => (date + "_" + (project || "all")).replace(/[^\w\-.]/g, "_");
const weekday = (d) => t("wd" + new Date(d + "T12:00:00").getDay());
const lab = (k) => t("layer_" + k).replace(/\s*\(.*\)\s*$/, "");
const tn = (v) => tonnes(v) + " " + t("u_tonneShort");
const shareTxt = (v) => { const x = L.SHARES.find(([n]) => n === Number(v)); return x ? t(x[1]) : num(v, 2); };

// what was recorded on a date (for one project, or all)
export function dayRecords(date, project) {
  const on = (x) => x.date === date && (!project || x.project === project);
  const get = (col) => store.list(col).filter(on);
  return { loads: get("loads"), daily: get("daily"), work: get("work"), equse: get("equse"), prime: get("prime"), paving: get("paving"), prog: get("progress") };
}

// Step 1: the day, the project, and the problems/notes for the employer
export function siteDayForm({ date = todayISO(), project = "" } = {}) {
  const saved = (d, p) => (store.get("sitenotes", noteId(d, p)) || {}).text || "";
  openForm({
    title: t("siteReport"),
    value: { date, project, text: saved(date, project) },
    submitLabel: t("siteMake"),
    editable: true,
    note: t("siteReportHelp"),
    fields: [
      { k: "date", label: t("date"), type: "date", req: true },
      { k: "project", label: t("project"), type: "select", opts: C.projectOpts(false), blank: t("allProjects") },
      { k: "text", label: t("siteIssues"), type: "textarea", span: 2, ph: t("siteIssuesPh"), rows: 6 },
    ],
    onInput: (v, root, key) => {
      if (key !== "date" && key !== "project") return false;
      const el = root.querySelector('[data-k="text"]'), txt = saved(v.date, v.project);
      if (el && !el.value.trim() && txt) { el.value = txt; return true; }
      return false;
    },
    preview: (v) => {
      const r = dayRecords(v.date, v.project);
      const n = r.loads.length + r.daily.length + r.work.length + r.equse.length + r.prime.length + r.paving.length + r.prog.length;
      return `<div class="pv-row"><span>${weekday(v.date)} · <span dir="ltr">${fmtDate(v.date)}</span></span><b>${n ? t("siteNRecords", { n }) : t("siteNothing")}</b></div>`;
    },
    onSubmit: async (v) => {
      const text = String(v.text || "").trim(), id = noteId(v.date, v.project), old = store.get("sitenotes", id);
      // keep the notes (only when someone may write; a viewer can still make the report)
      if (store.canEdit() && (text || old) && (!old || old.text !== text)) {
        try { await store.put("sitenotes", id, { date: v.date, project: v.project || "", text }); } catch (e) { /* the report is still made */ }
      }
      setTimeout(() => printSiteDay(v.date, v.project, text), 60);
    },
  });
}

// Step 2: the page
export function printSiteDay(date, project, text = "") {
  const r = dayRecords(date, project);
  const pids = Array.from(new Set([].concat(...Object.values(r).map((xs) => xs.map((x) => x.project || ""))))).sort((a, b) => C.projectName(a).localeCompare(C.projectName(b)));
  const pname = (pid) => (pid ? esc(C.projectName(pid)) : t("overheadShort"));
  const many = !project && pids.length > 1;

  // work done: road layers and coats (m²), then BOQ progress entries
  const work = [];
  r.paving.forEach((x) => work.push({ p: x.project, what: lab(C.layerOf(x)), st: x.station || "", area: Number(x.area) || 0, th: x.thick ? num(x.thick, 1) + " " + t("u_cm") : "", q: x.tonnes ? tn(x.tonnes) : "" }));
  r.prime.forEach((x) => work.push({ p: x.project, what: t("coat_" + C.coatOf(x)), st: x.station || "", area: Number(x.area) || 0, th: "", q: x.bitT ? tn(x.bitT) : "" }));
  const items = Object.fromEntries(store.list("boq").map((i) => [i.id, i]));
  r.prog.forEach((g) => { const i = items[g.item] || {}; work.push({ p: g.project, what: esc(i.desc || i.name || t("progress")), st: g.station || "", area: 0, th: "", q: num(g.qty, 2) + (i.unit ? " " + esc(L.unitLabel(i.unit)) : "") }); });
  work.sort((a, b) => C.projectName(a.p).localeCompare(C.projectName(b.p)));

  // materials that arrived: truck loads and the reports of the people in charge, per project and material
  const mat = {};
  r.loads.forEach((l) => { const k = (l.project || "") + "|" + (l.material || "") + "|" + (l.unit || "tonne"); const g = (mat[k] = mat[k] || { p: l.project, m: l.material, u: l.unit, n: 0, q: 0 }); g.n += 1; g.q += Number(l.qty) || 0; });
  r.daily.forEach((d) => { const k = (d.project || "") + "|" + (d.material || "") + "|" + (d.unit || "tonne"); const g = (mat[k] = mat[k] || { p: d.project, m: d.material, u: d.unit, n: 0, q: 0 }); g.n += Number(d.count) || 0; g.q += Number(d.qty) || 0; });
  const mats = Object.values(mat).sort((a, b) => C.projectName(a.p).localeCompare(C.projectName(b.p)));
  const qOf = (g) => (g.q ? (g.u === "meter" ? num(g.q, 2) + " " + t("u_meterShort") : tn(g.q)) : "");

  // staff present
  const staff = r.work.slice().sort((a, b) => C.projectName(a.project).localeCompare(C.projectName(b.project)) || String(a.name).localeCompare(String(b.name)));
  const people = new Set(staff.map((w) => w.staff)).size, ot = sum(staff, (w) => Number(w.ot) || 0);

  // machines
  const mach = r.equse.slice().sort((a, b) => C.projectName(a.project).localeCompare(C.projectName(b.project)));

  // the notes: what the engineer wrote, then what the people in charge noted
  const lines = String(text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const masulNotes = r.daily.filter((d) => d.note).map((d) => `${esc(d.masul || "")}${many ? " · " + pname(d.project) : ""}: ${esc(d.note)}`);
  const notes = `<div class="p-block keep site-notes"><h3>${t("siteIssues")}</h3><div class="p-text">${lines.length ? lines.map((x) => `<p dir="auto">${esc(x)}</p>`).join("") : `<p class="p-none">${t("siteNoIssues")}</p>`}${masulNotes.length ? `<div class="p-sub-h">${t("siteMasulNotes")}</div>${masulNotes.map((x) => `<p>• ${x}</p>`).join("")}` : ""}</div></div>`;

  const area = (k) => sum(r.paving.filter((x) => C.layerOf(x) === k), (x) => Number(x.area) || 0);
  const meta = [
    [t("date"), `<span dir="ltr">${fmtDate(date)}</span>`],
    [t("weekday"), weekday(date)],
    [t("project"), project ? esc(C.projectName(project)) : t("nProjectsWorked", { n: pids.filter(Boolean).length })],
    [t("siteStaff"), people ? num(people) : "0"],
    [t("otHours"), ot ? num(ot, 1) : "0"],
    [t("loads"), num(r.loads.length + sum(r.daily, (d) => Number(d.count) || 0))],
  ].concat(C.LAYERS.filter((k) => area(k)).map((k) => [lab(k), num(area(k)) + " " + t("unit_m2")]))
    .concat(["prime", "tack"].map((c) => [t("coat_" + c), sum(r.prime.filter((x) => C.coatOf(x) === c), (x) => Number(x.area) || 0)]).filter((x) => x[1]).map(([k, v]) => [k, num(v) + " " + t("unit_m2")]));

  const P = (pid) => (many ? [pname(pid)] : []);
  const PC = many ? [{ label: t("project") }] : [];
  const blocks = [
    { title: t("siteWorkDone"), cols: PC.concat([{ label: t("siteWork") }, { label: t("pvStation") }, { label: t("primeArea"), cls: "num" }, { label: t("pvThick"), cls: "num" }, { label: t("quantity"), cls: "num" }]),
      rows: work.map((w) => P(w.p).concat([w.what, w.st ? `<span dir="ltr">${esc(w.st)}</span>` : "", w.area ? num(w.area) : "", w.th, w.q])) },
    { title: t("siteMaterials"), cols: PC.concat([{ label: t("material") }, { label: t("loadCount"), cls: "num" }, { label: t("quantity"), cls: "num" }]),
      rows: mats.map((g) => P(g.p).concat([esc(L.matLabel(g.m) || "—"), g.n ? num(g.n) : "", qOf(g)])),
      foot: mats.length > 1 ? (many ? [t("total"), ""] : [t("total")]).concat([num(sum(mats, (g) => g.n)), sum(mats.filter((g) => g.u !== "meter"), (g) => g.q) ? tn(sum(mats.filter((g) => g.u !== "meter"), (g) => g.q)) : ""]) : null },
    { title: t("siteStaffTitle"), cols: [{ label: "#", cls: "num" }, { label: t("employee") }].concat(PC, [{ label: t("dayPart") }, { label: t("otHours"), cls: "num" }]),
      rows: staff.map((w, i) => [num(i + 1), esc(w.name || (store.get("staff", w.staff) || {}).name || "")].concat(P(w.project), [shareTxt(C.share(w)), w.ot ? num(w.ot, 1) : ""])),
      foot: staff.length ? [t("total"), t("nStaff", { n: people })].concat(PC.map(() => ""), ["", ot ? num(ot, 1) : "0"]) : null },
    mach.length ? { title: t("siteMachines"), cols: [{ label: t("machine") }].concat(PC, [{ label: t("usageQty"), cls: "num" }, { label: t("operator") }]),
      rows: mach.map((u) => [esc(C.nameOf("equipment", u.equipment) || "")].concat(P(u.project), [num(u.qty, 1), esc(u.operator || "")])) } : null,
    { html: notes },
  ].filter(Boolean);

  const textOut = [t("siteReport") + " · " + weekday(date) + " " + fmtDate(date) + (project ? " · " + C.projectName(project) : "")]
    .concat(work.map((w) => "• " + (many ? C.projectName(w.p) + ": " : "") + String(w.what).replace(/<[^>]+>/g, "") + (w.area ? " " + num(w.area) + " " + t("unit_m2") : "") + (w.q ? " · " + w.q : "")))
    .concat(mats.map((g) => "• " + (many ? C.projectName(g.p) + ": " : "") + L.matLabel(g.m) + " " + (g.n ? num(g.n) + " " + t("loadsWord") : "") + (g.q ? " · " + qOf(g) : "")))
    .concat(people ? ["• " + t("siteStaff") + ": " + num(people) + (ot ? " · " + t("otHours") + " " + num(ot, 1) : "")] : [])
    .concat(lines.length ? ["", t("siteIssues") + ":"].concat(lines) : [])
    .join("\n");

  report({
    title: t("siteReport"),
    subtitle: `${weekday(date)} · <span dir="ltr">${fmtDate(date)}</span>` + (project ? " · " + esc(C.projectName(project)) : ""),
    meta,
    blocks,
    text: textOut,
    filename: "site_report_" + date,
  });
}
