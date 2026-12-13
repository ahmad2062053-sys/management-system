// Makes the app icons and the iPhone/iPad launch screens from one design, and writes the
// home-screen tags into index.html and login.html (between <!--pwa:start--> and <!--pwa:end-->).
// Run after changing the logo:  node tools/make-icons.js   (needs Playwright + Chromium; Pillow to shrink the PNGs)
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "public", "icons");
const ASPHALT = "#15181e";

// the road mark from the app's logo (24-unit grid), drawn dark on the brand yellow
function mark(size, glyph) {
  const s = (size * glyph) / 20, o = size / 2 - 12 * s;
  return `<g transform="translate(${o} ${o}) scale(${s})" fill="none" stroke="${ASPHALT}" stroke-width="2.3" stroke-linecap="round">
    <path d="M4 22 9 2M20 22 15 2"/><path d="M12 3v3M12 10v3M12 17v3"/></g>`;
}
function iconSvg(size, { rounded = false, glyph = 0.56 } = {}) {
  const r = rounded ? size * 0.225 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc629"/><stop offset="1" stop-color="#f0a500"/></linearGradient></defs>
  <rect width="${size}" height="${size}" rx="${r}" fill="url(#g)"/>${mark(size, glyph)}</svg>`;
}

// [css width, css height, pixel ratio] in portrait
const DEVICES = [
  [320, 568, 2], [375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3], [428, 926, 3],
  [393, 852, 3], [430, 932, 3], [402, 874, 3], [440, 956, 3], [420, 912, 3],
  [768, 1024, 2], [744, 1133, 2], [810, 1080, 2], [820, 1180, 2], [834, 1112, 2], [834, 1194, 2], [834, 1210, 2], [1024, 1366, 2], [1032, 1376, 2],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (f.endsWith(".png")) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  async function png(file, w, h, html) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden">${html}</body></html>`);
    await page.screenshot({ path: path.join(OUT, file), omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
  }
  // app icons: full-bleed for iPhone (iOS rounds the corners) and Android/Chrome "maskable";
  // rounded for desktop and browser tabs
  await png("apple-touch-icon.png", 180, 180, iconSvg(180));
  for (const n of [192, 512]) {
    await png(`icon-${n}.png`, n, n, iconSvg(n, { rounded: true, glyph: 0.6 }));
    await png(`maskable-${n}.png`, n, n, iconSvg(n, { glyph: 0.5 }));
  }
  await png("favicon-32.png", 32, 32, iconSvg(32, { rounded: true, glyph: 0.66 }));
  fs.writeFileSync(path.join(ROOT, "public", "icon.svg"), iconSvg(512, { rounded: true, glyph: 0.6 }).replace(/\s+</g, "<").replace(/ width="512" height="512"/, ""));

  // launch screens: the icon on asphalt, portrait and landscape
  const tags = [];
  for (const [w, h, r] of DEVICES) {
    for (const land of [false, true]) {
      const W = (land ? h : w) * r, H = (land ? w : h) * r, logo = Math.round(Math.min(w, h) * 0.26 * r);
      const name = `splash-${W}x${H}.png`;
      await png(name, W, H, `<div style="width:100%;height:100%;background:${ASPHALT};display:grid;place-items:center">${iconSvg(logo, { rounded: true, glyph: 0.6 })}</div>`);
      tags.push(`<link rel="apple-touch-startup-image" href="/icons/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: ${land ? "landscape" : "portrait"})">`);
    }
  }
  await browser.close();
  try { require("child_process").execFileSync("python3", ["-I", path.join(__dirname, "compress-png.py"), OUT], { stdio: "inherit" }); }
  catch (e) { console.warn("PNG compression skipped (needs python3 + Pillow)"); }

  const head = [
    "<!--pwa:start-->",
    '<meta name="application-name" content="Road Costing">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-title" content="Road Costing">',
    // solid status bar: on iOS 26 anything drawn under a see-through status bar is blurred
    '<meta name="apple-mobile-web-app-status-bar-style" content="black">',
    '<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">',
    '<link rel="manifest" href="/manifest.webmanifest">',
    '<link rel="icon" href="/icon.svg" type="image/svg+xml">',
    '<link rel="icon" href="/icons/favicon-32.png" sizes="32x32" type="image/png">',
    '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">',
    ...tags,
    "<!--pwa:end-->",
  ].join("\n");
  for (const f of ["index.html", "login.html"]) {
    const p = path.join(ROOT, "public", f);
    const s = fs.readFileSync(p, "utf8");
    if (!s.includes("<!--pwa:start-->")) throw new Error(f + ": no <!--pwa:start--> marker");
    fs.writeFileSync(p, s.replace(/<!--pwa:start-->[\s\S]*?<!--pwa:end-->/, head));
  }
  console.log("icons:", fs.readdirSync(OUT).length, "files");
})();
