import logging

import pytest
from fastapi.testclient import TestClient

from app.api.guardian import WORDING

COLOMBO = 1248991


def test_a_star_page(client: TestClient) -> None:
    response = client.get("/v1/baby/letters/ardra", params={"lang": "en"})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=3600"
    body = response.json()
    assert (body["rule_set"], body["provisional"]) == ("name_letters_si_v1", True)
    assert (body["star"], body["star_name"], body["star_number"]) == ("ardra", "Ardra", 6)
    assert [p["letter"] for p in body["padas"]] == ["කු", "ඝ", "ඞ", "ඡ"]
    assert [p["latin"] for p in body["padas"]] == ["Ku", "Gha", "Nga", "Chha"]
    assert body["padas"][3]["others"] == ["ච", "ජ"]
    assert {p["rashi"] for p in body["padas"]} == {"mithuna"}
    assert (body["padas"][0]["from_degree"], body["padas"][0]["to_degree"]) == (
        6.666667,
        10.0,
    )


def test_a_star_that_spans_two_signs(client: TestClient) -> None:
    body = client.get("/v1/baby/letters/krittika", params={"lang": "si"}).json()
    assert body["star_name"] == "කැති"
    assert [p["rashi"] for p in body["padas"]] == ["mesha", "vrishabha", "vrishabha", "vrishabha"]
    assert body["padas"][1]["rashi_name"] == "වෘෂභ"


def test_an_unknown_star(client: TestClient) -> None:
    assert client.get("/v1/baby/letters/pluto").status_code == 404


def test_all_stars(client: TestClient) -> None:
    body = client.get("/v1/baby/letters").json()
    assert len(body["stars"]) == 27
    assert body["stars"][26]["padas"][3]["letter"] == "චි"
    assert body["stars"][17]["padas"][0]["latin"] == "No"


def test_letters_for_a_birth(client: TestClient) -> None:
    response = client.post(
        "/v1/baby/letters",
        json={
            "date": "2024-01-18",
            "time": "11:50",
            "place_id": COLOMBO,
            "lang": "en",
            "guardian_consent": True,
        },
    )
    assert response.status_code == 200
    body = response.json()
    chart = body["chart"]
    assert (chart["star"], chart["pada"], chart["rashi"]) == ("ashwini", 2, "mesha")
    assert (chart["weekday"], chart["timezone"], chart["offset"]) == (
        "thursday",
        "Asia/Colombo",
        "UTC+05:30",
    )
    assert chart["day_note"] == "Born after sunrise, so the day is Thursday."
    assert chart["time_check"]["lagna_changes_within"] == 5
    assert (body["letter"]["letter"], body["letter"]["latin"]) == ("චෙ", "Che")
    assert len(body["star_letters"]["padas"]) == 4
    assert body["nearby"] == []
    assert body["lagna_letters"]["key"] == chart["lagna"]
    assert body["weekday_letters"]["letters"] == ["ත", "ථ", "ද", "ධ", "න"]


def test_a_birth_before_sunrise_belongs_to_the_day_before(client: TestClient) -> None:
    body = client.post(
        "/v1/baby/letters",
        json={
            "date": "2024-01-18",
            "time": "05:50",
            "place_id": COLOMBO,
            "lang": "si",
            "guardian_consent": True,
        },
    ).json()
    assert body["chart"]["weekday"] == "wednesday"
    assert "හිරු උදාවට පෙර" in body["chart"]["day_note"]
    assert body["weekday_letters"]["key"] == "wednesday"


def test_a_birth_near_a_pada_change(client: TestClient) -> None:
    body = client.post(
        "/v1/baby/letters",
        json={
            "date": "2024-01-18",
            "time": "15:10",
            "place_id": COLOMBO,
            "lang": "en",
            "guardian_consent": True,
        },
    ).json()
    assert body["letter"]["letter"] == "චෙ"
    (near,) = body["nearby"]
    assert (near["minutes"], near["direction"], near["pada"], near["letter"]) == (
        3,
        "after",
        3,
        "චො",
    )
    assert near["text"] == (
        "3 minutes later the Moon is in Ashwini pada 3, which gives the letter චො."
    )


def test_coordinates_and_a_time_zone(client: TestClient) -> None:
    body = client.post(
        "/v1/baby/letters",
        json={
            "date": "2024-01-18",
            "time": "06:20",
            "latitude": 51.5,
            "longitude": -0.12,
            "timezone": "Europe/London",
            "guardian_consent": True,
        },
    ).json()
    assert body["status"] == "ok"
    assert (body["chart"]["timezone"], body["chart"]["offset"]) == ("Europe/London", "UTC+00:00")


def test_a_time_that_does_not_exist(client: TestClient) -> None:
    body = client.post(
        "/v1/baby/letters",
        json={
            "date": "2024-03-31",
            "time": "01:30",
            "latitude": 51.5,
            "longitude": -0.12,
            "timezone": "Europe/London",
            "guardian_consent": True,
        },
    ).json()
    assert body["status"] != "ok"
    assert body["chart"] is None and body["letter"] is None


