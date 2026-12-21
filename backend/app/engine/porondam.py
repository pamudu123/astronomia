"""Porondam: compare the bride's and groom's Moon positions, factor by factor.

All rules and tables come from a versioned YAML file. The result holds facts and pass or
fail flags, never sentences: words come from the label files.
"""

from dataclasses import dataclass, field, replace
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

import yaml

from app.engine.chart import Point
from app.engine.zodiac import DEGREES_PER_NAKSHATRA, DEGREES_PER_PADA, NAKSHATRA, RASHI, RASHI_LORD

RULES_DIR = Path(__file__).resolve().parents[1] / "data" / "rules"
DEFAULT_RULES = "porondam_si_v3"


@dataclass(frozen=True)
class FactorResult:
    id: str
    passed: bool
    hard: bool
    facts: dict[str, str | int] = field(default_factory=dict)
    # False when the factor needs something this match does not have, such as the birth
    # weekdays in a birth star only match. It still counts, as not agreeing (passed is False).
    checked: bool = True
    # Traditional exceptions that soften a factor that does not agree by its own rule (dosha
    # bhanga), by id. Such a factor is medium and counts as agreeing (see `_soften`), an
    # essential check (Rajju) too.
    softened_by: tuple[str, ...] = ()
    # A factor that agrees, but only partly (madhyama), as Sri Lankan porondam sites show it,
    # or one that a traditional exception softens. It still counts in full as agreeing.
    medium: bool = False

    @property
    def agrees_by_rule(self) -> bool:
        """Whether the factor's own rule agrees, before any traditional exception softens it."""
        return self.passed and not self.softened_by

    @property
    def grade(self) -> str:
        """good, medium or bad, or unchecked when the match lacks what the factor needs."""
        if not self.checked:
            return "unchecked"
        if not self.passed:
            return "bad"
        return "medium" if self.medium else "good"


@dataclass(frozen=True)
class MatchResult:
    rule_set: str
    provisional: bool
    factors: list[FactorResult]
    same_star: bool

    @property
    def scored(self) -> list[FactorResult]:
        """The counted factors: all of them, the essential checks too.

        Every match is out of 20 as most people know it (owner's decision, 2026-11-30). Rajju
        and Vedha count like the rest, and the page still shows them on their own as essential
        checks. A factor that could not be checked (a birth star only match has no birth
        weekdays or lagnas) counts as not agreeing, and the page says why.
        """
        return list(self.factors)

    @property
    def unchecked(self) -> list[FactorResult]:
        return [f for f in self.factors if not f.checked]

    @property
    def hard_checks(self) -> list[FactorResult]:
        return [f for f in self.factors if f.hard]

    @property
    def passed(self) -> int:
        return sum(f.passed for f in self.scored)

    @property
    def summary(self) -> str:
        if not all(f.passed for f in self.hard_checks):
            return "essential_fail"
        return "majority_pass" if self.passed * 2 > len(self.scored) else "minority_pass"


@lru_cache
def load_rules(version: str = DEFAULT_RULES) -> dict[str, Any]:
    with (RULES_DIR / f"{version}.yaml").open(encoding="utf-8") as handle:
        rules: dict[str, Any] = yaml.safe_load(handle)
    return rules


def star_point(nakshatra: str, pada: int) -> Point:
    """A Moon position for a quick match: the middle of the given pada."""
    if nakshatra not in NAKSHATRA:
        raise ValueError(f"unknown nakshatra: {nakshatra}")
    if not 1 <= pada <= 4:
        raise ValueError("pada must be 1 to 4")
    index = NAKSHATRA.index(nakshatra)
    return Point.at(index * DEGREES_PER_NAKSHATRA + (pada - 0.5) * DEGREES_PER_PADA)


WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


def _group(table: dict[str, list[str]], star: str) -> str:
    return next(group for group, stars in table.items() if star in stars)


def _pair_in(a: str, b: str, pairs: list[list[str]]) -> bool:
    return any({a, b} == set(pair) for pair in pairs)


def _index28(nakshatra: int) -> int:
    """A star's place in the 28 star count, where Abhijit follows Uttara Ashadha."""
    return nakshatra + 1 if nakshatra > NAKSHATRA.index("uttara_ashadha") else nakshatra


def _medium(rule: dict[str, Any], key: tuple[str, str] | int) -> bool:
    """Whether a factor that agrees does so only partly. A rule names its medium results as
    `medium` (pairs in either order, distances, or "different" for any two different groups)
    or `medium_ordered` (pairs with the bride first)."""
    spec = rule.get("medium")
    if isinstance(key, int):
        return isinstance(spec, list) and key in spec
    a, b = key
    if spec == "different":
        return a != b
    if isinstance(spec, list) and _pair_in(a, b, spec):
        return True
    return [a, b] in rule.get("medium_ordered", [])


