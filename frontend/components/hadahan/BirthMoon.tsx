import Image from "next/image";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { fill } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { moonOnDate, moonShadow } from "@/lib/moon";
import { NAKSHATRA } from "@/lib/nakshatra";

import styles from "./BirthMoon.module.css";

type Props = {
  lang: Locale;
  /** The date typed so far, YYYY-MM-DD, or empty. */
  date: string;
  t: Dictionary["hadahan"]["form"];
};

/** The 27 stars on a shallow curve under the Moon, in the order the Moon passes them. */
const STARS = NAKSHATRA.map((_, index) => {
  const along = index / (NAKSHATRA.length - 1);
  return {
    x: 4 + along * 92,
    y: 14 + 58 * (2 * along - 1) ** 2,
    // A little variety, so the row reads as a sky and not a ruler.
    size: 3 + ((index * 7) % 3),
    delay: ((index * 37) % 30) / 10,
  };
});

const capitalise = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * The moon beside the birth form. Once a date is given it shows the Moon's phase that night and
 * lights the birth star it stood near: something of the reader's own before the chart is ready.
 */
export function BirthMoon({ lang, date, t }: Props) {
  const moon = moonOnDate(date);
  const star = moon ? NAKSHATRA[moon.star] : null;
  const phase = moon ? t.moonPhases[moon.phase] : "";
  const starName = star ? star[lang] : "";

  return (
    <figure className={styles.figure} data-birth-moon={moon ? moon.phase : "none"}>
      <div className={styles.moonWrap}>
        <svg aria-hidden="true" viewBox="0 0 320 320" className={styles.halo}>
          <circle
            className={styles.spin}
            cx="160"
            cy="160"
            r="150"
            fill="none"
            stroke="var(--gold)"
            strokeOpacity=".5"
            strokeWidth="1.4"
            strokeDasharray="2 12"
          />
          <circle cx="160" cy="160" r="118" fill="none" stroke="var(--line)" />
        </svg>
        <Image
          src="/images/moon.png"
          alt={moon ? fill(t.moonAltPhase, { date, phase }) : t.moonAlt}
          width={322}
          height={323}
          className={moon ? styles.moon : `${styles.moon} ${styles.moonWaiting}`}
          priority
        />
        {moon && (
          <svg aria-hidden="true" viewBox="0 0 100 100" className={styles.shadow}>
            <path d={moonShadow(moon.age, 50, 50, 50)} />
          </svg>
        )}
      </div>

      <div aria-hidden="true" className={styles.sky}>
        {STARS.map((item, index) => {
          const on = moon?.star === index;
          return (
            <span
              key={NAKSHATRA[index].key}
              className={on ? styles.starOn : moon ? styles.star : `${styles.star} ${styles.twinkle}`}
              style={{
                left: `${item.x}%`,
                top: `${item.y}%`,
                width: on ? 12 : item.size,
                height: on ? 12 : item.size,
                animationDelay: `${item.delay}s`,
              }}
            />
          );
        })}
        {moon && (
          <span className={styles.starName} style={{ left: `${STARS[moon.star].x}%`, top: `calc(${STARS[moon.star].y}% + 14px)` }}>
            {starName}
          </span>
        )}
      </div>

      <figcaption className={styles.caption} aria-live="polite">
        {moon ? (
          <>
            <span className={`display ${styles.phase}`}>{fill(t.moonPhase, { phase: capitalise(phase), lit: moon.lit })}</span>
            <span className={styles.line}>{fill(t.moonLine, { phase, star: starName })}</span>
          </>
        ) : (
          <span className={styles.line}>{t.moonPrompt}</span>
        )}
      </figcaption>
    </figure>
  );
}
