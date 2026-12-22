"use client";

import { useEffect, useMemo, useState } from "react";

import { AiExplain } from "@/components/assistant/Explain";
import { Lock } from "@/components/Icons";
import { SectionState } from "@/components/SectionState";
import { BuyInvite } from "@/components/paid/BuyInvite";
import { useCanUse } from "@/components/paid/ReportAccess";
import type { PageContext } from "@/lib/assistant/context";
import type { ChapterId } from "@/lib/assistant/explain";
import { deeperContext } from "@/lib/assistant/pages";
import {
  type DeeperAsk,
  type DeeperResponse,
  type Grade,
  type HouseRow,
  type MarriageLabels,
  fetchDeeper,
} from "@/lib/deeper";
import { type Labels, fill, formatDate } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";
import type { PorondamRequest } from "@/lib/porondam";
import { useSection } from "@/lib/useSection";

import styles from "./DeeperChecks.module.css";

type Props = {
  lang: Locale;
  labels: Labels;
  request: PorondamRequest;
  brideName: string;
  groomName: string;
  /** The match's facts for the AI, to which the deeper checks are added. */
  facts: PageContext | null;
  /** Hands the AI facts with the deeper checks to the page, for the reading and the PDF. */
  onFacts?: (facts: PageContext | null) => void;
};

type Role = "bride" | "groom";

const GLANCE_ORDER = ["ashtakoota", "papa_samya", "naga", "lagna", "navamsha", "sandhi"];

/** A grade as a small coloured label. */
function GradePill({ grade, m }: { grade: Grade; m: MarriageLabels }) {
  return (
    <span className={styles[`pill_${grade}`]} data-grade={grade}>
      {m.grade[grade]}
    </span>
  );
}

/** The line under every deeper check: for reference only (docs/25). */
function Reference({ m }: { m: MarriageLabels }) {
  return (
    <p className={styles.reference} data-reference>
      {m.reference_only}
    </p>
  );
}

/**
 * "Deeper checks" on a porondam result (docs/25): Ashtakoota, Papa samya, Naga dosha, the lagnas
 * and navamsha charts, talking, children, career and the timing. All of it is in the full
 * report: without it, the names of the checks with a lock and the way to buy it. Every check
 * says it is for reference only.
 */
