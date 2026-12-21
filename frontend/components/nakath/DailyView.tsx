"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { PlaceSearch } from "@/components/hadahan/PlaceSearch";
import { type Place, loadSession, saveSession } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { failureText } from "@/lib/request";
import {
  COLOMBO, NAKATH_YEARS, SRI_LANKA, type Panchanga, type PanchangaPart, fetchPanchanga, hasNakathDay, todayIn,
} from "@/lib/nakath";
import { useNow } from "@/lib/useNow";

import { AiExplain } from "@/components/assistant/Explain";
import { useAssistantContext } from "@/components/assistant/PageContext";
import { PAGE_PLACES } from "@/lib/assistant/explain";
import { dayContext } from "@/lib/assistant/pages";

import dayStyles from "./Day.module.css";
import { DayAnswer } from "./DayAnswer";
import { DayForYou } from "./DayForYou";
import { DayMoon } from "./DayMoon";
import styles from "./Nakath.module.css";
import { dayText, partTime } from "./format";

type Props = {
  lang: Locale;
  t: Dictionary["nakath"];
  day: string;
  /** From the server for Colombo, when it could reach the backend. */
  initial: Panchanga | null;
  today?: boolean;
};

const shift = (day: string, days: number) => {
  const moment = new Date(`${day}T00:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + days);
  return moment.toISOString().slice(0, 10);
};

type PartsProps = { title: string; means: string; parts: PanchangaPart[]; day: string; t: Dictionary["nakath"]; lang: Locale };

function Parts({ title, means, parts, day, t, lang }: PartsProps) {
  return (
    <div className={styles.item} data-part={title}>
      <p className={styles.itemName}>{title}</p>
      <p className={styles.small}>{means}</p>
      <ul className={styles.parts}>
        {parts.map((part, index) => (
          <li key={`${part.key}-${index}`}>
            <strong>{part.name}</strong>
            <span className={styles.small}>{partTime(part, index, day, t, lang)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const CITY_KEY = "sidera.nakath.place";

// Remember only the public city selected for this tab's almanac. Birth forms
// and the private birth-star selection never change the almanac's city.
function lastCity(): Place | null {
  const city = loadSession<Place>(CITY_KEY);
  if (!city || !Number.isSafeInteger(city.id) || city.id < 1 || typeof city.timezone !== "string") return null;
  if (typeof city.name !== "string" || typeof city.country_name !== "string") return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: city.timezone });
    return city;
  } catch {
    return null;
  }
}

export function DailyView({ lang, t, day: date, initial, today = false }: Props) {
  const router = useRouter();
  const now = useNow();
  const ready = now !== null;
  const [chosen, setChosen] = useState<Place | null>();
  const place = chosen === undefined ? (now === null ? null : lastCity()) : chosen;
  const placeId = place?.id ?? COLOMBO;
  const day = today && now !== null ? todayIn(place?.timezone ?? SRI_LANKA, new Date(now)) : date;
  const [data, setData] = useState<Panchanga | null>(initial);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [edited, setPicked] = useState<string>();
  const picked = edited ?? day;
  const shown = data?.date === day && data.place.id === placeId ? data : null;
  const context = shown ? dayContext(shown, place, lang) : null;
  useAssistantContext(context);

  useEffect(() => {
    if (shown || !ready) return;
    let stale = false;
    fetchPanchanga(day, { placeId }, lang)
      .then((result) => {
        if (stale) return;
        if (result?.date !== day || result.place?.id !== placeId) setFailed(t.failed);
        else setData(result);
      })
      .catch((caught) => !stale && setFailed(failureText(caught, t)));
    return () => {
      stale = true;
    };
  }, [shown, day, placeId, lang, attempt, t, ready]);

  return (
    <>
      <div className={`pill-links ${styles.links}`}>
        {hasNakathDay(shift(day, -1)) && (
          <Link href={`/${lang}/nakath/${shift(day, -1)}`} data-back>
            {t.previous}
          </Link>
        )}
        {hasNakathDay(shift(day, 1)) && <Link href={`/${lang}/nakath/${shift(day, 1)}`}>{t.next}</Link>}
        <a href="#another-day">{t.day.another}</a>
      </div>

      {!shown ? (
        <div className={styles.status} role="status">
          <p>{failed ?? t.loading}</p>
          {failed && (
            <button
              type="button"
              className="btn btn-outline lift"
              onClick={() => {
                setFailed(null);
                setAttempt((n) => n + 1);
              }}
            >
              {t.retry}
            </button>
          )}
        </div>
      ) : (
        <>
          <p className={styles.meta} data-card="where">
            {[shown.place.name, shown.weekday_name, today && dayText(day, lang), shown.timezone_note].filter(Boolean).join(" · ")}
          </p>
          {shown.skipped ? (
            <p className={styles.note} role="status" data-skipped>
              {shown.skipped_note}
            </p>
          ) : (
            <DayDetails lang={lang} t={t} day={day} shown={shown} facts={context} />
          )}
        </>
      )}

      <form
        id="another-day"
        aria-label={t.day.another}
        className={`${styles.controls} ${styles.dayForm}`}
        onSubmit={(event) => {
          event.preventDefault();
          if (hasNakathDay(picked)) router.push(`/${lang}/nakath/${picked}`);
        }}
      >
        <div className={styles.control}>
          <PlaceSearch
            key={ready ? "city" : "initial"}
            lang={lang}
            label={t.place}
            hint={t.placeHint}
            empty={t.noPlaces}
            value={place}
            onChange={(next) => {
              setFailed(null);
              setChosen(next);
              saveSession(CITY_KEY, next);
            }}
            placeholder={shown?.place.name ?? undefined}
          />
        </div>
        <div className={styles.control}>
          <label htmlFor="nakath-date" className={styles.label}>
            {t.date}
          </label>
          <input
            id="nakath-date"
            className={styles.input}
            type="date"
            disabled={!ready}
            min={NAKATH_YEARS.first + "-01-01"}
            max={NAKATH_YEARS.last + "-12-31"}
            required
            aria-describedby="nakath-date-hint"
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
          />
          <span id="nakath-date-hint" className={styles.small}>
            {NAKATH_YEARS.first}–{NAKATH_YEARS.last}
          </span>
        </div>
        <div className={styles.action}>
          <span className={styles.label} aria-hidden="true">
            &nbsp;
          </span>
          <button type="submit" disabled={!ready} className="btn btn-outline lift">
            {t.show}
          </button>
        </div>
      </form>
    </>
  );
}

type DetailsProps = Pick<Props, "lang" | "t" | "day"> & {
  shown: Panchanga;
  facts: ReturnType<typeof dayContext> | null;
};

function DayDetails({ lang, t, day, shown, facts }: DetailsProps) {
  return (
    <>
      <DayAnswer t={t} shown={shown} lang={lang} />
      <div className={dayStyles.pair}>
        <DayForYou lang={lang} t={t} day={day} shown={shown} />
        <DayMoon t={t} shown={shown} />
      </div>
      <AiExplain chapters={PAGE_PLACES.day} lang={lang} facts={facts} />
      <details className={dayStyles.almanac} data-card="almanac">
        <summary>{t.day.almanac}</summary>
        <div className={`${styles.day} ${dayStyles.almanacBody}`}>
          {(["thithi", "nakatha", "yoga", "karana"] as const).map((part) => (
            <Parts key={part} title={t[part]} means={t.day.means[part]} parts={shown[part]} day={day} t={t} lang={lang} />
          ))}
        </div>
      </details>
      <p className={styles.note}>{t.provisional}</p>
    </>
  );
}
