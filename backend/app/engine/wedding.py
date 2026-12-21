"""Wedding nakath finder: good dates and times for the engagement, the poruwa and the homecoming.

A paid feature (docs/07), open to everyone for now. The access check is in app/api/wedding.py.

For each day in the search range, the day is first dropped when it cannot pass (an avoided
weekday, no usable nakatha in daylight, Venus or Jupiter combust). The daylight of the days
left is scanned in steps; a moment passes when every rule holds for both people. Steps that
pass with the same displayed sky details make a window, whose edges are then found to
the minute. Each day gives at most one window per ceremony: the best one.

The rules are in rules/wedding_si_v2.yaml and are provisional (docs/11).
"""

import zoneinfo
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from app.engine.ephemeris import BodyPosition, Ephemeris, julian_day
from app.engine.panchanga import (
    WEEKDAYS,
    YOGA_KEYS,
    Place,
    karana_index,
    karana_key,
    nakatha_index,
    rahu_kalaya,
    thithi_index,
    yoga_index,
)
from app.engine.skycurve import sun_moon
from app.engine.zodiac import NAKSHATRA, Body, pada, sign_index, whole_sign_house
from app.engine.zodiac import RASHI as RASHI_NAMES

RULES_DIR = Path(__file__).resolve().parents[1] / "data" / "rules"
DEFAULT_RULES = "wedding_si_v2"
CEREMONIES = ("engagement", "poruwa", "homecoming")
TARA_NAMES = (
    "janma", "sampat", "vipat", "kshema", "pratyari", "sadhaka", "naidhana", "mitra",
    "parama_mitra",
)  # fmt: skip


@lru_cache
def load_rules(version: str = DEFAULT_RULES) -> dict[str, Any]:
    with (RULES_DIR / f"{version}.yaml").open(encoding="utf-8") as handle:
        rules: dict[str, Any] = yaml.safe_load(handle)
    return rules


@dataclass(frozen=True)
class Person:
    """What the rules need from a person: the birth star (0 to 26) and Moon sign (0 to 11)."""

    star: int
    moon_sign: int


def tara(birth_star: int, day_star: int) -> int:
    """1 to 9: the day's star counted from the birth star, in nines."""
    return (day_star - birth_star) % 27 % 9 + 1


@dataclass(frozen=True)
class Moment:
    """Everything the rules look at, at one moment."""

    thithi: int  # 1 to 30
    nakatha: str
    pada: int
    karana: str
    yoga: str
    moon_sign: int
    lagna: int


@dataclass(frozen=True)
class Suggestion:
    ceremony: str
    day: date
    start: datetime  # UTC, to the minute
    end: datetime
    weekday: str
    thithi: int
    nakatha: str
    pada: int
    karana: str
    yoga: str
    lagna: int
    moon_sign: int
    taras: tuple[int, int]  # bride, groom
    moon_houses: tuple[int, int]  # the Moon's sign counted from each person's Moon sign
    rahu_kalaya: tuple[datetime, datetime] | None
    seventh_house_free: bool  # checked for this ceremony
    cautions: tuple[str, ...]  # weaker points, by code
    score: float


@dataclass(frozen=True)
class _Conditions:
    malefic_signs: frozenset[int]
    combust: bool


@dataclass(frozen=True)
class _Day:
    day: date
    weekday: str
    sunrise: datetime
    sunset: datetime
    rahu: tuple[datetime, datetime]
    conditions: Callable[[datetime], _Conditions]


def moment_at(ephemeris: Ephemeris, when: datetime, place: Place, *, scan: bool = False) -> Moment:
    jd = julian_day(when)
    sun, moon = sun_moon(ephemeris, jd) if scan else ephemeris.sun_moon(jd)
    return Moment(
        thithi=thithi_index(sun, moon) + 1,
        nakatha=NAKSHATRA[nakatha_index(moon)],
        pada=pada(moon),
        karana=karana_key(karana_index(sun, moon)),
        yoga=YOGA_KEYS[yoga_index(sun, moon)],
        moon_sign=sign_index(moon),
        lagna=sign_index(ephemeris.ascendant(jd, place.latitude, place.longitude)),
    )


def _combust(ephemeris: Ephemeris, when: datetime) -> bool:
    return _combust_from(ephemeris.positions(julian_day(when)))


def _combust_from(positions: dict[Body, BodyPosition]) -> bool:
    orbs = load_rules()["common"]["combust_degrees"]
    sun = positions[Body.SUN].longitude

    def distance(body: Body) -> float:
        gap = abs(positions[body].longitude - sun) % 360
        return min(gap, 360 - gap)

    venus = positions[Body.VENUS]
    venus_orb = float(orbs["venus_retrograde"] if venus.speed < 0 else orbs["venus"])
    return distance(Body.VENUS) < venus_orb or distance(Body.JUPITER) < float(orbs["jupiter"])


