"""The deeper marriage checks of the paid porondam report (docs/25).

`POST /v1/porondam/deeper` answers only for a paid report (or while paid reports are switched
off): Ashtakoota, Papa samya, Naga dosha, lagna porondam, the navamsha and saptamsha facts,
each chart's houses for talking, work and travel, dasha sandhi, the good years to marry and,
given a wedding date, the first three years. Facts and grades only: the page, the AI reading
and the PDF put them into words from the label files. Birth details travel in the body.
"""

import datetime as dt

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

from app.api.charts import EPHEMERIS
from app.api.deps import Orders, PlacesDb
from app.api.instant import CalendarDay, Instant
from app.api.porondam import PorondamRequest, PorondamResponse, Role, _person
from app.api.report_requests import PorondamReport
from app.api.saved import Current, SettingsDep, input_hash
from app.api.timeresolve import TimeResolveResponse
from app.engine import couple, marriage
from app.engine.chart import Chart, Point
from app.engine.dasha import Period
from app.engine.zodiac import RASHI, RASHI_LORD, Body
from app.tiers import report_access

router = APIRouter(tags=["porondam"])

DEEPER_LOCKED = "the deeper marriage checks are in the full report"
FIRST_YEARS = 3


class DeeperRequest(PorondamRequest):
    # The wedding date the couple has in mind: adds their first three years.
    wedding_date: CalendarDay | None = None
    as_of: Instant | None = None  # "today"; for tests


def porondam_access(
    request: PorondamRequest, session: Current, orders: Orders, settings: SettingsDep
) -> None:
    """The deeper checks belong to the couple's full porondam report: the same report
    POST /v1/reports/access asks about, so buying it once opens them too."""
    report = PorondamReport(
        kind="porondam",
        match=PorondamRequest(bride=request.bride, groom=request.groom, lang=request.lang),
    )
    report_hash = input_hash(report.model_dump(mode="json"))
    user = session.found.user if session.found else None
    access = report_access(orders, user, "porondam", report_hash, settings.paid_reports)
    if not access.allows("full_detail"):
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, DEEPER_LOCKED)


Grade = marriage.Grade
Comparison = marriage.Comparison


class KootaOut(BaseModel):
    id: str
    points: float
    out_of: int
    facts: dict[str, str | int | float]


class AshtakootaOut(BaseModel):
    kootas: list[KootaOut]
    total: float
    out_of: int = 36
    enough: int
    grade: Grade
    # Set only when the star quarter permits multiple scores. The breakdown,
    # total and grade still describe its midpoint.
    possible_totals: list[float] | None = None


class PapaPointOut(BaseModel):
    planet: Body
    point: str
    house: int
    weight: float


class PapaPersonOut(BaseModel):
    total: float
    points: list[PapaPointOut]


class PapaSamyaOut(BaseModel):
    bride: PapaPersonOut
    groom: PapaPersonOut
    grade: Grade


class NodePointOut(BaseModel):
    node: Body
    point: str
    house: int


class CancelOut(BaseModel):
    id: str
    applies: bool


class NagaPersonOut(BaseModel):
    present: bool
    reduced: bool
    points: list[NodePointOut]
    cancellations: list[CancelOut]


class NagaOut(BaseModel):
    bride: NagaPersonOut
    groom: NagaPersonOut
    comparison: Comparison
    grade: Grade


class SignPairOut(BaseModel):
    bride: str
    groom: str
    count: int
    back: int
    lords: marriage.Relation
    grade: Grade
    # For the navamsha: how the lords of the two Moons' navamsha signs regard each other.
    softener: marriage.Relation | None = None
    # Friendly lords raised the result one step.
    softened: bool = False
    # The grade from the two counts alone, before softening: the sentence about the counts
    # follows it, so a 6/8 pair raised to "medium" is never described as 2/12.
    by_count: Grade


