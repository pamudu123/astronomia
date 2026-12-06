/**
 * Compare (docs/18, section 7): the matches one person has, side by side. Only full reports
 * are compared, the backend decides which (backend/app/api/compare.py), and nothing is
 * compared without the consent the page asks for each time.
 */
import type { components } from "./api-types";
import type { Comparison } from "./compareFacts";
import type { Locale } from "./i18n";
import { accountHeaders } from "./paid";
import type { ReportRequest } from "./report";
import { ensureOk } from "./request";

export type Candidates = components["schemas"]["CandidatesOut"];
export type Side = Candidates["sides"][number];
export type Role = Side["role"];
export type MatchReport = Extract<ReportRequest, { kind: "porondam" }>;

const JSON_HEADERS = { "content-type": "application/json" };

/** What names one comparison: sent to the backend, and again for its AI text. */
export type Asked = { report: MatchReport; role: Role; others: string[] };

/** The saved full reports that share the bride or the groom of the match on the page. */
export async function fetchCandidates(report: MatchReport, init: RequestInit = {}): Promise<Candidates> {
  const response = await ensureOk(
    await fetch("/api/v1/compare/candidates", {
      method: "POST",
      headers: { ...JSON_HEADERS, ...(await accountHeaders()) },
      body: JSON.stringify({ report }),
      cache: "no-store",
      ...init,
    }),
  );
  return (await response.json()) as Candidates;
}

/** The matches side by side. `consent` is what the person ticked, never assumed. */
export async function fetchComparison(asked: Asked, lang: Locale, consent: boolean): Promise<Comparison> {
  const response = await ensureOk(
    await fetch("/api/v1/compare", {
      method: "POST",
      headers: { ...JSON_HEADERS, ...(await accountHeaders()) },
      body: JSON.stringify({ ...asked, consent, lang }),
      cache: "no-store",
    }),
  );
  return (await response.json()) as Comparison;
}

/** The AI comparison, handed over as it is written. Throws when it could not be written. */
export async function writeComparison(
  asked: Asked,
  lang: Locale,
  consent: boolean,
  onText: (text: string) => void,
  send: typeof fetch = fetch,
): Promise<string> {
  const response = await send("/api/compare", {
    method: "POST",
    headers: { ...JSON_HEADERS, ...(await accountHeaders()) },
    body: JSON.stringify({ ...asked, consent, language: lang }),
  });
  if (!response.ok || !response.body) throw new Error(`compare: ${response.status}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    onText(text);
  }
  text += decoder.decode();
  if (!text.trim()) throw new Error("compare: empty");
  return text;
}

/** The matches ticked when the card opens: the newest ones, as many as may be compared. */
export function firstChoice(side: Side, max: number): string[] {
  return side.matches.slice(0, max).map((match) => match.id);
}

/** Ticks or unticks one match, never past the most that may be compared. */
export function toggleChoice(chosen: string[], id: string, max: number): string[] {
  if (chosen.includes(id)) return chosen.filter((other) => other !== id);
  return chosen.length >= max ? chosen : [...chosen, id];
}
