"""A reported ingress is the first whole minute in the new sign, in every view."""

from datetime import UTC, date, datetime, timedelta

import pytest

from app.engine import changes, couple, forecast, journey, transits, yearly
from app.engine.avurudu import avurudu
from app.engine.ephemeris import SwissEphemeris
from app.engine.zodiac import Body

SKY = SwissEphemeris()
MINUTE = timedelta(minutes=1)
SATURN = datetime(2027, 6, 2, 23, 59, tzinfo=UTC)


def test_the_new_sign_holds_at_every_listed_change() -> None:
    listed = changes.all_changes(SKY)
    assert listed
    for event in listed:
        before = transits.signs_at(SKY, event.moment - MINUTE)
        after = transits.signs_at(SKY, event.moment)
        for move in event.moves:
            assert before[move.body] == move.from_sign
            assert after[move.body] == move.to_sign, event


def test_the_boundary_does_not_depend_on_the_search_window() -> None:
    # At this minute the Moon-independent Saturn longitude really enters Mesha.
    assert transits.signs_at(SKY, SATURN - MINUTE)[Body.SATURN] == 11
    assert transits.signs_at(SKY, SATURN)[Body.SATURN] == 0

    def moves(start: datetime, end: datetime) -> list[datetime]:
        return [c.moment for c in transits.sign_changes(SKY, start, end, (Body.SATURN,))]

    for skew in (timedelta(hours=8), timedelta(minutes=1, seconds=7), timedelta(seconds=1)):
        assert moves(SATURN - skew, SATURN + skew) == [SATURN]
    assert moves(SATURN - MINUTE, SATURN) == []
    assert moves(SATURN, SATURN + MINUTE) == [SATURN]
    assert moves(SATURN + timedelta(seconds=1), SATURN + MINUTE) == []


def test_the_same_saturn_move_in_four_readings() -> None:
    month = forecast.month_forecast(SKY, 0, SATURN.date())
    saturn = next(p for p in month.planets if p.body == Body.SATURN)
    assert saturn.moves[0].moment == SATURN
    annual = yearly.year_forecast(SKY, 0, 2027)
    assert annual.house_on(Body.SATURN, SATURN - MINUTE) == 12
    assert annual.house_on(Body.SATURN, SATURN) == 1
    pair = couple.stays(SKY, Body.SATURN, date(2027, 1, 1), 1)
    assert pair[1].start == SATURN
    road = journey.stays(SKY, Body.SATURN, month.start, month.end)
    assert road[1][1].start == SATURN


@pytest.mark.parametrize("year", [2022, 2024, 2028])
def test_calculated_new_year_really_starts_in_mesha(year: int) -> None:
    result = avurudu(SKY, year)
    assert transits.signs_at(SKY, result.dawn - MINUTE)[Body.SUN] == 11
    assert transits.signs_at(SKY, result.dawn)[Body.SUN] == 0


def test_road_retains_the_short_jupiter_return() -> None:
    start = datetime(2082, 12, 1, tzinfo=UTC)
    end = datetime(2083, 1, 1, tzinfo=UTC)
    visits = journey.stays(SKY, Body.JUPITER, start, end)
    assert transits.signs_at(SKY, datetime(2082, 12, 20, tzinfo=UTC))[Body.JUPITER] == 11
    assert [sign for sign, _ in visits] == [0, 11, 0]
    for i, (sign, visit) in enumerate(visits[1:], 1):
        assert transits.signs_at(SKY, visit.start - MINUTE)[Body.JUPITER] == visits[i - 1][0]
        assert transits.signs_at(SKY, visit.start)[Body.JUPITER] == sign


def test_previous_versions_still_open_with_the_same_published_list() -> None:
    older = avurudu(SKY, 2024, "avurudu_v1")
    current = avurudu(SKY, 2024)
    assert older.rule_set == "avurudu_v1"
    assert current.rule_set == "avurudu_v2"
    assert older.dawn == datetime(2024, 4, 13, 15, 34, tzinfo=UTC)
    assert current.dawn == older.dawn + MINUTE
    assert older.official == current.official
    assert journey.load_rules("journey_v1")["version"] == "journey_v1"
    assert journey.load_rules()["version"] == "journey_v2"
    start = datetime(2082, 12, 1, tzinfo=UTC)
    end = datetime(2083, 1, 1, tzinfo=UTC)
    legacy = journey.stays(SKY, Body.JUPITER, start, end, "journey_v1")
    assert [sign for sign, _ in legacy] == [0]