class NavamshaPersonOut(BaseModel):
    lagna: str
    seventh: str
    seventh_lord: Body
    seventh_lord_house: int
    venus: str
    venus_house: int
    jupiter: str
    jupiter_house: int
    moon: str
    moon_lord: Body


class NavamshaOut(BaseModel):
    bride: NavamshaPersonOut
    groom: NavamshaPersonOut
    pair: SignPairOut


class HouseOut(BaseModel):
    house: int
    sign: str
    lord: Body
    lord_house: int
    planets: list[Body]


class ChildrenPersonOut(BaseModel):
    d7_lagna: str
    d7_lagna_lord: Body
    d7_jupiter: str
    d7_jupiter_house: int
    d7_fifth: str
    d7_fifth_lord: Body
    fifth: HouseOut
    jupiter_sign: str
    jupiter_house: int


class ChildrenOut(BaseModel):
    bride: ChildrenPersonOut
    groom: ChildrenPersonOut


class TalkingPersonOut(BaseModel):
    mercury_sign: str
    mercury_house: int
    third: HouseOut


class TalkingOut(BaseModel):
    bride: TalkingPersonOut
    groom: TalkingPersonOut


class CareerOut(BaseModel):
    # The 9th (long journeys, higher learning), 10th (work) and 12th (abroad) houses.
    bride: list[HouseOut]
    groom: list[HouseOut]


class SandhiOut(BaseModel):
    bride_change: dt.date
    groom_change: dt.date
    bride_from: Body
    bride_to: Body
    groom_from: Body
    groom_to: Body
    gap_days: int
    # Under about six months; otherwise within a year, the milder (Kerala) tier.
    strong: bool


class WindowOut(BaseModel):
    start: dt.date
    end: dt.date
    from_before: bool
    continues: bool


class GoodYearsOut(BaseModel):
    start: dt.date
    end: dt.date
    # The planets whose periods count for each person: Venus, their 7th house ruler and any
    # planet in their 7th house.
    bride_lords: list[Body]
    groom_lords: list[Body]
    jupiter_houses: list[int]
    # Whose windows also need Jupiter in those houses from their Moon sign (guru bala).
    jupiter_for: list[Role]
    both: list[WindowOut]
    bride: list[WindowOut]
    groom: list[WindowOut]


class PeriodOut(BaseModel):
    main: Body
    sub: Body
    start: dt.date
    end: dt.date


class SaturnSpanOut(WindowOut):
    kind: couple.SaturnKind


class FirstYearsPersonOut(BaseModel):
    periods: list[PeriodOut]
    saturn: list[SaturnSpanOut]


class FirstYearsOut(BaseModel):
    wedding_date: dt.date
    start: dt.date
    end: dt.date
    bride: FirstYearsPersonOut
    groom: FirstYearsPersonOut
    saturn_for_both: list[WindowOut]
    sandhi: list[SandhiOut]


class GlanceRow(BaseModel):
    """One row of the at-a-glance panel. `grade` is None for a part read without a grade
    (children, talking, work and travel) or that needs full birth details it does not have."""

    id: str
    grade: Grade | None
    checked: bool


class DeeperOut(BaseModel):
    rule_set: str
    provisional: bool
    full: bool  # full birth details for both
    glance: list[GlanceRow]
    ashtakoota: AshtakootaOut
    papa_samya: PapaSamyaOut | None = None
    naga: NagaOut | None = None
    lagna: SignPairOut | None = None
    navamsha: NavamshaOut | None = None
    children: ChildrenOut | None = None
    talking: TalkingOut | None = None
    career: CareerOut | None = None
    sandhi: list[SandhiOut] | None = None
    good_years: GoodYearsOut | None = None
    first_years: FirstYearsOut | None = None


class DeeperResponse(BaseModel):
    status: str
    waiting_for: Role | None = None
    time: TimeResolveResponse | None = None
    deeper: DeeperOut | None = None


