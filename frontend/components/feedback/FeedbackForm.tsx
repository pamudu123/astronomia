"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import {
  IMAGE_TYPES,
  KINDS,
  MAX_FILE_BYTES,
  MAX_IMAGES,
  MAX_MESSAGE,
  type FeedbackKind,
  cameFrom,
  isAcceptedType,
  kindInAddress,
  pageInAddress,
  sendFeedback,
  shrinkPicture,
} from "@/lib/feedback";
import { fill } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import { RequestError, failureOf } from "@/lib/request";
import { useHydrated } from "@/lib/useHydrated";

import styles from "./Feedback.module.css";

type Text = Dictionary["feedback"];
type Picture = { key: number; name: string; data: string };
type Field = "kind" | "message" | "email";

const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]+$/;
const unchanging = () => () => undefined;

function problemsOf(kind: string, message: string, email: string): Field[] {
  const found: Field[] = [];
  if (!kind) found.push("kind");
  if (!message.trim()) found.push("message");
  if (email.trim() && !EMAIL.test(email.trim())) found.push("email");
  return found;
}

/** Why a message was not sent, in the visitor's words. */
function sendError(caught: unknown, t: Text): string {
  if (caught instanceof RequestError) {
    if (caught.status === 429) return t.errors.tooMany;
    if (caught.status === 422 && caught.detail === "bad_image") return t.errors.badImage;
    if (caught.status === 413) return t.errors.badImage;
  }
  const failure = failureOf(caught);
  return failure === "unavailable" ? t.errors.unavailable : failure === "invalid" ? t.errors.invalid : t.errors.failed;
}

