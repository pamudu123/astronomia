import type { Dictionary } from "@/app/[lang]/dictionaries";
import { withSign } from "@/components/SignName";
import { type Labels, fill } from "@/lib/hadahan";

import styles from "./ChartPair.module.css";
import { Kendara, type Placed } from "./Kendara";

export type ChartCheckText = Dictionary["hadahan"]["chartCheck"];

/** A planet as a result may carry it: the navamsha house is missing from older saved matches. */
type MaybePlaced = Pick<Placed, "body" | "house"> & { navamsha_house?: number | null };

type Props = {
  planets: MaybePlaced[];
  labels: Pick<Labels, "planet" | "house" | "rashi">;
  t: ChartCheckText;
  /** The lagna sign key, such as "mesha". */
  lagna?: string | null;
  /** The navamsha lagna sign key. */
  navamshaLagna?: string | null;
};

/** Every planet with its navamsha house, or null when a result saved earlier lacks them. */
function withNavamsha(planets: MaybePlaced[]): Placed[] | null {
  const placed: Placed[] = [];
  for (const planet of planets) {
    if (typeof planet.navamsha_house !== "number") return null;
    placed.push({ ...planet, navamsha_house: planet.navamsha_house });
  }
  return placed;
}

/**
 * The rashi and navamsha charts side by side, each with its lagna written under it, so they can
 * be checked against a paper horoscope at a glance. Only the rashi chart shows when the
 * navamsha houses are not known.
 */
export function ChartPair({ planets, labels, t, lagna, navamshaLagna }: Props) {
  const navamsha = withNavamsha(planets);
  // Kendara reads only the houses for its own mode, so the rashi chart needs no navamsha house.
  const placed: Placed[] = navamsha ?? planets.map((planet) => ({ ...planet, navamsha_house: planet.house }));
  // "Lagna Simha", with the sign's picture and its name in bold.
  const line = (template: string, key?: string | null) => {
    const name = key ? labels.rashi[key]?.name : undefined;
    return key && name ? withSign(template, "sign", key, name) : null;
  };
  const charts = [
    { mode: "rashi" as const, title: t.rashi, sign: lagna, line: line(t.lagna, lagna) },
    ...(navamsha
      ? [{ mode: "navamsha" as const, title: t.navamsha, sign: navamshaLagna, line: line(t.navamshaLagna, navamshaLagna) }]
      : []),
  ];
  return (
    <div className={styles.pair} data-chart-pair>
      {charts.map((chart) => (
        <figure key={chart.mode} className={styles.figure} data-chart={chart.mode}>
          <Kendara
            planets={placed}
            labels={labels}
            mode={chart.mode}
            title={chart.title}
            lagna={chart.sign ?? undefined}
            ariaLabel={fill(t.chartLabel, { chart: chart.title })}
            lagnaMark={t.lagnaMark}
            drawIn={false}
          />
          {chart.line && <figcaption className={styles.caption}>{chart.line}</figcaption>}
        </figure>
      ))}
    </div>
  );
}
