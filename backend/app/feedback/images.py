"""Pictures attached to feedback: checked, and drawn again before anyone opens them.

The browser shrinks a picture before sending it, but nothing from a browser is trusted. Each
picture must really be a PNG, JPEG or WebP (read from its bytes, not its name), small enough,
and not a "decompression bomb" that would fill the server's memory. It is then drawn again as
a new JPEG: whatever else the file carried (GPS position, camera details, hidden data) is left
behind, and the owner only ever opens a file this server made.
"""

import base64
import binascii
import io
import warnings
from dataclasses import dataclass

from PIL import Image, ImageOps

# Accepted as sent. Anything else is refused, whatever its name says.
FORMATS = {"PNG", "JPEG", "WEBP"}
# What one picture may be as sent, after the browser shrank it.
MAX_BYTES = 1024 * 1024
# The most pixels a picture may have before it is opened in full: a 40 megapixel photo.
MAX_PIXELS = 40_000_000
# The longest side of the picture passed on.
MAX_SIDE = 1600
QUALITY = 85


class BadImage(ValueError):
    """Not a picture this server accepts."""


@dataclass(frozen=True)
class CleanImage:
    data: bytes  # a JPEG without metadata
    width: int
    height: int

    @property
    def base64(self) -> str:
        return base64.b64encode(self.data).decode("ascii")


def decode(text: str) -> bytes:
    """The bytes of a picture sent as base64, with or without a `data:` prefix."""
    if text.startswith("data:"):
        _, _, text = text.partition(",")
    try:
        data = base64.b64decode(text, validate=True)
    except (binascii.Error, ValueError) as error:
        raise BadImage("not base64") from error
    if not data:
        raise BadImage("empty")
    if len(data) > MAX_BYTES:
        raise BadImage("too large")
    return data


def clean(data: bytes) -> CleanImage:
    """Checks one picture and draws it again as a JPEG, at most MAX_SIDE pixels long."""
    if len(data) > MAX_BYTES:
        raise BadImage("too large")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            # Only these readers are tried, so no other file type is ever parsed.
            with Image.open(io.BytesIO(data), formats=sorted(FORMATS)) as found:
                if found.format not in FORMATS:
                    raise BadImage("not a png, jpeg or webp")
                width, height = found.size
                if width < 1 or height < 1 or width * height > MAX_PIXELS:
                    raise BadImage("too many pixels")
                found.load()
                # The way up the camera meant. A copy, so it outlives the file it came from.
                picture = ImageOps.exif_transpose(found).copy()
    except BadImage:
        raise
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError, Warning) as error:
        raise BadImage("unreadable") from error

    picture.thumbnail((MAX_SIDE, MAX_SIDE))
    if picture.mode in ("RGBA", "LA", "PA") or (
        picture.mode == "P" and "transparency" in picture.info
    ):
        # A screenshot with see-through parts: lay it on white, as a page would show it.
        background = Image.new("RGB", picture.size, "white")
        background.paste(picture.convert("RGBA"), mask=picture.convert("RGBA").getchannel("A"))
        picture = background
    else:
        picture = picture.convert("RGB")

    out = io.BytesIO()
    # No exif, icc_profile or comment is passed on: the new file has none.
    picture.save(out, "JPEG", quality=QUALITY, optimize=True)
    return CleanImage(out.getvalue(), picture.width, picture.height)