def _pair_out(pair: marriage.SignPair) -> SignPairOut:
    return SignPairOut(
        bride=pair.bride,
        groom=pair.groom,
        count=pair.count,
        back=pair.back,
        lords=pair.lords,
        grade=pair.grade,
        softener=pair.softener,
        softened=pair.softened,
        by_count=pair.by_count,
    )


def _house_out(found: marriage.House) -> HouseOut:
    return HouseOut(
        house=found.house,
        sign=found.sign,
        lord=Body(found.lord),
        lord_house=found.lord_house,
        planets=[Body(p) for p in found.planets],
    )


def _papa_out(person: marriage.PapaPerson) -> PapaPersonOut:
    return PapaPersonOut(
        total=person.total,
        points=[
            PapaPointOut(planet=Body(p.planet), point=p.point, house=p.house, weight=p.weight)
            for p in person.points
        ],
    )


def _naga_out(person: marriage.NagaPerson) -> NagaPersonOut:
    return NagaPersonOut(
        present=person.present,
        reduced=person.reduced,
        points=[
            NodePointOut(node=Body(p.node), point=p.point, house=p.house) for p in person.points
        ],
        cancellations=[CancelOut(id=c.id, applies=c.applies) for c in person.cancellations],
    )


def _children(chart: Chart) -> ChildrenPersonOut:
    d7 = marriage.saptamsha(chart)
    jupiter = chart.planets[Body.JUPITER]
    return ChildrenPersonOut(
        d7_lagna=d7.lagna,
        d7_lagna_lord=Body(d7.lagna_lord),
        d7_jupiter=d7.jupiter,
        d7_jupiter_house=d7.jupiter_house,
        d7_fifth=d7.fifth,
        d7_fifth_lord=Body(d7.fifth_lord),
        fifth=_house_out(marriage.house(chart, 5)),
        jupiter_sign=RASHI[jupiter.point.sign],
        jupiter_house=jupiter.house,
    )


def _talking(chart: Chart) -> TalkingPersonOut:
    mercury = chart.planets[Body.MERCURY]
    return TalkingPersonOut(
        mercury_sign=RASHI[mercury.point.sign],
        mercury_house=mercury.house,
        third=_house_out(marriage.house(chart, 3)),
    )


def _navamsha(chart: Chart) -> NavamshaPersonOut:
    d9 = marriage.navamsha(chart)
    return NavamshaPersonOut(
        lagna=d9.lagna,
        seventh=d9.seventh,
        seventh_lord=Body(d9.seventh_lord),
        seventh_lord_house=d9.seventh_lord_house,
        venus=d9.venus,
        venus_house=d9.venus_house,
        jupiter=d9.jupiter,
        jupiter_house=d9.jupiter_house,
        moon=d9.moon,
        moon_lord=Body(d9.moon_lord),
    )


def _sandhi_out(found: couple.Sandhi) -> SandhiOut:
    return SandhiOut(
        bride_change=found.bride_change.date(),
        groom_change=found.groom_change.date(),
        bride_from=found.bride_from,
        bride_to=found.bride_to,
        groom_from=found.groom_from,
        groom_to=found.groom_to,
        gap_days=found.gap_days,
        strong=found.strong,
    )


def _window_out(span: couple.Span) -> WindowOut:
    return WindowOut(
        start=span.start.date(),
        end=span.end.date(),
        from_before=span.from_before,
        continues=span.continues,
    )


def _marriage_lords(chart: Chart) -> list[Body]:
    """Venus, the 7th house ruler and the planets in the 7th house, each once."""
    lords = [Body.VENUS, RASHI_LORD[(chart.lagna.sign + 6) % 12]]
    lords += [body for body, placed in chart.planets.items() if placed.house == 7]
    return list(dict.fromkeys(lords))


