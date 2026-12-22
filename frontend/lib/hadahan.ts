import type { components } from "./api-types";
import type { MarriageLabels } from "./deeper";
import type { Locale } from "./i18n";
import { SEARCH_TIMEOUT_MS } from "./request";

export type Hadahan = components["schemas"]["HadahanResponse"];
/** A shared result: the birth moment, place and time block are null when the sender hid them. */
export type SharedHadahanResult = components["schemas"]["SharedHadahanResult"];
/** Either one: the result screens read only what both have. */
export type AnyHadahan = Hadahan | SharedHadahanResult;
export type Chart = NonNullable<AnyHadahan["chart"]>;
export type Planet = Chart["planets"][number];
export type Dasha = NonNullable<AnyHadahan["dasha"]>;
export type Period = Dasha["periods"][number];
export type Kuja = NonNullable<Hadahan["kuja"]>;
/** POST /v1/charts: the chart alone, for checking the details before going on. */
export type ChartResult = components["schemas"]["ChartResponse"];
export type ForecastResult =components["schemas"]["ForecastResponse"];
export type Forecast = NonNullable<ForecastResult["forecast"]>;
export type Place = components["schemas"]["PlaceOut"];
export type TimeResult = components["schemas"]["TimeResolveResponse"];

/** Names served by GET /v1/labels/{lang}. */
export type Labels = {
  rashi: Record<string, { name: string; western: string }>;
  nakshatra: Record<string, string>;
  planet: Record<string, { name: string; short: string }>;
  point: Record<string, string>;
  kuja_rule: Record<string, string>;
  house: string[];
  gana: Record<string, string>;
  yoni: Record<string, string>;
  nadi: Record<string, string>;
  rajju: Record<string, string>;
  gothra: Record<string, string>;
  pakshi: Record<string, string>;
  linga: Record<string, string>;
  weekday: Record<string, string>;
  varna: Record<string, string>;
  bhuta: Record<string, string>;
  vruksha: Record<string, string>;
  porondam_factor: Record<string, { name: string; meaning: string }>;
  /** Life areas for the porondam summary chart, in order. Missing from an older backend. */
  porondam_theme?: Record<string, { name: string; factors: string[] }>;
  /** The deeper checks of the full porondam report (docs/25). Missing from an older backend. */
  marriage?: MarriageLabels;
};

export type BirthRequest = {
  guardian_consent?: true;
  date: string;
  time: string;
  place_id?: number;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  fold?: 0 | 1;
};

/** What the birth form holds, as typed. Kept so a result can be edited without retyping. */
export type FormValues = {
  name: string;
  date: string;
  time: string;
  place: Place | null;
  manual: boolean;
  latitude: string;
  longitude: string;
  timezone: string;
  /** Which of a repeated clock time was chosen. Dropped when the date, time or place changes. */
  fold?: 0 | 1;
};

export const EMPTY_FORM: FormValues = {
  name: "",
  date: "",
  time: "",
  place: null,
  manual: false,
  latitude: "",
  longitude: "",
  timezone: "",
};

export type SavedResult = {
  name: string;
  placeLabel: string;
  request: BirthRequest;
  result: Hadahan;
  /** The form as submitted. Missing on results saved before it was kept. */
  form?: FormValues;
  /** The language the result is in. Missing on older saves. */
  lang?: Locale;
};

const API = "/api";

async function getJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = new Error(`request failed: ${response.status}`) as Error & { status: number };
    error.status = response.status;
    throw error;
  }
  return (await response.json()) as T;
}

export async function fetchLabels(lang: Locale): Promise<Labels> {
  return getJson<Labels>(await fetch(`${API}/v1/labels/${lang}`, { signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS) }));
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const url = `${API}/v1/places?${new URLSearchParams({ q: query, limit: "8" })}`;
  const body = await getJson<{ places: Place[] }>(await fetch(url, { signal }));
  return body.places;
}

/** Birth details go in the body of a POST, never in the URL. */
export async function resolveTime(request: BirthRequest, signal?: AbortSignal): Promise<TimeResult> {
  return getJson<TimeResult>(
    await fetch(`${API}/v1/time/resolve`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal,
    }),
  );
}

export async function fetchHadahan(
  request: BirthRequest,
  lang: Locale,
  signal = AbortSignal.timeout(SEARCH_TIMEOUT_MS),
): Promise<Hadahan> {
  return getJson<Hadahan>(
    await fetch(`${API}/v1/hadahan`, {
      signal,
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...request, lang }),
    }),
  );
}

/**
 * The chart alone, without the dasha or Kuja dosha: quick enough to draw under the form while
 * the details are typed, so they can be checked against a paper horoscope before going on.
 */
