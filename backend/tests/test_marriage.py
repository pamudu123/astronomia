"""The deeper marriage checks (docs/25): engine and endpoint."""

import copy
from datetime import UTC, datetime, timedelta
from math import inf, nextafter

import pytest
from fastapi.testclient import TestClient

from app.api.charts import EPHEMERIS
from app.api.marriage import DeeperOut
from app.engine import couple, marriage, wedding
from app.engine.chart import Point, compute_chart
from app.engine.dasha import Period
from app.engine.panchanga import Place
from app.engine.porondam import star_point
from app.engine.wedding import Person, day_plan
from app.engine.zodiac import RASHI, Body
from app.explain.labels import Lang, labels
from app.reports.deeper import deeper_blocks
from app.store.orders import OrderStore
from tests.test_api_paid import paid_reports, sign_in

KANDY, COLOMBO = 1241622, 1248991
NIMALI = {"name": "Nimali", "date": "1995-04-19", "time": "14:35", "place_id": KANDY}
KASUN = {"name": "Kasun", "date": "1992-08-03", "time": "06:10", "place_id": COLOMBO}


def _kootas(bride: str, b_pada: int, groom: str, g_pada: int) -> dict[str, float]:
    found = marriage.ashtakoota(star_point(bride, b_pada), star_point(groom, g_pada))
    return {k.id: k.points for k in found.kootas}


# ---------- Ashtakoota ----------


def test_the_same_star_scores_as_the_tables_say() -> None:
    kootas = _kootas("rohini", 1, "rohini", 1)
    # Same sign: varna and vashya full, same yoni 4, same lord 5, same gana 6, bhakoot 7,
    # same nadi 0, and tara 3 (count 1 both ways).
    assert kootas == {
        "varna": 1, "vashya": 2, "tara": 3, "yoni": 4,
        "graha": 5, "gana": 6, "bhakoot": 7, "nadi": 0,
    }  # fmt: skip


def test_the_total_is_out_of_36() -> None:
    found = marriage.ashtakoota(star_point("ashwini", 1), star_point("bharani", 1))
    assert sum(k.out_of for k in found.kootas) == 36
    assert 0 <= found.total <= 36
    assert found.grade in ("good", "medium", "attention")


def test_bhakoot_zero_for_six_and_eight() -> None:
    # Mesha and Kanya are 6th and 8th from each other.
    assert _kootas("ashwini", 1, "hasta", 1)["bhakoot"] == 0
    # Mesha and Simha: 5th and 9th.
    assert _kootas("ashwini", 1, "magha", 1)["bhakoot"] == 0
    # Mesha and Tula: 7th and 7th.
    assert _kootas("ashwini", 1, "swati", 1)["bhakoot"] == 7


def test_gana_reads_the_groom_first() -> None:
    # onlinejyotish: a Deva bride with a Rakshasa groom scores 0, a Rakshasa bride with a Deva
    # groom 1; a Deva groom with a Manushya bride 5 (Astroyogi), the other way 6.
    assert _kootas("ashwini", 1, "magha", 1)["gana"] == 0
    assert _kootas("magha", 1, "ashwini", 1)["gana"] == 1
    assert _kootas("bharani", 1, "ashwini", 1)["gana"] == 5
    assert _kootas("ashwini", 1, "bharani", 1)["gana"] == 6


@pytest.mark.parametrize(
    ("total", "grade"), [(17.5, "attention"), (18, "medium"), (24.5, "medium"), (25, "good")]
)
def test_ashtakoota_bands(total: float, grade: str) -> None:
    found = marriage.Ashtakoota("t", True, [marriage.Koota("nadi", total, 36, {})], 18, 25)
    assert found.grade == grade


def test_yoni_enemies_score_zero() -> None:
    # Horse (Ashwini) and buffalo (Hasta) are sworn enemies.
    assert _kootas("ashwini", 1, "hasta", 1)["yoni"] == 0


def test_the_yoni_table_is_symmetric() -> None:
    table = marriage.load_rules()["ashtakoota"]["yoni_points"]
    assert all(table[i][j] == table[j][i] for i in range(14) for j in range(14))


