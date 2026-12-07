"""Wedding nakath finder, part of the couple's full porondam report (docs/07).

Every endpoint here calls wedding_access(), the one place for the paid check: the couple's
porondam report must be paid for, or paid reports switched off on the server.
Birth details travel in the body of a POST, never in the URL.
"""

import datetime as dt
import zoneinfo
from typing import Any, Literal, Self

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field, model_validator

from app.api.charts import EPHEMERIS
from app.api.deps import Orders, PlacesDb
from app.api.panchanga import LocalTimeOut, offset_label, time_out
from app.api.porondam import FullPerson, PorondamRequest, PorondamResponse, QuickPerson, _person
from app.api.report_requests import PorondamReport
from app.api.saved import Current, SettingsDep, input_hash
from app.api.timeresolve import TimeResolveResponse
from app.engine.panchanga import Place
from app.engine.wedding import (
    CEREMONIES,
    TARA_NAMES,
    Person,
    Suggestion,
    day_plan,
    find_dates,
    load_rules,
)
from app.engine.zodiac import RASHI
from app.explain.labels import Lang, labels
from app.geo.search import get_place
from app.reports.format import format_date
from app.tiers import report_access

router = APIRouter(tags=["wedding"])

COLOMBO = 1248991
WEDDING_LOCKED = "the wedding nakath finder is in the full report"
Ceremony = Literal["engagement", "poruwa", "homecoming"]


def _all_ceremonies() -> list[Ceremony]:
    return ["engagement", "poruwa", "homecoming"]


class WeddingRequest(BaseModel):
    bride: FullPerson | QuickPerson
    groom: FullPerson | QuickPerson
    # Where the ceremonies take place: its sunrise and lagna. Colombo when not given.
    place_id: int | None = None
    latitude: float | None = Field(default=None, gt=-90, lt=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    timezone: str | None = None
    months: Literal[3, 6, 12, 24] = 6
    ceremonies: list[Ceremony] = Field(default_factory=lambda: _all_ceremonies(), min_length=1)
    as_of: dt.date | None = None  # the first day to search; today when not given (for tests)
    lang: Lang = "en"

    @model_validator(mode="after")
    def one_place(self) -> Self:
        manual = [self.latitude, self.longitude, self.timezone]
        if self.place_id is not None and any(v is not None for v in manual):
            raise ValueError("give either place_id or latitude, longitude and timezone")
        if any(v is not None for v in manual) and any(v is None for v in manual):
            raise ValueError("give all of latitude, longitude and timezone")
        return self


class SuggestionOut(BaseModel):
    date: dt.date
    date_text: str
    weekday: str
    start: LocalTimeOut
    end: LocalTimeOut
    nakatha: str
    thithi: str
    lagna: str
    passes: list[str]  # every rule it passes, in plain words
    cautions: list[str]  # weaker points some sources raise
    score: float


class CeremonyOut(BaseModel):
    key: str
    name: str
    suggestions: list[SuggestionOut]
    none_text: str | None  # when nothing in the range passes


class WeddingPlaceOut(BaseModel):
    id: int | None
    name: str | None
    timezone: str
    offset: str


class WeddingResponse(BaseModel):
    status: str
    waiting_for: str | None = None
    time: TimeResolveResponse | None = None
    rule_set: str | None = None
    provisional: bool | None = None
    first: dt.date | None = None
    last: dt.date | None = None
    place: WeddingPlaceOut | None = None
    ceremonies: list[CeremonyOut] = []
    note: str | None = None


def wedding_access(
    body: WeddingRequest, session: Current, orders: Orders, settings: SettingsDep
) -> None:
    """Who may use the wedding nakath finder: whoever has this couple's full porondam report.

    The report is the same one POST /v1/reports/access asks about, so buying it once opens
    the finder too. While paid reports are switched off, everyone may use it.
    """
    report = PorondamReport(
        kind="porondam",
        match=PorondamRequest(bride=body.bride, groom=body.groom, lang=body.lang),
    )
    report_hash = input_hash(report.model_dump(mode="json"))
    user = session.found.user if session.found else None
    access = report_access(orders, user, "porondam", report_hash, settings.paid_reports)
    if not access.allows("wedding_dates"):
        raise HTTPException(
            status.HTTP_402_PAYMENT_REQUIRED, "the wedding nakath finder is in the full report"
        )


def resolve_place(
    place_id: int | None,
    latitude: float | None,
    longitude: float | None,
    timezone: str | None,
    db: Any,
    lang: Lang,
) -> tuple[Place, int | None, str | None]:
    """Where a ceremony takes place: coordinates and a time zone, a place id, or Colombo."""
    if latitude is not None and longitude is not None and timezone is not None:
        try:
            zoneinfo.ZoneInfo(timezone)
        except (zoneinfo.ZoneInfoNotFoundError, ValueError) as error:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "unknown time zone"
            ) from error
        return Place(latitude, longitude, timezone), None, None
    found = get_place(db, place_id if place_id is not None else COLOMBO)
    if found is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "unknown place")
    name = found.name_si if lang == "si" and found.name_si else found.name
    return Place(found.latitude, found.longitude, found.timezone), found.id, name


