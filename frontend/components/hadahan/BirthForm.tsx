"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { GuardianConsent, useGuardianConsent } from "@/components/guardian/GuardianConsent";
import { ArrowRight } from "@/components/Icons";
import {
  type BirthRequest,
  EMPTY_FORM,
  type FormValues,
  type Labels,
  fill,
  isChild,
  resolveTime,
  todayIn,
} from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { useHydrated } from "@/lib/useHydrated";

import styles from "./BirthForm.module.css";
import { BirthMoon } from "./BirthMoon";
import { ChartPreview } from "./ChartPreview";
import { PlaceSearch, placeLabel } from "./PlaceSearch";

export { EMPTY_FORM, type FormValues };

/** Changing any of these makes an earlier clock-change choice meaningless. */
const WHEN_AND_WHERE: ReadonlySet<keyof FormValues> = new Set([
  "date",
  "time",
  "place",
  "manual",
  "latitude",
  "longitude",
  "timezone",
]);

type Props = {
  lang: Locale;
  t: Dictionary["hadahan"];
  initial: FormValues;
  busy: boolean;
  /** Keep inputs editable while labels load. Lock only a submitted birth. */
  submitting?: boolean;
  onWithdraw?: () => void;
  onReplaceDate?: () => void;
  /** Actual edits only, separate from updating the draft on initial render. */
  onEdit?: () => void;
  error: string | null;
  /** Set when the form's names could not be loaded: says so, with a way to ask again. */
  onRetry?: () => void;
  onSubmit: (
    request: BirthRequest,
    values: FormValues,
    placeText: string,
  ) => void;
  /** Shown inside another page: no page wrapper or side panel, and its own heading. */
  embedded?: { title: string; lead: string; submit: string; working: string };
  /** A line above the fields, such as where the values came from. */
  notice?: string;
  /** Called as the values change, so a page can keep a draft. */
  onChange?: (values: FormValues) => void;
  /** The two dedicated child tools already collect consent outside this form. */
  guardian?: Dictionary["guardian"];
  /** False where no name is needed (the child tools). */
  askName?: boolean;
  /** False keeps the birth details in the browser until submitted: no time zone lookup. */
  lookUpTime?: boolean;
  /**
   * Draw the lagna and navamsha charts under the fields once the details are complete, so they
   * can be checked against a horoscope copy before going on. Needs lookUpTime too.
   */
  preview?: { labels: Labels | null };
};

export type FieldProblem = "date" | "latitude" | "longitude" | "timezone";

/** The time zone in its standard spelling, or null when it is not a real zone name. */
export function canonicalTimezone(name: string): string | null {
  const text = name.trim();
  if (!text) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: text }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

const inRange = (text: string, limit: number) => {
  const value = Number(text);
  return text.trim() !== "" && Number.isFinite(value) && Math.abs(value) <= limit;
};

/** Today where the birth was (or where the visitor is, until a place is given). */
export const latestBirth = (values: FormValues, now?: Date) =>
  todayIn(canonicalTimezone(values.manual ? values.timezone : (values.place?.timezone ?? "")) ?? undefined, now);

/** A five digit year, which a date box allows, is longer than any real date. */
const isFuture = (values: FormValues, now?: Date) =>
  values.date.length > 10 || values.date > latestBirth(values, now);

/**
 * A date still to come, or typed coordinates or time zone that cannot work, so each can be named beside its field
 * instead of one generic failure after submitting (QA report AST-06). Empty fields are not
 * problems here: the form asks for missing details separately.
 */
export function fieldProblems(values: FormValues, now?: Date): FieldProblem[] {
  const problems: FieldProblem[] = [];
  if (values.date && isFuture(values, now)) problems.push("date");
  if (!values.manual) return problems;
  if (values.latitude.trim() && !inRange(values.latitude, 90)) problems.push("latitude");
  if (values.longitude.trim() && !inRange(values.longitude, 180)) problems.push("longitude");
  if (values.timezone.trim() && !canonicalTimezone(values.timezone)) problems.push("timezone");
  return problems;
}

export type MissingField = "date" | "time" | "place" | "latitude" | "longitude" | "timezone";

/** The details still empty, in the order the form asks for them (QA-05). */
export function missingFields(values: FormValues): MissingField[] {
  const missing: MissingField[] = [];
  if (!values.date) missing.push("date");
  if (!values.time) missing.push("time");
  if (!values.manual) return values.place ? missing : [...missing, "place"];
  for (const field of ["latitude", "longitude", "timezone"] as const) {
    if (!values[field].trim()) missing.push(field);
  }
  return missing;
}