export async function fetchChart(request: BirthRequest, lang: Locale, signal?: AbortSignal): Promise<ChartResult> {
  return getJson<ChartResult>(
    await fetch(`${API}/v1/charts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...request, lang }),
      signal,
    }),
  );
}

export async function fetchForecast(request: BirthRequest, lang: Locale): Promise<ForecastResult> {
  return getJson<ForecastResult>(
    await fetch(`${API}/v1/forecast`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...request, lang }),
    }),
  );
}

/** Today as "YYYY-MM-DD" in a time zone, or where the visitor is when none is given. */
export function todayIn(timezone?: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** "{name}'s hadahan" with {name} filled in. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

// Sinhala month names, written out here because not every browser ships Sinhala date data.
const SI_MONTHS = [
  "ජනවාරි",
  "පෙබරවාරි",
  "මාර්තු",
  "අප්‍රේල්",
  "මැයි",
  "ජූනි",
  "ජූලි",
  "අගෝස්තු",
  "සැප්තැම්බර්",
  "ඔක්තෝබර්",
  "නොවැම්බර්",
  "දෙසැම්බර්",
];

function utcParts(value: string | Date): { day: number; month: number; year: number } {
  const date = typeof value === "string" ? new Date(value) : value;
  return { day: date.getUTCDate(), month: date.getUTCMonth(), year: date.getUTCFullYear() };
}

/** "19 April 1995" or "1995 අප්‍රේල් 19" */
export function formatDate(value: string | Date, lang: Locale): string {
  const { day, month, year } = utcParts(value);
  if (lang === "si") return `${year} ${SI_MONTHS[month]} ${day}`;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month, day)));
}

export function formatYear(value: string): string {
  return String(utcParts(value).year);
}

/** "Aug 2026" or "2026 අගෝස්තු" */
export function formatMonthYear(value: string, lang: Locale): string {
  const { month, year } = utcParts(value);
  if (lang === "si") return `${year} ${SI_MONTHS[month]}`;
  return new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month, 1)),
  );
}

/** 21.254 -> "21° 15′" */
export function formatDegree(degree: number): string {
  let whole = Math.floor(degree);
  let minutes = Math.round((degree - whole) * 60);
  if (minutes === 60) {
    whole += 1;
    minutes = 0;
  }
  return `${whole}° ${String(minutes).padStart(2, "0")}′`;
}

/** Keeps the last result for this tab only, so a reload does not lose it. Never sent anywhere. */
export function saveSession<T>(key: string, value: T | null): void {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {
    // Storage can be unavailable (private mode). The page works without it.
  }
}

export function loadSession<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** The API uses the same calendar date in Sri Lanka, even for a different forecast year. */
export function isChild(date?: string | null, now?: Date): boolean {
  if (!date) return false;
  const today = todayIn("Asia/Colombo", now);
  const years = Number(today.slice(0, 4)) - Number(date.slice(0, 4));
  return years < 18 || (years === 18 && date.slice(5) > today.slice(5));
}

const STORAGE_KEY = "astronomia.hadahan";
/** A chart the visitor chose to keep on this device (Remember my chart). Never sent anywhere. */
const DEVICE_KEY = "astronomia.hadahan.device";

export const saveResult = (saved: SavedResult | null) =>
  saveSession(STORAGE_KEY, isChild(saved?.request.date) ? null : saved);

/** The last result in this tab, or else the chart remembered on this device. */
export function loadResult() {
  const saved = loadSession<SavedResult>(STORAGE_KEY) ?? loadRemembered();
  return saved?.request && !isChild(saved.request.date) ? saved : null;
}

export function rememberChart(saved: SavedResult): void {
  if (isChild(saved.request.date)) return;
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(saved));
  } catch {
    // Storage can be unavailable (private mode). Remembering then simply does not happen.
  }
}

export function forgetChart(): void {
  try {
    localStorage.removeItem(DEVICE_KEY);
  } catch {
    // Nothing to forget.
  }
}

export function loadRemembered(): SavedResult | null {
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    const saved = raw ? (JSON.parse(raw) as SavedResult) : null;
    return saved?.request && saved.result?.chart && !isChild(saved.request.date) ? saved : null;
  } catch {
    return null;
  }
}

/** True when the remembered chart is for the same birth as this one. */
export const isRemembered = (request: BirthRequest) =>
  JSON.stringify(loadRemembered()?.request ?? null) === JSON.stringify(request);

/**
 * The form while it is being filled in, so switching language or reloading keeps it
 * (QA report AST-05). Tab only, like the result.
 */
const DRAFT_KEY = "astronomia.hadahan.draft";

export const saveDraft = (values: FormValues | null) =>
  saveSession(DRAFT_KEY, isChild(values?.date) ? null : values);
export function loadDraft() {
  const draft = loadSession<FormValues>(DRAFT_KEY);
  return isChild(draft?.date) ? null : draft;
}

/** The form for a saved result: as submitted, or rebuilt from the request for older saves. */
export function formFor(saved: SavedResult): FormValues {
  if (saved.form) return { ...saved.form, fold: saved.request.fold };
  const { request } = saved;
  const manual = request.place_id === undefined;
  return {
    ...EMPTY_FORM,
    name: saved.name,
    date: request.date,
    time: request.time,
    manual,
    latitude: manual && request.latitude !== undefined ? String(request.latitude) : "",
    longitude: manual && request.longitude !== undefined ? String(request.longitude) : "",
    timezone: manual ? (request.timezone ?? "") : "",
    fold: request.fold,
  };
}

export const RASHI_ORDER = [
  "mesha",
  "vrishabha",
  "mithuna",
  "kataka",
  "simha",
  "kanya",
  "tula",
  "vrischika",
  "dhanu",
  "makara",
  "kumbha",
  "meena",
] as const;
