"""Birth-time uncertainty belongs to a person's result wherever it is read."""

import pytest
from fastapi.testclient import TestClient

from app.api.snapshots import open_hadahan
from tests.test_api_reports import flat, porondam, read

KANDY = 1241622
QUARTER = {"date": "1995-04-19", "time": "06:00", "place_id": KANDY}
BOTH = {"date": "1995-04-21", "time": "13:35", "place_id": KANDY}


@pytest.mark.parametrize("lang", ["en", "si"])
def test_quarter_only_is_sensitive_and_legacy_chart_gets_a_warning(
    client: TestClient, lang: str
) -> None:
    data = client.post("/v1/hadahan", json={**QUARTER, "lang": lang}).json()
    check = data["chart"]["time_check"]
    assert check["lagna_changes_within"] is None
    assert check["nakshatra_changes_within"] is None
    assert check["pada_changes_within"] in (5, 15)
    assert not check["stable"]
    warning = check["reason"]
    assert ("quarter" if lang == "en" else "පාද") in warning
    check.update(stable=True, reason="Older, incomplete text")
    old = {
        "name": "",
        "date": QUARTER["date"],
        "time": QUARTER["time"],
        "place": {lang: "Kandy"},
        "result": {lang: data},
    }
    snapshot = open_hadahan(old, "en" if lang == "en" else "si")
    assert snapshot.result.chart
    assert not snapshot.result.chart.time_check.stable
    assert snapshot.result.chart.time_check.reason == warning
    assert check["stable"]


@pytest.mark.parametrize("lang", ["en", "si"])
def test_rising_sign_and_star_are_both_reported(client: TestClient, lang: str) -> None:
    check = client.post("/v1/hadahan", json={**BOTH, "lang": lang}).json()["chart"]["time_check"]
    assert check["lagna_changes_within"] and check["nakshatra_changes_within"]
    for term in ("rising sign", "birth star") if lang == "en" else ("ලග්නය", "නැකත"):
        assert term in check["reason"]


@pytest.mark.parametrize("lang", ["en", "si"])
def test_each_match_partner_gets_the_same_warning_as_their_chart(
    client: TestClient, lang: str
) -> None:
    match = client.post("/v1/porondam", json={"bride": QUARTER, "groom": BOTH, "lang": lang}).json()
    for role, birth in (("bride", QUARTER), ("groom", BOTH)):
        chart = client.post("/v1/hadahan", json={**birth, "lang": lang}).json()["chart"]
        assert match[role]["time_check"] == chart["time_check"]
    quick = client.post(
        "/v1/porondam", json={"bride": {"nakshatra": "mula", "pada": 1}, "groom": BOTH}
    ).json()
    assert quick["bride"].get("time_check") is None


def test_match_pdf_warns_about_both_birth_times(client: TestClient) -> None:
    result = client.post("/v1/reports/pdf", json=porondam(QUARTER, BOTH))
    assert result.status_code == 200
    words = flat(read(result.content))
    assert "birth star\u2019s quarter" in words or "birth star's quarter" in words
    assert "rising sign" in words and "birth star may change" in words
