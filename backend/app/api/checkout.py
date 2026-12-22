"""Paying for what a coupon does not cover (docs/23).

- `POST /v1/checkout` starts a payment. The amount is worked out here, from the price list and the
  coupon, never taken from the page.
- `GET /v1/payments/{id}` is what the page asks while it waits for the result.
- `POST /v1/payments/{id}/mock` is the stand-in provider's test page (app/payments/mock.py): the
  buyer says how the payment ends, and the provider sends its notice. It takes no money.
- `POST /v1/payments/mock/notify` is the stand-in provider's webhook: where its signed notices
  arrive, as a real provider's will at its own.

The two mock endpoints are not there unless `Settings.checkout` is "mock".

A payment unlocks nothing until its provider's signed notice says it was paid: `_take` is the only
way there. A real provider's webhook will check its own signature and call the same `_take`.
"""

import logging
import uuid
from functools import lru_cache
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.api.deps import Accounts, Orders, PlacesDb
from app.api.paid import (
    PAYMENT_NOT_AVAILABLE,
    Country,
    Guard,
    PriceOut,
    buyer,
    buyer_network,
)
from app.api.report_requests import HadahanReport, PorondamReport
from app.api.saved import Current, RateLimit, SettingsDep, _new_report, same_site
from app.payments import BadNotice, Notice
from app.payments import mock as mock_provider
from app.payments.mock import Courier, Delivery, MockProvider, Signed
from app.store.orders import (
    AlreadyPaid,
    CouponRefused,
    NothingToPay,
    Outcome,
    Payment,
    PaymentStatus,
    WrongPayment,
)
from app.tiers.prices import ReportKind, price_for

router = APIRouter(tags=["paid"])

NO_PAYMENT = "no such payment"
BAD_NOTICE = "bad notice"

log = logging.getLogger(__name__)


@lru_cache
def _mock(secret: str) -> MockProvider:
    return MockProvider(secret.encode() or None)


def mock_payments(settings: SettingsDep) -> MockProvider:
    return _mock(settings.mock_secret)


@lru_cache
def mock_courier() -> Courier:
    return Courier()


@lru_cache
def _payment_limit(limit: int) -> RateLimit:
    return RateLimit(limit)


def payment_limit(settings: SettingsDep) -> RateLimit:
    return _payment_limit(settings.payments_per_hour)


class Checkout(BaseModel):
    report: Annotated[HadahanReport | PorondamReport, Field(discriminator="kind")]
    code: str | None = Field(default=None, max_length=100)


class PaymentOut(BaseModel):
    id: uuid.UUID
    kind: ReportKind
    status: PaymentStatus
    price: PriceOut  # before the coupon
    percent_off: int
    amount: PriceOut  # what is to be paid
    provider: Literal["mock"]
    # Only the authenticated buyer gets these. Never send them to the provider.
    order_id: str | None = None
    saved_id: str | None = None


class MockResult(BaseModel):
    outcome: Outcome
    # How the provider's notice reaches this server (app/payments/mock.py).
    delivery: Delivery = "now"


def _out(payment: Payment) -> PaymentOut:
    currency = payment.price.currency
    return PaymentOut(
        id=uuid.UUID(payment.id),
        kind=payment.report_kind,
        status=payment.status,
        price=PriceOut(amount=payment.price.amount, currency=currency),
        percent_off=payment.percent_off,
        amount=PriceOut(amount=payment.amount, currency=currency),
        provider="mock",
    )


async def _raw_body(request: Request) -> bytes:
    """The body exactly as sent: its signature is over these bytes."""
    return await request.body()


def _take(orders: Orders, provider: str, notice: Notice) -> Payment:
    """Acts on a notice whose signature was checked."""
    return orders.settle(
        provider,
        notice.payment_id,
        notice.outcome,
        notice.amount,
        notice.currency,
        notice.reference,
    )


def _confirmed(
    orders: Orders, accounts: Accounts, payment: Payment, viewer: str | None = None
) -> PaymentOut:
    """A provider may confirm after the tab closes. Finish the save on the server.
    Safe on repeated notices and on a later status check after a temporary store error.
    """
    result = _out(payment)
    if payment.status == "paid":
        receipt = orders.receipt(payment.id)
        if receipt:
            owner, order = receipt
            saved = accounts.confirm_purchase(owner, payment.report_hash, order)
            if owner == viewer:
                result.order_id, result.saved_id = order, saved
    return result


def _receive(orders: Orders, accounts: Accounts, provider: MockProvider, notice: Signed) -> Payment:
    """A notice from the mock provider, checked and acted on. Raises BadNotice or WrongPayment,
    and then nothing changes."""
    payment = _take(orders, mock_provider.NAME, provider.verify(notice.body, notice.signature))
    _confirmed(orders, accounts, payment)
    return payment


