/**
 * Getting the full report (docs/18, section 4): the price, coupons and unlocking one report.
 *
 * Prices come from the backend, never from this code, so a changed page cannot change a price.
 * A coupon that leaves nothing to pay unlocks a report here; the rest is paid for (lib/buy.ts).
 */
import { TOKEN_HEADER, accountCall, oneSaveAtATime } from "./account";
import type { components } from "./api-types";
import { type Access, readAccess, readPaidSwitch } from "./entitlements";
import type { Locale } from "./i18n";
import type { ReportRequest } from "./report";
import { ensureOk } from "./request";
import { accessToken, signInConfigured } from "./supabase";

export type Price = components["schemas"]["PriceOut"];
export type CouponQuote = components["schemas"]["CouponQuote"];
export type Unlocked = components["schemas"]["Unlocked"];

const API = "/api/v1";
const JSON_HEADERS = { "content-type": "application/json" };

/** True when Supabase has kept a sign in in this browser, read without loading its script. */
function maybeSignedIn(): boolean {
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i) ?? "";
      if (key.startsWith("sb-") && key.endsWith("-auth-token")) return true;
    }
  } catch {
    // Storage blocked: nobody can be signed in here either.
  }
  return false;
}

/**
 * This browser's Supabase access token, in the header the site's /api forward hands on to the
 * backend (lib/account.ts, proxy.ts). Empty when nobody is signed in: then the Supabase script
 * is not even loaded.
 */
export async function accountHeaders(): Promise<Record<string, string>> {
  if (!signInConfigured() || !maybeSignedIn()) return {};
  try {
    const token = await accessToken();
    return token ? { [TOKEN_HEADER]: token } : {};
  } catch {
    return {};
  }
}

/** Time out the permission check even when the page supplies a cancellation signal. */
function checkSignal(signal: AbortSignal | null | undefined): AbortSignal {
  const timeout = AbortSignal.timeout(15_000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/** Which features this account has on the report, and its price. */
export async function fetchAccess(report: ReportRequest, init: RequestInit = {}): Promise<Access> {
  const response = await ensureOk(
    await fetch(`${API}/reports/access`, {
      method: "POST",
      headers: { ...JSON_HEADERS, ...(await accountHeaders()) },
      body: JSON.stringify(report),
      cache: "no-store",
      ...init,
      signal: checkSignal(init.signal),
    }),
  );
  return readAccess(await response.json());
}

/** Whether paid features are switched on on the server (off: everyone has every feature). */
export async function fetchPaidReportsOn(kind: ReportRequest["kind"], init: RequestInit = {}): Promise<boolean> {
  const response = await ensureOk(await fetch(`${API}/price?kind=${kind}`, {
    cache: "no-store", ...init, signal: checkSignal(init.signal),
  }));
  return readPaidSwitch(await response.json());
}

/** The price after a coupon, or why it does not work. Uses nothing up. */
export async function applyCoupon(kind: ReportRequest["kind"], code: string): Promise<CouponQuote> {
  const response = await ensureOk(
    await fetch(`${API}/coupons/apply`, {
      method: "POST",
      headers: { ...JSON_HEADERS, ...(await accountHeaders()) },
      body: JSON.stringify({ kind, code }),
    }),
  );
  return (await response.json()) as CouponQuote;
}

/**
 * Unlocks the report with a code that leaves nothing to pay. It is kept in My reports as paid. A
 * browser with no sign in becomes a guest first, as with the first Save: nothing is asked.
 */
export function unlockReport(report: ReportRequest, code: string): Promise<Unlocked> {
  return oneSaveAtATime(async () => {
    const response = await ensureOk(
      await accountCall("/reports/unlock", { method: "POST", body: { report, code }, signIn: true }),
    );
    const unlocked = (await response.json()) as Unlocked;
    const access = readAccess(unlocked.access);
    if (!access.paid) throw new Error("The report was not unlocked");
    window.dispatchEvent(new Event("sidera:saved-changed"));
    return { ...unlocked, access };
  });
}

export type Include =
  | "reading"
  | "readingStars"
  | "explain"
  | "kuja"
  | "deeper"
  | "deeperStars"
  | "pdf"
  | "pdfOnly"
  | "aiOff"
  | "year"
  | "wedding"
  | "kept";

/**
 * What the full report adds to this one (docs/18, section 6; docs/20, gap 3). Only a chart with
 * Kuja dosha has rules to open on the page: a match has no extra detail there, and one made from
 * a birth star has no chart on that side to read from. A hadahan also opens "Your own 2027" for
 * that chart, and a match the wedding nakath finder for that couple.
 */
export function fullReportIncludes(report: ReportRequest, kujaPresent = false, assistant = true): Include[] {
  const stars = starMatch(report);
  const lines: Include[] = assistant ? [stars ? "readingStars" : "reading", "explain"] : [];
  if (report.kind === "porondam") lines.push(stars ? "deeperStars" : "deeper");
  else if (kujaPresent) lines.push("kuja");
  lines.push(assistant ? "pdf" : "pdfOnly", report.kind === "hadahan" ? "year" : "wedding", "kept");
  if (!assistant) lines.push("aiOff");
  return lines;
}

/** A match where at least one side is a birth star only: it has no charts to read. */
function starMatch(report: ReportRequest): boolean {
  if (report.kind !== "porondam") return false;
  const { bride, groom } = report.match;
  return "nakshatra" in bride || "nakshatra" in groom;
}

/**
 * Illustrative lengths only. The original samples used 300 words per chapter.
 * With no reading the PDF can be much shorter, so that offer leaves out the estimate.
 */
export function pdfPages(report: ReportRequest): number {
  if (report.kind === "hadahan") return 25;
  return starMatch(report) ? 20 : 30;
}

/** "LKR 800" or "USD 2.50": whole rupees, dollars with their cents. */
export function formatPrice(price: Price, lang: Locale): string {
  const major = price.amount / 100;
  const digits = Number.isInteger(major) ? 0 : 2;
  const number = new Intl.NumberFormat(lang === "si" ? "si-LK" : "en-LK", {
    minimumFractionDigits: digits,
    maximumFractionDigits: 2,
  }).format(major);
  return `${price.currency} ${number}`;
}

/** Codes are compared without case or spaces on the server; this only trims what is sent. */
export function cleanCode(text: string): string {
  return text.trim().slice(0, 100);
}