export function toRequest(values: FormValues): BirthRequest | null {
  if (!values.date || !values.time) return null;
  const fold = values.fold === undefined ? {} : { fold: values.fold };
  if (values.manual) {
    const latitude = Number(values.latitude);
    const longitude = Number(values.longitude);
    const timezone = canonicalTimezone(values.timezone);
    if (!values.latitude || !values.longitude || !timezone) return null;
    if (fieldProblems(values).length > 0) return null;
    return {
      date: values.date,
      time: values.time,
      latitude,
      longitude,
      timezone,
      ...fold,
    };
  }
  if (!values.place) return null;
  return { date: values.date, time: values.time, place_id: values.place.id, ...fold };
}

export function BirthForm({
  lang,
  t,
  initial,
  busy,
  submitting = busy,
  onWithdraw,
  onReplaceDate,
  onEdit,
  error,
  onRetry,
  onSubmit,
  embedded,
  notice,
  onChange,
  askName = true,
  guardian,
  lookUpTime: lookupEnabled = true,
  preview,
}: Props) {
  const hydrated = useHydrated();
  // Unique per form, so two forms on a page (or a page kept alive after navigation)
  // never share an id and a label never names the wrong field (QA report AST-08).
  const uid = useId();
  const ids = {
    name: `${uid}-name`,
    date: `${uid}-date`,
    time: `${uid}-time`,
    lat: `${uid}-lat`,
    lon: `${uid}-lon`,
    tz: `${uid}-tz`,
    tzHint: `${uid}-tz-hint`,
    place: `${uid}-place`,
  };
  const problemIds: Record<FieldProblem, string> = {
    date: `${uid}-date-error`,
    latitude: `${uid}-lat-error`,
    longitude: `${uid}-lon-error`,
    timezone: `${uid}-tz-error`,
  };
  const fieldIds: Record<FieldProblem | MissingField, string> = {
    date: ids.date,
    time: ids.time,
    place: ids.place,
    latitude: ids.lat,
    longitude: ids.lon,
    timezone: ids.tz,
  };
  const [values, setValues] = useState<FormValues>(initial);
  const [unknownTime, setUnknownTime] = useState(false);
  const [zoneInfo, setZoneInfo] = useState<{ key: string; offset: string | null } | null>(null);
  const [moon, setMoon] = useState<{ key: string; star: string } | null>(null);
  // Problems and missing details show once the visitor has tried to submit, then update as they type.
  const [checked, setChecked] = useState(false);
  const f = t.form;

  const consent = useGuardianConsent(onWithdraw);
  const child = Boolean(guardian && isChild(values.date));
  const lookUpTime = lookupEnabled && (!child || consent.given);
  const raw = toRequest(values);
  const request = raw && child && consent.given ? { ...raw, guardian_consent: true as const } : raw;
  const problems = checked ? fieldProblems(values) : [];
  const missing = checked ? missingFields(values) : [];
  const invalid = (field: MissingField | FieldProblem) =>
    missing.some((item) => item === field) || problems.some((item) => item === field) || undefined;
  const problem = (field: FieldProblem) =>
    problems.includes(field) ? (
      <p id={problemIds[field]} className={styles.fieldError}>
        {t.errors[field]}
      </p>
    ) : null;
  const requestKey = request ? JSON.stringify(request) : "";
  const offset = zoneInfo?.key === requestKey ? zoneInfo.offset : null;
  const previewStar = moon?.key === requestKey ? moon.star : undefined;

  useEffect(() => {
    if (!requestKey || !lookUpTime) return;
    const controller = new AbortController();
    resolveTime(JSON.parse(requestKey) as BirthRequest, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setZoneInfo({ key: requestKey, offset: result.offset_label ?? null });
      })
      .catch(() => {
        if (!controller.signal.aborted) setZoneInfo(null);
      });
    return () => controller.abort();
  }, [requestKey, lookUpTime]);

  useEffect(() => {
    onChange?.(values);
  }, [values, onChange]);

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    onEdit?.();
    if (key === "date" && value !== values.date) {
      if (values.date) onReplaceDate?.();
      consent.reset();
    }
    if (WHEN_AND_WHERE.has(key)) {
      setMoon(null);
      setZoneInfo(null);
    }
    setValues((current) => {
      const next = { ...current, [key]: value };
      if (WHEN_AND_WHERE.has(key)) delete next.fold;
      return next;
    });
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || unknownTime) return;
    setChecked(true);
    const wrong = [...missingFields(values), ...fieldProblems(values)];
    const ready = request;
    if (wrong.length > 0 || !ready) {
      // Take the visitor to the first field to fix; its message is read with it.
      if (wrong.length > 0) document.getElementById(fieldIds[wrong[0]])?.focus();
      return;
    }
    if (child && !consent.check()) return;
    const placeText = values.manual
      ? `${values.latitude}, ${values.longitude}`
      : values.place
        ? placeLabel(values.place, lang)
        : "";
    onSubmit(ready, child ? { ...values, name: "" } : values, placeText);
  }

  const Heading = embedded ? "h2" : "h1";
  const fields = (
    <>
      <fieldset className="form-lock" disabled={submitting}>
        {notice && (
          <p className={styles.note} data-notice>
            {notice}
          </p>
        )}

        {askName && !child && (
          <div className={styles.field}>
            <label htmlFor={ids.name} className={styles.label}>
              {f.name}
            </label>
            <input
              id={ids.name}
              className={styles.input}
              type="text"
              autoComplete="off"
              maxLength={60}
              value={values.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </div>
        )}

        <div className={styles.pair}>
          <div className={styles.field}>
            <label htmlFor={ids.date} className={styles.label}>
              {f.date}
            </label>
            <input
              id={ids.date}
              className={styles.input}
              type="date"
              min="1800-01-01"
              max={hydrated ? latestBirth(values) : undefined}
              required
              aria-invalid={invalid("date")}
              aria-describedby={problems.includes("date") ? problemIds.date : undefined}
              value={values.date}
              onChange={(e) => set("date", e.target.value)}
            />
            {problem("date")}
          </div>
          <div className={styles.field}>
            <label htmlFor={ids.time} className={styles.label}>
              {f.time}
            </label>
            <input
              id={ids.time}
              className={styles.input}
              type="time"
              required
              aria-invalid={invalid("time")}
              disabled={unknownTime}
              value={values.time}
              onChange={(e) => set("time", e.target.value)}
            />
          </div>
        </div>

      </fieldset>
      {guardian && child && (
        <GuardianConsent t={guardian} lang={lang} tool="hadahan" consent={consent} />
      )}
      <fieldset className="form-lock" disabled={submitting}>
        <label className={embedded ? styles.check : `${styles.check} ${styles.checkQuiet}`}>
          <input
            type="checkbox"
            checked={unknownTime}
            onChange={(e) => setUnknownTime(e.target.checked)}
          />
          {f.unknownTime}
        </label>
        {unknownTime && (
          <div className={styles.note} role="status" data-unknown-time>
            <p>{embedded ? f.unknownTimeShort : f.unknownTimeNote}</p>
            <p className={styles.noteLinks}>
              {!embedded && <Link href={`/${lang}/porondam?mode=stars`}>{f.unknownTimeStars}</Link>}
              <Link href={`/${lang}/kendara`}>{f.unknownTimeOld}</Link>
            </p>
          </div>
        )}

        {values.manual ? (
          <div className={styles.manual}>
            <div className={styles.pair}>
              <div className={styles.field}>
                <label htmlFor={ids.lat} className={styles.label}>
                  {f.latitude}
                </label>
                <input
                  id={ids.lat}
                  className={styles.input}
                  inputMode="decimal"
                  placeholder="7.2906"
                  aria-invalid={invalid("latitude")}
                  aria-describedby={problems.includes("latitude") ? problemIds.latitude : undefined}
                  value={values.latitude}
                  onChange={(e) => set("latitude", e.target.value)}
                />
                {problem("latitude")}
              </div>
              <div className={styles.field}>
                <label htmlFor={ids.lon} className={styles.label}>
                  {f.longitude}
                </label>
                <input
                  id={ids.lon}
                  className={styles.input}
                  inputMode="decimal"
                  placeholder="80.6336"
                  aria-invalid={invalid("longitude")}
                  aria-describedby={problems.includes("longitude") ? problemIds.longitude : undefined}
                  value={values.longitude}
                  onChange={(e) => set("longitude", e.target.value)}
                />
                {problem("longitude")}
              </div>
            </div>
            <div className={styles.field}>
              <label htmlFor={ids.tz} className={styles.label}>
                {f.timezone}
              </label>
              <input
                id={ids.tz}
                className={styles.input}
                autoComplete="off"
                placeholder="Asia/Colombo"
                aria-describedby={problems.includes("timezone") ? `${problemIds.timezone} ${ids.tzHint}` : ids.tzHint}
                aria-invalid={invalid("timezone")}
                value={values.timezone}
                onChange={(e) => set("timezone", e.target.value)}
              />
              {problem("timezone")}
              <p id={ids.tzHint} className={styles.hint}>
                {f.timezoneHint}
              </p>
            </div>
          </div>
        ) : (
          <PlaceSearch
            lang={lang}
            label={f.place}
            hint={f.placeHint}
            empty={f.noPlaces}
            value={values.place}
            onChange={(place) => set("place", place)}
            chosen={f.placeChosen}
            inputId={ids.place}
            invalid={invalid("place")}
          />
        )}

        <div className={styles.placeFooter}>
          <span className="soft" aria-live="polite">
            {lookUpTime && request && offset ? fill(f.timezoneOnDate, { offset }) : ""}
          </span>
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => set("manual", !values.manual)}
          >
            {values.manual ? f.usePlace : f.coordinates}
          </button>
        </div>
      </fieldset>
    </>
  );
  const messages = (
    <>
        {(missing.length > 0 || error) && (
          <p className={styles.error} role="alert">
            {missing.length > 0 ? fill(t.errors.missing, { fields: missing.map((field) => f[field]).join(", ") }) : error}
          </p>
        )}

        {onRetry && (
          <p className={styles.error} role="alert">
            {t.errors.loading}{" "}
            <button type="button" className={styles.linkButton} onClick={onRetry}>
              {t.errors.retry}
            </button>
          </p>
        )}

    </>
  );
  const submitButton = (
    <button
      type="submit"
      className={`btn btn-primary lift ${styles.submit} ${embedded ? "" : styles.submitWide}`}
      disabled={busy || unknownTime}
    >
      {busy ? (embedded?.working ?? f.working) : (embedded?.submit ?? f.submit)}
      {!busy && <ArrowRight />}
    </button>
  );

  if (embedded) {
    return (
      <form className={`rise ${styles.card}`} onSubmit={submit} noValidate>
        <fieldset className="form-lock" disabled={!hydrated}>
          <div className={styles.head}>
            <Heading className={`display ${styles.title}`}>{embedded.title}</Heading>
            <p className="soft">{embedded.lead}</p>
          </div>
          {fields}
          {preview && lookUpTime && !unknownTime && (
            <ChartPreview request={request} lang={lang} labels={preview.labels} t={t.chartCheck} />
          )}
          {messages}
          {submitButton}
        </fieldset>
      </form>
    );
  }

  // The page of its own: the heading, the details with the moon beside them, and the button under
  // the details. Once the details are in, the moon moves up beside the heading, with the stars
  // under it, and the two charts take its place (the same layout as the match form).
  const showCheck = preview && lookUpTime && !unknownTime;
  const moonUp = Boolean(showCheck && request);
  return (
    <main id="main" className={`container ${styles.standalone}`}>
      <div className={`rise ${styles.hero}`}>
        <div className={styles.head}>
          <span className={`sinhala ${styles.eyebrow}`}>{f.eyebrow}</span>
          <Heading className={`display ${styles.heroTitle}`}>{f.title}</Heading>
          <p className="soft">{f.lead}</p>
        </div>
        {moonUp && (
          <div className={styles.moonArrive}>
            <BirthMoon lang={lang} date={values.date} t={f} star={previewStar} />
          </div>
        )}
      </div>

      <form className={styles.form} onInputCapture={onEdit} onSubmit={submit} noValidate>
        <fieldset className={`form-lock ${styles.formFields}`} disabled={!hydrated}>
          <div className={styles.columns}>
            <div className={styles.detailsColumn}>
              <div className={`rise ${styles.detailsCard}`} style={{ animationDelay: ".1s" }}>
                <p className={styles.cardLabel}>{f.detailsTitle}</p>
                {fields}
              </div>
              {messages}
              {submitButton}
            </div>
            {moonUp && preview && request ? (
              <section className={`rise ${styles.checkCard}`} style={{ animationDelay: ".15s" }}>
                <ChartPreview
                  request={request}
                  lang={lang}
                  labels={preview.labels}
                  t={t.chartCheck}
                  onMoon={setMoon}
                />
              </section>
            ) : (
              <div className={`rise ${styles.moonSide}`} style={{ animationDelay: ".15s" }}>
                <BirthMoon lang={lang} date={values.date} t={f} />
              </div>
            )}
          </div>
        </fieldset>
      </form>

      <nav className={styles.moreLinks} aria-label={f.detailsTitle}>
        <Link href={`/${lang}/porondam`} className={styles.moreLink}>
          {f.matchLink}
          <ArrowRight size={16} />
        </Link>
      </nav>
    </main>
  );
}
