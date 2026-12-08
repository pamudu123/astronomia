"""The Feedback page's endpoint (docs/27): kept here, passed on to the owner's Sheet."""

import base64
import io
import json
import urllib.request
import uuid
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.api.feedback import page_path
from app.feedback import images as pictures
from app.feedback.images import BadImage
from app.feedback.sheet import Sheet, SheetFailed, SheetRefused
from app.store.accounts import AccountStore
from app.store.feedback import FeedbackStore
from tests.auth import browser
from tests.conftest import Clock, FakeSheet


def picture(size: tuple[int, int] = (40, 30), fmt: str = "PNG", **save: Any) -> str:
    image = Image.new("RGBA" if fmt == "PNG" else "RGB", size, (200, 120, 40))
    out = io.BytesIO()
    image.save(out, fmt, **save)
    return base64.b64encode(out.getvalue()).decode()


def body(**changes: Any) -> dict[str, Any]:
    sent: dict[str, Any] = {
        "kind": "problem",
        "message": "The chart page stays blank on my phone.",
        "lang": "en",
        "page": "/en/hadahan",
    }
    sent.update(changes)
    return sent


def test_a_message_is_kept_and_passed_on(
    client: TestClient, feedbacks: FeedbackStore, sheet: FakeSheet
) -> None:
    response = client.post(
        "/v1/feedback",
        json=body(email=" asha@example.com ", images=[picture(), picture(fmt="JPEG")]),
        headers={"user-agent": "Phone browser 1.0"},
    )
    assert response.status_code == 201
    assert response.headers["cache-control"] == "no-store"
    kept = feedbacks.get(response.json()["id"])
    assert kept is not None
    assert (kept.kind, kept.email, kept.page, kept.images) == (
        "problem",
        "asha@example.com",
        "/en/hadahan",
        2,
    )
    assert kept.message == "The chart page stays blank on my phone."
    assert kept.user_agent == "Phone browser 1.0"
    assert kept.user_id is None
    assert kept.sent_at is not None  # the Sheet took it
    [(sent, images)] = sheet.sent
    assert sent.id == kept.id
    assert [image.data[:2] for image in images] == [b"\xff\xd8", b"\xff\xd8"]  # both JPEGs now


def test_the_text_is_kept_when_the_sheet_is_down(
    client: TestClient, feedbacks: FeedbackStore, sheet: FakeSheet
) -> None:
    sheet.fail = True
    response = client.post("/v1/feedback", json=body())
    assert response.status_code == 201
    kept = feedbacks.get(response.json()["id"])
    assert kept is not None and kept.sent_at is None


def test_a_signed_in_sender_is_named(client: TestClient, feedbacks: FeedbackStore) -> None:
    user = str(uuid.uuid4())
    google = browser(client, user, anonymous=False)
    assert google.get("/v1/me").status_code == 200  # the account exists
    response = google.post("/v1/feedback", json=body(kind="payment"))
    kept = feedbacks.get(response.json()["id"])
    assert kept is not None and kept.user_id == user


def test_a_bad_sign_in_does_not_stop_feedback(
    client: TestClient, feedbacks: FeedbackStore, accounts: AccountStore
) -> None:
    response = client.post(
        "/v1/feedback", json=body(), headers={"Authorization": "Bearer not-a-token"}
    )
    assert response.status_code == 201
    kept = feedbacks.get(response.json()["id"])
    assert kept is not None and kept.user_id is None
    # A guest the backend has not seen is not given an account by sending feedback.
    stranger_id = str(uuid.uuid4())
    stranger = browser(client, stranger_id)
    assert stranger.post("/v1/feedback", json=body()).status_code == 201
    assert accounts.find_user(stranger_id, "guest") is None


def test_deleting_the_account_deletes_its_feedback(
    client: TestClient, feedbacks: FeedbackStore
) -> None:
    user = str(uuid.uuid4())
    google = browser(client, user, anonymous=False)
    google.get("/v1/me")
    sent = google.post("/v1/feedback", json=body()).json()["id"]
    other = client.post("/v1/feedback", json=body()).json()["id"]
    assert google.delete("/v1/me").status_code == 204
    assert feedbacks.get(sent) is None
    assert feedbacks.get(other) is not None


