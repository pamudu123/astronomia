"""What a PDF report, a saved report and a share link are made from: the plain requests.

Kept apart from the endpoints so app/api/reports.py can use the account (app/api/saved.py)
while saved.py and the snapshots use these requests.
"""

from typing import Annotated, Literal

from fastapi import Body
from pydantic import BaseModel, Field

from app.api.charts import HadahanRequest
from app.api.guardian import is_child
from app.api.porondam import PorondamRequest

NEEDS_CHOICE = "the birth time happened twice or not at all on that date: choose one first"


class ReadingChapter(BaseModel):
    """One AI chapter as the person read it. Long enough for the longest chapter.

    The id (`chart.periods`) picks the chapter's picture and diagram; a chapter without one
    prints with a general picture.
    """

    id: str | None = Field(default=None, max_length=40, pattern=r"^[a-z]+\.[a-z]+$")
    title: str = Field(min_length=1, max_length=120)
    text: str = Field(min_length=1, max_length=8000)


# A full chart reading is 12 chapters, plus the 3 topic-only ones.
# A match reading has up to 21 chapters with the deeper checks and the topics (docs/25).
Reading = Annotated[list[ReadingChapter], Field(default_factory=list, max_length=24)]


class HadahanReport(BaseModel):
    kind: Literal["hadahan"]
    name: str = Field(default="", max_length=60)
    birth: HadahanRequest

    def includes_child(self) -> bool:
        return is_child(self.birth.date)


class PorondamReport(BaseModel):
    kind: Literal["porondam"]
    match: PorondamRequest

    def includes_child(self) -> bool:
        return self.match.includes_child()


ReportRequest = Annotated[HadahanReport | PorondamReport, Body(discriminator="kind")]


# The PDF alone also takes the AI reading. Saved reports and share links keep the plain
# requests above: they store results to work out again, never AI text.
class HadahanPdf(HadahanReport):
    reading: Reading


class PorondamPdf(PorondamReport):
    reading: Reading


PdfRequest = Annotated[HadahanPdf | PorondamPdf, Body(discriminator="kind")]
