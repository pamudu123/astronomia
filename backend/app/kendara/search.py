"""From a kendara drawn on paper back to the births that fit it.

Two passes:

1. Days, from the planet table. A day is kept when every planet, between 00:00 UTC that day and
   the next, passes through its sign (widened by the edge margin). Fast: no ephemeris calls.
2. Whole minutes, from the ephemeris. First check the lagna at the birth place. Only for a
   possible rising sign do we need to check each planet and any navamsha boxes. The returned
   windows include the first matching minute and exclude the first non-matching one.

A window where everything sits inside its sign is "exact". A window where one or more planets
only fit within the edge margin is "near", and names them: older horoscopes may use another
ayanamsa or the true node (docs/13-old-horoscopes.md).
"""

import time
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from itertools import groupby
from pathlib import Path
from typing import Any, Literal

import yaml

from app.engine.ephemeris import Ephemeris, julian_day
from app.engine.skycurve import sun_moon
from app.engine.zodiac import (
    Body,
    nakshatra_index,
    navamsha_sign_index,
    normalize,
    pada,
    sign_index,
)
from app.kendara.table import PlanetTable

RULES_DIR = Path(__file__).resolve().parents[1] / "data" / "rules"
RULE_SET = "kendara_v2"

# The search order for pass 1: the slow planets rule out most days first.
_DAY_ORDER = (
    Body.SATURN,
    Body.RAHU,
    Body.KETU,
    Body.JUPITER,
    Body.MARS,
    Body.SUN,
    Body.VENUS,
    Body.MERCURY,
    Body.MOON,
)

Grade = Literal["exact", "near"]
EXACT, NEAR, OUT = 0, 1, 2


@lru_cache
def load_rules(version: str = RULE_SET) -> dict[str, Any]:
    with (RULES_DIR / f"{version}.yaml").open(encoding="utf-8") as handle:
        rules: dict[str, Any] = yaml.safe_load(handle)
    return rules


@dataclass(frozen=True)
class Drawing:
    """One kendara: the lagna sign and each planet's sign (0 = Mesha). Planets left out are
    not checked."""

    lagna: int
    planets: dict[Body, int]


@dataclass(frozen=True)
class Query:
    rashi: Drawing
    navamsha: Drawing | None = None
    latitude: float = 6.9271  # Colombo
    longitude: float = 79.8612
    timezone: str = "Asia/Colombo"
    start: datetime = datetime(1900, 1, 1, tzinfo=UTC)
    end: datetime = field(default_factory=lambda: datetime.now(UTC))
    nakshatra: int | None = None  # keep only the part of a window with this birth star


@dataclass(frozen=True)
class StarSpan:
    nakshatra: int
    pada: int
    start: datetime
    end: datetime


@dataclass(frozen=True)
class Match:
    start: datetime  # UTC
    end: datetime
    grade: Grade
    near: tuple[Body | Literal["lagna"], ...]  # what only fits within the margin
    stars: tuple[StarSpan, ...]


@dataclass(frozen=True)
class Result:
    matches: list[Match]
    cut_off: bool  # more matches exist than were returned, or the time limit was reached
    candidate_days: int
    stopped_at: datetime | None = None  # UTC: how far it got, when the time limit stopped it


class ImpossibleChart(ValueError):
    """The drawing cannot happen in the sky. `problems` holds a code for each reason."""

    def __init__(self, problems: list[str]) -> None:
        super().__init__(", ".join(problems))
        self.problems = problems


def _sign_distance(a: int, b: int) -> int:
    difference = (a - b) % 12
    return min(difference, 12 - difference)


def check_drawing(drawing: Drawing) -> list[str]:
    """Codes for anything the sky cannot show. Empty when the drawing is possible."""
    planets = drawing.planets
    sun = planets.get(Body.SUN)
    problems = []
    if (
        Body.RAHU in planets
        and Body.KETU in planets
        and (planets[Body.RAHU] - planets[Body.KETU]) % 12 != 6
    ):
        problems.append("nodes_not_opposite")
    # Mercury is never more than 28 degrees from the Sun, and Venus never more than 47.
    if (
        sun is not None
        and Body.MERCURY in planets
        and _sign_distance(sun, planets[Body.MERCURY]) > 1
    ):
        problems.append("mercury_far_from_sun")
    if sun is not None and Body.VENUS in planets and _sign_distance(sun, planets[Body.VENUS]) > 2:
        problems.append("venus_far_from_sun")
    return problems


# ---------- pass 1: days ----------


def _arc_meets(start: float, step: float, low: float, width: float) -> bool:
    """Whether the arc from `start` moving `step` degrees meets the range [low, low + width]."""
    offset = (start - low) % 360.0
    a, b = sorted((offset, offset + step))
    return any(a <= width + shift and b >= shift for shift in (-360.0, 0.0, 360.0))


def candidate_days(table: PlanetTable, query: Query, margin: float) -> list[int]:
    """Day numbers where every planet could be in its sign at some moment of the day."""
    first = max(0, table.day_number(query.start.astimezone(UTC).date()) - 1)
    last = min(table.days - 2, table.day_number(query.end.astimezone(UTC).date()) + 1)
    checks = [
        (table.longitudes[body], sign * 30.0 - margin, 30.0 + 2 * margin)
        for body in _DAY_ORDER
        if (sign := query.rashi.planets.get(body)) is not None
    ]
    days = []
    for day in range(first, last + 1):
        for column, low, width in checks:
            now, after = column[day] / 100, column[day + 1] / 100
            step = (after - now + 180.0) % 360.0 - 180.0
            if not _arc_meets(now, step, low, width):
                break
        else:
            days.append(day)
    return days


