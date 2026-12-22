import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { OPEN_ACCESS } from "./access";

const fixture = (key: string) =>
  JSON.parse(readFileSync(join(__dirname, "fixtures", key + ".json"), "utf-8"));

for (const lang of ["en", "si"]) {
  for (const path of ["hadahan", "porondam", "buy"]) {
    test("a long unbroken name fits the " + lang + " " + path + " result", async ({ page }) => {
      const name = (lang === "en" ? "JayawardenaSamarasinghe" : "ජයවර්ධනසමරසිංහ").repeat(6).slice(0, 60);
      const birth = { date: "1995-04-19", time: "14:35", place_id: 1241622 };
      const result = fixture("porondam-full-" + lang);
      const request = {
        bride: { ...birth, name },
        groom: { ...birth, date: "1992-08-03", time: "10:00", name },
      };
      result.bride.name = name;
      result.groom.name = name;
      const data = {
        "astronomia.porondam": { lang, request, result },
        "astronomia.hadahan": { lang, name, placeLabel: "Kandy", request: birth, result: fixture("hadahan-" + lang) },
        "sidera.buy": { report: { kind: "hadahan", name, birth: { ...birth, lang } }, kuja: true, back: "/" + lang + "/hadahan" },
      };
      await page.addInitScript((entries) => {
        for (const [key, value] of Object.entries(entries)) sessionStorage.setItem(key, JSON.stringify(value));
      }, data);
      // Optional secondary panels are outside this width check. Do not contact
      // a server while rendering the recorded response.
      await page.route("**/api/v1/**", r => r.fulfill({ status: 503, json: { detail: "offline" } }));
      await page.route("**/api/v1/labels/*", r => r.fulfill({ json: fixture("labels-" + lang) }));
      await page.route("**/api/v1/reports/access", r => r.fulfill({
        json: { ...OPEN_ACCESS, paid_reports: true, paid: true, account: "guest", checkout: "mock" },
      }));
      await page.goto("/" + lang + "/" + path);
      await expect(page.locator("main")).toContainText(name);
      await page.evaluate(() => document.fonts.ready);
      const extraWidth = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(extraWidth).toBeLessThanOrEqual(1);
    });
  }
}
