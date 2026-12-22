import "server-only";

import type { components } from "./api-types";
import type { PageContext } from "./assistant/context";
import { type ChapterId, MATCH_DEEPER } from "./assistant/explain";
import {
  chartExtrasContext,
  chartReadingContext,
  coupleYearsContext,
  deeperContext,
  matchReadingContext,
  weddingReadingContext,
} from "./assistant/pages";
import type { Upcoming } from "./changes";
import type { DeeperResponse } from "./deeper";
import type { Labels } from "./hadahan";
import type { Locale } from "./i18n";
import type { JourneyResult } from "./journey";
import type { TimelineResult } from "./porondam";
import type { ReportRequest } from "./report";
import { backendHeaders } from "./staging";
import type { Wedding } from "./wedding";

const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8000";

export class InvalidSelection extends Error {}

/** The browser can choose a date and a venue. It cannot choose the results for that day. */
function date(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new InvalidSelection();
  return value;
}

type Choices = {
  result?: {
    deeper_checks?: { first_years?: { wedding_date?: unknown } };
    wedding_search?: { first?: unknown; months?: number; ceremonies?: string[]; place_id?: number | null };
  };
};

function weddingOptions(facts: Choices) {
  const { first, months, ceremonies, place_id } = facts.result?.wedding_search ?? {};
  if (!months || ![3, 6, 12, 24].includes(months)) throw new InvalidSelection();
  if (place_id != null && (!Number.isSafeInteger(place_id) || place_id <= 0)) throw new InvalidSelection();
  if (!Array.isArray(ceremonies) || !ceremonies.length || ceremonies.length > 3 ||
      ceremonies.some((key) => !["poruwa", "engagement", "homecoming"].includes(key))) {
    throw new InvalidSelection();
  }
  return { as_of: date(first), months, ceremonies, place_id };
}

/**
 * The report has already passed the access check. Reuse the same result builders as the
 * page, from the server's answer for that exact report. Send neither identity nor raw inputs
 * to the agent. No caller-provided sentence, label or score is copied.
 */
export async function reportFacts(
  request: Request,
  id: string,
  lang: Locale,
  report: ReportRequest,
  choices: Choices,
): Promise<PageContext> {
  const authorization = request.headers.get("authorization") ?? "";
  const headers = {
    ...backendHeaders(),
    ...(authorization.startsWith("Bearer ") ? { authorization } : {}),
  };
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(42_000)]);
  async function get<T>(path: string, data?: unknown): Promise<T> {
    const res = await fetch(BACKEND + "/v1/" + path, {
      method: data ? "POST" : "GET",
      headers: data ? { ...headers, "Content-Type": "application/json" } : backendHeaders(),
      body: data ? JSON.stringify(data) : undefined,
      cache: "no-store",
      signal,
    });
    if (res.status === 422) throw new InvalidSelection();
    if (!res.ok) throw new Error("Reading facts unavailable");
    return res.json() as Promise<T>;
  }
  const localized = report.kind === "hadahan"
    ? { ...report, birth: { ...report.birth, lang } }
    : { ...report, match: { bride: report.match.bride, groom: report.match.groom, lang } };
  const [labels, full] = await Promise.all([
    get<Labels>("labels/" + lang),
    get<components["schemas"]["FullResult"]>("reports/result", localized),
  ]);
  if (localized.kind === "hadahan") {
    if (!full.hadahan?.chart || !full.hadahan.kuja) throw new Error("Incomplete chart");
    const base = chartReadingContext(full.hadahan, labels, lang);
    if (id === "chart.saturn") {
      const { journey } = await get<JourneyResult>("journey", localized.birth);
      if (!journey) throw new Error("No life road");
      return chartExtrasContext(base, { journey });
    }
    if (id === "chart.ahead") {
      const upcoming = await get<Upcoming>("changes/personal", localized.birth);
      if (upcoming.status !== "ok") throw new Error("No changes");
      return chartExtrasContext(base, { upcoming });
    }
    return base;
  }

  const match = localized.match;
  if (!full.porondam?.match || !full.porondam.bride || !full.porondam.groom) throw new Error("Incomplete match");
  const base = matchReadingContext(full.porondam, labels, lang, false, true);
  if (id === "match.years") {
    const { timeline } = await get<TimelineResult>("porondam/timeline", match);
    if (!timeline) throw new Error("No timeline");
    return coupleYearsContext(base, timeline, labels);
  }
  if (MATCH_DEEPER.includes(id as ChapterId)) {
    const selected = id === "match.timing" && choices.result?.deeper_checks?.first_years;
    const { deeper } = await get<DeeperResponse>("porondam/deeper", {
      ...match,
      ...(selected && { wedding_date: date(selected.wedding_date) }),
    });
    if (!deeper) throw new Error("No additional checks");
    return deeperContext(base, deeper, labels);
  }
  if (id === "match.wedding") {
    const wedding = await get<Wedding>("wedding-nakath", { ...match, ...weddingOptions(choices) });
    if (wedding.status !== "ok") throw new Error("No wedding search");
    return weddingReadingContext(base, wedding, false);
  }
  return base;
}