def _good_years(charts: dict[str, Chart], moons: dict[str, Point], today: dt.date) -> GoodYearsOut:
    rules = marriage.load_rules()["good_years"]
    start, end = couple.window(today)
    jupiter = couple.stays(EPHEMERIS, Body.JUPITER, today)
    own: dict[str, list[tuple[dt.datetime, dt.datetime]]] = {}
    lords: dict[str, list[Body]] = {}
    for role, chart in charts.items():
        lords[role] = _marriage_lords(chart)
        mains = couple.dasha_periods(moons[role].longitude, chart.utc, start, end)
        periods = couple.marriage_periods(mains, set(lords[role]))
        if role in rules["jupiter_for"]:
            guru = couple.jupiter_good(jupiter, moons[role].sign, rules["jupiter_houses"])
            periods = couple._intersect(periods, guru)
        own[role] = periods
    days = int(rules["min_days"])
    return GoodYearsOut(
        start=start.date(),
        end=end.date(),
        bride_lords=lords["bride"],
        groom_lords=lords["groom"],
        jupiter_houses=list(rules["jupiter_houses"]),
        jupiter_for=list(rules["jupiter_for"]),
        both=[
            _window_out(s)
            for s in couple.good_windows(own["bride"], own["groom"], start, end, days)
        ],
        bride=[
            _window_out(s)
            for s in couple.good_windows(own["bride"], own["bride"], start, end, days)
        ],
        groom=[
            _window_out(s)
            for s in couple.good_windows(own["groom"], own["groom"], start, end, days)
        ],
    )


def _periods_in(mains: list[Period], start: dt.datetime, end: dt.datetime) -> list[PeriodOut]:
    return [
        PeriodOut(
            main=main.lord,
            sub=sub.lord,
            start=max(sub.start, start).date(),
            end=min(sub.end, end).date(),
        )
        for main in mains
        for sub in main.children
        if sub.start < end and sub.end > start
    ]


def _first_years(
    charts: dict[str, Chart], moons: dict[str, Point], wedding: dt.date
) -> FirstYearsOut:
    start, end = couple.window(wedding, FIRST_YEARS)
    saturn = couple.stays(EPHEMERIS, Body.SATURN, wedding, FIRST_YEARS)
    mains: dict[str, list[Period]] = {}
    people: dict[str, FirstYearsPersonOut] = {}
    spans: dict[str, list[couple.SaturnPeriod]] = {}
    for role, chart in charts.items():
        mains[role] = couple.dasha_periods(moons[role].longitude, chart.utc, start, end)
        spans[role] = couple.saturn_periods(saturn, moons[role].sign)
        people[role] = FirstYearsPersonOut(
            periods=_periods_in(mains[role], start, end),
            saturn=[SaturnSpanOut(**_window_out(s).model_dump(), kind=s.kind) for s in spans[role]],
        )
    rules = marriage.load_rules()
    days, mild = int(rules["sandhi_days"]), int(rules["sandhi_mild_days"])
    return FirstYearsOut(
        wedding_date=wedding,
        start=start.date(),
        end=end.date(),
        bride=people["bride"],
        groom=people["groom"],
        saturn_for_both=[_window_out(s) for s in couple.overlaps(spans["bride"], spans["groom"])],
        sandhi=[
            _sandhi_out(s)
            for s in couple.sandhi(mains["bride"], mains["groom"], start, end, days, mild)
        ],
    )


def _glance(deeper: DeeperOut) -> list[GlanceRow]:
    def row(id_: str, part: object, grade: Grade | None) -> GlanceRow:
        return GlanceRow(
            id=id_, grade=grade if part is not None else None, checked=part is not None
        )

    sandhi_grade: Grade | None = None
    if deeper.sandhi is not None:
        strong = any(s.strong for s in deeper.sandhi)
        sandhi_grade = "attention" if strong else "medium" if deeper.sandhi else "good"
    return [
        row("ashtakoota", deeper.ashtakoota, deeper.ashtakoota.grade),
        row(
            "papa_samya", deeper.papa_samya, deeper.papa_samya.grade if deeper.papa_samya else None
        ),
        row("naga", deeper.naga, deeper.naga.grade if deeper.naga else None),
        row("lagna", deeper.lagna, deeper.lagna.grade if deeper.lagna else None),
        row("navamsha", deeper.navamsha, deeper.navamsha.pair.grade if deeper.navamsha else None),
        row("sandhi", deeper.sandhi, sandhi_grade),
    ]


