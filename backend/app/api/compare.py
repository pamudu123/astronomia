"""Compare: the matches one person has, side by side (docs/18, section 7).

One person is fixed, as the bride or as the groom, and the matches that person has with
different partners are set beside each other: the score out of 20, the essential checks, the
Mars check, the life areas, and the factors that come out differently.

- Only paid porondam reports are compared: the one on the page (sent as its request, like the
  paid check) and matches this account keeps in My reports as paid. While paid reports are
  switched off on the server, every saved match counts, as with every other paid feature.
- "The same person" means the same birth date, time and place on the same side. Names are not
  looked at: people type them differently. A match made from a birth star has no birth details
  to compare, so it is never offered.
- Nothing is compared without `consent`: every adult in the chosen reports agreed. It is asked
  each time, and a line is logged without names, as for a guardian's consent.
- Each match is worked out again by the engine from its saved request, so every column follows
  the same rules. Nothing comes from numbers the browser sends.
- The AI comparison is written from this endpoint's answer by the website's server
  (frontend/app/api/compare), kept once per set of matches and language, and given back here
  as `reading`. Only that server may keep it, with the key it shares with the backend.

The comparison never ranks the matches and never says whom to marry (the terms; docs/17).
"""

import hashlib
import logging
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field, ValidationError

from app.api.chat import chat_key
from app.api.deps import Accounts, Chapters, Orders, PlacesDb
from app.api.porondam import (
    FactorOut,
    FullPerson,
    PersonOut,
    PorondamRequest,
    PorondamResponse,
    Role,
    build_porondam,
)
from app.api.report_requests import NEEDS_CHOICE, PorondamReport
from app.api.saved import (
    PRIVATE,
    Current,
    CurrentSession,
    SettingsDep,
    input_hash,
    same_site,
)
from app.config import Settings
from app.explain.labels import Lang, labels
from app.store.accounts import AccountStore, SavedSummary
from app.store.orders import OrderStore

router = APIRouter(tags=["compare"])
logger = logging.getLogger("astronomia.consent")

# The wording version: change it when the sentence people agree to changes.
WORDING = "compare-v1"
# Besides the match on the page. Four columns is what a phone can still show.
MAX_OTHERS = 3
NOT_FOUND = "no such match to compare"
NOT_PAID = "compare is part of the full report"
NOT_SAME = "the matches do not share this person"

# softened: does not agree, but a traditional exception softens it. Not counted, like "not".
State = Literal["agree", "medium", "softened", "not", "unchecked"]


# What makes two entries the same person


def person_key(person: object) -> tuple[Any, ...] | None:
    """The birth date, time and place. None for a birth star only: nothing to compare."""
    if not isinstance(person, FullPerson):
        return None
    return (
        person.date,
        person.time.replace(second=0, microsecond=0),
        person.place_id,
        person.latitude,
        person.longitude,
        person.timezone,
        person.fold or 0,
    )


def _other(role: Role) -> Role:
    return "groom" if role == "bride" else "bride"


# Shapes


class CandidatesIn(BaseModel):
    report: PorondamReport


class Candidate(BaseModel):
    id: uuid.UUID  # the saved report
    partner: str  # the other person's name, as typed; may be empty
    passed: int
    total: int


class Side(BaseModel):
    """The matches that share the person on one side of the report on the page."""

    role: Role
    name: str
    matches: list[Candidate]


class CandidatesOut(BaseModel):
    """Empty when there is nothing to compare: the page then shows no compare card."""

    sides: list[Side]
    max_others: int


class CompareIn(BaseModel):
    report: PorondamReport
    role: Role  # which person stays the same
    others: list[uuid.UUID] = Field(min_length=1, max_length=MAX_OTHERS)
    # Every adult in these reports agreed to the comparison. Asked each time.
    consent: Literal[True]
    lang: Lang = "en"


class PersonSummary(BaseModel):
    name: str
    birth_star: str
    pada: int
    moon_sign: str
    rising_sign: str | None