def _suggestion(item: Suggestion, lang: Lang, zone: zoneinfo.ZoneInfo) -> SuggestionOut:
    table = labels(lang)
    text = table["wedding"]
    house = table["house"]
    rashi = table["rashi"]
    thithi = table["thithi"][_thithi_key(item.thithi)]
    nakatha = table["nakshatra"][item.nakatha]
    weekday = table["weekday"][item.weekday]
    lagna = rashi[RASHI[item.lagna]]["name"]
    passes = [
        text["pass_nakatha"].format(nakatha=nakatha),
        text["pass_thithi"].format(thithi=thithi),
        text["pass_karana"].format(karana=table["karana"][item.karana]),
        text["pass_tara"].format(
            bride_tara=text["tara"][TARA_NAMES[item.taras[0] - 1]],
            groom_tara=text["tara"][TARA_NAMES[item.taras[1] - 1]],
        ),
        text["pass_chandra"].format(
            moon_sign=rashi[RASHI[item.moon_sign]]["name"],
            bride_house=house[item.moon_houses[0] - 1],
            groom_house=house[item.moon_houses[1] - 1],
        ),
        text["pass_planets"],
    ]
    if "weekday_weak" not in item.cautions:
        passes.insert(2, text["pass_weekday"].format(weekday=weekday))
    if item.rahu_kalaya is not None:
        start, end = (t.astimezone(zone).strftime("%H:%M") for t in item.rahu_kalaya)
        passes.append(text["pass_rahu"].format(start=start, end=end))
    if item.seventh_house_free:
        passes.append(text["pass_lagna"].format(lagna=lagna))
    values = {"weekday": weekday, "thithi": thithi, "yoga": table["yoga"][item.yoga]}
    cautions = [text[code].format(**values) for code in item.cautions]
    return SuggestionOut(
        date=item.day,
        date_text=format_date(item.day, lang),
        weekday=table["weekday"][item.weekday],
        start=time_out(item.start, zone),
        end=time_out(item.end, zone),
        nakatha=nakatha,
        thithi=thithi,
        lagna=lagna,
        passes=[_capital(line, lang) for line in passes],
        cautions=[_capital(line, lang) for line in cautions],
        score=round(item.score, 2),
    )


def _thithi_key(number: int) -> str:
    from app.engine.panchanga import THITHI_KEYS

    return THITHI_KEYS[number - 1]


def _capital(text: str, lang: Lang) -> str:
    return text[0].upper() + text[1:] if lang == "en" else text


@router.post("/v1/wedding-nakath", response_model=WeddingResponse)
def wedding_nakath(
    body: WeddingRequest, db: PlacesDb, session: Current, orders: Orders, settings: SettingsDep
) -> WeddingResponse:
    """Good dates and times for the engagement, the poruwa and the homecoming, with reasons."""
    wedding_access(body, session, orders, settings)
    people: dict[str, Person] = {}
    for role in ("bride", "groom"):
        found = _person(getattr(body, role), db, role)
        if isinstance(found, PorondamResponse):
            return WeddingResponse(status=found.status, waiting_for=role, time=found.time)
        moon = found[0]
        people[role] = Person(star=moon.nakshatra, moon_sign=moon.sign)
    place, place_id, name = resolve_place(
        body.place_id, body.latitude, body.longitude, body.timezone, db, body.lang
    )
    zone = zoneinfo.ZoneInfo(place.timezone)
    first = body.as_of or dt.datetime.now(zone).date()
    last = _add_months(first, body.months) - dt.timedelta(days=1)
    ceremonies = tuple(c for c in CEREMONIES if c in body.ceremonies)
    found_dates = find_dates(
        EPHEMERIS,
        place,
        first,
        (last - first).days + 1,
        ceremonies,
        people["bride"],
        people["groom"],
    )
    text = labels(body.lang)["wedding"]
    rules = load_rules()
    return WeddingResponse(
        status="ok",
        rule_set=str(rules["version"]),
        provisional=bool(rules["provisional"]),
        first=first,
        last=last,
        place=WeddingPlaceOut(
            id=place_id,
            name=name,
            timezone=place.timezone,
            offset=offset_label(dt.datetime.combine(first, dt.time(12), tzinfo=zone)),
        ),
        ceremonies=[
            CeremonyOut(
                key=ceremony,
                name=text["ceremony"][ceremony],
                suggestions=[_suggestion(item, body.lang, zone) for item in found_dates[ceremony]],
                none_text=None if found_dates[ceremony] else text["none"],
            )
            for ceremony in ceremonies
        ],
        note=text["note"],
    )


