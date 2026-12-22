from fastapi.testclient import TestClient

KANDY, COLOMBO = 1241622, 1248991
NIMALI = {"name": "Nimali", "date": "1995-04-19", "time": "14:35", "place_id": KANDY}
KASUN = {"name": "Kasun", "date": "1992-08-03", "time": "06:10", "place_id": COLOMBO}


def test_quick_match(client: TestClient) -> None:
    body = client.post(
        "/v1/porondam",
        json={
            "bride": {"nakshatra": "anuradha", "pada": 2},
            "groom": {"nakshatra": "rohini", "pada": 1},
        },
    ).json()
    assert body["status"] == "ok"
    # The birth weekdays are unknown, so that factor is shown as not checked.
    # Out of 20 like a full match: the two factors that need birth details count as not agreeing.
    # Vashya and Pakshi are softened to medium, and count.
    assert body["match"]["score"] == {"passed": 15, "total": 20}
    assert body["match"]["rule_set"] == "porondam_si_v3"
    weekday = next(f for f in body["match"]["factors"] if f["id"] == "weekday")
    assert weekday["checked"] is False
    assert weekday["reason"].startswith("This needs the birth dates of both people")
    assert [h["id"] for h in body["match"]["hard_checks"]] == ["rajju", "vedha"]
    assert body["match"]["provisional"] is True
    assert body["kuja"] is None  # needs full birth details
    assert body["bride"]["rashi"] == "vrischika"
    assert body["bride"]["placements"] is None  # only with full birth details
    assert body["bride"]["navamsha_lagna"] is None
    # Deva with Manushya agrees, but only partly: shown as medium, counted in full.
    gana = next(f for f in body["match"]["factors"] if f["id"] == "gana")
    assert gana["passed"] is True
    assert gana["medium"] is True
    dina = next(f for f in body["match"]["factors"] if f["id"] == "dina")
    assert dina["medium"] is False
    assert dina["reason"].startswith("Counting from the bride's star, the groom's is number 15.")


def test_full_match_with_kuja_for_both(client: TestClient) -> None:
    body = client.post("/v1/porondam", json={"bride": NIMALI, "groom": KASUN, "lang": "si"}).json()
    assert body["status"] == "ok"
    assert body["bride"]["mode"] == "full"
    assert body["bride"]["lagna"] == "simha"
    # Each planet's sign and house, for the marriage combinations (docs/17, match chapter 5).
    placements = {p["body"]: p for p in body["bride"]["placements"]}
    assert len(placements) == 9
    assert placements["moon"]["sign"] == "vrischika"
    assert placements["moon"]["house"] == 4
    assert all(set(p) == {"body", "sign", "house", "navamsha_house"} for p in placements.values())
    # The navamsha too, for drawing both charts on the result: the same as the bride's own chart.
    birth = {key: value for key, value in NIMALI.items() if key != "name"}
    chart = client.post("/v1/charts", json=birth).json()["chart"]
    assert body["bride"]["navamsha_lagna"] == chart["lagna"]["navamsha_sign"]
    assert {p["body"]: p["navamsha_house"] for p in placements.values()} == {
        p["body"]: p["navamsha_house"] for p in chart["planets"]
    }
    assert body["kuja"]["comparison"] in ("both", "neither", "bride_only", "groom_only")
    assert body["kuja"]["bride"]["present"] is True
    assert "කුජ" in body["kuja"]["reason"]
    assert body["match"]["summary_text"]
    # Both birth dates are known, so the weekdays count: Wednesday and Monday.
    assert body["match"]["score"]["total"] == 20
    graha = next(f for f in body["match"]["factors"] if f["id"] == "graha")
    assert graha["checked"] is True
    weekday = next(f for f in body["match"]["factors"] if f["id"] == "weekday")
    assert weekday["checked"] is True
    assert weekday["facts"] == {"bride_weekday": "wednesday", "groom_weekday": "monday", "count": 6}
    # Count 6 does not agree by its own rule, but Graha agrees, which softens it: medium.
    assert weekday["passed"] is True
    assert weekday["medium"] is True
    assert weekday["softened_by"] == ["graha_agrees"]
    assert "බදාදා" in weekday["reason"]


