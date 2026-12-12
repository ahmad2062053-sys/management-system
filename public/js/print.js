// Printable documents (A4). Shown as a preview first; "Print / PDF" uses the browser's
// print dialog, where "Save as PDF" makes the PDF. Works on phones and laptops.
import { t, dir } from "./i18n.js";
import { esc, fmtDate, todayISO, csv, shareText, $ } from "./util.js";
import { icon } from "./icons.js";
import * as store from "./store.js";
import { toast } from "./ui.js";

// Keep "dd/mm/yyyy – dd/mm/yyyy" in reading order inside right-to-left pages.
const ltrRange = (v) => String(v).replace(/(?:\d{1,2}\/\d{1,2}\/\d{4}|…)? – (?:\d{1,2}\/\d{1,2}\/\d{4}|…)?/g, (m) => (/\d/.test(m) ? `<span dir="ltr">${m}</span>` : m));
// doc: { title, subtitle, meta: [[label, value]], blocks: [...], signatures: [labels] | true, text, csv: {name, rows}, note }
// block: { title, cols: [{label, cls}], rows: [[cell,...]], foot: [...] } | { kv: [[k,v]] } | { totals: [[label, value, strong]] } | { html }
export function report(doc) {
  const s = store.settings();
  const sigs = doc.signatures === false ? [] : Array.isArray(doc.signatures) ? doc.signatures : [
    [s.sigAT || t("preparedBy"), s.sigA], [s.sigBT || t("approvedBy"), s.sigB],
  ];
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
    <div class="p-title"><h2>${doc.title}</h2>${doc.subtitle ? `<div>${ltrRange(doc.subtitle)}</div>` : ""}</div>
    ${doc.meta && doc.meta.length ? `<div class="p-meta">${doc.meta.filter((r) => r[1] !== "" && r[1] != null).map(([k, v]) => `<div><span>${k}</span><b>${ltrRange(v)}</b></div>`).join("")}</div>` : ""}
    ${blocks}
    ${doc.note ? `<div class="p-note">${doc.note}</div>` : ""}
    ${sigs.length ? `<footer class="p-sigs">${sigs.map(([role, name]) => `<div><div class="p-line"></div><b>${esc(role)}</b>${name ? `<span>${esc(name)}</span>` : ""}</div>`).join("")}</footer>` : ""}
  </article>`;
  const root = $("#print-root");
  root.innerHTML = `<div class="pv-bar no-print">
      <button class="btn btn-ghost" data-pv="close">${icon("x")}<span>${t("close")}</span></button>
      <span class="grow"></span>
      ${doc.text ? `<button class="btn btn-ghost" data-pv="share">${icon("share")}<span>${t("shareText")}</span></button>` : ""}
      ${doc.csv ? `<button class="btn btn-ghost" data-pv="csv">${icon("download")}<span>Excel / CSV</span></button>` : ""}
      <button class="btn btn-primary" data-pv="print">${icon("print")}<span>${t("printPdf")}</span></button>
    </div><div class="pv-scroll">${paper}</div>`;
  root.hidden = false;
  document.body.classList.add("previewing");
  root.onclick = async (e) => {
    const b = e.target.closest("[data-pv]");
    if (!b) return;
    const a = b.dataset.pv;
    if (a === "close") closeReport();
    else if (a === "print") {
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
export function closeReport() {
  const root = $("#print-root");
  root.hidden = true;
  root.innerHTML = "";
  document.body.classList.remove("previewing");
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#print-root").hidden && !$(".modal-bg")) closeReport(); });
