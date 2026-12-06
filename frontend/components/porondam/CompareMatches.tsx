"use client";

import Link from "next/link";
import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";

import { AiNoticeGate } from "@/components/assistant/AiNotice";
import { WrittenText } from "@/components/assistant/Explain";
import { useAssistantContext, useAssistantOn } from "@/components/assistant/PageContext";
import { PaidText, useReportAccess } from "@/components/paid/ReportAccess";
import { onSavedChange } from "@/lib/account";
import { askAssistant } from "@/lib/assistant/panel";
import {
  type Asked,
  type MatchReport,
  type Role,
  type Side,
  fetchCandidates,
  fetchComparison,
  firstChoice,
  toggleChoice,
  writeComparison,
} from "@/lib/compare";
import { type Comparison, type FactorResult, compareFacts } from "@/lib/compareFacts";
import { fill } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";

import styles from "./CompareMatches.module.css";

type Found = { key: string; sides: Side[]; max: number };
type Reading = { status: "idle" | "writing" | "done" | "failed"; text: string };

const IDLE: Reading = { status: "idle", text: "" };

/**
 * Compare (docs/18, section 7), at the bottom of a full porondam report: the other full reports
 * this account holds with the same bride or the same groom, set side by side.
 *
 * Nothing shows unless there is one to compare with. Nothing is compared until the person
 * confirms that everyone in the reports agreed, each time. The facts come first, from the
 * engine; the AI comparison is asked for with its own button.
 */
