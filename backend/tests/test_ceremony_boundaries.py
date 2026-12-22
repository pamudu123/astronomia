"""Check printed calendar minutes against the sky, including both sides of a boundary."""

from datetime import UTC, date, datetime, timedelta

import pytest

from app.engine import first_letters, panchanga, wedding, zodiac
from app.engine.ephemeris import SwissEphemeris, julian_day
from app.engine.zodiac import Body

SKY = SwissEphemeris()
HERE = panchanga.Place(6.93194, 79.84778, "Asia/Colombo")
ONE = timedelta(minutes=1)
A = wedding.Person(0, 0)
B = wedding.Person(8, 3)


def test_ceremony_quarters_on_exact_boundaries() -> None:
    class AtEdge(SwissEphemeris):
        angle = 0.0

        def sun_moon(self, jd_ut: float) -> tuple[float, float]:
            return 0, self.angle

    sky = AtEdge()
    for i in range(108):
        sky.angle = 360 * i / 108
        value = wedding.moment_at(sky, datetime(2027, 1, 1, tzinfo=UTC), HERE)
        assert value.pada == i % 4 + 1
        assert value.nakatha == zodiac.NAKSHATRA[i // 4]


@pytest.mark.parametrize("offset", [0, 12, 13, 103])
def test_every_minute_of_the_wedding_day_plan(offset: int) -> None:
    day = date(2027, 1, 1) + timedelta(days=offset)
    sunrise = panchanga.sunrise_on(SKY, day, HERE)
    assert sunrise
    start = sunrise + timedelta(minutes=130 + offset % 50)
    plan = wedding.day_plan(SKY, HERE, start, start + timedelta(hours=1), A, B)
    assert plan
    for item in plan:
        when = item.start
        while when < item.end:
            local = panchanga.day_panchanga(SKY, (when + timedelta(hours=5.5)).date(), HERE)
            assert local.rahu_kalaya
            assert not local.rahu_kalaya[0] <= when < local.rahu_kalaya[1]
            jd = julian_day(when)
            assert int(SKY.ascendant(jd, HERE.latitude, HERE.longitude) / 30) == item.lagna
            if when in (item.start, item.end - ONE):
                positions = SKY.positions(jd)
                for name in wedding.load_rules()["malefics"]:
                    assert int(positions[Body(name)].longitude / 30) != (item.lagna + 7) % 12
            when += ONE


def test_first_letters_keep_one_yoga_and_karana() -> None:
    items = first_letters.find_dates(SKY, HERE, date(2027, 1, 4), 1, A.star)
    assert len(items) == 1
    item = items[0]
    for when in (item.start, item.end - ONE):
        sky = wedding.moment_at(SKY, when, HERE)
        assert (sky.karana, sky.yoga) == (item.karana, item.yoga)


def test_wedding_keeps_one_yoga_and_karana() -> None:
    items = wedding.find_dates(SKY, HERE, date(2027, 1, 22), 1, ("engagement",), A, B)
    (item,) = items["engagement"]
    for when in (item.start, item.end - ONE):
        sky = wedding.moment_at(SKY, when, HERE)
        assert (sky.karana, sky.yoga) == (item.karana, item.yoga)


def test_last_minutes_before_sunset_are_counted() -> None:
    day = date(2025, 3, 29)
    items = wedding.find_dates(SKY, HERE, day, 1, ("engagement",), B, B)
    (item,) = items["engagement"]
    sunset = panchanga.day_panchanga(SKY, day, HERE).sunset
    assert sunset
    assert wedding.moment_at(SKY, item.start, HERE) == wedding.moment_at(SKY, sunset - ONE, HERE)
    assert item.end == sunset


def test_a_sunrise_rejection_does_not_exclude_a_valid_afternoon() -> None:
    day = date(2037, 4, 29)
    sunrise = panchanga.sunrise_on(SKY, day, HERE)
    assert sunrise and wedding._combust(SKY, sunrise)
    items = wedding.find_dates(SKY, HERE, day, 1, ("engagement",), A, A)
    (item,) = items["engagement"]
    assert not wedding._combust(SKY, item.start)
    assert not wedding._combust(SKY, item.end - ONE)


def test_a_clear_sunrise_does_not_allow_combust_minutes_later() -> None:
    day = date(2041, 3, 13)
    sunrise = panchanga.sunrise_on(SKY, day, HERE)
    assert sunrise and not wedding._combust(SKY, sunrise)
    assert wedding._combust(SKY, datetime(2041, 3, 13, 12, 48, tzinfo=UTC))
    items = wedding.find_dates(SKY, HERE, day, 1, ("engagement",), A, A)
    for item in items["engagement"]:
        assert not wedding._combust(SKY, item.start)
        assert not wedding._combust(SKY, item.end - ONE)
