import type { Dictionary } from "@/app/[lang]/dictionaries";
import { dayBar, rahuAdvice } from "@/lib/dayAdvice";
import { fill } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import type { LocalTime, Panchanga } from "@/lib/nakath";
import { useNow } from "@/lib/useNow";

import styles from "./Day.module.css";
import { localDate } from "./format";

/** The answer first: when to start important things, then daylight drawn as a bar. */
export function DayAnswer({ t, shown, lang }: { t: Dictionary["nakath"]; shown: Panchanga; lang: Locale }) {
  const now = useNow();
  const timing = rahuAdvice(shown, now);
  const bar = dayBar(shown, now);

  if (!timing || !bar || !shown.sunrise || !shown.sunset || !shown.rahu_kalaya) {
    return (
      <section className={styles.answer} data-card="rahu">
        <h2 className={`display ${styles.headline}`}>{t.rahu}</h2>
        <p>{!shown.sunrise ? t.noSunrise : !shown.sunset ? fill(t.noSunset, { time: shown.sunrise.clock }) : t.failed}</p>
      </section>
    );
  }
  const when = (value: LocalTime) =>
    value.date === shown.date ? value.clock : value.clock + " (" + localDate(value, lang) + ")";
  const [sunrise, sunset] = [when(shown.sunrise), when(shown.sunset)];
  const advice = { ...timing, start: when(shown.rahu_kalaya.start), end: when(shown.rahu_kalaya.end) };
  return (
    <section className={styles.answer} data-card="rahu" data-state={advice.state}>
      <h2 className={`display ${styles.headline}`}>{fill(t.day[advice.state], advice)}</h2>
      <div
        className={styles.bar}
        role="img"
        aria-label={fill(t.day.barLabel, { sunrise, sunset, start: advice.start, end: advice.end })}
      >
        <span className={styles.rahu} style={{ left: `${bar.rahu}%`, width: `${bar.width}%` }} />
        {bar.now !== null && (
          <span className={styles.now} style={{ left: `${bar.now}%` }}>
            <span className={bar.now > 80 ? styles.nowLeft : styles.nowText}>{t.day.now}</span>
          </span>
        )}
      </div>
      <div className={styles.legend}>
        <span>
          {t.sunrise} {sunrise}
        </span>
        <span className={styles.avoid}>
          {t.day.avoid}: {t.rahu}{" "}
          <strong>
            {advice.start} · {advice.end}
          </strong>
        </span>
        <span>
          {t.sunset} {sunset}
        </span>
      </div>
      <p className={styles.small}>{t.day.rahuPlain}</p>
    </section>
  );
}