def distance28(bride: int, groom: int) -> int:
    """How far apart two stars are in the 28 star count, the nearer way round: 1 (the same
    star) to 15. Counting both ends, as the tradition does."""
    count = (_index28(groom) - _index28(bride)) % 28 + 1
    return 1 if count == 1 else min(count, 30 - count)


def _factor(
    rule: dict[str, Any],
    rules: dict[str, Any],
    bride: Point,
    groom: Point,
    weekdays: tuple[int, int] | None,
    lagnas: tuple[int, int] | None,
) -> FactorResult:
    kind = rule["type"]
    hard = bool(rule.get("hard", False))
    b_star, g_star = NAKSHATRA[bride.nakshatra], NAKSHATRA[groom.nakshatra]
    count = (groom.nakshatra - bride.nakshatra) % 27 + 1
    sign_count = (groom.sign - bride.sign) % 12 + 1

    def result(passed: bool, **facts: str | int) -> FactorResult:
        return FactorResult(rule["id"], passed, hard, facts)

    def graded(passed: bool, key: tuple[str, str] | int, **facts: str | int) -> FactorResult:
        """A factor whose rule names when agreeing is only medium: by the two groups (bride
        first), or by a distance."""
        return FactorResult(rule["id"], passed, hard, facts, medium=passed and _medium(rule, key))

    if kind == "count_mod":
        remainder = count % rule["mod"]
        return result(remainder in rule["pass"], count=count, remainder=remainder)
    if kind == "count_in":
        return result(count in rule["pass"], count=count)
    if kind == "count_above":
        return result(count > rule["threshold"], count=count, threshold=rule["threshold"])
    if kind == "weekday_count_avoid":
        if weekdays is None:
            return FactorResult(rule["id"], False, hard, {}, checked=False)
        b_day, g_day = weekdays
        weekday_count = (g_day - b_day) % 7 + 1
        return result(
            weekday_count not in rule["fail"],
            bride_weekday=WEEKDAYS[b_day],
            groom_weekday=WEEKDAYS[g_day],
            count=weekday_count,
        )
    if kind in ("group_pairs", "group_pairs_ordered", "group_avoid", "group_different"):
        table = rules["tables"][rule["table"]]
        b_group, g_group = _group(table, b_star), _group(table, g_star)
        name = rule["table"]
        facts: dict[str, str | int] = {f"bride_{name}": b_group, f"groom_{name}": g_group}
        pair = (b_group, g_group)
        if kind == "group_pairs":
            return graded(_pair_in(b_group, g_group, rule["pass"]), pair, **facts)
        if kind == "group_pairs_ordered":
            return graded([b_group, g_group] in rule["pass"], pair, **facts)
        if kind == "group_avoid":
            return graded(not _pair_in(b_group, g_group, rule["fail"]), pair, **facts)
        return graded(b_group != g_group, pair, **facts)
    if kind == "sign_rank_at_least":
        # The table lists its groups from highest to lowest.
        groups = list(rules[rule["table"]])
        b_group = _group(rules[rule["table"]], RASHI[bride.sign])
        g_group = _group(rules[rule["table"]], RASHI[groom.sign])
        return result(
            groups.index(g_group) <= groups.index(b_group),
            bride_varna=b_group,
            groom_varna=g_group,
        )
    if kind == "distance28_avoid":
        distance = distance28(bride.nakshatra, groom.nakshatra)
        return graded(distance not in rule["fail"], distance, distance=distance)
    if kind == "lagna_and_moon_lords":
        if lagnas is None:
            return FactorResult(rule["id"], False, hard, {}, checked=False)
        enemies = rules["enemies"]
        b_lagna, g_lagna = RASHI_LORD[lagnas[0]].value, RASHI_LORD[lagnas[1]].value
        b_moon, g_moon = RASHI_LORD[bride.sign].value, RASHI_LORD[groom.sign].value
        # How each lord sees the other: the same planet, a friend or a neutral counts.
        checks = [(g_lagna, b_lagna), (b_lagna, g_lagna), (g_moon, b_moon), (b_moon, g_moon)]
        positive = sum(other not in enemies[lord] for lord, other in checks)
        return result(
            positive >= rule["min_positive"],
            bride_lagna_lord=b_lagna,
            groom_lagna_lord=g_lagna,
            bride_moon_lord=b_moon,
            groom_moon_lord=g_moon,
            positive=positive,
        )
    if kind == "sign_count_avoid":
        return result(sign_count not in rule["fail"], count=sign_count)
    if kind == "lords_friendly":
        b_lord, g_lord = RASHI_LORD[bride.sign].value, RASHI_LORD[groom.sign].value
        enemies = rules["enemies"]
        friendly = b_lord == g_lord or (
            g_lord not in enemies[b_lord] and b_lord not in enemies[g_lord]
        )
        return result(friendly, bride_lord=b_lord, groom_lord=g_lord)
    if kind == "sign_vashya":
        b_sign, g_sign = RASHI[bride.sign], RASHI[groom.sign]
        table = rules["vashya"]
        return result(
            g_sign in table[b_sign] or b_sign in table[g_sign], bride_sign=b_sign, groom_sign=g_sign
        )
    if kind == "star_pairs_avoid":
        return result(
            not _pair_in(b_star, g_star, rule["fail"]), bride_star=b_star, groom_star=g_star
        )
    raise ValueError(f"unknown porondam rule type: {kind}")


