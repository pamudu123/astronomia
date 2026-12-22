"""PDF reports of a hadahan or a porondam match.

The report is worked out again on the server from the birth details in the request body, so
what prints always comes from the engine and never from numbers sent by the browser.

The one exception is the AI reading (docs/17): the chapters the person read on the page come
back with the request and print in their own section, labelled as an AI reading. They are
text the person already saw, not results. A paid report keeps its chapters (app/api/chapters):
it prints every kept chapter and only those, whatever the request holds.
"""

import datetime as dt

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel

from app.api.charts import HadahanResponse, build_hadahan
from app.api.deps import Chapters, Orders, PlacesDb
from app.api.marriage import DeeperRequest, build_deeper
from app.api.porondam import PorondamResponse, build_porondam
from app.api.report_requests import (
    NEEDS_CHOICE,
    HadahanPdf,
    HadahanReport,
    PdfRequest,
    PorondamPdf,
    PorondamReport,
    ReadingChapter,
    ReportRequest,
)
from app.api.saved import Current, SettingsDep, input_hash
from app.explain.labels import Lang
from app.reports.chapter_titles import CHAPTER_TITLES
from app.reports.render import Chapter, render_hadahan, render_porondam
from app.tiers import report_access

# Kept importable from here, where they used to be defined.
__all__ = [
    "NEEDS_CHOICE",
    "HadahanPdf",
    "HadahanReport",
    "PdfRequest",
    "PorondamPdf",
    "PorondamReport",
    "ReadingChapter",
    "ReportRequest",
    "router",
]

router = APIRouter(tags=["reports"])


class FullResult(BaseModel):
    hadahan: HadahanResponse | None = None
    porondam: PorondamResponse | None = None


@router.post("/v1/reports/result")
def full_result(
    body: ReportRequest,
    db: PlacesDb,
    session: Current,
    orders: Orders,
    settings: SettingsDep,
    response: Response,
) -> FullResult:
    """Rebuild the complete report only for the account and inputs entitled to it."""
    response.headers["Cache-Control"] = "private, no-store"
    user = session.found.user if session.found else None
    report_hash = input_hash(body.model_dump(mode="json"))
    access = report_access(orders, user, body.kind, report_hash, settings.paid_reports)
    if not access.allows("full_detail"):
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, "full report required")
    if isinstance(body, HadahanReport):
        chart = build_hadahan(body.birth, db).response
        if chart.status != "ok":
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NEEDS_CHOICE)
        return FullResult(hadahan=chart)
    match = build_porondam(body.match, db).response
    if match.status != "ok":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NEEDS_CHOICE)
    return FullResult(porondam=match)


def _pdf(content: bytes, kind: str) -> Response:
    return Response(
        content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="sidera-{kind}.pdf"',
            "Cache-Control": "no-store",
        },
    )


def _kept_reading(kept: dict[str, str], lang: Lang) -> list[Chapter]:
    """Every kept chapter, titled and ordered here. (The agent writes no other ids.)"""
    return [
        (chapter_id, titles[lang], kept[chapter_id])
        for chapter_id, titles in CHAPTER_TITLES.items()
        if chapter_id in kept
    ]


@router.post(
    "/v1/reports/pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "The report"}},
)
def report_pdf(
    body: PdfRequest,
    db: PlacesDb,
    session: Current,
    orders: Orders,
    kept_chapters: Chapters,
    settings: SettingsDep,
) -> Response:
    """A print ready A4 report, in the language of the request (`lang`).

    A paid report gets the full PDF: the cover, the diagrams, every Kuja dosha condition and the
    AI reading (docs/18, section 6). Any other report gets the short free PDF: what the free page
    shows, with no AI text.
    """
    today = dt.datetime.now(dt.UTC).date()
    user = session.found.user if session.found else None
    report_hash = input_hash(body.model_dump(mode="json", exclude={"reading"}))
    access = report_access(orders, user, body.kind, report_hash, settings.paid_reports)
    full = access.allows("full_pdf")
    lang = body.birth.lang if isinstance(body, HadahanPdf) else body.match.lang
    if body.includes_child():
        chapters: list[Chapter] = []
    elif access.order_id and settings.chat_key:
        # A paid report: what the server keeps, never what the browser sent.
        chapters = _kept_reading(kept_chapters.kept(access.order_id, lang), lang)
    else:
        # Paid reports are off, or a local run with no key, so no chapter can be kept.
        chapters = [(c.id, c.title, c.text) for c in (body.reading if full else [])]
    if isinstance(body, HadahanPdf):
        hadahan = build_hadahan(body.birth, db)
        if hadahan.response.status != "ok":
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NEEDS_CHOICE)
        made_on = body.birth.as_of.date() if body.birth.as_of else today
        pdf = render_hadahan(hadahan, body.birth, body.name.strip(), made_on, chapters, full=full)
        return _pdf(pdf, "hadahan")

    match = build_porondam(body.match, db)
    if match.response.status != "ok":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NEEDS_CHOICE)
    # The deeper checks print in the paid PDF only, worked out here as the page does.
    deeper = build_deeper(DeeperRequest(**body.match.model_dump()), db).deeper if full else None
    pdf = render_porondam(match, body.match.lang, today, chapters, full=full, deeper=deeper)
    return _pdf(pdf, "porondam")
