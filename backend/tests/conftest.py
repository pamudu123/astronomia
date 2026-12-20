import datetime as dt
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api import checkout, deps, paid, saved
from app.feedback.images import CleanImage
from app.feedback.sheet import SheetFailed
from app.geo.build import build
from app.main import create_app
from app.payments.mock import Courier, Deliver, Signed
from app.store.accounts import AccountStore, sqlite_accounts
from app.store.chapters import ChapterStore, sqlite_chapters
from app.store.chat import ChatStore, sqlite_chat
from app.store.feedback import Feedback, FeedbackStore, sqlite_feedback
from app.store.orders import OrderStore, sqlite_orders
from app.store.shares import ShareStore
from tests import auth


@pytest.fixture(scope="session")
def places_db(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Build the place index once per test run, in a temporary folder."""
    return build(tmp_path_factory.mktemp("geo") / "places.sqlite")


@pytest.fixture
def shares(tmp_path: Path) -> ShareStore:
    """A fresh share store for each test, in a temporary folder."""
    return ShareStore(tmp_path / "shares.sqlite")


@pytest.fixture
def accounts(tmp_path: Path) -> AccountStore:
    """A fresh account store for each test, in a temporary folder."""
    return sqlite_accounts(tmp_path / "accounts.sqlite")


class FakeAdmin:
    """Stands in for Supabase's admin API: remembers whom it was asked to delete."""

    def __init__(self) -> None:
        self.deleted: list[str] = []
        self.linked: set[str] = set()
        self.fail = False

    def is_guest(self, user_id: str) -> bool:
        return user_id not in self.linked

    def delete_user(self, user_id: str) -> None:
        if self.fail:
            raise OSError("supabase is down")
        self.deleted.append(user_id)


@pytest.fixture
def admin() -> FakeAdmin:
    return FakeAdmin()


@pytest.fixture
def orders(tmp_path: Path) -> OrderStore:
    """A fresh coupon and order store for each test, in a temporary folder."""
    return sqlite_orders(tmp_path / "orders.sqlite")


class Clock:
    """A clock the test moves by hand."""

    def __init__(self, now: dt.datetime) -> None:
        self.now = now

    def __call__(self) -> dt.datetime:
        return self.now

    def advance(self, **delta: float) -> None:
        self.now += dt.timedelta(**delta)


@pytest.fixture
def clock() -> Clock:
    # 10:00 in Sri Lanka on a Sunday.
    return Clock(dt.datetime(2026, 11, 22, 4, 30, tzinfo=dt.UTC))


@pytest.fixture
def chats(tmp_path: Path, clock: Clock) -> ChatStore:
    """A fresh chat usage store for each test, on the test's clock."""
    return sqlite_chat(tmp_path / "chat.sqlite", clock)


@pytest.fixture
def chapters(tmp_path: Path) -> ChapterStore:
    """A fresh store of paid reports' AI chapters for each test."""
    return sqlite_chapters(tmp_path / "chapters.sqlite")


class HeldCourier(Courier):
    """Keeps the mock provider's notices, instead of sending them on threads, until a test hands
    them on (tests/test_api_checkout.py)."""

    def __init__(self) -> None:
        self.held: list[tuple[float, Deliver, Signed]] = []

    def send(self, deliver: Deliver, notices: list[tuple[float, Signed]]) -> None:
        self.held += [(delay, deliver, notice) for delay, notice in notices]

    def take(self) -> list[tuple[float, Deliver, Signed]]:
        """What was sent, in the order it would arrive."""
        taken = sorted(self.held, key=lambda held: held[0])
        self.held = []
        return taken


@pytest.fixture
def feedbacks(tmp_path: Path, clock: Clock) -> FeedbackStore:
    """A fresh feedback store for each test, on the test's clock."""
    return sqlite_feedback(tmp_path / "feedback.sqlite", clock)


class FakeSheet:
    """Stands in for the owner's Google Sheet: remembers what it was sent."""

    def __init__(self) -> None:
        self.sent: list[tuple[Feedback, list[CleanImage]]] = []
        self.fail = False

    def send(self, feedback: Feedback, images: list[CleanImage]) -> None:
        if self.fail:
            raise SheetFailed("the sheet is down")
        self.sent.append((feedback, images))


@pytest.fixture
def sheet() -> FakeSheet:
    return FakeSheet()


@pytest.fixture
def client(
    places_db: Path,
    shares: ShareStore,
    accounts: AccountStore,
    admin: FakeAdmin,
    orders: OrderStore,
    chats: ChatStore,
    chapters: ChapterStore,
    feedbacks: FeedbackStore,
    sheet: FakeSheet,
) -> TestClient:
    app = create_app()
    app.dependency_overrides[deps.places_db] = lambda: places_db
    app.dependency_overrides[deps.share_store] = lambda: shares
    app.dependency_overrides[deps.account_store] = lambda: accounts
    app.dependency_overrides[deps.order_store] = lambda: orders
    app.dependency_overrides[deps.chat_store] = lambda: chats
    app.dependency_overrides[deps.chapter_store] = lambda: chapters
    app.dependency_overrides[deps.feedback_store] = lambda: feedbacks
    app.dependency_overrides[deps.feedback_sheet] = lambda: sheet
    limit = saved.RateLimit(30)
    app.dependency_overrides[saved.guest_limit] = lambda: limit
    misses, payments = saved.RateLimit(30), saved.RateLimit(30)
    app.dependency_overrides[paid.miss_limit] = lambda: misses
    app.dependency_overrides[checkout.payment_limit] = lambda: payments
    tokens = auth.checker()  # stand-in Supabase keys (tests/auth.py)
    app.dependency_overrides[deps.token_checker] = lambda: tokens
    app.dependency_overrides[deps.supabase_admin] = lambda: admin
    courier = HeldCourier()
    app.dependency_overrides[checkout.mock_courier] = lambda: courier
    return TestClient(app)
