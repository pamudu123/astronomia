"""Birth chart (hadahan) endpoints."""

import datetime as dt
import pathlib
from dataclasses import dataclass
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Path, status
from pydantic import BaseModel, Field, StrictBool

from app.api.birth import BirthInput, ResolvedBirth, resolve_birth
from app.api.deps import PlacesDb, SettingsDep
from app.api.guardian import MISSING, is_child, record_consent
from app.api.instant import Instant
from app.api.timeresolve import TimeResolveResponse
from app.engine.birthtable import BirthTable, birth_table
from app.engine.chart import Chart, Point, TimeSensitivity, compute_chart
from app.engine.dasha import DashaTimeline, Period, vimshottari
from app.engine.ephemeris import SwissEphemeris
from app.engine.kuja import KujaResult, kuja_dosha, load_rules
from app.engine.zodiac import NAKSHATRA, RASHI, Body
from app.explain.labels import Lang, labels, reason

router = APIRouter(tags=["hadahan"])
EPHEMERIS = SwissEphemeris()


# ---------- response models ----------


class PointOut(BaseModel):
    longitude: float
    sign: str
    sign_number: int
    degree: float
    nakshatra: str
    nakshatra_number: int
    pada: int
    navamsha_sign: str

    @classmethod
    def of(cls, point: Point) -> "PointOut":
        return cls(
            longitude=round(point.longitude, 6),
            sign=RASHI[point.sign],
            sign_number=point.sign + 1,
            degree=round(point.degree, 6),
            nakshatra=NAKSHATRA[point.nakshatra],
            nakshatra_number=point.nakshatra + 1,
            pada=point.pada,
            navamsha_sign=RASHI[point.navamsha_sign],
        )


class PlanetOut(PointOut):
    body: Body
    house: int
    navamsha_house: int
    retrograde: bool


class TimeCheckOut(BaseModel):
    stable: bool
    lagna_changes_within: int | None
    nakshatra_changes_within: int | None
    pada_changes_within: int | None
    reason: str


class MethodOut(BaseModel):
    ayanamsa: str
    ayanamsa_degrees: float
    node: str
    house_system: str
    ephemeris: str


class ChartOut(BaseModel):
    utc: dt.datetime
    latitude: float
    longitude: float
    lagna: PointOut
    moon: PointOut
    planets: list[PlanetOut]
    time_check: TimeCheckOut
    method: MethodOut


class PeriodOut(BaseModel):
    lord: Body
    start: dt.datetime
    end: dt.datetime
    sub: list["PeriodOut"] = []


class DashaOut(BaseModel):
    system: Literal["vimshottari"] = "vimshottari"
    balance_years: float
    periods: list[PeriodOut]
    current: list[PeriodOut]


class KujaPointOut(BaseModel):
    point: str
    house: int
    counts: bool


class CancellationOut(BaseModel):
    id: str
    applies: bool
    facts: dict[str, str | int]
    reason: str


class KujaOut(BaseModel):
    rule_set: str
    provisional: bool
    present: bool
    strength: int
    reduced: bool
    houses: list[int]  # the houses where Mars counts, for drawing
    points: list[KujaPointOut]
    cancellations: list[CancellationOut]  # omitted from the free version (empty list)
    reasons: list[str]


class ChartResponse(BaseModel):
    status: str
    time: TimeResolveResponse
    chart: ChartOut | None


class LabelOut(BaseModel):
    key: str
    name: str


class BirthTableOut(BaseModel):
    """The almanac at the birth moment and the birth star's traditional groups."""

    weekday: LabelOut  # the Sinhala day, which begins at sunrise
    # The calendar date's weekday, only when it differs (a birth after midnight, before
    # sunrise). The match's weekday factor counts by the calendar date.
    calendar_weekday: LabelOut | None = None
    thithi: LabelOut
    yoga: LabelOut
    karana: LabelOut
    star: dict[str, LabelOut]  # gana, yoni, nadi, rajju, pakshi, bhuta, vruksha, gothra, linga
    rule_sets: list[str]
    provisional: bool


