"""Compare: the matches one person has, side by side (docs/18, section 7)."""

import logging
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.store.orders import OrderStore
from tests.test_api_paid import paid_reports, sign_in, unlock
from tests.test_api_saved import KANDY, KASUN, NIMALI, save

KEY = {"X-Chat-Key": "server-key"}
RUWAN = {"date": "1990-01-15", "time": "06:20", "place_id": KANDY}
DILKI = {"date": "1996-12-02", "time": "21:05", "place_id": KANDY}


def match(bride: dict[str, Any], groom: dict[str, Any], names: tuple[str, str]) -> dict[str, Any]:
    pair = {"bride": {**bride, "name": names[0]}, "groom": {**groom, "name": names[1]}}
    return {"kind": "porondam", "match": {**pair, "lang": "en"}}


WITH_KASUN = match(NIMALI, KASUN, ("Nimali", "Kasun"))
WITH_RUWAN = match(NIMALI, RUWAN, ("Nimali P.", "Ruwan"))  # the same bride, typed differently
DILKI_KASUN = match(DILKI, KASUN, ("Dilki", "Kasun"))
STARS = {
    "kind": "porondam",
    "match": {
        "bride": {"name": "Nimali", "nakshatra": "rohini", "pada": 2},
        "groom": {**RUWAN, "name": "Ruwan"},
    },
}


@pytest.fixture(autouse=True)
def set_up(client: TestClient, orders: OrderStore) -> None:
    orders.create_coupon("pamudu", 100, max_uses=200, max_uses_per_account=20)
    paid_reports(client, chat_key="server-key")


def buy(client: TestClient, report: dict[str, Any]) -> str:
    """Unlocks a match, which keeps it in My reports as paid. Returns the saved id."""
    response = unlock(client, "pamudu", report)
    assert response.status_code == 200, response.text
    return str(response.json()["saved"]["id"])


def candidates(client: TestClient, report: dict[str, Any] = WITH_KASUN) -> Any:
    response = client.post("/v1/compare/candidates", json={"report": report})
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    return response.json()["sides"]


def compare(
    client: TestClient,
    others: list[str],
    report: dict[str, Any] = WITH_KASUN,
    role: str = "bride",
    **more: Any,
) -> Any:
    body = {"report": report, "role": role, "others": others, "consent": True, **more}
    return client.post("/v1/compare", json=body)


def test_matches_that_share_a_person_are_offered(client: TestClient) -> None:
    sign_in(client)
    buy(client, WITH_KASUN)
    assert candidates(client) == []  # one match: nothing to compare it with
    ruwan = buy(client, WITH_RUWAN)
    dilki = buy(client, DILKI_KASUN)
    sides = candidates(client)
    # Nimali has another match as the bride, and Kasun another as the groom. Names are not
    # what makes a person the same: the birth date, time and place are.
    assert [(s["role"], s["name"], [m["id"] for m in s["matches"]]) for s in sides] == [
        ("bride", "Nimali", [ruwan]),
        ("groom", "Kasun", [dilki]),
    ]
    assert sides[0]["matches"][0]["partner"] == "Ruwan"
    assert sides[0]["matches"][0]["total"] == 20


def test_only_paid_matches_of_this_account_are_offered(client: TestClient) -> None:
    sign_in(client)
    buy(client, WITH_KASUN)
    save(client, WITH_RUWAN)  # saved free
    assert candidates(client) == []
    sign_in(client)  # another account
    buy(client, WITH_RUWAN)
    assert candidates(client) == []  # the match on the page is not this account's
    client.headers.pop("authorization", None)
    assert candidates(client) == []


def test_a_match_from_a_birth_star_has_nobody_to_compare(client: TestClient) -> None:
    sign_in(client)
    buy(client, WITH_KASUN)
    buy(client, STARS)
    assert candidates(client) == []
    # From the other side: Ruwan has full birth details, the star-only bride does not.
    assert candidates(client, STARS) == []


def test_comparing_puts_the_matches_side_by_side(client: TestClient) -> None:
    sign_in(client)
    buy(client, WITH_KASUN)
    ruwan = buy(client, WITH_RUWAN)
    response = compare(client, [ruwan])
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    out = response.json()
    assert out["role"] == "bride"
    assert out["person"]["name"] == "Nimali"
    first, second = out["matches"]
    assert (first["label"], first["id"], first["partner"]["name"]) == ("A", None, "Kasun")
    assert (second["label"], second["id"], second["partner"]["name"]) == ("B", ruwan, "Ruwan")
    for column in out["matches"]:
        assert column["counted"] == 20
        assert [c["id"] for c in column["essential_checks"]] == ["rajju", "vedha"]
        assert len(column["factors"]) == 18
        assert sum(t["counted"] for t in column["themes"]) == 20
        assert sum(t["agree"] for t in column["themes"]) == column["agree"]
        assert column["mars_check"] is not None
    # The same numbers as the match page.
    page = client.post("/v1/porondam", json=WITH_RUWAN["match"]).json()
    assert second["agree"] == page["match"]["score"]["passed"]
    # A reason is given where the matches differ, and for the essential checks.
    states = [{f["id"]: f["state"] for f in c["factors"]} for c in out["matches"]]
    differ = {i for i in states[0] if states[0][i] != states[1][i]}
    assert differ and differ <= set(out["differing"])
    for factor in first["factors"]:
        assert (factor["reason"] is not None) == (factor["id"] in differ)
    assert all(c["reason"] for c in first["essential_checks"])