@router.post(
    "/v1/checkout",
    response_model=PaymentOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(same_site)],
    responses={
        401: {"description": "No account: the page makes a guest first"},
        402: {"description": "There is no way to pay yet (payment_not_available)"},
        409: {"description": "already_paid, nothing_to_pay, free_now, or why a coupon is refused"},
        429: {"description": "Too many wrong codes, or too many payments, in the last hour"},
    },
)
def start(
    body: Checkout,
    request: Request,
    session: Current,
    orders: Orders,
    guard: Guard,
    db: PlacesDb,
    country: Country,
    settings: SettingsDep,
    limiter: Annotated[RateLimit, Depends(payment_limit)],
) -> PaymentOut:
    """Starts a payment for one report. Nothing is unlocked by this."""
    user = buyer(session)
    if not settings.paid_reports:  # everyone has every feature: there is nothing to sell
        raise HTTPException(status.HTTP_409_CONFLICT, "free_now")
    if settings.checkout is None:
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, PAYMENT_NOT_AVAILABLE)
    code = (body.code or "").strip() or None
    if code:
        guard.check()
    if not limiter.allow(buyer_network(request)):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "too many payments")
    report = _new_report(body.report, db)  # nobody pays for a report that cannot be made
    kind = body.report.kind
    try:
        payment = orders.start_payment(
            user.id, code, kind, report.input_hash, price_for(kind, country), settings.checkout
        )
    except AlreadyPaid as error:
        raise HTTPException(status.HTTP_409_CONFLICT, "already_paid") from error
    except NothingToPay as error:
        raise HTTPException(status.HTTP_409_CONFLICT, "nothing_to_pay") from error
    except CouponRefused as refused:
        guard.refused(refused.reason)
        raise HTTPException(status.HTTP_409_CONFLICT, refused.reason) from refused
    return _out(payment)


def _mine(orders: Orders, session: Current, payment_id: uuid.UUID) -> Payment:
    payment = None
    if session.found is not None:
        payment = orders.payment(session.found.user.id, str(payment_id))
    if payment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, NO_PAYMENT)
    return payment


@router.get("/v1/payments/{payment_id}", response_model=PaymentOut)
def payment_status(
    payment_id: uuid.UUID, session: Current, orders: Orders, accounts: Accounts
) -> PaymentOut:
    """Where one of this account's payments stands."""
    payment = _mine(orders, session, payment_id)
    return _confirmed(orders, accounts, payment, session.found.user.id if session.found else None)


@router.post(
    "/v1/payments/{payment_id}/mock",
    response_model=PaymentOut,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(same_site)],
    responses={
        404: {"description": "No such payment, or the mock provider is off"},
        409: {"description": "The payment is over"},
    },
)
def finish_mock_payment(
    payment_id: uuid.UUID,
    body: MockResult,
    session: Current,
    orders: Orders,
    accounts: Accounts,
    settings: SettingsDep,
    provider: Annotated[MockProvider, Depends(mock_payments)],
    courier: Annotated[Courier, Depends(mock_courier)],
) -> PaymentOut:
    """The stand-in provider's page: ends a test payment as the buyer chose. Changes nothing
    here. The provider then tells this server with a signed notice, sent apart, as a real
    provider would, so the payment is still pending in the answer. No money is taken."""
    if settings.checkout != mock_provider.NAME:
        raise HTTPException(status.HTTP_404_NOT_FOUND, NO_PAYMENT)
    payment = _mine(orders, session, payment_id)
    if payment.provider != mock_provider.NAME:
        raise HTTPException(status.HTTP_404_NOT_FOUND, NO_PAYMENT)
    if payment.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, "payment_over")
    notices = provider.notices(payment, body.outcome, body.delivery, settings.mock_late_seconds)
    if settings.mock_notify_url:
        courier.send(mock_provider.post_to(settings.mock_notify_url), notices)
    else:

        def deliver(notice: Signed) -> None:
            try:
                _receive(orders, accounts, provider, notice)
            except (BadNotice, WrongPayment) as refused:
                log.warning("mock notice for %s refused: %s", payment.id, refused)

        courier.send(deliver, notices)
    return _out(payment)


@router.post(
    "/v1/payments/mock/notify",
    responses={
        400: {"description": "Not signed by the mock provider, or not the payment it names"},
        404: {"description": "The mock provider is off"},
    },
)
def mock_notify(
    request_body: Annotated[bytes, Depends(_raw_body)],
    signature: Annotated[str, Header(alias=mock_provider.SIGNATURE)],
    orders: Orders,
    accounts: Accounts,
    settings: SettingsDep,
    provider: Annotated[MockProvider, Depends(mock_payments)],
) -> dict[str, str]:
    """The stand-in provider's webhook. Called by the provider, never by a page: no account, no
    same site check. Only the signature counts. The same notice twice changes nothing."""
    if settings.checkout != mock_provider.NAME:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not found")
    try:
        payment = _receive(orders, accounts, provider, Signed(request_body, signature))
    except (BadNotice, WrongPayment) as refused:
        log.warning("mock notice refused: %s", refused)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, BAD_NOTICE) from refused
    return {"status": payment.status}
