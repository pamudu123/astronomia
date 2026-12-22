"""Check printed calendar minutes against the sky, including both sides of a boundary."""

from datetime import UTC, date, datetime, timedelta
from itertools import pairwise
from math import nextafter

import pytest

from app.engine import panchanga, zodiac
from app.engine.ephemeris import SwissEphemeris, julian_day

SKY = SwissEphemeris()
HERE = panchanga.Place(6.93194, 79.84778, "Asia/Colombo")
ONE = timedelta(minutes=1)


@pytest.mark.parametrize("part", ["thithi", "karana", "yoga", "nakatha"])
def test_no_missing_or_overlapping_minutes(part: str) -> None:
    def number(when: datetime) -> int:
        sun, moon = SKY.sun_moon(julian_day(when))
        if part == "thithi":
            return int((moon - sun) % 360 / 12) + 1
        if part == "karana":
            return int((moon - sun) % 360 / 6) + 1
        if part == "yoga":
            return int((sun + moon) % 360 * 27 / 360) + 1
        return int(moon * 27 / 360) + 1

    # One single scan and a separate one starting at each sunrise must agree.
    start = datetime(2026, 1, 1, tzinfo=UTC)
    end = start + timedelta(days=31)
    spans = panchanga.spans_between(SKY, part, start, end)
    for previous, current in pairwise(spans):
        assert previous.end == current.start
        assert number(current.start - ONE) == previous.number
        assert number(current.start) == current.number
        assert panchanga.spans_between(SKY, part, current.start - ONE, current.start) == (previous,)
        assert panchanga.spans_between(SKY, part, current.start, current.start + ONE) == (current,)
    for day in range(1, 31):
        result = panchanga.day_panchanga(SKY, date(2026, 1, day), HERE)
        assert result.sunrise and result.next_sunrise
        expected = tuple(
            s for s in spans if s.end > result.sunrise and s.start < result.next_sunrise
        )
        assert getattr(result, part) == expected


def test_chart_on_both_sides_of_all_quarter_boundaries() -> None:
    for i in range(108):
        edge = 360 * i / 108
        assert zodiac.nakshatra_index(edge) == i // 4
        assert zodiac.pada(edge) == i % 4 + 1
        assert zodiac.navamsha_sign_index(edge) == i % 12
        if i:
            before = nextafter(edge, 0)
            assert zodiac.pada(before) == (i - 1) % 4 + 1
            assert zodiac.nakshatra_index(before) == (i - 1) // 4


def test_calendar_on_star_boundaries() -> None:
    for i in range(27):
        edge = i * 360 / 27
        assert panchanga.nakatha_index(edge) == i
        assert panchanga.yoga_index(0, edge) == i
