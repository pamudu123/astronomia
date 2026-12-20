"""The versions published so far are awaiting practitioner review, including legacy snapshots."""

from pathlib import Path
from typing import Any

import pytest
import yaml

from app.api.report_requests import HadahanReport, PorondamReport
from app.api.snapshots import (
    hadahan_snapshot,
    open_hadahan,
    open_porondam,
    open_shared_hadahan,
    porondam_snapshot,
)
from app.engine import changes, couple, forecast, yearly
from tests.test_api_saved import hadahan, porondam

RULES = Path(__file__).parents[1] / "app" / "data" / "rules"


@pytest.mark.parametrize("path", sorted(RULES.glob("*.yaml")), ids=lambda path: path.stem)
def test_rules_have_no_unearned_approval(path: Path) -> None:
    text = path.read_text(encoding="utf-8")
    assert yaml.safe_load(text)["provisional"] is True
    assert "Confirmed by a practising astrologer" not in text


def test_interpretations_are_provisional() -> None:
    assert all((changes.PROVISIONAL, couple.PROVISIONAL, forecast.PROVISIONAL, yearly.PROVISIONAL))


def test_existing_links_and_saved_results_keep_the_numbers_but_correct_the_status(
    places_db: Path,
) -> None:
    chart = hadahan_snapshot(HadahanReport.model_validate(hadahan()), places_db)
    match = porondam_snapshot(PorondamReport.model_validate(porondam()), places_db)
    original: dict[str, Any] = chart["result"]["en"]
    original["kuja"]["provisional"] = original["birth_table"]["provisional"] = False
    couple_data = match["result"]["en"]
    couple_data["match"]["provisional"] = False
    for side in ("bride", "groom"):
        couple_data["kuja"][side]["provisional"] = False
    for view in (open_hadahan(chart, "en"), open_shared_hadahan(chart, "en")):
        assert view.result.kuja and view.result.kuja.provisional
        assert view.result.birth_table and view.result.birth_table.provisional
        assert (
            view.result.chart
            and view.result.chart.moon.longitude == original["chart"]["moon"]["longitude"]
        )
    opened = open_porondam(match, "en")
    assert opened.match and opened.match.provisional
    assert opened.match.score.model_dump() == couple_data["match"]["score"]
    assert opened.kuja and opened.kuja.bride.provisional and opened.kuja.groom.provisional
    assert original["kuja"]["provisional"] is False
    assert couple_data["match"]["provisional"] is False
