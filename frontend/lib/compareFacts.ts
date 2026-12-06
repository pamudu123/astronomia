/**
 * What the AI is told about a comparison of matches (docs/18, section 7): the answer of
 * POST /v1/compare (backend/app/api/compare.py), without names and without the saved reports'
 * ids. Each match goes by its letter, the one the page shows at the top of its column.
 *
 * The same shape serves the written comparison (app/api/compare, built on the server from the
 * backend's answer) and the chat (CompareMatches.tsx), so the two never disagree.
 */
import type { components } from "./api-types";
import type { Json, PageContext } from "./assistant/context";
import type { Locale } from "./i18n";

export type Comparison = components["schemas"]["CompareOut"];
export type MatchColumn = Comparison["matches"][number];
export type FactorLine = MatchColumn["factors"][number];
export type FactorResult = FactorLine["state"];

const RESULT: Record<FactorResult, string> = {
  agree: "agrees",
  medium: "agrees partly (medium)",
  softened: "does not agree, but tradition softens it (medium, softened)",
  not: "does not agree",
  unchecked: "not checked",
};

type Summary = Comparison["person"];

function person(found: Summary): { [key: string]: Json } {
  return {
    birth_star: found.birth_star,
    pada: found.pada,
    moon_sign: found.moon_sign,
    ...(found.rising_sign ? { rising_sign: found.rising_sign } : {}),
  };
}

function softened(line: FactorLine): { softened_by?: string[] } {
  return line.softened_by?.length ? { softened_by: line.softened_by } : {};
}

function column(match: MatchColumn): { [key: string]: Json } {
  return {
    match: match.label,
    on_page: match.id == null,
    partner: person(match.partner),
    score: { agree: match.agree, counted: match.counted },
    summary: match.summary,
    ...(match.quick_match && { quick_match: true }),
    ...(match.provisional && { provisional: true }),
    essential_checks: match.essential_checks.map((line) => ({
      name: line.name,
      meaning: line.meaning,
      passes: line.state === "agree" || line.state === "medium",
      ...(line.reason ? { reason: line.reason } : {}),
      ...softened(line),
    })),
    factor_themes: match.themes.map((theme) => ({ name: theme.name, agree: theme.agree, counted: theme.counted })),
    factors: match.factors.map((line) => ({
      name: line.name,
      meaning: line.meaning,
      result: RESULT[line.state],
      ...(line.reason ? { reason: line.reason } : {}),
      ...(line.reason ? softened(line) : {}),
    })),
    mars_check: match.mars_check
      ? {
          same_person: match.mars_check.person,
          partner: match.mars_check.partner,
          comparison: match.mars_check.comparison,
        }
      : "not checked: it needs full birth details for both people",
  };
}

/** The names of the factors and checks that do not come out the same in every match. */
export function differingNames(found: Comparison): string[] {
  const first = found.matches[0];
  const lines = first ? [...first.essential_checks, ...first.factors] : [];
  return lines.filter((line) => found.differing.includes(line.id)).map((line) => line.name);
}

export function compareFacts(found: Comparison, language: Locale): PageContext {
  return {
    page: "match_compare",
    language,
    result: {
      about:
        "Several match results that share one person, side by side. Every match is a full report " +
        "this person holds, and everyone in them agreed to the comparison. It is to get an idea, " +
        "never to rank the matches or choose between them.",
      same_person: { role: found.role, ...person(found.person) },
      matches: found.matches.map(column),
      factors_that_differ: differingNames(found),
    },
  };
}