def test_tara_counts_both_ways() -> None:
    # Bharani from Ashwini is 2 (good); Ashwini from Bharani is 27, 27 % 9 = 0 -> 9 (good).
    assert _kootas("ashwini", 1, "bharani", 1)["tara"] == 3
    # Krittika from Ashwini is 3 (vipat).
    assert _kootas("ashwini", 1, "krittika", 1)["tara"] == 1.5


# ---------- the charts ----------

BRIDE = compute_chart(EPHEMERIS, datetime(1995, 3, 14, 4, 30, tzinfo=UTC), 6.93, 79.85)
GROOM = compute_chart(EPHEMERIS, datetime(1992, 8, 2, 10, 15, tzinfo=UTC), 7.29, 80.63)


def test_papa_samya_counts_the_hard_planets() -> None:
    found = marriage.papa_samya(BRIDE, GROOM)
    houses = marriage.load_rules()["papa_samya"]["houses"]
    for person in (found.bride, found.groom):
        assert all(p.house in houses for p in person.points)
        assert all(p.planet in ("mars", "saturn", "sun", "rahu") for p in person.points)
    b, g = found.bride.total, found.groom.total
    assert found.grade == ("attention" if b > g else "medium" if b and g > 2 * b else "good")


def test_papa_samya_matches_prokeralas_sample() -> None:
    """Prokerala's Tamil porutham sample report (p. 16): Mini and Jose, both born at 10:00 in
    Kottayam. Bride 3.75 (3 from the lagna, 1 from the Moon, 1 from Venus), groom 6."""
    kottayam = 9.5916, 76.5222
    mini = compute_chart(EPHEMERIS, datetime(1970, 1, 15, 4, 30, tzinfo=UTC), *kottayam)
    jose = compute_chart(EPHEMERIS, datetime(1968, 3, 13, 4, 30, tzinfo=UTC), *kottayam)
    found = marriage.papa_samya(mini, jose)
    assert (found.bride.total, found.groom.total, found.grade) == (3.75, 6.0, "good")


def test_rahu_and_ketu_are_always_opposite_so_naga_reads_both() -> None:
    found = marriage.naga_person(BRIDE)
    for point in found.points:
        assert point.house in (1, 2, 7, 8)
    # Rahu in the 1st means Ketu in the 7th: both count.
    nodes = {(p.point, p.house) for p in found.points}
    for base, house in list(nodes):
        assert (base, (house + 5) % 12 + 1) in nodes


def test_lagna_and_navamsha_pairs() -> None:
    pair = marriage.lagna_porondam(BRIDE, GROOM)
    assert (pair.count + pair.back) % 12 == 2
    assert pair.bride == RASHI[BRIDE.lagna.sign]
    d9 = marriage.navamsha(BRIDE)
    assert d9.lagna == RASHI[BRIDE.lagna.navamsha_sign]
    assert d9.seventh == RASHI[(BRIDE.lagna.navamsha_sign + 6) % 12]


@pytest.mark.parametrize(
    ("longitude", "sign"),
    [
        (0.0, "mesha"),  # Mesha, odd: from Mesha
        (29.9, "tula"),  # the 7th part of Mesha: Mesha + 6
        (30.0, "vrischika"),  # Vrishabha, even: from the 7th, Vrischika
        (59.9, "vrishabha"),  # its 7th part: Vrischika + 6
        (
            64.3,
            "tula",
        ),  # Mithuna, 2nd part (4.29 degrees in): Mithuna + 1 = Kataka? no: from Mithuna
    ],
)
def test_saptamsha_signs(longitude: float, sign: str) -> None:
    if longitude == 64.3:
        sign = "kataka"  # 4.3 degrees into Mithuna is its 2nd part: one on from Mithuna
    assert RASHI[marriage.saptamsha_sign(longitude)] == sign


def test_relation() -> None:
    assert marriage.relation("sun", "moon") == "friends"
    assert marriage.relation("sun", "saturn") == "enemies"
    assert marriage.relation("moon", "mercury") == "mixed"  # Moon likes Mercury, not back
    assert marriage.relation("venus", "venus") == "same"


# ---------- timing ----------


def _period(lord: Body, start: str, end: str, children: tuple[Period, ...] = ()) -> Period:
    return Period(lord, datetime.fromisoformat(start), datetime.fromisoformat(end), children)