def _sun_event(ephemeris: Ephemeris, when: datetime, place: Place, rise: bool) -> datetime | None:
    method = ephemeris.sunrise if rise else ephemeris.sunset
    jd = method(julian_day(when), place.latitude, place.longitude)
    if jd is None:
        return None
    from app.engine.panchanga import _exact, _floor  # the panchanga's minute rules

    return _floor(_exact(jd))


def _day(ephemeris: Ephemeris, day: date, place: Place) -> _Day | None:
    """The day's daylight, Rahu kalaya and where the malefics are, or None near the poles."""
    zone = zoneinfo.ZoneInfo(place.timezone)
    midnight = datetime.combine(day, time(0, 0), tzinfo=zone)
    sunrise = _sun_event(ephemeris, midnight, place, rise=True)
    # No sunrise on this date: near the poles, or a date the place's clocks skipped.
    if sunrise is None or sunrise.astimezone(zone).date() != day:
        return None
    sunset = _sun_event(ephemeris, sunrise, place, rise=False)
    if sunset is None:
        return None
    weekday = WEEKDAYS[day.weekday()]
    # The day plan can start before sunrise or run into the evening. Cache the
    # slow planets within this search only. In an hour containing an ingress
    # or a combustion boundary, test the actual minute instead of using noon.
    bodies = [Body(name) for name in load_rules()["malefics"]]

    @lru_cache(maxsize=128)
    def at(when: datetime) -> _Conditions:
        positions = ephemeris.positions(julian_day(when))
        signs = frozenset(sign_index(positions[b].longitude) for b in bodies)
        return _Conditions(signs, _combust_from(positions))

    def conditions(when: datetime) -> _Conditions:
        hour = when.replace(minute=0, second=0, microsecond=0)
        start = at(hour)
        if start == at(hour + timedelta(hours=1)):
            return start
        return at(when)

    return _Day(day, weekday, sunrise, sunset, rahu_kalaya(sunrise, sunset, weekday), conditions)


def _check(
    ceremony: str, moment: Moment, when: datetime, day: _Day, bride: Person, groom: Person
) -> tuple[str, ...] | None:
    """None when the moment fails a rule; otherwise its weaker points (cautions)."""
    rules = load_rules()
    common, own = rules["common"], rules["ceremonies"][ceremony]
    if moment.nakatha not in own["nakatha"]:
        return None
    if moment.pada in own["avoid_padas"].get(moment.nakatha, []):
        return None
    if moment.thithi in common["avoid_thithi"] or moment.karana in common["avoid_karana"]:
        return None
    if common["avoid_rahu_kalaya"] and day.rahu[0] <= when < day.rahu[1]:
        return None
    star = NAKSHATRA.index(moment.nakatha)
    for person in (bride, groom):
        if tara(person.star, star) in common["avoid_tara"]:
            return None
        if whole_sign_house(moment.moon_sign, person.moon_sign) in common["avoid_moon_house"]:
            return None
    sky = day.conditions(when)
    if sky.combust:
        return None
    if own["seventh_house_free"] and (moment.lagna + 6) % 12 in sky.malefic_signs:
        return None
    cautions = []
    if day.weekday in own["weak_weekday"]:
        cautions.append("weekday_weak")
    if moment.thithi in common["weak_thithi"]:
        cautions.append("thithi_weak")
    if moment.yoga in common["weak_yoga"]:
        cautions.append("yoga_weak")
    if any(tara(p.star, star) in common["weak_tara"] for p in (bride, groom)):
        cautions.append("tara_janma")
    if own["prefer_bright_half"] and moment.thithi > 15:
        cautions.append("dark_half")
    return tuple(cautions)


def _key(moment: Moment, cautions: tuple[str, ...]) -> tuple[object, ...]:
    """Steps with the same key belong to one window."""
    return (moment, cautions)


def _edge(
    ephemeris: Ephemeris,
    place: Place,
    ceremony: str,
    day: _Day,
    people: tuple[Person, Person],
    key: tuple[object, ...],
    inside: datetime,
    outside: datetime,
) -> datetime:
    """The first (or last) whole minute inside the window, between a step in and one out."""

    def holds(when: datetime) -> bool:
        moment = moment_at(ephemeris, when, place)
        cautions = _check(ceremony, moment, when, day, *people)
        return cautions is not None and _key(moment, cautions) == key

    while abs(outside - inside) > timedelta(minutes=1):
        middle = inside + (outside - inside) / 2
        middle = middle.replace(second=0, microsecond=0)
        if middle in (inside, outside):
            break
        if holds(middle):
            inside = middle
        else:
            outside = middle
    return inside


