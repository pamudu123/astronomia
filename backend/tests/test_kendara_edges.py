"""Minute-by-minute checks for paper horoscopes, using invented examples."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest

from app.api.kendara import _match
from app.engine.chart import compute_chart
from app.engine.ephemeris import SwissEphemeris, julian_day
from app.engine.zodiac import Body, nakshatra_index, pada
from app.kendara import search as k
from app.kendara.table import load
from tests.test_kendara import drawings

SKY = SwissEphemeris()
MINUTE = timedelta(minutes=1)


@pytest.mark.parametrize(
    ("date", "lat", "lon", "nav"),
    [
        ("1955-12-25T17:11", 6.9271, 79.8612, False),
        ("1959-01-12T08:28", 51.50, -0.12, True),
        ("1979-11-08T11:18", 6.9271, 79.8612, True),
        ("1956-12-10T07:36", 69.649, 18.955, False),
        ("1980-03-01T05:52", 69.649, 18.955, True),
    ],
)
def test_every_printed_minute_matches_the_drawing(
    date: str, lat: float, lon: float, nav: bool
) -> None:
    birth = datetime.fromisoformat(date).replace(tzinfo=UTC)
    rashi, navamsha = drawings(compute_chart(SKY, birth, lat, lon))
    before = 12 if date.startswith("1980") else 180
    query = k.Query(
        rashi,
        navamsha if nav else None,
        lat,
        lon,
        start=birth - before * MINUTE,
        end=birth + (before + 1) * MINUTE,
    )
    result = k.search(SKY, load(), query)
    assert any(t.grade == "exact" and t.start <= birth < t.end for t in result.matches)
    for item in result.matches:
        assert query.start <= item.start < item.end <= query.end
        assert item.stars[0].start == item.start and item.stars[-1].end == item.end
        for span in item.stars:
            assert span.start < span.end
            for at in (span.start, span.end - MINUTE):
                moon = SKY.positions(julian_day(at))[Body.MOON].longitude
                assert (nakshatra_index(moon), pada(moon)) == (span.nakshatra, span.pada)
        if item.grade == "exact":
            when = item.start
            while when < item.end:
                chart = compute_chart(SKY, when, lat, lon)
                left, right = drawings(chart)
                assert left == rashi
                if nav:
                    assert right == navamsha
                when += MINUTE
            if item.end < query.end:
                left, right = drawings(compute_chart(SKY, item.end, lat, lon))
                assert left != rashi or (nav and right != navamsha)


def test_a_long_unbroken_search_observes_its_deadline(monkeypatch: pytest.MonkeyPatch) -> None:
    start = datetime(1990, 1, 1, tzinfo=UTC)
    query = k.Query(k.Drawing(0, {}), start=start, end=start + timedelta(days=3))
    calls = 0

    def clock() -> float:
        nonlocal calls
        calls += 1
        return 0.0 if calls <= 2 else 10.0

    monkeypatch.setattr(k, "time", SimpleNamespace(monotonic=clock))
    result = k.search(SKY, load(), query, {**k.load_rules(), "time_limit_seconds": 5})
    assert result.cut_off and result.stopped_at
    assert query.start < result.stopped_at < query.end
    assert all(m.end <= result.stopped_at for m in result.matches)


def test_midpoint_is_converted_after_the_clocks_change() -> None:
    start = datetime(1996, 5, 24, 18, 21, tzinfo=UTC)
    end = datetime(1996, 5, 24, 20, 8, tzinfo=UTC)
    item = _match(k.Match(start, end, "exact", (), ()), ZoneInfo("Asia/Colombo"), "en")
    middle = item.model_dump(mode="json")["middle"]
    assert (middle["date"], middle["clock"]) == ("1996-05-25", "01:44")
