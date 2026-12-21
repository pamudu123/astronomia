"use client";

import Link from "next/link";
import { useState } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { NextSteps } from "@/components/NextSteps";
import { GuardianConsent, useGuardianConsent } from "@/components/guardian/GuardianConsent";
import { BirthForm, EMPTY_FORM, type FormValues } from "@/components/hadahan/BirthForm";
import { type BabyLetters, fetchBabyLetters } from "@/lib/babynames";
import { type BirthRequest, fill, loadResult } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { useCalculation } from "@/lib/useCalculation";
import { useHydrated } from "@/lib/useHydrated";

import styles from "./BabyNames.module.css";
import { NameSuggestions } from "./NameSuggestions";
import { PadaCards } from "./PadaCards";

type Props = {
  t: Dictionary["babyNames"];
  hadahan: Dictionary["hadahan"];
  guardian: Dictionary["guardian"];
  lang: Locale;
  /** Next steps under the letters. */
  next?: Dictionary["next"];
};

/**
 * Birth details in, the birth star, pada and starting letters out. The details are a child's:
 * nothing is sent without a guardian's consent, and the AI never sees the result (docs/09).
 */
export function BabyLettersApp({ t, hadahan, guardian, lang, next }: Props) {
  const hydrated = useHydrated();
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [clock, setClock] = useState(false);
  const [result, setResult] = useState<BabyLetters | null>(null);
  const { busy, calculate, cancel } = useCalculation();
  const consent = useGuardianConsent(cancel);
  // A hadahan made earlier in this tab saves typing. Read only after hydration.
  const saved = hydrated ? loadResult() : null;

  async function run(request: BirthRequest) {
    if (!consent.check()) return;
    setError(null);
    setClock(false);
    await calculate(
      (signal) => fetchBabyLetters(request, lang, true, signal),
      (answer) => {
        if (answer.status === "ok") setResult(answer);
        else setClock(true);
      },
      () => setError(t.failed),
    );
  }

  const chart = result?.chart;
  if (result && chart && result.letter && result.star_letters) {
    const check = chart.time_check;
    const warn = !check.stable || result.nearby.length > 0;
    return (
      <>
      <section className={styles.panel} aria-labelledby="baby-result-title" data-card="baby-result">
        <h2 id="baby-result-title" className={`display ${styles.sectionTitle}`}>
          {t.letter}
        </h2>
        <div className={styles.answer}>
          <div className={styles.bigLetter} data-letter={result.letter.letter}>
            <span className={`sinhala ${styles.letter}`} lang="si">
              {result.letter.letter}
            </span>
            <span className={styles.latin}>{result.letter.latin}</span>
          </div>
          <dl className={styles.facts}>
            <div>
              <dt>{t.star}</dt>
              <dd>{chart.star_name}</dd>
            </div>
            <div>
              <dt>{t.pada}</dt>
              <dd>{chart.pada}</dd>
            </div>
          </dl>
        </div>
        <div className={`${styles.check} ${warn ? styles.checkWarn : ""}`} data-card="time-check">
          <span className={styles.checkTitle}>{t.timeCheck}</span>
          <p>{check.reason}</p>
          {result.nearby.map((near) => (
            <p key={`${near.star}-${near.pada}`}>{near.text}</p>
          ))}
          {result.nearby.length > 0 && <p className={styles.small}>{t.timeNote}</p>}
          {!check.stable && result.nearby.length === 0 && <p>{t.sameLetter}</p>}
        </div>
        <p className={styles.small}>
          {fill(t.timezone, { timezone: chart.timezone, offset: chart.offset })} · {chart.day_note}
        </p>
        <p className="soft">{t.nextLetter}</p>
        <p className={styles.small}>{t.provisional} {fill(t.method, { rules: result.rule_set })}</p>

        <h3 className={`display ${styles.sectionTitle}`}>
          {fill(t.allPadas, { star: result.star_letters.star_name })}
        </h3>
        <PadaCards t={t} padas={result.star_letters.padas} current={chart.pada} />

        <details className={styles.family}>
          <summary>{t.extraTitle}</summary>
          <dl className={styles.facts}>
            <div>
              <dt>{t.rashi}</dt>
              <dd>{chart.rashi_name}</dd>
            </div>
            <div>
              <dt>{t.lagna}</dt>
              <dd>{chart.lagna_name}</dd>
            </div>
            <div>
              <dt>{t.weekday}</dt>
              <dd>{chart.weekday_name}</dd>
            </div>
          </dl>
          {result.lagna_letters && result.weekday_letters && (
            <>
              <p className="soft">{t.extraLead}</p>
              <div className={styles.extra}>
                <div className={styles.extraCard}>
                  <span className={styles.small}>{fill(t.lagnaLetters, { lagna: result.lagna_letters.name })}</span>
                  <span className={`sinhala ${styles.letterRow}`} lang="si">
                    {result.lagna_letters.letters.map((letter) => (
                      <span key={letter}>{letter}</span>
                    ))}
                  </span>
                </div>
                <div className={styles.extraCard}>
                  <span className={styles.small}>
                    {fill(t.weekdayLetters, { weekday: result.weekday_letters.name })}
                  </span>
                  <span className={`sinhala ${styles.letterRow}`} lang="si">
                    {result.weekday_letters.letters.map((letter) => (
                      <span key={letter}>{letter}</span>
                    ))}
                  </span>
                </div>
              </div>
            </>
          )}
        </details>
        <div className={styles.actions}>
          <Link href={`/${lang}/baby-names/${chart.star}`} className="btn btn-outline lift">
            {fill(t.starTitle, { star: chart.star_name })}
          </Link>
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => {
              setResult(null);
              consent.reset();
            }}
          >
            {t.again}
          </button>
        </div>
      </section>
      <NameSuggestions
        t={t}
        lang={lang}
        letters={result.star_letters.padas.map((pada) => pada.letter)}
        selected={[result.letter.letter]}
      />
      {next && (
        <NextSteps
          title={next.title}
          steps={[
            { id: "first-letters", href: `/${lang}/first-letters`, label: next.baby.firstLetters },
            { id: "hadahan", href: `/${lang}/hadahan`, label: next.baby.hadahan },
            { id: "nakath", href: `/${lang}/nakath`, label: next.baby.nakath },
          ]}
        />
      )}
      </>
    );
  }

  return (
    <section className={styles.panel} data-card="baby-form">
      <p className={styles.small}>{t.provisional}</p>
      <GuardianConsent t={guardian} lang={lang} tool="babyNames" consent={consent} />
      {saved && (
        <div className={styles.actions}>
          <button
            type="button"
            className="btn btn-outline lift"
            disabled={busy}
            onClick={() => void run(saved.request)}
          >
            {busy ? t.working : saved.name ? fill(t.useSavedNamed, { name: saved.name }) : t.useSaved}
          </button>
        </div>
      )}
      <BirthForm
        lang={lang}
        t={hadahan}
        initial={form}
        busy={busy}
        error={error}
        askName={false}
        lookUpTime={consent.given}
        onReplaceDate={consent.reset}
        embedded={{ title: t.formTitle, lead: t.formLead, submit: t.submit, working: t.working }}
        onSubmit={(request, values) => {
          setForm(values);
          void run(request);
        }}
      />
      {clock && (
        <p className={styles.small} role="alert">
          {t.clock}
        </p>
      )}
    </section>
  );
}