def _best_window(
    ephemeris: Ephemeris,
    place: Place,
    ceremony: str,
    day: _Day,
    bride: Person,
    groom: Person,
    steps: list[tuple[datetime, Moment]],
) -> Suggestion | None:
    rules = load_rules()
    windows: list[tuple[int, int, tuple[object, ...], tuple[str, ...]]] = []
    run: tuple[int, tuple[object, ...], tuple[str, ...]] | None = None
    for index, (when, moment) in enumerate(steps):
        cautions = _check(ceremony, moment, when, day, bride, groom)
        key = None if cautions is None else _key(moment, cautions)
        if run is not None and key != run[1]:
            windows.append((run[0], index - 1, run[1], run[2]))
            run = None
        if key is not None and cautions is not None and run is None:
            run = (index, key, cautions)
    if run is not None:
        windows.append((run[0], len(steps) - 1, run[1], run[2]))

    best: Suggestion | None = None
    for first, last, key, cautions in windows:
        start, end = steps[first][0], steps[last][0]
        if first > 0:
            start = _edge(
                ephemeris, place, ceremony, day, (bride, groom), key, start, steps[first - 1][0]
            )
        outside = steps[last + 1][0] if last < len(steps) - 1 else day.sunset
        end = _edge(ephemeris, place, ceremony, day, (bride, groom), key, end, outside)
        end = min(
            end + timedelta(minutes=1), day.sunset
        )  # the window runs to the end of its last minute
        minutes = (end - start).total_seconds() / 60
        if minutes < rules["min_window_minutes"]:
            continue
        moment = steps[first][1]
        star = NAKSHATRA.index(moment.nakatha)
        score = 10 - 2 * len(cautions) + min(minutes, 120) / 60
        candidate = Suggestion(
            ceremony=ceremony,
            day=day.day,
            start=start,
            end=end,
            weekday=day.weekday,
            thithi=moment.thithi,
            nakatha=moment.nakatha,
            pada=moment.pada,
            karana=moment.karana,
            yoga=moment.yoga,
            lagna=moment.lagna,
            moon_sign=moment.moon_sign,
            taras=(tara(bride.star, star), tara(groom.star, star)),
            moon_houses=(
                whole_sign_house(moment.moon_sign, bride.moon_sign),
                whole_sign_house(moment.moon_sign, groom.moon_sign),
            ),
            rahu_kalaya=day.rahu,
            seventh_house_free=bool(rules["ceremonies"][ceremony]["seventh_house_free"]),
            cautions=cautions,
            score=score,
        )
        if best is None or candidate.score > best.score:
            best = candidate
    return best


def _may_pass(ephemeris: Ephemeris, day: _Day, ceremonies: tuple[str, ...]) -> tuple[str, ...]:
    """The ceremonies this day could pass, by cheap checks, before the step by step scan."""
    rules = load_rules()["ceremonies"]
    open_ = [c for c in ceremonies if day.weekday not in rules[c]["avoid_weekday"]]
    if not open_:
        return ()
    stars = set()
    for when in (day.sunrise, day.sunrise + (day.sunset - day.sunrise) / 2, day.sunset):
        _, moon = ephemeris.sun_moon(julian_day(when))
        stars.add(NAKSHATRA[nakatha_index(moon)])
    open_ = [c for c in open_ if stars & set(rules[c]["nakatha"])]
    if not open_ or (day.conditions(day.sunrise).combust and day.conditions(day.sunset).combust):
        return ()
    return tuple(open_)


def find_dates(
    ephemeris: Ephemeris,
    place: Place,
    first: date,
    days: int,
    ceremonies: tuple[str, ...],
    bride: Person,
    groom: Person,
) -> dict[str, list[Suggestion]]:
    """The best dates and times for each ceremony, from `first` for `days` days."""
    rules = load_rules()
    if days > 31 * max(rules["search_months"]):
        raise ValueError("search range too long")
    step = timedelta(minutes=int(rules["step_minutes"]))
    found: dict[str, list[Suggestion]] = {c: [] for c in ceremonies}
    for offset in range(days):
        day = _day(ephemeris, first + timedelta(days=offset), place)
        if day is None:
            continue
        chosen = _may_pass(ephemeris, day, ceremonies)
        if not chosen:
            continue
        steps = []
        when = day.sunrise
        while when < day.sunset:
            steps.append((when, moment_at(ephemeris, when, place, scan=True)))
            when += step
        for ceremony in chosen:
            best = _best_window(ephemeris, place, ceremony, day, bride, groom, steps)
            if best is not None:
                found[ceremony].append(best)
    return {ceremony: _spread(found[ceremony]) for ceremony in ceremonies}


