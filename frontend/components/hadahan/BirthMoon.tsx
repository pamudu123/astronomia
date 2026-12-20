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
  /** Only a resolved preview has a birth star. Never label a noon estimate as the result. */
  star?: string;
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

/**
 * The moon of the birth form. Beside the empty form it is the Moon alone, showing that night's
 * phase once a date is given. Once the details are in it moves above the form with the 27 stars
 * under it and the birth star lit.
 */
export function BirthMoon({ lang, date, t, star }: Props) {
  const moon = moonOnDate(date);
  const phase = moon ? t.moonPhases[moon.phase] : "";
  const index = star ? NAKSHATRA.findIndex((item) => item.key === star) : -1;
  const lit = index >= 0 ? index : null;
  const stars = lit !== null;

  return (
    <figure className={stars ? `${styles.figure} ${styles.withStars}` : styles.figure} data-birth-moon={moon ? moon.phase : "none"}>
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
          className={styles.moon}
          priority
        />
        {moon && (
          <svg aria-hidden="true" viewBox="0 0 100 100" className={styles.shadow}>
            <path d={moonShadow(moon.age, 50, 50, 50)} />
          </svg>
        )}
      </div>

      {stars && (
        <div className={styles.sky} data-birth-star={lit === null ? undefined : NAKSHATRA[lit].key}>
          {STARS.map((item, index) => {
            const on = lit === index;
            return (
              <span
                key={NAKSHATRA[index].key}
                aria-hidden="true"
                className={on ? styles.starOn : `${styles.star} ${styles.twinkle}`}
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
          {lit !== null && (
            <span className={styles.starName} style={{ left: `${STARS[lit].x}%`, top: `calc(${STARS[lit].y}% + 14px)` }}>
              {NAKSHATRA[lit][lang]}
            </span>
          )}
        </div>
      )}
    </figure>
  );
}