def _runs(days: list[int]) -> list[tuple[int, int]]:
    """Consecutive days joined: (first day, last day)."""
    runs: list[tuple[int, int]] = []
    for day in days:
        if runs and day == runs[-1][1] + 1:
            runs[-1] = (runs[-1][0], day)
        else:
            runs.append((day, day))
    return runs


# ---------- pass 2: minutes ----------


def _status(longitude: float, target: int, margin: float, part: Callable[[float], int]) -> int:
    """EXACT when the point is in the target box, NEAR when it is within the margin of it."""
    if part(longitude) == target:
        return EXACT
    if (
        part(normalize(longitude - margin)) == target
        or part(normalize(longitude + margin)) == target
    ):
        return NEAR
    return OUT


@dataclass(frozen=True)
class _Moment:
    worst: int  # the worst status of anything checked
    near: tuple[Body | Literal["lagna"], ...]
    moon: float


_OUT = _Moment(OUT, (), 0.0)
_MINUTE = timedelta(minutes=1)


def _moment(ephemeris: Ephemeris, query: Query, at: datetime, rules: dict[str, Any]) -> _Moment:
    jd = julian_day(at)
    ascendant = ephemeris.ascendant(jd, query.latitude, query.longitude)
    margin, navamsha_margin = rules["sign_margin"], rules["navamsha_margin"]
    statuses: list[tuple[Body | Literal["lagna"], int]] = [
        ("lagna", _status(ascendant, query.rashi.lagna, margin, sign_index))
    ]
    navamsha = query.navamsha
    if navamsha is not None:
        statuses.append(
            ("lagna", _status(ascendant, navamsha.lagna, navamsha_margin, navamsha_sign_index))
        )
    if any(status == OUT for _, status in statuses):
        return _OUT

    # A sketch with only the Sun or Moon can cover a great many days. Use the
    # same daily curves as the calendar. The star comes from this same minute.
    needed = set(query.rashi.planets)
    if navamsha:
        needed.update(navamsha.planets)
    if needed <= {Body.SUN, Body.MOON}:
        sun, moon = sun_moon(ephemeris, jd)
        angles = {Body.SUN: sun, Body.MOON: moon}
    else:
        positions = ephemeris.positions(jd)
        angles = {body: value.longitude for body, value in positions.items()}
    for body, sign in query.rashi.planets.items():
        statuses.append((body, _status(angles[body], sign, margin, sign_index)))
    if navamsha is not None:
        for body, sign in navamsha.planets.items():
            statuses.append(
                (body, _status(angles[body], sign, navamsha_margin, navamsha_sign_index))
            )
    worst = max(status for _, status in statuses)
    near = tuple(dict.fromkeys(name for name, status in statuses if status == NEAR))
    return _Moment(worst, near, angles[Body.MOON])


_Sample = tuple[datetime, _Moment]


def _star(sample: _Sample) -> tuple[int, int]:
    moon = sample[1].moon
    return nakshatra_index(moon), pada(moon)


def _windows(stretch: list[_Sample], star: int | None, upper: datetime) -> list[Match]:
    """Prefer exact runs within a stretch. A wholly near stretch gets its own result."""
    exact = any(moment.worst == EXACT for _, moment in stretch)
    windows = []
    for status, group in groupby(stretch, key=lambda s: s[1].worst):
        if exact and status != EXACT:
            continue
        samples = list(group)
        spans = []
        for (nakshatra, quarter), portion in groupby(samples, key=_star):
            if star is not None and star != nakshatra:
                continue
            minutes = list(portion)
            start = minutes[0][0]
            end = min(minutes[-1][0] + _MINUTE, upper)
            spans.append(StarSpan(nakshatra, quarter, start, end))
        if not spans:
            continue
        start, end = spans[0].start, spans[-1].end
        middle = (start - samples[0][0] + (end - start) / 2) // _MINUTE
        near = samples[middle][1].near
        windows.append(Match(start, end, "exact" if exact else "near", near, tuple(spans)))
    return windows


def search(
    ephemeris: Ephemeris,
    table: PlanetTable,
    query: Query,
    rules: dict[str, Any] | None = None,
) -> Result:
    """Every window from query.start to query.end where the drawing fits, oldest first."""
    rules = rules or load_rules()
    problems = check_drawing(query.rashi)
    if problems:
        raise ImpossibleChart(problems)
    deadline = time.monotonic() + rules["time_limit_seconds"]
    limit = rules["max_matches"]
    days = candidate_days(table, query, rules["sign_margin"])
    matches: list[Match] = []
    for first, last in _runs(days):
        lower = max(table.day_start(first), query.start)
        upper = min(table.day_start(last + 1), query.end)
        at = lower.replace(second=0, microsecond=0)
        if at < lower:
            at += _MINUTE
        stretch: list[_Sample] = []
        # A partial drawing can produce a single run spanning the entire table.
        # Check the time inside it. Only finished, star-filtered windows count.
        next_check = at
        while at < upper:
            if at >= next_check:
                if time.monotonic() > deadline:
                    reached = stretch[0][0] if stretch else at
                    return Result(matches, True, len(days), reached)
                next_check = at + timedelta(hours=2)
            moment = _moment(ephemeris, query, at, rules)
            if moment.worst <= NEAR:
                stretch.append((at, moment))
            if stretch and (moment.worst == OUT or at + _MINUTE >= upper):
                matches.extend(_windows(stretch, query.nakshatra, upper))
                if len(matches) > limit:
                    return Result(matches[:limit], True, len(days), None)
                stretch = []
            at += _MINUTE
    return Result(matches, False, len(days), None)
