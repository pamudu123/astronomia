"use client";

import { type KeyboardEvent, useId, useRef, useState } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { AiExplain } from "@/components/assistant/Explain";
import { Lock } from "@/components/Icons";
import { BuyButton, BuyInvite } from "@/components/paid/BuyInvite";
import { useCanUse, useReportAccess } from "@/components/paid/ReportAccess";
import type { PageContext } from "@/lib/assistant/context";
import type { ChapterId } from "@/lib/assistant/explain";
import type { Labels } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import type { Factor, Person } from "@/lib/porondam";

import styles from "./TwoOfYou.module.css";

type Text = Dictionary["porondam"]["result"]["people"];
type Topic = "nature" | "emotions" | "combinations" | "lords";
type Row = { label: string; bride: string; groom: string };

/** Each topic's AI chapter. Nature is the free one; the rest come with the full report. */
const CHAPTER: Record<Topic, ChapterId> = {
  nature: "match.people",
  emotions: "match.styles",
  combinations: "match.combinations",
  lords: "match.lords",
};

/**
 * "The two of you": each person side by side, a topic at a time. The free version shows the
 * Nature topic (birth star, Moon sign, lagna, gana, yoni and element, all from the match) and
 * offers the other topics, which come with the full report, behind "Unlock more details".
 */
export function TwoOfYou({
  lang,
  t,
  labels,
  bride,
  groom,
  brideName,
  groomName,
  factors,
  facts,
}: {
  lang: Locale;
  t: Text;
  labels: Labels;
  bride: Person;
  groom: Person;
  brideName: string;
  groomName: string;
  factors: Factor[];
  facts: PageContext | null;
}) {
  const base = useId();
  const [topic, setTopic] = useState<Topic>("nature");
  const tabs = useRef<Partial<Record<Topic, HTMLButtonElement | null>>>({});
  const full = useCanUse("ai_explain");
  const { report } = useReportAccess();

  // The marriage combinations and the 7th-house rulers are read from the lagna: full birth
  // details for both.
  const charted = Boolean(bride.lagna && groom.lagna);
  const topics: Topic[] = charted ? ["nature", "emotions", "combinations", "lords"] : ["nature", "emotions"];

  // A person's value from the match, such as their gana ("bride_gana").
  const fact = (id: string, key: string, role: "bride" | "groom") =>
    String(factors.find((factor) => factor.id === id)?.facts[`${role}_${key}`] ?? "");
  const pair = (label: string, value: (role: "bride" | "groom") => string): Row | null => {
    const [b, g] = [value("bride"), value("groom")];
    return b && g ? { label, bride: b, groom: g } : null;
  };
  const rows: Record<Topic, (Row | null)[]> = {
    nature: [
      pair(t.star, (role) => labels.nakshatra[(role === "bride" ? bride : groom).nakshatra] ?? ""),
      pair(t.moon, (role) => labels.rashi[(role === "bride" ? bride : groom).rashi]?.name ?? ""),
      charted ? pair(t.lagna, (role) => labels.rashi[(role === "bride" ? bride : groom).lagna!]?.name ?? "") : null,
      pair(t.gana, (role) => labels.gana[fact("gana", "gana", role)] ?? ""),
      pair(t.yoni, (role) => labels.yoni[fact("yoni", "yoni", role)] ?? ""),
      pair(t.bhuta, (role) => labels.bhuta[fact("bhuta", "bhuta", role)] ?? ""),
    ],
    emotions: [
      pair(t.moon, (role) => labels.rashi[(role === "bride" ? bride : groom).rashi]?.name ?? ""),
      pair(t.moonLord, (role) => labels.planet[fact("rashyadhipathi", "lord", role)]?.name ?? ""),
    ],
    combinations: [],
    lords: [],
  };
  const lead: Record<Topic, string> = {
    nature: t.natureLead,
    emotions: t.emotionsLead,
    combinations: t.combinationsLead,
    lords: t.lordsLead,
  };
  const name: Record<Topic, string> = {
    nature: t.nature,
    emotions: t.emotions,
    combinations: t.combinations,
    lords: t.lords,
  };
  const open = (topicOf: Topic) => topicOf === "nature" || full;

  // Arrow keys, Home and End move between the tabs, as a tab list does.
  const onKey = (event: KeyboardEvent) => {
    const at = topics.indexOf(topic);
    const to =
      event.key === "ArrowRight"
        ? topics[(at + 1) % topics.length]
        : event.key === "ArrowLeft"
          ? topics[(at - 1 + topics.length) % topics.length]
          : event.key === "Home"
            ? topics[0]
            : event.key === "End"
              ? topics[topics.length - 1]
              : null;
    if (!to) return;
    event.preventDefault();
    setTopic(to);
    tabs.current[to]?.focus();
  };

  const shown = rows[topic].filter((row): row is Row => row !== null);

  return (
    <section className={`rise ${styles.card}`} aria-labelledby={`${base}-title`} data-card="two-of-you">
      <div>
        <h2 id={`${base}-title`} className={`display ${styles.title}`}>
          {t.title}
        </h2>
        <p className="soft">{t.lead}</p>
      </div>

      <div role="tablist" aria-label={t.tabs} className={styles.tabs} onKeyDown={onKey}>
        {topics.map((id) => (
          <button
            key={id}
            ref={(node) => {
              tabs.current[id] = node;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${id}`}
            aria-selected={topic === id}
            aria-controls={`${base}-panel`}
            tabIndex={topic === id ? 0 : -1}
            className={topic === id ? styles.tabOn : styles.tab}
            onClick={() => setTopic(id)}
            data-topic={id}
          >
            {name[id]}
            {!open(id) && <Lock size={14} color="currentColor" />}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`${base}-panel`}
        aria-labelledby={`${base}-tab-${topic}`}
        className={styles.panel}
        data-topic-panel={topic}
      >
        <p className={styles.lead}>{lead[topic]}</p>
        {open(topic) ? (
          <>
            {shown.length > 0 && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <td />
                    <th scope="col">
                      <i className={styles.dotBride} aria-hidden="true" />
                      {brideName}
                    </th>
                    <th scope="col">
                      <i className={styles.dotGroom} aria-hidden="true" />
                      {groomName}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      <td>{row.bride}</td>
                      <td>{row.groom}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <AiExplain key={topic} chapters={[CHAPTER[topic]]} lang={lang} facts={facts} />
          </>
        ) : (
          <div className={styles.locked} data-locked="two-of-you">
            <p className={styles.lockedLine}>
              <Lock size={16} color="currentColor" />
              {t.locked}
            </p>
            {/* A shared result has no report of its own to buy: BuyInvite says so. */}
            {report ? <BuyButton lang={lang} label={t.unlock} /> : <BuyInvite lang={lang} compact />}
          </div>
        )}
      </div>
    </section>
  );
}
