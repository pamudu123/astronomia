"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { PrivateResult } from "@/components/assistant/PageContext";
import { GuardianConsent, useGuardianConsent } from "@/components/guardian/GuardianConsent";
import { includesChild } from "@/lib/porondam";
import { HadahanResult } from "@/components/hadahan/HadahanResult";
import { PorondamResult } from "@/components/porondam/PorondamResult";
import { type SavedDetail, birthOf, getSaved, matchOf } from "@/lib/account";
import { type Labels, fetchLabels, fill, formatDate, isChild } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { SRI_LANKA, todayIn } from "@/lib/nakath";
import { RequestError } from "@/lib/request";

import styles from "./MyReports.module.css";
import { useAccountRevision } from "./useAccountRevision";
import { savedTitle } from "./MyReportsApp";

type View =
  | { kind: "loading" }
  | { kind: "gone" }
  | { kind: "error" }
  | { kind: "ok"; saved: SavedDetail; labels: Labels };

type Props = { lang: Locale; id: string; dict: Dictionary };

/**
 * One saved report, as it was when saved. It comes with the details it was made from, so the
 * PDF and Share buttons work as on the result itself.
 */
export function SavedReportApp(props: Props) {
  const revision = useAccountRevision(true);
  const [attempt, setAttempt] = useState(0);
  return (
    <SavedReport
      key={[props.lang, props.id, revision, attempt].join("/")}
      {...props}
      retry={() => setAttempt((n) => n + 1)}
    />
  );
}

function SavedReport({ lang, id, dict, retry }: Props & { retry: () => void }) {
  const t = dict.saved;
  const consent = useGuardianConsent();
  const [view, setView] = useState<View>({ kind: "loading" });

  useEffect(() => {
    let current = true;
    const detail = getSaved(id, lang).catch((error: unknown) => {
      if (error instanceof RequestError && [403, 404, 410].includes(error.status)) return null;
      throw error;
    });
    Promise.all([detail, fetchLabels(lang)])
      .then(([saved, labels]) => {
        if (current) setView(saved ? { kind: "ok", saved, labels } : { kind: "gone" });
      })
      .catch(() => {
        if (current) setView({ kind: "error" });
      });
    return () => {
      current = false;
    };
  }, [id, lang]);

  if (view.kind === "loading") {
    return (
      <main id="main" className={`container ${styles.page}`}>
        <p role="status" className="soft">
          {t.loading}
        </p>
      </main>
    );
  }

  if (view.kind === "gone" || view.kind === "error") {
    const gone = view.kind === "gone";
    return (
      <main id="main" className={`container ${styles.page}`}>
        <section className={`rise ${styles.empty}`} data-saved-gone={gone || undefined}>
          <Image src="/images/moon.png" alt="" width={160} height={160} className={styles.moon} />
          <h1 className={`display ${styles.title}`}>{gone ? t.goneTitle : t.title}</h1>
          {gone ? (
            <p className="soft">{t.goneText}</p>
          ) : (
            <>
              <p role="alert">{t.unavailable}</p>
              <button type="button" className="btn btn-outline lift" data-saved-retry onClick={retry}>
                {t.retry}
              </button>
            </>
          )}
          <Link href={`/${lang}/my`} className="btn btn-primary lift">
            {t.back}
          </Link>
        </section>
      </main>
    );
  }

  const { saved, labels } = view;
  const request = saved.request;
  // Older reports still open. A new calculation needs fresh permission.
  const child = request.kind === "hadahan" && isChild(request.birth.date);
  const minorMatch = request.kind === "porondam" && includesChild(matchOf(request.match));
  const MatchScope = minorMatch ? PrivateResult : Fragment;
  const savedDay = formatDate(saved.created_at, lang);
  // Some parts are kept from the day it was saved, others are worked out as the page opens.
  const times = {
    frozen: fill(t.frozen, { date: savedDay }),
    live: fill(t.live, { date: formatDate(todayIn(SRI_LANKA), lang) }),
  };

  return (
    <>
      <div className={`container ${styles.bannerWrap}`}>
        <aside className={`rise ${styles.banner}`} data-saved-banner>
          <span className={styles.pill}>{t.banner}</span>
          <span>{savedTitle(saved, dict)}</span>
          <span className="soft">{fill(t.savedOn, { date: savedDay })}</span>
          <span className={styles.spacer} />
          <Link href={`/${lang}/my`} className={styles.back}>
            {t.back}
          </Link>
          <p className={styles.bannerNote} data-saved-note>
            {request.kind === "hadahan" ? t.savedNoteHadahan : t.savedNotePorondam}
          </p>
          {child && <GuardianConsent t={dict.guardian} lang={lang} tool="hadahan" consent={consent} />}
          {minorMatch && <p className="soft">{dict.porondam.form.adults}</p>}
        </aside>
      </div>

      {saved.hadahan_result && request.kind === "hadahan" && (
        <HadahanResult
          lang={lang}
          t={dict.hadahan.result}
          labels={labels}
          result={saved.hadahan_result.result}
          name={saved.hadahan_result.name}
          date={saved.hadahan_result.date}
          time={saved.hadahan_result.time}
          placeText={saved.hadahan_result.place}
          share={dict.share}
          request={child && !consent.given ? undefined : {
            ...birthOf(request.birth),
            ...(child && { guardian_consent: true }),
          }}
          savedTimes={times}
        />
      )}
      {saved.porondam_result && request.kind === "porondam" && (
        <MatchScope>
          <PorondamResult
            lang={lang}
            t={dict.porondam.result}
            f={dict.porondam.form}
            check={dict.hadahan.chartCheck}
            labels={labels}
            result={saved.porondam_result}
            share={dict.share}
            request={minorMatch ? undefined : matchOf(request.match)}
            timeline={dict.porondam.timeline}
            savedTimes={times}
            road={{ text: dict.porondam.road, words: dict.hadahan.result.road }}
          />
        </MatchScope>
      )}
    </>
  );
}
