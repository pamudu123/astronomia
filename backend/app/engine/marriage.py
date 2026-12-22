"""The deeper marriage checks of the paid porondam report (docs/25).

Ashtakoota (the 36 point count), Papa samya, Naga (Rahu-Ketu) dosha, lagna porondam, the
navamsha (D9) and saptamsha (D7) facts, and each chart's houses for talking, work and travel.

Facts and grades only, never sentences: the words come from the label files. See the provisional
rules/marriage_v2.yaml and the tables it inherits from v1.
"""

from bisect import bisect_right
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

import yaml

from app.engine import porondam
from app.engine.chart import Chart, Point
from app.engine.zodiac import (
    DEGREES_PER_PADA,
    NAKSHATRA,
    RASHI,
    RASHI_LORD,
    Body,
    normalize,
    whole_sign_house,
)

RULES_DIR = Path(__file__).resolve().parents[1] / "data" / "rules"
DEFAULT_RULES = "marriage_v2"

Grade = Literal["good", "medium", "attention"]


@lru_cache
def load_rules(version: str = DEFAULT_RULES) -> dict[str, Any]:
    with (RULES_DIR / f"{version}.yaml").open(encoding="utf-8") as handle:
        rules: dict[str, Any] = yaml.safe_load(handle)
    if "tables_from" in rules:
        return {**load_rules(rules["tables_from"]), **rules}
    return rules


def _group(table: dict[str, list[str]], key: str) -> str:
    return next(group for group, members in table.items() if key in members)


def _pair_in(a: int, b: int, pairs: list[list[int]]) -> bool:
    return any(sorted((a, b)) == sorted(pair) for pair in pairs)


def count(from_sign: int, to_sign: int) -> int:
    """The second sign counted from the first, both included: 1 to 12."""
    return whole_sign_house(to_sign, from_sign)


# ---------- planet friendship ----------

Relation = Literal["same", "friends", "neutral", "enemies", "mixed"]


def view(lord: str, other: str, rules: dict[str, Any]) -> str:
    """How one planet regards another: friend, neutral or enemy."""
    if other in rules["friends"][lord]:
        return "friend"
    return "enemy" if other in rules["enemies"][lord] else "neutral"


def relation(a: str, b: str, version: str = DEFAULT_RULES) -> Relation:
    """Both planets' views joined. "mixed" when the two views differ."""
    if a == b:
        return "same"
    rules = load_rules(version)
    first, second = view(a, b, rules), view(b, a, rules)
    if first != second:
        return "mixed"
    return {"friend": "friends", "neutral": "neutral", "enemy": "enemies"}[first]  # type: ignore[return-value]


# ---------- Ashtakoota ----------


@dataclass(frozen=True)
class Koota:
    id: str
    points: float
    out_of: int
    facts: dict[str, str | int | float]


@dataclass(frozen=True)
class Ashtakoota:
    rule_set: str
    provisional: bool
    kootas: list[Koota]
    enough: int
    good_from: int
    possible_totals: tuple[float, ...] | None = None

    @property
    def total(self) -> float:
        return sum(k.points for k in self.kootas)

    @property
    def grade(self) -> Grade:
        """Good from `good_from`, acceptable (medium) from `enough`, below that attention."""
        if self.total >= self.good_from:
            return "good"
        return "medium" if self.total >= self.enough else "attention"


def _vashya_group(point: Point, table: dict[str, Any]) -> str:
    sign = RASHI[point.sign]
    if sign in table["vashya_split"]:
        first, second = table["vashya_split"][sign]
        return str(first if point.degree < 15 else second)
    return _group(table["vashya_signs"], sign)


def _tara_points(bride: int, groom: int, bad: list[int]) -> tuple[float, int, int]:
    """1.5 points for each direction whose count (in nines) is not a bad tara."""
    from_bride = (groom - bride) % 27 % 9 + 1
    from_groom = (bride - groom) % 27 % 9 + 1
    points = 1.5 * (from_bride not in bad) + 1.5 * (from_groom not in bad)
    return points, from_bride, from_groom


def _graha_points(b_lord: str, g_lord: str, rules: dict[str, Any]) -> float:
    table = rules["ashtakoota"]["graha_points"]
    if b_lord == g_lord:
        return float(table["same"])
    views = sorted((view(b_lord, g_lord, rules), view(g_lord, b_lord, rules)))
    key = "_".join(views)
    order = {
        "enemy_friend": "friend_enemy",
        "enemy_neutral": "neutral_enemy",
        "friend_neutral": "friend_neutral",
    }
    return float(table[order.get(key, key)])