def test_a_birth_needs_a_guardians_consent(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    birth = {"date": "2024-01-18", "time": "11:50", "place_id": COLOMBO, "lang": "en"}
    with caplog.at_level(logging.INFO, logger="astronomia.consent"):
        assert client.post("/v1/baby/letters", json=birth).status_code == 422
        refused = client.post("/v1/baby/letters", json={**birth, "guardian_consent": False})
        assert refused.status_code == 422
        agreed = client.post("/v1/baby/letters", json={**birth, "guardian_consent": True})
    assert agreed.status_code == 200
    # The evidence: that it was given, where and for which wording. Nothing about the child.
    consent = [r.getMessage() for r in caplog.records if r.name == "astronomia.consent"]
    assert consent == [f"guardian consent tool=baby_letters wording={WORDING} lang=en"]


def test_birth_details_are_not_accepted_in_the_address(client: TestClient) -> None:
    response = client.get("/v1/baby/letters", params={"date": "2024-01-18", "time": "11:50"})
    assert "chart" not in response.json()


def test_names_for_letters(client: TestClient) -> None:
    response = client.get(
        "/v1/baby/names",
        params=[("letters", "නි"), ("letters", "නූ"), ("gender", "girl"), ("lang", "si")],
    )
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=3600"
    body = response.json()
    assert (body["version"], body["provisional"]) == ("names_si_v1", True)
    assert [c["letter"] for c in body["letters"]] == ["නි", "නු"]
    nimali = next(n for n in body["names"] if n["en"] == "Nimali")
    assert (nimali["si"], nimali["letter"]) == ("නිමාලි", "නි")
    # Its meaning had no source, so it is left out (docs/12, section 7).
    assert (nimali["meaning"], nimali["meaning_from"]) == ("", "none")
    assert nimali["source"] == "wikipedia_name"
    assert all(n["gender"] in ("girl", "both") for n in body["names"])
    assert {s["key"] for s in body["sources"]} == {
        "wikipedia_name",
        "wikipedia_person",
        "astronomia",
    }


def test_names_in_english_with_a_length(client: TestClient) -> None:
    body = client.get(
        "/v1/baby/names", params={"letters": "ච", "length": "long", "lang": "en"}
    ).json()
    chandrasena = next(n for n in body["names"] if n["en"] == "Chandrasena")
    assert (chandrasena["meaning"], chandrasena["length"], chandrasena["syllables"]) == (
        "Army of the moon",
        "long",
        4,
    )


def test_check_names_by_their_first_letter(client: TestClient) -> None:
    response = client.get(
        "/v1/baby/names/check",
        params=[
            ("letters", "පි"),
            ("letters", "අ"),
            ("names", "ප්‍රියා"),
            ("names", "ආලෝක"),
            ("names", "පාලිත"),
            ("names", "Priya"),
        ],
    )
    assert response.status_code == 200
    got = [(n["si"], n["letter"], n["matches"], n["length"]) for n in response.json()["names"]]
    assert got == [
        ("ප්‍රියා", "පි", True, "short"),
        ("ආලෝක", "අ", True, "medium"),
        ("පාලිත", "ප", False, "medium"),
        ("Priya", None, False, None),
    ]


def test_check_names_needs_letters_and_names(client: TestClient) -> None:
    assert client.get("/v1/baby/names/check", params={"names": "නිමාලි"}).status_code == 422
    assert client.get("/v1/baby/names/check", params={"letters": "නි"}).status_code == 422


def test_names_need_a_letter_from_the_table(client: TestClient) -> None:
    assert client.get("/v1/baby/names").status_code == 422
    assert client.get("/v1/baby/names", params={"letters": "x"}).status_code == 422
    assert client.get("/v1/baby/names", params={"letters": "ඖඖ"}).status_code == 422


@pytest.mark.parametrize("date", ["2024-06-21", "2024-12-21"])
@pytest.mark.parametrize(("lang", "word"), [("en", "calendar"), ("si", "දින දර්ශනය")])
def test_polar_baby_uses_the_calendar_without_claiming_sunrise(
    client: TestClient, date: str, lang: str, word: str
) -> None:
    query: dict[str, str | int] = {"date": date, "place_id": 3133895, "lang": lang}
    day = client.get("/v1/panchanga", params=query).json()
    assert day["sunrise"] is None
    birth = client.post(
        "/v1/baby/letters", json={**query, "time": "11:50", "guardian_consent": True}
    ).json()
    assert birth["chart"]["weekday"] == birth["weekday_letters"]["key"] == day["weekday"]
    assert birth["chart"]["weekday_name"] in birth["chart"]["day_note"]
    assert word in birth["chart"]["day_note"]
