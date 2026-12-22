import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SAVE_LOCK,
  birthOf,
  deleteEverything,
  keepLabel,
  keepOf,
  keepReminder,
  listSaved,
  matchOf,
  onAccountChange,
  mergeGuest,
  saveReport,
  signOutEverywhere,
  signOutHere,
} from "@/lib/account";
import type { ReportRequest } from "@/lib/report";
import en from "@/messages/en.json";
import si from "@/messages/si.json";

// Supabase itself is not reached in unit tests: these stand in for lib/supabase.ts.
const auth = vi.hoisted(() => ({
  token: null as string | null,
  guests: 0,
  signOut: vi.fn<(options: unknown) => Promise<{ error: Error | null }>>(async () => ({ error: null })),
}));

vi.mock("@/lib/supabase", () => ({
  signInConfigured: () => true,
  accessToken: async () => auth.token,
  signedInToken: async () => {
    if (!auth.token) {
      auth.guests += 1;
      auth.token = `guest.token.${auth.guests}`;
    }
    return auth.token;
  },
  supabase: async () => ({
    auth: {
      signOut: async (options: unknown) => {
        auth.token = null;
        return auth.signOut(options);
      },
    },
  }),
}));

beforeEach(() => {
  auth.token = null;
  auth.guests = 0;
  auth.signOut.mockClear();
});

describe("a saved request back in the forms' shape", () => {
  it("drops empty fields and the language", () => {
    expect(
      birthOf({
        date: "1995-04-19",
        time: "14:35",
        place_id: 1241622,
        latitude: null,
        longitude: null,
        timezone: null,
        fold: null,
        lang: "si",
      } as Parameters<typeof birthOf>[0]),
    ).toEqual({ date: "1995-04-19", time: "14:35", place_id: 1241622 });
  });

  it("keeps a full person and a quick one apart", () => {
    const match = matchOf({
      bride: { name: "Nimali", date: "1995-04-19", time: "14:35", place_id: 1, latitude: null },
      groom: { name: "", nakshatra: "rohini", pada: 1 },
      lang: "en",
    } as Parameters<typeof matchOf>[0]);
    expect(match).toEqual({
      bride: { name: "Nimali", date: "1995-04-19", time: "14:35", place_id: 1 },
      groom: { name: "", nakshatra: "rohini", pada: 1 },
    });
  });
});

describe("My reports text", () => {
  it("has every line in both languages", () => {
    expect(Object.keys(si.saved).sort()).toEqual(Object.keys(en.saved).sort());
    expect(si.nav.myReports).toBeTruthy();
    expect(si.saved.savedOn).toContain("{date}");
    expect(si.saved.signedInAs).toContain("{email}");
    expect(si.footer.signIn).toBeTruthy();
  });
});

describe("saving from two tabs at once", () => {
  const body = { kind: "hadahan", name: "", birth: {} } as unknown as ReportRequest;
  const created = { id: "a", created: true };

  afterEach(() => vi.unstubAllGlobals());

  /** A fetch that answers only when told to, and counts the requests sent so far. */
  function heldFetch() {
    const answers: (() => void)[] = [];
    const fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          answers.push(() => resolve(new Response(JSON.stringify(created), { status: 201 })));
        }),
    );
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("window", new EventTarget());
    return { fetch, answer: (n: number) => answers[n]() };
  }

  it("sends the second save only after the first answers, so both use one account", async () => {
    vi.stubGlobal("navigator", {});
    const { fetch, answer } = heldFetch();
    const first = saveReport(body);
    const second = saveReport(body);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetch).toHaveBeenCalledTimes(1); // the first sign in is not kept yet
    answer(0);
    await first;
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    answer(1);
    await expect(second).resolves.toEqual(created);
    expect(auth.guests).toBe(1);
  });

  it("a failed save does not hold up the next one", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("{}", { status: 500 }))
        .mockResolvedValueOnce(new Response(JSON.stringify(created), { status: 201 })),
    );
    await expect(saveReport(body)).rejects.toThrow();
    await expect(saveReport(body)).resolves.toEqual(created);
  });

  it("uses the browser's lock, which every tab shares", async () => {
    const request = vi.fn((_name: string, work: () => Promise<unknown>) => work());
    vi.stubGlobal("navigator", { locks: { request } });
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(created), { status: 201 })));
    await expect(saveReport(body)).resolves.toEqual(created);
    expect(request).toHaveBeenCalledWith(SAVE_LOCK, expect.any(Function));
  });
});

