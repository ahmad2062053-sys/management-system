// Settings: company, signatures, money rules, labour rules, backup.
import { t, LANGS, lang } from "../i18n.js";
import * as store from "../store.js";
import { pageHead, btn, kv, openForm, icon, confirmBox, toast, fail, photo } from "../ui.js";
import { esc, money, num } from "../util.js";

const saveSettings = (vals) => store.put("settings", "main", Object.assign({}, store.get("settings", "main") || {}, vals));

function sec(title, text, body, act) {
  return `<div class="set-sec"><div><h3>${title}</h3><p>${text}</p></div><div>${body}${act && store.canEdit() ? `<div class="mt">${btn(t("edit"), { icon: "edit", act, sm: true })}</div>` : ""}</div></div>`;
}

export default {
  title: () => t("settings"),
  render() {
    const s = store.settings(), me = store.meInfo();
    return pageHead(t("settings"), { sub: t("settingsSub") }) + `<div class="card"><div class="card-b" style="padding-top:4px;padding-bottom:4px">
      ${sec(t("company"), t("companyHelp"), `<div class="row" style="gap:16px;align-items:flex-start">${s.logoId ? `<div style="width:72px">${photo(s.logoId)}</div>` : ""}${kv([[t("companyName"), esc(s.company || "—")], [t("phone"), s.phone ? `<span dir="ltr">${esc(s.phone)}</span>` : ""], [t("address"), esc(s.address || "")]])}</div>`, "company")}
      ${sec(t("signatures"), t("signaturesHelp"), kv([[s.sigAT || t("preparedBy"), esc(s.sigA || "—")], [s.sigBT || t("approvedBy"), esc(s.sigB || "—")]]), "sigs")}
      ${sec(t("moneyRules"), t("moneyRulesHelp"), kv([[t("usdRate"), "1 USD = " + num(s.usdRate) + " " + t("iqd")], [t("defaultRetention"), num(s.retention, 2) + "%"], [t("defaultTax"), num(s.tax, 2) + "%"]]), "money")}
      ${sec(t("laborRules"), t("laborRulesHelp"), kv([[t("otStart"), num(s.otStart) + ":00"], [t("otDivisor"), t("otDivText", { d: num(s.otDiv) })]]), "labor")}
      ${sec(t("languageTheme"), t("languageThemeHelp"), `<div class="row">${LANGS.map(([k, l]) => `<button class="btn${lang() === k ? " btn-dark" : ""}" data-act="lang" data-v="${k}">${l}</button>`).join("")}<span style="width:12px"></span><button class="btn" data-act="theme">${icon("moon")}<span>${t("toggleTheme")}</span></button></div>`)}
      ${sec(t("backup"), t("backupHelp"), `<div class="row">${me.canEdit ? `<a class="btn" href="/api/export">${icon("download")}<span>${t("downloadBackup")}</span></a><label class="btn btn-ghost">${icon("upload")}<span>${t("restoreBackup")}</span><input type="file" accept="application/json,.json" hidden id="restore"></label>` : `<span class="muted">${t("adminOnly")}</span>`}</div><div class="hint mt">${t("autoBackupNote")}</div>`)}
      ${sec(t("account"), t("accountHelp"), kv([[t("signedInAs"), t(me.canEdit ? "roleAdmin" : "roleViewer")], [t("viewAccess"), me.viewNeedsLogin ? t("viewNeedsPassword") : t("viewOpen")]]) + `<div class="hint mt">${t("passwordsHelp")}</div><div class="mt">${me.canEdit ? `<a class="btn btn-ghost btn-sm" href="/api/logout">${icon("logout")}<span>${t("logout")}</span></a>` : `<a class="btn btn-primary btn-sm" href="/login">${icon("login")}<span>${t("login")}</span></a>`}</div>`)}
      ${sec(t("about"), t("aboutHelp"), `<div class="muted">Road Costing · کارگەی جادە · v2.0</div>`)}
    </div></div>`;
  },
  mount(root) {
    const f = root.querySelector("#restore");
    if (!f) return;
    f.addEventListener("change", async () => {
      const file = f.files[0];
      if (!file) return;
      let obj;
      try { obj = JSON.parse(await file.text()); } catch (e) { toast(t("badBackupFile"), "bad"); return; }
      if (!obj || typeof obj.projects !== "object") { toast(t("badBackupFile"), "bad"); return; }
      const n = Object.keys(obj.projects || {}).length;
      if (!(await confirmBox(t("restoreConfirm", { n }), { ok: t("restoreBackup") }))) { f.value = ""; return; }
      try { await store.importBackup(obj); toast(t("restored")); } catch (e) { fail(e); }
      f.value = "";
    });
  },
  actions: {
    company: () => openForm({
      title: t("company"), value: store.settings(),
      fields: [
        { k: "company", label: t("companyName"), req: true, span: 2 },
        { k: "phone", label: t("phone"), ltr: true },
        { k: "address", label: t("address") },
        { k: "logoId", label: t("logo"), type: "photo", span: 2 },
      ],
      onSubmit: saveSettings,
    }),
    sigs: () => openForm({
      title: t("signatures"), value: store.settings(),
      fields: [
        { k: "sigAT", label: t("sigTitle1"), ph: t("preparedBy") },
        { k: "sigA", label: t("sigName1") },
        { k: "sigBT", label: t("sigTitle2"), ph: t("approvedBy") },
        { k: "sigB", label: t("sigName2") },
      ],
      onSubmit: saveSettings,
    }),
    money: () => openForm({
      title: t("moneyRules"), value: store.settings(),
      fields: [
        { k: "usdRate", label: t("usdRate"), type: "money", req: true, hint: t("usdRateHint") },
        { k: "retention", label: t("defaultRetention"), type: "pct" },
        { k: "tax", label: t("defaultTax"), type: "pct", hint: t("taxHint") },
      ],
      onSubmit: saveSettings,
    }),
    labor: () => openForm({
      title: t("laborRules"), value: store.settings(),
      fields: [
        { k: "otStart", label: t("otStart"), type: "int", req: true, hint: t("otStartHint") },
        { k: "otDiv", label: t("otDivisor"), type: "int", req: true, hint: t("otDivHint") },
      ],
      onSubmit: saveSettings,
    }),
  },
};
