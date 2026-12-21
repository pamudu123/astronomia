"use client";

import { useEffect, useMemo, useState } from "react";

import type { Dictionary } from "@/app/[lang]/dictionaries";
import { MatchDiagram } from "@/components/assistant/ChapterDiagram";
import { SavedTime, type SavedTimes } from "@/components/account/SavedTime";
import { AiExplain, FullReading, TopicChips } from "@/components/assistant/Explain";
import { useAssistantContext, useAssistantVisuals } from "@/components/assistant/PageContext";
import { useReading } from "@/components/assistant/useReading";
import { ArrowRight } from "@/components/Icons";
import { KujaDials } from "@/components/KujaDials";
import { NextSteps } from "@/components/NextSteps";
import { ReportButton } from "@/components/ReportButton";
import { SaveButton } from "@/components/account/SaveButton";
import { Lock } from "@/components/Icons";
import { FullReport } from "@/components/paid/FullReport";
import { ReportScope, useCanUse } from "@/components/paid/ReportAccess";
import { FreeNote, GetFullReport, VersionBadge } from "@/components/paid/ReportStatus";
import { SaveGate } from "@/components/account/SaveGate";
import { ShareButton } from "@/components/ShareButton";
import { type PageContext, matchContext } from "@/lib/assistant/context";
import { type ChapterId, MATCH_DEEPER, MATCH_EXTRA, MATCH_PLACES, MATCH_READING, MATCH_TOPICS } from "@/lib/assistant/explain";
import { coupleYearsContext, matchReadingContext, weddingReadingContext } from "@/lib/assistant/pages";
import { type Labels, fill, formatDate } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import {
  type Factor,
  type FactorFilter,
  type Person,
  type PersonInput,
  type Porondam,
  type PorondamRequest,
  type Timeline,
  fetchTimeline,
  filterFactors,
  isCounted,
  scoreNotes,
  stateOf,
} from "@/lib/porondam";

import { ChartPair, type ChartCheckText } from "@/components/hadahan/ChartPair";
import { withSign } from "@/components/SignName";
import { WeddingFinder } from "@/components/wedding/WeddingFinder";
import type { Wedding } from "@/lib/wedding";

import { Check } from "./Check";
import { CompareMatches } from "./CompareMatches";
import { CoupleRoad, type CoupleRoadText } from "./CoupleRoad";
import { CoupleTimeline } from "./CoupleTimeline";
import { DeeperChecks, Observances } from "./DeeperChecks";
import { FactorVisual } from "./FactorVisual";
import { MatchGlance } from "./MatchGlance";
import styles from "./Porondam.module.css";

type Props = {
  lang: Locale;
  t: Dictionary["porondam"]["result"];
  f: Dictionary["porondam"]["form"];
  /** Text for both people's rashi and navamsha charts, drawn with full birth details. */
  check: ChartCheckText;
  labels: Labels;
  result: Porondam;
  /** Share text. Left out on a shared page. */
  share?: Dictionary["share"];
  /** Text for the Save button. Left out where the result is already saved or read only. */
  saveText?: Dictionary["saved"];
  /** The two people's details. Left out on a shared page: then the result is read only. */
  request?: PorondamRequest;
  /** Text for "Years ahead for the couple". That section needs the request too. */
  timeline?: Dictionary["porondam"]["timeline"];
  /** Text for the couple's road. That section needs the request too, with both birth times. */
  road?: CoupleRoadText;
  /** Only on a saved match: labels the parts that are worked out today. */
  savedTimes?: SavedTimes;
  /** Text for the wedding nakath finder. Needs the request too. */
  wedding?: Dictionary["porondam"]["wedding"];
  /** Next steps under the match. Left out on shared pages. */
  next?: Dictionary["next"];
  onAgain?: () => void;
  /** Shown where the actions are when the result is read only. */
  readOnlyAction?: React.ReactNode;
};