def ashtakoota(
    bride: Point,
    groom: Point,
    version: str = DEFAULT_RULES,
    *,
    bride_star_only: bool = False,
    groom_star_only: bool = False,
) -> Ashtakoota:
    """The eight kootas from the two Moons. Works for a birth star only match too."""
    rules = load_rules(version)
    table = rules["ashtakoota"]
    stars = porondam.load_rules()["tables"]
    b_star, g_star = NAKSHATRA[bride.nakshatra], NAKSHATRA[groom.nakshatra]
    b_sign, g_sign = RASHI[bride.sign], RASHI[groom.sign]

    varna = list(table["varna"])
    b_varna, g_varna = _group(table["varna"], b_sign), _group(table["varna"], g_sign)
    b_vashya, g_vashya = _vashya_group(bride, table), _vashya_group(groom, table)
    tara, from_bride, from_groom = _tara_points(bride.nakshatra, groom.nakshatra, table["tara_bad"])
    b_yoni, g_yoni = _group(stars["yoni"], b_star), _group(stars["yoni"], g_star)
    order = table["yoni_order"]
    b_lord, g_lord = RASHI_LORD[bride.sign].value, RASHI_LORD[groom.sign].value
    b_gana, g_gana = _group(stars["gana"], b_star), _group(stars["gana"], g_star)
    sign_count = count(bride.sign, groom.sign)
    back = count(groom.sign, bride.sign)
    b_nadi, g_nadi = _group(stars["nadi"], b_star), _group(stars["nadi"], g_star)

    kootas = [
        Koota(
            "varna",
            1.0 if varna.index(g_varna) <= varna.index(b_varna) else 0.0,
            1,
            {"bride": b_varna, "groom": g_varna},
        ),
        Koota(
            "vashya",
            float(table["vashya_points"][g_vashya][b_vashya]),
            2,
            {"bride": b_vashya, "groom": g_vashya},
        ),
        Koota("tara", tara, 3, {"from_bride": from_bride, "from_groom": from_groom}),
        Koota(
            "yoni",
            float(table["yoni_points"][order.index(b_yoni)][order.index(g_yoni)]),
            4,
            {"bride": b_yoni, "groom": g_yoni},
        ),
        Koota("graha", _graha_points(b_lord, g_lord, rules), 5, {"bride": b_lord, "groom": g_lord}),
        Koota(
            "gana",
            float(table["gana_points"][g_gana][b_gana]),
            6,
            {"bride": b_gana, "groom": g_gana},
        ),
        Koota(
            "bhakoot",
            0.0 if _pair_in(sign_count, back, table["bhakoot_bad"]) else 7.0,
            7,
            {"count": sign_count, "back": back},
        ),
        Koota("nadi", 0.0 if b_nadi == g_nadi else 8.0, 8, {"bride": b_nadi, "groom": g_nadi}),
    ]

    # A star and pada determine the Moon sign but not which side of 15° the
    # Moon was on in the middle pada. Keep the customary midpoint calculation.
    # Only Vashya can vary within that pada, and only in the two split signs.
    def groups(point: Point, group: str, star_only: bool) -> list[str]:
        split = table["vashya_split"].get(RASHI[point.sign])
        if star_only and split and abs(point.degree - 15) < DEGREES_PER_PADA / 2:
            return list(split)
        return [group]

    other = sum(k.points for k in kootas if k.id != "vashya")
    possible = {
        other + float(table["vashya_points"][g][b])
        for b in groups(bride, b_vashya, bride_star_only)
        for g in groups(groom, g_vashya, groom_star_only)
    }
    return Ashtakoota(
        rules["version"],
        bool(rules["provisional"]),
        kootas,
        int(table["enough"]),
        int(table["good_from"]),
        possible_totals=tuple(sorted(possible)) if len(possible) > 1 else None,
    )


# ---------- Papa samya ----------


@dataclass(frozen=True)
class PapaPoint:
    planet: str
    point: str  # lagna, moon or venus
    house: int
    weight: float


@dataclass(frozen=True)
class PapaPerson:
    points: list[PapaPoint]

    @property
    def total(self) -> float:
        return sum(p.weight for p in self.points)


@dataclass(frozen=True)
class PapaSamya:
    bride: PapaPerson
    groom: PapaPerson
    at_most_times: float  # the groom's total over the bride's beyond which it is only partly

    @property
    def grade(self) -> Grade:
        bride, groom = self.bride.total, self.groom.total
        if bride > groom:
            return "attention"
        if bride > 0 and groom > bride * self.at_most_times:
            return "medium"
        return "good"


def _bases(chart: Chart) -> dict[str, int]:
    return {
        "lagna": chart.lagna.sign,
        "moon": chart.planets[Body.MOON].point.sign,
        "venus": chart.planets[Body.VENUS].point.sign,
    }


