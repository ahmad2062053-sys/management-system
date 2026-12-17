// Printable documents (A4). Shown as a preview first. "PDF" makes a real PDF file on the device and
// opens the share sheet on phones (WhatsApp, Files…) or saves it on computers; "Print" uses the
// browser's print dialog. Every document ends with the engineer who prepared it.
import { t, dir } from "./i18n.js";
import { esc, fmtDate, todayISO, csv, shareText, $ } from "./util.js";
import { icon } from "./icons.js";
import * as store from "./store.js";
import { toast } from "./ui.js";
import { paperToPdf, sharePdf } from "./pdf.js";

// the engineer named at the bottom of every printout (Settings → signatures), with a default
export const engineer = (s = store.settings()) => (s.engineer || "").trim() || t("defEngineer");

// Keep "dd/mm/yyyy – dd/mm/yyyy" in reading order inside right-to-left pages.
const ltrRange = (v) => String(v).replace(/(?:\d{1,2}\/\d{1,2}\/\d{4}|…)? – (?:\d{1,2}\/\d{1,2}\/\d{4}|…)?/g, (m) => (/\d/.test(m) ? `<span dir="ltr">${m}</span>` : m));
// doc: { title, subtitle, meta: [[label, value]], blocks: [...], signatures: [labels] | true, text, csv: {name, rows}, note }
// block: { title, cols: [{label, cls}], rows: [[cell,...]], foot: [...] } | { kv: [[k,v]] } | { totals: [[label, value, strong]] } | { html }
export function report(doc) {
  const s = store.settings();
  const sigs = doc.signatures === false ? [] : Array.isArray(doc.signatures) ? doc.signatures : [
    [s.sigAT || t("preparedBy"), s.sigA || engineer(s)], [s.sigBT || t("approvedBy"), s.sigB],
  ];
  const eng = engineer(s);
  const blocks = (doc.blocks || []).map((b) => {
    if (b.kv) return `<div class="p-kv">${b.kv.filter((r) => r[1] !== "" && r[1] != null).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("")}</div>`;
    if (b.totals) return `<div class="p-totals">${b.title ? `<h3>${b.title}</h3>` : ""}${b.totals.map(([k, v, strong]) => `<div class="${strong ? "strong" : ""}"><span>${k}</span><b>${v}</b></div>`).join("")}</div>`;
    if (b.html) return b.html;
    return `<div class="p-block">${b.title ? `<h3>${b.title}</h3>` : ""}<table class="p-tbl${b.cols.length >= 8 ? " dense" : ""}"><thead><tr>${b.cols.map((c) => `<th class="${c.cls || ""}">${c.label}</th>`).join("")}</tr></thead><tbody>${b.rows.length ? b.rows.map((r) => `<tr>${r.map((v, i) => `<td class="${b.cols[i].cls || ""}">${v == null ? "" : v}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${b.cols.length}" class="p-empty">${t("noRecords")}</td></tr>`}</tbody>${b.foot ? `<tfoot><tr>${b.foot.map((v, i) => `<td class="${b.cols[i].cls || ""}">${v == null ? "" : v}</td>`).join("")}</tr></tfoot>` : ""}</table></div>`;
  }).join("");
  const paper = `<article class="paper" dir="${dir()}">
    <header class="p-head">
      <div class="p-co">${s.logoId ? `<img src="/_blob/${esc(s.logoId)}" alt="">` : `<div class="p-logo">${icon("road")}</div>`}<div><div class="p-coname">${esc(s.company || t("appName"))}</div><div class="p-cosub">${[s.address, s.phone].filter(Boolean).map(esc).join(" · ")}</div></div></div>
      <div class="p-date"><span>${t("printedOn")}</span><b dir="ltr">${fmtDate(todayISO())}</b></div>
    </header>
    <div class="p-rule"><i></i></div>
    <div class="p-title"><h2>${doc.title}</h2>${doc.subtitle ? `<div>${ltrRange(doc.subtitle)}</div>` : ""}</div>
    ${doc.meta && doc.meta.length ? `<div class="p-meta">${doc.meta.filter((r) => r[1] !== "" && r[1] != null).map(([k, v]) => `<div><span>${k}</span><b>${ltrRange(v)}</b></div>`).join("")}</div>` : ""}
    ${blocks}
    ${doc.note ? `<div class="p-note">${doc.note}</div>` : ""}
    ${sigs.length ? `<div class="p-sigs">${sigs.map(([role, name]) => `<div><div class="p-line"></div><b>${esc(role)}</b>${name ? `<span>${esc(name)}</span>` : ""}</div>`).join("")}</div>` : ""}
    <footer class="p-foot"><span>${t("preparedByEng")}: <b>${esc(eng)}</b></span><span>${esc(s.company || t("appName"))}</span></footer>
  </article>`;
  const root = $("#print-root");
  root.innerHTML = `<div class="pv-bar no-print">
      <button class="btn btn-ghost" data-pv="close">${icon("x")}<span>${t("close")}</span></button>
      <span class="grow"></span>
      ${doc.text ? `<button class="btn btn-ghost" data-pv="share" title="${t("shareText")}">${icon("share")}<span>${t("shareText")}</span></button>` : ""}
      ${doc.csv ? `<button class="btn btn-ghost" data-pv="csv" title="Excel">${icon("sheet")}<span>Excel</span></button>` : ""}
      <button class="btn btn-ghost" data-pv="print" title="${t("print")}">${icon("print")}<span>${t("print")}</span></button>
      <button class="btn btn-primary pv-pdf" data-pv="pdf">${icon("download")}<span>PDF</span></button>
    </div><div class="pv-scroll">${paper}</div>`;
  root.hidden = false;
  document.body.classList.add("previewing");
  // the PDF is made as soon as the page shows, so a tap can share it at once (phones only share
  // straight after a tap)
  const base = doc.filename || "document";
  const name = (/\d{4}-\d{2}-\d{2}/.test(base) ? base : base + "_" + todayISO()).replace(/[^\w\-]+/g, "_") + ".pdf";
  const plain = String(doc.title || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
  const job = { blob: null, run: null, gone: false };
  const make = () => job.run || (job.run = paperToPdf($(".paper", root), { title: plain, footer: [t("preparedByEng") + ": " + eng, s.company || t("appName")], cancelled: () => job.gone || root.hidden }).then((b) => (job.blob = b)).catch((e) => { job.run = null; throw e; }));
  pdfJob = job;
  setTimeout(() => { if (!job.gone && matchMedia("(pointer: coarse)").matches) make().catch(() => {}); }, 350);
  const pdfBtn = $(".pv-pdf", root);
  const label = (txt, busy) => { pdfBtn.querySelector("span").textContent = txt; pdfBtn.classList.toggle("busy", !!busy); pdfBtn.disabled = !!busy; };
  root.onclick = async (e) => {
    const b = e.target.closest("[data-pv]");
    if (!b) return;
    const a = b.dataset.pv;
    if (a === "close") closeReport();
    else if (a === "pdf") {
      try {
        if (!job.blob) { label(t("pdfMaking"), true); await make(); }
        label("PDF");
        if (!job.blob) return;
        const r = await sharePdf(job.blob, name, plain);
        if (r === "again") { label(t("pdfSend")); pdfBtn.classList.add("ready"); toast(t("pdfReady")); }
        else { pdfBtn.classList.remove("ready"); if (r === "saved") toast(t("pdfSaved")); }
      } catch (err) { console.error(err); label("PDF"); toast(t("pdfFailed"), "bad"); }
    } else if (a === "print") {
      const old = document.title;
      document.title = (doc.filename || doc.title).replace(/<[^>]+>/g, "");
      window.print();
      setTimeout(() => (document.title = old), 1000);
    } else if (a === "csv") csv(doc.csv.name, doc.csv.rows);
    else if (a === "share") {
      const r = await shareText(doc.text, doc.title);
      if (r === "copied") toast(t("copied"));
      else if (r === "fail") toast(t("copyFailed"), "bad");
    }
  };
}
let pdfJob = null;
export function closeReport() {
  if (pdfJob) pdfJob.gone = true;
  const root = $("#print-root");
  root.hidden = true;
  root.innerHTML = "";
  document.body.classList.remove("previewing");
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#print-root").hidden && !$(".modal-bg")) closeReport(); });
