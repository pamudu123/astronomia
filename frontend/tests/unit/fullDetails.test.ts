import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchPersonalYear } from "@/lib/yearly";
import { fetchWedding } from "@/lib/wedding";

vi.mock("@/lib/paid", () => ({
  accountHeaders: async () => ({ "X-Sidera-Token": "test-user" }),
}));

const birth = { date: "1995-04-19", time: "14:35", place_id: 1241622 };

describe("access to the full report", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["wedding", "personal year"])("sends the current account for the %s", async (part) => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}));
    vi.stubGlobal("fetch", send);
    if (part === "wedding") {
      await fetchWedding(
        { bride: { ...birth, name: "Test" }, groom: { ...birth, name: "Other" } },
        { months: 3, ceremonies: ["poruwa"] },
        "si",
      );
    } else {
      await fetchPersonalYear(2027, birth, "si", "Test");
    }
    const [url, init] = send.mock.calls[0];
    expect(new Headers(init?.headers).get("X-Sidera-Token")).toBe("test-user");
    expect(String(url)).not.toContain("test-user");
    expect(JSON.parse(String(init?.body))).toMatchObject(
      part === "wedding" ? { bride: { name: "Test" }, lang: "si" } : { name: "Test", lang: "si" },
    );
  });
});
