import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchReport, reportFileName } from "@/lib/report";

vi.mock("@/lib/paid", () => ({ accountHeaders: async () => ({ "X-Sidera-Token": "a.b.c" }) }));

const REPORT = { kind: "hadahan", name: "", birth: {} } as never;

describe("fetchReport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the sign in, so the account that paid gets its full report", async () => {
    const send = vi.fn<typeof fetch>(async () => new Response("%PDF"));
    vi.stubGlobal("fetch", send);
    await fetchReport(REPORT);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("/api/v1/reports/pdf");
    expect((init!.headers as Record<string, string>)["X-Sidera-Token"]).toBe("a.b.c");
  });

  it("names the file by the version, the kind and the names on it", () => {
    expect(reportFileName(REPORT, "free")).toBe("sidera_free_hadahan.pdf");
    expect(reportFileName({ kind: "hadahan", name: " Nimali  Perera ", birth: {} } as never, "pro")).toBe(
      "sidera_pro_hadahan_Nimali-Perera.pdf",
    );
    const match = (bride: string, groom: string) =>
      ({ kind: "porondam", match: { bride: { name: bride }, groom: { name: groom } } }) as never;
    expect(reportFileName(match("Nimali", "Kasun"), "pro")).toBe("sidera_pro_porondam_Nimali_Kasun.pdf");
    expect(reportFileName(match("", "Kasun"), "free")).toBe("sidera_free_porondam_Kasun.pdf");
    // Nothing a file system refuses; Sinhala names stay as written.
    expect(reportFileName(match("නිමාලි", 'A/B:"C"\\D'), "free")).toBe("sidera_free_porondam_නිමාලි_A-B-C-D.pdf");
  });
});
