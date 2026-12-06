import { describe, expect, it } from "vitest";

import { lagnaFrom, rashiGlyph } from "@/lib/rashi";

describe("rashiGlyph", () => {
  it("gives the numbered glyph file for a sign", () => {
    expect(rashiGlyph("simha")).toBe("/images/glyphs/rashi-05-simha.svg");
    expect(rashiGlyph("meena")).toBe("/images/glyphs/rashi-12-meena.svg");
  });

  it("gives nothing for an unknown sign", () => {
    expect(rashiGlyph("leo")).toBeUndefined();
  });
});

describe("lagnaFrom", () => {
  it("works the lagna back from a planet's sign and house", () => {
    expect(lagnaFrom("meena", 8)).toBe("simha");
    expect(lagnaFrom("simha", 1)).toBe("simha");
    expect(lagnaFrom("mesha", 2)).toBe("meena");
  });
});