def test_comparing_in_sinhala(client: TestClient) -> None:
    sign_in(client)
    buy(client, WITH_KASUN)
    ruwan = buy(client, WITH_RUWAN)
    out = compare(client, [ruwan], lang="si").json()
    assert out["matches"][0]["factors"][0]["name"] != "Nakath"


def test_nothing_is_compared_without_consent(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    sign_in(client)
    buy(client, WITH_KASUN)
    ruwan = buy(client, WITH_RUWAN)
    body = {"report": WITH_KASUN, "role": "bride", "others": [ruwan]}
    assert client.post("/v1/compare", json=body).status_code == 422
    assert client.post("/v1/compare", json={**body, "consent": False}).status_code == 422
    with caplog.at_level(logging.INFO, logger="astronomia.consent"):
        assert compare(client, [ruwan]).status_code == 200
    (line,) = [r.getMessage() for r in caplog.records if "compare consent" in r.getMessage()]
    assert line == "compare consent matches=2 wording=compare-v1 lang=en"
    assert "Nimali" not in caplog.text


def test_only_paid_matches_of_this_account_are_compared(client: TestClient) -> None:
    sign_in(client)
    kasun = buy(client, WITH_KASUN)
    free = save(client, WITH_RUWAN)["id"]
    assert compare(client, [free]).status_code == 404
    assert compare(client, [kasun], report=WITH_RUWAN).status_code == 402  # the page's is free
    ruwan = buy(client, WITH_RUWAN)
    sign_in(client)  # another account cannot reach them
    buy(client, WITH_KASUN)
    assert compare(client, [ruwan]).status_code == 404
    client.headers.pop("authorization", None)
    assert compare(client, [ruwan]).status_code == 401


def test_the_matches_must_share_the_person(client: TestClient) -> None:
    sign_in(client)
    kasun = buy(client, WITH_KASUN)
    ruwan = buy(client, WITH_RUWAN)
    dilki = buy(client, DILKI_KASUN)
    assert compare(client, [dilki]).status_code == 409  # Dilki is not the same bride
    assert compare(client, [dilki], role="groom").status_code == 200
    assert compare(client, [ruwan], role="groom").status_code == 409
    assert compare(client, [kasun]).status_code == 409  # the match on the page itself
    assert compare(client, []).status_code == 422
    assert compare(client, [ruwan] * 4).status_code == 422


def test_with_paid_reports_off_saved_matches_are_compared(client: TestClient) -> None:
    paid_reports(client, on=False)
    sign_in(client)
    ruwan = save(client, WITH_RUWAN)["id"]
    assert [s["role"] for s in candidates(client)] == ["bride"]
    out = compare(client, [ruwan]).json()
    assert len(out["matches"]) == 2
    assert out["keeps"] is False


def keep(client: TestClient, others: list[str], text: str, **more: Any) -> Any:
    body = {"report": WITH_KASUN, "role": "bride", "others": others, "consent": True, "text": text}
    return client.post("/v1/compare/reading/keep", json={**body, **more}, headers=KEY)


def test_the_ai_comparison_is_written_once_and_kept(client: TestClient) -> None:
    sign_in(client)
    kasun = buy(client, WITH_KASUN)
    ruwan = buy(client, WITH_RUWAN)
    out = compare(client, [ruwan]).json()
    assert (out["reading"], out["keeps"]) == (None, True)
    assert keep(client, [ruwan], "First words.").json() == {"text": "First words."}
    assert keep(client, [ruwan], "Other words.").json() == {"text": "First words."}
    assert compare(client, [ruwan]).json()["reading"] == "First words."
    # The same set opened from the other match is the same comparison.
    assert compare(client, [kasun], report=WITH_RUWAN).json()["reading"] == "First words."
    # Another language, and another person kept the same, are not.
    assert compare(client, [ruwan], lang="si").json()["reading"] is None
    # A report's own chapters do not show it.
    kept = client.post("/v1/reports/chapters", json={"report": WITH_KASUN, "language": "en"})
    assert kept.json()["chapters"] == {}


def test_only_the_websites_server_keeps_a_comparison(client: TestClient) -> None:
    sign_in(client)
    buy(client, WITH_KASUN)
    ruwan = buy(client, WITH_RUWAN)
    body = {"report": WITH_KASUN, "role": "bride", "others": [ruwan], "consent": True, "text": "x"}
    assert client.post("/v1/compare/reading/keep", json=body).status_code == 401
    wrong = {"X-Chat-Key": "x"}
    assert client.post("/v1/compare/reading/keep", json=body, headers=wrong).status_code == 401
    assert compare(client, [ruwan]).json()["reading"] is None


def test_deleting_a_match_deletes_the_comparisons(client: TestClient) -> None:
    sign_in(client)
    buy(client, WITH_KASUN)
    ruwan = buy(client, WITH_RUWAN)
    keep(client, [ruwan], "About Kasun and Ruwan.")
    assert client.delete(f"/v1/saved/{ruwan}").status_code == 204
    again = buy(client, WITH_RUWAN)  # the order stays, so it is paid when saved again
    assert compare(client, [again]).json()["reading"] is None
