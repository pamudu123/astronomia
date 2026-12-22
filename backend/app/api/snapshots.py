"""A finished result in both languages, kept by share links and saved reports.

The server works the result out again from the birth details, so what is kept always comes
from the engine and never from numbers sent by the browser. The snapshot holds the result, the
birth date, time and place line, and names. A share link can leave out the names, the birth
details, or both: those are then removed before anything is kept. It never holds the request
itself (place id, coordinates, time zone).
"""

import datetime as dt
from copy import deepcopy
from pathlib import Path
from typing import Any, Literal

from fastapi import HTTPException, status
from pydantic import BaseModel

from app.api.charts import (
    BirthTableOut,
    HadahanResponse,
    KujaOut,
    PeriodOut,
    TimeCheckOut,
    build_hadahan,
    time_check_out,
)
from app.api.porondam import PorondamResponse, build_porondam, match_summary
from app.api.report_requests import NEEDS_CHOICE, HadahanReport, PorondamReport
from app.api.timeresolve import TimeResolveResponse
from app.engine.chart import TimeSensitivity
from app.engine.zodiac import Body
from app.explain.labels import Lang, labels
from app.reports.format import coordinates_line, format_time, place_line

LANGS: tuple[Lang, ...] = ("en", "si")


class SnapshotHadahan(BaseModel):
    """A kept hadahan in one language."""

    name: str  # empty when hidden
    date: dt.date
    time: str  # "14:35"
    place: str
    result: HadahanResponse


# Explicit public fields so a new private chart field cannot appear on links by accident.
class SharedPoint(BaseModel):
    longitude: float | None
    degree: float | None
    sign: str
    sign_number: int
    nakshatra: str
    nakshatra_number: int
    pada: int
    navamsha_sign: str


class SharedPlanet(SharedPoint):
    body: Body
    house: int
    navamsha_house: int
    retrograde: bool


class SharedMethod(BaseModel):
    ayanamsa: str
    ayanamsa_degrees: float | None
    node: str
    house_system: str
    ephemeris: str


class SharedChart(BaseModel):
    utc: dt.datetime | None
    latitude: float | None
    longitude: float | None
    lagna: SharedPoint
    moon: SharedPoint
    planets: list[SharedPlanet]
    time_check: TimeCheckOut
    method: SharedMethod


class SharedDasha(BaseModel):
    system: Literal["vimshottari"] = "vimshottari"
    balance_years: float | None
    periods: list[PeriodOut]
    current: list[PeriodOut]
    current_lords: list[Body] = []


class SharedHadahanResult(BaseModel):
    status: str
    time: TimeResolveResponse | None
    chart: SharedChart | None
    dasha: SharedDasha | None
    kuja: KujaOut | None
    birth_table: BirthTableOut | None = None


class SharedHadahan(BaseModel):
    """A shared hadahan in one language."""

    name: str  # empty when hidden
    date: dt.date | None  # these three are None when birth details are hidden
    time: str | None
    place: str | None
    result: SharedHadahanResult


# What "birth details" means for a share link: every field that gives the birth date, clock
# time, time zone or place, at the top of the snapshot and inside the result.
def _hide_hadahan_birth(result: dict[str, Any]) -> None:
    result["time"] = None
    result["birth_table"] = None
    # Planet positions date a chart. The Moon's precise position and the first
    # period boundary together reveal the birth instant even without the balance.
    if chart := result.get("chart"):
        chart.update(utc=None, latitude=None, longitude=None)
        chart["method"]["ayanamsa_degrees"] = None
        for point in (chart["lagna"], chart["moon"], *chart["planets"]):
            point.update(longitude=None, degree=None)
    if dasha := result.get("dasha"):
        if dasha.get("current"):
            dasha["current_lords"] = [p["lord"] for p in dasha["current"]]
        dasha.update(balance_years=None, periods=[], current=[])


def _hide_porondam_birth(result: dict[str, Any]) -> None:
    result["time"] = None
    for role in ("bride", "groom"):
        if result.get(role):
            result[role]["offset_label"] = None