describe("the sign in goes with every account call", () => {
  afterEach(() => vi.unstubAllGlobals());

  function recordedFetch(...statuses: number[]) {
    const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => {
      const status = statuses.shift() ?? 200;
      const body = status === 200 || status === 201 ? { id: "a", created: true, reports: [] } : {};
      return new Response(JSON.stringify(body), { status });
    });
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("window", new EventTarget());
    const token = (n: number) => new Headers(fetch.mock.calls[n][1]?.headers).get("X-Sidera-Token");
    return { fetch, token };
  }

  const body = { kind: "hadahan", name: "", birth: {} } as unknown as ReportRequest;

  it("the first save signs in as a guest and sends the token", async () => {
    const { fetch, token } = recordedFetch(201);
    await saveReport(body);
    expect(auth.guests).toBe(1);
    expect(fetch.mock.calls[0][0]).toBe("/api/v1/saved");
    expect(token(0)).toBe("guest.token.1");
  });

  it("reading never signs in, and sends no token when nobody is signed in", async () => {
    const { token } = recordedFetch(200);
    await expect(listSaved()).resolves.toMatchObject({ reports: [] });
    expect(auth.guests).toBe(0);
    expect(token(0)).toBeNull();
  });

  it("a refused token signs this browser out, and a save tries once more as a new guest", async () => {
    auth.token = "old.guest.token";
    const { fetch, token } = recordedFetch(401, 201);
    await saveReport(body);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(token(0)).toBe("old.guest.token");
    expect(token(1)).toBe("guest.token.1");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps the current form on first guest creation while saved and private views refresh", () => {
    vi.stubGlobal("window", new EventTarget());
    const form = vi.fn(), saved = vi.fn(), privateView = vi.fn();
    const stop = [onAccountChange(form, false, true), onAccountChange(saved, true), onAccountChange(privateView)];
    const guest = JSON.stringify({ user: { id: "a", is_anonymous: true } });
    const change = (oldValue: string | null, newValue: string | null) =>
      window.dispatchEvent(Object.assign(new Event("storage"), { key: "sb-test-auth-token", oldValue, newValue }));
    change(null, guest);
    expect(form).not.toHaveBeenCalled();
    expect(saved).toHaveBeenCalledOnce();
    expect(privateView).toHaveBeenCalledOnce();
    change(guest, null);
    change(null, "invalid");
    change(null, JSON.stringify({ user: { id: "b", is_anonymous: false } }));
    change(guest, JSON.stringify({ user: { id: "b", is_anonymous: true } }));
    expect(form).toHaveBeenCalledTimes(4);
    stop.forEach((unsubscribe) => unsubscribe());
  });

  it("ignores token renewal, invalidates account changes and unsubscribes", () => {
    vi.stubGlobal("window", new EventTarget());
    const reload = vi.fn();
    const stop = onAccountChange(reload);
    const storage = (key: string | null, before: string | null, after: string | null) => {
      const event = Object.assign(new Event("storage"), { key, oldValue: before, newValue: after });
      window.dispatchEvent(event);
    };
    const authKey = "sb-test-auth-token";
    const guest = JSON.stringify({ user: { id: "a", is_anonymous: true } });
    const first = JSON.stringify({ user: { id: "a", is_anonymous: false } });
    const second = JSON.stringify({ user: { id: "b", is_anonymous: false } });
    storage("theme", null, "light");
    storage(authKey, first, JSON.stringify({ ...JSON.parse(first), expires_at: 123 }));
    window.dispatchEvent(new Event("focus"));
    expect(reload).not.toHaveBeenCalled();
    storage(authKey, guest, first);
    storage(authKey, first, second);
    storage(authKey, second, null);
    storage(null, null, null);
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    expect(reload).toHaveBeenCalledTimes(5);
    stop();
    storage(authKey, second, null);
    expect(reload).toHaveBeenCalledTimes(5);
  });

  it("a late refusal cannot sign out a different account or repeat a save on it", async () => {
    auth.token = "old.token";
    const { fetch } = recordedFetch(201);
    fetch.mockImplementationOnce(async () => {
      auth.token = "fresh.token";
      return new Response(null, { status: 401 });
    });
    await expect(saveReport(body)).rejects.toMatchObject({ status: 401 });
    expect(auth.token).toBe("fresh.token");
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("a refusal to delete does not claim that all the reports were wiped", async () => {
    auth.token = "expired.token";
    recordedFetch(401);
    await expect(deleteEverything()).rejects.toMatchObject({ status: 401 });
  });

  it.each(["global", "local"])("reports a failed %s sign out", async (scope) => {
    vi.stubGlobal("window", new EventTarget());
    auth.signOut.mockResolvedValueOnce({ error: new Error("offline") });
    await expect(scope === "local" ? signOutHere() : signOutEverywhere()).rejects.toThrow("offline");
  });

  it("a refused token on a read signs out and does not loop", async () => {
    auth.token = "old.guest.token";
    const { fetch } = recordedFetch(401);
    await expect(listSaved()).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(auth.token).toBeNull();
  });
});

describe("moving a guest and signing out", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the Google sign in in the header and the guest's in the body", async () => {
    auth.token = "google.access.token";
    const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
      async () => new Response(JSON.stringify({ moved: 2, saved: 5 }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("window", new EventTarget());
    await expect(mergeGuest("guest.access.token")).resolves.toEqual({ moved: 2, saved: 5 });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("/api/v1/me/merge-guest");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("X-Sidera-Token")).toBe("google.access.token");
    expect(JSON.parse(String(init?.body))).toEqual({ guest_token: "guest.access.token" });
    expect(auth.guests).toBe(0); // never signs in as a new guest
  });

  it("signs out of this phone, or everywhere", async () => {
    vi.stubGlobal("window", new EventTarget());
    await signOutHere();
    await signOutEverywhere();
    expect(auth.signOut.mock.calls).toEqual([[{ scope: "local" }], [{ scope: "global" }]]);
  });
});

