"""Deterministic synthetic chart audit. Run from backend with python -m scripts.audit_rules."""

import json
import random
from collections import Counter
from datetime import UTC, datetime, timedelta
from statistics import mean, pstdev
from zoneinfo import ZoneInfo

from app.engine.chart import Chart, compute_chart
from app.engine.ephemeris import SwissEphemeris
from app.engine.kuja import kuja_dosha
from app.engine.porondam import MatchResult, Role, load_rules, match, star_matches, star_point
from app.engine.zodiac import NAKSHATRA, RASHI

SEED = 20261221
COUPLES = 10_000
LOCAL = ZoneInfo("Asia/Colombo")
START = datetime(1950, 1, 1, tzinfo=UTC)
END = datetime(2006, 1, 1, tzinfo=UTC)
LOCATIONS = [
    (6.9271, 79.8612),
    (7.2906, 80.6337),
    (9.6615, 80.0255),
    (6.0329, 80.2168),
    (7.717, 81.700),
    (8.312, 80.403),
]


def stats(results: list[MatchResult]) -> dict[str, object]:
    raw = [sum(f.agrees_by_rule for f in r.factors) for r in results]
    adjusted = [r.passed for r in results]

    def describe(scores: list[int]) -> dict[str, object]:
        return dict(
            mean=round(mean(scores), 4),
            sd=round(pstdev(scores), 3),
            over_half=sum(x > 10 for x in scores),
            distribution=dict(sorted(Counter(scores).items())),
        )

    fails = [r for r in results if r.summary == "essential_fail"]
    soft = [r for r in results if any(f.softened_by for f in r.hard_checks)]
    # Only the raw factors are consulted when applying exceptions, so removing
    # one exception cannot turn off any others. Count just cases where it alone
    # changes the point, and whether the overall message would also change.
    score_effect: Counter[str] = Counter()
    summary_effect: Counter[str] = Counter()
    for r in results:
        for factor in r.factors:
            if len(factor.softened_by) != 1:
                continue
            name = factor.id + "/" + factor.softened_by[0]
            score_effect[name] += 1
            if r.summary != "essential_fail" and (factor.hard or r.passed == 11):
                summary_effect[name] += 1
    return dict(
        n=len(results),
        exception_score_effect=score_effect,
        exception_summary_effect=summary_effect,
        raw=describe(raw),
        adjusted=describe(adjusted),
        outcomes=Counter(r.summary for r in results),
        essential_fail_over_half=sum(r.passed > 10 for r in fails),
        essential_fail_16plus=sum(r.passed >= 16 for r in fails),
        highest_failure=max(r.passed for r in fails),
        softened_essential=len(soft),
        rescued_essential=sum(r.summary != "essential_fail" for r in soft),
        softened=Counter(f.id for r in results for f in r.factors if f.softened_by),
        exceptions=Counter(
            f.id + "/" + x for r in results for f in r.factors for x in f.softened_by
        ),
        raw_pass=Counter(f.id for r in results for f in r.factors if f.agrees_by_rule),
        changed_majority=sum(x <= 10 < y for x, y in zip(raw, adjusted, strict=True)),
        ordinary_medium=Counter(
            f.id for r in results for f in r.factors if f.medium and not f.softened_by
        ),
    )


def stars() -> None:
    rules = load_rules()
    for name, table in {
        **rules["tables"],
        "direction": rules["rajju_direction"],
        "varna": rules["varna_signs"],
    }.items():
        expected = RASHI if name == "varna" else NAKSHATRA
        assert Counter(v for items in table.values() for v in items) == Counter(expected), name
    points = [star_point(s, p) for s in NAKSHATRA for p in range(1, 5)]
    results = [match(b, g) for b in points for g in points]
    print("stars", json.dumps(stats(results)))
    roles: tuple[Role, ...] = ("bride", "groom")
    for role in roles:
        mismatches = []
        for index, own in enumerate(points):
            found = star_matches(NAKSHATRA[own.nakshatra], own.pada, role)
            for item in found:
                for pada in item.padas:
                    other = item.nakshatra * 4 + pada - 1
                    cmp = results[index * 108 + other if role == "bride" else other * 108 + index]
                    if cmp != item.result:
                        mismatches.append((index, other, item.result.passed, cmp.passed))
        print(role, len(mismatches), mismatches[:5])


def full() -> None:
    rng = random.Random(SEED)
    eph = SwissEphemeris()
    kuja: Counter[str] = Counter()
    ends: Counter[str] = Counter()
    lagna_only = {"lagna_kataka_simha", "benefic_in_lagna", "mars_house_sign_exception"}

    def birth() -> Chart:
        dt = START + timedelta(minutes=rng.randrange((END - START) // timedelta(minutes=1)))
        lat, lon = rng.choice(LOCATIONS)
        chart = compute_chart(eph, dt, lat, lon)
        k = kuja_dosha(chart)
        kuja["total"] += 1
        if k.present:
            kuja["present"] += 1
            kuja.update("from_" + pt.point for pt in k.points if pt.counts)
            causes = {c.id for c in k.cancellations if c.applies}
            kuja.update(sorted(causes))
            if len(causes) == 1:
                kuja.update("only_" + name for name in causes)
            if k.reduced:
                kuja["reduced"] += 1
                if causes <= lagna_only:
                    kuja["only_lagna_reasons"] += 1
                    if not k.points[0].counts:
                        kuja["only_lagna_reasons_without_lagna_hit"] += 1
                    if any(pt.counts for pt in k.points[1:]):
                        kuja["only_lagna_reasons_with_other_hit"] += 1
                        if causes == {"mars_house_sign_exception"}:
                            kuja["only_house_pair_with_other_hit"] += 1
        return chart

    results = []
    for _ in range(COUPLES):
        b, g = birth(), birth()
        b_day, g_day = b.utc.astimezone(LOCAL), g.utc.astimezone(LOCAL)
        m = match(
            b.moon,
            g.moon,
            weekdays=(b_day.weekday(), g_day.weekday()),
            lagnas=(b.lagna.sign, g.lagna.sign),
        )
        results.append(m)
        quick = match(b.moon, g.moon)
        ends["quick_lower"] += quick.passed < m.passed
        ends["quick_different_summary"] += quick.summary != m.summary
        ends["quick_loses_three"] += quick.passed + 3 == m.passed
        ends["with_softening"] += any(f.softened_by for f in m.factors)
        ends["medium_full_credit"] += any(f.medium and not f.softened_by for f in m.factors)
        ends["same_star"] += b.moon.nakshatra == g.moon.nakshatra
        ends["same_quarter_and_star"] += (b.moon.nakshatra, b.moon.pada) == (
            g.moon.nakshatra,
            g.moon.pada,
        )
        for f in m.factors:
            if f.id == "stree_deergha":
                count = int(f.facts["count"])
                ends["threshold_9_raw"] += 9 < count <= 13
                ends["threshold_15_raw"] += 13 < count <= 15
            if f.id == "yoni" and not f.passed and m.summary != "essential_fail":
                ends["if_yoni_essential"] += 1
            if f.id == "rashi" and f.facts["count"] in (5, 9):
                ends["rashi_59_raw"] += 1
    print("full", json.dumps(stats(results)))
    print("effects", json.dumps(ends))
    print("kuja", json.dumps(kuja), eph.description)


if __name__ == "__main__":
    stars()
    full()
