"""When each upstream publishes, and the window we watch it in.

**Four publishers name their days a year ahead, and none of them is a promise.**
Each release they date carries those days (`Release.dated`), typed off the
publisher's own page by a person, since fetching the page would be one more
source. A single scheduled shot on the named hour would still read an upstream
that is minutes late and publish nothing for a whole period, and their calendars
name no day for the surveys, for a re-load or for a correction.

So this table says, per upstream cube or file, what marker moves when its
publisher releases, which timezone that publisher quotes its hour in, and which
days of which months to expect it, named or not. `watch.py` probes those whose
window has been open since the last tick that ran, and dispatches the arm that
has not read what is served. **How soon that is depends on GitHub delivering a
tick**, and `WATCH_CRON` below carries what was measured: hours, not minutes.
The cron in each `refresh-<source>.yml` is a backstop for a broken watcher and
nothing else, asked for on a day after the window has closed.

**`observed` is evidence, not a promise.** It is an instant somebody watched a
publisher hit, dated so the next reader knows how old the observation is; for
НСИ and БНБ, whose stamp is when a file was saved, it says both. Widen
a window rather than trimming it to the one release that was seen: a probe
costs a single HTTP request and a window that closes too early costs a period.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from functools import cache, cached_property
from itertools import pairwise
from zoneinfo import ZoneInfo

from vyarno_pipeline.stamps import name_of

# Eurostat quote their release hour in Luxembourg local time and the ЕЦБ theirs
# in Frankfurt; both keep CET/CEST, so one zone answers for the pair. НСИ and
# БНБ quote Sofia, which is an hour further east and shifts on the same dates.
CET = "Europe/Brussels"
EET = "Europe/Sofia"

# What a probe reads. `EUROSTAT_UPDATED` is the `updated` field every ND-cube
# response carries; `HTTP_LAST_MODIFIED` is the header, which is what the ЕЦБ's
# SDMX service, НСИ's portal and БНБ's document server all answer a HEAD with.
EUROSTAT_UPDATED = "eurostat-updated"
HTTP_LAST_MODIFIED = "http-last-modified"

# Restated from `sources/eurostat.py#BASE` and `sources/ecb.py#BASE` rather than
# imported: a probe has to run before the pipeline is installed, so nothing here
# may import a module that reaches httpx. `test_release_calendar.py` holds the
# two copies together.
ESTAT_BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"
ECB_BASE = "https://data-api.ecb.europa.eu/service/data"
NSI_TIMESERIES = "https://www.nsi.bg/sites/default/files/files/data/timeseries"
BNB_DOWNLOAD = "https://www.bnb.bg/bnbweb/groups/public/documents/bnb_download"

# Eurostat publish a news release at 11:00 and load everything else in batches
# that have run at 09:0x and at 23:00 — of 1,225 updates in their own
# `statistics-update.rss` feed on 2026-08-19, 758 carried 11:00, 288 carried
# 23:00 and the rest 09:01–09:34. The morning band covers both daytime
# instants; the night band is the batch, and on its own it is enough for a cube
# that has only ever moved in one.
ESTAT_BANDS = ((time(8, 45), time(11, 45)), (time(22, 45), time(23, 45)))
ESTAT_NIGHT_BAND = ((time(22, 45), time(23, 45)),)

# The ЕЦБ stamp a release 10:00 Frankfurt to the second — MIR, BSI and CBD2 all
# answered `08:00:00 GMT` on their last publication when read in August 2026.
ECB_BANDS = ((time(9, 45), time(10, 45)),)

# БНБ's own calendar puts every interest rate release at 14:00 Sofia. An hour
# and a half after it, because the four workbooks are not served together.
BNB_BANDS = ((time(9, 0), time(15, 30)),)

# НСИ's own puts theirs at 11:00 Sofia, but for the wages of 12 August 2027,
# which it puts at 15:00. A tick waits to the end of the working day for them.
NSI_BANDS = ((time(9, 0), time(17, 0)),)

# How long before its named day an НСИ or БНБ file may carry its stamp: they save
# a Monday's on the Friday, and a holiday can stand in between. Eurostat and the
# ЕЦБ stamp the release itself.
SAVED_AHEAD = timedelta(days=5)

# How far back `Release.due_between` walks. Every window in the table recurs
# within a year, so a longer walk answers nothing a year's does not.
LOOKBACK = timedelta(days=366)


@dataclass(frozen=True)
class Release:
    """One upstream cube or file, and when its publisher has been seen to move it.

    `months` empty means every month. `days` are days of the month in the
    publisher's own timezone, which is also where `bands` are read — a window
    written in UTC would drift by an hour twice a year against the release it
    is meant to bracket.
    """

    label: str
    url: str
    marker: str
    tz: str
    months: tuple[int, ...]
    days: tuple[int, ...]
    bands: tuple[tuple[time, time], ...]
    observed: str
    # What the publisher's own calendar names: (period, the day and hour there).
    dated: tuple[tuple[str, str], ...] = ()
    # Where the payload keeps the newest period we publish of this cube, for one
    # re-loaded on every member's report: its stamp counts only once Bulgaria's
    # own cell is past that period (`watch.py#brings_a_period`).
    ours: tuple[str, ...] = ()

    @property
    def names(self) -> str:
        """The cube, series or file, as a payload's `source_url` and a run's stamps name it."""
        return name_of(self.url)

    @property
    def publisher(self) -> str:
        """Whose upstream it is, as `CALENDARS` names them."""
        bases = {
            ESTAT_BASE: "eurostat",
            ECB_BASE: "ecb",
            NSI_TIMESERIES: "nsi",
            BNB_DOWNLOAD: "bnb",
        }
        return next(who for base, who in bases.items() if self.url.startswith(base))

    @cached_property
    def named(self) -> tuple[datetime, ...]:
        """The instants their calendar names, in order and on their own clock."""
        zone = ZoneInfo(self.tz)
        return tuple(
            sorted(datetime.fromisoformat(at).replace(tzinfo=zone) for _, at in self.dated)
        )

    def days_named(self) -> dict[str, list[str]]:
        """The days their calendar names for each period, a first count and the full one."""
        found: dict[str, list[str]] = {}
        for period, at in sorted(self.dated, key=lambda pair: pair[1]):
            found.setdefault(period, []).append(at[:10])
        return found

    def due(self, now: datetime) -> bool:
        """Is `now` inside this release's own window?"""
        local = now.astimezone(ZoneInfo(self.tz))
        if not self._in_window(local.date()):
            return False
        clock = local.time()
        return any(start <= clock < end for start, end in self.bands)

    def _in_window(self, day: date) -> bool:
        """One of the window's days, or a day their calendar names outside them."""
        if (not self.months or day.month in self.months) and day.day in self.days:
            return True
        return any(at.date() == day for at in self.named)

    def _window_days(self, since: datetime, now: datetime) -> Iterator[date]:
        """The window's days from `since` to `now`, in the publisher's own zone."""
        day = max(since, now - LOOKBACK).astimezone(ZoneInfo(self.tz)).date()
        while day <= now.astimezone(ZoneInfo(self.tz)).date():
            if self._in_window(day):
                yield day
            day += timedelta(days=1)

    def due_between(self, since: datetime, now: datetime) -> bool:
        """Was this release's window open at any instant after `since`, up to `now`?

        The question a tick has to ask, because GitHub deliver a tick hours
        after the minute its cron names: one that reads only the instant it
        runs at finds the morning's window closed and probes nothing.
        """
        zone = ZoneInfo(self.tz)
        return any(
            datetime.combine(day, start, tzinfo=zone) <= now
            and datetime.combine(day, end, tzinfo=zone) > since
            for day in self._window_days(since, now)
            for start, end in self.bands
        )

    def opened(self, now: datetime) -> datetime:
        """When the window `now` falls in began, its days taken as one stretch.

        A single day left out does not end one: two windows skip the day their
        arm's backstop reads the upstream anyway.
        """
        day = now.astimezone(ZoneInfo(self.tz)).date()
        while any(self._in_window(day - timedelta(days=back)) for back in (1, 2)):
            day -= timedelta(days=1)
        return datetime.combine(day, self.bands[0][0], tzinfo=ZoneInfo(self.tz)).astimezone(UTC)

    def awaits(self, marker: datetime, now: datetime) -> bool:
        """Is the release `now`'s window is for still to come, with `marker` served?

        Where their calendar names days it is the newest that has begun, so a
        window open a week early waits for nothing, and a first estimate six
        days after a full release is not taken for it. Elsewhere, and once the
        named days have run out, it is whatever moved since the window opened.
        """
        opened = self.opened(now)
        zone = ZoneInfo(self.tz)
        begun = [at for at in self.named if at.date() <= now.astimezone(zone).date()]
        if not begun or self.named[-1] < opened:
            return marker < opened
        ahead = SAVED_AHEAD if self.tz == EET else timedelta(0)
        return marker < datetime.combine(begun[-1].date(), time(0), tzinfo=zone) - ahead

    def _last_day(self, day: date) -> bool:
        """Is a release still to come after `day` late? A named day, or the window's end."""
        if self.named and self.named[0].date() <= day <= self.named[-1].date():
            return any(at.date() == day for at in self.named)
        return not any(self._in_window(day + timedelta(days=on)) for on in (1, 2))

    def ran_out(self, since: datetime, now: datetime) -> datetime | None:
        """The first time after `since`, up to `now`, that a release nobody read was late.

        That is the last band of the day their calendar names, or of the last
        day before two the window leaves out (`opened` says why two).
        """
        for day in self._window_days(since, now):
            if self._last_day(day):
                closes = max(end for _, end in self.bands)
                shut = datetime.combine(day, closes, tzinfo=ZoneInfo(self.tz)).astimezone(UTC)
                if since < shut <= now:
                    return shut
        return None


