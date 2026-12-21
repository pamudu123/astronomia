"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { GuardianConsent, useGuardianConsent } from "@/components/guardian/GuardianConsent";
import { ArrowRight, Lock } from "@/components/Icons";
import { PlaceSearch, useOptionalPlace } from "@/components/hadahan/PlaceSearch";
import { type Place, fill, formatDate, isChild, searchPlaces } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import {
  COLOMBO_ID,
  type DrawingState,
  EMPTY_DRAWING,
  type Role,
  type KendaraMatch,
  type KendaraRequest,
  type KendaraResult,
  fetchKendara,
  middleOf,
  saveHandoff,
  sharedStar,
  toDrawing,
  windowLength,
} from "@/lib/kendara";
import { NAKSHATRA } from "@/lib/nakshatra";
import { useCalculation } from "@/lib/useCalculation";
import { useHydrated } from "@/lib/useHydrated";
import { useLabels } from "@/lib/useLabels";
import { windowOffset } from "@/lib/windowOffset";

import { AiExplain } from "@/components/assistant/Explain";
import { useAssistantContext } from "@/components/assistant/PageContext";
import { PAGE_PLACES } from "@/lib/assistant/explain";
import { kendaraContext } from "@/lib/assistant/pages";

import styles from "./Kendara.module.css";
import { KendaraInput } from "./KendaraInput";

type Props = { lang: Locale; dict: Dictionary };

/** What else is known. The birth year is one year, or a range when only roughly known. */
type Facts = {
  year: string;
  range: boolean;
  yearFrom: string;
  yearTo: string;
  date: string;
  star: string;
  place: Place | null;
};
const NO_FACTS: Facts = { year: "", range: false, yearFrom: "", yearTo: "", date: "", star: "", place: null };

