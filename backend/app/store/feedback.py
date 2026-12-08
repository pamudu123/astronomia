"""Feedback from the site's Feedback page (docs/27): the text of each message.

The backend keeps the text here and passes the message on to the owner's Google Sheet
(app/feedback/sheet.py), which keeps any pictures. Pictures are never kept here. A message the
Sheet did not take keeps `sent_at` empty, so nothing sent is ever lost.

Each network may send a few messages an hour. The network is kept only as a keyed hash.

One class for both databases, as in chat.py: SQLite for local runs and tests, PostgreSQL
(Supabase) when ASTRONOMIA_DATABASE_URL is set, where the table is made by supabase/migrations/.
"""

import datetime as dt
import sqlite3
import threading
import uuid
import zlib
from collections.abc import Callable, Iterator, Sequence
from contextlib import AbstractContextManager, contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, get_args

from app.store import postgres

Clock = Callable[[], dt.datetime]
Kind = Literal["idea", "complaint", "problem", "payment", "other"]
KINDS: tuple[Kind, ...] = get_args(Kind)

TABLES = ("feedback",)
HOUR = dt.timedelta(hours=1)
# Kept for 12 months. On PostgreSQL a daily job also deletes older rows.
KEEP = dt.timedelta(days=365)


def _utc_now() -> dt.datetime:
    return dt.datetime.now(dt.UTC)


class TooMany(Exception):
    """This network has sent as many messages as it may this hour."""


@dataclass(frozen=True)
class NewFeedback:
    kind: Kind
    message: str
    email: str | None
    lang: Literal["en", "si"]
    page: str
    user_agent: str
    user_id: str | None
    network: str  # a keyed hash of the network address
    images: int


@dataclass(frozen=True)
class Feedback:
    id: str
    kind: Kind
    message: str
    email: str | None
    lang: str
    page: str
    user_agent: str
    user_id: str | None
    images: int
    created_at: dt.datetime
    sent_at: dt.datetime | None


@dataclass(frozen=True)
class _Dialect:
    placeholder: str
    schema: str | None

    def sql(self, statement: str) -> str:
        names = {n: f"{self.schema}.{n}" if self.schema else n for n in TABLES}
        return statement.format(**names).replace("?", self.placeholder)


_SQLITE = _Dialect(placeholder="?", schema=None)
_POSTGRES = _Dialect(placeholder="%s", schema=postgres.SCHEMA)

# SQLite only. PostgreSQL gets its table from supabase/migrations/.
_SQLITE_SCHEMA = [
    """CREATE TABLE IF NOT EXISTS feedback (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        message TEXT NOT NULL,
        email TEXT,
        lang TEXT NOT NULL,
        page TEXT NOT NULL DEFAULT '',
        user_agent TEXT NOT NULL DEFAULT '',
        user_id TEXT,
        network TEXT,
        images INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        sent_at TEXT,
        status TEXT NOT NULL DEFAULT 'new',
        note TEXT NOT NULL DEFAULT ''
    )""",
    "CREATE INDEX IF NOT EXISTS feedback_network ON feedback (network, created_at)",
    "CREATE INDEX IF NOT EXISTS feedback_created ON feedback (created_at)",
]

_COLUMNS = "id, kind, message, email, lang, page, user_agent, user_id, images, created_at, sent_at"


