import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type Page, expect, test } from "@playwright/test";

import { SUPABASE, standInSupabase } from "./supabase";

/** Buying a full report (docs/23). The backend's answers are stand-ins. */
const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf-8");
const json = (name: string) => ({ contentType: "application/json", body: fixture(name) });
const reply = (status: number, body: unknown) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

const PAYMENT = "3f1c9a52-7d4e-4b0a-9c55-0e6f2b1a8d10";
const SAVED = "8a2d4f6e-1b3c-4d5e-8f70-123456789abc";
const PRICE = { amount: 80_000, currency: "LKR" };
const LOCKED = { paid: false, features: [], paid_reports: true, account: null, price: PRICE, checkout: "mock" };
const FEATURES = ["ai_reading", "ai_explain", "full_detail", "full_pdf"];
const REPORT = {
  kind: "hadahan",
  name: "Nimali",
  birth: { date: "1995-04-19", time: "14:35", place_id: 1241622, lang: "en" },
};
const SAVED_ITEM = { id: SAVED, kind: "hadahan", title: "", created_at: "2026-11-15T08:00:00Z", paid: true };

type Backend = {
  paid: boolean;
  status: string;
  /** The provider's notice, on its way: it arrives before the page next asks. */
  notice: string | null;
  calls: string[];
  bodies: Record<string, unknown>[];
};

/**
 * A backend that unlocks only when a free code is used or the payment is approved. Ending a test
 * payment changes nothing at once: as with the real one, the provider's notice comes apart, and
 * here it has arrived by the time the page asks again. A notice for the wrong amount never counts.
 */
async function standInBackend(page: Page, access: typeof LOCKED | { checkout: null } = LOCKED): Promise<Backend> {
  const state: Backend = { paid: false, status: "pending", notice: null, calls: [], bodies: [] };
  const locked = { ...LOCKED, ...access };
  const now = () => (state.paid ? { ...locked, paid: true, features: FEATURES, account: "guest" } : locked);
  const payment = () => ({
    id: PAYMENT,
    kind: "hadahan",
    status: state.status,
    price: PRICE,
    percent_off: 20,
    amount: { amount: 64_000, currency: "LKR" },
    provider: "mock",
  });
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    state.calls.push(`${request.method()} ${path}`);
    state.bodies.push(body);
    if (path === "/reports/access") return route.fulfill(reply(200, now()));
    if (path === "/coupons/apply") {
      if (body.code === "busy") {
        return route.fulfill(reply(429, { detail: "too many wrong codes: try again in an hour" }));
      }
      const off = { freecode: 100, sidera20: 20 }[String(body.code)];
      if (!off) return route.fulfill(reply(200, { result: "unknown", price: PRICE, new_price: null, discount: null }));
      const left = (PRICE.amount * (100 - off)) / 100;
      return route.fulfill(
        reply(200, {
          result: left ? (locked.checkout ? "discount" : "payment_not_available") : "free",
          percent_off: off,
          price: PRICE,
          discount: { ...PRICE, amount: PRICE.amount - left },
          new_price: { ...PRICE, amount: left },
        }),
      );
    }
    if (path === "/reports/unlock") {
      state.paid = true;
      return route.fulfill(reply(200, { order: {}, saved: SAVED_ITEM, access: now() }));
    }
    if (path === "/checkout") return route.fulfill(reply(201, payment()));
    if (path === `/payments/${PAYMENT}`) {
      if (state.notice) {
        state.status = state.notice;
        state.paid = state.status === "paid";
        state.notice = null;
      }
      return route.fulfill(reply(200, payment()));
    }
    if (path === `/payments/${PAYMENT}/mock`) {
      if (body.delivery !== "wrong_amount") state.notice = String(body.outcome);
      return route.fulfill(reply(202, payment()));
    }
    if (path === "/saved") return route.fulfill(reply(201, { ...SAVED_ITEM, created: true }));
    if (path.startsWith("/labels/")) return route.fulfill(json("labels-en.json"));
    return route.fulfill(reply(404, { detail: "not here" }));
  });
  return state;
}

