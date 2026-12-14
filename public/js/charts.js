// Lightweight SVG/HTML charts with hover tooltips (data-tip).
import { esc, compact, num } from "./util.js";

const nice = (max) => {
  if (max <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  const f = max / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
};
export function legend(series) {
  return `<div class="legend">${series.map((s) => `<span><i style="background:var(${s.color})"></i>${esc(s.name)}</span>`).join("")}</div>`;
}

// Grouped columns, drawn in HTML so text stays sharp at any width.
// series: [{name, color: "--series-1", values: [..]}], labels: [..]
export function columns({ labels, series, height = 220, fmt = (v) => compact(v), tipFmt = (v) => num(v), tipLabels }) {
  const max = nice(Math.max(1, ...series.flatMap((s) => s.values)));
  const n = labels.length, every = Math.ceil(n / 12);
  const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);
  const grid = ticks.map((v, i) => `<i class="cc-grid${i === 0 ? " base" : ""}" style="bottom:${i * 25}%"></i>`).join("");
  const yl = ticks.map((v, i) => `<span style="bottom:${i * 25}%">${esc(fmt(v))}</span>`).join("");
  const cols = labels.map((lab, i) => {
    const tip = (tipLabels ? tipLabels[i] : lab) + "\n" + series.map((s) => s.name + ": " + tipFmt(s.values[i])).join("\n");
    const bars = series.map((s) => {
      const v = Math.max(0, s.values[i] || 0);
      return `<b style="height:${v > 0 ? Math.max(0.8, (v / max) * 100) : 0}%;background:var(${s.color})"></b>`;
    }).join("");
    return `<div class="cc-col" data-tip="${esc(tip)}"><div class="cc-bars">${bars}</div></div>`;
  }).join("");
  const xl = labels.map((lab, i) => `<span>${i % every === 0 ? esc(lab) : ""}</span>`).join("");
  return `<div class="cchart" dir="ltr" style="--ch:${height - 30}px;--n:${n};--k:${series.length}">
    <div class="cc-y">${yl}</div>
    <div class="cc-plot">${grid}<div class="cc-cols">${cols}</div></div>
    <div class="cc-x">${xl}</div></div>`;
}

// Horizontal bars (HTML) for one series: rows [{label, value, sub, ic}]
export function hbars(rows, { fmt = (v) => num(v), color = "--series-1", total } = {}) {
  if (!rows.length) return "";
  const max = Math.max(...rows.map((r) => r.value), 1);
  const tot = total || rows.reduce((s, r) => s + r.value, 0) || 1;
  return `<div class="hbars">${rows.map((r) => {
    const p = Math.round((r.value / tot) * 100);
    return `<div class="hbar" data-tip="${esc(r.label + ": " + fmt(r.value) + " (" + p + "%)")}">
    <div class="hbar-h"><div class="hbar-l">${r.ic || ""}<span>${esc(r.label)}</span></div><div class="hbar-v">${fmt(r.value)}<small>${p}%</small></div></div>
    <div class="hbar-t"><i style="width:${Math.max(1, (r.value / max) * 100)}%;background:var(${color})"></i></div></div>`;
  }).join("")}</div>`;
}

// Tiny trend columns for a summary card: the last value is the strongest.
export function spark(values, color = "--series-1") {
  const max = Math.max(1, ...values.map((v) => Math.max(0, v || 0)));
  return `<div class="spark" aria-hidden="true"><div dir="ltr">${values.map((v, i) => `<i style="height:${Math.max(6, (Math.max(0, v || 0) / max) * 100)}%;background:var(${color});opacity:${i === values.length - 1 ? 1 : 0.35}"></i>`).join("")}</div></div>`;
}

// One stacked bar per row (e.g. a project), split into fixed-colour groups.
// groups: [{k, name, color}], rows: [{label, href, total, parts: {k: value}}]
export function stackRows(rows, groups, { fmt = (v) => compact(v), tipFmt = (v) => num(v) } = {}) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return `<div class="stk">${rows.map((r) => `<a class="stk-row" href="${esc(r.href)}">
    <div class="stk-h"><span class="stk-l">${r.ic || ""}<span>${esc(r.label)}</span></span><b>${fmt(r.total)}</b></div>
    <div class="stk-t"><div class="stk-f" style="width:${Math.max(2, (r.total / max) * 100)}%">${groups.filter((g) => r.parts[g.k] > 0).map((g) =>
      `<i style="flex:${r.parts[g.k]} 1 0;background:var(${g.color})" data-tip="${esc(r.label + "\n" + g.name + ": " + tipFmt(r.parts[g.k]) + " (" + Math.round((r.parts[g.k] / (r.total || 1)) * 100) + "%)")}"></i>`).join("")}</div></div></a>`).join("")}</div>`;
}
