"""The same entitlement applies to browser results, kept snapshots and public links."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.store.orders import OrderStore
from tests.test_api_paid import paid_reports, sign_in, unlock
from tests.test_api_saved import hadahan, porondam


def checks(data: dict[str, Any], match: bool) -> list[int]:
    kuja = data["kuja"]
    people = [kuja["bride"], kuja["groom"]] if match else [kuja]
    assert all(person["points"] and person["reasons"] for person in people)
    return [len(person["cancellations"]) for person in people]


@pytest.mark.parametrize("match", [False, True])
def test_full_detail_respects_the_switch_on_plain_results(client: TestClient, match: bool) -> None:
    path, body = (
        ("/v1/porondam", porondam()["match"]) if match else ("/v1/hadahan", hadahan()["birth"])
    )
    expected = 2 if match else 1
    assert checks(client.post(path, json=body).json(), match) == [7] * expected
    paid_reports(client)
    assert checks(client.post(path, json=body).json(), match) == [0] * expected


@pytest.mark.parametrize("match", [False, True])
@pytest.mark.parametrize("source", ["saved", "shares"])
def test_reopening_a_snapshot_uses_the_active_access_check(
    client: TestClient, match: bool, source: str
) -> None:
    sign_in(client)
    report = porondam() if match else hadahan()
    saved = client.post(f"/v1/{source}", json=report).json()
    key = saved["code" if source == "shares" else "id"]

    def read() -> list[int]:
        data = client.get(f"/v1/{source}/{key}").json()
        kind = report["kind"] + ("_result" if source == "saved" else "")
        return checks(data[kind] if match else data[kind]["result"], match)

    assert set(read()) == {7}
    paid_reports(client)
    assert set(read()) == {0}


@pytest.mark.parametrize("match", [False, True])
def test_full_result_needs_the_exact_account_and_report(
    client: TestClient, orders: OrderStore, match: bool
) -> None:
    paid_reports(client)
    sign_in(client)
    orders.create_coupon("fixture", 100)
    report = porondam() if match else hadahan()
    path = "/v1/reports/result"
    assert client.post(path, json=report).status_code == 402
    unlocked = unlock(client, "fixture", report)
    assert unlocked.status_code == 200
    key = unlocked.json()["saved"]["id"]
    assert set(checks(client.post(path, json=report).json()[report["kind"]], match)) == {7}
    saved = client.get(f"/v1/saved/{key}").json()
    data = saved[report["kind"] + "_result"]
    assert set(checks(data if match else data["result"], match)) == {7}
    # The same report is valid in both languages. Another name or time is a different report.
    where = "match" if match else "birth"
    report[where]["lang"] = "si"
    assert client.post(path, json=report).status_code == 200
    person = report["match"]["bride"] if match else report
    original = person["name"]
    person["name"] = "A different name"
    assert client.post(path, json=report).status_code == 402
    person["name"] = original
    other = TestClient(client.app)
    sign_in(other)
    assert other.post(path, json=report).status_code == 402
    assert other.get(f"/v1/saved/{key}").status_code == 404
    link = client.post("/v1/shares", json=report).json()["code"]
    shared = other.get(f"/v1/shares/{link}").json()[report["kind"]]
    assert set(checks(shared if match else shared["result"], match)) == {0}