def test_mixed_match(client: TestClient) -> None:
    body = client.post(
        "/v1/porondam", json={"bride": NIMALI, "groom": {"nakshatra": "rohini", "pada": 1}}
    ).json()
    assert body["status"] == "ok"
    assert body["groom"]["mode"] == "quick"
    assert body["kuja"] is None


def test_ambiguous_time_says_whose(client: TestClient) -> None:
    groom = {
        "date": "2003-10-26",
        "time": "01:30",
        "latitude": 51.5,
        "longitude": -0.12,
        "timezone": "Europe/London",
    }
    body = client.post("/v1/porondam", json={"bride": NIMALI, "groom": groom}).json()
    assert body["status"] == "ambiguous"
    assert body["waiting_for"] == "groom"
    assert len(body["time"]["options"]) == 2
    assert body["match"] is None


def test_errors(client: TestClient) -> None:
    quick = {"nakshatra": "rohini", "pada": 1}
    assert (
        client.post(
            "/v1/porondam", json={"bride": {"nakshatra": "pluto", "pada": 1}, "groom": quick}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/v1/porondam", json={"bride": {"nakshatra": "rohini", "pada": 5}, "groom": quick}
        ).status_code
        == 422
    )
    assert client.post("/v1/porondam", json={"bride": quick}).status_code == 422
    unknown = {**NIMALI, "place_id": 999999999}
    assert client.post("/v1/porondam", json={"bride": unknown, "groom": quick}).status_code == 404


def test_stars_that_match_one_star(client: TestClient) -> None:
    response = client.get("/v1/porondam/stars/anuradha", params={"pada": 2})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=3600"
    body = response.json()
    assert body["name"] == "Anuradha"
    assert body["rashi"] == "vrischika"
    assert body["role"] == "bride"
    assert body["provisional"] is True
    # Anuradha has a separate row for the same quarter within its sign.
    assert len(body["matches"]) == 37
    rohini = next(m for m in body["matches"] if m["nakshatra"] == "rohini")
    # The same pair as the quick match above.
    assert rohini["score"] == {"passed": 15, "total": 20}
    assert rohini["essential_pass"] is True
    assert [c["id"] for c in rohini["hard_checks"]] == ["rajju", "vedha"]
    assert body["matches"][0]["essential_pass"] is True


def test_stars_in_sinhala_and_as_the_groom(client: TestClient) -> None:
    body = client.get("/v1/porondam/stars/rohini", params={"role": "groom", "lang": "si"}).json()
    assert body["name"] == "රෙහෙණ"
    assert body["role"] == "groom"
    anuradha = next(m for m in body["matches"] if m["nakshatra"] == "anuradha")
    assert anuradha["name"] == "අනුර"
    assert anuradha["hard_checks"][0]["name"]


def test_stars_reject_an_unknown_star_or_pada(client: TestClient) -> None:
    assert client.get("/v1/porondam/stars/polaris").status_code == 422
    assert client.get("/v1/porondam/stars/rohini", params={"pada": 5}).status_code == 422


AS_OF = "2026-11-12T08:00:00Z"