async function open(page: Page, lang = "en") {
  await page.addInitScript(
    (basket) => sessionStorage.setItem("sidera.buy", basket),
    JSON.stringify({ report: REPORT, kuja: true, back: `/${lang}/hadahan` }),
  );
  await page.goto(`/${lang}/buy`);
}

const order = (page: Page) => page.locator("[data-buy-order]");

async function apply(page: Page, code: string) {
  await order(page).getByLabel("Coupon or discount code").fill(code);
  await order(page).getByRole("button", { name: "Apply" }).click();
}

test("the buying page shows the report, the price and what a code does to it", async ({ page }) => {
  const backend = await standInBackend(page);
  const supabase = await standInSupabase(page);
  await open(page);
  await expect(page.locator("[data-buy-report]")).toContainText("Full hadahan report for Nimali");
  await expect(page.locator("[data-buy-report]")).toContainText("Every Kuja dosha rule, in full");
  await expect(order(page).locator('[data-sum="price"]')).toHaveText("LKR 800");
  await expect(order(page).locator('[data-sum="total"]')).toHaveText("LKR 800");
  await expect(order(page).getByRole("button", { name: "Pay LKR 800" })).toBeVisible();

  await apply(page, "nope");
  await expect(order(page).getByRole("alert")).toHaveText("That code is not right. Check it and try again.");
  await expect(order(page).getByLabel("Coupon or discount code")).toHaveAttribute("aria-invalid", "true");
  await apply(page, "busy");
  await expect(order(page).getByRole("alert")).toContainText("Too many wrong codes");

  await apply(page, "sidera20");
  await expect(order(page).locator("[data-code-applied]")).toContainText("sidera20 applied: 20% off");
  await expect(order(page).locator('[data-sum="discount"]')).toHaveText("− LKR 160");
  await expect(order(page).locator('[data-sum="total"]')).toHaveText("LKR 640");
  await expect(order(page).getByRole("button", { name: "Pay LKR 640" })).toBeVisible();
  await expect(order(page).getByRole("button", { name: "Remove code" })).toBeFocused();

  await order(page).getByRole("button", { name: "Remove code" }).click();
  await expect(order(page).getByLabel("Coupon or discount code")).toBeFocused();
  await expect(order(page).locator('[data-sum="discount"]')).toHaveCount(0);
  await expect(order(page).locator('[data-sum="total"]')).toHaveText("LKR 800");

  // Looking at prices makes no account and buys nothing.
  expect(supabase.calls).toEqual([]);
  expect(backend.calls.filter((call) => /checkout|unlock/.test(call))).toEqual([]);
});

test("a code that leaves nothing to pay unlocks at once, with Google offered after", async ({ page }) => {
  const backend = await standInBackend(page);
  const supabase = await standInSupabase(page);
  await open(page);
  await apply(page, "freecode");
  await expect(order(page).locator('[data-sum="total"]')).toHaveText("LKR 0");
  await order(page).getByRole("button", { name: "Unlock the report" }).click();

  const done = page.locator("[data-buy-done]");
  await expect(done.getByRole("heading", { name: "Your full report is unlocked" })).toBeVisible();
  await expect(done.locator("[data-save-google] h2")).toBeVisible();
  expect(supabase.guests()).toBe(1); // a guest, with nothing asked
  expect(backend.calls).not.toContain("POST /checkout");
  // Optional: going on without it opens the report.
  const skip = done.getByRole("link", { name: "Continue without signing in" });
  await expect(done.getByRole("link", { name: "Open the report" })).toHaveAttribute("href", `/en/my/${SAVED}`);
  await expect(skip).toHaveAttribute("href", `/en/my/${SAVED}`);
  await done.getByRole("button", { name: "Sign in with Google" }).click();
  await page.waitForURL(`${SUPABASE}/google*`); // linked to the same guest
  expect(supabase.calls.some((call) => call.includes("identities/authorize"))).toBe(true);
});

