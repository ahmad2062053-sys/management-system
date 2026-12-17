// Real PDF files, made on this device: no server, no add-ons.
// The printable page is laid out by the browser exactly as on screen (at A4 width). Each A4 page is then
// painted onto a canvas (boxes, lines, text, logo, icons) and the pages are packed into a PDF as JPEG
// pictures. Kurdish and Arabic come out right because the browser itself shapes the letters, as on screen.
// Pages break between table rows and blocks, never through them, and a table's header row is repeated
// at the top of every page it continues on. Each page carries a footer line and its page number.

const PAGE_W = 794, PAGE_H = 1123; // A4 in CSS pixels (96 per inch)
const TOP = 44, BOTTOM = 62; // page margins; the side margins are the paper's own padding
const KEEP = "tr, .p-head, .p-rule, .p-title, .p-meta, .p-kv, .p-totals, .p-note, .p-sigs, .p-foot, .keep, h3";

// Make the PDF of a .paper element. footer: [start text, end text] printed at the bottom of every page.
export async function paperToPdf(paper, { title = "", footer = [], scale = 2, quality = 0.9, cancelled = () => false } = {}) {
  const host = document.createElement("div");
  host.className = "pdf-stage";
  host.setAttribute("aria-hidden", "true");
  const clone = paper.cloneNode(true);
  host.appendChild(clone);
  document.body.appendChild(host);
  try {
    await settle(clone);
    const lay = measure(clone);
    const cuts = paginate(lay, PAGE_H - TOP - BOTTOM);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(PAGE_W * scale);
    canvas.height = Math.round(PAGE_H * scale);
    const ctx = canvas.getContext("2d");
    const pages = [];
    for (let i = 0; i < cuts.length; i++) {
      if (cancelled()) return null;
      paintPage(ctx, scale, lay, cuts[i], i, cuts.length, footer, clone.getAttribute("dir") === "rtl");
      pages.push({ bytes: await jpeg(canvas, quality), w: canvas.width, h: canvas.height });
      await new Promise((r) => setTimeout(r, 0));
    }
    return buildPdf(pages, title);
  } finally {
    host.remove();
  }
}

// Phones: open the share sheet (WhatsApp, Files, Mail…). Computers: save the file.
// Returns "shared" | "saved" | "cancel" | "again" (the phone wants a fresh tap before it shares).
export async function sharePdf(blob, filename, title) {
  const file = new File([blob], filename, { type: "application/pdf" });
  const phone = matchMedia("(pointer: coarse)").matches;
  if (phone && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return "shared"; }
    catch (e) {
      if (e && e.name === "AbortError") return "cancel";
      if (e && e.name === "NotAllowedError") return "again";
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return "saved";
}

// ---------- 1. wait for fonts and pictures ----------
async function settle(root) {
  // every font in use, with the letters it has to draw (each script is its own font file)
  const want = new Map();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    const cs = getComputedStyle(n.parentElement), f = fontOf(cs);
    want.set(f, (want.get(f) || "") + n.nodeValue.slice(0, 200));
  }
  try { await Promise.all(Array.from(want, ([f, txt]) => document.fonts.load(f, txt.slice(0, 2000)))); } catch (e) { /* fall back to what is loaded */ }
  try { await document.fonts.ready; } catch (e) {}
  await Promise.all(Array.from(root.querySelectorAll("img"), (im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; setTimeout(r, 4000); }))));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}
// weights rounded to hundreds: older Safari refuses a canvas font like "650 12px …"
const fontOf = (cs) => `${cs.fontStyle === "italic" ? "italic" : "normal"} ${Math.min(900, Math.max(100, Math.round((parseInt(cs.fontWeight, 10) || 400) / 100) * 100))} ${cs.fontSize} ${cs.fontFamily}`;