class FactorLine(BaseModel):
    id: str
    name: str
    meaning: str
    state: State
    # Given where the matches differ, and for the essential checks.
    reason: str | None = None
    softened_by: list[str] = []


class ThemeLine(BaseModel):
    id: str
    name: str
    agree: int
    counted: int


class MarsCheck(BaseModel):
    person: bool  # the person who stays the same shows Kuja dosha
    partner: bool
    comparison: str


class MatchColumn(BaseModel):
    # "A" is the match on the page, then "B", "C", "D". The AI comparison uses these letters
    # and never the names.
    label: str
    id: uuid.UUID | None  # the saved report to open; None for the match on the page
    partner: PersonSummary
    agree: int
    counted: int
    summary: str
    provisional: bool
    quick_match: bool
    essential_checks: list[FactorLine]
    factors: list[FactorLine]
    themes: list[ThemeLine]
    mars_check: MarsCheck | None  # None: needs full birth details for both


class CompareOut(BaseModel):
    role: Role
    person: PersonSummary
    matches: list[MatchColumn]
    # Ids of the factors and essential checks that do not come out the same in every match.
    differing: list[str]
    # The AI comparison this set of matches keeps in this language, if it is written.
    reading: str | None
    # Whether a comparison written now is kept (paid matches, and the server's key is set).
    keeps: bool


class KeepIn(CompareIn):
    text: str = Field(min_length=1, max_length=8000)


class KeptOut(BaseModel):
    text: str


# Working it out


@dataclass(frozen=True)
class _Chosen:
    """One match of the comparison: its request, its saved id and the order that paid for it."""

    request: PorondamRequest
    saved_id: str | None
    order_id: str | None
    hash: str


def _report_hash(match: PorondamRequest) -> str:
    report = PorondamReport(kind="porondam", match=match)
    return input_hash(report.model_dump(mode="json"))


def _saved_matches(
    accounts: AccountStore, user_id: str, settings: Settings
) -> list[tuple[SavedSummary, PorondamRequest]]:
    """The saved matches that may be compared, newest first."""
    found = []
    for summary, request in accounts.saved_inputs(user_id, "porondam"):
        if settings.paid_reports and not summary.paid:
            continue
        try:
            report = PorondamReport.model_validate(request)
        except ValidationError:  # saved by an older version: left out, never an error
            continue
        found.append((summary, report.match))
    return found


def _page_allowed(
    orders: OrderStore, user_id: str, match: PorondamRequest, settings: Settings
) -> tuple[bool, str | None]:
    """Whether the match on the page may be compared, and the order that paid for it."""
    order = orders.paid_order(user_id, "porondam", _report_hash(match))
    return (order is not None or not settings.paid_reports), (order.id if order else None)


def _state(factor: FactorOut) -> State:
    if not factor.checked:
        return "unchecked"
    if not factor.passed:
        return "softened" if factor.softened_by else "not"
    return "medium" if factor.medium else "agree"


def _person(person: PersonOut, names: dict[str, Any]) -> PersonSummary:
    return PersonSummary(
        name=person.name,
        birth_star=names["nakshatra"][person.nakshatra],
        pada=person.pada,
        moon_sign=names["rashi"][person.rashi]["name"],
        rising_sign=names["rashi"][person.lagna]["name"] if person.lagna else None,
    )


def _line(factor: FactorOut, names: dict[str, Any]) -> FactorLine:
    label = names["porondam_factor"].get(factor.id, {})
    return FactorLine(
        id=factor.id,
        name=label.get("name", factor.id),
        meaning=label.get("meaning", ""),
        state=_state(factor),
        reason=factor.reason,
        softened_by=factor.softened_text,
    )


def _themes(factors: list[FactorOut], names: dict[str, Any]) -> list[ThemeLine]:
    """The life areas of the page's ring (frontend/lib/porondam.ts, groupFactors)."""
    lines = []
    placed: set[str] = set()
    for theme_id, theme in names["porondam_theme"].items():
        inside = [f for f in factors if f.id in theme["factors"] and f.id not in placed]
        placed.update(f.id for f in inside)
        if inside:
            agree = sum(f.checked and f.passed for f in inside)
            lines.append(
                ThemeLine(id=theme_id, name=theme["name"], agree=agree, counted=len(inside))
            )
    return lines


