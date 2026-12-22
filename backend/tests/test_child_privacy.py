"""Child charts need a guardian. Neither private facts nor old snapshots grant publication."""

import datetime as dt
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.report_requests import HadahanReport
from app.api.saved import input_hash
from tests.auth import browser
from tests.test_api_saved import hadahan, porondam

BIRTH = {"date": "2017-04-19", "time": "14:35", "place_id": 1241622}
CHILD = {**BIRTH, "guardian_consent": True}
REPORT = {"kind": "hadahan", "birth": CHILD}


@pytest.mark.parametrize("path", ["charts", "hadahan", "forecast", "changes/personal", "journey"])
def test_child_details_need_explicit_consent(client: TestClient, path: str) -> None:
    for birth in (BIRTH, {**BIRTH, "guardian_consent": "false"}):
        response = client.post(f"/v1/{path}", json=birth)
        assert response.status_code == 422, (path, response.status_code)


def test_chart_consent_has_no_personal_log_fields(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level("INFO", logger="astronomia.consent"):
        result = client.post("/v1/hadahan", json=CHILD)
    assert result.status_code == 200
    rows = [row.getMessage() for row in caplog.records if row.name == "astronomia.consent"]
    assert len(rows) == 1
    assert "tool=hadahan" in rows[0] and "lang=en" in rows[0]
    assert all(str(value) not in rows[0] for value in BIRTH.values())


@pytest.mark.parametrize("path", ["saved", "shares"])
def test_guardian_agreed_to_calculate_only(client: TestClient, path: str) -> None:
    me = browser(client)
    for report in (REPORT, {"kind": "hadahan", "birth": BIRTH}):
        assert me.post(f"/v1/{path}", json=report).status_code == 422
    assert me.get("/v1/me").json()["saved"] == 0


def test_access_never_offers_ai_for_a_child_even_with_the_payment_switch_off(
    client: TestClient,
) -> None:
    data = client.post("/v1/reports/access", json=REPORT).json()
    assert "full_pdf" in data["features"]
    assert not {"ai_reading", "ai_explain"}.intersection(data["features"])


@pytest.mark.parametrize("role", ["bride", "groom"])
def test_adult_confirmation_cannot_override_a_child_birth(client: TestClient, role: str) -> None:
    report = porondam()
    report["match"][role].update(BIRTH)
    for path in ("porondam", "porondam/timeline"):
        assert client.post(f"/v1/{path}", json=report["match"]).status_code == 422
    assert client.post("/v1/shares", json=report).status_code == 422
    assert browser(client).post("/v1/saved", json=report).status_code == 422


def test_consent_does_not_change_a_purchased_report_key() -> None:
    original: dict[str, Any] = hadahan()
    original["birth"].update(BIRTH)
    expected = HadahanReport.model_validate(original).model_dump(mode="json")
    assert "guardian_consent" not in expected["birth"]
    original["birth"]["guardian_consent"] = True
    report = HadahanReport.model_validate(original)
    assert input_hash(report.model_dump(mode="json")) == input_hash(expected)


def test_age_is_by_birthday_not_a_year_number_or_the_requested_forecast_day() -> None:
    from app.api.guardian import is_child

    today = dt.date(2026, 12, 21)
    assert is_child(dt.date(2008, 12, 22), today)
    assert not is_child(dt.date(2008, 12, 21), today)
    assert is_child(dt.date(2008, 2, 29), dt.date(2026, 2, 28))
    assert not is_child(dt.date(2008, 2, 29), dt.date(2026, 3, 1))


@pytest.mark.parametrize("dates", [{"date": "2017-04-19"}, {"year_from": 2017, "year_to": 2017}])
def test_paper_search_with_a_known_child_requires_consent(
    client: TestClient, dates: dict[str, Any]
) -> None:
    from tests.test_api_kendara import NIMALI

    data = {"rashi": NIMALI, **dates}
    assert client.post("/v1/kendara/search", json=data).status_code == 422
    assert (
        client.post("/v1/kendara/search", json={**data, "guardian_consent": True}).status_code
        == 200
    )


def test_no_checkout_or_coupon_is_consumed_for_a_private_calculation(client: TestClient) -> None:
    from tests.test_api_checkout import start
    from tests.test_api_paid import paid_reports, sign_in, unlock

    paid_reports(client)
    sign_in(client)
    assert start(client, report=REPORT).status_code == 422
    assert unlock(client, "test-only", REPORT).status_code == 422