class HadahanResponse(ChartResponse):
    dasha: DashaOut | None
    kuja: KujaOut | None
    birth_table: BirthTableOut | None = None


class HadahanRequest(BirthInput):
    lang: Lang = "en"
    as_of: Instant | None = None  # "now" for the current dasha; for tests
    # Consent lasts for this calculation only. Never persist it or change an order key.
    guardian_consent: StrictBool | None = Field(default=None, exclude=True)

    def check_permission(self) -> None:
        if is_child(self.date) and not self.guardian_consent:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, MISSING)


# ---------- building responses ----------


def time_check_out(check: TimeSensitivity, lang: Lang) -> TimeCheckOut:
    changes = (
        ("time_lagna", check.lagna_changes_within),
        ("time_nakshatra", check.nakshatra_changes_within),
        ("time_pada", check.pada_changes_within),
    )
    lines = [reason(lang, key, {"minutes": n}) for key, n in changes if n is not None]
    lines.append(reason(lang, "time_stable" if check.stable else "time_verify"))
    return TimeCheckOut(
        stable=check.stable,
        lagna_changes_within=check.lagna_changes_within,
        nakshatra_changes_within=check.nakshatra_changes_within,
        pada_changes_within=check.pada_changes_within,
        reason=" ".join(lines),
    )


def chart_out(chart: Chart, lang: Lang) -> ChartOut:
    return ChartOut(
        utc=chart.utc,
        latitude=chart.latitude,
        longitude=chart.longitude,
        lagna=PointOut.of(chart.lagna),
        moon=PointOut.of(chart.moon),
        planets=[
            PlanetOut(
                **PointOut.of(p.point).model_dump(),
                body=p.body,
                house=p.house,
                navamsha_house=p.navamsha_house,
                retrograde=p.retrograde,
            )
            for p in chart.planets.values()
        ],
        time_check=time_check_out(chart.time_check, lang),
        method=MethodOut(
            ayanamsa=chart.method.ayanamsa,
            ayanamsa_degrees=round(chart.method.ayanamsa_degrees, 6),
            node=chart.method.node,
            house_system=chart.method.house_system,
            ephemeris=chart.method.ephemeris,
        ),
    )


def birth_table_out(table: BirthTable, lang: Lang) -> BirthTableOut:
    names = labels(lang)

    def label(group: str, key: str) -> LabelOut:
        return LabelOut(key=key, name=str(names.get(group, {}).get(key, key)))

    return BirthTableOut(
        weekday=label("weekday", table.weekday),
        calendar_weekday=(
            label("weekday", table.calendar_weekday)
            if table.calendar_weekday != table.weekday
            else None
        ),
        thithi=label("thithi", table.thithi),
        yoga=label("yoga", table.yoga),
        karana=label("karana", table.karana),
        star={group: label(group, key) for group, key in table.star.items()},
        rule_sets=list(table.rule_sets),
        provisional=table.provisional,
    )


def _period(period: Period, depth: int) -> PeriodOut:
    sub = [_period(p, depth - 1) for p in period.children] if depth > 1 else []
    return PeriodOut(lord=period.lord, start=period.start, end=period.end, sub=sub)


def dasha_out(timeline: DashaTimeline, now: dt.datetime) -> DashaOut:
    current = timeline.current(now)
    current_sub = current[1] if len(current) > 1 else None
    periods = []
    for main in timeline.periods:
        subs = [
            _period(sub, 2 if sub is current_sub else 1)  # third level only where we are now
            for sub in main.children
        ]
        periods.append(PeriodOut(lord=main.lord, start=main.start, end=main.end, sub=subs))
    return DashaOut(
        balance_years=round(timeline.balance_years, 4),
        periods=periods,
        current=[_period(p, 1) for p in current],
    )


