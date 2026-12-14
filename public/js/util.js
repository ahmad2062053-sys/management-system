// Small shared helpers: formatting, dates, numbers, ids, CSV.
import { t, lang } from "./i18n.js";

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ESC[c]);

// Arabic-Indic and Persian digits -> Latin digits
export const nd = (s) => String(s == null ? "" : s)
  .replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632)
  .replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 1776)
  .replace(/٫/g, ".").replace(/٬/g, ",");

// Money input: "1,250,000" -> 1250000
export function parseMoney(s) {
  const v = parseFloat(nd(s).replace(/[\s,]/g, ""));
  return isFinite(v) ? v : NaN;
}
// Quantity input: comma is the decimal mark ("34,870" tonnes -> 34.87)
export function parseQty(s) {
  let x = nd(s).replace(/\s/g, "");
  if (x.includes(",") && x.includes(".")) x = x.replace(/,/g, "");
  else x = x.replace(",", ".");
  const v = parseFloat(x);
  return isFinite(v) ? v : NaN;
}

// Tonnes are written with the kilograms after a comma or a space: "400,000" and "400 000" are 400 t,
// "1 000 000" is 1000 t. Plain digits are whole tonnes.
export function parseTon(s) {
  const x = nd(s).trim();
  if (!/[,.]/.test(x)) { const m = x.match(/^(\d[\d\s]*?)\s+(\d{3})$/); if (m) return parseFloat(m[1].replace(/\s/g, "") + "." + m[2]); }
  return parseQty(x);
}

export const num = (n, d = 0) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const fixed = (n, d) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
export const pct = (n) => (isFinite(n) ? Math.round(n * 100) : 0) + "%";

export function money(n, cur = "IQD") {
  n = Number(n || 0);
  if (cur === "USD") return "$" + fixed(n, Math.abs(n) >= 1000 ? 0 : 2);
  return num(n) + " " + t("iqd");
}
// Short form for big numbers on tiles: 12,500,000 -> 12.5M
export function compact(n, cur = "IQD") {
  n = Number(n || 0);
  const a = Math.abs(n), s = n < 0 ? "-" : "";
  let v, u = "";
  if (a >= 1e9) { v = a / 1e9; u = t("bln"); }
  else if (a >= 1e6) { v = a / 1e6; u = t("mln"); }
  else if (a >= 1e4) { v = a / 1e3; u = t("thousand"); }
  else v = a;
  const txt = s + num(v, v >= 100 ? 0 : v >= 10 ? 1 : 2) + (u ? " " + u : "");
  return cur === "USD" ? "$" + txt : txt;
}
// Tonnes with 3 decimals, comma as the decimal mark (as written on the wasl)
// "1 000,000": the groups are joined by no-break spaces so the number stays in one piece inside right-to-left text
export const tonnes = (n) => (Number(n) ? fixed(n, 3).replace(/,/g, "\u00a0").replace(".", ",") : "0");
export const qty = (n, unit) => (unit === "tonne" ? tonnes(n) : num(n, 2));