// ---------- 2. measure what the browser laid out ----------
function measure(root) {
  // a 0×0 marker in front of every piece of text sits exactly on that text's baseline
  const texts = [];
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) if (n.nodeValue.trim()) texts.push(n);
  const marks = new Map(), markEls = new Set();
  texts.forEach((n) => {
    const m = document.createElement("i");
    m.style.cssText = "display:inline-block;width:0;height:0;margin:0;padding:0;border:0;vertical-align:baseline";
    n.parentNode.insertBefore(m, n);
    marks.set(n, m);
    markEls.add(m);
  });
  const base = root.getBoundingClientRect();
  const X = (r) => ({ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height });
  const ops = [], keep = [], heads = [], tables = [];
  const range = document.createRange();

  const textOps = (node, cs) => {
    const raw = node.nodeValue, re = /\S+/g, lines = [];
    let m;
    while ((m = re.exec(raw))) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const rs = range.getClientRects();
      for (let k = 0; k < rs.length; k++) {
        const r = rs[k];
        if (!r.width && !r.height) continue;
        const c = (r.top + r.bottom) / 2;
        let L = lines.find((l) => Math.abs(l.c - c) < l.h * 0.45);
        if (!L) lines.push((L = { c, h: r.height, top: r.top, l: r.left, r: r.right, s: m.index, e: m.index + m[0].length }));
        else { L.l = Math.min(L.l, r.left); L.r = Math.max(L.r, r.right); L.s = Math.min(L.s, m.index); L.e = Math.max(L.e, m.index + m[0].length); }
        break; // a word drawn in two pieces is drawn once, on its first line
      }
    }
    if (!lines.length) return;
    const mk = marks.get(node).getBoundingClientRect();
    const first = lines[0], rtl = cs.direction === "rtl", font = fontOf(cs);
    const spacing = parseFloat(cs.letterSpacing) || 0;
    lines.forEach((L) => {
      let s = raw.slice(L.s, L.e).replace(/\s+/g, " ");
      if (cs.textTransform === "uppercase") s = s.toUpperCase();
      const y = mk.bottom + (L.top - first.top) - base.top;
      ops.push({ k: "text", s, font, color: cs.color, rtl, spacing, x: (rtl ? L.r : L.l) - base.left, y, w: L.r - L.l, y0: L.top - base.top, y1: L.top - base.top + L.h });
    });
  };

  const walk = (el) => {
    if (markEls.has(el)) return;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return;
    const b = X(el.getBoundingClientRect());
    const tag = el.tagName.toLowerCase();
    if (el !== root && el.matches(KEEP)) keep.push({ y0: b.y, y1: b.y + b.h });
    if (tag === "h3") heads.push({ y0: b.y, y1: b.y + b.h });
    if (tag === "table") {
      const th = el.tHead ? X(el.tHead.getBoundingClientRect()) : null;
      if (th) tables.push({ y0: b.y, y1: b.y + b.h, th0: th.y, th1: th.y + th.h });
    }
    paintBox(cs, b, ops);
    if (tag === "img") { if (el.complete && el.naturalWidth) ops.push({ k: "img", el, b, fit: cs.objectFit, y0: b.y, y1: b.y + b.h }); return; }
    if (tag === "svg") { ops.push({ k: "svg", el, b, color: cs.color, y0: b.y, y1: b.y + b.h }); return; }
    const rad = radii(cs), clip = cs.overflow !== "visible" && rad.some(Boolean);
    if (clip) ops.push({ k: "clip", b, rad });
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 3) { if (n.nodeValue.trim()) textOps(n, cs); }
      else if (n.nodeType === 1) walk(n);
    }
    if (clip) ops.push({ k: "unclip" });
  };
  walk(root);
  return { ops, keep, heads, tables, height: base.height };
}

