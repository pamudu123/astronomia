"""Paying for a report over the API, with the stand-in provider (docs/23)."""

import datetime as dt
import uuid
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import TypeAdapter

from app.api import checkout as checkout_api
from app.api.report_requests import HadahanReport, PorondamReport
from app.api.saved import RateLimit, input_hash
from app.config import Settings
from app.main import create_app
from app.payments import BadNotice
from app.payments import mock as mock_provider
from app.payments.mock import SIGNATURE, MockProvider, Signed
from app.store.chapters import ChapterStore
from app.store.orders import OrderStore, Payment
from app.tiers.prices import Price
from tests.auth import bearer, browser, token
from tests.conftest import HeldCourier
from tests.test_api_paid import PAID, access, apply, paid_reports, sign_in, unlock
from tests.test_api_saved import hadahan, merge, porondam


@pytest.fixture(autouse=True)
def coupons(client: TestClient, orders: OrderStore) -> None:
    paid_reports(client)
    orders.create_coupon("pamudu", 100, max_uses=200, max_uses_per_account=10)
    orders.create_coupon("sidera20", 20, max_uses_per_account=1)


def start(client: TestClient, code: str | None = None, report: dict[str, Any] | None = None) -> Any:
    return client.post("/v1/checkout", json={"report": report or hadahan(), "code": code})


def held(client: TestClient) -> HeldCourier:
    """The mock provider's notices, held until a test hands them on (tests/conftest.py)."""
    courier = client.app.dependency_overrides[checkout_api.mock_courier]()  # type: ignore[attr-defined]
    assert isinstance(courier, HeldCourier)
    return courier


def notify(client: TestClient, notice: Signed) -> Any:
    """The provider calling the webhook: no account, no cookies, only the signature."""
    webhook = TestClient(client.app)
    headers = {"content-type": "application/json", SIGNATURE: notice.signature}
    return webhook.post("/v1/payments/mock/notify", content=notice.body, headers=headers)


def choose(client: TestClient, payment: str, outcome: str = "paid", delivery: str = "now") -> Any:
    """The buyer's choice on the test page. Nothing is sent to the webhook yet."""
    path = f"/v1/payments/{payment}/mock"
    return client.post(path, json={"outcome": outcome, "delivery": delivery})


def finish(client: TestClient, payment: str, outcome: str = "paid") -> Any:
    """The buyer's choice, and the provider's notices delivered to the webhook."""
    response = choose(client, payment, outcome)
    for _, _, notice in held(client).take():
        assert notify(client, notice).status_code == 200
    return response


def status_of(client: TestClient, payment: str) -> Any:
    return client.get(f"/v1/payments/{payment}").json()["status"]


def locked(client: TestClient, report: dict[str, Any] | None = None) -> bool:
    found = access(client, report)
    return found["paid"] is False and found["features"] == []


# Starting


def test_the_server_works_out_the_amount(client: TestClient) -> None:
    sign_in(client, kind="guest")
    whole = start(client).json()
    assert whole["amount"] == {"amount": 80_000, "currency": "LKR"}
    # An amount or price sent by the page is not looked at.
    body = {
        "report": hadahan(),
        "code": "Sidera 20",
        "amount": {"amount": 1, "currency": "LKR"},
        "price": {"amount": 1, "currency": "LKR"},
    }
    less = client.post("/v1/checkout", json=body).json()
    assert (less["price"]["amount"], less["percent_off"]) == (80_000, 20)
    assert less["amount"] == {"amount": 64_000, "currency": "LKR"}
    abroad = client.post("/v1/checkout", json=body, headers={"x-vercel-ip-country": "AU"}).json()
    assert abroad["amount"] == {"amount": 200, "currency": "USD"}


