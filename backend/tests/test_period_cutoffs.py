"""A period exactly on a decimal threshold takes the inclusive label in the rules."""

from datetime import UTC, datetime

import pytest

from app.engine.chart import compute_chart
from app.engine.ephemeris import SwissEphemeris
from app.engine.journey import life_journey
from app.engine.zodiac import Body

SKY = SwissEphemeris()


@pytest.mark.parametrize(
    ("birth", "lord", "sub", "expected"),
    [
        # -0.30 + 0.10 = -0.20
        (datetime(1965, 12, 24, 17, 11, tzinfo=UTC), Body.RAHU, None, "careful"),
        # +0.20 + 0.15 - 0.15 = +0.20
        (datetime(1970, 5, 13, 7, 47, tzinfo=UTC), Body.MOON, None, "good"),
        # The Venus and Saturn combination is exactly -0.20.
        (datetime(1987, 9, 28, 14, 58, tzinfo=UTC), Body.VENUS, Body.SATURN, "careful"),
    ],
)
def test_period_at_cutoff(birth: datetime, lord: Body, sub: Body | None, expected: str) -> None:
    chart = compute_chart(SKY, birth, 7.2906, 80.6337)
    road = life_journey(SKY, chart)
    periods = [period for period in road.periods if period.lord is lord]
    if sub is None:
        tones = [period.tone for period in periods]
    else:
        tones = [p.tone for period in periods for p in period.subs if p.lord is sub]
    assert tones and set(tones) == {expected}
    previous = life_journey(SKY, chart, "journey_v1")
    old = [period for period in previous.periods if period.lord is lord]
    if sub is None:
        assert [period.tone for period in old] == ["mixed"] * len(tones)
    else:
        assert [p.tone for period in old for p in period.subs if p.lord is sub] == ["mixed"] * len(
            tones
        )
