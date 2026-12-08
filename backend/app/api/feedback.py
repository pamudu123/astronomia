"""The Feedback page: ideas, complaints and problem reports, with up to 3 pictures (docs/27).

`POST /v1/feedback` checks the message, cleans each picture (app/feedback/images.py), keeps the
text in the database and answers at once. The message then goes on to the owner's Google Sheet
in the background (app/feedback/sheet.py), which emails the owner and keeps the pictures in
Google Drive. If the Sheet cannot be reached, the text is still kept here.

Nobody needs an account. When the sender is signed in, the message names the account, so the
owner can find its orders; a sign in that fails the check is simply left out.
"""

import logging
import re
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field, field_validator

from app.api.chat import network_hash
from app.api.deps import Accounts, Feedbacks, FeedbackSheet, Tokens
from app.api.saved import PRIVATE, SettingsDep, _client_address, same_site
from app.auth import BadToken, KeysUnavailable, bearer_token
from app.feedback import images as pictures
from app.feedback.images import BadImage, CleanImage
from app.feedback.sheet import Sheet, SheetFailed
from app.store.feedback import Feedback, FeedbackStore, Kind, NewFeedback, TooMany

router = APIRouter(tags=["feedback"])
log = logging.getLogger(__name__)

MAX_MESSAGE = 4000
MAX_IMAGES = 3
# A picture of MAX_BYTES as base64, with room for a `data:image/...;base64,` prefix.
MAX_IMAGE_TEXT = (pictures.MAX_BYTES + 2) // 3 * 4 + 64
EMAIL = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]+$")
# A share page's address holds its private code: only the start of the path is kept.
SHARE_PAGE = re.compile(r"^(/(?:en|si)/s/)[^/]+")
SAFE_PATH = re.compile(r"^/[A-Za-z0-9/_.~%-]*$")

TOO_MANY = "too_many"
BAD_IMAGE = "bad_image"


class FeedbackIn(BaseModel):
    kind: Kind
    message: str = Field(min_length=1, max_length=MAX_MESSAGE)
    # Only when the sender wants a reply.
    email: str = Field(default="", max_length=254)
    lang: Literal["en", "si"] = "en"
    # The page the sender came from. Only its path is kept.
    page: str = Field(default="", max_length=2000)
    # Pictures as base64 (a `data:` address is fine), each at most 1 MB once decoded.
    images: list[Annotated[str, Field(max_length=MAX_IMAGE_TEXT)]] = Field(
        default_factory=list, max_length=MAX_IMAGES
    )
    # A field people never see or fill in. Anything in it means a robot sent the form.
    website: str = Field(default="", max_length=500)

    @field_validator("message")
    @classmethod
    def _message(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("the message is empty")
        return value

    @field_validator("email")
    @classmethod
    def _email(cls, value: str) -> str:
        value = value.strip()
        if value and not EMAIL.match(value):
            raise ValueError("not an email address")
        return value


class FeedbackOut(BaseModel):
    id: str


def page_path(page: str) -> str:
    """The path of a page on this site, without its query, hash or a share page's code."""
    path = page.split("#", 1)[0].split("?", 1)[0].strip()
    if "://" in path:  # a whole address: keep only its path
        path = "/" + path.split("://", 1)[1].partition("/")[2]
    if not SAFE_PATH.match(path):
        return ""
    return SHARE_PAGE.sub(r"\1…", path)[:300]


def _account(request: Request, accounts: Accounts, tokens: Tokens) -> str | None:
    """The account behind the sign in, if any. No account is made here, and a sign in that
    fails the check counts as none: feedback never needs one."""
    token = bearer_token(request.headers.get("authorization"))
    if token is None or tokens is None:
        return None
    try:
        caller = tokens.check(token)
    except (BadToken, KeysUnavailable):
        return None
    user = accounts.find_user(caller.id, caller.kind)
    return user.id if user else None


def pass_on(
    sheet: Sheet, store: FeedbackStore, feedback: Feedback, images: list[CleanImage]
) -> None:
    """Sends one message to the Sheet, after the answer has gone back to the browser."""
    try:
        sheet.send(feedback, images)
    except SheetFailed as error:
        log.warning("feedback %s not passed on to the sheet: %s", feedback.id, error)
        return
    store.mark_sent(feedback.id)


@router.post(
    "/v1/feedback",
    response_model=FeedbackOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(same_site)],
    responses={
        422: {"description": "A field is wrong, or a picture is not one we accept (bad_image)"},
        429: {"description": "This network sent as many messages as it may this hour (too_many)"},
    },
)
def send_feedback(
    body: FeedbackIn,
    request: Request,
    response: Response,
    background: BackgroundTasks,
    store: Feedbacks,
    sheet: FeedbackSheet,
    accounts: Accounts,
    tokens: Tokens,
    settings: SettingsDep,
) -> FeedbackOut:
    """Keeps one message and passes it on to the owner. Answers before the owner's Sheet has
    it: the text is kept here either way."""
    response.headers.update(PRIVATE)
    if body.website:
        # A robot. It is told the message went, so it does not try another way.
        log.info("feedback form filled in by a robot, dropped")
        return FeedbackOut(id="00000000-0000-0000-0000-000000000000")
    try:
        cleaned = [pictures.clean(pictures.decode(text)) for text in body.images]
    except BadImage as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, BAD_IMAGE) from error
    new = NewFeedback(
        kind=body.kind,
        message=body.message,
        email=body.email or None,
        lang=body.lang,
        page=page_path(body.page),
        user_agent=(request.headers.get("user-agent") or "")[:300],
        user_id=_account(request, accounts, tokens),
        network=network_hash(_client_address(request), settings),
        images=len(cleaned),
    )
    try:
        feedback = store.add(new, settings.feedback_per_hour)
    except TooMany as error:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, TOO_MANY, headers=PRIVATE) from error
    if sheet is not None:
        background.add_task(pass_on, sheet, store, feedback, cleaned)
    elif cleaned:
        log.warning("feedback %s had pictures, but no sheet is set up to keep them", feedback.id)
    return FeedbackOut(id=feedback.id)