const alpha = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ""); if (!m) return c && c !== "transparent" ? 1 : 0; const p = m[1].split(/[\s,/]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; };
const radii = (cs) => [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map((v) => parseFloat(v) || 0);

function paintBox(cs, b, ops) {
  if (!b.w || !b.h) return;
  const rad = radii(cs), y0 = b.y, y1 = b.y + b.h;
  if (alpha(cs.backgroundColor) > 0) ops.push({ k: "fill", b, rad, color: cs.backgroundColor, y0, y1 });
  const S = ["Top", "Right", "Bottom", "Left"].map((s) => ({ w: parseFloat(cs["border" + s + "Width"]) || 0, st: cs["border" + s + "Style"], c: cs["border" + s + "Color"] }));
  const on = S.map((s) => s.w > 0 && s.st !== "none" && s.st !== "hidden" && alpha(s.c) > 0);
  if (!on.some(Boolean)) return;
  const same = on.every(Boolean) && S.every((s) => s.w === S[0].w && s.c === S[0].c && s.st === S[0].st);
  if (same && rad.some(Boolean)) { ops.push({ k: "stroke", b, rad, lw: S[0].w, color: S[0].c, dash: S[0].st === "dashed" || S[0].st === "dotted", y0, y1 }); return; }
  const strips = [
    { x: b.x, y: b.y, w: b.w, h: S[0].w }, { x: b.x + b.w - S[1].w, y: b.y, w: S[1].w, h: b.h },
    { x: b.x, y: b.y + b.h - S[2].w, w: b.w, h: S[2].w }, { x: b.x, y: b.y, w: S[3].w, h: b.h },
  ];
  S.forEach((s, i) => { if (on[i]) ops.push({ k: "line", r: strips[i], color: s.c, dash: s.st === "dashed" || s.st === "dotted", horiz: i % 2 === 0, y0: strips[i].y, y1: strips[i].y + strips[i].h }); });
}

// ---------- 3. where the pages break ----------
function paginate(lay, avail) {
  const total = lay.height, out = [];
  const small = lay.keep.filter((k) => k.y1 - k.y0 < avail * 0.85);
  const inside = (c) => small.some((k) => k.y0 < c - 0.5 && k.y1 > c + 0.5);
  const cand = Array.from(new Set(lay.keep.flatMap((k) => [k.y0, k.y1]))).sort((a, b) => a - b);
  let y = 0, guard = 0;
  while (y < total - 2 && guard++ < 500) {
    const tb = y > 0 ? lay.tables.find((t) => y > t.th1 + 0.5 && y < t.y1 - 0.5) : null;
    const lim = y + avail - (tb ? tb.th1 - tb.th0 : 0);
    let cut = total <= lim ? total : 0;
    if (!cut) {
      for (const c of cand) if (c > y + 20 && c <= lim && !inside(c)) cut = c;
      if (!cut) cut = lim; // one block taller than a page: cut it
      // never leave a heading, or a table's header row, alone at the bottom of a page
      const h = lay.heads.find((h) => h.y0 > y + 20 && h.y1 <= cut + 0.5 && cut - h.y1 < 30);
      if (h) cut = h.y0;
      const t = lay.tables.find((t) => t.th0 > y + 20 && Math.abs(t.th1 - cut) < 2);
      if (t) { const hh = lay.heads.find((h) => h.y1 <= t.th0 + 0.5 && t.th0 - h.y1 < 30); cut = hh && hh.y0 > y + 20 ? hh.y0 : t.th0; }
    }
    out.push({ y0: y, y1: cut, head: tb ? { y0: tb.th0, y1: tb.th1 } : null });
    y = cut;
  }
  return out.length ? out : [{ y0: 0, y1: total, head: null }];
}

// ---------- 4. paint one page ----------
function paintPage(ctx, s, lay, pg, i, n, footer, rtl) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(s, 0, 0, s, 0, 0);
  let at = TOP;
  if (pg.head) { region(ctx, lay, pg.head.y0, pg.head.y1, at); at += pg.head.y1 - pg.head.y0; }
  region(ctx, lay, pg.y0, pg.y1, at);
  // footer: a thin line, then "engineer · company" on one side and the page number on the other
  const fy = PAGE_H - BOTTOM + 22, padX = 53;
  ctx.fillStyle = "#e1e4e8";
  ctx.fillRect(padX, fy - 14, PAGE_W - padX * 2, 1);
  ctx.font = `500 10.5px ${getComputedStyle(document.documentElement).getPropertyValue("--font") || "sans-serif"}`;
  ctx.fillStyle = "#5b6270";
  ctx.textBaseline = "alphabetic";
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = "start";
  ctx.fillText([footer[0], footer[1]].filter(Boolean).join("  ·  "), rtl ? PAGE_W - padX : padX, fy);
  ctx.direction = "ltr";
  ctx.textAlign = rtl ? "left" : "right";
  ctx.fillText(n > 1 ? `${i + 1} / ${n}` : "", rtl ? padX : PAGE_W - padX, fy);
}

