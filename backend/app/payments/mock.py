"""A stand-in payment provider, until a real one is connected. It takes no money.

It behaves as a hosted payment page does. The buyer chooses on a test page how the payment ends.
The provider then tells this server so with a notice it signs, sent apart from the buyer's browser
as a real provider's webhook is: it may come at once, late, twice, or not match the payment at all,
as the buyer chose. The notice goes through the same check and the same `settle` a real one will.

It is off in production (Settings.checkout), and its orders say `mock`, so they can be told from
real sales and voided.
"""

import hashlib
import hmac
import json
import logging
import secrets
import threading
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from app.payments import BadNotice, Notice
from app.store.orders import Outcome, Payment

NAME = "mock"
# The header the notice's signature travels in.
SIGNATURE = "X-Mock-Signature"
TIMEOUT = 10

log = logging.getLogger(__name__)

# How the notice reaches this server, as the buyer chose on the test page:
# - now: soon after, as is usual;
# - late: after Settings.mock_late_seconds, while the buyer is already back and waiting;
# - twice: once, and again two seconds later, as a provider that retries does;
# - wrong_amount: for a different amount, which this server must refuse.
Delivery = Literal["now", "late", "twice", "wrong_amount"]
DELIVERIES: tuple[Delivery, ...] = ("now", "late", "twice", "wrong_amount")


@dataclass(frozen=True)
class Signed:
    """A notice as it is sent: the body and its signature."""

    body: bytes
    signature: str


class MockProvider:
    def __init__(self, key: bytes | None = None) -> None:
        # Without a key from the settings, a new one each time the server starts. It never leaves
        # the process.
        self._key = key or secrets.token_bytes(32)

    def _sign(self, body: bytes) -> str:
        return hmac.new(self._key, body, hashlib.sha256).hexdigest()

    def finish(self, payment: Payment, outcome: Outcome, amount: int | None = None) -> Signed:
        """The notice a provider would send once the buyer is done. `amount` makes it claim
        another amount than the payment's, to see that it is refused."""
        body = json.dumps(
            {
                "payment_id": payment.id,
                "outcome": outcome,
                "amount": payment.amount if amount is None else amount,
                "currency": payment.price.currency,
                "reference": f"mock-{secrets.token_hex(8)}",
            }
        ).encode()
        return Signed(body, self._sign(body))

    def notices(
        self, payment: Payment, outcome: Outcome, delivery: Delivery, late_seconds: float
    ) -> list[tuple[float, Signed]]:
        """What the provider sends for one ended payment: each notice, and how many seconds
        after the buyer's choice it goes."""
        if delivery == "wrong_amount":
            return [(0.0, self.finish(payment, outcome, payment.amount + 100))]
        notice = self.finish(payment, outcome)
        if delivery == "late":
            return [(late_seconds, notice)]
        if delivery == "twice":
            return [(0.0, notice), (2.0, notice)]
        return [(0.0, notice)]

    def verify(self, body: bytes, signature: str) -> Notice:
        """The notice, if this provider signed it. Raises BadNotice."""
        if not hmac.compare_digest(self._sign(body), signature):
            raise BadNotice("wrong signature")
        try:
            found = json.loads(body)
            notice = Notice(
                payment_id=str(found["payment_id"]),
                outcome=found["outcome"],
                amount=int(found["amount"]),
                currency=str(found["currency"]),
                reference=str(found["reference"]),
            )
        except (ValueError, KeyError, TypeError) as error:
            raise BadNotice("not a notice") from error
        if notice.outcome not in ("paid", "failed", "cancelled"):
            raise BadNotice("unknown outcome")
        return notice


# Sends one signed notice to wherever notices are received.
Deliver = Callable[[Signed], None]


def post_to(url: str) -> Deliver:
    """Sends notices to a webhook address, as a real provider does. Nothing more: no access key,
    no staging password, no cookies."""

    def deliver(notice: Signed) -> None:
        request = urllib.request.Request(
            url,
            data=notice.body,
            method="POST",
            headers={"content-type": "application/json", SIGNATURE: notice.signature},
        )
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT):
                pass
        except urllib.error.HTTPError as refused:
            log.warning("mock notice refused at the webhook: %s", refused.code)
        except OSError as error:
            log.warning("mock notice not delivered: %s", error)

    return deliver


class Courier:
    """Carries notices on their own threads, after their delays, so the buyer's request does not
    wait for them: as with a real provider, the buyer may be back before the notice is."""

    def send(self, deliver: Deliver, notices: list[tuple[float, Signed]]) -> None:
        for delay, notice in notices:
            timer = threading.Timer(delay, _safely, (deliver, notice))
            timer.daemon = True
            timer.start()


def _safely(deliver: Deliver, notice: Signed) -> None:
    try:
        deliver(notice)
    except Exception:
        log.exception("mock notice not delivered")
