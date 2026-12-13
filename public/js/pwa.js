// The installed app: service worker and updates, "Install app" for iPhone/iPad, Android and PC,
// and the window/status-bar colour.
import { t } from "./i18n.js";
import { icon, modal, toast } from "./ui.js";

const ua = navigator.userAgent || "";
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isIPad = /iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isMacSafari = !isIOS && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|Firefox|OPR\//.test(ua);
const MODES = ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"];
export const standalone = () => navigator.standalone === true || MODES.some((m) => matchMedia(`(display-mode: ${m})`).matches);
document.documentElement.classList.toggle("standalone", standalone());

// Chrome and Edge (PC, Android) offer their own install dialog: keep it for our button
let deferred = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; hintSoon(); });
window.addEventListener("appinstalled", () => { deferred = null; closeHint(); toast(t("appInstalled")); });

export async function install() {
  closeHint(true);
  if (deferred) {
    const d = deferred;
    deferred = null;
    try { d.prompt(); await d.userChoice; } catch (e) { guide(); }
    return;
  }
  guide();
}

function guide() {
  const steps = isIOS
    ? [["iosShare", t(isIPad ? "insIos1Pad" : "insIos1")], ["plusSq", t("insIos2")], ["check", t("insIos3")]]
    : isMacSafari ? [["iosShare", t("insMac1")], ["check", t("insMac2")]]
    : [["dots", t("insPc1")], ["install", t("insPc2")]];
  modal({
    title: t("installApp"), cls: "small",
    body: `<div class="ins">
      <div class="ins-app"><img src="/icons/apple-touch-icon.png" alt="" width="60" height="60"><div><b>Road Costing</b><span>${t(isIOS ? "insWhy" : "insWhyPc")}</span></div></div>
      <ol class="ins-steps">${steps.map(([ic, s], i) => `<li><span class="ins-n">${i + 1}</span><div>${s}</div><span class="ins-ic">${icon(ic)}</span></li>`).join("")}</ol>
      ${isIOS ? `<p class="hint">${t("insIosNote")}</p>` : ""}
    </div>`,
  });
}

// one gentle hint per device, on phones and where the browser can install
const HINT = "rc.installHint";
let hintEl = null, hintTimer = 0;
function hintSoon() {
  if (standalone() || hintEl) return;
  try { if (localStorage.getItem(HINT)) return; } catch (e) { return; }
  clearTimeout(hintTimer);
  hintTimer = setTimeout(showHint, 2500);
}
export function maybeHint() { if (isIOS) hintSoon(); }
function showHint() {
  if (hintEl || !document.querySelector(".shell") || document.querySelector("#modals .modal-bg")) return;
  hintEl = document.createElement("div");
  hintEl.className = "ins-hint";
  hintEl.setAttribute("role", "dialog");
  hintEl.innerHTML = `<img src="/icons/apple-touch-icon.png" alt="" width="44" height="44"><div class="ins-hint-b"><b>${t("installApp")}</b><span>${t(isIOS ? "insHintIos" : "insHint")}</span></div>
    <button type="button" class="btn btn-primary btn-sm" data-ins="go">${t(isIOS ? "howTo" : "install")}</button>
    <button type="button" class="btn btn-icon btn-ghost btn-sm" data-ins="x" aria-label="${t("close")}">${icon("x")}</button>`;
  hintEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ins]");
    if (!b) return;
    if (b.dataset.ins === "go") install(); else closeHint(true);
  });
  document.body.appendChild(hintEl);
  requestAnimationFrame(() => hintEl && hintEl.classList.add("open"));
}
function closeHint(remember) {
  clearTimeout(hintTimer);
  if (remember) { try { localStorage.setItem(HINT, "1"); } catch (e) {} }
  if (hintEl) { hintEl.remove(); hintEl = null; }
}

// ---------- service worker & updates ----------
// A new version is installed in the background after each deploy. The app reloads into it the next
// time it comes back to the screen (never in the middle of a form), or right away with the Update button.
let updateWaiting = false;
const safeToReload = () => !document.querySelector("#modals .modal-bg") && !document.body.classList.contains("previewing");
export function registerSW() {
  if (!("serviceWorker" in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("/sw.js").then((reg) => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!had || updateWaiting) return;
    updateWaiting = true;
    if (document.visibilityState === "visible") showUpdate();
  });
  document.addEventListener("visibilitychange", () => {
    if (updateWaiting && document.visibilityState === "visible") { if (safeToReload()) location.reload(); else showUpdate(); }
  });
}
function showUpdate() {
  if (document.querySelector(".upd")) return;
  const el = document.createElement("div");
  el.className = "upd";
  el.setAttribute("role", "status");
  el.innerHTML = `${icon("refresh")}<span>${t("updateReady")}</span><button type="button" class="btn btn-primary btn-sm">${t("updateNow")}</button>`;
  el.querySelector("button").onclick = () => location.reload();
  document.body.appendChild(el);
}

// ---------- window colour ----------
// Phones: the status bar sits on the dark app header. PC app window: the title bar matches the page.
const narrow = matchMedia("(max-width: 900px)");
export function paintThemeColor() {
  const m = document.querySelector('meta[name="theme-color"]');
  if (!m) return;
  const css = getComputedStyle(document.documentElement);
  m.content = (narrow.matches ? css.getPropertyValue("--asphalt") : css.getPropertyValue("--bg")).trim() || "#15181e";
}
narrow.addEventListener("change", paintThemeColor);