def _column(
    result: PorondamResponse, role: Role, label: str, saved_id: str | None, lang: Lang
) -> tuple[MatchColumn, PersonSummary]:
    names = labels(lang)
    match, kuja = result.match, result.kuja
    person, partner = getattr(result, role), getattr(result, _other(role))
    assert match is not None and person is not None and partner is not None
    mars = None
    if kuja is not None:
        mars = MarsCheck(
            person=getattr(kuja, role).present,
            partner=getattr(kuja, _other(role)).present,
            comparison=kuja.reason,
        )
    column = MatchColumn(
        label=label,
        id=uuid.UUID(saved_id) if saved_id else None,
        partner=_person(partner, names),
        agree=match.score.passed,
        counted=match.score.total,
        summary=match.summary_text,
        provisional=match.provisional,
        quick_match=partner.mode == "quick",
        essential_checks=[_line(f, names) for f in match.hard_checks],
        factors=[_line(f, names) for f in match.factors],
        themes=_themes([*match.factors, *match.hard_checks], names),
        mars_check=mars,
    )
    return column, _person(person, names)


def _differing(columns: list[MatchColumn]) -> list[str]:
    """Factors and essential checks whose state is not the same in every match."""
    states: dict[str, set[State]] = {}
    for column in columns:
        for line in [*column.essential_checks, *column.factors]:
            states.setdefault(line.id, set()).add(line.state)
    return [factor_id for factor_id, seen in states.items() if len(seen) > 1]


def _reading_id(role: Role, chosen: list[_Chosen]) -> str:
    """Names a set of matches, whichever of them the page shows. No birth details in it."""
    text = role + "".join(sorted(c.hash for c in chosen))
    return "compare." + hashlib.sha256(text.encode()).hexdigest()[:24]


def _anchor(chosen: list[_Chosen]) -> str | None:
    """The order the comparison is kept with. None unless every match was paid for."""
    orders = [c.order_id for c in chosen]
    return None if None in orders else min(o for o in orders if o is not None)


def _user(session: CurrentSession) -> str:
    if session.found is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "sign in first", headers=PRIVATE)
    return session.found.user.id


def _choose(
    body: CompareIn, user_id: str, accounts: AccountStore, orders: OrderStore, settings: Settings
) -> list[_Chosen]:
    """The match on the page and the saved ones asked for, each checked: this account's, paid
    for, and sharing the person on `role`."""
    key = person_key(getattr(body.report.match, body.role))
    if key is None:
        raise HTTPException(status.HTTP_409_CONFLICT, NOT_SAME)
    allowed, order_id = _page_allowed(orders, user_id, body.report.match, settings)
    if not allowed:
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, NOT_PAID)
    page_hash = _report_hash(body.report.match)
    chosen = [_Chosen(body.report.match, None, order_id, page_hash)]
    saved = {s.id: (s, match) for s, match in _saved_matches(accounts, user_id, settings)}
    for other in dict.fromkeys(str(o) for o in body.others):
        if other not in saved:
            # Another account's, a free one, or deleted: all the same answer.
            raise HTTPException(status.HTTP_404_NOT_FOUND, NOT_FOUND, headers=PRIVATE)
        summary, match = saved[other]
        match_hash = _report_hash(match)
        if person_key(getattr(match, body.role)) != key or match_hash == page_hash:
            raise HTTPException(status.HTTP_409_CONFLICT, NOT_SAME)
        order = accounts.order_of(user_id, summary.id)
        chosen.append(_Chosen(match, summary.id, order, match_hash))
    return chosen