test("an amount to pay goes through the payment before anything unlocks", async ({ page }) => {
  const backend = await standInBackend(page);
  await standInSupabase(page);
  await open(page);
  await apply(page, "sidera20");
  await expect(order(page).locator("[data-test-mode]")).toContainText("no money is taken");
  await order(page).getByRole("button", { name: "Pay LKR 640" }).click();

  await expect(page).toHaveURL(new RegExp(`/en/buy/test-payment\\?payment=${PAYMENT}$`));
  const test = page.locator("[data-test-payment]");
  await expect(test).toContainText("no money is taken and no card is asked for");
  await expect(test.locator('[data-sum="total"]')).toHaveText("LKR 640");
  expect(backend.paid).toBe(false);
  expect(backend.bodies[backend.calls.indexOf("POST /checkout")]).toEqual({ report: REPORT, code: "sidera20" });

  await test.getByRole("button", { name: "Approve the test payment" }).click();
  await expect(page.locator("[data-buy-done]")).toContainText("Full hadahan report for Nimali is open");
  expect(backend.calls).toContain("POST /saved");
});

for (const [button, title] of [
  ["Decline it", "The payment did not go through"],
  ["Cancel and go back", "The payment was cancelled"],
]) {
  test(`"${button}" unlocks nothing`, async ({ page }) => {
    const backend = await standInBackend(page);
    await standInSupabase(page);
    await open(page);
    await order(page).getByRole("button", { name: "Pay LKR 800" }).click();
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.locator("[data-buy-done]")).toHaveCount(0);
    expect(backend.calls).not.toContain("POST /saved");
    await page.getByRole("link", { name: "Back to the order" }).click();
    await expect(order(page).getByRole("button", { name: "Pay LKR 800" })).toBeVisible();
  });
}

test("opening the done page by hand unlocks nothing", async ({ page }) => {
  await standInBackend(page);
  await standInSupabase(page);
  await page.goto("/en/buy/done");
  await expect(page.locator('[data-payment="gone"]')).toBeVisible();
  await expect(page.locator("[data-buy-done]")).toHaveCount(0);
});

test("with no way to pay, the report says it stays locked", async ({ page }) => {
  await standInBackend(page, { checkout: null });
  await open(page);
  await expect(order(page).locator("[data-buy-closed]")).toContainText("stays locked");
  await expect(order(page).locator("[data-buy-now]")).toHaveCount(0);
  await apply(page, "sidera20");
  await expect(order(page).locator('[data-sum="total"]')).toHaveText("LKR 640");
  await expect(order(page).locator("[data-buy-now]")).toHaveCount(0);
  await order(page).getByRole("button", { name: "Remove code" }).click();
  await apply(page, "freecode");
  await expect(order(page).getByRole("button", { name: "Unlock the report" })).toBeVisible();
});

test("without a report, the page says how to choose one", async ({ page }) => {
  await standInBackend(page);
  await page.goto("/en/buy");
  await expect(page.locator("[data-buy-empty]")).toContainText("Choose a report first");
});

test("the buying page fits a phone in both languages and both themes", async ({ page }) => {
  await standInBackend(page);
  await page.setViewportSize({ width: 360, height: 800 });
  for (const lang of ["en", "si"]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await open(page, lang);
      await expect(page.locator("[data-buy-order]")).toBeVisible();
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(wide).toBeLessThanOrEqual(0);
    }
  }
});

/**
 * Buying without leaving the report: "Buy this report" opens the order over the page, and the
 * code, the payment and the result all happen there.
 */
async function openOnReport(page: Page) {
  const backend = await standInBackend(page);
  const supabase = await standInSupabase(page);
  // Registered after the stand-in above, so these answer first.
  await page.route("**/api/v1/places?*", (route) => route.fulfill(json("places-kandy.json")));
  await page.route("**/api/v1/time/resolve", (route) => route.fulfill(json("time-kandy.json")));
  await page.route("**/api/v1/forecast", (route) => route.fulfill(json("forecast-en.json")));
  await page.route("**/api/v1/changes/personal", (route) => route.fulfill(json("changes-personal-en.json")));
  await page.route("**/api/v1/hadahan", (route) => route.fulfill(json("hadahan-en.json")));
  await page.goto("/en/hadahan");
  await page.getByLabel(/Name/).fill("Nimali");
  await page.getByLabel("Date of birth").fill("1995-04-19");
  await page.getByLabel("Time of birth").fill("14:35");
  await page.getByRole("combobox").fill("kandy");
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: "Show my hadahan" }).click();
  await expect(page.locator('[data-version="free"]').first()).toBeVisible();
  await page.getByRole("button", { name: "Get the full report" }).first().click();
  const dialog = page.locator("[data-buy-dialog]");
  await expect(dialog.getByRole("heading", { name: "Buy the full report" })).toBeVisible();
  return { backend, supabase, dialog };
}

