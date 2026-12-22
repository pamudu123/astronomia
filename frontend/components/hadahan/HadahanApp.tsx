"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import {
  type BirthRequest,
  type Hadahan,
  type SavedResult,
  fetchHadahan,
  fill,
  formFor,
  loadDraft,
  loadResult,
  saveDraft,
  saveResult,
} from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { clearHandoff, handoffSnapshot, parseHandoff } from "@/lib/kendara";
import { SEARCH_TIMEOUT_MS } from "@/lib/request";
import { useCalculation } from "@/lib/useCalculation";
import { useHydrated } from "@/lib/useHydrated";
import { useLabels } from "@/lib/useLabels";

import { BirthForm, EMPTY_FORM, type FormValues } from "./BirthForm";
import styles from "./BirthForm.module.css";
import { HadahanResult } from "./HadahanResult";
import { placeLabel } from "./PlaceSearch";

type View =
  | { kind: "form" }
  | { kind: "choice"; pending: Omit<SavedResult, "result">; result: Hadahan }
  | { kind: "result"; saved: SavedResult };

type Props = {
  lang: Locale;
  t: Dictionary["hadahan"];
  guardian: Dictionary["guardian"];
  share: Dictionary["share"];
  /** Text for the Save button. */
  saveText?: Dictionary["saved"];
  yearly?: Dictionary["yearly"];
  /** Text for the link to the old horoscope search, and for a form filled from it. */
  kendara?: Dictionary["kendara"];
  /** Next steps and Remember my chart, under the result. */
  next?: Dictionary["next"];
  remember?: Dictionary["remember"];
};

const noop = () => () => {};

/**
 * The hadahan page. A birth sent from the old horoscope search is read once the page is live,
 * and the form is remounted with it filled in.
 */
export function HadahanApp(props: Props) {
  const raw = useSyncExternalStore(noop, handoffSnapshot, () => "");
  const handoff = parseHandoff(raw, "hadahan");
  return <HadahanPage key={handoff ? raw : ""} {...props} handoff={handoff} />;
}