def test_sandhi_finds_changes_close_together() -> None:
    start, end = datetime(2027, 1, 1, tzinfo=UTC), datetime(2037, 1, 1, tzinfo=UTC)
    bride = [
        _period(Body.VENUS, "2010-01-01T00:00:00+00:00", "2030-03-01T00:00:00+00:00"),
        _period(Body.SUN, "2030-03-01T00:00:00+00:00", "2036-03-01T00:00:00+00:00"),
    ]
    groom = [
        _period(Body.MARS, "2023-01-01T00:00:00+00:00", "2030-06-01T00:00:00+00:00"),
        _period(Body.RAHU, "2030-06-01T00:00:00+00:00", "2048-06-01T00:00:00+00:00"),
    ]
    (found,) = couple.sandhi(bride, groom, start, end, 183)
    assert (found.bride_to, found.groom_to, found.gap_days) == (Body.SUN, Body.RAHU, 92)
    assert couple.sandhi(bride, groom, start, end, 60) == []


def test_sandhi_gap_is_the_same_whichever_partner_changes_first() -> None:
    """Changes 183 days and 12 hours apart: 183 whole days, the strong tier, in either order."""
    start, end = datetime(2027, 1, 1, tzinfo=UTC), datetime(2037, 1, 1, tzinfo=UTC)
    early = [
        _period(Body.VENUS, "2010-01-01T00:00:00+00:00", "2030-01-01T00:00:00+00:00"),
        _period(Body.SUN, "2030-01-01T00:00:00+00:00", "2036-01-01T00:00:00+00:00"),
    ]
    late = [
        _period(Body.MARS, "2023-01-01T00:00:00+00:00", "2030-07-03T12:00:00+00:00"),
        _period(Body.RAHU, "2030-07-03T12:00:00+00:00", "2048-07-03T00:00:00+00:00"),
    ]
    for bride, groom in ((early, late), (late, early)):
        (found,) = couple.sandhi(bride, groom, start, end, 183, 365)
        assert (found.gap_days, found.strong) == (183, True)


def test_good_windows_need_both() -> None:
    start, end = datetime(2027, 1, 1, tzinfo=UTC), datetime(2030, 1, 1, tzinfo=UTC)
    bride = [(datetime(2027, 1, 1, tzinfo=UTC), datetime(2028, 6, 1, tzinfo=UTC))]
    groom = [(datetime(2028, 1, 1, tzinfo=UTC), datetime(2029, 1, 1, tzinfo=UTC))]
    (window,) = couple.good_windows(bride, groom, start, end, 30)
    assert (window.start.date().isoformat(), window.end.date().isoformat()) == (
        "2028-01-01",
        "2028-06-01",
    )


def test_marriage_periods_take_the_sub_periods_of_the_lords() -> None:
    sub = _period(Body.VENUS, "2028-01-01T00:00:00+00:00", "2029-01-01T00:00:00+00:00")
    other = _period(Body.MOON, "2029-01-01T00:00:00+00:00", "2030-01-01T00:00:00+00:00")
    main = _period(
        Body.SATURN, "2020-01-01T00:00:00+00:00", "2039-01-01T00:00:00+00:00", (sub, other)
    )
    whole = _period(Body.VENUS, "2039-01-01T00:00:00+00:00", "2059-01-01T00:00:00+00:00")
    found = couple.marriage_periods([main, whole], {Body.VENUS})
    assert [(a.year, b.year) for a, b in found] == [(2028, 2029), (2039, 2059)]


# ---------- the wedding day ----------


def test_the_day_plan_keeps_its_order() -> None:
    colombo = Place(6.9271, 79.8612, "Asia/Colombo")
    start = datetime(2027, 2, 18, 4, 0, tzinfo=UTC)  # 09:30 in Colombo
    end = datetime(2027, 2, 18, 5, 30, tzinfo=UTC)
    people = Person(star=3, moon_sign=1), Person(star=16, moon_sign=7)
    times = {t.event: t for t in day_plan(EPHEMERIS, colombo, start, end, *people)}
    assert times, "some time of the day should pass"
    if "dressing" in times:
        assert times["dressing"].end <= start
    if "leaving_home" in times:
        assert times["leaving_home"].end <= start
    if "arrival" in times:
        # A departure may be taken at any time in its window: arrival is 30 minutes past its end.
        assert times["arrival"].start >= times["departure"].end + timedelta(minutes=30)
    for found in times.values():
        assert all(h not in (8, 12) for h in found.lagna_houses)


