import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type Page, expect, test } from "@playwright/test";

/** The backend is not running in these tests: its answers are saved real responses. */
const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf-8");

// Nimali's chart: lagna Simha, and each planet's house counted from it.
const HOUSES: Record<string, number> = { sun: 9, moon: 4, mars: 12, mercury: 9, jupiter: 4, venus: 8, saturn: 7, rahu: 3, ketu: 9 };

// Where to tap inside each corner triangle: its centre, as a share of the corner square.
const AT: Record<number, [number, number]> = {
  2: [0.68, 0.3], 3: [0.3, 0.68], 5: [0.3, 0.32], 6: [0.68, 0.7],
  8: [0.32, 0.7], 9: [0.7, 0.32], 11: [0.7, 0.68], 12: [0.32, 0.3],
};

async function tapHouse(page: Page, drawing: string, house: number) {
  const box = page.locator(`[data-drawing="${drawing}"] [data-house="${house}"]`);
  const size = await box.boundingBox();
  const [fx, fy] = AT[house] ?? [0.5, 0.5];
  await box.click({ position: { x: size!.width * fx, y: size!.height * fy } });
}

async function mockBackend(page: Page, lang: "en" | "si", answer: string) {
  await page.route("**/api/v1/labels/*", (route) =>
    route.fulfill({ contentType: "application/json", body: fixture(`labels-${lang}.json`) }),
  );
  await page.route("**/api/v1/places?*", (route) =>
    route.fulfill({ contentType: "application/json", body: fixture("places-colombo.json") }),
  );
  const sent: string[] = [];
  await page.route("**/api/v1/kendara/search", (route) => {
    sent.push(route.request().postData() ?? "");
    return route.fulfill({ contentType: "application/json", body: fixture(answer) });
  });
  return sent;
}

async function drawNimali(page: Page, lang: "en" | "si") {
  await page.goto(`/${lang}/kendara`);
  await expect(page.locator('[data-drawing="rashi"] [data-house="1"]')).toBeVisible();
  await page.locator("#rashi-lagna").selectOption("simha");
  for (const body of Object.keys(HOUSES)) await tapHouse(page, "rashi", HOUSES[body]);
}

