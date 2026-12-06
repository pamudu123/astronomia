import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type Page, expect, test } from "@playwright/test";

import { OPEN_ACCESS } from "./access";

/** Compare (docs/18, section 7). The backend's answers are saved real responses. */
const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf-8");
const json = (name: string) => ({ contentType: "application/json", body: fixture(name) });
const reply = (status: number, body: unknown) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

const PRICE = { amount: 80_000, currency: "LKR" };
const PAID = { ...OPEN_ACCESS, paid: true, paid_reports: true, account: "google", price: PRICE };
const FREE = { ...OPEN_ACCESS, paid: false, features: [], paid_reports: true, price: PRICE };
const CANDIDATES = JSON.parse(fixture("compare-candidates.json"));
const [SAHAN, RUWAN] = CANDIDATES.sides[0].matches.map((m: { id: string }) => m.id);

async function mockBackend(page: Page, access: object = PAID, candidates: object = CANDIDATES) {
  await page.route("**/api/v1/labels/*", (route) => route.fulfill(json("labels-en.json")));
  await page.route("**/api/v1/places?*", (route) => route.fulfill(json("places-kandy.json")));
  await page.route("**/api/v1/porondam", (route) => route.fulfill(json("porondam-full-en.json")));
  await page.route("**/api/v1/porondam/timeline", (route) => route.fulfill(json("timeline-full-en.json")));
  await page.route("**/api/v1/reports/access", (route) => route.fulfill(reply(200, access)));
  await page.route("**/api/v1/reports/chapters", (route) => route.fulfill(reply(200, { chapters: {}, keeps: false })));
  const asked: Record<string, unknown>[] = [];
  await page.route("**/api/v1/compare/candidates", (route) => route.fulfill(reply(200, candidates)));
  await page.route("**/api/v1/compare", (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    asked.push(body);
    if (body.consent !== true) return route.fulfill(reply(422, { detail: "consent" }));
    return route.fulfill(json("compare-en.json"));
  });
  return asked;
}

async function showMatch(page: Page) {
  await page.goto("/en/porondam");
  for (const role of ["Bride", "Groom"]) {
    const card = page.getByRole("group", { name: role });
    await card.getByLabel(/Name/).fill(role === "Bride" ? "Nimali" : "Kasun");
    await card.getByLabel("Date of birth").fill(role === "Bride" ? "1995-04-19" : "1992-08-03");
    await card.getByLabel("Time of birth").fill("10:00");
    await card.getByRole("combobox").fill("kandy");
    await card.getByRole("option").first().click();
  }
  await page.locator("#match-consent").check();
  await page.getByRole("button", { name: "Match the charts" }).click();
  await expect(page.locator('[data-panel="factors"]')).toBeVisible();
}

test("a full report with the same bride as others offers to compare them", async ({ page }) => {
  const asked = await mockBackend(page);
  await showMatch(page);

  const card = page.locator('[data-card="compare"]');
  await expect(card).toContainText("Compare with your other matches");
  await expect(card).toContainText("You hold 2 other full reports with the same person.");
  await expect(card.locator("[data-compare-person]")).toHaveText("Same bride: Nimali");
  await expect(card.getByLabel(/With Sahan/)).toBeChecked();
  await expect(card.getByLabel(/With Ruwan/)).toBeChecked();
  // Nothing is compared, and nothing is shown, before the consent.
  await expect(card.locator("[data-compare-result]")).toHaveCount(0);
  await expect(card).toContainText("This comparison is only to get an idea. It is not something to decide on.");

  await card.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(card.getByRole("alert")).toHaveText("Please confirm this before comparing.");
  expect(asked).toHaveLength(0);

  await card.locator("[data-compare-consent]").check();
  await card.getByRole("button", { name: "Compare", exact: true }).click();
  const result = card.locator("[data-compare-result]");
  await expect(result).toBeVisible();
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ role: "bride", others: [SAHAN, RUWAN], consent: true, lang: "en" });
  expect((asked[0].report as { kind: string }).kind).toBe("porondam");

  // One column a match, in the order asked for, each under its letter.
  await expect(result.locator("[data-compare-column]")).toHaveText([
    /^AKasunThis report$/,
    /^BSahanOpen full report$/,
    /^CRuwanOpen full report$/,
  ]);
  await expect(result.locator("[data-compare-score]")).toHaveText(["14 of 20", "11 of 20", "18 of 20"]);
  await expect(result.getByRole("link", { name: "Open full report" }).first()).toHaveAttribute("href", `/en/my/${SAHAN}`);
  await expect(result.locator("[data-compare-differs]")).toHaveCount(10);
  await expect(result.locator('[data-compare-differs="rashi"] [data-state]')).toHaveCount(3);
  await expect(result).toContainText("Every other factor comes out the same in each match.");
  await expect(card.locator("[data-compare-idea]")).toContainText("A decision belongs to the couple");
  // The AI is off on this site: no AI comparison is offered.
  await expect(card.locator("[data-compare-ai]")).toHaveCount(0);

  // On a phone the table scrolls inside its frame, never the page.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Changing the matches asks for the consent again.
  await card.locator("[data-compare-change]").click();
  await expect(card.locator("[data-compare-consent]")).not.toBeChecked();
  await card.getByLabel(/With Sahan/).uncheck();
  await card.locator("[data-compare-consent]").check();
  await card.getByRole("button", { name: "Compare", exact: true }).click();
  await expect.poll(() => asked.length).toBe(2);
  expect(asked[1].others).toEqual([RUWAN]);
});

test("a free match, or one with nothing to compare, shows no compare card", async ({ page }) => {
  await mockBackend(page, FREE);
  await showMatch(page);
  await expect(page.locator('[data-card="full-report"]')).toBeVisible();
  await expect(page.locator('[data-card="compare"]')).toHaveCount(0);
});

test("a full report with no other match of the same person shows no compare card", async ({ page }) => {
  await mockBackend(page, PAID, { sides: [], max_others: 3 });
  await showMatch(page);
  await expect(page.locator('[data-card="full-report"]')).toBeVisible();
  await expect(page.locator('[data-card="compare"]')).toHaveCount(0);
});