def test_no_arrival_is_offered_without_a_departure(monkeypatch: pytest.MonkeyPatch) -> None:
    rules = copy.deepcopy(wedding.load_rules())
    rules["day_plan"]["events"]["departure"].update({"from": 600, "to": 120})  # never searched
    monkeypatch.setattr(wedding, "load_rules", lambda *_: rules)
    colombo = Place(6.9271, 79.8612, "Asia/Colombo")
    start = datetime(2027, 2, 18, 4, 0, tzinfo=UTC)
    end = datetime(2027, 2, 18, 5, 30, tzinfo=UTC)
    people = Person(star=3, moon_sign=1), Person(star=16, moon_sign=7)
    events = {t.event for t in day_plan(EPHEMERIS, colombo, start, end, *people)}
    assert "departure" not in events
    assert "arrival" not in events


# ---------- the endpoint ----------


def test_deeper_with_full_details(client: TestClient) -> None:
    body = client.post(
        "/v1/porondam/deeper",
        json={
            "bride": NIMALI,
            "groom": KASUN,
            "as_of": "2027-01-01T00:00:00Z",
            "wedding_date": "2027-06-10",
        },
    ).json()
    deeper = body["deeper"]
    assert body["status"] == "ok" and deeper["full"] and deeper["provisional"]
    assert [row["id"] for row in deeper["glance"]] == [
        "ashtakoota", "papa_samya", "naga", "lagna", "navamsha", "sandhi",
    ]  # fmt: skip
    assert all(row["checked"] for row in deeper["glance"])
    assert len(deeper["ashtakoota"]["kootas"]) == 8
    assert [h["house"] for h in deeper["career"]["bride"]] == [9, 10, 12]
    assert deeper["talking"]["groom"]["third"]["house"] == 3
    assert deeper["children"]["bride"]["fifth"]["house"] == 5
    assert deeper["good_years"]["start"] == "2027-01-01"
    assert "venus" in deeper["good_years"]["bride_lords"]
    first = deeper["first_years"]
    assert (first["start"], first["end"]) == ("2027-06-10", "2030-06-10")
    assert first["bride"]["periods"]


def test_deeper_with_birth_stars_only(client: TestClient) -> None:
    quick = {
        "bride": {"nakshatra": "rohini", "pada": 2},
        "groom": {"nakshatra": "anuradha", "pada": 1},
    }
    deeper = client.post("/v1/porondam/deeper", json=quick).json()["deeper"]
    assert not deeper["full"]
    assert deeper["ashtakoota"]["total"] >= 0
    assert deeper["papa_samya"] is None and deeper["good_years"] is None
    rows = {row["id"]: row for row in deeper["glance"]}
    assert rows["ashtakoota"]["checked"] and not rows["papa_samya"]["checked"]


@pytest.mark.parametrize("lang", ["en", "si"])
def test_quick_ashtakoota_discloses_the_vashya_split(client: TestClient, lang: Lang) -> None:
    # Shravana 2 spans the 15 degree boundary in Capricorn.
    bride = star_point("rohini", 1)
    early, late = Point.at(284), Point.at(286)
    assert early.pada == late.pada == 2 and early.nakshatra == late.nakshatra
    assert marriage.ashtakoota(bride, early).total == 18
    assert marriage.ashtakoota(bride, late).total == 17
    quick = {
        "bride": {"nakshatra": "rohini", "pada": 1},
        "groom": {"nakshatra": "shravana", "pada": 2},
        "lang": lang,
    }
    result = client.post("/v1/porondam/deeper", json=quick).json()["deeper"]
    score = result["ashtakoota"]
    assert score["total"] == 17 and score["grade"] == "attention"
    assert score["possible_totals"] == [17, 18]
    pdf = deeper_blocks(DeeperOut.model_validate(result), labels(lang), ("A", "B"), lang)
    block = pdf["blocks"][0]
    assert "17, 18" in block["lead"]
    marker = "Estimate" if lang == "en" else "ඇස්තමේන්තුව"
    assert marker in block["grade"] and marker in pdf["glance"][0]["grade"]


