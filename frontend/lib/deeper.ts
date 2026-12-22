/**
 * The deeper marriage checks of the full porondam report (docs/25), and the times for the rest
 * of the wedding day around a poruwa time. Both are paid: the backend answers 402 without the
 * full report, so the page asks only once the report is open.
 */
import type { components } from "./api-types";
import type { Locale } from "./i18n";
import { accountHeaders } from "./paid";
import type { PorondamRequest } from "./porondam";
import { ensureOk } from "./request";

export type Deeper = components["schemas"]["DeeperOut"];
export type DeeperResponse = components["schemas"]["DeeperResponse"];
export type Grade = "good" | "medium" | "attention";
export type HouseRow = components["schemas"]["HouseOut"];
export type SignPair = components["schemas"]["SignPairOut"];
export type DayPlan = components["schemas"]["DayPlanResponse"];

/** What a deeper request asks for: the match, and the wedding date for the first years. */
export type DeeperAsk = { request: PorondamRequest; weddingDate?: string };

const deeperKept = new Map<string, Promise<DeeperResponse>>();

/** The couple's birth details go in the body of a POST, never in the URL. Kept per request. */
export function fetchDeeper(ask: DeeperAsk, lang: Locale): Promise<DeeperResponse> {
  const key = JSON.stringify([ask, lang]);
  const known = deeperKept.get(key);
  if (known) return known;
  const pending = (async () => {
    const response = await fetch("/api/v1/porondam/deeper", {
      method: "POST",
      headers: { "content-type": "application/json", ...(await accountHeaders()) },
      body: JSON.stringify({
        ...ask.request,
        lang,
        ...(ask.weddingDate ? { wedding_date: ask.weddingDate } : {}),
      }),
    });
    await ensureOk(response);
    return (await response.json()) as DeeperResponse;
  })();
  deeperKept.set(key, pending);
  pending.catch(() => deeperKept.delete(key)); // a failed request can be tried again
  return pending;
}

/** The times for the rest of the day around one poruwa time, at the wedding's place. */
export async function fetchDayPlan(
  request: PorondamRequest,
  poruwa: { start: string; end: string },
  placeId: number | null | undefined,
  lang: Locale,
): Promise<DayPlan> {
  const response = await fetch("/api/v1/wedding-nakath/day", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await accountHeaders()) },
    body: JSON.stringify({
      bride: request.bride,
      groom: request.groom,
      months: 3,
      ...(placeId ? { place_id: placeId } : {}),
      poruwa_start: poruwa.start,
      poruwa_end: poruwa.end,
      lang,
    }),
  });
  await ensureOk(response);
  return (await response.json()) as DayPlan;
}

type Words = Record<string, string>;
type Graded = { good: string; medium: string; attention: string };

/** The words of the deeper checks, from the backend's label files (`marriage`). */
export type MarriageLabels = {
  title: string;
  lead: string;
  reference_only: string;
  provisional: string;
  needs_full: string;
  locked: string;
  loading: string;
  failed: string;
  retry: string;
  bride: string;
  groom: string;
  grade: Graded;
  glance: { title: string; lead: string; row: Words };
  point: Words;
  relation: Words;
  house_row: string;
  planets_in: string;
  no_planets: string;
  ashtakoota: { title: string; lead: string; estimate: string; uncertain: string; total: string; enough: string; differs: string; points: string };
  koota: Record<string, { name: string; meaning: string }>;
  vashya_group: Words;
  papa: Graded & { title: string; lead: string; total: string; row: string; none: string };
  naga: {
    title: string;
    lead: string;
    present: string;
    reduced: string;
    absent: string;
    row: string;
    cancel: Words;
    both: string;
    neither: string;
    bride_only: string;
    groom_only: string;
  };
  lagna: Graded & { title: string; lead: string; softened: string; row: string };
  navamsha: Graded & {
    title: string;
    lead: string;
    lagna: string;
    seventh: string;
    seventh_lord: string;
    venus: string;
    jupiter: string;
    in_house: string;
    pair: string;
    moon: string;
    moons: string;
    softened: string;
  };
  children: {
    title: string;
    lead: string;
    fifth: string;
    jupiter: string;
    d7_lagna: string;
    d7_fifth: string;
    d7_jupiter: string;
    ruled_by: string;
  };
  talking: { title: string; lead: string; mercury: string; third: string };
  career: { title: string; lead: string; house: Words };
  sandhi: { title: string; lead: string; none: string; strong: string; mild: string; row: string; gap: string };
  good_years: {
    title: string;
    lead: string;
    both: string;
    own: string;
    none: string;
    none_own: string;
    lords: string;
    window: string;
  };
  first_years: {
    title: string;
    lead: string;
    date: string;
    show: string;
    periods: string;
    period: string;
    saturn: string;
    saturn_none: string;
    saturn_both: string;
    sandhi: string;
    erashtaka: string;
    ashtama: string;
  };
  observances: { title: string; text: string };
};
