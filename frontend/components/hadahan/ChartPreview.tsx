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
  onMoon?: (moon: { key: string; star: string } | null) => void;
};

/**
 * The lagna and navamsha charts under a birth form, worked out as soon as the date, time and
 * place are all given, so they can be checked against a paper horoscope before going on.
 * Nothing shows until then. The birth goes in the body of a POST, as on submitting.
 */
export function ChartPreview({ request, lang, labels, t, onMoon }: Props) {
  const key = request ? JSON.stringify(request) : "";
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchChart(JSON.parse(key) as BirthRequest, lang, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          onMoon?.(result.status === "ok" && result.chart ? { key, star: result.chart.moon.nakshatra } : null);
          setFound(
            result.status === "ok" && result.chart
              ? { key, kind: "ok", chart: result.chart }
              : { key, kind: result.status === "ok" ? "failed" : "clock" },
          );
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          onMoon?.(null);
          setFound({ key, kind: "failed" });
        });
    }, WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, lang, onMoon]);

  if (!key || !labels) return null;
  const current = found?.key === key ? found : null;
  const chart = current?.kind === "ok" ? current.chart : null;
  const moon = chart?.moon;

  return (
    <section className={styles.check} aria-label={t.title} data-chart-check={current?.kind ?? "working"}>
      <p className={styles.checkTitle}>{t.title}</p>
      <div aria-live="polite">
        {!current && !chart && <p className={styles.checkStatus}>{t.working}</p>}
        {current?.kind === "clock" && <p className={styles.checkStatus}>{t.clock}</p>}
        {current?.kind === "failed" && <p className={styles.checkStatus}>{t.failed}</p>}
        {chart && moon && (
          <p className={styles.checkFacts}>
            {/* Read aloud with the facts below; the lagnas are written under each chart. */}
            <span className="visually-hidden">
              {fill(t.lagna, { sign: labels.rashi[chart.lagna.sign].name })},{" "}
              {fill(t.navamshaLagna, { sign: labels.rashi[chart.lagna.navamsha_sign].name })},{" "}
            </span>
            <span>{fill(t.star, { star: labels.nakshatra[moon.nakshatra] })}</span>
          </p>
        )}
      </div>
      {chart && (
        <div>
          <ChartPair
            planets={chart.planets}
            labels={labels}
            t={t}
            lagna={chart.lagna.sign}
            navamshaLagna={chart.lagna.navamsha_sign}
          />
        </div>
      )}
    </section>
  );
}