function region(ctx, lay, y0, y1, at) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, at - 1, PAGE_W, y1 - y0 + 2);
  ctx.clip();
  ctx.translate(0, at - y0);
  let depth = 0;
  for (const op of lay.ops) {
    if (op.k === "clip") { ctx.save(); depth++; path(ctx, op.b, op.rad); ctx.clip(); continue; }
    if (op.k === "unclip") { if (depth) { ctx.restore(); depth--; } continue; }
    if (op.y1 < y0 - 1 || op.y0 > y1 + 1) continue;
    draw(ctx, op);
  }
  while (depth--) ctx.restore();
  ctx.restore();
}

function path(ctx, b, r) {
  const [tl, tr, br, bl] = r.map((v) => Math.min(v, b.w / 2, b.h / 2));
  ctx.beginPath();
  ctx.moveTo(b.x + tl, b.y);
  ctx.lineTo(b.x + b.w - tr, b.y); if (tr) ctx.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + tr, tr);
  ctx.lineTo(b.x + b.w, b.y + b.h - br); if (br) ctx.arcTo(b.x + b.w, b.y + b.h, b.x + b.w - br, b.y + b.h, br);
  ctx.lineTo(b.x + bl, b.y + b.h); if (bl) ctx.arcTo(b.x, b.y + b.h, b.x, b.y + b.h - bl, bl);
  ctx.lineTo(b.x, b.y + tl); if (tl) ctx.arcTo(b.x, b.y, b.x + tl, b.y, tl);
  ctx.closePath();
}

function draw(ctx, op) {
  switch (op.k) {
    case "fill":
      ctx.fillStyle = op.color;
      if (op.rad.some(Boolean)) { path(ctx, op.b, op.rad); ctx.fill(); } else ctx.fillRect(op.b.x, op.b.y, op.b.w, op.b.h);
      break;
    case "stroke":
      ctx.save();
      ctx.strokeStyle = op.color; ctx.lineWidth = op.lw;
      if (op.dash) ctx.setLineDash([op.lw * 3, op.lw * 2.5]);
      path(ctx, { x: op.b.x + op.lw / 2, y: op.b.y + op.lw / 2, w: op.b.w - op.lw, h: op.b.h - op.lw }, op.rad.map((v) => Math.max(0, v - op.lw / 2)));
      ctx.stroke();
      ctx.restore();
      break;
    case "line":
      if (!op.dash) { ctx.fillStyle = op.color; ctx.fillRect(op.r.x, op.r.y, op.r.w, op.r.h); break; }
      ctx.save();
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.horiz ? op.r.h : op.r.w;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      if (op.horiz) { ctx.moveTo(op.r.x, op.r.y + op.r.h / 2); ctx.lineTo(op.r.x + op.r.w, op.r.y + op.r.h / 2); }
      else { ctx.moveTo(op.r.x + op.r.w / 2, op.r.y); ctx.lineTo(op.r.x + op.r.w / 2, op.r.y + op.r.h); }
      ctx.stroke();
      ctx.restore();
      break;
    case "text": {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.textBaseline = "alphabetic";
      ctx.direction = op.rtl ? "rtl" : "ltr";
      ctx.textAlign = op.rtl ? "right" : "left";
      if ("letterSpacing" in ctx) ctx.letterSpacing = op.spacing ? op.spacing + "px" : "0px";
      // the canvas may set a word a hair wider than the page did: squeeze it back into its place
      const w = ctx.measureText(op.s).width;
      if (op.w > 0 && w > op.w * 1.015) {
        ctx.save();
        ctx.translate(op.x, op.y);
        ctx.scale(op.w / w, 1);
        ctx.fillText(op.s, 0, 0);
        ctx.restore();
      } else ctx.fillText(op.s, op.x, op.y);
      break;
    }
    case "img": {
      const { el, b } = op, iw = el.naturalWidth, ih = el.naturalHeight;
      let w = b.w, h = b.h, x = b.x, y = b.y;
      if (op.fit === "contain" || op.fit === "scale-down") { const k = Math.min(b.w / iw, b.h / ih); w = iw * k; h = ih * k; x += (b.w - w) / 2; y += (b.h - h) / 2; }
      try { ctx.drawImage(el, x, y, w, h); } catch (e) { /* a picture that cannot be drawn is left out */ }
      break;
    }
    case "svg": svgDraw(ctx, op); break;
  }
}

