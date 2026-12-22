"""Where the planets are on any date, and when they move from one sign to the next."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.engine.ephemeris import Ephemeris, julian_day
from app.engine.zodiac import Body, sign_index

# The slow planets, whose sign changes shape a forecast.
SLOW_BODIES: tuple[Body, ...] = (Body.SATURN, Body.JUPITER, Body.RAHU, Body.KETU)

_STEP = timedelta(days=1)
_MINUTE = timedelta(minutes=1)


@dataclass(frozen=True)
class SignChange:
    body: Body
    moment: datetime  # UTC, to the minute
    from_sign: int
    to_sign: int


def signs_at(ephemeris: Ephemeris, moment: datetime) -> dict[Body, int]:
    """The sign (0 = Mesha) of every planet at a moment."""
    positions = ephemeris.positions(julian_day(moment))
    return {body: sign_index(position.longitude) for body, position in positions.items()}


def retrograde_at(ephemeris: Ephemeris, moment: datetime) -> dict[Body, bool]:
    positions = ephemeris.positions(julian_day(moment))
    return {body: position.speed < 0 for body, position in positions.items()}


def _last_minute_before(instant: datetime) -> datetime:
    whole = instant.replace(second=0, microsecond=0)
    return whole if whole < instant else whole - _MINUTE


def minute_changes(
    start: datetime,
    end: datetime,
    bodies: tuple[Body, ...],
    read: Callable[[datetime], dict[Body, int]],
    step: timedelta,
) -> list[SignChange]:
    """First minute in each new sign. Keep the start and exclude the end.

    Read the preceding minute so a change exactly at the start is visible.
    The step must be shorter than a stay for every body being searched.
    """
    if start.tzinfo is None or end.tzinfo is None:
        raise ValueError("start and end must be timezone aware")
    moment = _last_minute_before(start.astimezone(UTC))
    last = _last_minute_before(end.astimezone(UTC))
    if moment >= last:
        return []

    changes: list[SignChange] = []
    signs = read(moment)
    while moment < last:
        following = min(moment + step, last)
        next_signs = read(following)
        for body in bodies:
            if next_signs[body] == signs[body]:
                continue
            before, after = moment, following
            while after - before > _MINUTE:
                middle = before + ((after - before) // _MINUTE // 2) * _MINUTE
                if read(middle)[body] == signs[body]:
                    before = middle
                else:
                    after = middle
            changes.append(SignChange(body, after, signs[body], next_signs[body]))
        moment, signs = following, next_signs
    return sorted(changes, key=lambda change: change.moment)


def sign_changes(
    ephemeris: Ephemeris,
    start: datetime,
    end: datetime,
    bodies: tuple[Body, ...] = SLOW_BODIES,
) -> list[SignChange]:
    """Read daily and narrow each crossing to the first whole minute in the new sign."""
    return minute_changes(start, end, bodies, lambda at: signs_at(ephemeris, at), _STEP)


# The original sub-minute search is retained for readings explicitly requesting v1.
def _crossing_v1(
    ephemeris: Ephemeris, body: Body, before: datetime, after: datetime, old_sign: int
) -> datetime:
    """The moment between two times when the planet leaves old_sign, by halving the gap."""
    while after - before > _MINUTE:
        middle = before + (after - before) / 2
        if signs_at(ephemeris, middle)[body] == old_sign:
            before = middle
        else:
            after = middle
    return after.replace(second=0, microsecond=0)


def sign_changes_v1(
    ephemeris: Ephemeris,
    start: datetime,
    end: datetime,
    bodies: tuple[Body, ...] = SLOW_BODIES,
) -> list[SignChange]:
    """Old estimate, rounded down after bisection to within one minute."""
    if start.tzinfo is None or end.tzinfo is None:
        raise ValueError("start and end must be timezone aware")
    start, end = start.astimezone(UTC), end.astimezone(UTC)

    changes: list[SignChange] = []
    moment = start
    signs = signs_at(ephemeris, moment)
    while moment < end:
        following = min(moment + _STEP, end)
        next_signs = signs_at(ephemeris, following)
        for body in bodies:
            if next_signs[body] != signs[body]:
                when = _crossing_v1(ephemeris, body, moment, following, signs[body])
                changes.append(SignChange(body, when, signs[body], next_signs[body]))
        moment, signs = following, next_signs
    return sorted(changes, key=lambda change: change.moment)
