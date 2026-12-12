// Projects list.
import { t } from "../i18n.js";
import * as store from "../store.js";
import * as C from "../calc.js";
import { pageHead, btn, empty, icon, progress, seg, filters } from "../ui.js";
import { esc, compact, money, pct, norm, fmtDate } from "../util.js";
import { projectForm, projStatus, govLabel } from "../parts.js";

export default {
  title: () => t("projects"),
  render(ctx) {
    const s = ctx.s, f = s.f || "active", q = norm(s.q);
    let list = store.list("projects").map((p) => ({ p, st: C.projectStats(p) }));
    const counts = { active: list.filter((x) => C.isActive(x.p)).length, finished: list.filter((x) => !C.isActive(x.p)).length, all: list.length };
    if (f === "active") list = list.filter((x) => C.isActive(x.p));
    if (f === "finished") list = list.filter((x) => !C.isActive(x.p));
    if (q) list = list.filter((x) => norm([x.p.name, x.p.client, x.p.loc, x.p.contractNo, govLabel(x.p.gov)].join(" ")).includes(q));
    list.sort((a, b) => (C.isActive(b.p) - C.isActive(a.p)) || (b.p.createdAt || 0) - (a.p.createdAt || 0));

    const cards = list.map(({ p, st }) => {
      const behind = st.timePct != null && st.workPct != null && st.timePct - st.workPct > 0.2;
      return `<a class="pcard" href="#/project/${p.id}">
        <div class="pcard-h"><div style="min-width:0"><h3>${esc(p.name)}</h3><div class="pcard-loc">${icon("pin")}<span>${esc([p.loc, govLabel(p.gov)].filter(Boolean).join(" · ") || t("noLocation"))}</span></div></div>${projStatus(p, st)}</div>
        ${p.client ? `<div class="muted" style="font-size:13px">${icon("supplier")} ${esc(p.client)}</div>` : ""}
        <div>
          <div class="pl"><span>${t("workDone")}</span><b>${st.workPct != null ? pct(st.workPct) : "—"}</b></div>
          ${progress(st.workPct || 0, behind ? "warn" : "good")}
          ${st.timePct != null ? `<div class="pl"><span>${t("timeUsed")}</span><b>${pct(st.timePct)}</b></div>${progress(st.timePct, "brand")}` : ""}
        </div>
        <div class="pcard-stats">
          <div><span>${t("contractValue")}</span><b data-tip="${money(st.contract.value, st.contract.cur)}">${compact(st.contract.value, st.contract.cur)}</b></div>
          <div><span>${t("costs")}</span><b data-tip="${money(st.costs.total)}">${compact(st.costs.total)}</b></div>
          <div><span>${t("profit")}</span><b class="${st.profit < 0 ? "v-bad" : "v-good"}" data-tip="${money(st.profit)}">${compact(st.profit)}</b></div>
        </div>
        <div class="muted" style="font-size:12.5px;display:flex;justify-content:space-between;gap:8px">
          <span>${p.deadline ? t("deadline") + ": <span dir='ltr'>" + fmtDate(p.deadline) + "</span>" : t("noDeadline")}</span>
          <span>${st.daysLeft != null && C.isActive(p) ? (st.daysLeft >= 0 ? t("daysLeft", { n: st.daysLeft }) : t("daysOver", { n: -st.daysLeft })) : ""}</span>
        </div>
      </a>`;
    }).join("");

    return pageHead(t("projects"), {
      sub: t("projectsSub"),
      actions: store.canEdit() ? btn(t("newProject"), { kind: "primary", icon: "plus", act: "add" }) : "",
    }) + `<div class="row" style="justify-content:space-between;margin-bottom:16px">${seg([["active", t("active") + " · " + counts.active], ["finished", t("finished") + " · " + counts.finished], ["all", t("all") + " · " + counts.all]], f, "f")}${filters([{ type: "search", k: "q", v: s.q, ph: t("searchProjects") }]).replace('class="filters"', 'class="filters" style="margin:0;flex:1;justify-content:flex-end"')}</div>`
      + (list.length ? `<div class="grid g-cards">${cards}</div>` : empty({ ic: "road", title: q ? t("noResults") : t("noProjectsYet"), text: q ? "" : t("startWithProject"), action: store.canEdit() && !q ? btn(t("newProject"), { kind: "primary", icon: "plus", act: "add" }) : "" }));
  },
  actions: {
    add: () => projectForm(),
    f: (d, ctx) => { ctx.s.f = d.v; ctx.rerender(); },
  },
};