def _compare(body: CompareIn, chosen: list[_Chosen], db: Path) -> CompareOut:
    columns = []
    person = None
    for index, item in enumerate(chosen):
        built = build_porondam(item.request.model_copy(update={"lang": body.lang}), db)
        if built.response.status != "ok":
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NEEDS_CHOICE)
        column, same = _column(built.response, body.role, "ABCD"[index], item.saved_id, body.lang)
        columns.append(column)
        person = person or same
    assert person is not None
    differing = _differing(columns)
    # A reason is long, and the same in every column where a factor comes out the same.
    for column in columns:
        for line in column.factors:
            if line.id not in differing:
                line.reason = None
    return CompareOut(
        role=body.role,
        person=person,
        matches=columns,
        differing=differing,
        reading=None,
        keeps=False,
    )


# Endpoints


@router.post("/v1/compare/candidates", response_model=CandidatesOut)
def candidates(
    body: CandidatesIn,
    session: Current,
    accounts: Accounts,
    orders: Orders,
    settings: SettingsDep,
    response: Response,
) -> CandidatesOut:
    """The saved matches that share the bride or the groom of the match on the page.

    A POST, so the birth details stay out of the address. Nothing is compared here."""
    response.headers.update(PRIVATE)
    nothing = CandidatesOut(sides=[], max_others=MAX_OTHERS)
    if session.found is None:
        return nothing
    user_id = session.found.user.id
    match = body.report.match
    allowed, _ = _page_allowed(orders, user_id, match, settings)
    if not allowed:
        return nothing
    page_hash = _report_hash(match)
    saved = _saved_matches(accounts, user_id, settings)
    sides = []
    for role in ("bride", "groom"):
        key = person_key(getattr(match, role))
        if key is None:
            continue
        found = [
            Candidate(
                id=uuid.UUID(summary.id),
                partner=str(summary.summary.get(_other(role), "")),
                passed=int(summary.summary.get("passed", 0)),
                total=int(summary.summary.get("total", 0)),
            )
            for summary, other in saved
            if person_key(getattr(other, role)) == key and _report_hash(other) != page_hash
        ]
        if found:
            sides.append(Side(role=role, name=getattr(match, role).name, matches=found))
    return CandidatesOut(sides=sides, max_others=MAX_OTHERS)


@router.post(
    "/v1/compare",
    response_model=CompareOut,
    dependencies=[Depends(same_site)],
    responses={
        402: {"description": "The match on the page is not paid for"},
        404: {"description": "A match asked for is not this account's, not paid, or gone"},
        409: {"description": "The matches do not share the person"},
        422: {"description": "No consent, or too many matches"},
    },
)
def compare(
    body: CompareIn,
    session: Current,
    accounts: Accounts,
    orders: Orders,
    chapters: Chapters,
    db: PlacesDb,
    settings: SettingsDep,
    response: Response,
) -> CompareOut:
    """The chosen matches side by side, from the engine, with the AI comparison if this set
    already keeps one."""
    response.headers.update(PRIVATE)
    user_id = _user(session)
    chosen = _choose(body, user_id, accounts, orders, settings)
    logger.info("compare consent matches=%d wording=%s lang=%s", len(chosen), WORDING, body.lang)
    out = _compare(body, chosen, db)
    anchor = _anchor(chosen)
    if anchor is not None:
        out.reading = chapters.kept(anchor, body.lang).get(_reading_id(body.role, chosen))
        out.keeps = bool(settings.chat_key)
    return out


@router.post("/v1/compare/reading/keep", response_model=KeptOut, dependencies=[Depends(chat_key)])
def keep_reading(
    body: KeepIn,
    session: Current,
    accounts: Accounts,
    orders: Orders,
    chapters: Chapters,
    settings: SettingsDep,
    response: Response,
) -> KeptOut:
    """Keeps the AI comparison of a set of paid matches. The first text stays, as with a
    report's chapters (app/api/chapters.py), and only the website's server may send one."""
    response.headers.update(PRIVATE)
    user_id = _user(session)
    chosen = _choose(body, user_id, accounts, orders, settings)
    anchor = _anchor(chosen)
    if anchor is None:
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, "not paid reports")
    text = chapters.keep(anchor, user_id, body.lang, _reading_id(body.role, chosen), body.text)
    return KeptOut(text=text)