def build_deeper(body: DeeperRequest, db: PlacesDb) -> DeeperResponse:
    people = {}
    for role in ("bride", "groom"):
        found = _person(getattr(body, role), db, role)
        if isinstance(found, PorondamResponse):
            return DeeperResponse(status=found.status, waiting_for=role, time=found.time)
        people[role] = found
    moons = {role: people[role][0] for role in people}
    b_chart, g_chart = people["bride"][1], people["groom"][1]
    rules = marriage.load_rules()
    found_koota = marriage.ashtakoota(
        moons["bride"],
        moons["groom"],
        bride_star_only=b_chart is None,
        groom_star_only=g_chart is None,
    )
    deeper = DeeperOut(
        rule_set=rules["version"],
        provisional=bool(rules["provisional"]),
        full=b_chart is not None and g_chart is not None,
        glance=[],
        ashtakoota=AshtakootaOut(
            kootas=[
                KootaOut(id=k.id, points=k.points, out_of=k.out_of, facts=k.facts)
                for k in found_koota.kootas
            ],
            total=found_koota.total,
            enough=found_koota.enough,
            grade=found_koota.grade,
            possible_totals=list(found_koota.possible_totals)
            if found_koota.possible_totals
            else None,
        ),
    )
    if b_chart is not None and g_chart is not None:
        charts = {"bride": b_chart, "groom": g_chart}
        papa = marriage.papa_samya(b_chart, g_chart)
        naga = marriage.naga_pair(b_chart, g_chart)
        today = (body.as_of or dt.datetime.now(dt.UTC)).date()
        start, end = couple.window(today)
        mains = {
            role: couple.dasha_periods(moons[role].longitude, chart.utc, start, end)
            for role, chart in charts.items()
        }
        deeper.papa_samya = PapaSamyaOut(
            bride=_papa_out(papa.bride), groom=_papa_out(papa.groom), grade=papa.grade
        )
        deeper.naga = NagaOut(
            bride=_naga_out(naga.bride),
            groom=_naga_out(naga.groom),
            comparison=naga.comparison,
            grade=naga.grade,
        )
        deeper.lagna = _pair_out(marriage.lagna_porondam(b_chart, g_chart))
        deeper.navamsha = NavamshaOut(
            bride=_navamsha(b_chart),
            groom=_navamsha(g_chart),
            pair=_pair_out(marriage.navamsha_pair(b_chart, g_chart)),
        )
        deeper.children = ChildrenOut(bride=_children(b_chart), groom=_children(g_chart))
        deeper.talking = TalkingOut(bride=_talking(b_chart), groom=_talking(g_chart))
        deeper.career = CareerOut(
            bride=[_house_out(h) for h in marriage.houses(b_chart, (9, 10, 12))],
            groom=[_house_out(h) for h in marriage.houses(g_chart, (9, 10, 12))],
        )
        deeper.sandhi = [
            _sandhi_out(s)
            for s in couple.sandhi(
                mains["bride"],
                mains["groom"],
                start,
                end,
                int(rules["sandhi_days"]),
                int(rules["sandhi_mild_days"]),
            )
        ]
        deeper.good_years = _good_years(charts, moons, today)
        if body.wedding_date is not None:
            deeper.first_years = _first_years(charts, moons, body.wedding_date)
    deeper.glance = _glance(deeper)
    return DeeperResponse(status="ok", deeper=deeper)


@router.post("/v1/porondam/deeper", response_model=DeeperResponse)
def porondam_deeper(
    body: DeeperRequest, db: PlacesDb, session: Current, orders: Orders, settings: SettingsDep
) -> DeeperResponse:
    """The deeper marriage checks of the full report. Facts and grades; dates are UTC."""
    porondam_access(body, session, orders, settings)
    return build_deeper(body, db)
