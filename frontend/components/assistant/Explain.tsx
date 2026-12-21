"use client";

import Image from "next/image";
import { Fragment, type ReactNode, useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";

import { Spot } from "@/components/Spot";
import type { PageContext } from "@/lib/assistant/context";
import {
  type Block,
  CHAPTER_SPOT,
  type ChapterId,
  OPEN_FIRST,
  type Span,
  blocks,
  chapterKey,
  chapterState,
  idleState,
  isKept,
  parts,
  requestChapter,
  subscribe,
  tone,
} from "@/lib/assistant/explain";
import { BuyInvite } from "@/components/paid/BuyInvite";
import { useCanUse, useReportAccess } from "@/components/paid/ReportAccess";
import { chapterPicture } from "@/lib/assistant/chapterArt";
import { askAssistant } from "@/lib/assistant/panel";
import { fill } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";

import { AiNoticeGate, useAiAcknowledged } from "./AiNotice";
import styles from "./Explain.module.css";
import { useExplainText } from "./PageContext";
import { TopicIcon } from "./TopicIcon";

type Text = NonNullable<ReturnType<typeof useExplainText>>;

/**
 * AI explanations on the page (docs/17): `FullReading`, the chapters card at the end of a
 * result, and `AiExplain`, a button on a main place that opens one or two of those chapters
 * in place. Both show nothing where the AI is off. The text comes from lib/assistant/explain.ts.
 */

/** A chapter's state, kept in step with the shared store. Idle while its facts are loading. */
function useChapter(id: ChapterId, lang: Locale, facts: PageContext | null) {
  const key = facts ? chapterKey(id, lang, facts) : "";
  return useSyncExternalStore(subscribe, () => (key ? chapterState(key) : idleState()), idleState);
}

function Spans({ spans }: { spans: Span[] }) {
  return spans.map((span, index) =>
    span.bold ? <strong key={index}>{span.text}</strong> : <Fragment key={index}>{span.text}</Fragment>,
  );
}

function Blocks({ items }: { items: Block[] }) {
  return items.map((block, index) => {
    if (block.kind === "list") {
      return (
        <ul key={index}>
          {block.items.map((item, i) => (
            <li key={i}>
              <Spans spans={item} />
            </li>
          ))}
        </ul>
      );
    }
    if (block.kind === "table") {
      // Wide tables scroll sideways inside their frame on a phone, never the page.
      return (
        <div key={index} className={styles.tableFrame} role="region" tabIndex={0}>
          <table className={styles.table}>
            <thead>
              <tr>
                {block.head.map((cell, i) => (
                  <th key={i} scope="col">
                    <Spans spans={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, i) => (
                    <td key={i}>
                      <Spans spans={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    return (
      <p key={index}>
        <Spans spans={block.spans} />
      </p>
    );
  });
}

/**
 * A chapter laid out to read at a glance: the answer it opens with in a card beside its
 * picture, then each part under its icon and lead. Tips, cautions and good news are tinted.
 */
function Reading({ id, text, t, diagram }: { id: ChapterId; text: string; t: Text; diagram?: ReactNode }) {
  const { answer, parts: sections } = parts(blocks(text));
  const picture = chapterPicture(id);
  return (
    <>
      {answer.length > 0 && (
        <div className={styles.answer}>
          <div className={styles.answerText}>
            <p className={styles.eyebrow}>{t.inShort}</p>
            <Blocks items={answer} />
          </div>
          {picture ? (
            <Image src={picture} alt="" width={240} height={160} className={`${styles.spot} ${styles.picture}`} data-picture />
          ) : (
            <Spot name={CHAPTER_SPOT[id]} className={styles.spot} />
          )}
        </div>
      )}
      {diagram && <div className={styles.diagram}>{diagram}</div>}
      {sections.length > 0 && (
        <div className={styles.parts}>
          {sections.map((section, index) => (
            <section key={index} className={styles.part} data-tone={tone(section.lead.icon)}>
              <p className={styles.partLead}>
                {section.lead.icon && (
                  <span className={styles.partIcon} aria-hidden="true">
                    {section.lead.icon}
                  </span>
                )}
                <strong>{section.lead.text}</strong>
              </p>
              <Blocks items={section.blocks} />
            </section>
          ))}
        </div>
      )}
    </>
  );
}

/**
 * A written piece that is not a chapter of a reading (the comparison of matches): the same
 * opening and parts, with no picture and no "In short" card.
 */
export function WrittenText({ text }: { text: string }) {
  const { answer, parts: sections } = parts(blocks(text));
  return (
    <div className={styles.text}>
      <Blocks items={answer} />
      {sections.map((section, index) => (
        <section key={index} className={styles.part} data-tone={tone(section.lead.icon)}>
          <p className={styles.partLead}>
            {section.lead.icon && (
              <span className={styles.partIcon} aria-hidden="true">
                {section.lead.icon}
              </span>
            )}
            <strong>{section.lead.text}</strong>
          </p>
          <Blocks items={section.blocks} />
        </section>
      ))}
    </div>
  );
}

/** Grey lines where the text will be, until its first words arrive. */
function Placeholder() {
  return (
    <div className={styles.placeholder} aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}

/** One chapter's text: written on first show, then kept for the visit. */
function Chapter({
  id,
  lang,
  facts,
  t,
  heading,
  next,
  diagram,
}: {
  id: ChapterId;
  lang: Locale;
  /** Null while the facts this chapter needs are still loading. */
  facts: PageContext | null;
  t: Text;
  /** Show the chapter's title above it (when a button shows more than one chapter). */
  heading?: boolean;
  /** In a full reading: the next chapter's title, and what opens it. */
  next?: { title: string; open: () => void };
  /** The chapter's diagram (ChapterDiagram.tsx), shown under its short answer. */
  diagram?: ReactNode;
}) {
  const state = useChapter(id, lang, facts);
  const title = t.chapters[id];
  const { report } = useReportAccess();
  useEffect(() => {
    if (facts) void requestChapter(id, lang, facts, fetch, report);
    // The key covers id, language and facts; asking again for a written chapter does nothing.
  }, [id, lang, facts, report]);

  return (
    <div className={styles.chapter} data-chapter={id} data-status={state.status} aria-busy={state.status === "writing"}>
      {heading && <h4 className={styles.chapterHeading}>{title}</h4>}
      {state.status === "failed" ? (
        <p className={styles.failed}>
          {t.failed}{" "}
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => facts && void requestChapter(id, lang, facts, fetch, report)}
          >
            {t.retry}
          </button>
        </p>
      ) : (
        <div className={styles.text}>
          {state.text.trim() ? <Reading id={id} text={state.text} t={t} diagram={diagram} /> : state.status !== "done" && <Placeholder />}
          {state.status !== "done" && (
            <p className={styles.writing} role="status">
              <span className={styles.dots} aria-hidden="true" />
              {t.writing}
            </p>
          )}
        </div>
      )}
      {state.status === "done" && (
        <div className={styles.after}>
          <button
            type="button"
            className={styles.ask}
            onClick={() => askAssistant(fill(t.askQuestion, { title }))}
          >
            <span aria-hidden="true" className={styles.spark}>
              ✦
            </span>{" "}
            {t.ask}
          </button>
          {next && (
            <button type="button" className={styles.next} onClick={next.open}>
              {fill(t.next, { title: next.title })} →
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * An explain button on a main place of the page (docs/17, section 3). Collapsed until tapped;
 * opens the chapters it stands for under it, and hides them again without losing them.
 */
export function AiExplain({
  chapters,
  lang,
  facts,
  className,
}: {
  chapters: ChapterId[];
  lang: Locale;
  facts: PageContext | null;
  className?: string;
}) {
  const t = useExplainText();
  const [open, setOpen] = useState(false);
  const panel = useId();
  // Pages pass a new summary on every render; keep it by content, so a chapter is asked once.
  const factsKey = JSON.stringify(facts);
  const stable = useMemo(() => facts, [factsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const allowed = useCanUse("ai_explain");
  if (!t || !stable) return null;

  return (
    <div className={`${styles.place} ${className ?? ""}`} data-explain={chapters.join(" ")}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true" className={styles.spark}>
          ✦
        </span>
        {open ? t.hide : t.explain}
        <span aria-hidden="true" className={open ? styles.caretUp : styles.caret} />
      </button>
      {open && (
        <div id={panel} className={styles.panel}>
          {allowed ? (
            <AiNoticeGate>
              {chapters.map((id) => (
                <Chapter key={id} id={id} lang={lang} facts={stable} t={t} heading={chapters.length > 1} />
              ))}
              <p className={styles.label}>{t.label}</p>
            </AiNoticeGate>
          ) : (
            <BuyInvite lang={lang} />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The full reading at the end of a result (docs/17, section 2): a closed card that lists what
 * is inside, then the chapters, each opened and hidden on its own.
 */
export function FullReading({
  chapters,
  lang,
  facts,
  reading,
  extra,
  pdf = false,
  diagram,
}: {
  chapters: ChapterId[];
  lang: Locale;
  facts: PageContext | null;
  /**
   * Chapters that need more than the page's facts (the Saturn periods, the year ahead): their
   * own facts, or null while those are loading. The other chapters keep the page's facts.
   */
  extra?: Partial<Record<ChapterId, PageContext | null>>;
  /** True where the page has a PDF report, which prints the chapters opened here. */
  pdf?: boolean;
  /** Which reading's words the card uses. */
  reading: "matchReading" | "chartReading";
  /** Each chapter's diagram, drawn from the page's result; the PDF prints the same ones. */
  diagram?: (id: ChapterId) => ReactNode;
}) {
  const t = useExplainText();
  const [chosen, setStarted] = useState(false);
  const [open, setOpen] = useState<Set<ChapterId>>(new Set());
  const base = useId();
  const allowed = useCanUse("ai_reading");
  const fullPdf = useCanUse("full_pdf");
  const ok = useAiAcknowledged();
  // A reading written in full earlier (for the paid PDF, or on another visit) shows at once.
  // One chapter opened by an explain button leaves the card closed.
  const allWritten = useSyncExternalStore(
    subscribe,
    () =>
      Boolean(facts) &&
      chapters.every((id) => {
        const own = extra && id in extra ? (extra[id] ?? null) : facts;
        return own ? chapterState(chapterKey(id, lang, own)).status === "done" : false;
      }),
    () => false,
  );
  // A paid report with chapters kept on the server shows its list, not the "get" button.
  const someKept = useSyncExternalStore(
    subscribe,
    () =>
      chapters.some((id) => {
        const own = extra && id in extra ? (extra[id] ?? null) : facts;
        return own ? isKept(chapterKey(id, lang, own)) : false;
      }),
    () => false,
  );
  if (!t || !facts) return null;
  const started = chosen || (allowed && (allWritten || someKept));
  const words = t[reading];

  const toggle = (id: ChapterId) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const start = () => {
    setStarted(true);
    setOpen(new Set(chapters.slice(0, OPEN_FIRST)));
  };

  // "Next: …" under a chapter: opens the next one and brings its title into view.
  const openNext = (index: number) => {
    setOpen((current) => new Set(current).add(chapters[index]));
    window.requestAnimationFrame(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document
        .getElementById(`${base}-${index}`)
        ?.closest("li")
        ?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
  };

  return (
    <section className={`rise ${styles.reading}`} aria-labelledby={`${base}-title`} data-card="full-reading">
      <div className={styles.readingHead}>
        <div>
          <h2 id={`${base}-title`} className={`display ${styles.readingTitle}`}>
            <span aria-hidden="true" className={styles.spark}>
              ✦
            </span>{" "}
            {words.title}
          </h2>
          {!started && <p className="soft">{fill(words.lead, { count: chapters.length })}</p>}
        </div>
        {started ? (
          // "Open all" and "Hide all" wait until the AI notice under the title is acknowledged.
          ok && (
            <div className={styles.readingActions}>
              <button type="button" className={styles.smallButton} onClick={() => setOpen(new Set(chapters))}>
                {words.openAll}
              </button>
              <button type="button" className={styles.smallButton} onClick={() => setOpen(new Set())}>
                {words.hideAll}
              </button>
            </div>
          )
        ) : allowed ? (
          <button type="button" className="btn btn-primary lift" onClick={start}>
            {words.get}
          </button>
        ) : (
          <BuyInvite lang={lang} compact />
        )}
      </div>

      {started && (
        <AiNoticeGate>
          <ol className={styles.chapters}>
            {chapters.map((id, index) => {
              const isOpen = open.has(id);
              const panel = `${base}-${index}`;
              return (
                <li key={id} className={isOpen ? styles.chapterOpen : styles.chapterRow}>
                  <h3 className={styles.chapterTitle}>
                    <button
                      type="button"
                      className={styles.chapterButton}
                      aria-expanded={isOpen}
                      aria-controls={isOpen ? panel : undefined}
                      onClick={() => toggle(id)}
                    >
                      <span className={styles.chapterNumber}>{index + 1}</span>
                      {t.chapters[id]}
                      <span aria-hidden="true" className={isOpen ? styles.caretUp : styles.caret} />
                    </button>
                  </h3>
                  {isOpen && (
                    <div id={panel}>
                      <Chapter
                        id={id}
                        lang={lang}
                        facts={extra && id in extra ? (extra[id] ?? null) : facts}
                        t={t}
                        diagram={diagram?.(id)}
                        next={
                          index + 1 < chapters.length
                            ? { title: t.chapters[chapters[index + 1]], open: () => openNext(index + 1) }
                            : undefined
                        }
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <p className={styles.label}>
            {t.readingLabel}
            {pdf && fullPdf && ` · ${t.inPdf}`}
          </p>
        </AiNoticeGate>
      )}
    </section>
  );
}

/**
 * The life topic chips under a chart (docs/17, place 4): one chapter per chip. Picking a chip
 * opens its chapter under the row; picking it again hides it.
 */
export function TopicChips({
  chapters,
  lang,
  facts,
  extra,
  diagram,
  match = false,
}: {
  chapters: ChapterId[];
  lang: Locale;
  facts: PageContext | null;
  /** Chapters read from other facts than the page's (the match's years ahead). */
  extra?: Partial<Record<ChapterId, PageContext | null>>;
  diagram?: (id: ChapterId) => ReactNode;
  /** Under a match: its own title and lead. */
  match?: boolean;
}) {
  const t = useExplainText();
  const [picked, setPicked] = useState<ChapterId | null>(null);
  const base = useId();
  const allowed = useCanUse("ai_explain");
  if (!t || !facts) return null;
  const title = match ? t.topics.matchTitle : t.topics.title;
  const factsOf = (id: ChapterId) => (extra && id in extra ? (extra[id] ?? null) : facts);

  return (
    <section className={`rise ${styles.topics}`} aria-labelledby={`${base}-title`} data-card="topics">
      <div className={styles.topicsHead}>
        <h2 id={`${base}-title`} className={`display ${styles.readingTitle}`}>
          <span aria-hidden="true" className={styles.spark}>
            ✦
          </span>{" "}
          {title}
        </h2>
        <p className="soft">{match ? t.topics.matchLead : t.topics.lead}</p>
      </div>
      <div className={styles.chips} role="group" aria-label={title}>
        {chapters.map((id) => (
          <button
            key={id}
            type="button"
            className={picked === id ? styles.chipOn : styles.chip}
            aria-pressed={picked === id}
            aria-controls={picked ? `${base}-panel` : undefined}
            onClick={() => setPicked(picked === id ? null : id)}
            data-topic={id}
          >
            <TopicIcon id={id} className={styles.chipIcon} />
            {t.chapters[id]}
          </button>
        ))}
      </div>
      {picked && (
        <div id={`${base}-panel`} className={styles.panel}>
          {allowed ? (
            <AiNoticeGate>
              <Chapter key={picked} id={picked} lang={lang} facts={factsOf(picked)} t={t} heading diagram={diagram?.(picked)} />
              <p className={styles.label}>{t.label}</p>
            </AiNoticeGate>
          ) : (
            <BuyInvite lang={lang} />
          )}
        </div>
      )}
    </section>
  );
}
