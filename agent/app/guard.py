"""A ceiling on the AI writing that is free and open to anyone.

The chat has its own limits, kept by the backend (app/usage.py, docs/21). Report chapters are
paid for, and each is written once. That leaves the explain buttons on the free pages (today's
nakath, Avurudu, planet changes, the year ahead, old horoscopes) and the AI name search: one
model call each, with no sign in. Without a ceiling, anyone could call them in a loop.

Two quiet limits, both settings:

- per visitor: so many in an hour, by the network address the website reports (an IPv6 home
  counts as one, by its /64, as in the backend's chat limits);
- for the whole site: so many in a day.

Counts are kept in memory, like the conversations: this service runs as one instance, and a
restart only starts the counts again. Addresses are held as a hash for at most an hour and
never logged.
"""

import datetime as dt
import hashlib
import ipaddress
import threading
from collections import deque
from collections.abc import Callable

from app import clock

VISITOR_HEADER = "X-Sidera-Visitor"
HOUR = dt.timedelta(hours=1)
DAY = dt.timedelta(days=1)
# Chapters of a paid report: the website's server checks the payment before it asks for one.
REPORT_PREFIXES = ("chart.", "match.", "compare.")


def is_report_chapter(chapter_id: str) -> bool:
    return chapter_id.startswith(REPORT_PREFIXES)


def network_of(address: str) -> str | None:
    """The network an address belongs to, or None when it is not an address."""
    try:
        ip = ipaddress.ip_address(address.strip())
    except ValueError:
        return None
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped:
            return str(ip.ipv4_mapped)
        return str(ipaddress.IPv6Network((ip, 64), strict=False))
    return str(ip)


class FreeUse:
    """Counts free AI calls. `take` says whether one more may be made, and counts it."""

    def __init__(
        self,
        per_visitor_hour: int,
        per_site_day: int,
        *,
        now: Callable[[], dt.datetime] | None = None,
    ) -> None:
        self.per_visitor_hour = per_visitor_hour
        self.per_site_day = per_site_day
        self._now = now or clock.now
        self._lock = threading.Lock()
        self._site: deque[dt.datetime] = deque()
        self._visitors: dict[str, deque[dt.datetime]] = {}

    def take(self, address: str | None) -> bool:
        """`address`: the visitor's network address as the website saw it. Without one (a call
        that did not come through the website) only the site's daily limit applies."""
        now = self._now()
        network = network_of(address) if address else None
        key = hashlib.sha256(network.encode()).hexdigest()[:24] if network else None
        with self._lock:
            self._forget(now)
            if self.per_site_day and len(self._site) >= self.per_site_day:
                return False
            if key and self.per_visitor_hour:
                used = self._visitors.setdefault(key, deque())
                if len(used) >= self.per_visitor_hour:
                    return False
                used.append(now)
            self._site.append(now)
            return True

    def _forget(self, now: dt.datetime) -> None:
        while self._site and self._site[0] <= now - DAY:
            self._site.popleft()
        for key in list(self._visitors):
            used = self._visitors[key]
            while used and used[0] <= now - HOUR:
                used.popleft()
            if not used:
                del self._visitors[key]
