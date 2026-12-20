"""Guest sessions must stop authorizing a report once its owner links Google."""

import uuid

import pytest
from fastapi.testclient import TestClient

from app.store.feedback import FeedbackStore
from app.store.orders import OrderStore
from tests.auth import browser, token
from tests.conftest import FakeAdmin
from tests.test_api_chat import status
from tests.test_api_feedback import body
from tests.test_api_paid import access, paid_reports, unlock
from tests.test_api_saved import hadahan, merge


@pytest.mark.parametrize(
    "action", ["read", "write", "access", "chat", "delete", "merge", "destination"]
)
def test_linked_account_rejects_its_former_guest(
    client: TestClient, orders: OrderStore, admin: FakeAdmin, action: str
) -> None:
    paid_reports(client, chat_key="chat-key")
    owner, other = str(uuid.uuid4()), str(uuid.uuid4())
    guest = browser(client, owner)
    google = browser(client, owner, anonymous=False)
    stranger = browser(client, other, anonymous=False)
    orders.create_coupon("demo", 100)
    receipt = unlock(guest, "demo").json()
    path = "/v1/saved/" + receipt["saved"]["id"]
    order = receipt["order"]["id"]
    assert google.get(path).status_code == 200
    assert status(google, report=order)["mode"] == "paid"

    if action == "read":
        assert guest.get(path).status_code == 401
    elif action == "write":
        assert guest.patch(path, json={"title": "Old session"}).status_code == 401
    elif action == "access":
        assert guest.post("/v1/reports/access", json=hadahan()).status_code == 401
    elif action == "chat":
        assert status(guest, report=order)["mode"] == "free"
    elif action == "delete":
        assert guest.delete("/v1/me").status_code == 401
    elif action == "merge":
        assert merge(client, other, token(owner)).status_code == 409
    else:
        assert guest.post("/v1/me/merge-guest", json={"guest_token": token()}).status_code == 401

    assert not admin.deleted
    assert google.get(path).json()["title"] == ""
    assert access(google)["paid"]
    assert stranger.get(path).status_code == 404
    assert not access(stranger)["paid"]


def test_deleting_an_account_dissociates_sales_and_old_sessions(
    client: TestClient, orders: OrderStore
) -> None:
    paid_reports(client)
    orders.create_coupon("demo", 100)
    buyer = browser(client, anonymous=False)
    receipt = unlock(buyer, "demo").json()
    assert access(buyer)["paid"]
    assert buyer.delete("/v1/me").status_code == 204
    assert not access(buyer)["paid"]
    assert buyer.get("/v1/saved/" + receipt["saved"]["id"]).status_code == 404


def test_repeated_merge_does_not_delete_a_user_twice(client: TestClient, admin: FakeAdmin) -> None:
    guest, google = str(uuid.uuid4()), str(uuid.uuid4())
    assert browser(client, guest).post("/v1/saved", json=hadahan()).status_code == 201
    assert merge(client, google, token(guest)).json() == {"moved": 1, "saved": 1}
    assert merge(client, google, token(guest)).json() == {"moved": 0, "saved": 1}
    assert admin.deleted == [guest]


def test_merge_checks_the_provider_even_before_the_first_google_request(
    client: TestClient, admin: FakeAdmin
) -> None:
    guest, google = str(uuid.uuid4()), str(uuid.uuid4())
    path = "/v1/saved/" + browser(client, guest).post("/v1/saved", json=hadahan()).json()["id"]
    admin.linked = {guest}
    assert merge(client, google, token(guest)).status_code == 409
    assert not admin.deleted
    assert browser(client, guest).delete("/v1/me").status_code == 401
    assert browser(client, guest, anonymous=False).get(path).status_code == 200


def test_guest_status_for_chat_and_feedback_is_current(
    client: TestClient, admin: FakeAdmin, orders: OrderStore, feedbacks: FeedbackStore
) -> None:
    paid_reports(client, chat_key="chat-key")
    orders.create_coupon("demo", 100)
    user = str(uuid.uuid4())
    guest = browser(client, user)
    order = unlock(guest, "demo").json()["order"]["id"]
    admin.linked.add(user)
    message = guest.post("/v1/feedback", json=body())
    kept = feedbacks.get(message.json()["id"])
    assert kept and kept.user_id is None
    assert status(guest, report=order)["mode"] == "free"