def _estat(dataset: str) -> str:
    """One cell of a cube — the cheapest request that still carries `updated`.

    `geo=BG&lastTimePeriod=1` answers in about 4 kB. The `updated` field is the
    dataset's, not the cell's, so the filter costs nothing in precision.
    """
    return f"{ESTAT_BASE}/{dataset}?format=JSON&geo=BG&lastTimePeriod=1"


def _ecb(dataflow: str, series_key: str) -> str:
    """One observation of one series. Read with HEAD; only the header matters."""
    return f"{ECB_BASE}/{dataflow}/{series_key}?lastNObservations=1&format=jsondata"


@dataclass(frozen=True)
class Calendar:
    """One publisher's own list of the days ahead, and the day a person read it."""

    page: str
    read: date


CALENDARS: dict[str, Calendar] = {
    "eurostat": Calendar("https://ec.europa.eu/eurostat/news/release-calendar", date(2026, 12, 27)),
    "ecb": Calendar(
        "https://www.ecb.europa.eu/press/calendars/statscal/html/index.en.html", date(2026, 12, 27)
    ),
    "nsi": Calendar("https://www.nsi.bg/calendar", date(2026, 12, 27)),
    "bnb": Calendar(
        "https://www.bnb.bg/AboutUs/PressOffice/POCalendar/index.htm", date(2026, 12, 27)
    ),
}


def _at(hour: str, days: dict[str, str]) -> tuple[tuple[str, str], ...]:
    """What a calendar names, by the period released: at `hour`, or at the day's own."""
    return tuple((period, day if "T" in day else f"{day}T{hour}") for period, day in days.items())


