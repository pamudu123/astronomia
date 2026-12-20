"""A parent or guardian's consent to use a child's birth details (docs/09).

The child tools refuse birth details without it. The evidence kept is one log line: the time,
the tool, the language and the version of the wording. Never the child's details, an account
or a network address, so the line says consent was given but not by whom.
"""

import datetime as dt
import logging
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status

logger = logging.getLogger("astronomia.consent")

# The wording beside the box (guardian in frontend/messages/*.json). Change both together.
WORDING = "2026-11-23"

MISSING = "a parent or guardian's consent is needed for a child's birth details"

Tool = Literal["baby_letters", "first_letters", "hadahan", "kendara"]
CHART_WORDING = "2026-12-21"


def is_child(born: dt.date, today: dt.date | None = None) -> bool:
    """Use the birthday in Sri Lanka, independently of a report's chosen date."""
    now = today or dt.datetime.now(ZoneInfo("Asia/Colombo")).date()
    return (now.year - born.year, now.month, now.day) < (18, born.month, born.day)


def require_adult(born: dt.date) -> None:
    if is_child(born):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "requires adult birth details")


def record_consent(tool: Tool, lang: str) -> None:
    version = CHART_WORDING if tool in ("hadahan", "kendara") else WORDING
    logger.info("guardian consent tool=%s wording=%s lang=%s", tool, version, lang)