class FeedbackStore:
    """See `sqlite_feedback` and `postgres_feedback` for the two ways to make one."""

    def __init__(
        self,
        dialect: _Dialect,
        connect: Callable[[], AbstractContextManager[Any]],
        clock: Clock = _utc_now,
    ) -> None:
        self._d = dialect
        self._connect = connect
        self.clock = clock

    def _ts(self, value: dt.datetime) -> Any:
        value = value.astimezone(dt.UTC)
        return value.isoformat() if self._d is _SQLITE else value

    @staticmethod
    def _read_ts(value: Any) -> dt.datetime | None:
        if value is None:
            return None
        if isinstance(value, str):
            return dt.datetime.fromisoformat(value)
        stamp: dt.datetime = value
        return stamp.astimezone(dt.UTC)

    def _run(self, db: Any, statement: str, params: Sequence[Any] = ()) -> Any:
        return db.execute(self._d.sql(statement), tuple(params))

    def add(self, new: NewFeedback, per_hour: int) -> Feedback:
        """Keeps a message, unless its network already sent `per_hour` in the last hour
        (TooMany). Counting and keeping are one transaction, so messages sent at once cannot
        pass the limit together."""
        now = self.clock()
        with self._connect() as db:
            if self._d is _POSTGRES:  # SQLite has one writer at a time
                signed = zlib.crc32(new.network.encode()) - 2**31  # PostgreSQL's int4 is signed
                db.execute("SELECT pg_advisory_xact_lock(%s, %s)", (4, signed))
            (sent,) = self._run(
                db,
                "SELECT COUNT(*) FROM {feedback} WHERE network = ? AND created_at > ?",
                (new.network, self._ts(now - HOUR)),
            ).fetchone()
            if int(sent) >= per_hour:
                raise TooMany
            feedback_id = str(uuid.uuid4())
            self._run(
                db,
                "INSERT INTO {feedback} (id, kind, message, email, lang, page, user_agent, "
                "user_id, network, images, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    feedback_id,
                    new.kind,
                    new.message,
                    new.email,
                    new.lang,
                    new.page,
                    new.user_agent,
                    new.user_id,
                    new.network,
                    new.images,
                    self._ts(now),
                ),
            )
            self._run(db, "DELETE FROM {feedback} WHERE created_at < ?", (self._ts(now - KEEP),))
        return Feedback(
            id=feedback_id,
            kind=new.kind,
            message=new.message,
            email=new.email,
            lang=new.lang,
            page=new.page,
            user_agent=new.user_agent,
            user_id=new.user_id,
            images=new.images,
            created_at=now,
            sent_at=None,
        )

    def mark_sent(self, feedback_id: str) -> None:
        """The Google Sheet took the message."""
        with self._connect() as db:
            self._run(
                db,
                "UPDATE {feedback} SET sent_at = ? WHERE id = ?",
                (self._ts(self.clock()), feedback_id),
            )

    def get(self, feedback_id: str) -> Feedback | None:
        with self._connect() as db:
            row = self._run(
                db, f"SELECT {_COLUMNS} FROM {{feedback}} WHERE id = ?", (feedback_id,)
            ).fetchone()
        if row is None:
            return None
        return Feedback(
            id=str(row[0]),
            kind=row[1],
            message=row[2],
            email=row[3],
            lang=row[4],
            page=row[5],
            user_agent=row[6],
            user_id=None if row[7] is None else str(row[7]),
            images=int(row[8]),
            created_at=self._read_ts(row[9]) or self.clock(),
            sent_at=self._read_ts(row[10]),
        )

    def move_user(self, from_user: str, to_user: str) -> None:
        """For a guest who joined a Google account: their messages go with them."""
        with self._connect() as db:
            self._run(
                db, "UPDATE {feedback} SET user_id = ? WHERE user_id = ?", (to_user, from_user)
            )

    def forget_user(self, user_id: str) -> None:
        """Deletes an account's feedback (Delete account). PostgreSQL also does this itself."""
        with self._connect() as db:
            self._run(db, "DELETE FROM {feedback} WHERE user_id = ?", (user_id,))


def sqlite_feedback(path: Path, clock: Clock = _utc_now) -> FeedbackStore:
    """A store in a SQLite file, making its table if it is not there yet."""
    path.parent.mkdir(parents=True, exist_ok=True)
    lock = threading.Lock()

    @contextmanager
    def connect() -> Iterator[sqlite3.Connection]:
        with lock:
            db = sqlite3.connect(path)
            try:
                with db:  # commits, or rolls back on error
                    yield db
            finally:
                db.close()

    with connect() as db:
        for statement in _SQLITE_SCHEMA:
            db.execute(statement)
    return FeedbackStore(_SQLITE, connect, clock)


def postgres_feedback(url: str, clock: Clock = _utc_now) -> FeedbackStore:
    """A store in the `sidera` schema. Raises MissingTables when the migration is not applied."""
    postgres.require_tables(url, TABLES)
    return FeedbackStore(_POSTGRES, lambda: postgres.connect(url), clock)
