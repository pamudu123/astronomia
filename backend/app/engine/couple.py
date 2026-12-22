"""The years ahead for a couple: each person's Saturn periods and dasha periods, side by side.

Facts only: dates, planets and houses. How to read them is for the astrologer, so nothing
here judges a period as good or bad.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime
from functools import lru_cache
from itertools import pairwise
from typing import Literal

from app.engine.dasha import Period, vimshottari
from app.engine.ephemeris import Ephemeris
from app.engine.transits import sign_changes, signs_at
from app.engine.zodiac import Body, whole_sign_house

RULE_SET = "couple_v2"
# The selection of Saturn houses reflect Sidera's editorial choices, pending review.
PROVISIONAL = True

YEARS = 10

SaturnKind = Literal["erashtaka", "ashtama"]
# Saturn's house counted from the Moon sign. 12, 1 and 2 together are the seven and a half
# years called Erashtaka (Sade Sati); the 8th is shown apart.
KIND_OF_HOUSE: dict[int, SaturnKind] = {
    12: "erashtaka",
    1: "erashtaka",
    2: "erashtaka",
    8: "ashtama",
}


@dataclass(frozen=True)
class Stay:
    """Saturn in one sign, for the part of that stay inside the window."""

    sign: int
    start: datetime
    end: datetime


@dataclass(frozen=True)
class Span:
    start: datetime
    end: datetime
    from_before: bool = False  # already running when the window opens
    continues: bool = False  # still running when the window closes


@dataclass(frozen=True)
class SaturnPeriod(Span):
    kind: SaturnKind = "erashtaka"


def window(day: date, years: int = YEARS) -> tuple[datetime, datetime]:
    """From the start of this day (UTC) to the same date some years on."""
    start = datetime(day.year, day.month, day.day, tzinfo=UTC)
    try:
        end = start.replace(year=start.year + years)
    except ValueError:  # 29 February
        end = start.replace(year=start.year + years, day=28)
    return start, end


@lru_cache(maxsize=16)
def stays(ephemeris: Ephemeris, body: Body, day: date, years: int = YEARS) -> tuple[Stay, ...]:
    """A slow planet's signs over the window, in order. The same for everyone, so it is kept."""
    start, end = window(day, years)
    found: list[Stay] = []
    sign, since = signs_at(ephemeris, start)[body], start
    for change in sign_changes(ephemeris, start, end, bodies=(body,)):
        if since < change.moment:
            found.append(Stay(sign, since, change.moment))
        sign, since = change.to_sign, change.moment
    found.append(Stay(sign, since, end))
    return tuple(found)


def saturn_stays(ephemeris: Ephemeris, day: date, years: int = YEARS) -> tuple[Stay, ...]:
    """Saturn's signs over the window, in order."""
    return stays(ephemeris, Body.SATURN, day, years)


def saturn_periods(stays: tuple[Stay, ...], moon_sign: int) -> list[SaturnPeriod]:
    """The stretches of the window where Saturn is in a counted house from this Moon sign.

    Stays that follow one another with the same kind are one period, so Erashtaka runs
    through the 12th, 1st and 2nd without a break.
    """
    if not stays:
        return []
    opens, closes = stays[0].start, stays[-1].end
    periods: list[SaturnPeriod] = []
    for stay in stays:
        kind = KIND_OF_HOUSE.get(whole_sign_house(stay.sign, moon_sign))
        if kind is None:
            continue
        last = periods[-1] if periods else None
        if last and last.kind == kind and last.end == stay.start:
            periods[-1] = SaturnPeriod(last.start, stay.end, last.from_before, kind=kind)
        else:
            periods.append(SaturnPeriod(stay.start, stay.end, stay.start == opens, kind=kind))
    return [
        SaturnPeriod(p.start, p.end, p.from_before, p.end == closes, kind=p.kind) for p in periods
    ]


def overlaps(first: list[SaturnPeriod], second: list[SaturnPeriod]) -> list[Span]:
    """Where a period of one person and a period of the other run at the same time."""
    found: list[Span] = []
    for a in first:
        for b in second:
            start, end = max(a.start, b.start), min(a.end, b.end)
            if start < end:
                found.append(
                    Span(
                        start,
                        end,
                        from_before=a.from_before and b.from_before,
                        continues=a.continues and b.continues,
                    )
                )
    found.sort(key=lambda span: span.start)
    merged: list[Span] = []
    for span in found:
        last = merged[-1] if merged else None
        if last and span.start <= last.end:
            merged[-1] = Span(
                last.start,
                max(last.end, span.end),
                last.from_before,
                last.continues or span.continues,
            )
        else:
            merged.append(span)
    return merged