def papa_person(chart: Chart, version: str = DEFAULT_RULES) -> PapaPerson:
    rules = load_rules(version)["papa_samya"]
    bases = _bases(chart)
    found = []
    for planet, planet_weight in rules["planets"].items():
        sign = chart.planets[Body(planet)].point.sign
        for point, point_weight in rules["points"].items():
            house = count(bases[point], sign)
            if house in rules["houses"]:
                found.append(PapaPoint(planet, point, house, planet_weight * point_weight))
    return PapaPerson(found)


def papa_samya(bride: Chart, groom: Chart, version: str = DEFAULT_RULES) -> PapaSamya:
    rules = load_rules(version)["papa_samya"]
    return PapaSamya(
        papa_person(bride, version), papa_person(groom, version), float(rules["at_most_times"])
    )


# ---------- Naga (Rahu-Ketu) dosha ----------


@dataclass(frozen=True)
class NodePoint:
    node: str  # rahu or ketu
    point: str
    house: int


@dataclass(frozen=True)
class NagaCancel:
    id: str
    applies: bool


@dataclass(frozen=True)
class NagaPerson:
    points: list[NodePoint]
    cancellations: list[NagaCancel]

    @property
    def present(self) -> bool:
        return bool(self.points)

    @property
    def reduced(self) -> bool:
        return self.present and any(c.applies for c in self.cancellations)


Comparison = Literal["both", "neither", "bride_only", "groom_only"]


@dataclass(frozen=True)
class NagaPair:
    bride: NagaPerson
    groom: NagaPerson

    @property
    def comparison(self) -> Comparison:
        b, g = self.bride.present, self.groom.present
        if b and g:
            return "both"
        if not b and not g:
            return "neither"
        return "bride_only" if b else "groom_only"

    @property
    def grade(self) -> Grade:
        if self.comparison in ("both", "neither"):
            return "good"
        one = self.bride if self.comparison == "bride_only" else self.groom
        return "medium" if one.reduced else "attention"


def naga_person(chart: Chart, version: str = DEFAULT_RULES) -> NagaPerson:
    rules = load_rules(version)["naga"]
    bases = _bases(chart)
    points = []
    for node in ("rahu", "ketu"):
        sign = chart.planets[Body(node)].point.sign
        for point in rules["points"]:
            house = count(bases[point], sign)
            if house in rules["houses"]:
                points.append(NodePoint(node, point, house))
    jupiter = chart.planets[Body.JUPITER].point.sign
    rahu = chart.planets[Body.RAHU].point.sign
    ketu = chart.planets[Body.KETU].point.sign
    cancels = []
    for rule in rules["cancellations"]:
        if rule["id"] == "jupiter_aspects_node":
            applies = any(count(jupiter, node) in (1, 5, 7, 9) for node in (rahu, ketu))
        elif rule["id"] == "node_in_signs":
            applies = RASHI[rahu] in rule["signs"]
        elif rule["id"] == "ketu_in_signs":
            applies = RASHI[ketu] in rule["signs"]
        else:
            raise ValueError(f"unknown naga rule: {rule['id']}")
        cancels.append(NagaCancel(rule["id"], applies))
    return NagaPerson(points, cancels)


def naga_pair(bride: Chart, groom: Chart, version: str = DEFAULT_RULES) -> NagaPair:
    return NagaPair(naga_person(bride, version), naga_person(groom, version))


# ---------- lagna porondam and the navamsha ----------


@dataclass(frozen=True)
class SignPair:
    """Two signs, the second counted from the first both ways, and how their lords get on.

    `softened` when friendly lords (`softener`) raised the result one step; `by_count` is the
    grade from the two counts alone, before that, which the counts' sentence follows."""

    bride: str
    groom: str
    count: int
    back: int
    lords: Relation
    grade: Grade
    softener: Relation | None = None
    softened: bool = False
    by_count: Grade = "good"


RAISE: dict[str, Grade] = {"attention": "medium", "medium": "good", "good": "good"}


def sign_pair(
    bride: int,
    groom: int,
    table: dict[str, Any],
    version: str = DEFAULT_RULES,
    softener: Relation | None = None,
) -> SignPair:
    """`softener` is the relation that may raise the result: the lords of the two signs
    themselves when not given."""
    there, back = count(bride, groom), count(groom, bride)
    if _pair_in(there, back, table["attention"]):
        grade: Grade = "attention"
    elif _pair_in(there, back, table["medium"]):
        grade = "medium"
    else:
        grade = "good"
    lords = relation(RASHI_LORD[bride].value, RASHI_LORD[groom].value, version)
    by = softener if softener is not None else lords
    softened = (
        bool(table.get("friendly_lords_soften")) and grade != "good" and by in ("same", "friends")
    )
    return SignPair(
        RASHI[bride],
        RASHI[groom],
        there,
        back,
        lords,
        RAISE[grade] if softened else grade,
        softener,
        softened,
        grade,
    )


