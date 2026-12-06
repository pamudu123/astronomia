import { describe, expect, it } from "vitest";

import { moonOnDate, moonShadow } from "@/lib/moon";
import { NAKSHATRA } from "@/lib/nakshatra";

describe("moonOnDate", () => {
  it("gives the phase and birth star of a known night", () => {
    // 15 March 1995: full moon on the 17th; the backend puts the Moon in Magha that morning.
    const moon = moonOnDate("1995-03-15")!;
    expect(moon.phase).toBe("full");
    expect(moon.lit).toBeGreaterThan(90);
    expect(NAKSHATRA[moon.star].key).toBe("magha");
  });

  it("finds new and quarter moons", () => {
    expect(moonOnDate("2000-01-06")!.phase).toBe("new");
    expect(moonOnDate("2000-01-06")!.lit).toBeLessThan(3);
    // First quarter on 14 January 2000, last quarter on 28 January 2000.
    expect(moonOnDate("2000-01-14")!.phase).toBe("firstQuarter");
    expect(moonOnDate("2000-01-28")!.phase).toBe("lastQuarter");
  });

  it("names no moon without a whole date", () => {
    expect(moonOnDate("")).toBeNull();
    expect(moonOnDate("1995-03")).toBeNull();
    expect(moonOnDate("1995-13-01")).toBeNull();
  });

  it("always names one of the 27 stars", () => {
    for (let day = 1; day <= 28; day++) {
      const star = moonOnDate(`2024-02-${String(day).padStart(2, "0")}`)!.star;
      expect(star).toBeGreaterThanOrEqual(0);
      expect(star).toBeLessThan(27);
    }
  });
});

describe("moonShadow", () => {
  it("covers the left edge while waxing and the right edge while waning", () => {
    expect(moonShadow(5, 50, 50, 40)).toMatch(/^M50 10A40 40 0 0 0 50 90/);
    expect(moonShadow(20, 50, 50, 40)).toMatch(/^M50 10A40 40 0 0 1 50 90/);
  });
});
