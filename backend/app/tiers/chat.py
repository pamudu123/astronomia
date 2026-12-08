"""The Astro chat rules (docs/18, section 5; docs/21): who may ask, and what is left.

- **Free:** 3 questions a week per browser, the week starting at its first question. They work
  on every page except a paid report's own page.
- **A paid report:** each paid report comes with its own 20 questions, counted one by one. They
  are kept until used and work only while that report is open, to ask about it. When they are
  used, the chat closes on that report; the report itself stays open to read. The free weekly
  questions are not used there.
- **Cost controls:** a burst limit per browser or account, a quiet weekly limit per network for
  free questions, a ceiling on what the whole site's free questions may cost in a day (report
  chat goes on), and a hard daily ceiling per account.

Everything here is a pure function of the counts (app/store/chat.py) and the settings, so the
tests can set any moment. Money is in millionths of a US dollar.
"""

import datetime as dt
import zoneinfo
from dataclasses import dataclass
from typing import Literal

from app.config import Settings
from app.store.chat import MINUTE, WEEK, Counts, Kind

Reason = Literal[
    "burst",  # too many messages in a minute
    "free_used",  # this week's free questions are used
    "report_used",  # the questions that came with the open report are used
    "network",  # the quiet per-network weekly limit
    "busy",  # the site's free chat has reached today's spending ceiling
    "account_day",  # the account's hard daily ceiling
]
MICROS = 1_000_000


def micros(usd: float) -> int:
    return round(usd * MICROS)


@dataclass(frozen=True)
class Verdict:
    kind: Kind | None  # the kind of question allowed, or None
    reason: Reason | None = None
    until: dt.datetime | None = None  # when the refusal ends, if it does


def day_start(settings: Settings, now: dt.datetime) -> dt.datetime:
    """The start of today on the site's calendar, in UTC."""
    local = now.astimezone(zoneinfo.ZoneInfo(settings.chat_time_zone))
    midnight = local.replace(hour=0, minute=0, second=0, microsecond=0)
    return midnight.astimezone(dt.UTC)


def next_day(settings: Settings, now: dt.datetime) -> dt.datetime:
    zone = zoneinfo.ZoneInfo(settings.chat_time_zone)
    local = now.astimezone(zone).date() + dt.timedelta(days=1)
    return dt.datetime.combine(local, dt.time(), tzinfo=zone).astimezone(dt.UTC)


def decide(settings: Settings, on_report: bool, counts: Counts) -> Verdict:
    """Whether the next question may be asked, and as which kind.

    `on_report`: the question is asked on a report this account paid for. Then only that
    report's questions count, never the free ones."""
    now = counts.now
    if counts.burst >= settings.chat_burst_per_minute:
        oldest = counts.burst_oldest or now
        return Verdict(None, "burst", oldest + MINUTE)

    if on_report:
        if counts.report_used >= settings.chat_report_questions:
            return Verdict(None, "report_used")
        if counts.paid_spent_today >= micros(settings.chat_account_daily_usd):
            return Verdict(None, "account_day", next_day(settings, now))
        return Verdict("paid")

    if counts.free_in_week >= settings.chat_free_per_week:
        week_ends = counts.week_start + WEEK if counts.week_start else None
        return Verdict(None, "free_used", week_ends)
    if counts.free_spent_today >= micros(settings.chat_free_daily_usd):
        return Verdict(None, "busy", next_day(settings, now))
    if counts.network_in_week >= settings.chat_network_per_week:
        oldest = counts.network_oldest or now
        return Verdict(None, "network", oldest + WEEK)
    return Verdict("free")


@dataclass(frozen=True)
class Summary:
    """What the chat shows: plain words, never tokens or money."""

    mode: Kind  # which kind the next question would be
    free_limit: int
    free_left: int
    free_resets: dt.datetime | None  # when this week's free questions come back
    # The open report's questions: None when no paid report is open.
    report_left: int | None
    report_total: int
    verdict: Verdict


def summary(settings: Settings, on_report: bool, counts: Counts) -> Summary:
    total = settings.chat_report_questions
    return Summary(
        mode="paid" if on_report else "free",
        free_limit=settings.chat_free_per_week,
        free_left=max(0, settings.chat_free_per_week - counts.free_in_week),
        free_resets=counts.week_start + WEEK if counts.week_start else None,
        report_left=max(0, total - counts.report_used) if on_report else None,
        report_total=total,
        verdict=decide(settings, on_report, counts),
    )
