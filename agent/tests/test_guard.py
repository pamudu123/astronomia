"""The ceiling on free AI writing (app/guard.py)."""

import datetime as dt

from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage

from app.config import Settings
from app.guard import FreeUse, is_report_chapter, network_of
from app.main import create_app

from .conftest import RecordingModel

START = dt.datetime(2026, 12, 1, 6, 0, tzinfo=dt.UTC)


class Clock:
    def __init__(self) -> None:
        self.now = START

    def __call__(self) -> dt.datetime:
        return self.now


def test_one_visitor_has_so_many_an_hour() -> None:
    clock = Clock()
    free = FreeUse(2, 100, now=clock)
    assert free.take("203.0.113.9") and free.take("203.0.113.9")
    assert not free.take("203.0.113.9")
    assert free.take("203.0.113.10")  # another visitor is not held back
    clock.now += dt.timedelta(minutes=61)
    assert free.take("203.0.113.9")


def test_an_ipv6_home_counts_as_one_visitor() -> None:
    free = FreeUse(1, 100, now=Clock())
    assert free.take("2001:db8:1:2::1")
    assert not free.take("2001:db8:1:2:ffff::9")
    assert network_of("not an address") is None


def test_the_whole_site_has_so_many_a_day() -> None:
    clock = Clock()
    free = FreeUse(10, 3, now=clock)
    assert all(free.take(f"203.0.113.{n}") for n in range(3))
    assert not free.take("203.0.113.99")
    assert not free.take(None)  # a call without an address counts toward the site's day
    clock.now += dt.timedelta(hours=25)
    assert free.take("203.0.113.99")


def test_a_refused_call_is_not_counted() -> None:
    free = FreeUse(1, 2, now=Clock())
    assert free.take("203.0.113.1")
    assert not free.take("203.0.113.1")  # refused: must not use up the site's day
    assert free.take("203.0.113.2")


def test_zero_turns_a_limit_off() -> None:
    free = FreeUse(0, 0, now=Clock())
    assert all(free.take("203.0.113.1") for _ in range(50))


def test_report_chapters_are_told_apart() -> None:
    assert is_report_chapter("chart.work") and is_report_chapter("match.checks")
    assert is_report_chapter("compare.matches")
    assert not is_report_chapter("nakath.day")


def test_free_explain_buttons_stop_at_the_ceiling_but_report_chapters_go_on(
    settings: Settings,
) -> None:
    limited = settings.model_copy(update={"free_ai_per_visitor_hour": 1})
    model = RecordingModel(responses=[AIMessage(content="ok")])
    client = TestClient(create_app(limited, model=model, explain_model=model))
    who = {"X-Sidera-Visitor": "203.0.113.5"}
    free = {"id": "nakath.day", "language": "en", "facts": {}}
    paid = {"id": "match.checks", "language": "en", "facts": {}}

    assert client.post("/agent/explain", json=free, headers=who).status_code == 200
    assert client.post("/agent/explain", json=free, headers=who).status_code == 429
    assert client.post("/agent/explain", json=paid, headers=who).status_code == 200
    # The name search shares the visitor's hour.
    assert client.post("/agent/names", json={"letters": ["ව"]}, headers=who).status_code == 429
