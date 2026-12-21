import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type Page, test } from "@playwright/test";

const fixture = (name: string) => JSON.parse(readFileSync(join(__dirname, "fixtures", name + ".json"), "utf-8"));
const colombo = fixture("panchanga-2027-04-14-colombo-en");
const london = fixture("panchanga-2027-04-14-london-en");
const path = "/en/nakath/2027-04-14";
const api = "**/api/v1/panchanga?*";
const where = '[data-card="where"]:visible';
const rahu = '[data-card="rahu"]';

async function chooseLondon(page: Page) {
  await page.getByRole("combobox", { name: "Place" }).fill("London");
  await page.getByRole("listbox").getByRole("option").first().click();
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/places?*", (r) => r.fulfill({ json: fixture("places-london") }));
});

test("daily nakath hides the old place during a lookup and retries a failed change", async ({ page }) => {
  let release!: () => void;
  const wait = new Promise<void>((ok) => { release = ok; });
  let failed = false;
  await page.route(api, async (r) => {
    if (!r.request().url().includes("2643743")) return r.fulfill({ json: colombo });
    if (failed) return r.fulfill({ json: london });
    await wait;
    failed = true;
    return r.fulfill({ status: 503, json: { detail: "offline" } });
  });
  await page.goto(path);
  await expect(page.locator(where)).toContainText("Colombo");
  await chooseLondon(page);
  try {
    await expect(page.locator(rahu)).toHaveCount(0);
    await expect(page.getByText("Working out the day")).toBeVisible();
  } finally {
    release();
  }
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(where)).toContainText("London");
  await expect(page.locator(rahu)).not.toContainText("12:07 · 13:38");
});

test("daily nakath keeps the chosen city for the next day, refresh and back", async ({ page }) => {
  await page.route(api, (r) => {
    const q = new URL(r.request().url()).searchParams;
    const data = q.get("place_id") === "2643743" ? london : colombo;
    return r.fulfill({ json: { ...data, date: q.get("date") } });
  });
  await page.goto(path);
  await chooseLondon(page);
  await expect(page.locator(where)).toContainText("London");
  await page.getByRole("link", { name: "Next day" }).click();
  await expect(page).toHaveURL(/\/2027-04-15$/);
  await expect(page.locator(where)).toContainText("London");
  await page.reload();
  await expect(page.locator(where)).toContainText("London");
  await page.goBack();
  await expect(page.locator(where)).toContainText("London");
});

