// Settings: company, signatures, money rules, labour rules, backup.
import { t, LANGS, lang } from "../i18n.js";
import * as store from "../store.js";
import { pageHead, btn, kv, openForm as baseForm, icon, confirmBox, toast, fail, photo, avatar } from "../ui.js";
import { esc, money, num } from "../util.js";
import { roleLabel } from "./users.js";
import { passwordDialog } from "../parts.js";
import * as pwa from "../pwa.js";
import { engineer } from "../print.js";

// company-wide settings are changed by administrators only
const openForm = (o) => baseForm(Object.assign({ editable: store.isAdmin() }, o));

const saveSettings = (vals) => store.put("settings", "main", Object.assign({}, store.get("settings", "main") || {}, vals));

function sec(title, text, body, act) {
  return `<div class="set-sec"><div><h3>${title}</h3><p>${text}</p></div><div>${body}${act && store.isAdmin() ? `<div class="mt">${btn(t("edit"), { icon: "edit", act, sm: true })}</div>` : ""}</div></div>`;
}

export default {
  title: () => t("settings"),
  render() {
    const s = store.settings(), me = store.meInfo();
    return pageHead(t("settings"), { sub: t("settingsSub") }) + `<div class="card"><div class="card-b" style="padding-top:4px;padding-bottom:4px">
      ${sec(t("company"), t("companyHelp"), `<div class="row" style="gap:16px;align-items:flex-start">${s.logoId ? `<div style="width:72px">${photo(s.logoId)}</div>` : ""}${kv([[t("companyName"), esc(s.company || "—")], [t("phone"), s.phone ? `<span dir="ltr">${esc(s.phone)}</span>` : ""], [t("address"), esc(s.address || "")]])}</div>`, "company")}
      ${sec(t("signatures"), t("signaturesHelp"), kv([[s.sigAT || t("preparedBy"), esc(s.sigA || engineer(s))], [s.sigBT || t("approvedBy"), esc(s.sigB || "—")], [t("preparedByEng"), esc(engineer(s))]]), "sigs")}
      ${sec(t("moneyRules"), t("moneyRulesHelp"), kv([[t("usdRate"), "1 USD = " + num(s.usdRate) + " " + t("iqd")], [t("defaultRetention"), num(s.retention, 2) + "%"], [t("defaultTax"), num(s.tax, 2) + "%"]]), "money")}
      ${sec(t("laborRules"), t("laborRulesHelp"), kv([[t("otStart"), num(s.otStart) + ":00"], [t("otDivisor"), t("otDivText", { d: num(s.otDiv) })]]), "labor")}
      ${sec(t("loadMode"), t("loadModeHelp"), `<div class="row">${[[false, "loadModeDaily"], [true, "loadModeTickets"]].map(([v, k]) => `<button type="button" class="btn${store.tickets() === v ? " btn-dark" : ""}" data-act="tickets" data-v="${v ? "1" : ""}"${store.isAdmin() ? "" : " disabled"}>${t(k)}</button>`).join("")}</div>`)}
      ${sec(t("languageTheme"), t("languageThemeHelp"), `<div class="row">${LANGS.map(([k, l]) => `<button class="btn${lang() === k ? " btn-dark" : ""}" data-act="lang" data-v="${k}">${l}</button>`).join("")}<span style="width:12px"></span><button class="btn" data-act="theme">${icon("moon")}<span>${t("toggleTheme")}</span></button></div>`)}
      ${sec(t("appSec"), t("appSecHelp"), `${pwa.standalone() ? `<div class="callout good">${icon("check")}<div>${t("appIsInstalled")}</div></div>` : `<div class="row">${btn(t("installApp"), { icon: "install", act: "install", sm: true, kind: "primary" })}</div>`}
        <div class="row mt">${btn(t("reloadApp"), { icon: "refresh", act: "reload", sm: true, kind: "ghost" })}</div><div class="hint mt">${t("offlineNote")}</div>`)}
      ${sec(t("backup"), t("backupHelp"), `<div class="row">${store.isAdmin() ? `<a class="btn" href="/api/export" download>${icon("download")}<span>${t("downloadBackup")}</span></a><label class="btn btn-ghost">${icon("upload")}<span>${t("restoreBackup")}</span><input type="file" accept="application/json,.json" hidden id="restore"></label>` : `<span class="muted">${icon("lock")} ${t("adminOnly")}</span>`}</div><div class="hint mt">${t("autoBackupNote")}</div>`)}
      ${sec(t("account"), t("accountHelp"), `<div class="row" style="gap:14px">${avatar(me.name || me.username, "lg")}<div><b>${esc(me.name || me.username)}</b><div class="muted"><span dir="ltr">@${esc(me.username)}</span> · ${roleLabel(me)}</div></div></div>
        <div class="row mt">${me.id && me.id !== "owner" && me.id !== "viewer" ? btn(t("changePassword"), { icon: "key", act: "password", sm: true }) : ""}${store.isAdmin() ? btn(t("manageUsers"), { icon: "shield", href: "#/users", sm: true }) + btn(t("activity"), { icon: "activity", href: "#/activity", sm: true, kind: "ghost" }) : ""}${btn(t("logout"), { icon: "logout", act: "logout", sm: true, kind: "ghost", cls: "btn-danger-text" })}</div>
        ${me.id === "owner" ? `<div class="hint mt">${t("ownerPasswordHelp")}</div>` : ""}`)}
      ${sec(t("about"), t("aboutHelp"), `<div class="muted">Road Costing · کارگەی جادە · v3.0</div><div class="hint mt">${t("fontsCredit")}</div>`)}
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
    tickets: async (d) => {
      if (!store.isAdmin() || store.tickets() === !!d.v) return;
      try { await saveSettings({ tickets: !!d.v }); toast(t("saved")); } catch (e) { fail(e); }
    },
    password: () => passwordDialog(),
    install: () => pwa.install(),
    reload: () => location.reload(),
    logout: () => store.logout(),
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
        { k: "engineer", label: t("engineerName"), ph: t("defEngineer"), span: 2 },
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
