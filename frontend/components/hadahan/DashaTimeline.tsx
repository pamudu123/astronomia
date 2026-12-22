"use client";

import { type ReactNode, useState } from "react";

import { type Dasha, type Labels, fill, formatMonthYear, formatYear } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";

import styles from "./HadahanResult.module.css";

type Text = {
  dasha: string; dashaLead: string; dashaOutside: string; dashaNow: string; dashaSub: string; dashaHidden: string; dashaShared: string;
};

/**
 * `explain` is the AI explain button for the life periods (docs/17, place 3), when the AI is on.
 * `note` says when a saved report's periods were worked out.
 */
export function DashaTimeline({
  dasha,
  labels,
  lang,
  t,
  explain,
  note,
}: {
  dasha: Dasha;
  labels: Labels;
  lang: Locale;
  t: Text;
  explain?: ReactNode;
  note?: ReactNode;
}) {
  const [main, sub] = dasha.current;
  const highlight = dasha.periods.find((p) => main && p.start === main.start);
  const currentMain = highlight ?? dasha.periods[0];
  const [open, setOpen] = useState(false);
  const name = (lord: string) => labels.planet[lord].name;
  const years = (start: string, end: string) =>
    (new Date(end).getTime() - new Date(start).getTime()) / (365.25 * 86400000);

  if (!currentMain) {
    const [first, second] = ("current_lords" in dasha && dasha.current_lords) || [];
    return (
      <section className={styles.panel} aria-labelledby="dasha-title">
        <h3 id="dasha-title" className={`display ${styles.cardTitle}`}>{t.dasha}</h3>
        {first && second && <p>{fill(t.dashaShared, { main: name(first), sub: name(second) })}</p>}
        <p className="soft">{t.dashaHidden}</p>
      </section>
    );
  }

  return (
    <section className={`rise ${styles.panel}`} aria-labelledby="dasha-title">
      <div className={styles.panelHead}>
        <h3 id="dasha-title" className={`display ${styles.cardTitle}`}>
          {t.dasha}
        </h3>
        <p className="soft">{highlight ? t.dashaLead : t.dashaOutside}</p>
        {note}
        {explain}
      </div>
      <div className={styles.timelineScroll} role="region" aria-labelledby="dasha-title" tabIndex={0}>
        <ol className={styles.timeline}>
          {dasha.periods.map((period) => {
            const current = main && period.start === main.start;
            const past = new Date(period.end) < new Date(main?.start ?? 0);
            return (
              <li
                key={period.start}
                className={current ? styles.periodNow : past ? styles.periodPast : styles.period}
                style={{ flex: `${years(period.start, period.end)} 0 92px` }}
                data-at-calculation={current || undefined}
              >
                <span className={styles.periodLord}>{name(period.lord)}</span>
                <span className={styles.periodYears}>
                  {formatYear(period.start)} → {formatYear(period.end)}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <div className={styles.timelineFoot}>
        {highlight && main && sub && <p className="soft">{fill(t.dashaNow, { main: name(main.lord), sub: name(sub.lord) })}</p>}
        <button type="button" className={styles.linkButton} aria-expanded={open} onClick={() => setOpen(!open)}>
          {fill(t.dashaSub, { main: name(currentMain.lord) })}
        </button>
      </div>
      {open && (
        <ul className={styles.subList}>
          {currentMain.sub?.map((period) => (
            <li key={period.start} className={sub && period.start === sub.start ? styles.subNow : styles.subItem}>
              <span>{name(period.lord)}</span>
              <span className="soft">
                {formatMonthYear(period.start, lang)} → {formatMonthYear(period.end, lang)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
