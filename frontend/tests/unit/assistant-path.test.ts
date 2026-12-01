import { describe, expect, it } from "vitest";

import { pageFromPath } from "@/lib/assistant/context";

describe("the page name sent to the assistant", () => {
  it("is the address without the language", () => {
    expect(pageFromPath("/en")).toBe("home");
    expect(pageFromPath("/si/porondam/stars/rohini")).toBe("porondam/stars/rohini");
    expect(pageFromPath("/en/changes/saturn-2027-06/mesha")).toBe("changes/saturn-2027-06/mesha");
  });

  it("never holds a share code or a saved item's id", () => {
    expect(pageFromPath("/en/s/Ab3xK9pQ")).toBe("s");
    expect(pageFromPath("/si/my/6f1d2b9e-8a40-4c55-9d3b-0a1b2c3d4e5f")).toBe("my");
    expect(pageFromPath("/en/my")).toBe("my");
  });
});