export function DeeperChecks({ lang, labels, request, brideName, groomName, facts, onFacts }: Props) {
  const m = labels.marriage;
  const open = useCanUse("full_detail");
  const [weddingDate, setWeddingDate] = useState("");
  const [asked, setAsked] = useState<string | undefined>(undefined);
  const ask = useMemo<DeeperAsk>(() => ({ request, weddingDate: asked }), [request, asked]);
  const section = useSection(fetchDeeper, ask, lang, open && Boolean(m));
  const ready = section.status === "ready" ? section.value : null;
  // While a new wedding date is worked out, the checks already shown stay on the page.
  const [kept, setKept] = useState<{ request: PorondamRequest; lang: Locale; value: DeeperResponse } | null>(null);
  if (ready && kept?.value !== ready) setKept({ request, lang, value: ready });
  const stale = !ready && section.status === "loading" && kept?.request === request && kept.lang === lang;
  const shown = ready ?? (stale && kept ? kept.value : null);
  const deeper = shown ? (shown.deeper ?? null) : null;

  const aiFacts = useMemo(() => (deeper && facts ? deeperContext(facts, deeper, labels) : null), [deeper, facts, labels]);
  useEffect(() => {
    onFacts?.(aiFacts);
  }, [aiFacts, onFacts]);

  if (!m) return null;

  if (!open) {
    return (
      <section className={`rise ${styles.panel}`} aria-labelledby="deeper-title" data-card="deeper" data-locked>
        <h2 id="deeper-title" className={`display ${styles.title}`}>
          {m.title}
        </h2>
        <p className="soft">{m.lead}</p>
        <ul className={styles.glance}>
          {GLANCE_ORDER.map((id) => (
            <li key={id} className={styles.glanceRow}>
              <span>{m.glance.row[id]}</span>
              <Lock size={16} />
            </li>
          ))}
          {(["talking", "children", "career", "good_years", "first_years"] as const).map((id) => (
            <li key={id} className={styles.glanceRow}>
              <span>{m[id].title}</span>
              <Lock size={16} />
            </li>
          ))}
        </ul>
        <BuyInvite lang={lang} detail={m.locked} />
      </section>
    );
  }

  if (!shown) {
    return (
      <SectionState
        id="deeper"
        title={m.title}
        status={section.status === "failed" ? "failed" : "loading"}
        t={{ loading: m.loading, failed: m.failed, retry: m.retry }}
        onRetry={section.retry}
        height="tall"
      />
    );
  }
  if (!deeper) return null;

  const names: Record<Role, string> = { bride: brideName, groom: groomName };
  const planet = (key: string) => labels.planet[key]?.name ?? key;
  const sign = (key: string) => labels.rashi[key]?.name ?? key;
  const nth = (n: number) => labels.house[n - 1] ?? String(n);
  const date = (iso: string) => formatDate(`${iso.slice(0, 10)}T00:00:00Z`, lang);
  const explain = (id: ChapterId) => aiFacts && <AiExplain chapters={[id]} lang={lang} facts={aiFacts} />;
  const houseLine = (h: HouseRow) => (
    <>
      <span>{fill(m.house_row, { sign: sign(h.sign), lord: planet(h.lord), lord_house: nth(h.lord_house) })}</span>{" "}
      <span className={styles.soft}>
        {h.planets.length ? fill(m.planets_in, { planets: h.planets.map(planet).join(", ") }) : m.no_planets}
      </span>
    </>
  );
  /** Both people side by side, each with their name. */
  const both = (render: (role: Role) => React.ReactNode) => (
    <div className={styles.pair}>
      {(["bride", "groom"] as const).map((role) => (
        <div key={role} className={role === "bride" ? styles.personBride : styles.personGroom} data-person={role}>
          <h4 className={styles.name}>{names[role]}</h4>
          {render(role)}
        </div>
      ))}
    </div>
  );

  const { ashtakoota: ak, papa_samya: papa, naga, lagna, navamsha, children, talking, career, sandhi } = deeper;
  const estimate = ak.possible_totals?.length ? (
    <span className={styles.soft} data-estimate>{fill(m.ashtakoota.estimate, { grade: m.grade[ak.grade] })}</span>
  ) : null;
  const good = deeper.good_years;
  const first = deeper.first_years;

  return (
    <section className={`rise ${styles.panel}`} aria-labelledby="deeper-title" data-card="deeper">
      <div className={styles.head}>
        <h2 id="deeper-title" className={`display ${styles.title}`}>
          {m.title}
        </h2>
        <p className="soft">{m.lead}</p>
        <p className={styles.notice} role="note">
          {m.reference_only}
        </p>
        {deeper.provisional && <p className={styles.soft}>{m.provisional}</p>}
      </div>

      {/* At a glance: every graded check in one place. */}
      <article className={styles.card} data-deeper="glance">
        <h3 className={styles.cardTitle}>{m.glance.title}</h3>
        <p className={styles.soft}>{m.glance.lead}</p>
        <ul className={styles.glance}>
          {deeper.glance.map((row) => (
            <li key={row.id} className={styles.glanceRow} data-glance={row.id}>
              <a href={`#deeper-${row.id}`}>{m.glance.row[row.id] ?? row.id}</a>
              {row.id === "ashtakoota" && estimate ? estimate : row.checked && row.grade ? (
                <GradePill grade={row.grade} m={m} />
              ) : (
                <span className={styles.soft}>{m.needs_full}</span>
              )}
            </li>
          ))}
        </ul>
        <Reference m={m} />
      </article>

      {/* Ashtakoota: the 36 point count. */}
      <article className={styles.card} id="deeper-ashtakoota" data-deeper="ashtakoota">
        <div className={styles.cardHead}>
          <h3 className={styles.cardTitle}>{m.ashtakoota.title}</h3>
          {estimate ?? <GradePill grade={ak.grade} m={m} />}
        </div>
        {ak.possible_totals?.length ? (
          <p className={styles.notice} role="note">{fill(m.ashtakoota.uncertain, { totals: ak.possible_totals.join(", ") })}</p>
        ) : (
          <p className={styles.soft}>{m.ashtakoota.lead}</p>
        )}
        <p className={`display ${styles.big}`}>{fill(m.ashtakoota.total, { total: ak.total })}</p>
        <table className={styles.table}>
          <tbody>
            {ak.kootas.map((k) => (
              <tr key={k.id} data-koota={k.id}>
                <th scope="row">
                  {m.koota[k.id]?.name ?? k.id}
                  <span className={styles.meaning}>{m.koota[k.id]?.meaning}</span>
                </th>
                <td className={k.points === 0 ? styles.zero : k.points === k.out_of ? styles.full : undefined}>
                  {fill(m.ashtakoota.points, { points: k.points, out_of: k.out_of })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.soft}>{m.ashtakoota.enough}</p>
        <p className={styles.soft}>{m.ashtakoota.differs}</p>
        {explain("match.ashtakoota")}
        <Reference m={m} />
      </article>

      {!deeper.full && <p className={styles.soft}>{m.needs_full}</p>}

      {papa && (
        <article className={styles.card} id="deeper-papa_samya" data-deeper="papa_samya">
          <div className={styles.cardHead}>
            <h3 className={styles.cardTitle}>{m.papa.title}</h3>
            <GradePill grade={papa.grade} m={m} />
          </div>
          <p className={styles.soft}>{m.papa.lead}</p>
          {both((role) => (
            <>
              <p className={styles.strong}>{fill(m.papa.total, { total: papa[role].total })}</p>
              {papa[role].points.length ? (
                <ul className={styles.rows}>
                  {papa[role].points.map((x) => (
                    <li key={`${x.planet}-${x.point}`}>
                      {fill(m.papa.row, { planet: planet(x.planet), house: nth(x.house), point: m.point[x.point] ?? x.point })}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.soft}>{m.papa.none}</p>
              )}
            </>
          ))}
          <p>{m.papa[papa.grade]}</p>
          <Reference m={m} />
        </article>
      )}

      {naga && (
        <article className={styles.card} id="deeper-naga" data-deeper="naga">
          <div className={styles.cardHead}>
            <h3 className={styles.cardTitle}>{m.naga.title}</h3>
            <GradePill grade={naga.grade} m={m} />
          </div>
          <p className={styles.soft}>{m.naga.lead}</p>
          {both((role) => {
            const one = naga[role];
            return (
              <>
                <p className={styles.strong}>{!one.present ? m.naga.absent : one.reduced ? m.naga.reduced : m.naga.present}</p>
                {one.points.length > 0 && (
                  <ul className={styles.rows}>
                    {one.points.map((x) => (
                      <li key={`${x.node}-${x.point}`}>
                        {fill(m.naga.row, { node: planet(x.node), house: nth(x.house), point: m.point[x.point] ?? x.point })}
                      </li>
                    ))}
                  </ul>
                )}
                {one.present &&
                  one.cancellations
                    .filter((c) => c.applies)
                    .map((c) => (
                      <p key={c.id} className={styles.soft} data-softened>
                        {m.naga.cancel[c.id] ?? c.id}
                      </p>
                    ))}
              </>
            );
          })}
          <p>
            {naga.bride.present && naga.groom.present
              ? m.naga.both
              : naga.bride.present
                ? m.naga.bride_only
                : naga.groom.present
                  ? m.naga.groom_only
                  : m.naga.neither}
          </p>
          {explain("match.doshas")}
          <Reference m={m} />
        </article>
      )}

      {lagna && (
        <article className={styles.card} id="deeper-lagna" data-deeper="lagna">
          <div className={styles.cardHead}>
            <h3 className={styles.cardTitle}>{m.lagna.title}</h3>
            <GradePill grade={lagna.grade} m={m} />
          </div>
          <p className={styles.soft}>{m.lagna.lead}</p>
          <p>
            {fill(m.lagna.row, { count: nth(lagna.count), back: nth(lagna.back), lords: m.relation[lagna.lords] ?? lagna.lords })}
          </p>
          <p>{m.lagna[lagna.by_count]}</p>
          {lagna.softened && <p className={styles.soft}>{m.lagna.softened}</p>}
          <Reference m={m} />
        </article>
      )}

      {navamsha && (
        <article className={styles.card} id="deeper-navamsha" data-deeper="navamsha">
          <div className={styles.cardHead}>
            <h3 className={styles.cardTitle}>{m.navamsha.title}</h3>
            <GradePill grade={navamsha.pair.grade} m={m} />
          </div>
          <p className={styles.soft}>{m.navamsha.lead}</p>
          {both((role) => {
            const one = navamsha[role];
            return (
              <dl className={styles.facts}>
                <dt>{m.navamsha.lagna}</dt>
                <dd>{sign(one.lagna)}</dd>
                <dt>{m.navamsha.seventh}</dt>
                <dd>{sign(one.seventh)}</dd>
                <dt>{m.navamsha.seventh_lord}</dt>
                <dd>{fill(m.navamsha.in_house, { sign: planet(one.seventh_lord), house: nth(one.seventh_lord_house) })}</dd>
                <dt>{m.navamsha.venus}</dt>
                <dd>{fill(m.navamsha.in_house, { sign: sign(one.venus), house: nth(one.venus_house) })}</dd>
                <dt>{m.navamsha.jupiter}</dt>
                <dd>{fill(m.navamsha.in_house, { sign: sign(one.jupiter), house: nth(one.jupiter_house) })}</dd>
                <dt>{m.navamsha.moon}</dt>
                <dd>{sign(one.moon)}</dd>
              </dl>
            );
          })}
          <p>
            {fill(m.navamsha.pair, {
              count: nth(navamsha.pair.count),
              back: nth(navamsha.pair.back),
              lords: m.relation[navamsha.pair.lords] ?? navamsha.pair.lords,
            })}
          </p>
          {navamsha.pair.softener && (
            <p>{fill(m.navamsha.moons, { relation: m.relation[navamsha.pair.softener] ?? navamsha.pair.softener })}</p>
          )}
          <p>{m.navamsha[navamsha.pair.by_count]}</p>
          {navamsha.pair.softened && <p className={styles.soft}>{m.navamsha.softened}</p>}
          {explain("match.navamsha")}
          <Reference m={m} />
        </article>
      )}

      {talking && (
        <article className={styles.card} id="deeper-talking" data-deeper="talking">
          <h3 className={styles.cardTitle}>{m.talking.title}</h3>
          <p className={styles.soft}>{m.talking.lead}</p>
          {both((role) => (
            <dl className={styles.facts}>
              <dt>{m.talking.mercury}</dt>
              <dd>{fill(m.navamsha.in_house, { sign: sign(talking[role].mercury_sign), house: nth(talking[role].mercury_house) })}</dd>
              <dt>{m.talking.third}</dt>
              <dd>{houseLine(talking[role].third)}</dd>
            </dl>
          ))}
          {explain("match.talking")}
          <Reference m={m} />
        </article>
      )}

      {children && (
        <article className={styles.card} id="deeper-children" data-deeper="children">
          <h3 className={styles.cardTitle}>{m.children.title}</h3>
          <p className={styles.soft}>{m.children.lead}</p>
          {both((role) => {
            const one = children[role];
            return (
              <dl className={styles.facts}>
                <dt>{m.children.fifth}</dt>
                <dd>{houseLine(one.fifth)}</dd>
                <dt>{m.children.jupiter}</dt>
                <dd>{fill(m.navamsha.in_house, { sign: sign(one.jupiter_sign), house: nth(one.jupiter_house) })}</dd>
                <dt>{m.children.d7_lagna}</dt>
                <dd>{fill(m.children.ruled_by, { sign: sign(one.d7_lagna), lord: planet(one.d7_lagna_lord) })}</dd>
                <dt>{m.children.d7_fifth}</dt>
                <dd>{fill(m.children.ruled_by, { sign: sign(one.d7_fifth), lord: planet(one.d7_fifth_lord) })}</dd>
                <dt>{m.children.d7_jupiter}</dt>
                <dd>{fill(m.navamsha.in_house, { sign: sign(one.d7_jupiter), house: nth(one.d7_jupiter_house) })}</dd>
              </dl>
            );
          })}
          {explain("match.children")}
          <Reference m={m} />
        </article>
      )}

      {career && (
        <article className={styles.card} id="deeper-career" data-deeper="career">
          <h3 className={styles.cardTitle}>{m.career.title}</h3>
          <p className={styles.soft}>{m.career.lead}</p>
          {both((role) => (
            <dl className={styles.facts}>
              {career[role].map((h) => (
                <div key={h.house} className={styles.factRow}>
                  <dt>{m.career.house[String(h.house)] ?? nth(h.house)}</dt>
                  <dd>{houseLine(h)}</dd>
                </div>
              ))}
            </dl>
          ))}
          {explain("match.career")}
          <Reference m={m} />
        </article>
      )}

      {sandhi && (
        <article className={styles.card} id="deeper-sandhi" data-deeper="sandhi">
          <h3 className={styles.cardTitle}>{m.sandhi.title}</h3>
          <p className={styles.soft}>{m.sandhi.lead}</p>
          {sandhi.length === 0 ? (
            <p>{m.sandhi.none}</p>
          ) : (
            <ul className={styles.list}>
              {sandhi.map((s) => (
                <li key={`${s.bride_change}-${s.groom_change}`} className={styles.item} data-strong={s.strong}>
                  <span className={s.strong ? styles.pill_attention : styles.pill_medium}>
                    {s.strong ? m.sandhi.strong : m.sandhi.mild}
                  </span>
                  <span>
                    {fill(m.sandhi.row, { name: brideName, from: planet(s.bride_from), to: planet(s.bride_to), date: date(s.bride_change) })}
                  </span>
                  <span>
                    {fill(m.sandhi.row, { name: groomName, from: planet(s.groom_from), to: planet(s.groom_to), date: date(s.groom_change) })}
                  </span>
                  <span className={styles.soft}>{fill(m.sandhi.gap, { days: s.gap_days })}</span>
                </li>
              ))}
            </ul>
          )}
          <Reference m={m} />
        </article>
      )}

      {good && (
        <article className={styles.card} id="deeper-good_years" data-deeper="good_years">
          <h3 className={styles.cardTitle}>{m.good_years.title}</h3>
          <p className={styles.soft}>{m.good_years.lead}</p>
          <h4 className={styles.subTitle}>{m.good_years.both}</h4>
          {good.both.length ? (
            <ul className={styles.windows}>
              {good.both.map((w) => (
                <li key={w.start} className={styles.window} data-window="both">
                  {fill(m.good_years.window, { from: date(w.start), to: date(w.end) })}
                </li>
              ))}
            </ul>
          ) : (
            <p>{m.good_years.none}</p>
          )}
          <h4 className={styles.subTitle}>{m.good_years.own}</h4>
          {both((role) => (
            <>
              <p className={styles.soft}>
                {fill(m.good_years.lords, { lords: (role === "bride" ? good.bride_lords : good.groom_lords).map(planet).join(", ") })}
              </p>
              {good[role].length ? (
                <ul className={styles.rows}>
                  {good[role].map((w) => (
                    <li key={w.start}>{fill(m.good_years.window, { from: date(w.start), to: date(w.end) })}</li>
                  ))}
                </ul>
              ) : (
                <p className={styles.soft}>{m.good_years.none_own}</p>
              )}
            </>
          ))}
          <Reference m={m} />
        </article>
      )}

      {deeper.full && (
        <article className={styles.card} id="deeper-first_years" data-deeper="first_years">
          <h3 className={styles.cardTitle}>{m.first_years.title}</h3>
          <p className={styles.soft}>{m.first_years.lead}</p>
          <form
            className={styles.dateForm}
            onSubmit={(event) => {
              event.preventDefault();
              if (weddingDate) setAsked(weddingDate);
            }}
          >
            <label className={styles.dateLabel}>
              {m.first_years.date}
              <input type="date" value={weddingDate} onChange={(event) => setWeddingDate(event.target.value)} />
            </label>
            <button type="submit" className="btn btn-outline lift" disabled={!weddingDate || stale}>
              {m.first_years.show}
            </button>
          </form>
          {stale && (
            <p className={styles.soft} role="status">
              {m.loading}
            </p>
          )}
          {first && (
            <div data-first-years>
              {both((role) => (
                <>
                  <h5 className={styles.miniTitle}>{m.first_years.periods}</h5>
                  <ul className={styles.rows}>
                    {first[role].periods.map((x) => (
                      <li key={x.start}>
                        {fill(m.first_years.period, { main: planet(x.main), sub: planet(x.sub) })}:{" "}
                        {fill(m.good_years.window, { from: date(x.start), to: date(x.end) })}
                      </li>
                    ))}
                  </ul>
                  <h5 className={styles.miniTitle}>{m.first_years.saturn}</h5>
                  {first[role].saturn.length ? (
                    <ul className={styles.rows}>
                      {first[role].saturn.map((x) => (
                        <li key={x.start}>
                          {m.first_years[x.kind]}: {fill(m.good_years.window, { from: date(x.start), to: date(x.end) })}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.soft}>{m.first_years.saturn_none}</p>
                  )}
                </>
              ))}
              {first.saturn_for_both.length > 0 && (
                <p>
                  {m.first_years.saturn_both}:{" "}
                  {first.saturn_for_both.map((w) => fill(m.good_years.window, { from: date(w.start), to: date(w.end) })).join("; ")}
                </p>
              )}
              {first.sandhi.length > 0 && (
                <p>
                  {m.first_years.sandhi}:{" "}
                  {first.sandhi.map((s) => `${date(s.bride_change)} / ${date(s.groom_change)}`).join("; ")}
                </p>
              )}
            </div>
          )}
          <Reference m={m} />
        </article>
      )}

      {explain("match.timing")}
    </section>
  );
}

/** Customs many families follow: free, described as personal belief, never sold (docs/18). */
export function Observances({ labels }: { labels: Labels }) {
  const m = labels.marriage;
  if (!m) return null;
  return (
    <section className={styles.observances} aria-labelledby="observances-title" data-card="observances">
      <h2 id="observances-title" className={styles.cardTitle}>
        {m.observances.title}
      </h2>
      <p className={styles.soft}>{m.observances.text}</p>
    </section>
  );
}
