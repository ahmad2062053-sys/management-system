// Lightweight SVG/HTML charts with hover tooltips (data-tip).
import { esc, compact, num } from "./util.js";

const nice = (max) => {
  if (max <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  const f = max / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
};
const bar = (x, y, w, h, r) => {
  if (h <= 0) return "";
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};

export function legend(series) {
  return `<div class="legend">${series.map((s) => `<span><i style="background:var(${s.color})"></i>${esc(s.name)}</span>`).join("")}</div>`;
}

// Grouped columns. series: [{name, color: "--series-1", values: [..]}], labels: [..]
export function columns({ labels, series, height = 220, fmt = (v) => compact(v), tipFmt = (v) => num(v), tipLabels }) {
  const W = 640, H = height, L = 46, R = 8, T = 10, B = 26;
  const max = nice(Math.max(1, ...series.flatMap((s) => s.values)));
  const n = labels.length, gw = (W - L - R) / Math.max(1, n);
  const k = series.length, gap = 2;
  const bw = Math.max(3, Math.min(28, (gw * 0.62 - gap * (k - 1)) / k));
  const y = (v) => T + (H - T - B) * (1 - v / max);
  let g = "";
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, yy = y(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" class="grid${i === 0 ? " base" : ""}"/><text x="${L - 6}" y="${yy + 4}" class="ax" text-anchor="end">${esc(fmt(v))}</text>`;
  }
  const every = Math.ceil(n / 12);
  labels.forEach((lab, i) => {
    const cx = L + gw * i + gw / 2;
    if (i % every === 0) g += `<text x="${cx}" y="${H - 8}" class="ax" text-anchor="middle">${esc(lab)}</text>`;
    const x0 = cx - (bw * k + gap * (k - 1)) / 2;
    const tip = (tipLabels ? tipLabels[i] : lab) + "\n" + series.map((s) => s.name + ": " + tipFmt(s.values[i])).join("\n");
    g += `<rect x="${L + gw * i}" y="${T}" width="${gw}" height="${H - T - B}" class="hit" data-tip="${esc(tip)}"/>`;
    series.forEach((s, j) => {
      const v = s.values[i] || 0, top = y(v);
      g += `<path d="${bar(x0 + j * (bw + gap), top, bw, y(0) - top, 4)}" style="fill:var(${s.color})" pointer-events="none"/>`;
    });
  });
  return `<div class="chart" dir="ltr"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">${g}</svg></div>`;
}

// Horizontal bars (HTML) for one series: rows [{label, value, sub, ic}]
export function hbars(rows, { fmt = (v) => num(v), color = "--series-1", total } = {}) {
  if (!rows.length) return "";
  const max = Math.max(...rows.map((r) => r.value), 1);
  const tot = total || rows.reduce((s, r) => s + r.value, 0) || 1;
  return `<div class="hbars">${rows.map((r) => `<div class="hbar" data-tip="${esc(r.label + ": " + fmt(r.value) + " (" + Math.round((r.value / tot) * 100) + "%)")}">
    <div class="hbar-l">${r.ic || ""}<span>${esc(r.label)}</span></div>
    <div class="hbar-t"><i style="width:${Math.max(1, (r.value / max) * 100)}%;background:var(${color})"></i></div>
    <div class="hbar-v">${fmt(r.value)}<small>${Math.round((r.value / tot) * 100)}%</small></div></div>`).join("")}</div>`;
}
