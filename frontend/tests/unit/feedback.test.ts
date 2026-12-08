import { describe, expect, it } from "vitest";

import { KINDS, cameFrom, feedbackPath, fitWithin, isAcceptedType, kindInAddress, pageInAddress } from "@/lib/feedback";
import en from "@/messages/en.json";
import si from "@/messages/si.json";

describe("the feedback page's address", () => {
  it("can choose the kind", () => {
    expect(feedbackPath("en")).toBe("/en/feedback");
    expect(feedbackPath("si", "payment")).toBe("/si/feedback?kind=payment");
    expect(kindInAddress("?kind=payment")).toBe("payment");
    expect(kindInAddress("?kind=praise")).toBeNull();
    expect(kindInAddress("")).toBeNull();
  });

  it("names the page the visitor was on, by its path alone", () => {
    expect(feedbackPath("en", undefined, "/en/hadahan")).toBe("/en/feedback?from=%2Fen%2Fhadahan");
    expect(feedbackPath("en", "payment", "/en/buy/done")).toBe("/en/feedback?kind=payment&from=%2Fen%2Fbuy%2Fdone");
    expect(feedbackPath("en", undefined, "//evil.example/x")).toBe("/en/feedback");
    expect(pageInAddress("?from=%2Fen%2Fhadahan")).toBe("/en/hadahan");
    expect(pageInAddress("?from=https%3A%2F%2Fevil.example")).toBe("");
    expect(pageInAddress("?from=%2Fen%2Fporondam%3Fbride%3Danuradha.2")).toBe("");
    expect(pageInAddress("")).toBe("");
  });
});

describe("cameFrom", () => {
  const origin = "https://sidera.lk";

  it("keeps only the path of a page on this site", () => {
    expect(cameFrom("https://sidera.lk/en/hadahan", origin)).toBe("/en/hadahan");
    expect(cameFrom("https://sidera.lk/en/porondam?bride=anuradha.2&groom=rohini.1#result", origin)).toBe(
      "/en/porondam",
    );
  });

  it("leaves out other sites, the feedback page itself and nothing at all", () => {
    expect(cameFrom("https://www.google.com/search?q=sidera", origin)).toBe("");
    expect(cameFrom("https://sidera.lk/si/feedback", origin)).toBe("");
    expect(cameFrom("", origin)).toBe("");
  });
});

describe("pictures", () => {
  it("are drawn at most 1600 pixels long, never larger than they are", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(1080, 2400)).toEqual({ width: 720, height: 1600 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("are PNG, JPEG or WebP only", () => {
    expect(isAcceptedType("image/png")).toBe(true);
    expect(isAcceptedType("image/jpeg")).toBe(true);
    expect(isAcceptedType("image/webp")).toBe(true);
    expect(isAcceptedType("image/gif")).toBe(false);
    expect(isAcceptedType("application/pdf")).toBe(false);
  });
});

describe("the dropdown", () => {
  it("names every kind in both languages", () => {
    for (const kind of KINDS) {
      expect(en.feedback.kinds[kind]).toBeTruthy();
      expect(si.feedback.kinds[kind]).toBeTruthy();
    }
  });
});
