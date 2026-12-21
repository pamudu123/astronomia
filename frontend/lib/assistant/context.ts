import type { Labels } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { type Factor, type Person, type Porondam, isCounted, scoreNotes } from "@/lib/porondam";

/**
 * What the assistant sees: the page the person has open and a short summary of what is on
 * screen (docs/14, section 3). It goes to the AI provider with every message, so it holds
 * no birth dates, times, places or typed names: only the results the page shows.
 */
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export type PageContext = {
  page: string;
  language: Locale;
  /** Someone else's result, opened from a share link. */
  shared?: boolean;
  result?: Json;
  /** Results of parts inside the page, such as the wedding dates under a match. */
  also_on_page?: { [part: string]: Json };
  /** The diagrams the chat can draw of this result, under its id (lib/assistant/pageVisuals.ts). */
  visuals?: { id: string; offers: string[] };
};

/** The page name from the address: "/en/porondam/stars" -> "porondam/stars", "/en" -> "home". */
export function pageFromPath(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean).slice(1);
  // A share code or a saved item's id names someone's result: it never goes to the AI.
  if (parts[0] === "s" || parts[0] === "my") return parts[0];
  return parts.join("/") || "home";
}

/** Which tool a page belongs to, for the chat panel's "Reading: …" line and its suggestions. */
export type PageKey =
  | "home"
  | "tools"
  | "hadahan"
  | "porondam"
  | "stars"
  | "nakath"
  | "litha"
  | "avurudu"
  | "babyNames"
  | "firstLetters"
  | "wedding"
  | "kendara"
  | "changes"
  | "forecast";

const BY_RESULT: Record<string, PageKey> = {
  chart: "hadahan",
  chart_result: "hadahan",
  match: "porondam",
  match_result: "porondam",
  good_times_day: "nakath",
  litha_month: "litha",
  avurudu: "avurudu",
  wedding_dates_result: "wedding",
  wedding_dates_search: "wedding",
  old_horoscope_result: "kendara",
  planet_change_personal: "changes",
  year_ahead_personal: "forecast",
};

const BY_ADDRESS: Record<string, PageKey> = {
  home: "home",
  tools: "tools",
  hadahan: "hadahan",
  porondam: "porondam",
  nakath: "nakath",
  litha: "litha",
  avurudu: "avurudu",
  "baby-names": "babyNames",
  "first-letters": "firstLetters",
  kendara: "kendara",
  changes: "changes",
  forecast: "forecast",
};

/** "match_result" -> "porondam", "porondam/stars/rohini" -> "stars", "privacy" -> null. */
export function pageKey(page: string): PageKey | null {
  if (page in BY_RESULT) return BY_RESULT[page];
  const [first, second] = page.split("/");
  if (first === "porondam" && second === "stars") return "stars";
  return BY_ADDRESS[first] ?? null;
}

export const CONTEXT_DESCRIPTION =
  "The page the person has open on Sidera and a summary of what is on their screen";

function personSummary(person: Person, labels: Labels): { [key: string]: Json } {
  return {
    birth_star: labels.nakshatra[person.nakshatra] ?? person.nakshatra,
    birth_star_id: person.nakshatra,
    pada: person.pada,
    ...(person.time_check && !person.time_check.stable && { birth_time_check: person.time_check.reason }),
    moon_sign: labels.rashi[person.rashi]?.name ?? person.rashi,
    ...(person.lagna ? { rising_sign: labels.rashi[person.lagna]?.name ?? person.lagna } : {}),
  };
}

function factorSummary(factor: Factor, labels: Labels) {
  const label = labels.porondam_factor[factor.id];
  return { id: factor.id, name: label?.name ?? factor.id, meaning: label?.meaning ?? "" };
}

/**
 * The traditional exceptions that soften a factor that does not agree by its own rule (dosha
 * bhanga), in the page's language. Such a factor is medium and counts as agreeing, an
 * essential check (Rajju) too. A result saved before the field existed has none.
 */
function softening(factor: Factor): { softened_by?: string[] } {
  const text = factor.softened_text ?? [];
  return text.length ? { softened_by: text } : {};
}

/**
 * What the wedding dates search under a match needs. It works from the birth stars alone, so a
 * quick match can use it too (QA ASTRO-02: Astro asked for full birth charts instead).
 */
export const WEDDING_SEARCH =
  "on this page, below the match: works with the birth stars alone (quick or full match). " +
  "The person picks the venue and how many months ahead (3, 6, 12 or 24), chooses the " +
  "ceremonies and presses search. While it runs (or if it fails) also_on_page.wedding says so " +
  "in its status; the dates found then appear there. With no also_on_page.wedding, no search " +
  "has been made for this match";

/**
 * The match result page: the score, each factor, the essential checks and the Mars check.
 * `weddingSearch` is true when the page shows the wedding dates search.
 */
export function matchContext(
  result: Porondam,
  labels: Labels,
  language: Locale,
  shared = false,
  weddingSearch = false,
): PageContext {
  const { match, bride, groom, kuja } = result;
  if (!match || !bride || !groom) return { page: "match", language, ...(shared && { shared }) };
  // The page's own rule: only an explicit `checked: false` was not checked, so an older saved
  // result without the field has every factor checked, as the page shows it. Every factor is in
  // the score of 20; one not checked counts as not agreeing.
  const counted = match.factors.filter(isCounted);
  return {
    page: "match_result",
    language,
    ...(shared && { shared }),
    result: {
      bride: personSummary(bride, labels),
      groom: personSummary(groom, labels),
      quick_match: bride.mode === "quick" || groom.mode === "quick",
      provisional: true,
      // Out of 20: medium factors count as agreeing, factors not checked as not agreeing.
      score: { agree: match.score.passed, counted: match.score.total },
      ...scoreNotes(match),
      summary: match.summary_text,
      ...(match.same_star && { same_star: match.same_star_text }),
      essential_checks: match.hard_checks.map((f) => ({
        ...factorSummary(f, labels),
        passes: f.passed,
        // A softened Rajju passes as medium.
        ...(f.passed && f.medium && { medium: true }),
        reason: f.reason,
        ...softening(f),
      })),
      factors_not_agreeing: counted
        .filter((f) => !f.passed)
        .map((f) => ({ ...factorSummary(f, labels), reason: f.reason, ...softening(f) })),
      // With the reason too, so the assistant can say why a factor agrees ("both stars are
      // in the same temperament group"), not only that it does.
      // A medium factor agrees only partly (madhyama), or does not agree by its own rule (its
      // reason) but a tradition softens it (softened_by). It counts in full as agreeing.
      factors_agreeing: counted
        .filter((f) => f.passed)
        .map((f) => ({
          ...factorSummary(f, labels),
          reason: f.reason,
          ...(f.medium && { medium: true }),
          ...softening(f),
        })),
      factors_not_checked: match.factors
        .filter((f) => !isCounted(f))
        .map((f) => factorSummary(f, labels).name),
      mars_check: kuja
        ? {
            bride: kuja.bride.present,
            bride_reduced: kuja.bride.reduced,
            groom: kuja.groom.present,
            groom_reduced: kuja.groom.reduced,
            comparison: kuja.reason,
          }
        : "not checked: the Mars check needs full birth details for both people",
      ...(weddingSearch && { wedding_dates: WEDDING_SEARCH }),
    },
  };
}