test("draw a kendara and see the births that fit it", async ({ page }) => {
  const sent = await mockBackend(page, "en", "kendara-en.json");
  await drawNimali(page, "en");
  await expect(page.getByText("9 of 9 planets placed")).toBeVisible();
  await expect(page.locator('[data-drawing="rashi"] [data-placed="venus"]')).toBeVisible();

  // One known year is sent as a range of that year alone.
  await page.getByLabel("Birth year, if known").fill("1990");
  await page.getByLabel("Birth star, if written").selectOption("jyeshtha");
  await page.getByRole("button", { name: "Find the births" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("3 possible births");
  await expect(page.locator("[data-match]")).toHaveCount(3);
  await expect(page.locator('[data-match="exact"]').last()).toContainText("19 April 1995");
  await expect(page.locator('[data-match="near"]')).toContainText("only fit near the edge");

  // The drawing goes in the body of the request, never in the address.
  const body = JSON.parse(sent[0]);
  expect(body.rashi).toEqual({ lagna: "simha", houses: HOUSES });
  expect(body).toMatchObject({ year_from: 1990, year_to: 1990, nakshatra: "jyeshtha", lang: "en" });
  expect(page.url()).not.toContain("simha");

  await page.getByRole("button", { name: "Change the drawing" }).click();
  await expect(page.getByText("9 of 9 planets placed")).toBeVisible();
});

test("a planet can be moved, and the navamsha added", async ({ page }) => {
  const sent = await mockBackend(page, "en", "kendara-en.json");
  await drawNimali(page, "en");
  // Venus was put in house 8. Pick it up and put it in house 7, then back in house 8.
  const venus = page.locator('[data-drawing="rashi"]').getByRole("button", { name: /^Venus/ });
  await venus.click();
  await tapHouse(page, "rashi", 7);
  await expect(venus).toHaveAccessibleName(/7/);
  await venus.click();
  await tapHouse(page, "rashi", 8);
  await expect(venus).toHaveAccessibleName(/8/);

  await page.getByRole("button", { name: "Add the navamsha kendara" }).click();
  await page.getByRole("button", { name: "Find the births" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "navamsha lagna" })).toBeVisible();
  await page.locator("#navamsha-lagna").selectOption("mesha");
  await tapHouse(page, "navamsha", 5);
  await page.getByRole("button", { name: "Find the births" }).click();
  await expect(page.locator("[data-match]")).toHaveCount(3);
  const body = JSON.parse(sent[0]);
  expect(body.rashi.houses.venus).toBe(8);
  expect(body.navamsha).toEqual({ lagna: "mesha", houses: { sun: 5 } });
});

test("a drawing the sky cannot show says why", async ({ page }) => {
  await mockBackend(page, "en", "kendara-impossible-en.json");
  await drawNimali(page, "en");
  await page.getByRole("button", { name: "Find the births" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This drawing cannot happen");
  await expect(page.getByRole("alert").filter({ hasText: "Rahu and Ketu" })).toBeVisible();
});

test("the old horoscope search in Sinhala", async ({ page }) => {
  await mockBackend(page, "si", "kendara-si.json");
  await drawNimali(page, "si");
  await page.getByRole("button", { name: "උපන් කාල සොයන්න" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("හැකි උපන් කාල 3 ක්");
  await expect(page.locator('[data-match="exact"]').last()).toContainText("1995 අප්‍රේල් 19");
});

test("the hadahan and porondam forms link to it", async ({ page }) => {
  await page.route("**/api/v1/labels/*", (route) =>
    route.fulfill({ contentType: "application/json", body: fixture("labels-en.json") }),
  );
  await page.goto("/en/porondam");
  await expect(page.getByRole("link", { name: "Find the birth from the kendara" })).toHaveAttribute("href", "/en/kendara");
});

/** The kendara search, with Colombo found for the forms and the time check answered. */
async function mockForUse(page: Page, answer = fixture("kendara-en.json")) {
  await mockBackend(page, "en", "kendara-en.json");
  await page.route("**/api/v1/kendara/search", (route) =>
    route.fulfill({ contentType: "application/json", body: answer }),
  );
  await page.route("**/api/v1/time/resolve", (route) =>
    route.fulfill({ contentType: "application/json", body: fixture("time-kandy.json") }),
  );
  await drawNimali(page, "en");
  await page.getByRole("button", { name: "Find the births" }).click();
  await expect(page.locator("[data-match]")).toHaveCount(3);
}

test("a match opens as a hadahan, filled in but not sent", async ({ page }) => {
  await mockForUse(page);
  // The first window runs 14:00 to 16:13, so the middle is 15:06.
  const first = page.locator("[data-match]").first();
  await expect(first).toContainText("The forms use the middle of this window, 15:06.");
  await first.getByRole("button", { name: "Open as a hadahan" }).click();

  await expect(page).toHaveURL(/\/en\/hadahan$/);
  await expect(page.locator("[data-notice]")).toHaveText(/Filled from your old horoscope/);
  await expect(page.getByLabel("Date of birth")).toHaveValue("1995-04-17");
  await expect(page.getByLabel("Time of birth")).toHaveValue("15:06");
  await expect(page.getByRole("combobox")).toHaveValue(/Colombo/);

  // A reload does not fill the form again: the details were kept for one use.
  await page.reload();
  await expect(page.getByLabel("Date of birth")).toHaveValue("");
  await expect(page.locator("[data-notice]")).toHaveCount(0);
});

test("a match is used as the groom, with the bride left empty", async ({ page }) => {
  const urls: string[] = [];
  page.on("framenavigated", (frame) => urls.push(frame.url()));
  await mockForUse(page);
  await page.locator("[data-match]").last().getByRole("button", { name: "Use as the groom" }).click();

  await expect(page).toHaveURL(/\/en\/porondam$/);
  await expect(page.locator("[data-notice]")).toHaveText(/The groom's details are filled/);
  const groom = page.getByRole("group", { name: "Groom" });
  await expect(groom.getByLabel("Date of birth")).toHaveValue("1995-04-19");
  await expect(groom.getByRole("combobox")).toHaveValue(/Colombo/);
  const bride = page.getByRole("group", { name: "Bride" });
  await expect(bride.getByLabel("Date of birth")).toHaveValue("");

  // No birth details ever appear in an address.
  expect(urls.join(" ")).not.toMatch(/1995|simha|Colombo|1248991/);
});

test("when every match shares a birth star, it links to the birth star match", async ({ page }) => {
  const result = JSON.parse(fixture("kendara-en.json"));
  for (const match of result.matches) match.stars = result.matches[0].stars;
  await mockForUse(page, JSON.stringify(result));

  const box = page.locator("[data-shared-star]");
  await expect(box).toContainText("Every match has the birth star Vishakha, pada 3.");
  await box.getByRole("link", { name: "Match this star as the bride" }).click();
  await expect(page).toHaveURL(/\/en\/porondam\?bride=vishakha\.3$/);
  await expect(page.getByRole("group", { name: "Bride" }).getByLabel("Birth star (nakath)")).toHaveValue("vishakha");
});

test("with no shared star, there is no star box", async ({ page }) => {
  await mockForUse(page);
  await expect(page.locator("[data-shared-star]")).toHaveCount(0);
});

test("a known child birth needs consent before searching a drawing", async ({ page }) => {
  const sent = await mockBackend(page, "en", "kendara-en.json");
  await drawNimali(page, "en");
  await page.locator("#known-date").fill("2017-04-19");
  const submit = page.getByRole("button", { name: "Find the births" });
  await submit.click();
  const consent = page.locator("[data-guardian-consent] input");
  await expect(consent).toBeFocused();
  expect(sent).toHaveLength(0);
  await consent.check();
  await submit.click();
  await expect(page.locator("[data-match]")).toHaveCount(3);
  expect(JSON.parse(sent[0])).toMatchObject({ date: "2017-04-19", guardian_consent: true });
});

test("kendara explains the estimated time before the first suggested birth", async ({ page }) => {
  await mockBackend(page, "en", "kendara-en.json");
  await drawNimali(page, "en");
  await page.getByRole("button", { name: "Find the births" }).click();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("3 possible births");
  await expect(main).toContainText("15 minutes either side");
  await expect(main).not.toContainText("what may change inside it");
  await expect(main.locator("[data-match]").first()).toContainText("estimate");
  expect(await main.innerText()).toMatch(/provisional[\s\S]*17 April 1995/);
});

test("withdrawing consent during a drawing search keeps the result private", async ({ page }) => {
  await mockBackend(page, "en", "kendara-en.json");
  let unblock!: () => void;
  const wait = new Promise<void>((resolve) => { unblock = resolve; });
  await page.route("**/api/v1/kendara/search", async (route) => {
    await wait;
    await route.fallback();
  });
  await drawNimali(page, "en");
  await page.locator("#known-date").fill("2017-04-19");
  const consent = page.locator("[data-guardian-consent] input");
  await consent.check();
  const submit = page.getByRole("button", { name: "Find the births" });
  const started = page.waitForRequest("**/api/v1/kendara/search");
  await submit.click();
  const pending = await started;
  await consent.uncheck();
  unblock();
  await pending.response();
  await expect(submit).toBeEnabled();
  await expect(page.locator("[data-match]")).toHaveCount(0);
});

test("a typed birthplace must be chosen before searching a drawing", async ({ page }) => {
  const sent = await mockBackend(page, "en", "kendara-en.json");
  await drawNimali(page, "en");
  const place = page.getByRole("combobox").and(page.locator("input"));
  await place.fill("London");
  const submit = page.getByRole("button", { name: "Find the births" });
  await submit.click();
  await expect(place).toBeFocused();
  await expect(place).toHaveAttribute("aria-invalid", "true");
  expect(sent).toHaveLength(0);
  await place.clear();
  await submit.click();
  await expect(page.locator("[data-match]")).toHaveCount(3);
});

test("kendara can retry a failed label request without a reload", async ({ page }) => {
  await mockBackend(page, "en", "kendara-en.json");
  await page.route("**/api/v1/labels/*", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto("/en/kendara");
  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toBeVisible();
  const retry = main.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(main.locator("#rashi-lagna")).toBeEnabled();
  await expect(main.getByRole("alert")).toHaveCount(0);
});

test("a missing Colombo lookup cannot hand a different city to the chart", async ({ page }) => {
  await mockBackend(page, "en", "kendara-en.json");
  await page.route("**/api/v1/places?*", (route) =>
    route.fulfill({ contentType: "application/json", body: fixture("places-kandy.json") }),
  );
  await drawNimali(page, "en");
  await page.getByRole("button", { name: "Find the births" }).click();
  const first = page.locator("[data-match]").first();
  await expect(first).toBeVisible();
  await expect(first.getByRole("button", { name: "Open as a hadahan" })).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("choose the birthplace");
});

test("kendara shows the last local day and offsets in a clock-changing window", async ({ page }) => {
  const response = JSON.parse(fixture("kendara-en.json"));
  response.first = "1996-01-01";
  response.last = "1997-01-01"; // exclusive bound
  response.through = "1996-12-31";
  response.place.offset = "UTC+06:00"; // at the search limit, not the May birth
  Object.assign(response.matches[0], {
    text: "24 May 1996 23:52 to 25 May 1996 02:39", minutes: 107,
    start: { local: "1996-05-24T23:52:00+05:30", utc: "1996-05-24T18:22:00Z", date: "1996-05-24", clock: "23:52" },
    end: { local: "1996-05-25T02:39:00+06:30", utc: "1996-05-24T20:09:00Z", date: "1996-05-25", clock: "02:39" },
    middle: { local: "1996-05-25T01:45:30+06:30", utc: "1996-05-24T19:15:30Z", date: "1996-05-25", clock: "01:45" },
  });
  await mockForUse(page, JSON.stringify(response));
  const main = page.getByRole("main");
  await expect(main).not.toContainText("1997");
  await expect(main).not.toContainText("UTC+06:00");
  const first = main.locator("[data-match]").first();
  await expect(first).toContainText("UTC+05:30");
  await expect(first).toContainText("UTC+06:30");
  await expect(first).toContainText("01:45");
});