def dasha_periods(
    moon_longitude: float, birth: datetime, start: datetime, end: datetime
) -> list[Period]:
    """The main dasha periods that touch the window, each with its sub periods that do.

    Dates are the true ones: a period that began before the window keeps its real start.
    """
    timeline = vimshottari(moon_longitude, birth, levels=2)
    return [
        Period(
            main.lord,
            main.start,
            main.end,
            tuple(sub for sub in main.children if sub.start < end and sub.end > start),
        )
        for main in timeline.periods
        if main.start < end and main.end > start
    ]


# ---------- dasha sandhi and the good years to marry (docs/25) ----------


@dataclass(frozen=True)
class Sandhi:
    """Both people's main dasha changing close together: the change dates and the lords."""

    bride_change: datetime
    groom_change: datetime
    bride_from: Body
    bride_to: Body
    groom_from: Body
    groom_to: Body
    strong: bool = True  # within the shorter gap; otherwise the milder tier

    @property
    def gap_days(self) -> int:
        return _gap_days(self.bride_change, self.groom_change)


def _gap_days(a: datetime, b: datetime) -> int:
    """Whole days elapsed between two moments, the same whichever comes first. The absolute
    difference is taken before the days, as `.days` floors a negative difference."""
    return abs(a - b).days


def _changes(
    mains: list[Period], start: datetime, end: datetime
) -> list[tuple[datetime, Body, Body]]:
    """Each change of main dasha inside the window: when, from which lord, to which."""
    return [
        (later.start, earlier.lord, later.lord)
        for earlier, later in pairwise(mains)
        if start <= later.start < end
    ]


def sandhi(
    bride: list[Period],
    groom: list[Period],
    start: datetime,
    end: datetime,
    days: int,
    mild_days: int | None = None,
) -> list[Sandhi]:
    """Where the two main dasha changes fall within `days` of each other in the window, or
    within `mild_days` (the milder tier) when given."""
    found = []
    widest = max(days, mild_days or 0)
    for b_when, b_from, b_to in _changes(bride, start, end):
        for g_when, g_from, g_to in _changes(groom, start, end):
            gap = _gap_days(b_when, g_when)
            if gap <= widest:
                found.append(Sandhi(b_when, g_when, b_from, b_to, g_from, g_to, strong=gap <= days))
    return sorted(found, key=lambda s: min(s.bride_change, s.groom_change))


def _clip(
    spans: list[tuple[datetime, datetime]], start: datetime, end: datetime
) -> list[tuple[datetime, datetime]]:
    return [(max(a, start), min(b, end)) for a, b in spans if a < end and b > start]


def _intersect(
    first: list[tuple[datetime, datetime]], second: list[tuple[datetime, datetime]]
) -> list[tuple[datetime, datetime]]:
    found = []
    for a_start, a_end in first:
        for b_start, b_end in second:
            start, end = max(a_start, b_start), min(a_end, b_end)
            if start < end:
                found.append((start, end))
    return sorted(found)


def _merge(spans: list[tuple[datetime, datetime]]) -> list[tuple[datetime, datetime]]:
    merged: list[tuple[datetime, datetime]] = []
    for start, end in sorted(spans):
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))
    return merged


def marriage_periods(mains: list[Period], lords: set[Body]) -> list[tuple[datetime, datetime]]:
    """The sub-periods ruled by one of the given lords, or inside a main period ruled by one."""
    spans = []
    for main in mains:
        if main.lord in lords:
            spans.append((main.start, main.end))
            continue
        spans.extend((sub.start, sub.end) for sub in main.children if sub.lord in lords)
    return _merge(spans)


def jupiter_good(
    jupiter: tuple[Stay, ...], moon_sign: int, houses: list[int]
) -> list[tuple[datetime, datetime]]:
    """Where transiting Jupiter is in one of the given houses from this Moon sign (guru bala)."""
    return _merge(
        [(s.start, s.end) for s in jupiter if whole_sign_house(s.sign, moon_sign) in houses]
    )


def good_windows(
    bride: list[tuple[datetime, datetime]],
    groom: list[tuple[datetime, datetime]],
    start: datetime,
    end: datetime,
    min_days: int,
) -> list[Span]:
    """The stretches of the window that suit both people, at least `min_days` long."""
    both = _intersect(_clip(bride, start, end), _clip(groom, start, end))
    return [
        Span(a, b, from_before=a == start, continues=b == end)
        for a, b in _merge(both)
        if (b - a).days >= min_days
    ]
