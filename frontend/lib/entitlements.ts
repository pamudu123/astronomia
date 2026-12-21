/**
 * What a visitor may use. The one website place for that check (docs/18, section 6).
 *
 * Only single reports are sold, so what is paid is always one report. On a hadahan or porondam
 * result the page asks the backend which features this account has on that report
 * (POST /v1/reports/access, backend/app/tiers). The AI route (app/api/explain) asks the same
 * thing before it writes a chapter, so nothing paid can be reached by calling it directly.
 *
 * While the server's paid reports switch is off, the backend gives every feature to everyone.
 */
import type { components } from "./api-types";

export type Feature = components["schemas"]["AccessOut"]["features"][number];
export type Access = components["schemas"]["AccessOut"];

const FEATURES: ReadonlySet<Feature> = new Set([
  "ai_reading", "ai_explain", "full_detail", "full_pdf", "wedding_dates", "personal_year",
]);

/** Only an explicit false opens paid features on a shared report. */
export function readPaidSwitch(value: unknown): boolean {
  const on = (value as { paid_reports?: unknown } | null)?.paid_reports;
  if (typeof on !== "boolean") throw new Error("Missing paid reports setting");
  return on;
}

/** Browser and AI must agree even when a successful HTTP reply is incomplete. */
export function readAccess(value: unknown): Access {
  const on = readPaidSwitch(value);
  const access = value as Access;
  const { paid, features, account, price, checkout, order_id: order } = access;
  if (
    typeof paid !== "boolean" ||
    !Array.isArray(features) || !features.every(feature => FEATURES.has(feature)) ||
    (on && !paid && features.length > 0) ||
    !(account === "guest" || account === "google" || (!paid && account === null)) ||
    (order != null && (!paid || typeof order !== "string")) ||
    !price || !Number.isSafeInteger(price.amount) || price.amount < 0 ||
    !(price.currency === "LKR" || price.currency === "USD") ||
    (checkout != null && checkout !== "mock")
  ) throw new Error("Invalid report permissions");
  return { ...access, checkout: checkout ?? null };
}

/**
 * What the page knows about the report on it:
 * - none: the page shows no report (nakath, baby names and the other tools). Their explain
 *   buttons are not part of a paid report, so they stay free.
 * - loading: still asking the backend
 * - failed: no answer. Nothing paid shows, and the page offers to ask again
 * - ready: the backend's answer
 */
export type AccessState =
  | { state: "none" }
  | { state: "loading" }
  | { state: "failed" }
  | { state: "ready"; access: Access };

export const NO_REPORT: AccessState = { state: "none" };

export function canUse(feature: Feature, access: AccessState = NO_REPORT): boolean {
  if (access.state === "none") return true;
  if (access.state !== "ready") return false;
  return access.access.features.includes(feature);
}

/** AI chapters that belong to a paid report: the chart and match readings and their buttons. */
export function isReportChapter(id: string): boolean {
  return id.startsWith("chart.") || id.startsWith("match.");
}

/** Each kind of report has its own chapters: a match report never unlocks a chart chapter. */
export function chapterFitsReport(id: string, report: unknown): boolean {
  const kind = (report as { kind?: unknown } | null)?.kind;
  if (kind === "hadahan") return id.startsWith("chart.");
  if (kind === "porondam") return id.startsWith("match.");
  return false;
}

/**
 * Chapters written from something the person can change after paying: the wedding search and
 * the first three years from the selected wedding date. A paid report keeps the newest text of these, and they are
 * written again when their facts change. Every other chapter is written once. The backend
 * knows the same list (backend/app/api/chapters.py).
 */
export function isRewrittenChapter(id: string): boolean {
  return id === "match.wedding" || id === "match.timing";
}