def test_ashtakoota_range_only_for_unknown_positions_that_matter(client: TestClient) -> None:
    def scores(star: str, pada: int, other: str, other_pada: int) -> list[float] | None:
        pair = {
            "bride": {"nakshatra": star, "pada": pada},
            "groom": {"nakshatra": other, "pada": other_pada},
        }
        answer = client.post("/v1/porondam/deeper", json=pair).json()["deeper"]
        return DeeperOut.model_validate(answer).ashtakoota.possible_totals

    assert scores("shravana", 1, "rohini", 1) is None
    assert scores("shravana", 3, "rohini", 1) is None
    assert scores("shravana", 2, "rohini", 1) is not None
    # Some groups award the same points on either side of the boundary.
    assert scores("shravana", 2, "anuradha", 1) is None
    stars = [star_point("purva_ashadha", 1), star_point("shravana", 2)]
    assert [p.longitude for p in stars] == pytest.approx([255, 285])
    assert marriage.ashtakoota(stars[0], stars[1]).possible_totals is None
    possibilities = sorted(
        {
            marriage.ashtakoota(Point.at(b), Point.at(g)).total
            for b in (254, 256)
            for g in (284, 286)
        }
    )
    assert scores("purva_ashadha", 1, "shravana", 2) == possibilities


def test_deeper_is_in_the_full_report(client: TestClient, orders: OrderStore) -> None:
    orders.create_coupon("pamudu", 100, max_uses=200, max_uses_per_account=10)
    paid_reports(client)
    sign_in(client)
    match = {"bride": NIMALI, "groom": KASUN}
    assert client.post("/v1/porondam/deeper", json=match).status_code == 402
    unlocked = client.post(
        "/v1/reports/unlock",
        json={"report": {"kind": "porondam", "match": {**match, "lang": "en"}}, "code": "pamudu"},
    )
    assert unlocked.status_code == 200, unlocked.text
    assert client.post("/v1/porondam/deeper", json=match).status_code == 200
    other = {**match, "bride": {"nakshatra": "ashwini", "pada": 1}}
    assert client.post("/v1/porondam/deeper", json=other).status_code == 402


def test_the_day_plan_endpoint(client: TestClient) -> None:
    body = client.post(
        "/v1/wedding-nakath/day",
        json={
            "bride": {"nakshatra": "rohini", "pada": 2},
            "groom": KASUN,
            "poruwa_start": "2027-02-18T09:30:00+05:30",
            "poruwa_end": "2027-02-18T11:00:00+05:30",
            "lang": "en",
        },
    ).json()
    assert body["status"] == "ok" and body["provisional"] is True
    names = [t["name"] for t in body["times"]] + body["missing"]
    assert len(names) == 5
    assert "ring" in body["ring_text"]
    assert body["poruwa_start"]["local"].endswith("+05:30")


def test_the_day_plan_needs_an_ordered_window(client: TestClient) -> None:
    response = client.post(
        "/v1/wedding-nakath/day",
        json={
            "bride": {"nakshatra": "rohini", "pada": 2},
            "groom": KASUN,
            "poruwa_start": "2027-02-18T11:00:00+05:30",
            "poruwa_end": "2027-02-18T09:30:00+05:30",
        },
    )
    assert response.status_code == 422


def test_the_page_gets_the_words_of_the_deeper_checks(client: TestClient) -> None:
    for lang in ("en", "si"):
        words = client.get(f"/v1/labels/{lang}").json()["marriage"]
        assert words["reference_only"] and words["glance"]["row"]["ashtakoota"]


def test_every_seventh_division_at_and_either_side_of_the_boundary() -> None:
    for index in range(1, 85):
        boundary = index * 360 / 84
        # Count the sign and seventh independently. Odd signs start from
        # themselves, even ones from the opposite sign.
        for angle, slot in (
            (nextafter(boundary, -inf), index - 1),
            (boundary, index),
            (nextafter(boundary, inf), index),
        ):
            sign, part = divmod(slot, 7)
            expected = (sign + (6 if sign % 2 else 0) + part) % 12
            assert marriage.saptamsha_sign(angle) == expected, (angle, slot)


def test_d7_keeps_the_previous_version_and_the_same_assessment_tables() -> None:
    old = marriage.load_rules("marriage_v1")
    new = marriage.load_rules()
    assert new["version"] == "marriage_v2"
    assert all(new[key] == value for key, value in old.items() if key != "version")
    assert marriage.saptamsha_sign(240 / 7, "marriage_v1") == 7
    assert marriage.saptamsha_sign(240 / 7) == 8