def hadahan_snapshot(
    body: HadahanReport, db: Path, hide_names: bool = False, hide_birth: bool = False
) -> dict[str, Any]:
    results: dict[str, Any] = {}
    places: dict[str, str] = {}
    for lang in LANGS:
        built = build_hadahan(body.birth.model_copy(update={"lang": lang}), db)
        if built.response.status != "ok":
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NEEDS_CHOICE)
        birth = built.birth
        places[lang] = (
            place_line(birth.place, lang)
            if birth.place
            else coordinates_line(birth.latitude, birth.longitude, lang)
        )
        result = built.response.model_dump(mode="json")
        if hide_birth:
            _hide_hadahan_birth(result)
        results[lang] = result
    return {
        "name": "" if hide_names else body.name.strip(),
        "date": None if hide_birth else body.birth.date.isoformat(),
        "time": None if hide_birth else format_time(body.birth.time),
        "place": None if hide_birth else places,
        "result": results,
    }


def porondam_snapshot(
    body: PorondamReport, db: Path, hide_names: bool = False, hide_birth: bool = False
) -> dict[str, Any]:
    results: dict[str, Any] = {}
    for lang in LANGS:
        built = build_porondam(body.match.model_copy(update={"lang": lang}), db)
        if built.response.status != "ok":
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NEEDS_CHOICE)
        result = built.response.model_dump(mode="json")
        if hide_names:
            result["bride"]["name"] = ""
            result["groom"]["name"] = ""
        if hide_birth:
            _hide_porondam_birth(result)
        results[lang] = result
    return {"result": results}


def _correct_chart_review(chart: HadahanResponse | SharedHadahanResult, lang: Lang) -> None:
    """Some legacy snapshots claimed review in error. Correct the response only."""
    if chart.chart:
        previous = chart.chart.time_check
        check = TimeSensitivity(
            previous.lagna_changes_within,
            previous.nakshatra_changes_within,
            previous.pada_changes_within,
        )
        chart.chart.time_check = time_check_out(check, lang)
    if chart.kuja:
        chart.kuja.provisional = True
    if chart.birth_table:
        chart.birth_table.provisional = True


def open_hadahan(snapshot: dict[str, Any], lang: Lang) -> SnapshotHadahan:
    result = HadahanResponse.model_validate(snapshot["result"][lang])
    _correct_chart_review(result, lang)
    return SnapshotHadahan(
        name=snapshot["name"],
        date=snapshot["date"],
        time=snapshot["time"],
        place=snapshot["place"][lang],
        result=result,
    )


def open_shared_hadahan(snapshot: dict[str, Any], lang: Lang) -> SharedHadahan:
    hidden = snapshot.get("birth_hidden", False)
    place = None if hidden else snapshot["place"]
    result = snapshot["result"][lang]
    if hidden:
        # Protect older links as well, without editing the stored report.
        result = deepcopy(result)
        _hide_hadahan_birth(result)
    view = SharedHadahanResult.model_validate(result)
    _correct_chart_review(view, lang)
    return SharedHadahan(
        name="" if snapshot.get("names_hidden") else snapshot["name"],
        date=None if hidden else snapshot["date"],
        time=None if hidden else snapshot["time"],
        place=place[lang] if place else None,
        result=view,
    )


def open_porondam(snapshot: dict[str, Any], lang: Lang) -> PorondamResponse:
    result = PorondamResponse.model_validate(snapshot["result"][lang])
    if result.match:
        result.match.provisional = True
        if {check.id for check in result.match.hard_checks} == {"rajju", "vedha"}:
            result.match.summary_text = match_summary(result.match, lang)
        # Use today's explanation of the same exception. Preserve every recorded
        # decision and keep the saved text for versions with unfamiliar codes.
        explanations = labels(lang)["porondam_softening"]
        for factor in [*result.match.factors, *result.match.hard_checks]:
            codes = factor.softened_by
            if codes and all(code in explanations for code in codes):
                factor.softened_text = [explanations[code] for code in codes]
    if result.kuja:
        result.kuja.bride.provisional = result.kuja.groom.provisional = True
    return result