def test_timeline_for_a_full_couple(client: TestClient) -> None:
    body = client.post(
        "/v1/porondam/timeline", json={"bride": NIMALI, "groom": KASUN, "as_of": AS_OF}
    ).json()
    assert body["status"] == "ok"
    timeline = body["timeline"]
    assert (timeline["start"], timeline["end"]) == ("2026-11-12", "2036-11-12")
    assert timeline["rule_set"] == "couple_v2"
    assert timeline["provisional"] is True
    bride, groom = timeline["bride"], timeline["groom"]
    # Nimali's Moon is in Vrischika and Kasun's in Kanya. Saturn in Mithuna (2032 to 2034) is
    # the 8th from Vrischika; Saturn in Simha (from 2036) is the 12th from Kanya.
    assert [(p["kind"], p["start"][:4]) for p in bride["saturn"]] == [("ashtama", "2032")]
    assert bride["saturn"][0]["text"].startswith("Saturn is in the 8th sign from the Moon from")
    assert groom["saturn"][-1]["kind"] == "erashtaka"
    assert groom["saturn"][-1]["continues"] is True
    assert "stays past 12 November 2036" in groom["saturn"][-1]["text"]
    assert bride["mode"] == "full"
    assert bride["dasha"][0]["start"] <= "2026-11-12" < bride["dasha"][0]["end"]
    assert bride["dasha"][0]["sub"]
    assert "main period until" in bride["dasha_now"]
    assert timeline["overlaps"] == []


def test_timeline_by_birth_stars_has_saturn_but_no_dasha(client: TestClient) -> None:
    body = client.post(
        "/v1/porondam/timeline",
        json={
            "bride": {"nakshatra": "revati", "pada": 1},
            "groom": {"nakshatra": "ashwini", "pada": 1},
            "as_of": AS_OF,
            "lang": "si",
        },
    ).json()
    timeline = body["timeline"]
    bride, groom = timeline["bride"], timeline["groom"]
    assert bride["mode"] == "quick"
    assert bride["dasha"] is None
    assert bride["dasha_now"] is None
    # Meena and Mesha Moons: both are in Erashtaka now, so the periods overlap from the start.
    assert bride["saturn"][0]["kind"] == groom["saturn"][0]["kind"] == "erashtaka"
    assert bride["saturn"][0]["from_before"] is True
    assert "එරාෂ්ටකය" in bride["saturn"][0]["text"]
    assert timeline["overlaps"][0]["from_before"] is True
    assert "සෙනසුරු" in timeline["overlaps"][0]["text"]


def test_timeline_for_a_mixed_couple(client: TestClient) -> None:
    body = client.post(
        "/v1/porondam/timeline",
        json={"bride": NIMALI, "groom": {"nakshatra": "rohini", "pada": 1}, "as_of": AS_OF},
    ).json()
    assert body["timeline"]["bride"]["dasha"]
    assert body["timeline"]["groom"]["dasha"] is None


def test_timeline_with_an_unclear_clock_time_says_whose(client: TestClient) -> None:
    groom = {
        "date": "2003-10-26",
        "time": "01:30",
        "latitude": 51.5,
        "longitude": -0.12,
        "timezone": "Europe/London",
    }
    body = client.post("/v1/porondam/timeline", json={"bride": NIMALI, "groom": groom}).json()
    assert body["status"] == "ambiguous"
    assert body["waiting_for"] == "groom"
    assert body["timeline"] is None


def test_a_softened_factor_says_what_softens_it(client: TestClient) -> None:
    # Ashwini and Ashlesha share the feet rajju, one ascending and one descending.
    for lang, word in (("en", "ascending"), ("si", "ආරෝහණ")):
        body = client.post(
            "/v1/porondam",
            json={
                "bride": {"nakshatra": "ashwini", "pada": 1},
                "groom": {"nakshatra": "ashlesha", "pada": 1},
                "lang": lang,
            },
        ).json()
        rajju = next(f for f in body["match"]["hard_checks"] if f["id"] == "rajju")
        # It passes the essential check as medium, and its reason says it would not on its own.
        assert rajju["passed"] is True
        assert rajju["medium"] is True
        assert rajju["softened_by"] == ["rajju_direction"]
        if lang == "en":
            assert rajju["reason"].endswith("which on its own would not pass this essential check.")
        assert word in rajju["softened_text"][0]
        # Every other factor a tradition softens is medium, and counts as agreeing.
        softened = [f for f in body["match"]["factors"] if f["softened_by"]]
        assert softened
        assert all(f["passed"] and f["medium"] and f["softened_text"] for f in softened)
        # Its reason is still the rule's own: the sentence for a factor that does not agree.
        if lang == "en":
            vashya = next(f for f in softened if f["id"] == "vashya")
            assert vashya["reason"].startswith("Neither sign")
        assert not any(f["softened_by"] for f in body["match"]["factors"] if not f["passed"])
        assert body["match"]["summary"] != "essential_fail"