function HadahanPage({
  lang,
  t,
  guardian,
  share,
  saveText,
  yearly,
  kendara,
  next,
  remember,
  handoff,
}: Props & { handoff: ReturnType<typeof parseHandoff> }) {
  const { labels, failed, retry } = useLabels(lang);
  const [view, setView] = useState<View>({ kind: "form" });
  const [form, setForm] = useState<FormValues>(
    handoff ? { ...EMPTY_FORM, date: handoff.date, time: handoff.time, place: handoff.place } : EMPTY_FORM,
  );
  // Bumped to remount the form with new values (a restored draft, or Edit details).
  const [formKey, setFormKey] = useState(0);
  // The draft is read once the page is live, and only written after that, so the form's
  // first empty values never wipe it (QA report AST-05: switching language keeps the draft).
  const hydrated = useHydrated();
  const [draftRead, setDraftRead] = useState(Boolean(handoff));
  if (hydrated && !draftRead) {
    setDraftRead(true);
    const draft = loadDraft();
    if (draft) {
      setForm(draft);
      setFormKey((key) => key + 1);
    }
  }
  const [filled, setFilled] = useState(Boolean(handoff));
  const { busy, calculate, cancel } = useCalculation();
  const [error, setError] = useState<string | null>(null);

  function fillForm(values: FormValues) {
    setForm(values);
    setFormKey((key) => key + 1);
  }

  // A fresh entry wins over an earlier result still loading in this tab.
  const restoring = useRef<AbortController | null>(null);
  function stopRestoring() {
    if (!restoring.current) return;
    restoring.current.abort();
    restoring.current = null;
    saveResult(null);
    setView({ kind: "form" });
  }

  // Bring back the last result in this tab, in the current language.
  useEffect(() => {
    if (handoff) return; // a birth just sent here wins over an older result
    const saved = loadResult();
    if (!saved) return;
    const controller = new AbortController();
    restoring.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(SEARCH_TIMEOUT_MS)]);
    fetchHadahan(saved.request, lang, signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.status === "ok") setView({ kind: "result", saved: { ...saved, result, lang } });
        else fillForm(formFor(saved));
      })
      .catch((caught: { status?: number }) => {
        if (controller.signal.aborted) return;
        // Refused: these details no longer work. Otherwise the service is only not answering
        // (it may be waking), so the chart stays, and shows as it was in the same language.
        const refused = caught.status === 404 || caught.status === 422;
        if (refused) saveResult(null);
        if (!refused && saved.lang === lang) setView({ kind: "result", saved });
        else fillForm(formFor(saved));
      });
    return () => {
      controller.abort();
      if (restoring.current === controller) restoring.current = null;
    };
  }, [lang, handoff]);

  async function run(request: BirthRequest, pending: Omit<SavedResult, "result">) {
    setError(null);
    await calculate(
      (signal) => fetchHadahan(request, lang, signal),
      (result) => {
        if (result.status === "ok") {
          const saved = { ...pending, request, result, lang };
          saveResult(saved);
          setView({ kind: "result", saved });
          window.scrollTo({ top: 0 });
        } else {
          setView({ kind: "choice", pending: { ...pending, request }, result });
        }
      },
      (caught) => {
        const status = (caught as { status?: number }).status;
        setError(status === 404 ? t.errors.notFound : t.errors.failed);
      },
    );
  }

  if (view.kind === "result" && labels) {
    const { saved } = view;
    return (
      <HadahanResult
        lang={lang}
        t={t.result}
        labels={labels}
        result={saved.result}
        name={saved.name}
        date={saved.request.date}
        time={saved.request.time}
        // In the page's language when the place itself was kept, not as it was typed.
        placeText={saved.form?.place && !saved.form.manual ? placeLabel(saved.form.place, lang) : saved.placeLabel}
        share={share}
        saveText={saveText}
        request={saved.request}
        yearly={yearly}
        next={next}
        remember={remember}
        onEdit={() => {
          // Back to the form as it was submitted, so one field can change (QA report AST-01).
          const values = formFor(saved);
          saveDraft(values);
          saveResult(null);
          fillForm(values);
          setView({ kind: "form" });
        }}
        onAgain={() => {
          // A fresh, empty form for someone else's chart.
          saveDraft(null);
          saveResult(null);
          fillForm(EMPTY_FORM);
          setView({ kind: "form" });
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (view.kind === "choice") {
    const { result, pending } = view;
    const ambiguous = result.status === "ambiguous";
    return (
      <main id="main" className={`container ${styles.page}`}>
        <section className={`rise ${styles.card}`} aria-labelledby="clock-title">
          <h1 id="clock-title" className={`display ${styles.title}`}>
            {ambiguous ? t.clock.ambiguousTitle : t.clock.nonexistentTitle}
          </h1>
          <p className="soft">
            {fill(ambiguous ? t.clock.ambiguous : t.clock.nonexistent, { time: pending.request.time })}
          </p>
          <div className={styles.manual}>
            {result.time.options.map((option) => (
              <button
                key={option.fold}
                type="button"
                className="btn btn-outline lift"
                disabled={busy}
                onClick={() => run({ ...pending.request, fold: option.fold }, pending)}
              >
                {fill(t.clock.option, { offset: option.offset_label, abbreviation: option.abbreviation })}
              </button>
            ))}
          </div>
          <button type="button" className={styles.linkButton} disabled={busy} onClick={() => setView({ kind: "form" })}>
            {t.result.edit}
          </button>
        </section>
      </main>
    );
  }

  return (
    <BirthForm
      guardian={guardian}
      key={formKey}
      lang={lang}
      t={t}
      initial={form}
      // A birth sent from the old horoscope search is for one use only, so it is not kept.
      onChange={draftRead && !filled ? saveDraft : undefined}
      busy={busy || !labels}
      submitting={busy}
      onWithdraw={cancel}
      onEdit={stopRestoring}
      error={error}
      onRetry={failed ? retry : undefined}
      preview={{ labels }}
      notice={filled ? kendara?.handoff.notice : undefined}
      onSubmit={(request, values, placeText) => {
        stopRestoring();
        clearHandoff();
        setFilled(false);
        setForm(values);
        void run(request, { name: values.name.trim(), placeLabel: placeText, request, form: values });
      }}
    />
  );
}