@pytest.mark.parametrize(
    "changes",
    [
        {"kind": "praise"},
        {"message": "   "},
        {"message": "x" * 4001},
        {"email": "not an address"},
        {"lang": "ta"},
        {"images": [picture()] * 4},
    ],
)
def test_wrong_fields_are_refused(
    client: TestClient, sheet: FakeSheet, changes: dict[str, Any]
) -> None:
    assert client.post("/v1/feedback", json=body(**changes)).status_code == 422
    assert sheet.sent == []


@pytest.mark.parametrize(
    "image",
    [
        "not base64 at all!",
        base64.b64encode(b"GIF89a" + b"\0" * 40).decode(),  # a GIF: not accepted
        base64.b64encode(b"%PDF-1.7 pretending to be a picture").decode(),
        picture(fmt="BMP"),
    ],
)
def test_anything_but_a_picture_is_refused(client: TestClient, image: str) -> None:
    response = client.post("/v1/feedback", json=body(images=[image]))
    assert response.status_code == 422
    assert response.json()["detail"] == "bad_image"


def test_a_robot_filling_the_hidden_field_is_dropped(
    client: TestClient, feedbacks: FeedbackStore, sheet: FakeSheet
) -> None:
    response = client.post("/v1/feedback", json=body(website="https://spam.example"))
    assert response.status_code == 201
    assert feedbacks.get(response.json()["id"]) is None
    assert sheet.sent == []


def test_one_network_may_send_five_an_hour(client: TestClient, clock: Clock) -> None:
    for _ in range(5):
        assert client.post("/v1/feedback", json=body()).status_code == 201
    refused = client.post("/v1/feedback", json=body())
    assert (refused.status_code, refused.json()["detail"]) == (429, "too_many")
    other = {"x-forwarded-for": "203.0.113.9"}
    assert client.post("/v1/feedback", json=body(), headers=other).status_code == 201
    clock.advance(hours=1, seconds=1)
    assert client.post("/v1/feedback", json=body()).status_code == 201


def test_another_site_cannot_send_feedback(client: TestClient) -> None:
    response = client.post("/v1/feedback", json=body(), headers={"origin": "https://evil.example"})
    assert response.status_code == 403


@pytest.mark.parametrize(
    ("page", "kept"),
    [
        ("/en/hadahan", "/en/hadahan"),
        ("/en/porondam?bride=anuradha.2&groom=rohini.1#result", "/en/porondam"),
        ("https://sidera.lk/si/nakath?x=1", "/si/nakath"),
        ("/en/s/AbCdEf123", "/en/s/…"),
        ("/si/s/AbCdEf123/extra", "/si/s/…/extra"),
        ("javascript:alert(1)", ""),
        ("/en/<script>", ""),
        ("", ""),
    ],
)
def test_only_the_path_of_the_page_is_kept(page: str, kept: str) -> None:
    assert page_path(page) == kept


# Pictures


def test_a_picture_loses_its_hidden_details_and_is_made_smaller() -> None:
    photo = Image.new("RGB", (4000, 3000), (10, 20, 30))
    exif = Image.Exif()
    exif[0x8825] = {2: (6.0, 55.0, 0.0)}  # GPS position
    exif[0x010F] = "Phone maker"
    out = io.BytesIO()
    photo.save(out, "JPEG", exif=exif, quality=40)
    assert len(out.getvalue()) <= pictures.MAX_BYTES

    cleaned = pictures.clean(out.getvalue())
    assert (cleaned.width, cleaned.height) == (1600, 1200)
    with Image.open(io.BytesIO(cleaned.data)) as again:
        assert again.format == "JPEG"
        assert dict(again.getexif()) == {}
        assert "exif" not in again.info


def test_a_photo_is_turned_the_way_the_camera_meant() -> None:
    photo = Image.new("RGB", (80, 40), "white")
    exif = Image.Exif()
    exif[0x0112] = 6  # Orientation: turn 90 degrees
    out = io.BytesIO()
    photo.save(out, "JPEG", exif=exif)
    cleaned = pictures.clean(out.getvalue())
    assert (cleaned.width, cleaned.height) == (40, 80)


