"use client";

import { useEffect, useState } from "react";

import { type BirthRequest, type Chart, type Labels, fetchChart, fill } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";

import styles from "./ChartPair.module.css";
import { ChartPair, type ChartCheckText } from "./ChartPair";

/** How long typing must pause before the chart is asked for. */
const WAIT_MS = 500;

type Found =
  | { key: string; kind: "ok"; chart: Chart }
  | { key: string; kind: "clock" }
  | { key: string; kind: "failed" };

type Props = {
  /** The birth as it would be sent, or null while a detail is still missing. */
  request: BirthRequest | null;
  lang: Locale;
  labels: Labels | null;
  t: ChartCheckText;
};

/**
 * The lagna and navamsha charts under a birth form, worked out as soon as the date, time and
 * place are all given, so they can be checked against a paper horoscope before going on.
 * Nothing shows until then. The birth goes in the body of a POST, as on submitting.
 */
export function ChartPreview({ request, lang, labels, t }: Props) {
  const key = request ? JSON.stringify(request) : "";
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchChart(JSON.parse(key) as BirthRequest, lang, controller.signal)
        .then((result) =>
          setFound(
            result.status === "ok" && result.chart
              ? { key, kind: "ok", chart: result.chart }
              : { key, kind: result.status === "ok" ? "failed" : "clock" },
          ),
        )
        .catch(() => {
          if (!controller.signal.aborted) setFound({ key, kind: "failed" });
        });
    }, WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, lang]);

  if (!key || !labels) return null;
  const current = found?.key === key ? found : null;
  // The last chart stays, faded, while the new one is worked out.
  const shown = current ?? (found?.kind === "ok" ? found : null);
  const chart = shown?.kind === "ok" ? shown.chart : null;
  const moon = chart?.moon;

  return (
    <section className={styles.check} aria-label={t.title} data-chart-check={current?.kind ?? "working"}>
      <p className={styles.checkTitle}>{t.title}</p>
      <p className={styles.checkLead}>{t.lead}</p>
      <div aria-live="polite">
        {!current && !chart && <p className={styles.checkStatus}>{t.working}</p>}
        {current?.kind === "clock" && <p className={styles.checkStatus}>{t.clock}</p>}
        {current?.kind === "failed" && <p className={styles.checkStatus}>{t.failed}</p>}
        {chart && moon && (
          <p className={`${styles.checkFacts} ${current ? "" : styles.stale}`}>
            {/* Read aloud with the facts below; the lagnas are written under each chart. */}
            <span className="visually-hidden">
              {fill(t.lagna, { sign: labels.rashi[chart.lagna.sign].name })},{" "}
              {fill(t.navamshaLagna, { sign: labels.rashi[chart.lagna.navamsha_sign].name })},{" "}
            </span>
            <span>{fill(t.star, { star: labels.nakshatra[moon.nakshatra], pada: moon.pada })}</span>
          </p>
        )}
      </div>
      {chart && (
        <div className={current ? undefined : styles.stale} aria-busy={!current || undefined}>
          <ChartPair
            planets={chart.planets}
            labels={labels}
            t={t}
            lagna={chart.lagna.sign}
            navamshaLagna={chart.lagna.navamsha_sign}
          />
        </div>
      )}
      {chart && current && !chart.time_check.stable && <p className={styles.checkWarn}>{chart.time_check.reason}</p>}
    </section>
  );
}