// line icons: drawn from their shapes (no picture of the SVG, so nothing can block the canvas)
function svgDraw(ctx, { el, b, color }) {
  const vb = (el.getAttribute("viewBox") || "0 0 24 24").split(/[\s,]+/).map(Number);
  const sw = parseFloat(el.getAttribute("stroke-width")) || 2;
  const stroke = el.getAttribute("stroke"), fill = el.getAttribute("fill");
  const col = (v) => (!v || v === "none" ? null : v === "currentColor" ? color : v);
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.scale(b.w / vb[2], b.h / vb[3]);
  ctx.translate(-vb[0], -vb[1]);
  ctx.lineWidth = sw;
  ctx.lineCap = el.getAttribute("stroke-linecap") || "round";
  ctx.lineJoin = el.getAttribute("stroke-linejoin") || "round";
  for (const c of Array.from(el.querySelectorAll("path, circle, rect, line, polyline, polygon, ellipse"))) {
    const A = (k) => parseFloat(c.getAttribute(k)) || 0;
    let d = "";
    switch (c.tagName.toLowerCase()) {
      case "path": d = c.getAttribute("d") || ""; break;
      case "circle": { const cx = A("cx"), cy = A("cy"), r = A("r"); d = `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`; break; }
      case "ellipse": { const cx = A("cx"), cy = A("cy"), rx = A("rx"), ry = A("ry"); d = `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`; break; }
      case "rect": { const x = A("x"), y = A("y"), w = A("width"), h = A("height"), r = Math.min(A("rx") || A("ry"), w / 2, h / 2); d = r ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`; break; }
      case "line": d = `M${A("x1")} ${A("y1")}L${A("x2")} ${A("y2")}`; break;
      case "polyline": case "polygon": d = "M" + (c.getAttribute("points") || "").trim() + (c.tagName.toLowerCase() === "polygon" ? "Z" : ""); break;
    }
    if (!d) continue;
    const p = new Path2D(d);
    const f = col(c.getAttribute("fill") || fill), s = col(c.getAttribute("stroke") || stroke);
    if (f) { ctx.fillStyle = f; ctx.fill(p); }
    if (s) { ctx.strokeStyle = s; ctx.stroke(p); }
  }
  ctx.restore();
}

// ---------- 5. pack the pages into a PDF ----------
function jpeg(canvas, q) {
  return new Promise((ok, bad) => {
    const fromUrl = () => { try { const s = atob(canvas.toDataURL("image/jpeg", q).split(",")[1]); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); ok(u); } catch (e) { bad(e); } };
    if (!canvas.toBlob) return fromUrl();
    canvas.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(new Uint8Array(a)), bad) : fromUrl()), "image/jpeg", q);
  });
}
// PDF text strings in UTF-16 so Kurdish and Arabic titles survive
const pdfText = (s) => "<FEFF" + Array.from(String(s), (ch) => { const c = ch.codePointAt(0); if (c < 0x10000) return c.toString(16).padStart(4, "0"); const v = c - 0x10000; return (0xd800 + (v >> 10)).toString(16) + (0xdc00 + (v & 0x3ff)).toString(16); }).join("").toUpperCase() + ">";

function buildPdf(pages, title) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let len = 0;
  const put = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n${body}\nendobj\n`); };
  const d = new Date(), p2 = (v) => String(v).padStart(2, "0");
  const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
  put("%PDF-1.4\n");
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + 3 * i} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  obj(3, `<< /Title ${pdfText(title)} /Producer (Road Costing) /CreationDate (D:${stamp}) >>`);
  pages.forEach((p, i) => {
    const n = 4 + 3 * i, draw = `q 595.28 0 0 841.89 0 0 cm /Im${i} Do Q`;
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im${i} ${n + 2} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${n + 1} 0 R >>`);
    obj(n + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    offs[n + 2] = len;
    put(`${n + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);
    put(p.bytes);
    put("\nendstream\nendobj\n");
  });
  const size = 4 + 3 * pages.length, xref = len;
  let x = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let k = 1; k < size; k++) x += String(offs[k]).padStart(10, "0") + " 00000 n \n";
  put(x + `trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}