def test_directory_marks_a_softened_essential_check(client: TestClient) -> None:
    rows = client.get("/v1/porondam/stars/ashwini?pada=1").json()["matches"]
    row = next(m for m in rows if m["nakshatra"] == "ashlesha" and 3 in m["padas"])
    rajju = next(c for c in row["hard_checks"] if c["id"] == "rajju")
    assert rajju["passed"] and rajju["medium"] and rajju["softened_by"] == ["rajju_direction"]


def test_same_or_neutral_lords_are_not_called_friends(client: TestClient) -> None:
    from app.engine.marriage import relation

    # Ashwini 1 is in Mars's Aries, Krittika 2 in Venus's Taurus.
    assert relation("mars", "venus") == "neutral"
    for lang, word in (("en", "neither treats the other as an enemy"), ("si", "සතුරන්")):
        result = client.post(
            "/v1/porondam",
            json={
                "bride": {"nakshatra": "ashwini", "pada": 1},
                "groom": {"nakshatra": "krittika", "pada": 2},
                "lang": lang,
            },
        ).json()
        factors = {f["id"]: f for f in result["match"]["factors"]}
        for name in ("gana", "rashi"):
            assert factors[name]["softened_by"] == ["lords_friendly"]
            assert word in factors[name]["softened_text"][0]
            assert factors[name]["medium"] and factors[name]["passed"]


def test_old_softening_is_reworded_without_rescoring_or_rewriting(client: TestClient) -> None:
    from copy import deepcopy

    from app.api.snapshots import open_porondam

    response = client.post(
        "/v1/porondam",
        json={
            "bride": {"nakshatra": "ashwini", "pada": 1},
            "groom": {"nakshatra": "krittika", "pada": 2},
            "lang": "en",
        },
    ).json()
    for f in response["match"]["factors"]:
        if f["softened_by"]:
            f["softened_text"] = ["An earlier explanation."]
    snapshot = {"result": {"en": response}}
    original = deepcopy(snapshot)
    view = open_porondam(snapshot, "en").match
    assert view and view.score.model_dump() == response["match"]["score"]
    for item in view.factors:
        if item.softened_by:
            assert "Sidera" in item.softened_text[0]
    assert snapshot == original


def test_short_match_summary_covers_half_and_exceptions(client: TestClient) -> None:
    from typing import Literal

    from app.api.snapshots import open_porondam

    bride = {"nakshatra": "ashwini", "pada": 1}
    cases: tuple[tuple[Literal["en", "si"], str, str, str], ...] = (
        ("en", "Exactly half", "Rajju passes only by an exception", "Only 18 checked"),
        ("si", "හරි අඩක්", "විශේෂ නියමයක් නිසා පමණක්", "පරීක්ෂා කළේ කරුණු 18 ක් පමණයි"),
    )
    for language, half, exception, limit in cases:
        for star, quarter, count, phrase in (
            ("krittika", 2, 10, half),
            ("ashlesha", 1, 16, exception),
            ("jyeshtha", 1, 13, exception),
        ):
            body = client.post(
                "/v1/porondam",
                json={
                    "bride": bride,
                    "groom": {"nakshatra": star, "pada": quarter},
                    "lang": language,
                },
            ).json()
            original = body["match"]
            assert original["score"] == {"passed": count, "total": 20}
            text = original["summary_text"]
            assert phrase in text
            assert limit in text
            if star == "jyeshtha" and language == "en":
                assert "Vedha needs review" in text
            original["summary_text"] = "Old explanation"
            restored = open_porondam({"result": {language: body}}, language)
            assert restored.match and restored.match.summary_text == text
            assert restored.match.score.passed == count
            assert original["summary_text"] == "Old explanation"