test("a free code unlocks the report in place, without leaving its page", async ({ page }) => {
  const { backend, supabase, dialog } = await openOnReport(page);
  await expect(dialog.locator("[data-buy-report]")).toContainText("Full hadahan report for Nimali");
  await expect(dialog.locator('[data-sum="total"]')).toHaveText("LKR 800");
  expect(supabase.calls).toEqual([]); // looking makes no account

  await apply(page, "freecode");
  await expect(dialog.locator('[data-sum="total"]')).toHaveText("LKR 0");
  await dialog.getByRole("button", { name: "Unlock the report" }).click();
  await expect(dialog).toHaveAttribute("data-buy-dialog", "done");
  await expect(dialog.getByRole("heading", { name: "Your full report is unlocked" })).toBeFocused();
  await expect(dialog).toContainText("is open on this page now");
  await expect(dialog.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  expect(supabase.guests()).toBe(1);
  expect(backend.calls).not.toContain("POST /checkout");

  await dialog.getByRole("button", { name: "Read the full report" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/en\/hadahan$/);
  await expect(page.locator('[data-version="full"]').first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Get the full report" })).toHaveCount(0);
});

test("an amount to pay is paid in the same dialog, and only then unlocks", async ({ page }) => {
  const { backend, dialog } = await openOnReport(page);
  await apply(page, "sidera20");
  await dialog.getByRole("button", { name: "Pay LKR 640" }).click();
  await expect(dialog.getByRole("heading", { name: "Test payment" })).toBeFocused();
  await expect(dialog.locator("[data-test-payment]")).toContainText("no money is taken");
  expect(backend.paid).toBe(false);
  await expect(page.locator('[data-version="free"]').first()).toBeAttached();

  await dialog.getByRole("button", { name: "Approve the test payment" }).click();
  await expect(dialog).toHaveAttribute("data-buy-dialog", "done");
  expect(backend.calls).toContain("POST /saved");
  await dialog.getByRole("button", { name: "Continue without signing in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-version="full"]').first()).toBeVisible();
  await expect(page).toHaveURL(/\/en\/hadahan$/);
});

for (const [button, title] of [
  ["Decline it", "The payment did not go through"],
  ["Cancel and go back", "The payment was cancelled"],
]) {
  test(`in the dialog, "${button}" unlocks nothing and keeps the order`, async ({ page }) => {
    const { backend, dialog } = await openOnReport(page);
    await apply(page, "sidera20");
    await dialog.getByRole("button", { name: "Pay LKR 640" }).click();
    await dialog.getByRole("button", { name: button }).click();
    await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
    await expect(dialog).toContainText("nothing was charged");
    expect(backend.calls).not.toContain("POST /saved");

    // The code is still applied when trying again.
    await dialog.getByRole("button", { name: "Try again" }).click();
    await expect(dialog.getByRole("button", { name: "Pay LKR 640" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-version="free"]').first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Get the full report" }).first()).toBeFocused();
  });
}

test("the test payment can tell the server late, and still unlocks", async ({ page }) => {
  const { backend, dialog } = await openOnReport(page);
  await dialog.getByRole("button", { name: "Pay LKR 800" }).click();
  await dialog.getByLabel("How the test provider tells the site").selectOption({ label: "Late, after a few seconds" });
  await dialog.getByRole("button", { name: "Approve the test payment" }).click();
  await expect(dialog).toHaveAttribute("data-buy-dialog", "done");
  expect(backend.bodies[backend.calls.indexOf(`POST /payments/${PAYMENT}/mock`)]).toEqual({
    outcome: "paid",
    delivery: "late",
  });
});

test("the test payment opens as its own page, as a provider's page does, and comes back", async ({ page }) => {
  const { backend, dialog } = await openOnReport(page);
  await apply(page, "sidera20");
  await dialog.getByRole("button", { name: "Pay LKR 640" }).click();
  await dialog.getByRole("button", { name: "Open the test payment as its own page" }).click();

  await expect(page).toHaveURL(new RegExp(`/en/buy/test-payment\\?payment=${PAYMENT}$`));
  const test = page.locator("[data-test-payment]");
  await expect(test.locator('[data-sum="total"]')).toHaveText("LKR 640");
  await expect(test.getByRole("button", { name: "Open the test payment as its own page" })).toHaveCount(0);
  expect(backend.paid).toBe(false);

  await test.getByRole("button", { name: "Approve the test payment" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/buy/done\\?payment=${PAYMENT}$`));
  await expect(page.locator("[data-buy-done]")).toContainText("Full hadahan report for Nimali is open");
});

test("the buying dialog fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const { dialog } = await openOnReport(page);
  // Once it has come up from the bottom.
  await dialog.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
  const box = await dialog.boundingBox();
  expect(box?.width).toBeLessThanOrEqual(360);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(800);
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
});

test("approval sends the exact buyer's copy before a late notice can outlive the tab", async ({ page }) => {
  const { backend, dialog } = await openOnReport(page);
  await dialog.getByRole("button", { name: "Pay LKR 800" }).click();
  const protectedSave = page.waitForRequest((request) => request.url().endsWith("/api/v1/saved"), { timeout: 12000 });
  await dialog.getByRole("button", { name: "Approve the test payment" }).click();
  const save = await protectedSave;
  await expect(dialog).toHaveAttribute("data-buy-dialog", "done");
  expect(save.headers()["x-sidera-payment"]).toBe(PAYMENT);
  expect(save.postDataJSON()).toEqual(backend.bodies[backend.calls.indexOf("POST /checkout")].report);
  expect(backend.calls.indexOf("POST /saved")).toBeLessThan(backend.calls.indexOf(`POST /payments/${PAYMENT}/mock`));
});

test("after a cleared tab the receipt opens the exact buyer's saved report", async ({ page }) => {
  await standInBackend(page);
  await standInSupabase(page);
  await page.route(`**/api/v1/payments/${PAYMENT}`, (route) =>
    route.fulfill(reply(200, { status: "paid", id: PAYMENT, order_id: "order", saved_id: SAVED })),
  );
  await page.goto(`/en/buy/done?payment=${PAYMENT}`);
  await expect(page.locator("[data-payment=paid] a").first()).toHaveAttribute("href", `/en/my/${SAVED}`);
});

test("an unsaved coupon unlock never promises a copy in My reports", async ({ page }) => {
  const backend = await standInBackend(page);
  await standInSupabase(page);
  await page.route("**/api/v1/reports/unlock", (route) => {
    // The subsequent access check must return the order that the coupon just created.
    backend.paid = true;
    return route.fulfill(reply(200, { saved: null, access: { ...LOCKED, account: "google", features: FEATURES, paid: true } }));
  });
  await open(page);
  await apply(page, "freecode");
  await order(page).getByRole("button", { name: "Unlock the report" }).click();
  await expect(page.locator("[data-buy-done]")).toContainText("could not save");
  await expect(page.locator("[data-buy-done]")).not.toContainText("kept in your Google account");
});

for (const lang of ["en", "si"]) {
  test("the standalone checkout says when readings are unavailable in " + lang, async ({ page }) => {
    await standInBackend(page);
    await standInSupabase(page);
    await open(page, lang);
    const card = page.locator("[data-buy-report]");
    await expect(card).toBeVisible();
    await expect(card).not.toContainText("25 ");
    await expect(card).toContainText(lang === "en"
      ? "AI readings and Explain buttons are unavailable here."
      : "මෙහි AI කියවීම් සහ පැහැදිලි කිරීමේ බොත්තම් ලබා ගත නොහැක.");
    await expect(card).toContainText(lang === "en" ? "Length varies" : "පිටු ගණන වෙනස් වේ");
  });
}