def kuja_out(result: KujaResult, lang: Lang) -> KujaOut:
    reasons = [
        reason(lang, "kuja_present", {"house": p.house, "point": p.point})
        for p in result.points
        if p.counts
    ]
    if not result.present:
        reasons = [reason(lang, "kuja_absent")]
    elif result.reduced:
        reasons.append(reason(lang, "kuja_reduced"))
    cancellations = []
    for c in result.cancellations:
        code = f"kuja_cancel_{c.id}" if c.applies else f"kuja_not_{c.id}"
        cancellations.append(
            CancellationOut(
                id=c.id, applies=c.applies, facts=c.facts, reason=reason(lang, code, c.facts)
            )
        )
    return KujaOut(
        rule_set=result.rule_set,
        provisional=result.provisional,
        present=result.present,
        strength=result.strength,
        reduced=result.reduced,
        houses=list(load_rules()["houses"]),
        points=[KujaPointOut(point=p.point, house=p.house, counts=p.counts) for p in result.points],
        cancellations=cancellations,
        reasons=reasons,
    )


# ---------- endpoints ----------


@router.post("/v1/charts", response_model=ChartResponse)
def chart(body: HadahanRequest, db: PlacesDb) -> ChartResponse:
    birth = resolve_birth(body, db)
    if birth.utc is None:
        return ChartResponse(status=birth.time.status, time=birth.time, chart=None)
    result = compute_chart(EPHEMERIS, birth.utc, birth.latitude, birth.longitude)
    return ChartResponse(status="ok", time=birth.time, chart=chart_out(result, body.lang))


@dataclass(frozen=True)
class HadahanBuild:
    """The page's response, plus what only the PDF report needs."""

    response: HadahanResponse
    birth: ResolvedBirth
    chart: Chart | None


def build_hadahan(body: HadahanRequest, db: pathlib.Path) -> HadahanBuild:
    """The chart, vimshottari dasha and Kuja dosha for one birth."""
    birth = resolve_birth(body, db)
    if birth.utc is None:
        response = HadahanResponse(
            status=birth.time.status, time=birth.time, chart=None, dasha=None, kuja=None
        )
        return HadahanBuild(response, birth, None)
    result = compute_chart(EPHEMERIS, birth.utc, birth.latitude, birth.longitude)
    now = body.as_of or dt.datetime.now(dt.UTC)
    timeline = vimshottari(result.moon.longitude, result.utc)
    response = HadahanResponse(
        status="ok",
        time=birth.time,
        chart=chart_out(result, body.lang),
        dasha=dasha_out(timeline, now),
        kuja=kuja_out(kuja_dosha(result), body.lang),
        birth_table=birth_table_out(birth_table(EPHEMERIS, result, birth.time.timezone), body.lang),
    )
    return HadahanBuild(response, birth, result)


@router.post("/v1/hadahan", response_model=HadahanResponse)
def hadahan(body: HadahanRequest, db: PlacesDb, settings: SettingsDep) -> HadahanResponse:
    """The full birth chart page: chart, vimshottari dasha and Kuja dosha."""
    if is_child(body.date) and body.guardian_consent:
        record_consent("hadahan", body.lang)
    result = build_hadahan(body, db).response
    if settings.paid_reports and result.kuja:
        result.kuja.cancellations = []
    return result


@router.get("/v1/labels/{lang}", tags=["meta"])
def get_labels(lang: Annotated[Lang, Path()]) -> dict[str, Any]:
    """Names used by the hadahan and porondam pages, in one language."""
    table = labels(lang)
    keys = (
        "rashi",
        "nakshatra",
        "planet",
        "point",
        "kuja_rule",
        "house",
        "gana",
        "yoni",
        "nadi",
        "rajju",
        "gothra",
        "pakshi",
        "linga",
        "weekday",
        "varna",
        "bhuta",
        "vruksha",
        "porondam_factor",
        "porondam_theme",
        "marriage",  # the deeper checks of the full porondam report (docs/25)
    )
    return {key: table[key] for key in keys}