def test_a_see_through_screenshot_is_laid_on_white() -> None:
    clear = Image.new("RGBA", (10, 10), (0, 0, 0, 0))
    out = io.BytesIO()
    clear.save(out, "PNG")
    cleaned = pictures.clean(out.getvalue())
    with Image.open(io.BytesIO(cleaned.data)) as again:
        assert again.convert("RGB").getpixel((5, 5)) == (255, 255, 255)


def test_a_picture_too_large_or_with_too_many_pixels_is_refused() -> None:
    with pytest.raises(BadImage, match="too large"):
        pictures.decode(base64.b64encode(b"\0" * (pictures.MAX_BYTES + 1)).decode())
    huge = Image.new("1", (10_000, 5_000))  # 50 megapixels, a few KB as a PNG
    out = io.BytesIO()
    huge.save(out, "PNG")
    assert len(out.getvalue()) < pictures.MAX_BYTES
    with pytest.raises(BadImage, match="too many pixels"):
        pictures.clean(out.getvalue())


def test_a_data_address_is_read_as_its_picture() -> None:
    data = pictures.decode("data:image/png;base64," + picture())
    assert data.startswith(b"\x89PNG")


# Passing on to the Sheet


class Answer(io.BytesIO):
    def __enter__(self) -> "Answer":
        return self

    def __exit__(self, *exc: object) -> None:
        return None


def test_the_sheet_is_sent_the_message_and_its_pictures(
    monkeypatch: pytest.MonkeyPatch, client: TestClient, feedbacks: FeedbackStore
) -> None:
    sent: list[dict[str, Any]] = []

    def urlopen(request: urllib.request.Request, timeout: float) -> Answer:
        assert request.full_url == "https://script.google.com/macros/s/test/exec"
        assert isinstance(request.data, bytes)
        sent.append(json.loads(request.data))
        return Answer(b'{"ok": true}')

    monkeypatch.setattr(urllib.request, "urlopen", urlopen)
    feedback = feedbacks.get(client.post("/v1/feedback", json=body()).json()["id"])
    assert feedback is not None
    cleaned = [pictures.clean(base64.b64decode(picture()))]
    Sheet("https://script.google.com/macros/s/test/exec", "s3cret").send(feedback, cleaned)

    [payload] = sent
    assert payload["secret"] == "s3cret"
    assert (payload["id"], payload["kind"], payload["page"]) == (
        feedback.id,
        "problem",
        "/en/hadahan",
    )
    [image] = payload["images"]
    assert image["type"] == "image/jpeg"
    assert image["name"].endswith(f"-problem-{feedback.id[:8]}-1.jpg")
    assert base64.b64decode(image["data"]) == cleaned[0].data


def test_the_sheet_saying_no_is_not_tried_again(
    monkeypatch: pytest.MonkeyPatch, client: TestClient, feedbacks: FeedbackStore
) -> None:
    calls: list[int] = []

    def urlopen(request: urllib.request.Request, timeout: float) -> Answer:
        calls.append(1)
        return Answer(b'{"ok": false, "error": "wrong secret"}')

    monkeypatch.setattr(urllib.request, "urlopen", urlopen)
    feedback = feedbacks.get(client.post("/v1/feedback", json=body()).json()["id"])
    assert feedback is not None
    with pytest.raises(SheetRefused, match="wrong secret"):
        Sheet("https://script.google.com/x", "s").send(feedback, [])
    assert calls == [1]


def test_a_sheet_that_cannot_be_reached_is_tried_twice(
    monkeypatch: pytest.MonkeyPatch, client: TestClient, feedbacks: FeedbackStore
) -> None:
    calls: list[int] = []

    def urlopen(request: urllib.request.Request, timeout: float) -> Answer:
        calls.append(1)
        if len(calls) == 1:
            raise OSError("connection reset")
        return Answer(b"<html>Sign in to Google</html>")

    monkeypatch.setattr(urllib.request, "urlopen", urlopen)
    monkeypatch.setattr("app.feedback.sheet.WAIT_BETWEEN", 0)
    feedback = feedbacks.get(client.post("/v1/feedback", json=body()).json()["id"])
    assert feedback is not None
    with pytest.raises(SheetFailed, match="JSON"):
        Sheet("https://script.google.com/x", "s").send(feedback, [])
    assert len(calls) == 2
