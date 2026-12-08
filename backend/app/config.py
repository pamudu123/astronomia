"""Settings read from environment variables (prefix ASTRONOMIA_)."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.geo.build import DEFAULT_DB

# Writable folder for stored data (share links). Kept out of the source folders.
VAR_DIR = Path(__file__).resolve().parents[1] / "var"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="ASTRONOMIA_", env_file=".env", extra="ignore")

    environment: str = "development"
    log_level: str = "INFO"
    languages: tuple[str, ...] = ("si", "en")
    default_language: str = "en"
    # The place search index. Built on first use if missing or out of date.
    places_db: Path = DEFAULT_DB
    # Share links: where snapshots are kept, and for how many days a link stays open.
    shares_db: Path = VAR_DIR / "shares.sqlite"
    share_days: int = 30
    # Accounts and saved reports (docs/16), when SQLite is used.
    accounts_db: Path = VAR_DIR / "accounts.sqlite"
    # How many free reports one account (guest or Google) may keep at a time (docs/18, section
    # 3). Each is deleted 7 days after saving; paid reports count against paid_saved_limit.
    free_saved_limit: int = 20
    # How many new guest accounts one address may make in an hour.
    guests_per_hour: int = 30
    # Paid reports (docs/18). Off: everyone gets every feature, as before. On: the AI reading,
    # explain buttons, full detail and full PDF show only on reports the account paid for.
    # Switch it on once sign in (Supabase) is live: an unlocked report belongs to an account,
    # which a guest gets without being asked anything.
    paid_reports: bool = False
    # Orders and coupons, when SQLite is used.
    orders_db: Path = VAR_DIR / "orders.sqlite"
    # The buyer's country, for the price, when the request does not say (local runs, no
    # Vercel). Sri Lanka, where most buyers are.
    default_country: str = "LK"
    # Wrong coupon codes one account may try in an hour, and one network address: a new guest
    # is easy to make, so the account limit alone would not stop guessing. The address limit is
    # higher, since phones on one mobile network can share an address.
    coupon_misses_per_hour: int = 10
    coupon_misses_per_hour_address: int = 30
    # Payments one address may start in an hour.
    payments_per_hour: int = 30
    # How the part of a price a coupon does not cover is paid. No real provider is connected yet
    # (docs/15). "mock" is a stand-in that takes no money and lets the buyer choose how the
    # payment ends; it is refused in production. "off": nothing can be paid, so only a free code
    # unlocks a report. "auto": mock on a developer's own computer, off everywhere else.
    payment_provider: Literal["auto", "off", "mock"] = "auto"
    # The mock provider signs its notices with this key, as a real one signs with a secret it
    # shares with us. Secret: set in the host's dashboard. Empty: a new key each time the server
    # starts, which is enough for one process on a developer's computer.
    mock_secret: str = ""
    # Where the mock provider sends its notices, as a real provider calls a webhook: the site's
    # address, for example https://staging.example/api/v1/payments/mock/notify, so the call goes
    # through the site's forward and its staging password like a real one would. Empty: they are
    # handed to this server's notify step directly, without a network call.
    mock_notify_url: str = ""
    # How late the mock's "late" notice comes, in seconds.
    mock_late_seconds: float = Field(default=10.0, ge=0)
    # How many paid reports one account may keep: a safety limit, not a product one.
    paid_saved_limit: int = 1000
    # The AI chapters kept with paid reports (docs/17, section 6a), when SQLite is used.
    chapters_db: Path = VAR_DIR / "chapters.sqlite"
    # Astro chat limits (docs/18 section 5, docs/21). Chat usage, when SQLite is used.
    chat_db: Path = VAR_DIR / "chat.sqlite"
    # Shared with the website's server (CHAT_KEY) and the AI service (ASTRONOMIA_AGENT_CHAT_KEY):
    # only they may ask for a question or report its cost. Secret: set in the host's dashboard.
    # Empty: the chat endpoints answer 503 and the website runs the chat without limits.
    chat_key: str = ""
    # Free questions a week per browser. The week starts at the browser's first question.
    # They work on every page except a paid report's own page.
    chat_free_per_week: int = Field(default=3, ge=0)
    # Free questions a week from one network address, the quiet limit behind cleared cookies.
    chat_network_per_week: int = Field(default=10, ge=0)
    # Messages a minute from one browser or account.
    chat_burst_per_minute: int = Field(default=5, ge=1)
    # The longest message, in characters.
    chat_max_length: int = Field(default=1000, ge=1)
    # What the whole site's free questions may cost in a day (US dollars). A report's chat is
    # not affected. The day is the site's day: midnight to midnight in Sri Lanka.
    chat_free_daily_usd: float = Field(default=5.0, ge=0)
    # The questions each paid report comes with, counted one by one. They work only while that
    # report is open, and are kept until used.
    chat_report_questions: int = Field(default=20, ge=0)
    # What an average answer costs (US dollars): stands in for an answer whose cost has not
    # arrived yet (the site's daily ceiling) and for one that was stopped part way.
    chat_answer_usd: float = Field(default=0.01, gt=0)
    # The hard ceiling: what one account's chat may cost in a day, whatever its allowance.
    chat_account_daily_usd: float = Field(default=1.0, ge=0)
    chat_time_zone: str = "Asia/Colombo"
    # Feedback from the site's Feedback page (docs/27), when SQLite is used.
    feedback_db: Path = VAR_DIR / "feedback.sqlite"
    # Messages one network may send in an hour.
    feedback_per_hour: int = Field(default=5, ge=1)
    # The owner's Google Sheet: the address of its Apps Script web app (docs/27), and the
    # secret it checks. Empty: feedback is kept in the database only. The secret is set in the
    # host's dashboard and in the script's properties, never here.
    feedback_sheet_url: str = ""
    feedback_sheet_secret: str = ""
    # The site's own addresses (for example https://sidera.lk). A request that changes stored
    # data must come from one of these, or from the address it was sent to.
    site_origins: tuple[str, ...] = ()
    # PostgreSQL for share links and accounts on hosts without a lasting disk. When empty,
    # SQLite is used. Required in production, where accounts must last.
    database_url: str = ""
    # Supabase Auth (docs/19): the project address, for the public keys that sign access tokens,
    # for example https://abcd.supabase.co. Empty: nobody can sign in.
    supabase_url: str = ""
    # Supabase's secret key (sb_secret_...), used only to delete a user from Supabase Auth when
    # they delete their account. Secret: set in the host's dashboard or backend/.env, never here.
    supabase_secret_key: str = ""
    # When set, every request except /healthz must carry this key in X-Access-Key.
    # Used to keep a staging backend private. Empty means open, as in local runs.
    access_key: str = ""

    @property
    def checkout(self) -> Literal["mock"] | None:
        """The payment provider in use, or None when nothing can be paid."""
        if self.payment_provider == "mock" and self.environment != "production":
            return "mock"
        if self.payment_provider == "auto" and self.environment == "development":
            return "mock"
        return None

    @property
    def secure_cookies(self) -> bool:
        """Cookies are https only everywhere but on a developer's own computer."""
        return self.environment != "development"


@lru_cache
def get_settings() -> Settings:
    return Settings()