/**
 * The result, with what the account may use on this report around all of it: the reading and the
 * PDF ask for it too, so nothing in the page sits outside.
 */
export function PorondamResult(props: Props) {
  const { lang, request } = props;
  return (
    <ReportScope report={request ? { kind: "porondam", match: { ...request, lang } } : null} kind="porondam">
      <PorondamResultPage {...props} />
    </ReportScope>
  );
}

function PorondamResultPage({
  lang,
  t,
  f,
  check,
  labels,
  result,
  share,
  saveText,
  request,
  timeline,
  road,
  savedTimes,
  wedding,
  next,
  onAgain,
  readOnlyAction,
}: Props) {
  const [filter, setFilter] = useState<FactorFilter>("all");
  // "Factor by factor" folds away; a factor picked in the ring or "See why" opens it.
  const [showFactors, setShowFactors] = useState(false);
  // Kuja dosha shows each person's result and the comparison; how it was worked out (the three
  // dials and the reason) folds away for those who want it.
  const [showKuja, setShowKuja] = useState(false);
  const weddingOpen = useCanUse("wedding_dates");
  const openFactors = () => {
    setFilter("all");
    setShowFactors(true);
    // Once it is open, go to the factor the link named (not every browser opens it for us).
    window.setTimeout(() => {
      const id = window.location.hash.slice(1);
      if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
    }, 0);
  };
  // What the AI assistant sees: this result, with no names or birth details.
  useAssistantContext(matchContext(result, labels, lang, Boolean(readOnlyAction), Boolean(request && wedding)));
  // The diagrams Astro may show: drawn in the browser, from what this page shows.
  useAssistantVisuals(useMemo(() => ({ kind: "match" as const, result, labels }), [result, labels]));
  // The written explanations get the same, plus each chart's marriage facts with full birth
  // details. Kept stable, so each chapter is written once.
  const reading = matchReadingContext(result, labels, lang, Boolean(readOnlyAction), Boolean(request && wedding));
  const readingKey = JSON.stringify(reading);
  const facts = useMemo(() => reading, [readingKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Two chapters read data the page loads apart from the match: the couple's next ten years
  // (shared with "Years ahead for the couple") and the wedding dates once searched.
  const [timelineData, setTimelineData] = useState<Timeline | null>(null);
  const [weddingFound, setWeddingFound] = useState<Wedding | null>(null);
  // The deeper checks of a paid report, once loaded: their chapters read them.
  const [deeperFacts, setDeeperFacts] = useState<PageContext | null>(null);
  useEffect(() => {
    if (!request || !timeline) return;
    let live = true;
    fetchTimeline(request, lang)
      .then((found) => {
        if (live && found.timeline) setTimelineData(found.timeline);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [request, timeline, lang]);
  const yearsFacts = useMemo(
    () => (timelineData ? coupleYearsContext(facts, timelineData, labels) : null),
    [facts, timelineData, labels],
  );
  const weddingFacts = useMemo(
    () => (weddingFound ? weddingReadingContext(facts, weddingFound) : null),
    [facts, weddingFound],
  );
  // The years ahead only on the couple's own match (a shared one has no birth details to ask
  // with); the wedding dates once a search has found some; the deeper checks once a paid report
  // has loaded them.
  const chapters = MATCH_READING.filter(
    (id) =>
      !MATCH_EXTRA.includes(id) ||
      (id === "match.years"
        ? Boolean(request && timeline)
        : MATCH_DEEPER.includes(id)
          ? Boolean(deeperFacts)
          : Boolean(weddingFacts)),
  );
  // The years ahead chip once the couple's timeline has loaded, so it always has facts to read.
  const topics = MATCH_TOPICS.filter((id) => id !== "match.years" || Boolean(yearsFacts));
  // The match chapters: what the chat hears about and the PDF prints (the paid PDF writes any
  // not written yet).
  const extraFor: Partial<Record<ChapterId, PageContext | null>> = {
    "match.years": yearsFacts,
    "match.wedding": weddingFacts,
    ...Object.fromEntries(MATCH_DEEPER.map((id) => [id, deeperFacts])),
  };
  const { forPdf, aiNotice } = useReading(
    { ids: [...chapters, ...topics.filter((id) => !chapters.includes(id))], factsFor: (id) => (id in extraFor ? (extraFor[id] ?? null) : facts) },
    lang,
    "match",
  );
  const match = result.match!;
  const bride = result.bride!;
  const groom = result.groom!;
  const nameOf = (person: Person, fallback: string) => person.name || fallback;
  const factorName = (factor: Factor) => labels.porondam_factor[factor.id];
  const uncounted = match.factors.filter((factor) => !isCounted(factor)).length;
  const anyMedium = [...match.factors, ...match.hard_checks].some((factor) => stateOf(factor) === "medium");
  const notes = scoreNotes(match);
  const failed = match.hard_checks.filter(check => !check.passed);
  const exceptions = match.hard_checks.filter(check => check.passed && check.softened_by?.length);
  const concerns = [
    ...(failed.length > 1 ? [t.essentialBoth]
      : failed.map(check => fill(t.essentialAttention, { name: factorName(check).name }))),
    ...exceptions.map(check => fill(t.essentialException, { name: factorName(check).name })),
  ];
  const essential = concerns.length ? concerns.join(". ") : t.essentialClear;
  const nextStep = failed.length ? t.reviewNext : exceptions.length ? t.exceptionNext : t.clearNext;
  const limited = notes && notes.checked < match.score.total;
  const score = fill(t.scoreLabel, { passed: match.score.passed, total: match.score.total });

  // Each person's card: who they are, when they were born (on their own match only: a shared
  // page has no birth details), and their birth star, Moon sign and lagna.
  const person = (who: Person, fallback: string, tone: string, input?: PersonInput) => (
    <div className={`${styles.who} ${tone}`}>
      {who.name && <span className={styles.whoRole}>{fallback}</span>}
      <span className={styles.whoName}>{nameOf(who, fallback)}</span>
      {input && "date" in input && (
        <span className={styles.whoBorn} data-born>
          {fill(t.born, { date: formatDate(`${input.date}T00:00:00Z`, lang), time: input.time })}
        </span>
      )}
      <span className={styles.whoFacts}>
        <span>{fill(t.star, { star: labels.nakshatra[who.nakshatra], rashi: labels.rashi[who.rashi].name })}</span>
        {who.lagna && <span>{withSign(t.lagna, "lagna", who.lagna, labels.rashi[who.lagna].name)}</span>}
      </span>
    </div>
  );

  // Both charts, with full birth details only: what each person checks against their copy.
  const charted = (
    [
      [bride, f.bride, styles.whoBride],
      [groom, f.groom, styles.whoGroom],
    ] as const
  ).filter(([who]) => who.placements && who.placements.length > 0);

  const title = fill(t.title, { bride: nameOf(bride, f.bride), groom: nameOf(groom, f.groom) });
  const report = request ? { kind: "porondam" as const, match: { ...request, lang } } : null;

  return (
    <>
    <main id="main" className={`container ${styles.page}`}>
      <section className={`rise ${styles.couple}`}>
        <VersionBadge />
        <h1 className={`display ${styles.title}`}>{title}</h1>
        <div className={styles.answer} data-match-answer data-concern={failed.length ? "failed" : exceptions.length ? "exception" : "clear"}>
          <p className={styles.essential} data-essential>{essential}</p>
          <p><strong>{score}.</strong> {nextStep}</p>
          {limited && (
            <p className={styles.small}>
              <strong>{fill(t.onlyChecked, { count: notes.checked })}.</strong> {t.missingChecks}
            </p>
          )}
          {!notes && <p className={styles.small}>{t.legacyChecks}</p>}
          {anyMedium && <p className={styles.small}>
            {t.mediumPoint}{" "}
            {notes && notes.points_by_exception > 0 && (notes.points_by_exception === 1
              ? t.exceptionOne : fill(t.exceptionPoints, { count: notes.points_by_exception }))}
          </p>}
          <p className={styles.small}>{t.provisional}</p>
          <a className={styles.answerLink} href="#essential-checks">{t.essentialLink} <ArrowRight /></a>
        </div>
        {([bride, groom] as const).map((who, index) =>
          who.time_check && !who.time_check.stable ? (
            <p key={index} className={styles.note} data-time-warning={index === 0 ? "bride" : "groom"}>
              <strong>{index === 0 ? f.bride : f.groom}</strong> · {who.time_check.reason}
            </p>
          ) : null,
        )}
        <div className={styles.pairRow}>
          {person(bride, f.bride, styles.whoBride, request?.bride)}
          <span aria-hidden="true" className={styles.link}>
            <span />
            <i />
            <span />
          </span>
          {person(groom, f.groom, styles.whoGroom, request?.groom)}
        </div>
        {/* Everything to do with the result, at the top: the full report, the PDF, keeping and sharing it. */}
        <div className={styles.topActions}>
          {request && report ? (
            <>
              <GetFullReport lang={lang} />
              <ReportButton request={report} reading={forPdf} aiNotice={aiNotice} t={t} />
              {saveText && (
                <SaveGate>
                  <SaveButton key={JSON.stringify(request)} lang={lang} t={saveText} request={report} />
                </SaveGate>
              )}
              {share && (
                <ShareButton
                  lang={lang}
                  t={share}
                  request={report}
                  title={title}
                  anonTitle={share.anonPorondam}
                  summary={[essential, score, limited && fill(t.onlyChecked, { count: notes.checked })].filter(Boolean).join(" · ")}
                  hasNames={Boolean(bride.name || groom.name)}
                  names={title}
                  plural
                  fields={[share.fieldStars, share.fieldFactors, ...(result.kuja ? [share.fieldKujaPair] : [])]}
                />
              )}
              {onAgain && (
                <button type="button" className={`btn btn-outline lift ${styles.again}`} onClick={onAgain}>
                  {t.again}
                  <ArrowRight />
                </button>
              )}
            </>
          ) : (
            readOnlyAction
          )}
        </div>
        <div className={styles.freeNote}>
          <FreeNote />
        </div>
      </section>

      {/* Both people's charts first, so a wrong birth time or place is caught before the reading. */}
      {charted.length > 0 && (
        <section
          className={`rise ${styles.panel}`}
          style={{ animationDelay: ".05s" }}
          aria-labelledby="charts-title"
          data-charts
        >
          <h2 id="charts-title" className={`display ${styles.sectionTitle}`}>
            {check.bothTitle}
          </h2>
          <p className="soft">{check.bothLead}</p>
          <div className={styles.chartsGrid}>
            {charted.map(([who, fallback, tone]) => (
              <div key={fallback} className={`${styles.chartsPerson} ${tone}`} data-charts-person>
                <h3 className={styles.chartsName}>{nameOf(who, fallback)}</h3>
                <ChartPair
                  planets={who.placements!}
                  labels={labels}
                  t={check}
                  lagna={who.lagna}
                  navamshaLagna={who.navamsha_lagna}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/*
        Two answers with equal weight, side by side: how many of the 20 traditional factors
        agree (as a share in the ring, and as a count), and Rajju and Vedha on their own, which
        count too but tradition treats seriously. No single verdict on the couple.
      */}
      <section className={`rise ${styles.compare}`} style={{ animationDelay: ".1s" }} aria-labelledby="compare-title">
        <div className={styles.compareHead}>
          <h2 id="compare-title" className={`display ${styles.summaryTitle}`}>
            {t.compareTitle}
          </h2>
          <p className="soft">{t.pointsGuide}</p>
          {match.same_star_text && <p className={styles.note}>{match.same_star_text}</p>}
          <AiExplain chapters={MATCH_PLACES.result} lang={lang} facts={facts} />
        </div>

        <div className={styles.comparePanels}>
          <article className={styles.comparePanel} data-panel="factors">
            <span className={styles.panelLabel}>{t.factorsPanel}</span>
            {/*
              The whole count at a glance: a ring with one segment per factor, grouped by life
              area, then every factor by name, each leading to its explanation further down.
            */}
            <MatchGlance
              factors={[...match.factors, ...match.hard_checks]}
              labels={labels}
              t={t}
              passed={match.score.passed}
              total={match.score.total}
              onPick={openFactors}
            >
              <p className={`display ${styles.panelCount}`}>
                {fill(t.factorsCount, { passed: match.score.passed, total: match.score.total })}
              </p>
              <p className={styles.markerLegend} aria-hidden="true">
                <span><Check ok /> {t.agrees}</span>
                {anyMedium && (
                  <span data-legend="medium">
                    <span className={styles.legendMedium}>
                      <Check ok />
                    </span>{" "}
                    {t.medium}
                  </span>
                )}
                <span><Check ok={false} /> {t.notAgrees}</span>
                {uncounted > 0 && <span>– {t.notCounted}</span>}
              </p>
              {anyMedium && <p className={styles.small}>{t.mediumNote}</p>}
              {uncounted > 0 && <p className={styles.small}>{fill(t.notCountedCount, { count: uncounted })}</p>}
            </MatchGlance>
            {limited && match.factors.some(f => f.id === "stree_deergha" && !f.passed) && (
              <p className={styles.small}>{t.missingEffect}</p>
            )}
            <p className={styles.small}>{t.factorsNote}</p>
          </article>

          <article id="essential-checks" className={styles.comparePanel} data-panel="checks" tabIndex={-1}>
            <span className={styles.panelLabel}>{t.checksPanel}</span>
            <p className={`display ${styles.panelCount}`}>{t.checksNames}</p>
            <ul className={styles.checkRows}>
              {match.hard_checks.map((check) => (
                <li key={check.id} className={check.passed ? styles.hardPass : styles.hardFail} data-check={check.id}>
                  <div className={styles.cardHead}>
                    <span className={styles.factorName}>{factorName(check).name}</span>
                    {/* A softened Rajju passes as medium: a yellow tick. */}
                    <span className={check.passed ? (check.medium ? styles.pillMedium : styles.pillPass) : styles.pillFail}>
                      <Check ok={check.passed} />
                      {check.passed ? (check.medium ? t.medium : t.pass) : t.fail}
                    </span>
                  </div>
                  <span className={styles.small}>{factorName(check).meaning}</span>
                  <FactorVisual factor={check} labels={labels} />
                  <span className={styles.small}>{check.reason}</span>
                  {(check.softened_text ?? []).map((text) => (
                    <span key={text} className={styles.small} data-softened>
                      {text}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <p className={styles.small}>{notes ? t.checksNote : t.legacyChecks}</p>
            <AiExplain chapters={MATCH_PLACES.serious} lang={lang} facts={facts} />
          </article>
        </div>

        <div className={styles.nextActions}>
          <a href="#factors-title" className={`btn btn-outline lift ${styles.nextLink}`} onClick={openFactors}>
            {t.seeWhy}
          </a>
          {request && wedding && (
            <a href="#wedding-title" className={`btn btn-primary lift ${styles.nextLink}`}>
              {!weddingOpen && <Lock size={16} color="currentColor" />}
              {t.findDates}
              <ArrowRight />
            </a>
          )}
        </div>
      </section>

      <section className={styles.factorsSection} aria-labelledby="factors-title">
        <details
          className={styles.factorsFold}
          open={showFactors}
          onToggle={(event) => setShowFactors(event.currentTarget.open)}
          data-factors-fold
        >
          <summary className={styles.factorsSummary}>
            <span className={styles.factorsSummaryText}>
              <h2 id="factors-title" className={`display ${styles.sectionTitle}`}>
                {t.factors}
              </h2>
              <span className="soft">{t.factorsLead}</span>
            </span>
            <span className={`btn btn-outline ${styles.foldButton}`} aria-hidden="true">
              {showFactors ? t.factorsHide : t.factorsShow}
              <span className={styles.foldChevron} />
            </span>
          </summary>
          <div className={styles.factorsHead}>
            <p className={styles.legend}>
              <span className="visually-hidden">{t.legend}: </span>
              <span className={styles.legendItem}>
                <i className={styles.legendBride} />
                {nameOf(bride, f.bride)}
              </span>
              <span className={styles.legendItem}>
                <i className={styles.legendGroom} />
                {nameOf(groom, f.groom)}
              </span>
            </p>
            <div role="group" aria-label={t.filter} className={styles.toggle}>
              {(
                [
                  ["all", t.all],
                  ["agree", t.agreeOnly],
                  ["disagree", t.disagree],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  className={filter === value ? styles.toggleOn : styles.toggleOff}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        <ul className={styles.factorGrid}>
          {filterFactors(match.factors, filter).map((factor, index) => {
            const counted = isCounted(factor);
            const medium = stateOf(factor) === "medium";
            return (
            <li
              key={factor.id}
              className={`rise lift ${!counted ? styles.factorOff : factor.passed ? styles.factor : styles.factorFail}`}
              data-grade={stateOf(factor)}
              style={{ animationDelay: `${0.04 * index}s` }}
              id={`factor-${factor.id}`}
              data-factor={factor.id}
              data-counted={counted}
            >
              <div className={styles.cardHead}>
                <h3 className={styles.factorName}>{factorName(factor).name}</h3>
                {counted ? (
                  <span className={medium ? styles.pillMedium : factor.passed ? styles.pillPass : styles.pillFail}>
                    <Check ok={factor.passed} />
                    {medium ? t.medium : factor.passed ? t.agrees : t.notAgrees}
                  </span>
                ) : (
                  <span className={styles.pillOff}>{t.notCounted}</span>
                )}
              </div>
              <span className={styles.meaning}>{factorName(factor).meaning}</span>
              {counted && <FactorVisual factor={factor} labels={labels} />}
              <p className={styles.small}>{factor.reason}</p>
              {counted &&
                (factor.softened_text ?? []).map((text) => (
                  <p key={text} className={styles.small} data-softened>
                    {text}
                  </p>
                ))}
            </li>
            );
          })}
        </ul>
        </details>
      </section>

      <section className={`rise ${styles.panel}`} aria-labelledby="kuja-title">
        <h2 id="kuja-title" className={`display ${styles.sectionTitle}`}>
          {t.kuja}
        </h2>
        {result.kuja ? (
          <>
            <p>{t.marsGuide}</p>
            {(result.kuja.bride.reduced || result.kuja.groom.reduced) && <p className="soft">{t.marsReduction}</p>}
            <div className={styles.kujaGrid}>
              {(
                [
                  [bride, f.bride, result.kuja.bride],
                  [groom, f.groom, result.kuja.groom],
                ] as const
              ).map(([who, fallback, kuja]) => (
                <div key={fallback} className={kuja.present ? styles.kujaYes : styles.kujaNo}>
                  <div className={styles.cardHead}>
                    <span className={styles.factorName}>{nameOf(who, fallback)}</span>
                    <span className={kuja.present ? styles.pillFail : styles.pillPass}>
                      {!kuja.present ? t.absent : kuja.reduced ? t.reduced : t.present}
                    </span>
                  </div>
                  {showKuja && (
                    <div id={`kuja-how-${fallback}`} className={styles.kujaHow} data-kuja-how>
                      <KujaDials kuja={kuja} labels={labels} t={t} compact />
                      <span className={styles.small}>{kuja.reasons[0]}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <p className="soft">{result.kuja.reason}</p>
            <button
              type="button"
              className={styles.kujaToggle}
              aria-expanded={showKuja}
              onClick={() => setShowKuja((open) => !open)}
              data-kuja-toggle
            >
              {showKuja ? t.kujaHide : t.kujaShow}
            </button>
          </>
        ) : (
          <p className="soft">{t.kujaQuick}</p>
        )}
      </section>

      {/* The deeper checks of the full report (docs/25), each for reference only. */}
      {request && (
        <DeeperChecks
          lang={lang}
          labels={labels}
          request={request}
          brideName={nameOf(bride, f.bride)}
          groomName={nameOf(groom, f.groom)}
          facts={facts}
          onFacts={setDeeperFacts}
        />
      )}
      <Observances labels={labels} />

      {/* The life topic chips: one part of life together each; the years ahead with the timeline. */}
      <TopicChips
        chapters={topics}
        lang={lang}
        facts={facts}
        extra={{ "match.years": yearsFacts }}
        diagram={(id) => <MatchDiagram id={id} result={result} labels={labels} />}
        match
      />

      {request && timeline && (
        <CoupleTimeline
          lang={lang}
          t={timeline}
          labels={labels}
          request={request}
          brideName={nameOf(bride, f.bride)}
          groomName={nameOf(groom, f.groom)}
          explain={yearsFacts && <AiExplain chapters={MATCH_PLACES.years} lang={lang} facts={yearsFacts} />}
          note={<SavedTime times={savedTimes} part="live" />}
        />
      )}

      {request && road && (
        <CoupleRoad
          lang={lang}
          text={road.text}
          words={road.words}
          labels={labels}
          request={request}
          brideName={nameOf(bride, f.bride)}
          groomName={nameOf(groom, f.groom)}
          note={<SavedTime times={savedTimes} part="live" />}
        />
      )}

      {request && wedding && (
        <WeddingFinder
          lang={lang}
          t={wedding}
          request={request}
          onResult={setWeddingFound}
          explain={weddingFacts && <AiExplain key={JSON.stringify(weddingFacts)} chapters={MATCH_PLACES.wedding} lang={lang} facts={weddingFacts} />}
        />
      )}

      {/* Getting the full report, then the reading it unlocks. */}
      {request && <FullReport lang={lang} />}

      {/* The long chapter reading comes last, so the match result itself is what shows first. */}
      <FullReading
        chapters={chapters}
        lang={lang}
        facts={facts}
        extra={extraFor}
        reading="matchReading"
        diagram={(id) => <MatchDiagram id={id} result={result} labels={labels} />}
        pdf={Boolean(request)}
      />

      {/* A full report with the same bride or groom as another one this account holds. */}
      {request && <CompareMatches lang={lang} />}

      {/* At the end of the reading: keep it as a PDF, or try another match. */}
      {(report || onAgain) && (
        <div className={styles.endActions} data-card="end-actions">
          {report && <ReportButton request={report} reading={forPdf} aiNotice={aiNotice} t={t} />}
          {onAgain && (
            <button type="button" className={`btn btn-outline lift ${styles.again}`} onClick={onAgain}>
              {t.again}
              <ArrowRight />
            </button>
          )}
        </div>
      )}

      {request && next && (
        <NextSteps
          title={next.title}
          steps={[
            { id: "stars", href: `/${lang}/porondam/stars`, label: next.porondam.stars },
            { id: "hadahan", href: `/${lang}/hadahan`, label: next.porondam.hadahan },
            { id: "litha", href: `/${lang}/litha`, label: next.porondam.litha },
          ]}
        />
      )}
    </main>
    </>
  );
}
