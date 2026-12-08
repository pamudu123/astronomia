"""Passes feedback on to the owner's Google Sheet (docs/27).

The Sheet has a small Apps Script web app (docs/27-feedback-sheet.gs) that adds a row,
saves the pictures in a Google Drive folder and emails the owner. It is called from here, never
from the browser, so its address and secret stay on the server, and the site's limits and
checks always run first.

Apps Script cannot read request headers, so the secret travels in the body. Its web app answers
a POST with a redirect to the result, which urllib follows with a GET, as Google expects.
"""

import json
import logging
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any

from app.feedback.images import CleanImage
from app.store.feedback import Feedback

log = logging.getLogger(__name__)

# Saving pictures in Drive and sending the email can take Apps Script several seconds.
TIMEOUT = 60
TRIES = 2
WAIT_BETWEEN = 3.0


class SheetFailed(Exception):
    """The Sheet did not take the message."""


class SheetRefused(SheetFailed):
    """The script answered and said no (a wrong secret, a missing setting): trying again with
    the same message would not help."""


@dataclass(frozen=True)
class Sheet:
    url: str
    secret: str

    def payload(self, feedback: Feedback, images: list[CleanImage]) -> dict[str, Any]:
        stamp = feedback.created_at.strftime("%Y%m%d-%H%M%S")
        return {
            "secret": self.secret,
            "id": feedback.id,
            "created_at": feedback.created_at.isoformat(),
            "kind": feedback.kind,
            "message": feedback.message,
            "email": feedback.email or "",
            "lang": feedback.lang,
            "page": feedback.page,
            "user_agent": feedback.user_agent,
            "account": feedback.user_id or "",
            "images": [
                {
                    "name": f"{stamp}-{feedback.kind}-{feedback.id[:8]}-{number}.jpg",
                    "type": "image/jpeg",
                    "data": image.base64,
                }
                for number, image in enumerate(images, start=1)
            ],
        }

    def _post(self, body: bytes) -> None:
        request = urllib.request.Request(
            self.url,
            data=body,
            method="POST",
            headers={"content-type": "application/json", "accept": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
            raw = response.read()
        try:
            answer = json.loads(raw)
        except ValueError as error:
            # Google's sign in or error page, not the script: wrong address or access setting.
            raise SheetFailed("the sheet did not answer with JSON") from error
        if not isinstance(answer, dict) or answer.get("ok") is not True:
            reason = answer.get("error") if isinstance(answer, dict) else None
            raise SheetRefused(f"the sheet refused it: {reason or 'no reason'}")

    def send(self, feedback: Feedback, images: list[CleanImage]) -> None:
        """Hands one message over, trying again once. Raises SheetFailed."""
        body = json.dumps(self.payload(feedback, images)).encode()
        last: Exception | None = None
        for attempt in range(TRIES):
            if attempt:
                time.sleep(WAIT_BETWEEN)
            try:
                self._post(body)
                return
            except SheetRefused:
                raise
            except SheetFailed as error:
                last = error
            except (OSError, urllib.error.URLError) as error:  # urllib's errors are OSErrors
                last = error
        raise SheetFailed(str(last)) from last