def _add_months(day: dt.date, months: int) -> dt.date:
    month = day.month - 1 + months
    year, month = day.year + month // 12, month % 12 + 1
    for last_day in (day.day, 30, 29, 28):
        try:
            return dt.date(year, month, last_day)
        except ValueError:
            continue
    raise ValueError("bad date")


# ---------- the other times of the poruwa day (docs/25) ----------

DayEvent = Literal["dressing", "leaving_home", "poruwa_down", "departure", "arrival"]


class DayPlanRequest(WeddingRequest):
    # The poruwa window the couple picked from the finder, as it gave it.
    poruwa_start: dt.datetime
    poruwa_end: dt.datetime

    @model_validator(mode="after")
    def poruwa_order(self) -> Self:
        if self.poruwa_start.tzinfo is None or self.poruwa_end.tzinfo is None:
            raise ValueError("poruwa times need a time zone")
        if not self.poruwa_start < self.poruwa_end <= self.poruwa_start + dt.timedelta(hours=12):
            raise ValueError("the poruwa window must end after it starts, within 12 hours")
        return self


class DayTimeOut(BaseModel):
    key: DayEvent
    name: str
    start: LocalTimeOut
    end: LocalTimeOut
    lagna: str
    bride_house: int  # the rising sign counted from the bride's Moon sign
    groom_house: int


class DayPlanResponse(BaseModel):
    status: str
    waiting_for: str | None = None
    time: TimeResolveResponse | None = None
    provisional: bool | None = None
    poruwa_start: LocalTimeOut | None = None
    poruwa_end: LocalTimeOut | None = None
    times: list[DayTimeOut] = []
    # Events with no good window in their range.
    missing: list[str] = []
    ring_text: str | None = None
    note: str | None = None


@router.post("/v1/wedding-nakath/day", response_model=DayPlanResponse)
def wedding_day_plan(
    body: DayPlanRequest, db: PlacesDb, session: Current, orders: Orders, settings: SettingsDep
) -> DayPlanResponse:
    """The other timed parts of the wedding day around a chosen poruwa window."""
    wedding_access(body, session, orders, settings)
    people: dict[str, Person] = {}
    for role in ("bride", "groom"):
        found = _person(getattr(body, role), db, role)
        if isinstance(found, PorondamResponse):
            return DayPlanResponse(status=found.status, waiting_for=role, time=found.time)
        moon = found[0]
        people[role] = Person(star=moon.nakshatra, moon_sign=moon.sign)
    place, _, _ = resolve_place(
        body.place_id, body.latitude, body.longitude, body.timezone, db, body.lang
    )
    zone = zoneinfo.ZoneInfo(place.timezone)
    start, end = body.poruwa_start.astimezone(dt.UTC), body.poruwa_end.astimezone(dt.UTC)
    times = day_plan(EPHEMERIS, place, start, end, people["bride"], people["groom"])
    table = labels(body.lang)
    text = table["wedding"]["day"]
    events = list(load_rules()["day_plan"]["events"])
    got = {t.event for t in times}
    return DayPlanResponse(
        status="ok",
        provisional=bool(load_rules()["day_plan"]["provisional"]),
        poruwa_start=time_out(start, zone),
        poruwa_end=time_out(end, zone),
        times=[
            DayTimeOut(
                key=t.event,
                name=text["event"][t.event],
                start=time_out(t.start, zone),
                end=time_out(t.end, zone),
                lagna=table["rashi"][RASHI[t.lagna]]["name"],
                bride_house=t.lagna_houses[0],
                groom_house=t.lagna_houses[1],
            )
            for t in times
        ],
        missing=[text["event"][e] for e in events if e not in got],
        ring_text=text["ring"],
        note=text["note"],
    )