def lagna_porondam(bride: Chart, groom: Chart, version: str = DEFAULT_RULES) -> SignPair:
    return sign_pair(bride.lagna.sign, groom.lagna.sign, load_rules(version)["lagna"], version)


@dataclass(frozen=True)
class Navamsha:
    """One person's marriage facts in the navamsha (D9)."""

    lagna: str
    seventh: str
    seventh_lord: str
    seventh_lord_house: int  # the lord's house in the navamsha
    venus: str
    venus_house: int
    jupiter: str
    jupiter_house: int
    moon: str  # the Moon's navamsha sign
    moon_lord: str


def navamsha(chart: Chart) -> Navamsha:
    lagna = chart.lagna.navamsha_sign
    seventh = (lagna + 6) % 12
    lord = RASHI_LORD[seventh]
    planets = chart.planets
    return Navamsha(
        lagna=RASHI[lagna],
        seventh=RASHI[seventh],
        seventh_lord=lord.value,
        seventh_lord_house=planets[lord].navamsha_house,
        venus=RASHI[planets[Body.VENUS].point.navamsha_sign],
        venus_house=planets[Body.VENUS].navamsha_house,
        jupiter=RASHI[planets[Body.JUPITER].point.navamsha_sign],
        jupiter_house=planets[Body.JUPITER].navamsha_house,
        moon=RASHI[planets[Body.MOON].point.navamsha_sign],
        moon_lord=RASHI_LORD[planets[Body.MOON].point.navamsha_sign].value,
    )


def navamsha_pair(bride: Chart, groom: Chart, version: str = DEFAULT_RULES) -> SignPair:
    """The two navamsha lagnas, raised a step when the lords of the two Moons' navamsha signs
    are the same planet or friends."""
    table = load_rules(version)["navamsha"]
    moons = relation(navamsha(bride).moon_lord, navamsha(groom).moon_lord, version)
    return sign_pair(bride.lagna.navamsha_sign, groom.lagna.navamsha_sign, table, version, moons)


# ---------- the saptamsha (D7) ----------

DEGREES_PER_SAPTAMSHA = 30.0 / 7
_D7_STARTS = tuple(i * 360 / 84 for i in range(1, 84))


def saptamsha_sign(longitude: float, version: str = DEFAULT_RULES) -> int:
    """The D7 sign: seven parts of each sign, counted from the sign itself in an odd sign
    (Mesha, Mithuna...) and from the 7th sign in an even one."""
    if version == "marriage_v1":
        sign = int(longitude // 30) % 12
        part = min(int((longitude % 30) / DEGREES_PER_SAPTAMSHA), 6)
    else:
        # Compare against the once-rounded boundaries, as for D9. Dividing
        # inside a sign can round a boundary down into the previous seventh.
        sign, part = divmod(bisect_right(_D7_STARTS, normalize(longitude)), 7)
    start = sign if sign % 2 == 0 else (sign + 6) % 12
    return (start + part) % 12


@dataclass(frozen=True)
class Saptamsha:
    lagna: str
    lagna_lord: str
    jupiter: str  # Jupiter's D7 sign
    jupiter_house: int  # counted from the D7 lagna
    fifth: str  # the 5th from the D7 lagna
    fifth_lord: str


def saptamsha(chart: Chart, version: str = DEFAULT_RULES) -> Saptamsha:
    lagna = saptamsha_sign(chart.lagna.longitude, version)
    jupiter = saptamsha_sign(chart.planets[Body.JUPITER].point.longitude, version)
    fifth = (lagna + 4) % 12
    return Saptamsha(
        lagna=RASHI[lagna],
        lagna_lord=RASHI_LORD[lagna].value,
        jupiter=RASHI[jupiter],
        jupiter_house=count(lagna, jupiter),
        fifth=RASHI[fifth],
        fifth_lord=RASHI_LORD[fifth].value,
    )


# ---------- houses of the birth chart ----------


@dataclass(frozen=True)
class House:
    house: int
    sign: str
    lord: str
    lord_house: int
    planets: list[str]


def house(chart: Chart, number: int) -> House:
    sign = (chart.lagna.sign + number - 1) % 12
    lord = RASHI_LORD[sign]
    return House(
        house=number,
        sign=RASHI[sign],
        lord=lord.value,
        lord_house=chart.planets[lord].house,
        planets=[body.value for body, placed in chart.planets.items() if placed.house == number],
    )


def houses(chart: Chart, numbers: tuple[int, ...]) -> list[House]:
    return [house(chart, n) for n in numbers]
