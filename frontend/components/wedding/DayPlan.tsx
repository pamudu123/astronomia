"use client";

import { useState } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { type DayPlan as Plan, fetchDayPlan } from "@/lib/deeper";
import { fill } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import type { PorondamRequest } from "@/lib/porondam";

import styles from "./Wedding.module.css";

type Props = {
  lang: Locale;
  t: Dictionary["porondam"]["wedding"]["day"];
  request: PorondamRequest;
  /** The poruwa time this plan is around, as the search found it. */
  poruwa: { start: string; end: string };
  placeId: number | null | undefined;
};

/**
 * The times for the rest of the wedding day around one poruwa time: dressing, leaving home,
 * stepping down from the poruwa, leaving for and entering the new home. Asked for only when
 * pressed; the wedding finder's own lock covers it.
 */
export function DayPlan({ lang, t, request, poruwa, placeId }: Props) {
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (plan) return;
    setState("working");
    fetchDayPlan(request, poruwa, placeId, lang)
      .then((found) => {
        setPlan(found);
        setState("idle");
      })
      .catch(() => setState("failed"));
  }

  return (
    <div className={styles.dayPlan} data-day-plan>
      <button type="button" className={styles.dayButton} aria-expanded={open} onClick={toggle}>
        {open ? t.hide : t.button}
      </button>
      {open && state === "working" && (
        <p className={styles.small} role="status">
          {t.working}
        </p>
      )}
      {open && state === "failed" && (
        <p className={styles.error} role="alert">
          {t.failed}
        </p>
      )}
      {open && plan && state === "idle" && (
        <div className={styles.dayBody}>
          <p className={styles.dayTitle}>{t.title}</p>
          <ul className={styles.dayList}>
            {plan.times.map((time) => (
              <li key={time.key} data-day-event={time.key}>
                <span className={styles.dayEvent}>{time.name}</span>
                <span>{fill(t.time, { start: time.start.clock, end: time.end.clock })}</span>
                <span className={styles.small}>{fill(t.lagna, { lagna: time.lagna })}</span>
              </li>
            ))}
          </ul>
          {plan.ring_text && <p className={styles.small}>{plan.ring_text}</p>}
          {plan.missing.length > 0 && <p className={styles.small}>{fill(t.missing, { events: plan.missing.join(", ") })}</p>}
          {plan.note && <p className={styles.small}>{plan.note}</p>}
        </div>
      )}
    </div>
  );
}
