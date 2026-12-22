import { afterEach, describe, expect, it, vi } from "vitest";

import type { PageContext } from "@/lib/assistant/context";
import { MATCH_DEEPER, MATCH_EXTRA, MATCH_READING } from "@/lib/assistant/explain";
import { deeperContext } from "@/lib/assistant/pages";
import { type Deeper, type DeeperResponse, fetchDayPlan, fetchDeeper } from "@/lib/deeper";
import type { Labels } from "@/lib/hadahan";
import type { PorondamRequest } from "@/lib/porondam";

import dayPlan from "../e2e/fixtures/day-plan-en.json";
import deeperFixture from "../e2e/fixtures/deeper-en.json";
import labelsEn from "../e2e/fixtures/labels-en.json";

const labels = labelsEn as unknown as Labels;
const deeper = (deeperFixture as unknown as DeeperResponse).deeper as Deeper;
const BASE: PageContext = { page: "porondam", language: "en", result: { score: { agree: 12, counted: 20 } } };
const REQUEST: PorondamRequest = {
  bride: { date: "1995-04-19", time: "14:35", place_id: 1241622 },
  groom: { date: "1992-08-03", time: "06:10", place_id: 1248991 },
} as PorondamRequest;

afterEach(() => vi.unstubAllGlobals());

describe("the deeper checks for the AI", () => {
  const facts = deeperContext(BASE, deeper, labels);
  const checks = (facts.result as Record<string, unknown>).deeper_checks as Record<string, unknown>;

  it("adds them to the match facts and keeps the rest", () => {
    expect((facts.result as Record<string, unknown>).score).toEqual({ agree: 12, counted: 20 });
    expect(Object.keys(checks)).toEqual(
      expect.arrayContaining(["ashtakoota", "papa_samya", "naga", "lagna", "navamsha", "talking", "children", "career", "good_years", "first_years"]),
    );
  });

  it("tells Astro when the 36-point total and grade are estimates", () => {
    const ambiguous = {
      ...deeper,
      full: false,
      ashtakoota: { ...deeper.ashtakoota, total: 17, grade: "attention" as const, possible_totals: [17, 18] },
    };
    const context = deeperContext(BASE, ambiguous, labels);
    expect(context.result).toMatchObject({
      deeper_checks: {
        ashtakoota: { total: 17, possible_totals: [17, 18], estimate: true },
        at_a_glance: expect.arrayContaining([expect.objectContaining({ check: "ashtakoota", estimate: true })]),
      },
    });
    expect(checks.ashtakoota).not.toHaveProperty("estimate");
  });

  it("names signs and planets in place of keys", () => {
    const text = JSON.stringify(checks);
    // Keys such as "vrishabha" or "jupiter" are written as the labels give them.
    const nav = checks.navamsha as { bride: { lagna: string; seventh_ruler: string } };
    expect(Object.values(labels.rashi).map((r) => r.name)).toContain(nav.bride.lagna);
    expect(Object.values(labels.planet).map((p) => p.name)).toContain(nav.bride.seventh_ruler);
    expect(text).not.toMatch(/T\d\d:\d\d/); // dates as days only
  });

  it("carries no birth details", () => {
    const text = JSON.stringify(facts);
    for (const detail of ["1995-04-19", "1992-08-03", "14:35", "06:10"]) expect(text).not.toContain(detail);
  });

  it("stays well under the agent's 40 KB", () => {
    expect(new TextEncoder().encode(JSON.stringify(facts)).length).toBeLessThan(20_000);
  });

  it("leaves a result that is not an object alone", () => {
    expect(deeperContext({ page: "x", language: "en" }, deeper, labels)).toEqual({ page: "x", language: "en" });
  });
});

describe("the deeper chapters", () => {
  it("are in the reading, after the match's own chapters, and wait for their facts", () => {
    for (const id of MATCH_DEEPER) {
      expect(MATCH_READING).toContain(id);
      expect(MATCH_EXTRA).toContain(id);
    }
    expect(MATCH_READING.at(-1)).toBe("match.summary");
  });
});

describe("asking the backend", () => {
  it("sends the couple in the body, with the wedding date, and keeps the answer", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(deeperFixture), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const ask = { request: REQUEST, weddingDate: "2027-06-10" };
    const first = await fetchDeeper(ask, "en");
    const again = await fetchDeeper(ask, "en");
    expect(first).toBe(again);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/porondam/deeper");
    expect(url).not.toContain("1995");
    expect(JSON.parse(String(init.body))).toMatchObject({ lang: "en", wedding_date: "2027-06-10", bride: REQUEST.bride });
  });

  it("can be tried again after a locked or failed answer", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("locked", { status: 402 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(deeperFixture), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const ask = { request: REQUEST };
    await expect(fetchDeeper(ask, "si")).rejects.toThrow();
    await expect(fetchDeeper(ask, "si")).resolves.toMatchObject({ status: "ok" });
  });

  it("asks for the day plan around one poruwa time, at the wedding's place", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(dayPlan), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const plan = await fetchDayPlan(REQUEST, { start: "2027-06-10T04:00:00Z", end: "2027-06-10T04:40:00Z" }, 1248991, "en");
    expect(plan.times.length).toBeGreaterThan(0);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/wedding-nakath/day");
    expect(JSON.parse(String(init.body))).toMatchObject({
      poruwa_start: "2027-06-10T04:00:00Z",
      poruwa_end: "2027-06-10T04:40:00Z",
      place_id: 1248991,
    });
  });
});