/** The Feedback page's form: a kind, a message, an optional email and up to 3 pictures. */
export function FeedbackForm({ lang, t }: { lang: Locale; t: Text }) {
  const hydrated = useHydrated();
  const id = useId();
  const ids = {
    kind: `${id}-kind`,
    message: `${id}-message`,
    messageHint: `${id}-message-hint`,
    count: `${id}-count`,
    email: `${id}-email`,
    emailHint: `${id}-email-hint`,
    pictures: `${id}-pictures`,
    picturesHint: `${id}-pictures-hint`,
    website: `${id}-website`,
  };
  // `?kind=payment` from a payment page chooses the kind until the visitor picks another.
  const addressKind = useSyncExternalStore(
    unchanging,
    () => kindInAddress(window.location.search),
    () => null,
  );
  const [chosen, setKind] = useState<FeedbackKind | "">("");
  const kind = chosen || addressKind || "";
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [pictureErrors, setPictureErrors] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const nextKey = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const thanks = useRef<HTMLHeadingElement>(null);
  const firstField = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (sent) thanks.current?.focus();
  }, [sent]);

  const problems = tried ? problemsOf(kind, message, email) : [];
  const has = (field: Field) => problems.includes(field);
  const describedBy = (field: Field, ...others: string[]) =>
    [has(field) ? `${ids[field]}-problem` : "", ...others].filter(Boolean).join(" ") || undefined;

  async function addFiles(files: File[]): Promise<void> {
    const errors: string[] = [];
    const room = MAX_IMAGES - pictures.length - preparing;
    if (files.length > room) errors.push(t.errors.tooManyPictures);
    const chosen = files.slice(0, Math.max(0, room)).filter((file) => {
      if (!isAcceptedType(file.type)) {
        errors.push(fill(t.errors.pictureType, { name: file.name }));
        return false;
      }
      if (file.size > MAX_FILE_BYTES) {
        errors.push(fill(t.errors.pictureSize, { name: file.name }));
        return false;
      }
      return true;
    });
    setPictureErrors(errors);
    if (!chosen.length) return;
    setPreparing((count) => count + chosen.length);
    await Promise.all(
      chosen.map(async (file) => {
        try {
          const data = await shrinkPicture(file);
          setPictures((current) => [...current, { key: nextKey.current++, name: file.name, data }]);
        } catch {
          setPictureErrors((current) => [...current, fill(t.errors.pictureUnreadable, { name: file.name })]);
        } finally {
          setPreparing((count) => count - 1);
        }
      }),
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setTried(true);
    setError(null);
    const found = problemsOf(kind, message, email);
    if (found.length || !kind) {
      document.getElementById(ids[found[0] ?? "kind"])?.focus();
      return;
    }
    setSending(true);
    try {
      await sendFeedback({
        kind,
        message: message.trim(),
        email: email.trim(),
        lang,
        // The page the visitor was on: named by the footer's link, else told by the browser.
        page: pageInAddress(window.location.search) || cameFrom(document.referrer, window.location.origin),
        images: pictures.map((picture) => picture.data),
        website,
      });
      setSent(true);
    } catch (caught) {
      setError(sendError(caught, t));
    } finally {
      setSending(false);
    }
  }

  function startAgain(): void {
    setKind("");
    setMessage("");
    setEmail("");
    setPictures([]);
    setPictureErrors([]);
    setTried(false);
    setError(null);
    setSent(false);
    requestAnimationFrame(() => firstField.current?.focus());
  }

  if (sent) {
    return (
      <section className={`rise ${styles.card} ${styles.sent}`} data-feedback="sent">
        <h2 ref={thanks} tabIndex={-1} className={`display ${styles.sentTitle}`}>
          {t.sentTitle}
        </h2>
        <p role="status">{t.sent}</p>
        <button type="button" className="btn btn-outline" onClick={startAgain}>
          {t.sendAnother}
        </button>
      </section>
    );
  }

  const locked = !hydrated || sending;
  const problem = (field: Field) =>
    has(field) ? (
      <p id={`${ids[field]}-problem`} className={styles.fieldError}>
        {t.errors[field]}
      </p>
    ) : null;

  return (
    <form className={`rise ${styles.card}`} onSubmit={submit} noValidate aria-busy={sending}>
      <fieldset className="form-lock" disabled={locked}>
        <div className={styles.field}>
          <label htmlFor={ids.kind} className={styles.label}>
            {t.kind}
          </label>
          <select
            ref={firstField}
            id={ids.kind}
            className={styles.input}
            value={kind}
            required
            aria-invalid={has("kind")}
            aria-describedby={describedBy("kind")}
            onChange={(event) => setKind(event.target.value as FeedbackKind | "")}
          >
            <option value="" disabled>
              {t.kindChoose}
            </option>
            {KINDS.map((option) => (
              <option key={option} value={option}>
                {t.kinds[option]}
              </option>
            ))}
          </select>
          {problem("kind")}
        </div>

        <div className={styles.field}>
          <label htmlFor={ids.message} className={styles.label}>
            {t.message}
          </label>
          <textarea
            id={ids.message}
            className={`${styles.input} ${styles.textarea}`}
            value={message}
            required
            rows={7}
            maxLength={MAX_MESSAGE}
            aria-invalid={has("message")}
            aria-describedby={describedBy("message", ids.messageHint, ids.count)}
            onChange={(event) => setMessage(event.target.value)}
          />
          {problem("message")}
          <div className={styles.hintRow}>
            <p id={ids.messageHint} className={styles.hint}>
              {t.messageHint}
            </p>
            <p id={ids.count} className={`mono ${styles.count}`}>
              {fill(t.count, { count: message.length, max: MAX_MESSAGE })}
            </p>
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor={ids.email} className={styles.label}>
            {t.email}
          </label>
          <input
            id={ids.email}
            className={styles.input}
            type="email"
            autoComplete="email"
            inputMode="email"
            maxLength={254}
            value={email}
            aria-invalid={has("email")}
            aria-describedby={describedBy("email", ids.emailHint)}
            onChange={(event) => setEmail(event.target.value)}
          />
          {problem("email")}
          <p id={ids.emailHint} className={styles.hint}>
            {t.emailHint}
          </p>
        </div>

        <div className={styles.field}>
          <span id={ids.pictures} className={styles.label}>
            {t.pictures}
          </span>
          {pictures.length > 0 && (
            <ul className={styles.pictures} aria-labelledby={ids.pictures}>
              {pictures.map((picture, index) => (
                <li key={picture.key} className={styles.picture}>
                  {/* A data: address made in this browser: next/image has nothing to optimise. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={picture.data} alt={fill(t.pictureAlt, { number: index + 1 })} />
                  <button
                    type="button"
                    className={styles.removePicture}
                    aria-label={fill(t.remove, { number: index + 1 })}
                    onClick={() => setPictures((current) => current.filter((item) => item.key !== picture.key))}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            ref={fileInput}
            type="file"
            className="visually-hidden"
            accept={IMAGE_TYPES.join(",")}
            multiple
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = ""; // the same file can be chosen again after removing it
              void addFiles(files);
            }}
          />
          <button
            type="button"
            className={`btn btn-outline ${styles.addPictures}`}
            disabled={locked || pictures.length + preparing >= MAX_IMAGES}
            aria-describedby={ids.picturesHint}
            onClick={() => fileInput.current?.click()}
          >
            <PictureIcon />
            {t.addPictures}
          </button>
          <p id={ids.picturesHint} className={styles.hint}>
            {t.picturesHint}
          </p>
          <div aria-live="polite">
            {preparing > 0 && <p className={styles.hint}>{t.preparing}</p>}
            {pictureErrors.map((text) => (
              <p key={text} className={styles.fieldError}>
                {text}
              </p>
            ))}
          </div>
        </div>

        {/* People never see this. A robot filling in every field fills it in too. */}
        <div className={styles.trap} aria-hidden="true">
          <label htmlFor={ids.website}>{t.website}</label>
          <input
            id={ids.website}
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </div>

        <p className={styles.note}>
          {t.privacyNote}{" "}
          <Link href={`/${lang}/privacy`}>{t.privacyLink}</Link>
        </p>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <button type="submit" className={`btn btn-primary lift ${styles.submit}`} disabled={locked || preparing > 0}>
          {sending ? t.sending : t.send}
        </button>
      </fieldset>
    </form>
  );
}

function PictureIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
      <circle cx="7" cy="8" r="1.5" />
      <path d="M17.5 13l-4-4-7.500 7.500" />
    </svg>
  );
}
