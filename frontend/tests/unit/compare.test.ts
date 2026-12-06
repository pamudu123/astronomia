import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { firstChoice, toggleChoice } from "@/lib/compare";
import { type Comparison, compareFacts, differingNames } from "@/lib/compareFacts";
import en from "@/messages/en.json";
import si from "@/messages/si.json";

const fixture = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, "..", "e2e", "fixtures", name), "utf-8"));
const found = fixture("compare-en.json") as Comparison;

describe("what the AI is told about a comparison", () => {
  const facts = compareFacts(found, "en");
  const text = JSON.stringify(facts);

  it("names nobody and no saved report", () => {
    for (const name of ["Nimali", "Kasun", "Sahan", "Ruwan"]) expect(text).not.toContain(name);
    for (const match of found.matches) if (match.id) expect(text).not.toContain(match.id);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it("calls each match by the letter its column shows, in the order asked for", () => {
    const result = facts.result as { matches: { match: string; on_page: boolean }[] };
    expect(result.matches.map((m) => m.match)).toEqual(["A", "B", "C"]);
    expect(result.matches.map((m) => m.on_page)).toEqual([true, false, false]);
  });

  it("keeps the engine's numbers and says which factors differ", () => {
    const result = facts.result as {
      same_person: { role: string; birth_star: string };
      matches: { score: { agree: number; counted: number }; factors: { result: string; reason?: string }[] }[];
      factors_that_differ: string[];
    };
    expect(result.same_person.role).toBe("bride");
    expect(result.matches.map((m) => m.score)).toEqual(found.matches.map((m) => ({ agree: m.agree, counted: m.counted })));
    expect(result.factors_that_differ).toEqual(differingNames(found));
    expect(result.factors_that_differ.length).toBe(found.differing.length);
    // A reason only where the matches differ: the rest reads the same in every column.
    const reasons = result.matches[0].factors.filter((f) => f.reason).length;
    expect(reasons).toBe(found.differing.length);
    expect(result.matches[0].factors).toHaveLength(18);
  });

  it("says it is for an idea, never a choice", () => {
    expect(String((facts.result as { about: string }).about)).toMatch(/never to rank the matches or choose/);
    expect(facts.page).toBe("match_compare");
  });

  it("stays small enough for the AI service", () => {
    expect(new TextEncoder().encode(text).length).toBeLessThan(40_000);
  });
});

describe("choosing the matches", () => {
  const side = { role: "bride" as const, name: "Nimali", matches: ["a", "b", "c", "d"].map((id) => ({ id, partner: id, passed: 10, total: 20 })) };

  it("starts with the newest, as many as may be compared", () => {
    expect(firstChoice(side, 3)).toEqual(["a", "b", "c"]);
  });

  it("never goes past the most that may be compared", () => {
    expect(toggleChoice(["a", "b", "c"], "d", 3)).toEqual(["a", "b", "c"]);
    expect(toggleChoice(["a", "b", "c"], "b", 3)).toEqual(["a", "c"]);
    expect(toggleChoice(["a"], "d", 3)).toEqual(["a", "d"]);
  });
});

describe("the words of the compare card", () => {
  it("are there in both languages", () => {
    expect(Object.keys(si.paid.compare)).toEqual(Object.keys(en.paid.compare));
    for (const value of Object.values(si.paid.compare)) expect(value.trim()).not.toBe("");
  });

  it("ask for consent and say it is only for an idea", () => {
    expect(en.paid.compare.consent).toMatch(/Every adult in these reports has agreed/);
    expect(en.paid.compare.idea).toMatch(/only to get an idea/);
    expect(en.paid.compare.idea).toMatch(/not something to decide on/);
    expect(JSON.stringify(en.paid.compare)).not.toMatch(/best match|right partner|better match/i);
  });
});