// ---------- dates (stored as YYYY-MM-DD, shown as dd/mm/yyyy) ----------
const pad = (n) => String(n).padStart(2, "0");
export const iso = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
export const todayISO = () => iso(new Date());
export function fmtDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}
// Auto-format a typed date as dd/mm/yyyy. Typed slashes are accepted too (no doubles).
export function maskDate(raw, inserting) {
  let v = nd(raw).replace(/[^\d\/]/g, "").replace(/\/{2,}/g, "/").replace(/^\//, "");
  const parts = v.split("/");
  if (parts.length === 1) {
    const d = parts[0];
    if (d.length >= 5) v = d.slice(0, 2) + "/" + d.slice(2, 4) + "/" + d.slice(4, 8);
    else if (d.length >= 3) v = d.slice(0, 2) + "/" + d.slice(2);
    else if (inserting && d.length === 2) v = d + "/";
  } else if (parts.length === 2) {
    if (parts[1].length > 2) v = parts[0] + "/" + parts[1].slice(0, 2) + "/" + parts[1].slice(2);
    else if (inserting && parts[1].length === 2) v += "/";
  }
  return v.slice(0, 10);
}
export function parseDate(s) {
  s = nd(s || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(s);
  if (!m) return "";
  const d = new Date(+m[3], +m[2] - 1, +m[1]);
  if (d.getMonth() !== +m[2] - 1) return "";
  return iso(d);
}
export function addDays(s, n) { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() + n); return iso(d); }
export function diffDays(a, b) { return Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 864e5); }
export const monthKey = (s) => (s || "").slice(0, 7);
// monthLabel("2026-03") -> short name for chart axes; monthLabel(k, true) -> full name and year for tables and print
export function monthLabel(key, full) {
  const [y, m] = key.split("-").map(Number);
  return full ? t("mf" + m) + " " + y : t("m" + m) + " " + String(y).slice(2);
}
// a moment in time, said the way people say it: "5 min ago", "yesterday 14:05", "03/02/2026 09:30"
export const hhmm = (d) => pad(d.getHours()) + ":" + pad(d.getMinutes());
export function fmtWhen(ms) {
  if (!ms) return "";
  const d = new Date(ms), now = Date.now(), s = Math.round((now - ms) / 1000);
  const ltr = (x) => `<span dir="ltr">${x}</span>`;
  if (s < 50) return t("justNow");
  if (s < 3600) return t("minAgo", { n: Math.max(1, Math.round(s / 60)) });
  const today = todayISO(), day = iso(d);
  if (day === today) return t("todayAt", { t: ltr(hhmm(d)) });
  if (day === addDays(today, -1)) return t("yesterdayAt", { t: ltr(hhmm(d)) });
  return ltr(fmtDate(day) + " " + hhmm(d));
}
export function lastMonths(n) {
  const out = [], d = new Date();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(x.getFullYear() + "-" + pad(x.getMonth() + 1));
  }
  return out;
}
export const inRange = (d, from, to) => (!from || d >= from) && (!to || d <= to);

// Period presets used by filters
export function periodRange(key) {
  const d = new Date(), y = d.getFullYear(), m = d.getMonth();
  switch (key) {
    case "today": return [todayISO(), todayISO()];
    case "week": return [addDays(todayISO(), -6), todayISO()];
    case "month": return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
    case "lastmonth": return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    case "quarter": return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m + 1, 0))];
    case "year": return [y + "-01-01", y + "-12-31"];
    default: return ["", ""];
  }
}

// ---------- misc ----------
export function uid() {
  const s = "abcdefghijklmnopqrstuvwxyz0123456789", a = new Uint8Array(20);
  crypto.getRandomValues(a);
  let o = "";
  for (let i = 0; i < 20; i++) o += s[a[i] % 36];
  return o;
}
export const sum = (arr, fn) => arr.reduce((s, x) => s + (Number(fn ? fn(x) : x) || 0), 0);
export function groupBy(arr, fn) {
  const m = new Map();
  arr.forEach((x) => { const k = fn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
  return m;
}
export const byDate = (a, b) => (a.date || "").localeCompare(b.date || "") || (a.createdAt || 0) - (b.createdAt || 0);
export const byDateDesc = (a, b) => byDate(b, a);
export const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""));
export function debounce(fn, ms) { let tm; return (...a) => { clearTimeout(tm); tm = setTimeout(() => fn(...a), ms); }; }
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const norm = (s) => nd(String(s || "")).toLowerCase().trim();

// iPhone/iPad (above all the home-screen app) cannot save from a download link: use the share sheet,
// which offers "Save to Files", WhatsApp, Mail …
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export async function download(filename, blob) {
  if (IOS && navigator.canShare) {
    try {
      const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
// CSV with a UTF-8 BOM so Excel shows Kurdish/Arabic correctly
export function csv(filename, rows) {
  const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const body = "﻿" + rows.map((r) => r.map(q).join(",")).join("\r\n");
  download(filename.replace(/[^\w؀-ۿ.\- ]+/g, "_") + ".csv", new Blob([body], { type: "text/csv;charset=utf-8" }));
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  const ta = document.createElement("textarea");
  ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
  ta.remove();
  return ok;
}
export async function shareText(text, title) {
  if (navigator.share) { try { await navigator.share({ title, text }); return "shared"; } catch (e) { if (e && e.name === "AbortError") return "cancel"; } }
  return (await copyText(text)) ? "copied" : "fail";
}
export const isRTL = () => lang() !== "en";