# What the four calendars name, to the end of 2027, with the last release before
# they were read. By the period, because that is what a reader waits for: a
# month can come out twice, and the next one in the same week.
#
# Eurostat's Euro indicators and data releases, each at 11:00 Brussels.
HICP_FIRST = _at(
    "11:00",
    {
        "2026-11": "2026-12-01",
        "2026-12": "2027-01-06",
        "2027-01": "2027-02-02",
        "2027-02": "2027-03-02",
        "2027-03": "2027-04-01",
        "2027-04": "2027-05-03",
        "2027-05": "2027-06-01",
        "2027-06": "2027-07-01",
        "2027-07": "2027-08-03",
        "2027-08": "2027-09-01",
        "2027-09": "2027-10-01",
        "2027-10": "2027-11-04",
        "2027-11": "2027-12-01",
    },
)
HICP_FULL = _at(
    "11:00",
    {
        "2026-11": "2026-12-17",
        "2026-12": "2027-01-19",
        "2027-01": "2027-02-24",
        "2027-02": "2027-03-17",
        "2027-03": "2027-04-19",
        "2027-04": "2027-05-20",
        "2027-05": "2027-06-17",
        "2027-06": "2027-07-19",
        "2027-07": "2027-08-18",
        "2027-08": "2027-09-17",
        "2027-09": "2027-10-19",
        "2027-10": "2027-11-17",
        "2027-11": "2027-12-17",
    },
)
# Under «Inflation (HICP)» for January, whose cubes there include the weights'.
HICP_WEIGHTS = _at("11:00", {"2026": "2026-02-25", "2027": "2027-02-24"})
UNEMPLOYMENT = _at(
    "11:00",
    {
        "2026-10": "2026-12-02",
        "2026-11": "2027-01-07",
        "2026-12": "2027-02-01",
        "2027-01": "2027-03-04",
        "2027-02": "2027-04-02",
        "2027-03": "2027-04-30",
        "2027-04": "2027-06-01",
        "2027-05": "2027-07-01",
        "2027-06": "2027-07-30",
        "2027-07": "2027-09-01",
        "2027-08": "2027-09-30",
        "2027-09": "2027-11-03",
        "2027-10": "2027-12-02",
    },
)
HOUSE_PRICES = _at(
    "11:00",
    {
        "2026-Q2": "2026-10-01",
        "2026-Q3": "2027-01-11",
        "2026-Q4": "2027-04-05",
        "2027-Q1": "2027-06-30",
        "2027-Q2": "2027-09-29",
    },
)
HOUSE_SALES = _at(
    "11:00",
    {
        "2026-Q2": "2026-10-01",
        "2026-Q3": "2027-01-11",
        "2026-Q4": "2027-04-14",
        "2027-Q1": "2027-07-08",
        "2027-Q2": "2027-10-07",
    },
)
PRICE_TO_INCOME = _at("11:00", {"2026": "2027-11-02"})
POPULATION = _at("11:00", {"2027": "2027-07-12"})
# «PPP results» for the year before last in December, «first estimates» in June.
PURCHASING_POWER = (
    *_at("11:00", {"2025": "2026-12-17", "2026": "2027-06-16"}),
    *_at("11:00", {"2026": "2027-12-16"}),
)
NET_EARNINGS = _at("11:00", {"2026": "2027-03-31"})
MINIMUM_WAGES = _at(
    "11:00", {"2026-S2": "2026-07-31", "2027-S1": "2027-01-29", "2027-S2": "2027-07-30"}
)
# The ЕЦБ's, each at 10:00 Frankfurt. CBD2's are marked tentative there.
ECB_RATES = _at(
    "10:00",
    {
        "2026-10": "2026-12-02",
        "2026-11": "2027-01-06",
        "2026-12": "2027-02-04",
        "2027-01": "2027-03-03",
        "2027-02": "2027-04-02",
        "2027-03": "2027-05-03",
        "2027-04": "2027-06-04",
        "2027-05": "2027-07-05",
        "2027-06": "2027-08-02",
        "2027-07": "2027-09-01",
        "2027-08": "2027-10-01",
        "2027-09": "2027-11-03",
        "2027-10": "2027-12-02",
        "2027-11": "2028-01-05",
        "2027-12": "2028-02-04",
    },
)
ECB_BALANCES = _at(
    "10:00",
    {
        "2026-10": "2026-11-26",
        "2026-11": "2026-12-30",
        "2026-12": "2027-01-29",
        "2027-01": "2027-02-25",
        "2027-02": "2027-03-25",
        "2027-03": "2027-04-27",
        "2027-04": "2027-06-01",
        "2027-05": "2027-06-25",
        "2027-06": "2027-07-27",
        "2027-07": "2027-08-26",
        "2027-08": "2027-09-27",
        "2027-09": "2027-10-27",
        "2027-10": "2027-11-26",
        "2027-11": "2027-12-29",
        "2027-12": "2028-01-28",
    },
)
ECB_BAD_LOANS = _at(
    "10:00",
    {
        "2026-Q2": "2026-11-06",
        "2026-Q3": "2027-02-12",
        "2026-Q4": "2027-06-11",
        "2027-Q1": "2027-08-06",
        "2027-Q2": "2027-11-05",
        "2027-Q3": "2028-02-11",
    },
)
# БНБ's «Лихвена статистика», at 14:00 Sofia.
BNB_RATES = _at(
    "14:00",
    {
        "2026-10": "2026-11-26",
        "2026-11": "2026-12-30",
        "2026-12": "2027-01-29",
        "2027-01": "2027-02-25",
        "2027-02": "2027-03-25",
        "2027-03": "2027-04-27",
        "2027-04": "2027-06-01",
        "2027-05": "2027-06-25",
        "2027-06": "2027-07-27",
        "2027-07": "2027-08-26",
        "2027-08": "2027-09-27",
        "2027-09": "2027-10-27",
        "2027-10": "2027-11-26",
        "2027-11": "2027-12-29",
    },
)
# НСИ's, at 11:00 Sofia but for one.
NSI_WAGES = _at(
    "11:00",
    {
        "2026-Q3": "2026-11-13",
        "2026-Q4": "2027-02-15",
        "2027-Q1": "2027-05-17",
        "2027-Q2": "2027-08-12T15:00",
        "2027-Q3": "2027-11-12",
    },
)
NSI_HOUSING = _at(
    "11:00",
    {
        "2026-Q3": "2026-12-23",
        "2026-Q4": "2027-03-26",
        "2027-Q1": "2027-06-24",
        "2027-Q2": "2027-09-23",
        "2027-Q3": "2027-12-23",
    },
)
NSI_PERMITS = _at(
    "11:00",
    {
        "2026-Q3": "2026-11-03",
        "2026-Q4": "2027-02-03",
        "2027-Q1": "2027-05-05",
        "2027-Q2": "2027-08-03",
        "2027-Q3": "2027-11-03",
    },
)