def _spread(candidates: list[Suggestion]) -> list[Suggestion]:
    """The best day in each week, then the best of those, in date order."""
    weekly: dict[tuple[int, int], Suggestion] = {}
    for suggestion in candidates:
        week = suggestion.day.isocalendar()[:2]
        kept = weekly.get(week)
        if kept is None or suggestion.score > kept.score:
            weekly[week] = suggestion
    count = int(load_rules()["suggestions"])
    best = sorted(weekly.values(), key=lambda s: (-s.score, s.day))[:count]
    return sorted(best, key=lambda s: s.day)


def to_utc(day: date, zone: str) -> datetime:
    return datetime.combine(day, time(0, 0), tzinfo=zoneinfo.ZoneInfo(zone)).astimezone(UTC)


# ---------- the other times of the poruwa day (docs/25) ----------


@dataclass(frozen=True)
class DayTime:
    """One timed event of the wedding day: its window and the rising sign through it."""

    event: str
    start: datetime
    end: datetime
    lagna: int
    lagna_houses: tuple[int, int]  # the rising sign counted from each person's Moon sign


def _day_time_ok(
    rules: dict[str, Any],
    when: datetime,
    lagna: int,
    day: _Day,
    bride: Person,
    groom: Person,
) -> bool:
    if rules["avoid_rahu_kalaya"] and day.rahu[0] <= when < day.rahu[1]:
        return False
    for person in (bride, groom):
        if whole_sign_house(lagna, person.moon_sign) in rules["avoid_lagna_house"]:
            return False
    malefics = day.conditions(when).malefic_signs
    return not any((lagna + h - 1) % 12 in malefics for h in rules["malefic_free_houses"])


def _lagna_at(ephemeris: Ephemeris, when: datetime, place: Place) -> int:
    return sign_index(ephemeris.ascendant(julian_day(when), place.latitude, place.longitude))


def day_plan(
    ephemeris: Ephemeris,
    place: Place,
    poruwa_start: datetime,
    poruwa_end: datetime,
    bride: Person,
    groom: Person,
) -> list[DayTime]:
    """The dressing, leaving home, stepping down, departure and arrival times around the
    poruwa window. The ring exchange is in the poruwa window itself. An event with no good
    window in its range is left out, and the page says so; so is an event that must follow
    one that was left out (arrival without a departure)."""
    rules = load_rules()["day_plan"]
    zone = zoneinfo.ZoneInfo(place.timezone)
    days: dict[date, _Day | None] = {}

    def day_of(moment: datetime) -> _Day | None:
        """Rahu kalaya and the malefics of the moment's own local date, as a search can run
        past midnight."""
        local = moment.astimezone(zone).date()
        if local not in days:
            days[local] = _day(ephemeris, local, place)
        return days[local]

    if day_of(poruwa_start) is None:
        return []
    step = timedelta(minutes=int(rules["step_minutes"]))
    shortest = timedelta(minutes=int(rules["min_minutes"]))
    found: dict[str, DayTime] = {}
    for event, spec in rules["events"].items():
        anchor = poruwa_start if spec["anchor"] == "start" else poruwa_end
        first = anchor + timedelta(minutes=int(spec["from"]))
        last = anchor + timedelta(minutes=int(spec["to"]))
        if "after_event" in spec:
            before = found.get(spec["after_event"])
            if before is None:
                continue
            # From the end of the earlier window: a departure may be taken at any time in it.
            first = max(first, before.end + timedelta(minutes=int(spec["gap"])))
        windows: list[tuple[datetime, datetime, int]] = []
        run: tuple[datetime, int] | None = None
        when = first
        while when <= last:
            lagna = _lagna_at(ephemeris, when, place)
            day = day_of(when)
            good = day is not None and _day_time_ok(rules, when, lagna, day, bride, groom)
            if run and (not good or lagna != run[1]):
                windows.append((run[0], when, run[1]))
                run = None
            if good and run is None:
                run = (when, lagna)
            when += step
        if run:
            windows.append((run[0], min(when, last), run[1]))
        least = timedelta(minutes=int(spec["min_minutes"])) if "min_minutes" in spec else shortest
        windows = [w for w in windows if w[1] - w[0] >= least]
        if not windows:
            continue
        preferred = [w for w in windows if RASHI_NAMES[w[2]] in spec.get("prefer_signs", [])]
        windows = preferred or windows
        start, end, lagna = windows[-1] if spec["prefer"] == "latest" else windows[0]
        found[event] = DayTime(
            event,
            start.replace(second=0, microsecond=0),
            end.replace(second=0, microsecond=0),
            lagna,
            (whole_sign_house(lagna, bride.moon_sign), whole_sign_house(lagna, groom.moon_sign)),
        )
    return list(found.values())