def _softening(
    rule: dict[str, Any],
    rules: dict[str, Any],
    bride: Point,
    groom: Point,
    by_id: dict[str, FactorResult],
) -> bool:
    kind = rule["type"]
    if kind == "factors_agree":
        found = [by_id.get(f) for f in rule["factors"]]
        return all(f is not None and f.checked and f.passed for f in found)
    if kind == "same_star_different_pada":
        return bride.nakshatra == groom.nakshatra and bride.pada != groom.pada
    if kind == "same_sign_different_star":
        return bride.sign == groom.sign and bride.nakshatra != groom.nakshatra
    if kind == "different_star_or_pada":
        return (bride.nakshatra, bride.pada) != (groom.nakshatra, groom.pada)
    if kind == "rajju_direction":
        table = rules["rajju_direction"]
        b_dir = _group(table, NAKSHATRA[bride.nakshatra])
        return b_dir != _group(table, NAKSHATRA[groom.nakshatra])
    raise ValueError(f"unknown porondam softening type: {kind}")


def _soften(
    factors: list[FactorResult], rules: dict[str, Any], bride: Point, groom: Point
) -> list[FactorResult]:
    """Each checked factor that does not agree, with the exceptions that soften it.

    A softened factor is medium (madhyama): it agrees partly and counts as agreeing, as Sri
    Lankan porondam sites show it (owner's decision, 2026-12-06). That holds for an essential
    check too: a softened Rajju passes as medium (owner's decision, the same day). Exceptions
    are judged on the factors as their own rules left them, so one softened factor never
    softens another.
    """
    by_id = {f.id: f for f in factors}
    table = rules.get("softening", {})
    out = []
    for f in factors:
        if f.checked and not f.passed and f.id in table:
            ids = tuple(r["id"] for r in table[f.id] if _softening(r, rules, bride, groom, by_id))
            if ids:
                f = replace(f, softened_by=ids, passed=True, medium=True)
        out.append(f)
    return out


def match(
    bride: Point,
    groom: Point,
    version: str = DEFAULT_RULES,
    weekdays: tuple[int, int] | None = None,
    lagnas: tuple[int, int] | None = None,
) -> MatchResult:
    """Every factor for one couple. Weekdays (0 = Monday) are the bride's and the groom's
    birth weekdays, and lagnas their lagna signs (0 = Mesha), when the birth details are known.
    A factor that needs one of them is left unchecked without it."""
    rules = load_rules(version)
    factors = [_factor(rule, rules, bride, groom, weekdays, lagnas) for rule in rules["factors"]]
    return MatchResult(
        rule_set=rules["version"],
        provisional=bool(rules["provisional"]),
        factors=_soften(factors, rules, bride, groom),
        same_star=bride.nakshatra == groom.nakshatra,
    )


Role = Literal["bride", "groom"]


@dataclass(frozen=True)
class StarMatch:
    """One possible partner: a birth star and the Moon sign those padas fall in."""

    nakshatra: int
    sign: int
    padas: tuple[int, ...]
    result: MatchResult

    @property
    def essential_pass(self) -> bool:
        return all(f.passed for f in self.result.hard_checks)


def star_matches(
    nakshatra: str, pada: int, role: Role, version: str = DEFAULT_RULES
) -> list[StarMatch]:
    """Every birth star as a partner for one star, best first.

    Counts run from the bride's star. Even within one sign the exact quarter can
    change Nadi and Gothra exceptions. Group only identical outcomes for a sign.
    Essential passes come first, then those with more factors agreeing.
    """
    own = star_point(nakshatra, pada)
    found: list[StarMatch] = []
    for index, partner_star in enumerate(NAKSHATRA):
        groups: list[StarMatch] = []
        for quarter in (1, 2, 3, 4):
            partner = star_point(partner_star, quarter)
            bride, groom = (own, partner) if role == "bride" else (partner, own)
            result = match(bride, groom, version)
            for i, group in enumerate(groups):
                if group.sign == partner.sign and group.result == result:
                    groups[i] = replace(group, padas=(*group.padas, quarter))
                    break
            else:
                groups.append(StarMatch(index, partner.sign, (quarter,), result))
        found.extend(groups)
    return sorted(found, key=lambda m: (not m.essential_pass, -m.result.passed, m.nakshatra))