def test_starting_a_payment_unlocks_nothing(client: TestClient) -> None:
    sign_in(client, kind="guest")
    response = start(client, "sidera20")
    assert response.status_code == 201
    payment = response.json()
    assert (payment["status"], payment["provider"]) == ("pending", "mock")
    assert status_of(client, payment["id"]) == "pending"
    assert locked(client)
    saved = client.post("/v1/saved", json=hadahan()).json()
    assert saved["paid"] is False


def test_what_cannot_be_paid_for(client: TestClient) -> None:
    assert start(client).status_code == 401  # no account
    sign_in(client)
    assert start(client, "nope").json()["detail"] == "unknown"
    assert start(client, "pamudu").json()["detail"] == "nothing_to_pay"
    assert unlock(client, "pamudu").status_code == 200
    assert start(client).json()["detail"] == "already_paid"
    other = start(client, None, porondam())
    assert other.status_code == 201


def test_without_a_provider_nothing_can_be_paid(client: TestClient) -> None:
    sign_in(client, kind="guest")
    payment = start(client).json()["id"]
    paid_reports(client, payment_provider="off")
    refused = start(client)
    assert (refused.status_code, refused.json()["detail"]) == (402, "payment_not_available")
    assert access(client)["checkout"] is None
    # The stand-in is gone too, even for a payment started before.
    assert finish(client, payment).status_code == 404
    assert locked(client)


def test_nothing_is_sold_while_everything_is_free(client: TestClient) -> None:
    paid_reports(client, on=False)
    sign_in(client, kind="guest")
    assert start(client).json()["detail"] == "free_now"


def test_payments_per_address_are_limited(client: TestClient) -> None:
    limit = RateLimit(1)
    client.app.dependency_overrides[checkout_api.payment_limit] = lambda: limit  # type: ignore[attr-defined]
    sign_in(client, kind="guest")
    assert start(client).status_code == 201
    assert start(client).status_code == 429


def test_the_stand_in_is_refused_in_production(monkeypatch: pytest.MonkeyPatch) -> None:
    production = Settings(
        environment="production", database_url="postgresql://x", payment_provider="mock"
    )
    assert production.checkout is None
    monkeypatch.setattr("app.main.get_settings", lambda: production)
    with pytest.raises(RuntimeError, match="not for production"):
        create_app()
    # Left to itself it is on only on a developer's own computer.
    assert Settings(environment="development").checkout == "mock"
    assert Settings(environment="staging").checkout is None
    assert Settings(environment="production").checkout is None
    assert Settings(environment="staging", payment_provider="mock").checkout == "mock"


# Finishing


def test_a_paid_payment_unlocks_that_report(client: TestClient, orders: OrderStore) -> None:
    user = sign_in(client, kind="guest")
    payment = start(client, "sidera20").json()["id"]
    done = finish(client, payment)
    assert (done.status_code, status_of(client, payment)) == (202, "paid")
    assert access(client)["features"] == PAID
    assert locked(client, hadahan(name="Kasun"))
    assert locked(client, porondam())
    assert orders.paid_count(user) == 1
    # Saving it now keeps it as paid, for good.
    saved = client.post("/v1/saved", json=hadahan()).json()
    assert (saved["paid"], saved["expires_at"]) == (True, None)
    # It is over: it cannot be ended another way.
    assert finish(client, payment, "failed").status_code == 409
    assert access(client)["paid"] is True


@pytest.mark.parametrize("outcome", ["failed", "cancelled"])
def test_a_payment_that_fails_unlocks_nothing(client: TestClient, outcome: str) -> None:
    sign_in(client, kind="guest")
    payment = start(client, "sidera20").json()["id"]
    finish(client, payment, outcome)
    assert status_of(client, payment) == outcome
    assert locked(client)
    assert finish(client, payment, "paid").status_code == 409
    assert locked(client)
    # The code was not used up: it can be tried again.
    assert apply(client, "sidera20")["result"] == "discount"
    again = start(client, "sidera20").json()["id"]
    finish(client, again)
    assert status_of(client, again) == "paid"
    assert access(client)["paid"] is True


