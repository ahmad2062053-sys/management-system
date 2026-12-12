// Languages: Kurdish (Sorani, RTL), Arabic (RTL), English (LTR).
import DICT from "./dict.js";

const IDX = { ku: 0, ar: 1, en: 2 };
let L = "ku";
try { L = localStorage.getItem("rc.lang") || "ku"; } catch (e) {}
if (!(L in IDX)) L = "ku";

export const LANGS = [["ku", "کوردی"], ["ar", "العربية"], ["en", "English"]];
export const lang = () => L;
export const dir = () => (L === "en" ? "ltr" : "rtl");

export function applyLang() {
  const h = document.documentElement;
  h.lang = L === "ku" ? "ckb" : L;
  h.dir = dir();
}
export function setLang(l) {
  if (!(l in IDX)) return;
  L = l;
  try { localStorage.setItem("rc.lang", l); } catch (e) {}
  applyLang();
}
// t("key") or t("key", {n: 5}) -> replaces {n}
export function t(k, vars) {
  const e = DICT[k];
  let s = e ? e[IDX[L]] || e[2] : k;
  if (vars) for (const v in vars) s = s.split("{" + v + "}").join(vars[v]);
  return s;
}