test("daily nakath keeps dates outside its supported years on the form", async ({ page }) => {
  await page.route(api, (r) => r.fulfill({ json: colombo }));
  await page.goto(path);
  await expect(page.locator(rahu)).toBeVisible();
  const date = page.locator("#nakath-date");
  for (const unsupported of ["2101-01-01", "1899-12-31"]) {
    await date.fill(unsupported);
    await page.locator('#another-day button[type="submit"]').click();
    await expect(date).toBeVisible();
    expect(await date.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(false);
    await expect(page).toHaveURL(/\/2027-04-14$/);
  }
});

test("daily nakath distinguishes an absent sunset from an absent sunrise", async ({ page }) => {
  await page.route(api, (r) => r.fulfill({ json: { ...colombo, sunset: null, rahu_kalaya: null } }));
  await page.goto(path);
  await expect(page.locator(rahu)).toContainText("06:03");
  await expect(page.locator(rahu)).toContainText(/no sunset/i);
  await expect(page.locator(rahu)).not.toContainText("does not rise");
});

test("daily nakath dates a sunset after local midnight in the text and the bar", async ({ page }) => {
  const sunset = { utc: "2027-04-14T18:41:00Z", local: "2027-04-15T00:11:00+05:30", clock: "00:11", date: "2027-04-15" };
  await page.route(api, (r) => r.fulfill({ json: { ...colombo, sunset } }));
  await page.goto(path);
  await expect(page.locator(rahu)).toContainText("00:11");
  await expect(page.locator(rahu)).toContainText("15 April 2027");
  await expect(page.locator(rahu).getByRole("img")).toHaveAccessibleName(/15 April 2027/);
});

test("daily nakath uses the chosen city's current day instead of Colombo's tomorrow", async ({ page }) => {
  // Midnight in Sri Lanka has passed, but it is still the 20th in London.
  await page.clock.setFixedTime(new Date("2026-12-20T19:30:00Z"));
  await page.route(api, (r) => {
    const q = new URL(r.request().url()).searchParams;
    const data = q.get("place_id") === "2643743" ? london : colombo;
    return r.fulfill({ json: { ...data, date: q.get("date") } });
  });
  await page.goto("/en/nakath");
  await chooseLondon(page);
  await expect(page.locator(where)).toContainText("London");
  await expect(page.locator("#nakath-date")).toHaveValue("2026-12-20");
  await expect(page.locator(where)).toContainText("20 December 2026");
  await expect(page.getByRole("link", { name: "Next day" })).toHaveAttribute("href", "/en/nakath/2026-12-21");
});

test("a stale place cannot be chosen with Enter while typing another city", async ({ page }) => {
  await page.route(api, (r) => r.fulfill({ json: colombo }));
  await page.route("**/api/v1/places?*", (r) =>
    r.fulfill({ json: fixture(r.request().url().includes("Kandy") ? "places-kandy" : "places-london") }),
  );
  await page.goto(path);
  const input = page.getByRole("combobox", { name: "Place" });
  await input.fill("London");
  const first = page.getByRole("listbox").getByRole("option").first();
  await expect(first).toContainText("London");
  await input.fill("Kandy");
  await input.press("Enter");
  await expect(input).toHaveValue(/Kandy/);
  await expect(first).toContainText("Kandy");
});

test.describe("Avurudu time zones", () => {
  test.use({ timezoneId: "Asia/Colombo" });
  const avurudu = "**/api/v1/avurudu/2027?*";

  test("a delayed city search never overwrites an explicit choice", async ({ page }) => {
    let release!: () => void;
    const hold = new Promise<void>((ok) => { release = ok; });
    await page.route("**/api/v1/places?*", async (r) => {
      if (r.request().url().includes("Kandy")) return r.fulfill({ json: fixture("places-kandy") });
      await hold;
      return r.fulfill({ json: fixture("places-london") });
    });
    await page.route(avurudu, (r) => r.fulfill({ json: fixture(r.request().url().includes("London") ?
      "avurudu-2027-london-en" : "avurudu-2027-colombo-en") }));
    await page.goto("/en/avurudu/2027");
    const input = page.getByRole("combobox");
    await input.fill("London");
    const searching = page.waitForRequest((r) => r.url().includes("places?q=London"));
    await input.press("Enter");
    const pending = await searching;
    await input.fill("Kandy");
    await page.getByRole("listbox").getByRole("option").first().click();
    await expect(input).toHaveValue(/Kandy/);
    release();
    await pending.response();
    await expect(page.getByText(/Showing Asia\/Colombo/)).toBeVisible();
    await expect(input).toHaveValue(/Kandy/);
  });

  test("a failed time zone change removes the old times and can be retried", async ({ page }) => {
    let failed = false;
    await page.route(avurudu, (r) => {
      if (!r.request().url().includes("London")) return r.fulfill({ json: fixture("avurudu-2027-colombo-en") });
      if (failed) return r.fulfill({ json: fixture("avurudu-2027-london-en") });
      failed = true;
      return r.fulfill({ status: 503 });
    });
    await page.goto("/en/avurudu/2027");
    await page.getByRole("combobox").fill("London");
    await page.getByRole("listbox").getByRole("option").first().click();
    const retry = page.getByRole("button", {name: "Try again"});
    await expect(retry).toBeVisible();
    await expect(page.locator("[data-item]")).toHaveCount(0);
    await retry.click();
    await expect(page.getByText(/Showing Europe\/London/)).toBeVisible();
  });
});

test.describe("a visitor abroad", () => {
  test.use({ timezoneId: "Europe/London" });
  test("an explicit Sri Lankan city overrides the browser zone", async ({ page }) => {
    await page.route("**/api/v1/places?*", (r) => r.fulfill({ json: fixture("places-kandy") }));
    await page.route("**/api/v1/avurudu/2027?*", (r) => r.fulfill({ json: fixture(r.request().url().includes("London") ?
      "avurudu-2027-london-en" : "avurudu-2027-colombo-en") }));
    await page.goto("/en/avurudu/2027");
    await expect(page.getByText(/Showing Europe\/London/)).toBeVisible();
    await page.getByRole("combobox").fill("Kandy");
    await page.getByRole("listbox").getByRole("option").first().click();
    await expect(page.getByText(/Showing Asia\/Colombo/)).toBeVisible();
    await page.getByRole("button", { name: "Use my time zone" }).click();
    await expect(page.getByText(/Showing Europe\/London/)).toBeVisible();
    await expect(page.getByRole("combobox")).toHaveValue("");
  });
});

test("daily place and date controls wait until a typed value can be kept", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((ok) => { release = ok; });
  await page.route(api, (r) => r.fulfill({ json: colombo }));
  await page.route("**/_next/static/chunks/**/*.js", async (r) => {
    await gate;
    await r.continue();
  });
  const input = page.getByRole("combobox", { name: "Place" });
  try {
    await page.goto(path, { waitUntil: "commit" });
    await expect(input).toBeDisabled();
    await expect(page.locator("#nakath-date")).toBeDisabled();
  } finally {
    release();
  }
  await input.fill("London");
  await expect(page.getByRole("listbox").getByRole("option").first()).toContainText("London");
});

test("opening a Colombo calendar day cannot silently use a previous London lookup", async ({ page }) => {
  await page.route(api, (r) => {
    const q = new URL(r.request().url()).searchParams;
    return r.fulfill({ json: q.get("place_id") === "2643743" ? london : colombo });
  });
  const month = fixture("litha-2026-12-colombo-en");
  await page.route("**/api/v1/panchanga/month?*", (r) =>
    r.fulfill({ json: { ...month, year: 2027, month: 4, days: [{ ...month.days[13], date: colombo.date, rahu_kalaya: colombo.rahu_kalaya }] } }),
  );
  await page.goto(path);
  await expect(page.locator(where)).toContainText("Colombo");
  await chooseLondon(page);
  await expect(page.locator(where)).toContainText("London");
  await page.goto("/en/litha/2027-04");
  const day = page.locator('[data-day="2027-04-14"]');
  await expect(day).toContainText(colombo.rahu_kalaya.start.clock);
  await day.click();
  await expect(page.locator(where)).toContainText("Colombo");
  await expect(page.locator(rahu)).toContainText(colombo.rahu_kalaya.start.clock);
  await page.reload();
  await expect(page.locator(where)).toContainText("Colombo");
  await chooseLondon(page);
  await expect(page.locator(where)).toContainText("London");
});