def test_only_the_buyer_sees_or_ends_a_payment(client: TestClient) -> None:
    sign_in(client, kind="guest")
    payment = start(client).json()["id"]
    sign_in(client, kind="guest")
    assert client.get(f"/v1/payments/{payment}").status_code == 404
    assert finish(client, payment).status_code == 404
    client.headers.pop("authorization")
    assert finish(client, payment).status_code == 404
    sign_in(client)
    assert client.get(f"/v1/payments/{uuid.uuid4()}").status_code == 404


def test_a_page_on_another_site_cannot_pay(client: TestClient) -> None:
    sign_in(client, kind="guest")
    payment = start(client).json()["id"]
    evil = {"Origin": "https://evil.example"}
    body = {"report": hadahan(), "code": None}
    assert client.post("/v1/checkout", json=body, headers=evil).status_code == 403
    path = f"/v1/payments/{payment}/mock"
    assert client.post(path, json={"outcome": "paid"}, headers=evil).status_code == 403
    assert locked(client)


def test_starting_again_replaces_the_open_payment(client: TestClient) -> None:
    sign_in(client, kind="guest")
    first = start(client).json()["id"]
    second = start(client, "sidera20").json()["id"]
    assert status_of(client, first) == "cancelled"
    assert status_of(client, second) == "pending"


