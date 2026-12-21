import { describe, expect, it } from "vitest";

import { WEDDING_SEARCH, matchContext } from "@/lib/assistant/context";
import type { Labels } from "@/lib/hadahan";
import type { Porondam } from "@/lib/porondam";

import full from "../e2e/fixtures/porondam-full-en.json";
import quick from "../e2e/fixtures/porondam-quick-en.json";
import labelsEn from "../e2e/fixtures/labels-en.json";

const labels = labelsEn as unknown as Labels;
const fullResult = full as unknown as Porondam;
const quickResult = quick as unknown as Porondam;

type MatchSummary = {
  bride: Record<string, unknown>;
  score: { agree: number; counted: number };
  essential_checks: { id: string; name: string; passes: boolean; reason: string }[];
  factors_not_agreeing: { id: string; name: string; meaning: string; reason: string }[];
  factors_agreeing: { id: string; name: string; meaning: string; reason: string }[];
  factors_not_checked: string[];
  quick_match: boolean;
  mars_check: unknown;
};

const summary = (result: Porondam) => matchContext(result, labels, "en").result as MatchSummary;

describe("matchContext", () => {
  it("names the page and language", () => {
    const context = matchContext(fullResult, labels, "si");
    expect(context.page).toBe("match_result");
    expect(context.language).toBe("si");
    expect(context.shared).toBeUndefined();
    expect(matchContext(fullResult, labels, "en", true).shared).toBe(true);
  });

  it("sends no names, birth dates, times or places", () => {
    const text = JSON.stringify(matchContext(fullResult, labels, "en"));
    expect(text).not.toContain(fullResult.bride!.name);
    expect(text).not.toContain(fullResult.groom!.name);
    expect(text).not.toContain("UTC+");
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it("summarises the people with readable names and engine ids", () => {
    const { bride } = summary(fullResult);
    expect(bride).toEqual({
      birth_star: labels.nakshatra.jyeshtha,
      birth_star_id: "jyeshtha",
      pada: 4,
      moon_sign: labels.rashi.vrischika.name,
      rising_sign: labels.rashi.simha.name,
    });
  });

  it("keeps the score and every factor, split the way the page shows them", () => {
    const s = summary(fullResult);
    const { match } = fullResult;
    expect(s.score).toEqual({ agree: match!.score.passed, counted: match!.score.total });
    const counted = match!.factors.filter((f) => f.checked);
    expect(s.factors_not_agreeing.length + s.factors_agreeing.length).toBe(counted.length);
    const gana = s.factors_not_agreeing.find((f) => f.id === "gana")!;
    expect(gana.meaning).toBe(labels.porondam_factor.gana.meaning);
    expect(gana.reason).toBe(match!.factors.find((f) => f.id === "gana")!.reason);
    expect(s.essential_checks.map((c) => c.id)).toEqual(["rajju", "vedha"]);
  });

  it("says why each agreeing factor agrees, not only that it does", () => {
    const s = summary(fullResult);
    const first = s.factors_agreeing[0];
    const factor = fullResult.match!.factors.find((f) => f.id === first.id)!;
    expect(first.reason).toBe(factor.reason);
    expect(first.meaning).toBe(labels.porondam_factor[first.id].meaning);
  });

  it("marks a factor that agrees only partly as medium, still among those that agree", () => {
    const graded = structuredClone(fullResult);
    const agreeing = graded.match!.factors.find((f) => f.passed && f.checked)!;
    agreeing.medium = true;
    const s = summary(graded) as unknown as { factors_agreeing: { id: string; medium?: boolean }[] };
    expect(s.factors_agreeing.find((f) => f.id === agreeing.id)?.medium).toBe(true);
    expect(s.factors_agreeing.filter((f) => f.medium)).toHaveLength(1);
  });

  it("names unchecked factors separately from counted exceptions for the explanation", () => {
    const current = matchContext(quickResult, labels, "en").result;
    expect(current).toMatchObject({ checked: 18, points_by_exception: 2 });
    const older = structuredClone(quickResult);
    older.match!.score.total = 16;
    for (const factor of older.match!.factors) delete (factor as { checked?: boolean }).checked;
    const saved = matchContext(older, labels, "en").result;
    expect(saved).not.toHaveProperty("checked");
    expect(saved).not.toHaveProperty("points_by_exception");
  });

  it("tells a quick match apart, with no Mars check", () => {
    const s = summary(quickResult);
    expect(s.quick_match).toBe(true);
    expect(s.mars_check).toBe("not checked: the Mars check needs full birth details for both people");
    expect(s.factors_not_checked.length).toBeGreaterThan(0);
    expect(summary(fullResult).quick_match).toBe(false);
  });

  it("says a quick match can search wedding dates, when the page has the search", () => {
    // QA ASTRO-02: Astro said a wedding date needed full birth charts.
    const withSearch = matchContext(quickResult, labels, "en", false, true).result as Record<string, unknown>;
    expect(withSearch.wedding_dates).toBe(WEDDING_SEARCH);
    expect(WEDDING_SEARCH).toContain("birth stars alone");
    expect(WEDDING_SEARCH).toContain("venue");
    expect(summary(quickResult)).not.toHaveProperty("wedding_dates");
  });

  it("counts every factor of an older result saved before factors were marked counted", () => {
    const legacy = structuredClone(fullResult);
    for (const factor of legacy.match!.factors) delete (factor as { checked?: boolean }).checked;
    const s = summary(legacy);
    expect(s.factors_not_checked).toEqual([]);
    expect(s.factors_agreeing.length + s.factors_not_agreeing.length).toBe(legacy.match!.factors.length);
  });

  it("passes on what softens a factor, with it agreeing as medium, and nothing for an older result", () => {
    const softened = structuredClone(fullResult);
    // A softened factor comes from the site as medium: it counts as agreeing.
    const failing = softened.match!.factors.find((f) => f.checked !== false && !f.passed)!;
    failing.passed = true;
    failing.medium = true;
    failing.softened_by = ["lords_friendly"];
    failing.softened_text = ["Tradition softens this because the rulers of the two Moon signs are friendly."];
    const rajju = softened.match!.hard_checks.find((f) => f.id === "rajju")!;
    rajju.passed = true;
    rajju.medium = true;
    rajju.softened_text = ["Tradition softens this because one star is ascending and the other descending."];
    const s = matchContext(softened, labels, "en").result as Record<
      string,
      { id: string; medium?: boolean; softened_by?: string[] }[]
    >;
    expect(s.factors_not_agreeing.some((f) => f.id === failing.id)).toBe(false);
    const agreeing = s.factors_agreeing.find((f) => f.id === failing.id)!;
    expect(agreeing.medium).toBe(true);
    expect(agreeing.softened_by).toEqual(failing.softened_text);
    expect(s.essential_checks.find((f) => f.id === "rajju")!.softened_by).toEqual(rajju.softened_text);
    // A softened Rajju passes as medium.
    expect(s.essential_checks.find((f) => f.id === "rajju")!.medium).toBe(true);
    // A result saved before the field existed has no softening, and says nothing about it.
    expect(JSON.stringify(summary(fullResult))).not.toContain("softened_by");
  });
});

it("keeps each warning with the correct partner without sending the birth time", () => {
  const result = {
    ...fullResult,
    bride: { ...fullResult.bride!, time_check: {
      stable: false, reason: "The birth star may change.",
      lagna_changes_within: null, nakshatra_changes_within: 15, pada_changes_within: 15,
    } },
  };
  const context = summary(result);
  expect(context.bride.birth_time_check).toBe("The birth star may change.");
  expect(JSON.stringify(context)).not.toContain("nakshatra_changes_within");
  expect(summary(quickResult).bride.birth_time_check).toBeUndefined();
});

it("keeps each person's Mars reduction with the result Astro will explain", () => {
  const match = structuredClone(fullResult);
  match.kuja!.bride.reduced = true;
  match.kuja!.groom.reduced = false;
  expect(summary(match).mars_check).toMatchObject({
    bride: match.kuja!.bride.present,
    bride_reduced: true,
    groom: match.kuja!.groom.present,
    groom_reduced: false,
  });
});