export function CompareMatches({ lang }: { lang: Locale }) {
  const paid = useContext(PaidText);
  const t = paid?.compare;
  const { access, report } = useReportAccess();
  const aiOn = useAssistantOn();
  const base = useId();

  const allowed =
    access.state === "ready" && (access.access.paid || !access.access.paid_reports) && report?.kind === "porondam";
  const key = allowed && report ? JSON.stringify(report) : "";

  const [found, setFound] = useState<Found | null>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => onSavedChange(() => setAsked((count) => count + 1)), []);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    fetchCandidates(JSON.parse(key) as MatchReport, { signal: controller.signal })
      .then((out) => setFound({ key, sides: out.sides, max: out.max_others }))
      // No answer: the card stays away. The report itself does not depend on it.
      .catch(() => undefined);
    return () => controller.abort();
  }, [key, asked]);

  const sides = found?.key === key ? found.sides : [];
  const max = found?.max ?? 3;
  const [role, setRole] = useState<Role | null>(null);
  const side = sides.find((s) => s.role === role) ?? sides[0] ?? null;
  // Until the person ticks anything: the newest matches of the side shown.
  const [picked, setPicked] = useState<{ role: Role; ids: string[] } | null>(null);
  const chosen = useMemo(() => {
    if (!side) return [];
    if (picked?.role === side.role) return picked.ids.filter((id) => side.matches.some((m) => m.id === id));
    return firstChoice(side, max);
  }, [side, picked, max]);

  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState<"consent" | "choose" | "failed" | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ asked: Asked; out: Comparison; lang: Locale } | null>(null);
  const [reading, setReading] = useState<Reading>(IDLE);
  const consentBox = useRef<HTMLInputElement>(null);

  // Another report, another language or another account: the consent is asked again.
  const shown = result && key && JSON.stringify(result.asked.report) === key && result.lang === lang ? result : null;

  const context = useMemo(() => (shown ? compareFacts(shown.out, lang) : null), [shown, lang]);
  useAssistantContext(context, "compare");

  if (!t || !side || !report || report.kind !== "porondam") return null;

  const person = side.name.trim() || t[side.role];

  const start = async () => {
    if (!chosen.length) return setProblem("choose");
    if (!consent) {
      setProblem("consent");
      consentBox.current?.focus();
      return;
    }
    setProblem(null);
    setLoading(true);
    const next: Asked = { report, role: side.role, others: chosen };
    try {
      const out = await fetchComparison(next, lang, consent);
      setResult({ asked: next, out, lang });
      setReading(out.reading ? { status: "done", text: out.reading } : IDLE);
    } catch {
      setProblem("failed");
    } finally {
      setLoading(false);
    }
  };

  const write = async () => {
    if (!shown) return;
    setReading({ status: "writing", text: "" });
    try {
      const text = await writeComparison(shown.asked, lang, true, (soFar) =>
        setReading({ status: "writing", text: soFar }),
      );
      setReading({ status: "done", text });
    } catch {
      setReading({ status: "failed", text: "" });
    }
  };

  const change = () => {
    setResult(null);
    setReading(IDLE);
    setConsent(false);
  };

  return (
    <section className={`rise ${styles.card}`} aria-labelledby={`${base}-title`} data-card="compare">
      <div>
        <h2 id={`${base}-title`} className={`display ${styles.title}`}>
          {t.title}
        </h2>
        {!shown && (
          <p className="soft">
            {side.matches.length === 1 ? t.leadOne : fill(t.lead, { count: side.matches.length })}
          </p>
        )}
      </div>

      {!shown ? (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            void start();
          }}
          noValidate
        >
          {sides.length > 1 ? (
            <fieldset className={styles.group}>
              <legend className={styles.legend}>{t.roleLabel}</legend>
              <div className={styles.roles}>
                {sides.map((s) => (
                  <label key={s.role} className={styles.choice}>
                    <input
                      type="radio"
                      name={`${base}-role`}
                      checked={s.role === side.role}
                      onChange={() => setRole(s.role)}
                    />
                    <span>{fill(s.role === "bride" ? t.sameBride : t.sameGroom, { name: s.name.trim() || t[s.role] })}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <p className={styles.same} data-compare-person>
              {fill(side.role === "bride" ? t.sameBride : t.sameGroom, { name: person })}
            </p>
          )}

          <fieldset className={styles.group}>
            <legend className={styles.legend}>{fill(t.choose, { max })}</legend>
            <ul className={styles.matches}>
              {side.matches.map((match) => {
                const on = chosen.includes(match.id);
                return (
                  <li key={match.id}>
                    <label className={styles.choice}>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={!on && chosen.length >= max}
                        onChange={() => setPicked({ role: side.role, ids: toggleChoice(chosen, match.id, max) })}
                        data-compare-match={match.id}
                      />
                      <span>
                        {fill(t.withPartner, { name: match.partner.trim() || t.partnerFallback })}
                        <span className={styles.score}>
                          {" · "}
                          {fill(t.score, { passed: match.passed, total: match.total })}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <div className={`${styles.consent} ${problem === "consent" ? styles.invalid : ""}`}>
            <label className={styles.choice}>
              <input
                ref={consentBox}
                type="checkbox"
                checked={consent}
                onChange={(event) => {
                  setConsent(event.target.checked);
                  if (event.target.checked && problem === "consent") setProblem(null);
                }}
                aria-describedby={`${base}-idea`}
                aria-invalid={problem === "consent"}
                data-compare-consent
              />
              <span>{t.consent}</span>
            </label>
            <p id={`${base}-idea`} className={styles.idea}>
              {t.idea}
            </p>
          </div>

          {problem && (
            <p className={styles.problem} role="alert">
              {problem === "consent" ? t.consentNeeded : problem === "choose" ? t.chooseNeeded : t.failed}
            </p>
          )}

          <div>
            <button type="submit" className="btn btn-primary lift" aria-busy={loading} data-compare-start>
              {loading ? t.loading : t.start}
            </button>
          </div>
        </form>
      ) : (
        <>
          <ComparisonTable found={shown.out} t={t} lang={lang} />
          <p className={styles.idea} data-compare-idea>
            {t.idea}
          </p>

          {aiOn && (
            <div className={styles.ai} data-compare-ai data-status={reading.status}>
              <div>
                <h3 className={styles.subtitle}>{t.aiTitle}</h3>
                <p className="soft">{t.aiLead}</p>
              </div>
              {reading.status === "idle" && (
                <AiNoticeGate>
                  <div>
                    <button type="button" className="btn btn-outline lift" onClick={() => void write()} data-compare-write>
                      <span aria-hidden="true">✦</span> {t.aiButton}
                    </button>
                  </div>
                </AiNoticeGate>
              )}
              {reading.status === "failed" && (
                <p className={styles.problem}>
                  {t.aiFailed}{" "}
                  <button type="button" className={styles.linkButton} onClick={() => void write()}>
                    {t.aiRetry}
                  </button>
                </p>
              )}
              {(reading.status === "writing" || reading.status === "done") && (
                <div aria-busy={reading.status === "writing"}>
                  <p className={styles.aiLabel}>{t.aiLabel}</p>
                  {reading.text.trim() && <WrittenText text={reading.text} />}
                  {reading.status === "writing" && (
                    <p className={styles.writing} role="status">
                      {t.aiWriting}
                    </p>
                  )}
                </div>
              )}
              {reading.status === "done" && (
                <div>
                  <button type="button" className={styles.linkButton} onClick={() => askAssistant(t.askQuestion)}>
                    <span aria-hidden="true">✦</span> {t.askAstro}
                  </button>
                </div>
              )}
            </div>
          )}

          <div>
            <button type="button" className={styles.linkButton} onClick={change} data-compare-change>
              {t.change}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

type Text = NonNullable<React.ContextType<typeof PaidText>>["compare"];

const PILL: Record<FactorResult, string> = {
  agree: styles.pass,
  medium: styles.medium,
  softened: styles.softened,
  not: styles.fail,
  unchecked: styles.off,
};

function State({ state, t }: { state: FactorResult; t: Text }) {
  return (
    <span className={PILL[state]} data-state={state}>
      {t[state]}
    </span>
  );
}

/** The matches as columns, in the order asked for: never sorted by their count. */
function ComparisonTable({ found, t, lang }: { found: Comparison; t: Text; lang: Locale }) {
  const { matches, person, differing } = found;
  const first = matches[0];
  const differ = first.factors.filter((line) => differing.includes(line.id));
  const mars = first.mars_check;
  const name = person.name.trim() || t[found.role];
  return (
    <div className={styles.result} data-compare-result>
      <div>
        <h3 className={styles.subtitle}>{t.tableTitle}</h3>
        <p className="soft">
          {fill(t.tableCaption, { name, star: person.birth_star })}
          {mars && <> · {fill(t.kujaSame, { name, state: mars.person ? t.present : t.absent })}</>}
        </p>
      </div>
      <div className={styles.frame} role="region" tabIndex={0} aria-label={t.tableTitle}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{t.rowMatch}</th>
              {matches.map((match) => (
                <th key={match.label} scope="col" data-compare-column={match.label}>
                  <span className={styles.letter}>{match.label}</span>
                  <span className={styles.partner}>{match.partner.name.trim() || t.partnerFallback}</span>
                  {match.id ? (
                    <Link href={`/${lang}/my/${match.id}`} className={styles.open}>
                      {t.open}
                    </Link>
                  ) : (
                    <span className={styles.here}>{t.thisReport}</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t.rowStar}</th>
              {matches.map((match) => (
                <td key={match.label}>{match.partner.birth_star}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">{t.rowMoon}</th>
              {matches.map((match) => (
                <td key={match.label}>{match.partner.moon_sign}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">{t.rowScore}</th>
              {matches.map((match) => (
                <td key={match.label} className={styles.count} data-compare-score>
                  {fill(t.ofTotal, { passed: match.agree, total: match.counted })}
                </td>
              ))}
            </tr>
            {first.essential_checks.map((check, index) => (
              <tr key={check.id}>
                <th scope="row">{check.name}</th>
                {matches.map((match) => (
                  <td key={match.label}>
                    <State state={match.essential_checks[index].state} t={t} />
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">{t.rowKuja}</th>
              {matches.map((match) => (
                <td key={match.label}>
                  {match.mars_check ? (match.mars_check.partner ? t.present : t.absent) : t.unchecked}
                </td>
              ))}
            </tr>
            <tr className={styles.band}>
              <th scope="colgroup" colSpan={matches.length + 1}>
                {t.areas}
              </th>
            </tr>
            {first.themes.map((theme) => (
              <tr key={theme.id}>
                <th scope="row">{theme.name}</th>
                {matches.map((match) => {
                  const own = match.themes.find((other) => other.id === theme.id);
                  return <td key={match.label}>{own ? fill(t.ofTotal, { passed: own.agree, total: own.counted }) : ""}</td>;
                })}
              </tr>
            ))}
            {differ.length > 0 && (
              <tr className={styles.band}>
                <th scope="colgroup" colSpan={matches.length + 1}>
                  {t.differ}
                </th>
              </tr>
            )}
            {differ.map((line) => (
              <tr key={line.id} data-compare-differs={line.id}>
                <th scope="row">
                  {line.name}
                  <span className={styles.meaning}>{line.meaning}</span>
                </th>
                {matches.map((match) => {
                  const own = match.factors.find((other) => other.id === line.id);
                  return <td key={match.label}>{own && <State state={own.state} t={t} />}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.small}>{differ.length ? t.restSame : t.allSame}</p>
    </div>
  );
}
