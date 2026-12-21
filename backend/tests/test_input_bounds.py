"""Invalid local times and out-of-range dates must not be guessed or reach the ephemeris."""

import datetime as dt
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.compare import person_key
from app.api.porondam import FullPerson
from app.reports.format import format_time

BIRTH = {"date": "1995-04-19", "time": "14:35", "place_id": 1241622}
STAR = {"nakshatra": "mula", "pada": 1}
MATCH = {"bride": STAR, "groom": STAR}
DRAWING = {"rashi": {"lagna": "mesha", "houses": {"mars": 3}}}
LAST = "9999-12-31"
INSTANT = LAST + "T23:59:59Z"


@pytest.mark.parametrize("url", ["/v1/time/resolve", "/v1/hadahan", "/v1/forecast"])
def test_a_local_birth_time_must_not_include_an_offset(client: TestClient, url: str) -> None:
    response = client.post(url, json={**BIRTH, "time": "14:35+00:00"})
    assert response.status_code == 422


@pytest.mark.parametrize("place_id", [10**50, -(10**50)])
def test_unrepresentable_place_returns_unknown_place(client: TestClient, place_id: int) -> None:
    for url in ("/v1/hadahan", "/v1/time/resolve"):
        assert client.post(url, json={**BIRTH, "place_id": place_id}).status_code == 404
    response = client.get("/v1/panchanga", params={"date": "2027-01-01", "place_id": place_id})
    assert response.status_code == 404


@pytest.mark.parametrize(
    ("url", "body"),
    [
        ("/v1/forecast", {**BIRTH, "as_of": INSTANT}),
        ("/v1/forecast", {**BIRTH, "as_of": "0001-01-01T00:00:00Z"}),
        ("/v1/kendara/search", {**DRAWING, "date": LAST, "guardian_consent": True}),
        ("/v1/kendara/search", {**DRAWING, "as_of": INSTANT}),
        ("/v1/first-letters", {"child": STAR, "as_of": LAST}),
        ("/v1/wedding-nakath", {**MATCH, "as_of": LAST}),
        ("/v1/porondam/deeper", {"bride": BIRTH, "groom": BIRTH, "wedding_date": LAST}),
        ("/v1/porondam/timeline", {**MATCH, "as_of": INSTANT}),
        (
            "/v1/wedding-nakath/day",
            {**MATCH, "poruwa_start": LAST + "T21:00:00Z", "poruwa_end": LAST + "T22:00:00Z"},
        ),
    ],
)
def test_dates_outside_supported_ages_return_422(
    client: TestClient, url: str, body: dict[str, Any]
) -> None:
    assert client.post(url, json=body).status_code == 422


def test_match_comparison_distinguishes_different_moments_in_one_minute() -> None:
    first = FullPerson.model_validate({**BIRTH, "time": "14:35:00"})
    second = FullPerson.model_validate({**BIRTH, "time": "14:35:59"})
    assert person_key(first) == person_key(FullPerson.model_validate(BIRTH))
    assert person_key(first) != person_key(second)


def test_pdf_and_saved_clock_keep_seconds_if_entered() -> None:
    assert format_time(dt.time(14, 35)) == "14:35"
    assert format_time(dt.time(14, 35, 59)) == "14:35:59"
    assert format_time(dt.time(14, 35, 59, 300000)) == "14:35:59.300000"
