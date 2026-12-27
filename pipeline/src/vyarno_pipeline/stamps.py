"""Which version of each upstream file an arm read, by the publisher's own stamp.

**The hour an arm ran at does not say which version it met.** A publisher saves
a file and serves it later: БНБ's of 26 November 2026 are stamped 07:37 UTC and
were served from 12:00, and НСИ's housing workbooks carry the afternoon before
the release. An arm that ran in between read the old file, after the new one's
stamp, and `watch.py` counted October's loans as read for 155 hours.

So the four connectors that read a watched upstream hand each response's stamp
to `note`, the CLI prints them all as one line of the run's log, and `watch.yml`
passes that line back to `watch.py#verdict`, which compares stamp with stamp.
Payloads carry none of it: a run that found nothing new has read its files too,
and commits nothing.

stdlib only, because the watcher imports this before anything is installed.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from typing import Any
from urllib.parse import urlsplit

# How the line starts in a run's log. `watch.yml` looks for these words.
SAID = "upstream stamps read: "

_read: dict[str, datetime] = {}


def name_of(url: str) -> str:
    """The cube, series or file a URL names, whatever its query asks of it."""
    return urlsplit(url).path.rsplit("/", 1)[-1]


def instant(stamp: str) -> datetime:
    """A stamp in either form it comes in: ISO in a cube, an HTTP date in a header."""
    try:
        at = datetime.fromisoformat(stamp)
    except ValueError:
        at = parsedate_to_datetime(stamp)
    return at.astimezone(UTC)


def start() -> None:
    """Forget what an attempt before this one read."""
    _read.clear()


def note(url: str, stamp: Any) -> None:
    """Record the version of `url` this process has just read.

    A file read twice keeps its older stamp, since a figure may have come from
    either. A stamp that does not parse is left out rather than raised: it costs
    one refresh that finds nothing new, and raising would cost the figures.
    """
    try:
        at = instant(str(stamp))
    except (TypeError, ValueError):
        return
    name = name_of(url)
    _read[name] = min(at, _read.get(name, at))


def line(read: dict[str, datetime] | None = None) -> str:
    """What was read, as the one line `parse` takes back."""
    read = _read if read is None else read
    return SAID + json.dumps({name: read[name].isoformat() for name in sorted(read)})


def parse(said: str | None) -> dict[str, datetime]:
    """The stamps a run's log line carries, none where there is no line to read."""
    _, found, stamps = str(said or "").partition(SAID)
    if not found:
        return {}
    try:
        return {name: instant(stamp) for name, stamp in json.loads(stamps).items()}
    except (AttributeError, TypeError, ValueError):
        return {}
