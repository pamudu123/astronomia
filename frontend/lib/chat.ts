/**
 * What the chat shows about its limits (docs/18 section 5, docs/21): plain words, never tokens
 * or money. The backend keeps the rules and the counts; this only turns its answer into words.
 */
import type { components } from "./api-types";
import { fill } from "./hadahan";
import type { Locale } from "./i18n";

export type ChatStatus = components["schemas"]["ChatStatus"];
export type ChatReason = components["schemas"]["ChatRefusal"]["reason"];
export type BlockReason = components["schemas"]["Blocked"]["reason"];

const REASONS: ReadonlySet<BlockReason> = new Set([
  "burst", "free_used", "report_used", "network", "busy", "account_day",
]);

function count(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function validTime(value: string | null): boolean {
  return value === null || (typeof value === "string" && Number.isFinite(Date.parse(value)));
}

/** Invalid counts are unknown. The server still checks every question. */
export function readChatStatus(value: unknown): ChatStatus | null {
  if (!value || typeof value !== "object") return null;
  const { mode, max_length, free, report, report_questions, blocked } = value as ChatStatus;
  if (
    !count(max_length) || max_length === 0 || !count(report_questions) ||
    !free || !count(free.limit) || !count(free.left) || free.left > free.limit || !validTime(free.resets_at) ||
    (blocked !== null && (!blocked || !REASONS.has(blocked.reason) || !validTime(blocked.until)))
  ) return null;
  if (mode === "paid") {
    if (!report || !count(report.questions_left) || report.questions_total !== report_questions ||
        report.questions_left > report.questions_total) return null;
  } else if (mode !== "free" || report !== null) {
    return null;
  }
  return { mode, max_length, free, report, report_questions, blocked };
}

/**
 * The header that names the paid report open in the chat: its order id (AccessOut.order_id).
 * The chat route passes it to the backend, which uses the report's own questions only when the
 * signed in account owns that report.
 */
export const REPORT_HEADER = "x-sidera-report";

/** An order id, as the backend makes them. Anything else is not sent. */
export const ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The words for the limits, from messages/<lang>.json (assistant.limits). */
export type LimitText = {
  freeStart: string;
  freeLeft: string;
  freeOne: string;
  reportLeft: string;
  counter: string;
  tooLong: string;
  free_used: string;
  report_used: string;
  busy: string;
  network: string;
  burst: string;
  account_day: string;
  kept: string;
  getReport: string;
  later: string;
};

/** Reasons that offer "Get the full report": a report brings questions of its own. */
const OFFERS_REPORT: ReadonlySet<BlockReason> = new Set(["free_used", "busy", "network"]);

/**
 * What the chat shows. `line` is what is left, shown at the top of the panel at all times. When
 * the next question has to wait, `message` says why and takes the input's place.
 */
export type LimitView =
  | { state: "open"; line: string }
  | { state: "blocked"; line: string; reason: BlockReason; message: string; offerReport: boolean };

/** A day in the site's calendar, in the reader's language: "Saturday 28 November". */
export function formatDay(iso: string | null | undefined, lang: Locale, t: LimitText): string {
  if (!iso) return t.later;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return t.later;
  return new Intl.DateTimeFormat(lang === "si" ? "si-LK" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Colombo",
  }).format(date);
}

function freeLine(status: ChatStatus, t: LimitText): string {
  const { left, limit } = status.free;
  if (left === 1) return t.freeOne;
  return fill(left === limit ? t.freeStart : t.freeLeft, { count: String(left) });
}

/** What is left: the open report's own questions, or this week's free ones. */
function leftLine(status: ChatStatus, t: LimitText): string {
  const report = status.report;
  if (status.mode === "paid" && report) {
    return fill(t.reportLeft, { count: String(report.questions_left), total: String(report.questions_total) });
  }
  return freeLine(status, t);
}

/** What to show for this status: what is left, and why the next question has to wait. */
export function limitView(status: ChatStatus, t: LimitText, lang: Locale): LimitView {
  const line = leftLine(status, t);
  const blocked = status.blocked;
  if (!blocked) return { state: "open", line };
  const message = fill(t[blocked.reason], {
    date: formatDay(blocked.until, lang, t),
    limit: String(status.free.limit),
    total: String(status.report?.questions_total ?? status.report_questions),
  });
  return { state: "blocked", line, reason: blocked.reason, message, offerReport: OFFERS_REPORT.has(blocked.reason) };
}

/** Characters counted as the backend and the AI service count them (Unicode code points). */
export function messageLength(text: string): number {
  return Array.from(text).length;
}

/** True when the message is too long to send. Nothing is cut: the text stays to be shortened. */
export function tooLong(text: string, status: ChatStatus | null): boolean {
  return status !== null && messageLength(text) > status.max_length;
}
