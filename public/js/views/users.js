// Users & roles (administrators only): who can sign in, and what each person may do.
import { t } from "../i18n.js";
import * as store from "../store.js";
import { pageHead, btn, card, icon, openForm, avatar, badge, table, toast, empty } from "../ui.js";
import { esc, fmtWhen } from "../util.js";

export const ROLES = ["admin", "editor", "viewer"];
const ROLE_TONE = { admin: "brand", editor: "info", viewer: "" };

// "Owner" for the account set in Railway, otherwise the role's name
export function roleLabel(u) {
  if (!u) return "";
  if (u.owner || u.id === "owner") return t("roleOwner");
  if (u.shared || u.id === "viewer") return t("role_viewer");
  return t("role_" + (u.role || "viewer"));
}
export const roleBadge = (role, owner) => badge(owner ? t("roleOwner") : t("role_" + role), owner ? "brand" : ROLE_TONE[role]);

let cache = { data: null, busy: false, err: "" };
async function load(ctx) {
  if (cache.busy) return;
  cache.busy = true;
  try { cache.data = await store.call("GET", "/api/users"); cache.err = ""; }
  catch (e) { cache.err = e.message || String(e); }
  cache.busy = false;
  ctx && ctx.rerender();
}

function roleOpts(self) {
  return ROLES.map((r) => [r, t("role_" + r), t("role_" + r + "Sub"), self]);
}

function userForm(u, ctx) {
  const me = store.meInfo();
  const isNew = !u;
  const self = !isNew && u.id === me.id;
  const fields = [
    { k: "name", label: t("fullName"), req: true },
    { k: "username", label: t("username"), req: true, ltr: true, hint: t("usernameHint"), max: 32 },
    { k: "password", label: isNew ? t("password") : t("newPassword"), type: "password", req: isNew, min: 6, span: 2, hint: isNew ? t("passwordHint") : t("newPasswordHint") },
    { k: "role", label: t("role"), type: "radio", req: true, span: 2, opts: roleOpts(self) },
  ];
  if (!isNew && !self) fields.push({ k: "active", label: t("activeAccount"), type: "check", span: 2, hint: t("activeAccountHint") });
  openForm({
    title: isNew ? t("addUser") : t("editUser"),
    value: isNew ? { role: "editor", active: true } : Object.assign({}, u, { password: "" }),
    fields,
    editable: true,
    note: self ? t("editSelfNote") : "",
    onSubmit: async (v) => {
      const body = { name: v.name, username: String(v.username).toLowerCase(), role: v.role };
      if (v.password) body.password = v.password;
      if (isNew) await store.call("POST", "/api/users", Object.assign(body, { active: true }));
      else {
        if (!self) body.active = !!v.active;
        else delete body.role;
        await store.call("PATCH", "/api/users/" + encodeURIComponent(u.id), body);
      }
      await load(ctx);
    },
    onDelete: isNew || self ? null : async () => {
      await store.call("DELETE", "/api/users/" + encodeURIComponent(u.id));
      await load(ctx);
    },
  });
}

function rolesCard() {
  const lines = (r) => t("role_" + r + "Can").split("|").map((x) => `<li>${esc(x)}</li>`).join("");
  return card(t("rolesTitle"), `<div class="role-cards">${ROLES.map((r) => `<div class="role-card">${roleBadge(r)}<ul>${lines(r)}</ul></div>`).join("")}</div>`, { sub: t("rolesSub") });
}

export default {
  admin: true,
  title: () => t("users"),
  nav: () => "users",
  render(ctx) {
    if (!cache.data && !cache.err) { load(ctx); return pageHead(t("users"), { sub: t("usersSub") }) + `<div class="loading" style="min-height:30vh"><div class="spinner"></div></div>`; }
    const head = pageHead(t("users"), { sub: t("usersSub"), actions: btn(t("refresh"), { icon: "refresh", act: "reload", kind: "ghost" }) + btn(t("addUser"), { kind: "primary", icon: "userPlus", act: "addUser" }) });
    if (cache.err) return head + `<div class="callout">${icon("alert")}<div>${esc(cache.err)}</div></div>`;
    const d = cache.data, me = store.meInfo();
    const rows = [];
    rows.push({ id: "", kind: "owner", name: d.owner.name || t("roleOwner"), username: d.owner.username, role: "admin", owner: true, active: d.owner.configured });
    if (d.sharedViewer) rows.push({ id: "", kind: "shared", name: t("sharedViewer"), username: "viewer", role: "viewer", active: true });
    d.users.forEach((u) => rows.push(Object.assign({ kind: "user" }, u)));
    const you = (u) => (u.kind === "owner" ? me.id === "owner" : u.kind === "shared" ? me.id === "viewer" : u.id === me.id) ? ` <span class="badge">${t("you")}</span>` : "";
    const tbl = table({
      rows, act: "editUser",
      cols: [
        { label: t("user"), get: (u) => `<div class="cell-u">${avatar(u.name)}<div class="cell-2"><span class="t-main">${esc(u.name)}${you(u)}</span><span class="t-sub" dir="ltr">@${esc(u.username)}</span></div></div>` },
        { label: t("role"), get: (u) => roleBadge(u.role, u.owner) },
        { label: t("status"), get: (u) => u.kind === "owner" && !u.active ? `<span class="status s-warn">${icon("alert")}<span>${t("ownerNotSet")}</span></span>` : u.active ? `<span class="status s-good">${icon("ok")}<span>${t("active")}</span></span>` : `<span class="status s-bad">${icon("lock")}<span>${t("disabled")}</span></span>` },
        { label: t("lastSignIn"), get: (u) => u.kind === "user" ? (u.lastLogin ? fmtWhen(u.lastLogin) : `<span class="muted">${t("never")}</span>`) : `<span class="muted">—</span>` },
        { label: t("passwordWhere"), get: (u) => u.kind === "owner" ? `<span class="muted">Railway · <span dir="ltr">ADMIN_PASSWORD</span></span>` : u.kind === "shared" ? `<span class="muted">Railway · <span dir="ltr">VIEW_PASSWORD</span></span>` : `<span class="muted">${t("passwordInApp")}</span>` },
        { label: "", cls: "acts", get: (u) => u.kind === "user" ? `<span class="btn btn-ghost btn-sm btn-icon" aria-hidden="true">${icon("edit")}</span>` : "" },
      ],
    });
    const intro = d.users.length ? "" : `<div class="callout info">${icon("users")}<div>${t("usersEmptyHelp")}</div></div>`;
    return head + intro + card(t("accounts"), tbl, { flush: true, sub: t("nPeople", { n: rows.length }) }) + `<div class="mt2">${rolesCard()}</div>`;
  },
  actions: {
    addUser: (d, ctx) => userForm(null, ctx),
    editUser: (d, ctx, el) => {
      const id = d.id;
      if (!id) { toast(t("ownerEditHelp"), "good"); return; }
      const u = cache.data && cache.data.users.find((x) => x.id === id);
      if (u) userForm(u, ctx);
    },
    reload: (d, ctx) => { cache.data = null; cache.err = ""; ctx.rerender(); },
  },
};
export const resetUsersCache = () => { cache = { data: null, busy: false, err: "" }; };