def test_the_pdf_and_the_chapters_wait_for_the_payment(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    printed: list[bool] = []

    def fake(*args: Any, full: bool) -> bytes:
        printed.append(full)
        return b"%PDF-1.7"

    monkeypatch.setattr("app.api.reports.render_hadahan", fake)
    paid_reports(client, chat_key="k")
    sign_in(client, kind="guest")
    payment = start(client, "sidera20").json()["id"]
    keep = {"report": hadahan(), "language": "en", "id": "chart.nature", "text": "Calm."}
    key = {"X-Chat-Key": "k"}

    client.post("/v1/reports/pdf", json=hadahan())
    assert client.post("/v1/reports/chapters/keep", json=keep, headers=key).status_code == 402
    finish(client, payment)
    client.post("/v1/reports/pdf", json=hadahan())
    assert client.post("/v1/reports/chapters/keep", json=keep, headers=key).status_code == 200
    assert printed == [False, True]


# The notice


def a_payment() -> Payment:
    return Payment(
        id=str(uuid.uuid4()),
        report_kind="hadahan",
        report_hash="h",
        price=Price(80_000, "LKR"),
        percent_off=20,
        amount=64_000,
        provider="mock",
        status="pending",
        created_at=dt.datetime.now(dt.UTC),
    )


def test_a_notice_must_be_signed() -> None:
    provider, payment = MockProvider(), a_payment()
    signed = provider.finish(payment, "paid")
    body, signature = signed.body, signed.signature
    notice = provider.verify(body, signature)
    assert (notice.payment_id, notice.outcome) == (payment.id, "paid")
    assert (notice.amount, notice.currency) == (64_000, "LKR")
    failed_notice = provider.finish(payment, "failed")
    failed, failed_signature = failed_notice.body, failed_notice.signature
    for forged, with_signature in [
        (body, ""),
        (body, failed_signature),
        (body.replace(b"64000", b"1"), signature),
        (failed.replace(b"failed", b"paid"), failed_signature),
    ]:
        with pytest.raises(BadNotice):
            provider.verify(forged, with_signature)
    with pytest.raises(BadNotice):
        MockProvider().verify(body, signature)  # another server's key


def test_every_process_with_the_secret_signs_alike() -> None:
    """With Settings.mock_secret, a notice signed by one backend process is good in another."""
    payment = a_payment()
    notice = MockProvider(b"shared").finish(payment, "paid")
    assert MockProvider(b"shared").verify(notice.body, notice.signature).payment_id == payment.id
    assert checkout_api._mock("shared").verify(notice.body, notice.signature).outcome == "paid"


# The webhook, as a real provider calls it


def test_nothing_unlocks_until_the_notice_arrives(client: TestClient) -> None:
    sign_in(client, kind="guest")
    payment = start(client, "sidera20").json()["id"]
    chosen = choose(client, payment)
    # The buyer is back before the provider has told the server.
    assert (chosen.status_code, chosen.json()["status"]) == (202, "pending")
    assert status_of(client, payment) == "pending"
    assert locked(client)
    [(delay, _, notice)] = held(client).take()
    assert delay == 0
    answer = notify(client, notice)
    assert (answer.status_code, answer.json()) == (200, {"status": "paid"})
    assert status_of(client, payment) == "paid"
    assert access(client)["paid"] is True


def test_a_late_notice_still_unlocks(client: TestClient) -> None:
    paid_reports(client, mock_late_seconds=7)
    sign_in(client, kind="guest")
    payment = start(client).json()["id"]
    choose(client, payment, delivery="late")
    [(delay, _, notice)] = held(client).take()
    assert delay == 7
    assert status_of(client, payment) == "pending"
    notify(client, notice)
    assert status_of(client, payment) == "paid"


def test_the_same_notice_twice_makes_one_order(client: TestClient, orders: OrderStore) -> None:
    user = sign_in(client, kind="guest")
    payment = start(client).json()["id"]
    choose(client, payment, delivery="twice")
    sent = held(client).take()
    assert [delay for delay, _, _ in sent] == [0, 2]
    assert sent[0][2] == sent[1][2]
    for _, _, notice in sent:
        assert notify(client, notice).json() == {"status": "paid"}
    assert orders.paid_count(user) == 1


def test_a_notice_for_another_amount_is_refused(client: TestClient) -> None:
    sign_in(client, kind="guest")
    payment = start(client, "sidera20").json()["id"]
    choose(client, payment, delivery="wrong_amount")
    [(_, _, notice)] = held(client).take()
    assert notify(client, notice).status_code == 400
    assert status_of(client, payment) == "pending"
    assert locked(client)


def test_the_webhook_takes_only_the_providers_notices(client: TestClient) -> None:
    sign_in(client, kind="guest")
    payment = start(client).json()["id"]
    choose(client, payment)
    [(_, _, notice)] = held(client).take()
    forged = [
        Signed(notice.body, "0" * 64),
        Signed(notice.body.replace(b'"paid"', b'"failed"'), notice.signature),
        MockProvider().finish(a_payment(), "paid"),  # another key
        checkout_api._mock("").finish(  # signed right, for a payment that does not exist
            a_payment(), "paid"
        ),
    ]
    for wrong in forged:
        assert notify(client, wrong).status_code == 400
    webhook = TestClient(client.app)
    assert webhook.post("/v1/payments/mock/notify", content=notice.body).status_code == 422
    assert status_of(client, payment) == "pending"
    # With the provider off, there is no webhook either.
    paid_reports(client, payment_provider="off")
    assert notify(client, notice).status_code == 404
    assert status_of(client, payment) == "pending"


def test_without_a_webhook_address_the_notice_is_handed_over(client: TestClient) -> None:
    """Settings.mock_notify_url empty: the server receives its own notices, with no network."""
    sign_in(client, kind="guest")
    payment = start(client).json()["id"]
    choose(client, payment, delivery="wrong_amount")
    [(_, deliver, refused)] = held(client).take()
    deliver(refused)  # refused, and only logged: nothing to raise to
    assert status_of(client, payment) == "pending"
    choose(client, payment)
    [(_, deliver, notice)] = held(client).take()
    deliver(notice)
    assert status_of(client, payment) == "paid"


def test_with_a_webhook_address_the_notice_is_posted_there(client: TestClient) -> None:
    paid_reports(client, mock_notify_url="https://site.example/api/v1/payments/mock/notify")
    sign_in(client, kind="guest")
    choose(client, start(client).json()["id"])
    [(_, deliver, _)] = held(client).take()
    assert deliver.__qualname__.startswith("post_to")


# Signing in afterwards


def test_a_guest_who_links_google_keeps_the_report(client: TestClient) -> None:
    """Supabase adds Google to the same user, so the id does not change."""
    guest = sign_in(client, kind="guest")
    finish(client, start(client).json()["id"])
    client.headers.update(bearer(token(guest, anonymous=False)))
    found = access(client)
    assert (found["account"], found["paid"], found["features"]) == ("google", True, PAID)


def test_a_guests_unlocked_reports_join_an_existing_google_account(
    client: TestClient, orders: OrderStore, chapters: ChapterStore
) -> None:
    google_id, guest_id = str(uuid.uuid4()), str(uuid.uuid4())
    google = browser(client, google_id, anonymous=False)
    guest = browser(client, guest_id)
    # The Google account already keeps the match, free.
    kept = google.post("/v1/saved", json=porondam()).json()
    assert kept["expires_at"] is not None
    # The guest pays for a chart and unlocks the same match with a code.
    finish(guest, start(guest).json()["id"])
    assert guest.post("/v1/saved", json=hadahan()).json()["paid"] is True
    assert unlock(guest, "pamudu", porondam()).status_code == 200
    order = orders.paid_order(guest_id, "porondam", checkout_hash(porondam()))
    assert order is not None
    chapters.keep(order.id, guest_id, "en", "match.summary", "Kept.")

    assert merge(client, google_id, token(guest_id)).status_code == 200
    assert access(google)["features"] == PAID
    assert access(google, porondam())["features"] == PAID
    assert orders.paid_count(google_id) == 2
    assert orders.paid_count(guest_id) == 0
    listed = google.get("/v1/saved").json()["reports"]
    assert [(item["paid"], item["expires_at"]) for item in listed] == [(True, None)] * 2
    # The chapters are the account's: deleting the account takes them away.
    assert chapters.kept(order.id, "en") == {"match.summary": "Kept."}
    chapters.forget_user(google_id)
    assert chapters.kept(order.id, "en") == {}


def test_a_report_both_paid_for_stays_one_order(client: TestClient, orders: OrderStore) -> None:
    google_id, guest_id = str(uuid.uuid4()), str(uuid.uuid4())
    google = browser(client, google_id, anonymous=False)
    guest = browser(client, guest_id)
    assert unlock(google, "pamudu").status_code == 200
    finish(guest, start(guest).json()["id"])
    for _ in range(2):  # and once more, as after a lost answer
        assert merge(client, google_id, token(guest_id)).status_code == 200
    assert orders.paid_count(google_id) == 1
    assert access(google)["paid"] is True


def checkout_hash(report: dict[str, Any]) -> str:
    parsed: HadahanReport | PorondamReport = TypeAdapter(
        HadahanReport | PorondamReport
    ).validate_python(report)
    return input_hash(parsed.model_dump(mode="json"))


def test_a_guest_with_an_unlocked_report_gets_its_chat(client: TestClient) -> None:
    paid_reports(client, chat_key="k", chat_free_per_week=2)
    sign_in(client, kind="guest")
    asker = {"browser": "b" * 32, "address": "203.0.113.7"}
    key = {"X-Chat-Key": "k"}
    before = client.post("/v1/chat/status", json=asker, headers=key).json()
    assert (before["mode"], before["report"]) == ("free", None)
    finish(client, start(client).json()["id"])
    # The page learns the report's order from the paid check, and the chat sends it.
    order = access(client)["order_id"]
    assert order
    on_report = {**asker, "report": order}
    after = client.post("/v1/chat/status", json=on_report, headers=key).json()
    assert (after["mode"], after["report"]["questions_total"]) == ("paid", 20)


def test_deleting_the_account_forgets_its_payments(client: TestClient, orders: OrderStore) -> None:
    user = sign_in(client, kind="guest")
    payment = start(client).json()["id"]
    assert client.delete("/v1/me").status_code == 204
    assert orders.payment(user, payment) is None


def test_the_courier_posts_each_notice_to_the_webhook() -> None:
    """The real sender: on its own thread, an HTTP POST with the signature and nothing else."""
    import http.server
    import threading

    arrived: list[tuple[bytes, str | None, str | None]] = []
    done = threading.Event()

    class Webhook(http.server.BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            body = self.rfile.read(int(self.headers["content-length"]))
            arrived.append((body, self.headers[SIGNATURE], self.headers["X-Access-Key"]))
            self.send_response(200)
            self.end_headers()
            done.set()

        def log_message(self, *args: Any) -> None:
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Webhook)
    threading.Thread(target=server.handle_request, daemon=True).start()
    try:
        notice = MockProvider().finish(a_payment(), "paid")
        url = f"http://127.0.0.1:{server.server_port}/api/v1/payments/mock/notify"
        mock_provider.Courier().send(mock_provider.post_to(url), [(0.0, notice)])
        assert done.wait(5)
    finally:
        server.server_close()
    assert arrived == [(notice.body, notice.signature, None)]


@pytest.mark.parametrize("webhook", [True, False])
def test_confirming_payment_upgrades_a_saved_copy_without_returning_to_the_tab(
    client: TestClient, webhook: bool
) -> None:
    # The browser that approved the payment never comes back. There is still a
    # saved copy under this account, and a different account has a free one.
    sign_in(client, "guest")
    other = TestClient(client.app)
    sign_in(other)
    before = other.post("/v1/saved", json=hadahan()).json()
    payment = start(client).json()["id"]
    headers = {"X-Sidera-Payment": payment}
    copy = client.post("/v1/saved", json=hadahan(), headers=headers).json()
    assert copy["paid"] is False
    choose(client, payment, delivery="twice")
    assert locked(client)
    for _, deliver, notice in held(client).take():
        if webhook:
            assert notify(client, notice).status_code == 200
        else:
            deliver(notice)
    saved = client.get("/v1/saved").json()["reports"]
    assert len(saved) == 1
    assert saved[0]["paid"] and saved[0]["expires_at"] is None
    assert saved[0]["id"] == copy["id"]
    current = client.get(f"/v1/payments/{payment}").json()
    assert current["saved_id"] == copy["id"]
    assert current["order_id"] == access(client)["order_id"]
    assert other.get(f"/v1/payments/{payment}").status_code == 404
    assert other.get(f"/v1/saved/{before['id']}").json()["paid"] is False


def test_only_the_buyers_exact_report_can_be_kept_for_a_payment(client: TestClient) -> None:
    sign_in(client, "guest")
    other = TestClient(client.app)
    sign_in(other)
    payment = start(client).json()["id"]
    headers = {"X-Sidera-Payment": payment}
    assert other.post("/v1/saved", json=hadahan(), headers=headers).status_code == 404
    mismatch = client.post("/v1/saved", json=hadahan(name="Other"), headers=headers)
    assert mismatch.status_code == 409
    assert client.get("/v1/saved").json()["reports"] == []
    assert other.get("/v1/saved").json()["reports"] == []


def test_late_payment_does_not_restore_a_copy_the_user_removed(client: TestClient) -> None:
    sign_in(client)
    payment = start(client).json()["id"]
    copy = client.post("/v1/saved", json=hadahan(), headers={"X-Sidera-Payment": payment}).json()
    choose(client, payment, delivery="late")
    assert client.delete(f"/v1/saved/{copy['id']}").status_code == 204
    for _, _, notice in held(client).take():
        assert notify(client, notice).status_code == 200
    assert not locked(client)
    assert client.get("/v1/saved").json()["reports"] == []
    assert client.get(f"/v1/payments/{payment}").json()["saved_id"] is None