describe("how long a saved report is kept (docs/18, section 3)", () => {
  const saved = "2026-11-15T08:00:00Z";
  const expires = "2026-11-22T08:00:00Z"; // 7 days after saving
  const at = (iso: string) => new Date(iso);

  it("a paid report is kept for good", () => {
    expect(keepOf({ paid: true, expires_at: null }, at(saved))).toEqual({ kind: "paid" });
    expect(keepLabel({ kind: "paid" }, en.saved)).toBe("Paid");
    expect(keepReminder({ kind: "paid" }, en.saved)).toBeNull();
  });

  it("a free report counts the days left up, and asks to be kept with 2 days or less", () => {
    const free = { paid: false, expires_at: expires };
    expect(keepOf(free, at(saved))).toEqual({ kind: "free", days: 7, soon: false });
    expect(keepOf(free, at("2026-11-17T09:00:00Z"))).toEqual({ kind: "free", days: 5, soon: false });
    expect(keepOf(free, at("2026-11-19T08:00:00Z"))).toEqual({ kind: "free", days: 3, soon: false });
    expect(keepOf(free, at("2026-11-20T08:00:00Z"))).toEqual({ kind: "free", days: 2, soon: true });
    expect(keepOf(free, at("2026-11-22T07:59:00Z"))).toEqual({ kind: "free", days: 1, soon: true });
    // Past its time (the page was open while it was deleted): never "0 days".
    expect(keepOf(free, at("2026-11-23T08:00:00Z"))).toEqual({ kind: "free", days: 1, soon: true });
  });

  it("labels and reminders, in English and Sinhala", () => {
    const five = { kind: "free", days: 5, soon: false } as const;
    const two = { kind: "free", days: 2, soon: true } as const;
    const one = { kind: "free", days: 1, soon: true } as const;
    expect(keepLabel(five, en.saved)).toBe("Free · deleted in 5 days");
    expect(keepLabel(one, en.saved)).toBe("Free · deleted in 1 day");
    expect(keepReminder(five, en.saved)).toBeNull();
    expect(keepReminder(two, en.saved)).toBe("Deleted in 2 days. Get the full report to keep it.");
    expect(keepReminder(one, en.saved)).toBe("Deleted in 1 day. Get the full report to keep it.");
    expect(keepLabel(five, si.saved)).toContain("5");
    expect(keepReminder(two, si.saved)).toContain("2");
    expect(en.saved.keepNote).not.toMatch(/match each other|explanation/);
    expect(en.saved.keepNote).toContain("can be compared");
  });
});