/** Old horoscopes: draw the paper kendara, and see the births that fit it. */
export function KendaraApp({ lang, dict }: Props) {
  const t = dict.kendara;
  const hydrated = useHydrated();
  const optionalPlace = useOptionalPlace();
  const { labels, failed, retry } = useLabels(lang);
  const [rashi, setRashi] = useState<DrawingState>(EMPTY_DRAWING);
  const [withNavamsha, setWithNavamsha] = useState(false);
  const [navamsha, setNavamsha] = useState<DrawingState>(EMPTY_DRAWING);
  const [facts, updateFacts] = useState<Facts>(NO_FACTS);
  const { busy, calculate, cancel } = useCalculation();
  const consent = useGuardianConsent(cancel);
  function setFacts(next: Facts) {
    consent.reset();
    updateFacts(next);
  }
  const earliest = facts.range
    ? facts.yearFrom && [facts.yearFrom, facts.yearTo].filter(Boolean).sort()[0]
    : facts.year;
  const child = isChild(facts.date || (earliest?.length === 4 ? earliest + "-01-01" : ""));
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ found: KendaraResult; place: Place | null } | null>(null);
  // What the AI assistant sees: this result, with no birth details.
  const privateResult = child || result?.found.matches.some((m) => isChild(middleOf(m).date));
  useAssistantContext(result && !privateResult ? kendaraContext(result.found, lang) : null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const drawing = toDrawing(rashi);
    if (!drawing) {
      setError(t.errors.lagna);
      return;
    }
    const nav = withNavamsha ? toDrawing(navamsha) : null;
    if (withNavamsha && !nav) {
      setError(t.errors.navamshaLagna);
      return;
    }
    if (child && !consent.check()) return;
    if (!optionalPlace.check(facts.place)) return;
    const request: KendaraRequest = { rashi: drawing, navamsha: nav };
    if (child) request.guardian_consent = true;
    if (facts.date) request.date = facts.date;
    else if (!facts.range) {
      // One known year is a range of that year alone.
      if (facts.year) request.year_from = request.year_to = Number(facts.year);
    } else {
      const years = [facts.yearFrom, facts.yearTo].filter(Boolean).map(Number);
      if (years.length === 2) years.sort((a, b) => a - b); // a range typed backwards still works
      if (facts.yearFrom && facts.yearTo) [request.year_from, request.year_to] = years;
      else if (facts.yearFrom) request.year_from = years[0];
      else if (facts.yearTo) request.year_to = years[0];
    }
    if (facts.star) request.nakshatra = facts.star;
    if (facts.place) request.place_id = facts.place.id;
    setError(null);
    await calculate(
      // The forms need a place: the one chosen, or Colombo, the search's default.
      (signal) => Promise.all([fetchKendara(request, lang, signal), facts.place ?? colombo(signal)]),
      ([found, place]) => {
        setResult({ found, place });
        window.scrollTo({ top: 0 });
      },
      () => setError(t.errors.failed),
    );
  }

  if (result && labels) {
    return (
      <KendaraResults
        lang={lang}
        t={t}
        result={result.found}
        privateResult={Boolean(privateResult)}
        place={result.place}
        onAgain={() => { consent.reset(); setResult(null); }}
      />
    );
  }

  const f = t.form;
  const locked = !hydrated || !labels || busy;
  return (
    <main id="main" className={`container ${styles.page}`}>
      <div className={`rise ${styles.head}`}>
        <span className={`sinhala ${styles.eyebrow}`}>{t.eyebrow}</span>
        <h1 className={`display ${styles.title}`}>{t.title}</h1>
        <p className="soft">{t.lead}</p>
      </div>

      <form onSubmit={submit} noValidate className={styles.form}>
        <div className={styles.charts}>
          {labels ? (
            <KendaraInput
              id="rashi"
              title={f.rashiTitle}
              t={f}
              labels={labels}
              drawing={rashi}
              disabled={locked}
              onChange={(update) => setRashi(update)}
            />
          ) : failed ? (
            <p className={styles.error} role="alert">
              {dict.hadahan.errors.loading}{" "}
              <button type="button" className={styles.linkButton} onClick={retry}>
                {dict.hadahan.errors.retry}
              </button>
            </p>
          ) : (
            <p className={styles.small}>{f.loading}</p>
          )}
          {labels && withNavamsha && (
            <KendaraInput
              id="navamsha"
              title={f.navamshaTitle}
              t={f}
              labels={labels}
              drawing={navamsha}
              disabled={locked}
              onChange={(update) => setNavamsha(update)}
              onRemove={() => setWithNavamsha(false)}
              removeLabel={f.removeNavamsha}
            />
          )}
        </div>
        {/* Once added, the navamsha card carries its own close and remove buttons. */}
        {!withNavamsha && (
          <div className={styles.row}>
            <button type="button" className="btn btn-outline lift" disabled={locked} onClick={() => setWithNavamsha(true)}>
              {f.addNavamsha}
            </button>
            <span className={styles.small}>{f.navamshaHint}</span>
          </div>
        )}

        <fieldset className={styles.card} disabled={locked}>
          <legend className={styles.legend}>{f.factsTitle}</legend>
          <p className={styles.small}>{f.factsLead}</p>
          <div className={styles.grid}>
            {facts.range ? (
              <fieldset className={styles.yearRange}>
                <legend className={styles.label}>{f.yearRange}</legend>
                <div className={styles.yearPair}>
                  <input
                    id="year-from"
                    className={styles.input}
                    type="number"
                    inputMode="numeric"
                    min={1900}
                    max={2100}
                    placeholder={f.yearFrom}
                    aria-label={f.yearFrom}
                    value={facts.yearFrom}
                    onChange={(e) => setFacts({ ...facts, yearFrom: e.target.value })}
                  />
                  <span aria-hidden="true">–</span>
                  <input
                    id="year-to"
                    className={styles.input}
                    type="number"
                    inputMode="numeric"
                    min={1900}
                    max={2100}
                    placeholder={f.yearTo}
                    aria-label={f.yearTo}
                    value={facts.yearTo}
                    onChange={(e) => setFacts({ ...facts, yearTo: e.target.value })}
                  />
                </div>
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => setFacts({ ...facts, range: false, year: facts.yearFrom || facts.yearTo })}
                >
                  {f.useYear}
                </button>
              </fieldset>
            ) : (
              <div className={styles.field}>
                <label htmlFor="birth-year" className={styles.label}>
                  {f.year}
                </label>
                <input
                  id="birth-year"
                  className={styles.input}
                  type="number"
                  inputMode="numeric"
                  min={1900}
                  max={2100}
                  value={facts.year}
                  onChange={(e) => setFacts({ ...facts, year: e.target.value })}
                />
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => setFacts({ ...facts, range: true, yearFrom: facts.year, yearTo: facts.year })}
                >
                  {f.useRange}
                </button>
              </div>
            )}
            <div className={styles.field}>
              <label htmlFor="known-date" className={styles.label}>
                {f.date}
              </label>
              <input
                id="known-date"
                className={styles.input}
                type="date"
                min="1900-01-01"
                value={facts.date}
                onChange={(e) => setFacts({ ...facts, date: e.target.value })}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="birth-star" className={styles.label}>
                {f.star}
              </label>
              <select
                id="birth-star"
                className={styles.select}
                value={facts.star}
                onChange={(e) => setFacts({ ...facts, star: e.target.value })}
              >
                <option value="">{f.notKnown}</option>
                {NAKSHATRA.map((star) => (
                  <option key={star.key} value={star.key}>
                    {star[lang]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <PlaceSearch
            lang={lang}
            label={f.place}
            hint={f.placeHint}
            empty={dict.hadahan.form.noPlaces}
            optional={optionalPlace}
            value={facts.place}
            onChange={(place) => setFacts({ ...facts, place })}
          />
        </fieldset>

        {child && <GuardianConsent t={dict.guardian} lang={lang} tool="hadahan" consent={consent} />}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.submitRow}>
          <p className={styles.small}>
            <Lock /> {f.privacy}
          </p>
          <button type="submit" className="btn btn-primary lift" disabled={busy || locked}>
            {busy ? f.working : f.submit}
            {!busy && <ArrowRight />}
          </button>
        </div>
      </form>
    </main>
  );
}

/** Colombo from the place index, or null if it cannot be found. */
async function colombo(signal: AbortSignal): Promise<Place | null> {
  try {
    const places = await searchPlaces("Colombo", signal);
    return places.find((place) => place.id === COLOMBO_ID) ?? null;
  } catch {
    return null;
  }
}

function KendaraResults({
  lang,
  t,
  result,
  privateResult,
  place,
  onAgain,
}: {
  lang: Locale;
  t: Dictionary["kendara"];
  result: KendaraResult;
  privateResult: boolean;
  place: Place | null;
  onAgain: () => void;
}) {
  const r = t.results;
  const router = useRouter();
  const shared = sharedStar(result);

  function use(match: KendaraMatch, target: "hadahan" | "porondam", role?: Role) {
    if (!place) return;
    saveHandoff({ target, role, ...middleOf(match), place });
    router.push(`/${lang}/${target}`);
  }
  const length = (match: KendaraMatch) => {
    const { unit, value } = windowLength(match.minutes);
    return fill(unit === "minutes" ? r.minutes : r.hours, { value });
  };
  return (
    <main id="main" className={`container ${styles.page}`}>
      <div className={`rise ${styles.head}`}>
        <span className={`sinhala ${styles.eyebrow}`}>{t.eyebrow}</span>
        <h1 className={`display ${styles.title}`}>
          {result.status === "impossible"
            ? r.impossibleTitle
            : fill(result.matches.length === 1 ? r.titleOne : r.title, { count: result.matches.length })}
        </h1>
        {result.matches.length > 0 && <p>{r.estimate}</p>}
        <p className="soft">
          {fill(r.where, { place: result.place.name ?? result.place.timezone })}{" "}
          {result.through && result.status !== "impossible" && fill(r.dates, {
            first: formatDate(result.first, lang),
            last: formatDate(result.through, lang),
          })}
          {result.through === undefined && fill(r.limits, {
            first: formatDate(result.first, lang),
            last: formatDate(result.last, lang),
          })}
        </p>
      </div>

      {result.matches.length > 0 && !place && <p className={styles.note} role="alert">{r.missingPlace}</p>}
      {result.problems.length > 0 && (
        <ul className={styles.problems} role="alert">
          {result.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      {result.note && <p className={styles.note}>{result.note}</p>}
      <p className={styles.note}>
        {r.provisional} {result.matches.length > 0 && place && r.check}
      </p>
      {!privateResult && <AiExplain chapters={PAGE_PLACES.kendara} lang={lang} facts={kendaraContext(result, lang)} />}

      {shared && !privateResult && (
        <section className={styles.shared} data-shared-star={shared.nakshatra}>
          <p>{fill(r.sharedStar, { star: shared.name, pada: shared.pada })}</p>
          <div className={styles.actions}>
            {(["bride", "groom"] as const).map((role) => (
              <Link
                key={role}
                className="btn btn-outline lift"
                href={`/${lang}/porondam?${role}=${shared.nakshatra}.${shared.pada}`}
              >
                {role === "bride" ? r.starAsBride : r.starAsGroom}
              </Link>
            ))}
          </div>
        </section>
      )}

      <ol className={styles.matches}>
        {result.matches.map((match) => (
          <li key={match.start.utc} className={styles.match} data-match={match.grade}>
            <div className={styles.matchHead}>
              <h2 className={styles.when}>{match.text}</h2>
              <span className={match.grade === "exact" ? styles.pillExact : styles.pillNear}>
                {match.grade === "exact" ? r.exact : r.near}
              </span>
            </div>
            <p className={styles.small}>{fill(r.length, { length: length(match) })} · {windowOffset(match)}</p>
            <ul className={styles.stars}>
              {match.stars.map((star) => (
                <li key={`${star.nakshatra}-${star.pada}-${star.start.utc}`}>
                  {fill(match.stars.length > 1 ? r.starUntil : r.star, {
                    star: star.name,
                    pada: star.pada,
                    until: star.end.clock,
                  })}
                </li>
              ))}
            </ul>
            {match.near_text && <p className={styles.nearText}>{match.near_text}</p>}
            {place && <p className={styles.small}>{fill(r.middle, { time: middleOf(match).time })}</p>}
            {place && (
              <div className={styles.actions}>
                <button type="button" className={styles.action} onClick={() => use(match, "hadahan")}>
                  {r.openHadahan}
                </button>
                {!isChild(middleOf(match).date) && (
                  <>
                    <button type="button" className={styles.action} onClick={() => use(match, "porondam", "bride")}>
                      {r.asBride}
                    </button>
                    <button type="button" className={styles.action} onClick={() => use(match, "porondam", "groom")}>
                      {r.asGroom}
                    </button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>

      <button type="button" className={`btn btn-outline lift ${styles.again}`} onClick={onAgain}>
        {r.again}
      </button>
    </main>
  );
}
