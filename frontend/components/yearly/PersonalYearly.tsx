"use client";

import { useContext, useState } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import changeStyles from "@/components/changes/Changes.module.css";
import { BirthForm, EMPTY_FORM, type FormValues } from "@/components/hadahan/BirthForm";
import { type BirthRequest, fill, loadResult } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { useCalculation } from "@/lib/useCalculation";
import { useHydrated } from "@/lib/useHydrated";
import { useLabels } from "@/lib/useLabels";
import { withSign } from "@/components/SignName";
import { type PersonalYear, fetchPersonalYear } from "@/lib/yearly";

import { Lock } from "@/components/Icons";
import { BuyInvite } from "@/components/paid/BuyInvite";
import { PaidText, ReportAccessProvider } from "@/components/paid/ReportAccess";
import { AiExplain } from "@/components/assistant/Explain";
import { useAssistantContext } from "@/components/assistant/PageContext";
import { PAGE_PLACES } from "@/lib/assistant/explain";
import { personalYearContext } from "@/lib/assistant/pages";

import { YearView } from "./YearView";

type Props = {
  t: Dictionary["yearly"];
  names: Pick<Dictionary["changes"], "planet" | "house">;
  hadahan: Dictionary["hadahan"];
  guardian: Dictionary["guardian"];
  lang: Locale;
  year: number;
  /** Other words for the question, where the page asks it first (the list of lagnas). */
  ask?: { title: string; lead: string };
};

/** "Your own 2027": the year counted from the visitor's lagna and Moon sign. */
export function PersonalYearly({ t, names, hadahan, guardian, lang, year, ask }: Props) {
  const p = t.personal;
  const hydrated = useHydrated();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  // For the lagna and navamsha charts drawn under the form, to check against a horoscope copy.
  const { labels } = useLabels(lang);
  const { busy, calculate, cancel } = useCalculation();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PersonalYear | null>(null);
  // The chart asked about, when its full hadahan report is not bought yet (the server's 402).
  const [locked, setLocked] = useState<{ request: BirthRequest; name: string } | null>(null);
  // What the AI assistant sees: this result, with no birth details.
  const [child, setChild] = useState(false);
  const context = result && !child ? personalYearContext(result, lang) : null;
  useAssistantContext(context);
  const [clock, setClock] = useState(false);
  // A hadahan made earlier in this tab saves typing. Read only after hydration.
  const saved = hydrated ? loadResult() : null;
  const title = fill(p.title, { year });
  const asked = ask ?? { title, lead: p.lead };

  async function run(request: BirthRequest, name: string) {
    setError(null);
    setClock(false);
    setLocked(null);
    await calculate(
      (signal) => fetchPersonalYear(year, request, lang, name, signal),
      (answer) => {
        if (answer.status === "ok") {
          setChild(Boolean(request.guardian_consent));
          setResult(answer);
          setShowForm(false);
        } else {
          setClock(true);
        }
      },
      (failure) => {
        if ((failure as { status?: number }).status === 402) {
          if (request.guardian_consent) {
            setError(hadahan.errors.childYear);
          } else {
            setLocked({ request, name });
            setShowForm(false);
          }
        } else {
          setError(hadahan.errors.failed);
        }
      },
    );
  }

  if (result?.lagna && result.gochara) {
    return (
      <section id="personal-year" className={changeStyles.personal} aria-labelledby="personal-year-title" data-card="personal-year">
        <h2 id="personal-year-title" className={`display ${changeStyles.sectionTitle}`}>
          {title}
        </h2>
        <p className="soft">{t.provisional}</p>
        <p className={changeStyles.facts}>
          <span>{withSign(p.yourLagna, "lagna", result.lagna.sign, result.lagna.sign_name)}</span>
          <span>{fill(p.yourMoon, { sign: result.gochara.sign_name })}</span>
        </p>
        <YearView
          t={t}
          names={names}
         
          year={result.lagna}
          lang={lang}
          id="personal-lagna"
          heading={fill(p.fromLagna, { lagna: result.lagna.sign_name })}
        />
        <YearView
          t={t}
          names={names}
         
          year={result.gochara}
          lang={lang}
          id="personal-moon"
          heading={fill(p.fromMoon, { sign: result.gochara.sign_name })}
        />
        <AiExplain chapters={PAGE_PLACES.year} lang={lang} facts={context} />
        <button type="button" className={changeStyles.linkButton} onClick={() => setResult(null)}>
          {p.again}
        </button>
      </section>
    );
  }

  if (locked) {
    return (
      <section
        id="personal-year"
        className={changeStyles.personal}
        aria-labelledby="personal-year-title"
        data-card="personal-year"
        data-locked="personal_year"
      >
        <ReportAccessProvider report={{ kind: "hadahan", name: locked.name, birth: { ...locked.request, lang } }}>
          <LockedYear lang={lang} title={title} year={year} />
        </ReportAccessProvider>
        <button type="button" className={changeStyles.linkButton} onClick={() => setLocked(null)}>
          {p.again}
        </button>
      </section>
    );
  }

  return (
    <section id="personal-year" className={changeStyles.personal} aria-labelledby="personal-year-title" data-card="personal-year">
      {!showForm && (
        <>
          <h2 id="personal-year-title" className={`display ${changeStyles.sectionTitle}`}>
            {asked.title}
          </h2>
          <p className="soft">{asked.lead}</p>
          <div className={changeStyles.actions}>
            {saved && (
              <button
                type="button"
                className="btn btn-primary lift"
                disabled={busy}
                onClick={() => void run(saved.request, saved.name)}
              >
                {busy ? p.working : saved.name ? fill(p.useSavedNamed, { name: saved.name }) : p.useSaved}
              </button>
            )}
            <button
              type="button"
              className={`btn ${saved ? "btn-outline" : "btn-primary"} lift`}
              disabled={!hydrated}
              onClick={() => setShowForm(true)}
            >
              {p.other}
            </button>
          </div>
        </>
      )}
      {showForm && (
        <BirthForm
          guardian={guardian}
          onWithdraw={cancel}
          lang={lang}
          t={hadahan}
          initial={form}
          busy={busy}
          error={error}
          embedded={{ title: asked.title, lead: asked.lead, submit: p.submit, working: p.working }}
          preview={{ labels }}
          onSubmit={(request, values) => {
            setForm(values);
            void run(request, values.name.trim());
          }}
        />
      )}
      {clock && (
        <p className={changeStyles.small} role="alert">
          {p.clock}
        </p>
      )}
      {error && !showForm && (
        <p className={changeStyles.small} role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

/** "Your own {year}" before the full hadahan report of that chart is bought. */
function LockedYear({ lang, title, year }: { lang: Locale; title: string; year: number }) {
  const t = useContext(PaidText);
  return (
    <>
      <h2 id="personal-year-title" className={`display ${changeStyles.sectionTitle}`}>
        <Lock size={22} color="var(--gold)" /> {title}
        {t && <span className="visually-hidden"> ({t.locked})</span>}
      </h2>
      {t && <p className="soft">{fill(t.yearLocked, { year })}</p>}
      <BuyInvite lang={lang} compact />
    </>
  );
}
