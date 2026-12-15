// Fixed option lists (values are stored in English; labels are translated).
import { t } from "./i18n.js";
import { num, tonnes } from "./util.js";

// Materials carried by trucks. The first four are the original app's values.
export const MATERIALS = [
  ["Sub-base", "matSubbase"], ["Stabilizer", "matStab"], ["Binder", "matBinder"], ["Prime/Tack", "matPrime"],
  ["Base course", "matBase"], ["Wearing course", "matWearing"], ["Asphalt", "matAsphalt"], ["Bitumen", "matBitumen"],
  ["Aggregate", "matAggregate"], ["Sand", "matSand"], ["Soil / fill", "matSoil"], ["Water", "matWater"], ["Concrete", "matConcrete"],
];
export const matLabel = (v) => { const m = MATERIALS.find((x) => x[0] === v); return m ? t(m[1]) : v || "—"; };
export const matOpts = () => MATERIALS.map(([v, k]) => [v, t(k)]);

export const LOAD_UNITS = [["tonne", "u_tonne"], ["meter", "u_meter"]];
export const loadUnitOpts = () => LOAD_UNITS.map(([v, k]) => [v, t(k)]);
export const loadUnit = (u) => t(u === "meter" ? "u_meterShort" : "u_tonneShort");

export const UNITS = ["m2", "m3", "m", "km", "tonne", "l", "no", "ls", "day", "hour", "trip"];
export const unitLabel = (u) => (u ? t("unit_" + u) : "");
export const unitOpts = () => UNITS.map((u) => [u, t("unit_" + u)]);
export const PROJECT_UNITS = ["m2", "tonne", "m3", "m", "km", "ls"];
export const projectUnitOpts = () => PROJECT_UNITS.map((u) => [u, t("unit_" + u)]);

export const EXP_CATS = ["materials", "fuel", "equipRent", "maintenance", "labor", "subcontract", "transport", "food", "fees", "office", "other"];
export const catLabel = (c) => t("cat_" + c);
export const catOpts = () => EXP_CATS.map((c) => [c, t("cat_" + c)]);
export const costLabel = (k) => (k === "haul" || k === "labor" || k === "equip" ? t("cost_" + k) : t("cat_" + k));
export const CAT_ICON = { materials: "box", fuel: "fuel", equipRent: "equipment", maintenance: "settings", labor: "users", subcontract: "hat", transport: "truck", food: "meal", fees: "invoice", office: "supplier", other: "more", haul: "truck", equip: "equipment" };

export const EQ_TYPES = ["paver", "roller", "grader", "loader", "excavator", "bobcat", "dumpTruck", "waterTanker", "bitumenSprayer", "milling", "compactor", "generator", "pickup", "other"];
export const eqTypeOpts = () => EQ_TYPES.map((x) => [x, t("eq_" + x)]);
export const RATE_TYPES = ["hour", "day", "month", "trip"];
export const rateTypeOpts = () => RATE_TYPES.map((x) => [x, t("per_" + x)]);

export const INV_STATUS = ["draft", "submitted", "approved", "paid"];
export const invStatusOpts = () => INV_STATUS.map((x) => [x, t("st_" + x)]);
export const INV_TONE = { draft: "", submitted: "info", approved: "warn", paid: "good" };

export const PAY_METHODS = ["cash", "cheque", "transfer"];
export const payMethodOpts = () => PAY_METHODS.map((x) => [x, t("pm_" + x)]);

export const SUP_KINDS = ["bitumen", "aggregate", "fuel", "equipment", "subcontractor", "parts", "other"];
export const supKindOpts = () => SUP_KINDS.map((x) => [x, t("sk_" + x)]);

export const MEALS = ["breakfast", "lunch", "dinner"];
export const mealOpts = () => MEALS.map((x) => [x, t("meal_" + x)]);
// what an expense is called on screen: meals are named in the reader's language
const TK_UNIT = { tonne: "u_tonneShort", barrel: "u_barrel", l: "litreShort" };
export const tankQty = (e) => (e.qty ? (e.unit === "tonne" ? tonnes(e.qty) : num(e.qty, 2)) + " " + t(TK_UNIT[e.unit] || "litreShort") : "");
export const expDesc = (e) => (e.meal ? t("meal_" + e.meal)
  : e.tk ? [t("tk_" + e.tk) + (e.work ? ": " + e.work : ""), tankQty(e), e.source || e.mechanic || ""].filter(Boolean).join(" · ")
  : e.desc || "");

// Cost groups for "costs by project" (fixed order = fixed colours)
export const COST_GROUPS = [["haul", "--series-1"], ["labor", "--series-2"], ["equip", "--series-3"], ["materials", "--series-4"], ["fuel", "--series-5"], ["food", "--series-6"], ["other", "--series-7"]];
export const costGroup = (k) => (k === "equipRent" ? "equip" : ["haul", "labor", "equip", "materials", "fuel", "food"].includes(k) ? k : "other");

export const STAFF_PAY = ["salary", "advance", "bonus", "deduction"];
export const staffPayOpts = () => STAFF_PAY.map((x) => [x, t("sp_" + x)]);

export const SHARES = [[1, "shareFull"], [0.75, "share34"], [0.5, "shareHalf"], [0.25, "share14"]];

// Typical items of an Iraqi road contract, used by "add standard items" on the BOQ.
export const BOQ_TEMPLATE = [
  ["1", "boq_clearing", "m2"], ["2", "boq_excavation", "m3"], ["3", "boq_embankment", "m3"], ["4", "boq_subgrade", "m2"],
  ["5", "boq_subbase", "m3"], ["6", "boq_basecourse", "m3"], ["7", "boq_prime", "m2"], ["8", "boq_binder", "m2"],
  ["9", "boq_tack", "m2"], ["10", "boq_wearing", "m2"], ["11", "boq_curb", "m"], ["12", "boq_marking", "m2"],
  ["13", "boq_signs", "no"], ["14", "boq_culvert", "m"],
];