# The upstreams each arm depends on, and the window each is watched in.
#
# An arm appears once per upstream calendar rather than once per file, because
# the calendars genuinely differ: `house-market` reads three quarterly property
# cubes released in the month after the quarter AND three structure cubes that
# move with the annual EU-SILC round, and watching the second set on the first
# set's days would never see them.
WATCHED: dict[str, tuple[Release, ...]] = {
    "hicp": (
        Release(
            label="prc_hicp_minr — rate and index",
            url=_estat("prc_hicp_minr"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            # Two releases a month reach this one cube, so the window is two
            # spans. The flash carries BG's all-items rate ahead of the rest —
            # the figure every newsroom runs, published alone under `is_flash`
            # by `cli.py#_refresh_hicp`. The full release fills in the index
            # and the divisions two weeks later. Watch only the second span and
            # no flash headline is ever published: the full release replaces it
            # before that shot fires.
            #
            # Eurostat's own calendar, all of 2026 and to March 2027: the flash
            # from the 30th to the 4th, and December's on 7 and 6 January; the
            # full release from the 16th to the 20th, and January's on 25 and
            # 24 February, when the weights are new.
            months=(),
            days=(*range(15, 21), *range(24, 32), *range(1, 8)),
            bands=ESTAT_BANDS,
            dated=(*HICP_FIRST, *HICP_FULL),
            observed="2026-07-31 11:00 Brussels — July flash, the rate only",
        ),
        Release(
            label="prc_hicp_iw — basket weights",
            url=_estat("prc_hicp_iw"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(),
            days=(*range(15, 21), 24, 25),
            bands=ESTAT_BANDS,
            dated=HICP_WEIGHTS,
            # The vintage that matters arrives about late February, but the
            # cube is re-loaded through the year and a weight change moves
            # every category figure, so it is watched on the same days as the
            # rates it has to share a vintage with.
            observed="2026-07-18 11:00 Brussels",
        ),
    ),
    "unemployment": (
        Release(
            label="une_rt_m",
            url=_estat("une_rt_m"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(),
            # Eurostat dated four of 2026's twelve releases the 30th, and the
            # cube is loaded again as members report, to the middle of a month.
            days=(29, 30, 31, *range(1, 21)),
            bands=ESTAT_BANDS,
            dated=UNEMPLOYMENT,
            observed="2026-08-12 23:00 Brussels — July rate",
        ),
    ),
    "house-market": (
        Release(
            label="prc_hpi_hsnq — dwellings sold",
            url=_estat("prc_hpi_hsnq"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(1, 4, 7, 10),
            days=tuple(range(1, 15)),
            bands=ESTAT_BANDS,
            dated=HOUSE_SALES,
            observed="2026-07-02 11:00 Brussels — 2026-Q1",
        ),
        Release(
            label="prc_hpi_hsvq — what was paid for them",
            url=_estat("prc_hpi_hsvq"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(1, 4, 7, 10),
            days=tuple(range(1, 15)),
            bands=ESTAT_BANDS,
            dated=HOUSE_SALES,
            # A week behind the other two on the same quarter. Watching the
            # three cubes as one release would mean waiting for the slowest:
            # separately, the run on the 2nd finds the value cube still a
            # quarter back, pairs on the quarters both carry and publishes
            # nothing, and the run on the 9th publishes the new quarter.
            observed="2026-07-09 23:00 Brussels — 2026-Q1, a week behind hsnq",
        ),
        Release(
            label="prc_hpi_q — house price index",
            url=_estat("prc_hpi_q"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(1, 4, 7, 10),
            days=tuple(range(1, 15)),
            bands=ESTAT_BANDS,
            dated=HOUSE_PRICES,
            observed="2026-07-02 11:00 Brussels — 2026-Q1",
        ),
        Release(
            label="tipsho30 — deflated house price index",
            url=_estat("tipsho30"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            # The deflator is national accounts, which can land a month after
            # the index it divides: 2026-Q1 came with prc_hpi_q, 2026-Q2 on
            # 2026-11-03 against prc_hpi_q's 2026-10-01. Both months are watched.
            months=(1, 2, 4, 5, 7, 8, 10, 11),
            days=tuple(range(1, 15)),
            bands=ESTAT_BANDS,
            observed="2026-11-03 11:00 Brussels — 2026-Q2, a month behind prc_hpi_q",
        ),
        Release(
            label="tipsho60 — price-to-income ratio, every member",
            url=_estat("tipsho60"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            # Annual, and one edition observed: it landed with tipsho30's
            # 2026-Q2, so it is watched in that window until a second edition
            # says whether November is its month.
            months=(11,),
            days=tuple(range(1, 15)),
            bands=ESTAT_BANDS,
            dated=PRICE_TO_INCOME,
            observed="2026-11-03 11:00 Brussels — 2025",
        ),
        Release(
            label="ilc_lvho02 — tenure",
            url=_estat("ilc_lvho02"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(5, 6),
            days=tuple(range(1, 32)),
            bands=ESTAT_BANDS,
            # EU-SILC's annual round, whose day inside the round Eurostat do
            # not fix — two whole months of window rather than a guessed
            # fortnight. A round that slipped past June is caught by the wide
            # sweep instead, which is what that sweep is for.
            observed="2026-06-11 23:00 Brussels",
        ),
        Release(
            label="ilc_lvho07a — housing cost overburden",
            url=_estat("ilc_lvho07a"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(5, 6),
            days=tuple(range(1, 32)),
            bands=ESTAT_BANDS,
            observed="2026-06-08 23:00 Brussels",
        ),
        # Watched in the survey's round with the two cubes above. All four are
        # re-loaded as members report, and on the same nights: tenure and this
        # pair's second on 16 December 2026, overburden and the first on the
        # 8th. So the sweep starts the arm on no day the two above did not.
        Release(
            label="ilc_lvho05a — overcrowding, every member",
            url=_estat("ilc_lvho05a"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(5, 6),
            days=tuple(range(1, 32)),
            bands=ESTAT_BANDS,
            observed="2026-12-08 23:00 Brussels — a re-load, carrying Bulgaria's 2025",
        ),
        Release(
            label="ilc_lvps08 — young adults in the parental household, every member",
            url=_estat("ilc_lvps08"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(5, 6),
            days=tuple(range(1, 32)),
            bands=ESTAT_BANDS,
            observed="2026-12-16 23:00 Brussels — a re-load, carrying Bulgaria's 2025",
        ),
        Release(
            label="demo_r_pjanaggr3 — population of every област",
            url=_estat("demo_r_pjanaggr3"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            # «Data are released via Eurobase during March-April of each
            # year» (`demo_r_gind3_esms` §8.1), each 1 January a year and a
            # quarter after it. The December stamp is a revision. Every day
            # but the 15th, when the backstop runs the arm and reads it anyway.
            months=(3, 4),
            days=tuple(d for d in range(1, 32) if d != 15),
            bands=ESTAT_BANDS,
            observed="2026-12-10 23:00 Brussels — a re-load, carrying 1 January 2025",
        ),
        Release(
            label="demo_gind — the country's population, a first estimate",
            url=_estat("demo_gind"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            # «First demographic estimates (of year T) are released in July of
            # the following year (T+1)» (`demo_gind_esms` §8.1).
            months=(7,),
            days=tuple(d for d in range(1, 32) if d != 15),
            bands=ESTAT_BANDS,
            dated=POPULATION,
            observed="2026-11-26 11:00 Brussels — a re-load, carrying 1 January 2026",
        ),
        Release(
            label="cens_21dwob_r3 — 2021 census dwelling stock",
            url=_estat("cens_21dwob_r3"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(5,),
            days=tuple(range(1, 32)),
            bands=ESTAT_NIGHT_BAND,
            # A census cube: it moves when the round is revised and not
            # otherwise, so it is watched in the batch that carried the last
            # revision and nowhere else.
            observed="2025-05-21 23:00 Brussels",
        ),
        # One cube each for every country, re-loaded as any of them reports: the
        # stamp moved on 15, 16, 17, 18 and 23 December 2026 with nothing new
        # for Bulgaria. Hence `ours`, or every sweep would start this arm.
        Release(
            label="sts_cobp_q — building permits, Bulgaria's quarter",
            url=_estat("sts_cobp_q"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(2, 5, 8, 11),
            days=tuple(range(8, 26)),
            bands=ESTAT_BANDS,
            observed="2026-12-23 11:00 Brussels — a re-load, carrying Bulgaria's 2026-Q3",
            ours=("house_market.json", "building_permits", "ref_period"),
        ),
        Release(
            label="sts_cobp_a — building permits, Bulgaria's year",
            url=_estat("sts_cobp_a"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(2, 3),
            days=tuple(range(8, 26)),
            bands=ESTAT_BANDS,
            observed="2026-12-23 11:00 Brussels — a re-load, carrying Bulgaria's 2025",
            ours=("house_market.json", "building_permits", "annual", "ref_period"),
        ),
        Release(
            label="sts_copi_q — what building costs, Bulgaria's quarter",
            url=_estat("sts_copi_q"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(2, 5, 8, 11),
            days=tuple(range(8, 26)),
            bands=ESTAT_BANDS,
            observed="2026-12-23 11:00 Brussels — a re-load, carrying Bulgaria's 2026-Q3",
            ours=("house_market.json", "construction_cost", "ref_period"),
        ),
    ),
    "salary-dist": (
        Release(
            label="earn_ses_monthly — the ladder's shape",
            url=_estat("earn_ses_monthly"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(2, 3, 4, 5),
            days=tuple(range(1, 32)),
            bands=ESTAT_NIGHT_BAND,
            # SES is disseminated every four years and has only ever moved in
            # the night batch, so one band a day is the whole watch. The next
            # wave is 2026's, transmitted April 2028 (`docs/data-sources.md`
            # §"Update watch-list").
            observed="2026-02-09 23:00 Brussels",
        ),
    ),
    # Six cubes of every member, each re-loaded as any member reports, and here
    # that is the point: another country's new figure moves Bulgaria's rank, so
    # every stamp the sweep sees is worth the run. The first two are the cubes
    # `hicp` and `unemployment` watch, on the days their EU figure lands.
    "eu-compare": (
        Release(
            label="prc_hicp_minr — every member's annual rate",
            url=_estat("prc_hicp_minr"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            # Only the full release: the flash carries no EU figure, and the
            # arm keeps to periods that have one.
            months=(),
            days=(*range(15, 21), 24, 25),
            bands=ESTAT_BANDS,
            dated=HICP_FULL,
            observed="2026-12-17 11:00 Brussels — November, every member",
        ),
        Release(
            label="une_rt_m — every member's unemployment rate",
            url=_estat("une_rt_m"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(),
            days=(29, 30, 31, *range(1, 21)),
            bands=ESTAT_BANDS,
            dated=UNEMPLOYMENT,
            observed="2026-12-18 23:00 Brussels — a re-load, three members' November",
        ),
        Release(
            label="tec00120 — price level of household consumption",
            url=_estat("tec00120"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            # PPP results come twice a year: the previous year's estimate in
            # December and its revision in June.
            months=(6, 12),
            days=tuple(range(10, 21)),
            bands=ESTAT_BANDS,
            dated=PURCHASING_POWER,
            observed="2026-12-17 11:00 Brussels — 2025",
        ),
        Release(
            label="tec00114 — GDP per head in PPS",
            url=_estat("tec00114"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            months=(6, 12),
            days=tuple(range(10, 21)),
            bands=ESTAT_BANDS,
            dated=PURCHASING_POWER,
            observed="2026-12-17 11:00 Brussels — 2025, with tec00120",
        ),
        Release(
            label="earn_nt_net — net earnings of the average worker",
            url=_estat("earn_nt_net"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            # Annual, and one edition observed, so it is watched in that
            # month until a second says whether November is its month.
            months=(11,),
            days=tuple(range(1, 21)),
            bands=ESTAT_BANDS,
            dated=NET_EARNINGS,
            observed="2026-11-10 11:00 Brussels — 2025",
        ),
        Release(
            label="earn_mw_cur — monthly minimum wages",
            url=_estat("earn_mw_cur"),
            marker=EUROSTAT_UPDATED,
            tz=CET,
            # The rates in force on 1 January and 1 July, published in the
            # weeks after. Every day but the 21st, when the backstop runs.
            months=(1, 2, 7, 8),
            days=tuple(d for d in range(1, 32) if d != 21),
            bands=ESTAT_BANDS,
            dated=MINIMUM_WAGES,
            observed="2026-07-31 11:00 Brussels — 2026-S2",
        ),
    ),
    "mortgage": (
        Release(
            label="ЕЦБ MIR — new-business housing rates",
            url=_ecb("MIR", "M.BG.B.A2C.A.R.A.2250.EUR.N"),
            marker=HTTP_LAST_MODIFIED,
            tz=CET,
            months=(),
            days=(26, 27, 28, 29, 30, 31, 1, 2, 3, 4, 5, 6, 7, 8),
            bands=ECB_BANDS,
            dated=ECB_RATES,
            # Month M lands between the last day of M+1 and the 5th of M+2.
            observed="2026-07-31 10:00 Frankfurt — June",
        ),
        Release(
            label="БНБ s_ir_loan_oa_hh_bg.xlsx — outstanding housing stock",
            url=f"{BNB_DOWNLOAD}/s_ir_loan_oa_hh_bg.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(),
            days=(24, 25, 26, 27, 28, 29, 30, 31, 1, 2, 3, 4, 5, 6, 7, 8),
            bands=BNB_BANDS,
            dated=BNB_RATES,
            observed="2026-11-26 14:00 Sofia — October; saved at 09:37",
        ),
        Release(
            label="БНБ s_ir_loan_nbf_hh_bg.xlsx — new housing loans by rate fixation",
            url=f"{BNB_DOWNLOAD}/s_ir_loan_nbf_hh_bg.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(),
            days=(24, 25, 26, 27, 28, 29, 30, 31, 1, 2, 3, 4, 5, 6, 7, 8),
            bands=BNB_BANDS,
            dated=BNB_RATES,
            observed="2026-11-26 14:00 Sofia — October, six days ahead of MIR; saved at 09:33",
        ),
    ),
    "credit": (
        Release(
            label="ЕЦБ MIR — consumer, overdraft, card and corporate rates",
            url=_ecb("MIR", "M.BG.B.A2B.A.R.A.2250.EUR.N"),
            marker=HTTP_LAST_MODIFIED,
            tz=CET,
            months=(),
            days=(26, 27, 28, 29, 30, 31, 1, 2, 3, 4, 5, 6, 7, 8),
            bands=ECB_BANDS,
            dated=ECB_RATES,
            observed="2026-07-31 10:00 Frankfurt — June",
        ),
        Release(
            label="ЕЦБ BSI — deposit and loan levels",
            url=_ecb("BSI", "M.BG.N.A.A20.A.1.U6.2250.Z01.E"),
            marker=HTTP_LAST_MODIFIED,
            tz=CET,
            months=(),
            days=(24, 25, 26, 27, 28, 29, 30, 31, 1, 2, 3, 4, 5),
            bands=ECB_BANDS,
            dated=ECB_BALANCES,
            # Its own release, four days ahead of MIR's on the same month. The
            # arm gates BSI's reference period against MIR's, so catching one
            # without the other is a run that publishes nothing, not a payload
            # with a level a month older than the rate beside it.
            observed="2026-07-27 10:00 Frankfurt",
        ),
        Release(
            label="ЕЦБ CBD2 — household NPL ratio",
            url=_ecb("CBD2", "Q.BG.W0.67.S1M._Z.A.F.I3632._Z._Z._Z._Z._Z._Z.PC"),
            marker=HTTP_LAST_MODIFIED,
            tz=CET,
            months=(),
            days=tuple(range(1, 9)),
            bands=ECB_BANDS,
            dated=ECB_BAD_LOANS,
            # Quarterly, and the ЕЦБ do not tie it to the MIR release, so it is
            # watched over the first week of every month instead.
            observed="2026-08-07 10:00 Frankfurt",
        ),
        Release(
            label="БНБ s_ir_ovdr_cc_oa_hh_bg.xlsx — revolving balances",
            url=f"{BNB_DOWNLOAD}/s_ir_ovdr_cc_oa_hh_bg.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(),
            days=(24, 25, 26, 27, 28, 29, 30, 31, 1, 2, 3, 4, 5, 6, 7, 8),
            bands=BNB_BANDS,
            dated=BNB_RATES,
            observed="2026-11-26 14:00 Sofia — October; saved at 09:37",
        ),
        Release(
            label="БНБ s_ir_loan_nbf_hh_bg.xlsx — the rate on new consumer loans",
            url=f"{BNB_DOWNLOAD}/s_ir_loan_nbf_hh_bg.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(),
            days=(24, 25, 26, 27, 28, 29, 30, 31, 1, 2, 3, 4, 5, 6, 7, 8),
            bands=BNB_BANDS,
            dated=BNB_RATES,
            observed="2026-11-26 14:00 Sofia — October, six days ahead of MIR; saved at 09:33",
        ),
        Release(
            label="БНБ s_ir_loan_oa_hh_bg.xlsx — household balances by purpose",
            url=f"{BNB_DOWNLOAD}/s_ir_loan_oa_hh_bg.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(),
            days=(24, 25, 26, 27, 28, 29, 30, 31, 1, 2, 3, 4, 5, 6, 7, 8),
            bands=BNB_BANDS,
            dated=BNB_RATES,
            observed="2026-11-26 14:00 Sofia — October; saved at 09:37",
        ),
    ),
    "region-salary": (
        Release(
            label="НСИ Labour_1.1.2.2_EUR.xlsx — wage by област",
            url=f"{NSI_TIMESERIES}/Labour_1.1.2.2_EUR.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(2, 5, 8, 11),
            days=tuple(range(5, 21)),
            bands=NSI_BANDS,
            dated=NSI_WAGES,
            # About six weeks after the quarter closes: their calendar's days
            # have run from the 12th to the 17th.
            observed="2026-11-13 11:00 Sofia — 2026-Q3; saved on the 12th at 11:44",
        ),
        Release(
            label="НСИ Labour_1.1.2.2_EUR_EN.xlsx — the English edition",
            url=f"{NSI_TIMESERIES}/Labour_1.1.2.2_EUR_EN.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(2, 5, 8, 11),
            days=tuple(range(5, 21)),
            bands=NSI_BANDS,
            dated=NSI_WAGES,
            # Both editions are read and they are saved an hour and a half apart,
            # so the arm is watched on whichever moves first and the run reads
            # the pair the connector already reconciles.
            observed="2026-11-13 11:00 Sofia — 2026-Q3; saved on the 12th at 13:19",
        ),
    ),
    "sector-salary": (
        Release(
            label="НСИ Labour_1.1.2.1_EUR.xlsx — wage by economic activity",
            url=f"{NSI_TIMESERIES}/Labour_1.1.2.1_EUR.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(2, 5, 8, 11),
            days=tuple(range(5, 21)),
            bands=NSI_BANDS,
            dated=NSI_WAGES,
            observed="2026-11-13 11:00 Sofia — 2026-Q3; saved on the 12th at 11:44",
        ),
        Release(
            label="НСИ Labour_1.1.2.1_EUR_EN.xlsx — the English edition",
            url=f"{NSI_TIMESERIES}/Labour_1.1.2.1_EUR_EN.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(2, 5, 8, 11),
            days=tuple(range(5, 21)),
            bands=NSI_BANDS,
            dated=NSI_WAGES,
            observed="2026-11-13 11:00 Sofia — 2026-Q3; saved on the 12th at 13:19",
        ),
    ),
    "nsi-housing": (
        Release(
            label="НСИ HPI_1.3.xlsx — national price index",
            url=f"{NSI_TIMESERIES}/HPI_1.3.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(3, 6, 9, 12),
            days=tuple(range(18, 29)),
            bands=NSI_BANDS,
            dated=NSI_HOUSING,
            # About a week ahead of Eurostat disseminating the same statistic,
            # which is what the cross-publisher gate reconciles against at the
            # newest quarter both carry.
            #
            # The housing URLs are built here where the connector
            # discovers its own off НСИ's topic pages, and the asymmetry is
            # safe in this direction only: a probe that 404s reports a failed
            # probe and a red tick, which is the signal to go and look. A
            # CONNECTOR that guessed could resolve to a different vintage and
            # publish it, which is why it does not guess.
            observed="2026-12-23 11:00 Sofia — 2026-Q3; saved on the 22nd at 15:42",
        ),
        Release(
            label="НСИ HPI_2.6.xlsx — six-city price index",
            url=f"{NSI_TIMESERIES}/HPI_2.6.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(3, 6, 9, 12),
            days=tuple(range(18, 29)),
            bands=NSI_BANDS,
            dated=NSI_HOUSING,
            observed="2026-12-23 11:00 Sofia — 2026-Q3; saved on the 22nd at 15:43",
        ),
        Release(
            label="НСИ HSI_2.4.5.xlsx — six-city sales count",
            url=f"{NSI_TIMESERIES}/HSI_2.4.5.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(3, 6, 9, 12),
            days=tuple(range(18, 29)),
            bands=NSI_BANDS,
            dated=NSI_HOUSING,
            observed="2026-12-23 11:00 Sofia — 2026-Q3; saved on the 22nd at 15:43",
        ),
        Release(
            label="НСИ HSI_2.3.2.xlsx — how many homes were sold",
            url=f"{NSI_TIMESERIES}/HSI_2.3.2.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(3, 6, 9, 12),
            days=tuple(range(18, 29)),
            bands=NSI_BANDS,
            dated=NSI_HOUSING,
            observed="2026-12-23 11:00 Sofia — 2026-Q3; saved on the 22nd at 15:43",
        ),
        Release(
            label="НСИ HSI_2.1.2.xlsx — what was paid for them",
            url=f"{NSI_TIMESERIES}/HSI_2.1.2.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            months=(3, 6, 9, 12),
            days=tuple(range(18, 29)),
            bands=NSI_BANDS,
            dated=NSI_HOUSING,
            observed="2026-12-23 11:00 Sofia — 2026-Q3; saved on the 22nd at 15:43",
        ),
        Release(
            label="НСИ Construction_1_2.xlsx — homes given a building permit",
            url=f"{NSI_TIMESERIES}/Construction_1_2.xlsx",
            marker=HTTP_LAST_MODIFIED,
            tz=EET,
            # On a clock of its own, a month after the quarter and two before
            # its sales: their calendar's days have run from the 3rd to the 5th.
            months=(1, 2, 4, 5, 7, 8, 10, 11),
            days=(*range(24, 32), *range(1, 11)),
            bands=NSI_BANDS,
            dated=NSI_PERMITS,
            observed="2026-11-03 11:00 Sofia — 2026-Q3; saved on 30 October",
        ),
    ),
}

# The two arms nothing watches, and why watching them would say nothing.
NOT_WATCHED: dict[str, str] = {
    "payroll": (
        "There is no upstream to poll. The constants are a dated legislative "
        "table edited by hand and the one fetch is the ТЗПБ appendix, which "
        "changes when a new ЗБДОО is promulgated and not on any day a probe "
        "could read off a header. What decides this arm is a statutory "
        "boundary, so its cron fires at Sofia midnight instead."
    ),
    "city-price": (
        "имот.bg answers a datacenter IP with a 403, so neither a probe nor a "
        "refresh can run on a hosted runner at all. Refreshed by hand from an "
        'ordinary Bulgarian connection (docs/data-sources.md §"Where you '
        "fetch from is part of the connector's design\")."
    ),
}

# What a person has to read again, and by when: a decision, an act or a page of
# terms that no publisher serves as data. The Monday run of `freshness-check.yml`
# is red from a row's day until somebody has read it and moved the day on.
HAND_READ: tuple[tuple[date, str], ...] = (
    (date(2027, 3, 31), "БНБ's lending limits, each quarter: mortgage.py#BNB_LENDING_LIMITS"),
    (date(2027, 6, 20), "the acts behind /sdelka/, twice a year: deal-law.js#DEAL_LAW_READ"),
    (
        date(2027, 6, 22),
        "the articles behind /obezshteteniya/, /za-decata/ and /honorar/, twice a year: "
        "the tables of docs/sources/benefits.md and tax-rules.md",
    ),
    (
        date(2027, 7, 30),
        "the licences, and the addresses of kzp.bg and cpdp.bg, each year: "
        'docs/legal.md §"Standing commitments"',
    ),
    (date(2027, 12, 1), "next year's declared days off: benefits.py#ONE_OFF_DAYS_OFF"),
    (
        date(2027, 12, 1),
        "the four publishers' release days for next year, into the tables under "
        "release_calendar.py#CALENDARS: /kalendar/ prints them",
    ),
)


def hand_reads_due(today: date) -> list[str]:
    """What is to be read again on `today`, one line for each."""
    return [
        f"read again, then move its day in release_calendar.py#HAND_READ: {what}"
        for due, what in HAND_READ
        if due <= today
    ]


# What `make refresh-local` runs from a person's own machine. имот.bg refuse a
# datacenter address and ДВ time out from GitHub's; НСИ refused runners in
# November and December 2026, so its three arms have the same way out. No other
# arm does: a second pull request for a payload its own workflow refreshes is a
# race with that workflow.
LOCAL_SOURCES = ("city-price", "payroll", "nsi-housing", "region-salary", "sector-salary")

# The cron each `refresh-<source>.yml` carries: what runs if the watcher is
# broken, asked for on a day after the arm's window has closed. 16:xx UTC is
# outside both watch lines, but GitHub start a backstop 5 to 15 hours late,
# so what keeps two runs off one arm is `refresh.yml`'s concurrency group.
BACKSTOP: dict[str, tuple[str, ...]] = {
    # Two windows, two backstops: the flash the papers run, then the full cube.
    "hicp": ("20 16 8 * *", "20 16 21 * *"),
    "unemployment": ("30 16 21 * *",),
    "house-market": ("40 16 15 1,4,7,10 *",),
    "salary-dist": ("50 16 1 6 *",),
    "mortgage": ("20 16 9 * *",),
    "credit": ("30 16 9 * *",),
    "region-salary": ("40 16 21 2,5,8,11 *",),
    "sector-salary": ("50 16 21 2,5,8,11 *",),
    # Two calendars, two backstops: the sales and prices, then the permits.
    "nsi-housing": ("20 16 29 3,6,9,12 *", "20 16 12 2,5,8,11 *"),
    "eu-compare": ("10 16 21 * *",),
    # Not a backstop — the whole schedule. `clock.py` stamps `as_of` in Sofia,
    # so 22:05 UTC on the last day of a month is 00:05 on the 1st there and the
    # run picks up the entry that came into force five minutes earlier. Firing
    # on the 1st in UTC would be two hours later for no gain; firing before
    # 22:00 UTC would publish the table the new law replaced.
    #
    # The second line is that run's retries, morning and evening on the 1st to
    # the 3rd. ДВ refuse the runner for days at a time, and without them a
    # boundary run that died waits a month for its next go.
    "payroll": ("5 22 28,29,30,31 * *", "35 4,16 1,2,3 * *"),
}

# When `watch.yml` asks to look: the UTC hours a window can occupy
# (`utc_hours()`, held by `test_release_calendar.py`), off :00. **A ceiling,
# not a rate, and never when a tick runs**: GitHub delivered 70 of the 574
# ticks asked for on 1-20 December 2026, hours late, so `watch.py#sweep` goes
# by the last tick that ran (docs/architecture.md §"What starts a refresh").
WATCH_CRON = "5-55/20 6-14,20-22 * * *"

# Every upstream, window or not, at these UTC instants: a correction lands on
# no calendar, and five releases in autumn 2026 landed outside their window.
# Four hours apart is the most often any publisher is asked off its calendar.
SWEEP_HOURS = (1, 5, 9, 13, 17, 21)
SWEEP_MINUTE = 40
SWEEP_CRON = f"{SWEEP_MINUTE} {','.join(str(hour) for hour in SWEEP_HOURS)} * * *"


def sweep_due(since: datetime, now: datetime, hours: tuple[int, ...] = SWEEP_HOURS) -> bool:
    """Did one of `hours`:40 UTC pass after `since`, up to `now`?"""
    day = max(since, now - timedelta(days=1)).astimezone(UTC).date()
    while day <= now.astimezone(UTC).date():
        for hour in hours:
            if since < datetime.combine(day, time(hour, SWEEP_MINUTE), tzinfo=UTC) <= now:
                return True
        day += timedelta(days=1)
    return False


def _cron_values(field: str, low: int, high: int) -> set[int]:
    """One cron field as the integers it names, `*` being `low`..`high`."""
    values: set[int] = set()
    for part in field.split(","):
        part, _, step = part.partition("/")
        first, _, last = (f"{low}-{high}" if part == "*" else part).partition("-")
        values.update(range(int(first), int(last or first) + 1, int(step or 1)))
    return values


@cache
def backstop_gap(source: str, year: int) -> timedelta:
    """The longest this arm's backstop leaves between two fires, around `year`.

    An arm with no green run in that long has missed a run nothing depends on
    an upstream for, which is the one fact a schedule can be held to.
    """
    fires = []
    day = datetime(year - 1, 1, 1, tzinfo=UTC)
    while day.year <= year + 1:
        for cron in BACKSTOP[source]:
            _, _, days, months, _ = cron.split()
            if day.month in _cron_values(months, 1, 12) and day.day in _cron_values(days, 1, 31):
                fires.append(day)
                break
        day += timedelta(days=1)
    return max(later - earlier for earlier, later in pairwise(fires))


def releases_due(now: datetime, since: datetime | None = None) -> dict[str, tuple[Release, ...]]:
    """Every watched upstream whose window was open after `since`, by source.

    With no `since` the question is asked of the instant `now` alone, which is
    all a hand run with no tick before it can ask.
    """

    def _due(release: Release) -> bool:
        return release.due(now) if since is None else release.due_between(since, now)

    due = {source: tuple(r for r in releases if _due(r)) for source, releases in WATCHED.items()}
    return {source: releases for source, releases in due.items() if releases}


def closing(now: datetime, lead: timedelta) -> datetime | None:
    """When every daytime window open now, or opening within `lead`, has closed.

    Daytime, because this is what a tick waits for: a 23:00 batch found by the
    next tick is on the site before anybody is up to read it.
    """
    closes = [
        datetime.combine(day, end, tzinfo=ZoneInfo(release.tz)).astimezone(UTC)
        for releases in WATCHED.values()
        for release in releases
        for day in release._window_days(now, now + lead)
        for start, end in release.bands
        if (start, end) not in ESTAT_NIGHT_BAND
        and datetime.combine(day, start, tzinfo=ZoneInfo(release.tz)) <= now + lead
    ]
    return max((at for at in closes if at > now), default=None)


def utc_hours(year: int) -> set[int]:
    """The UTC hours any window in this table occupies over one whole year.

    Computed rather than written down, because the answer depends on two
    daylight-saving transitions that do not fall on the same dates every year
    and on bands quoted in two different zones. A cron hour list maintained by
    hand goes stale the first time a band moves by fifteen minutes.
    """
    hours: set[int] = set()
    cursor = datetime(year, 1, 1, tzinfo=UTC)
    end = datetime(year + 1, 1, 1, tzinfo=UTC)
    step = timedelta(minutes=10)
    while cursor < end:
        if any(r.due(cursor) for releases in WATCHED.values() for r in releases):
            hours.add(cursor.hour)
        cursor += step
    return hours


def payload_stems(source: str, stems: list[str]) -> list[str]:
    """The published stems `--source {source}` owns, out of `stems`.

    The rule is `refresh_report.owns` — swap hyphens for underscores and keep
    the stems starting with that — and it lives there because that is what
    decides whether a refresh opens a pull request. Restated here rather than
    imported, because a watcher tick runs before the pipeline is installed and
    this module may reach nothing outside the standard library (see the module
    docstring), while nothing holds `refresh_report` to that. The copy is held
    to the original by `test_a_source_owns_the_payloads_the_refresh_gives_it`.
    """
    prefix = _stem_prefix(source)
    return [stem for stem in stems if stem == prefix or stem.startswith(prefix)]


def _stem_prefix(source: str) -> str:
    return source.replace("-", "_")


def site_export() -> str:
    """This table as `/kalendar/` reads it, written to `data/release_calendar.json`.

    The site runs no Python, so `vyarno-pipeline export-calendar` writes this
    and `test_release_calendar.py` fails while the committed file differs. A
    release goes by its URL's last segment, the cube, series or file a
    payload's `source_url` names, which is how the page finds the window that
    dates each payload, and the day a period is named for where one is. Hours
    and probe URLs stay here: the page names days.
    """
    table = {
        "about": (
            "Written by `vyarno-pipeline export-calendar` from "
            "pipeline/src/vyarno_pipeline/release_calendar.py. Edit that, not this."
        ),
        "watched": [
            {
                "arm": source,
                "owns": _stem_prefix(source),
                "releases": [
                    {
                        "names": release.names,
                        "publisher": release.publisher,
                        "months": sorted(release.months),
                        "days": sorted(release.days),
                        "dated": release.days_named(),
                    }
                    for release in releases
                ],
            }
            for source, releases in WATCHED.items()
        ],
        "not_watched": [{"arm": source, "owns": _stem_prefix(source)} for source in NOT_WATCHED],
    }
    text = json.dumps(table, indent=2, ensure_ascii=False)
    # Each list of days on one line, so a widened window is a one-line diff.
    text = re.sub(
        r'\[[\d",\s-]+\]', lambda m: "[" + ", ".join(re.findall(r'[\d"-]+', m[0])) + "]", text
    )
    return text + "\n"
