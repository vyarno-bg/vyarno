"""The release calendar is the schedule, and these hold the workflows to it.

`release_calendar.py` says when each upstream publishes; `watch.yml` polls
those windows and `refresh-<source>.yml` backs each one up. Three files, one
table, and nothing in YAML can read Python — so every number in a workflow is a
copy, and a copy that drifts fails in the shape this project can least afford:
a run that goes green having read an upstream that had not published, or having
not looked on the day it did. Neither leaves a mark anywhere a reader would
see, for a month or a quarter.

So the crons are asserted against the table rather than reviewed. What the
table itself claims — an observed release instant — is evidence a person
gathered and nothing here can check; `test_live_upstreams.py` checks only that
each probe still answers with a marker at all.
"""

from __future__ import annotations

import ast
import json
import re
import sys
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from click.testing import CliRunner

from vyarno_pipeline import cli
from vyarno_pipeline.cli import main
from vyarno_pipeline.refresh_report import owns
from vyarno_pipeline.release_calendar import (
    BACKSTOP,
    BNB_DOWNLOAD,
    CALENDARS,
    CET,
    ECB_BASE,
    ESTAT_BASE,
    HAND_READ,
    NOT_WATCHED,
    WATCH_CRONS,
    WATCHED,
    Release,
    closing,
    hand_reads_due,
    payload_stems,
    releases_due,
    site_export,
    sweep_due,
)
from vyarno_pipeline.sources import bnb
from vyarno_pipeline.sources.ecb import (
    BSI_KEYS,
    CBD2_NPL_SCOPES,
    CONSUMER_KEYS,
    SERIES_KEYS,
    cbd2_npl_key,
)
from vyarno_pipeline.watch import STAY_LEAD, STAY_MAX

from .test_cli_dispatch import ARMS

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github" / "workflows"
PACKAGE = ROOT / "pipeline" / "src" / "vyarno_pipeline"


def _crons(workflow: str) -> list[str]:
    text = (WORKFLOWS / workflow).read_text("utf-8")
    return re.findall(r'^\s+- cron: "([^"]+)"\s*$', text, re.M)


def _cron_field(expr: str, index: int) -> set[int]:
    """One cron field expanded to the integers it fires on."""
    field = expr.split()[index]
    if field == "*":
        return set(range(60 if index == 0 else 24))
    values: set[int] = set()
    for part in field.split(","):
        step = 1
        if "/" in part:
            part, raw_step = part.split("/")
            step = int(raw_step)
        if "-" in part:
            low, high = (int(n) for n in part.split("-"))
        else:
            low = high = int(part)
        values.update(range(low, high + 1, step))
    return values


def test_every_arm_is_watched_or_says_why_it_cannot_be() -> None:
    """An arm in neither table is one nothing polls and nothing explains.

    The failure is silent by construction: the arm still has its backstop cron,
    so it publishes on the old rhythm and every gate stays green — the only
    symptom is that this site carries a figure the newspapers ran days ago,
    which nothing in the repository measures. Naming it in `NOT_WATCHED` costs
    a sentence and is the difference between a decision and an oversight.
    """
    accounted = set(WATCHED) | set(NOT_WATCHED)
    assert accounted == set(ARMS), (
        f"these arms are in neither WATCHED nor NOT_WATCHED: "
        f"{sorted(set(ARMS) - accounted)}; and these are in the calendar but "
        f"are not arms: {sorted(accounted - set(ARMS))}"
    )
    assert not set(WATCHED) & set(NOT_WATCHED), "an arm cannot be both watched and not"


@pytest.mark.parametrize("source", sorted(BACKSTOP))
def test_each_arm_carries_the_backstop_the_calendar_gives_it(source: str) -> None:
    """A cron the table does not name is a schedule nobody can reason about.

    The backstop is the second half of a pair — the watcher polls the window,
    this fires once it closes — and the pair only works if both halves are read
    off the same rows. A cron edited in YAML alone is a workflow whose timing no
    longer follows from anything, and it fires unwatched, monthly.
    """
    assert _crons(f"refresh-{source}.yml") == list(BACKSTOP[source]), (
        f"refresh-{source}.yml's schedule and BACKSTOP['{source}'] disagree. The "
        f"table is the source: change it there and copy the line across."
    )


def test_every_arm_has_a_backstop() -> None:
    """A watcher is a single point of failure until something runs without it."""
    watched_or_manual = set(WATCHED) | {"payroll"}
    assert set(BACKSTOP) == watched_or_manual, (
        f"no backstop cron for {sorted(watched_or_manual - set(BACKSTOP))}. If "
        f"`watch.yml` breaks, that arm stops publishing and only the weekly "
        f"freshness check ever notices."
    )


def test_a_reading_is_asked_of_a_person_from_its_own_day_and_until_it_is_moved() -> None:
    days = [due for due, _ in HAND_READ]
    assert hand_reads_due(min(days) - timedelta(days=1)) == []
    assert len(hand_reads_due(min(days))) == days.count(min(days))
    assert len(hand_reads_due(max(days) + timedelta(days=400))) == len(HAND_READ)


@pytest.mark.parametrize("late", [4, 6.75, 11.5, 20], ids=lambda hours: f"{hours} h late")
def test_a_tick_is_waiting_at_every_named_hour_however_late_github_run(late: float) -> None:
    """A release no tick waits for is read hours after the newspapers have it.

    The lines are asked for once a day each and every one comes, so what a tick
    is late by moves them all: up to 20 hours in the autumn of 2026. Whatever it
    is, one of them is near enough to each day the publishers name to stay for
    it, and a second is there to take over where the first has to leave.
    """
    named = {at for releases in WATCHED.values() for r in releases for at in r.named}
    assert len(named) > 60
    asked = [int(cron.split()[1]) * 60 + int(cron.split()[0]) for cron in WATCH_CRONS]
    for at in sorted(named):
        midnight = at.replace(hour=0, minute=0)
        ticks = (
            midnight + timedelta(days=back, minutes=minute, hours=late)
            for back in (-2, -1, 0)
            for minute in asked
        )
        near = [t for t in ticks if at - STAY_MAX < t <= at and (closing(t, STAY_LEAD) or t) > at]
        assert len(near) >= 2, f"{at.isoformat()}: only {near} would still be here"


def test_the_watch_workflow_runs_the_crons_the_calendar_declares() -> None:
    """Every line, verbatim, once a day each, and none decides what a tick probes.

    `23 1-23/2 * * *` is the same twelve hours and one line, which GitHub
    deliver as one tick at a time: hours late, with the rest dropped. And a tick
    reads neither its line nor the clock to choose what to probe, since what is
    due comes from the watcher's own run history.
    """
    assert _crons("watch.yml") == list(WATCH_CRONS)
    for cron in WATCH_CRONS:
        assert re.fullmatch(r"\d+ \d+ \* \* \*", cron), f"{cron} asks more than once a day"
    text = (WORKFLOWS / "watch.yml").read_text("utf-8")
    assert "--ticks /tmp/ticks.json" in text, (
        "watch.yml does not hand the probe its own run history, so a tick "
        "cannot know what came due since the one before it."
    )
    assert "github.event.schedule" not in text


@pytest.mark.parametrize("workflow", ["freshness-check.yml", "prune-branches.yml"])
def test_the_jobs_that_come_once_a_day_bring_the_watcher(workflow: str) -> None:
    """GitHub answered every line that asks for one run a day, and one ask in eight of the rest.

    Only their schedule brings it: a push that runs one of them is no late tick.
    The scope is lent to that job alone, and it can start a run and do no more.
    """
    text = (WORKFLOWS / workflow).read_text("utf-8")
    job = text.split("\n  watcher:\n")[1].split("\n\n")[0]
    assert "uses: ./.github/workflows/wake.yml" in job
    assert re.findall(r"^      (\S+: \w+)$", job, re.M) == ["actions: write"]
    assert "if: github.event_name == 'schedule'" in job
    assert text.count("actions: write") == 1
    wake = (WORKFLOWS / "wake.yml").read_text("utf-8")
    assert re.findall(r"^      (\S+: \w+)$", wake, re.M) == ["actions: write"]
    assert "actions/checkout" not in wake
    # The tick it starts is one of the schedule's: it waits, and the next sees it waiting.
    watch = (WORKFLOWS / "watch.yml").read_text("utf-8")
    assert watch.count("'github-actions[bot]'") == 2


def test_a_window_that_closed_since_the_last_tick_is_still_due() -> None:
    """A tick asked for at 09:05 and delivered at 15:03 has a day to cover.

    НСИ's wage window on 2026-11-13 is 09:00-17:00 Sofia, 07:00-15:00 UTC. A
    tick at 15:03 UTC is outside it, and a window closed before the last tick
    stays closed, or every tick would probe every upstream for ever.
    """
    late = datetime(2026, 11, 13, 15, 3, tzinfo=UTC)
    assert "region-salary" not in releases_due(late), "the fixture is inside the window"
    before_it_opened = datetime(2026, 11, 13, 5, 40, tzinfo=UTC)
    assert "region-salary" in releases_due(late, since=before_it_opened)
    inside_it = datetime(2026, 11, 13, 9, 30, tzinfo=UTC)
    assert "region-salary" in releases_due(late, since=inside_it)
    after_it_closed = datetime(2026, 11, 13, 15, 0, tzinfo=UTC)
    assert "region-salary" not in releases_due(late, since=after_it_closed)

    # Days, not hours: nothing ran from the 12th to the 16th and the window of
    # the 13th is one of those it missed. And a year of silence still ends.
    assert "region-salary" in releases_due(
        datetime(2026, 11, 22, 3, 0, tzinfo=UTC), since=datetime(2026, 11, 20, 8, 0, tzinfo=UTC)
    )
    assert "region-salary" not in releases_due(
        datetime(2026, 11, 22, 3, 0, tzinfo=UTC), since=datetime(2026, 11, 20, 15, 0, tzinfo=UTC)
    )
    assert set(releases_due(late, since=datetime.fromtimestamp(0, tz=UTC))) == set(WATCHED)


def test_a_sweep_is_due_once_per_sweep_instant_however_late_the_tick() -> None:
    """Everything is asked at most once per instant, and never skipped for lateness."""
    at_1340 = datetime(2026, 12, 19, 13, 40, tzinfo=UTC)
    assert sweep_due(datetime(2026, 12, 19, 13, 39, tzinfo=UTC), at_1340)
    assert not sweep_due(at_1340, datetime(2026, 12, 19, 17, 39, tzinfo=UTC)), (
        "a tick twenty minutes after one that swept would sweep again"
    )
    assert sweep_due(at_1340, datetime(2026, 12, 19, 17, 40, tzinfo=UTC))
    # Across midnight, and across the 27 hours the longest December gap ran to.
    assert sweep_due(
        datetime(2026, 12, 19, 23, 58, tzinfo=UTC), datetime(2026, 12, 20, 1, 45, tzinfo=UTC)
    )
    assert sweep_due(
        datetime(2026, 12, 18, 3, 0, tzinfo=UTC), datetime(2026, 12, 19, 6, 12, tzinfo=UTC)
    )
    assert sweep_due(datetime.fromtimestamp(0, tz=UTC), at_1340)


@pytest.mark.parametrize("source", sorted(BACKSTOP))
def test_a_backstop_fires_after_its_arm_s_window_has_closed(source: str) -> None:
    """Inside the window the watcher has already answered; the backstop is for after.

    A backstop landing inside a window is not merely redundant. It reads the
    upstream on a day the watcher is also reading it, so the two race for the
    same `data/<source>` branch — and it spends the run on a day the release
    may not have happened yet, which is the guess the calendar exists to
    remove.
    """
    for cron in BACKSTOP[source]:
        months = _cron_field(cron, 3)
        days = _cron_field(cron, 2)
        for release in WATCHED.get(source, ()):
            clash = sorted(
                (month, day)
                for month in months
                for day in days
                if (not release.months or month in release.months) and day in release.days
            )
            assert not clash, (
                f"refresh-{source}.yml's backstop `{cron}` fires inside "
                f"{release.label}'s own window at {clash[:3]}."
            )


def test_no_backstop_opens_an_upstream_on_a_watch_tick() -> None:
    """Two runs reading one publisher on one minute is one of them wasted.

    Both push `data/<source>`, and the second meets a branch whose history it
    does not contain. `refresh.yml`'s concurrency group is what stops that
    becoming a failed run; keeping the hours apart is what stops it happening.

    GitHub start both hours late, by about as much on one evening.
    """
    watched_hours = set().union(*(_cron_field(cron, 1) for cron in WATCH_CRONS))
    for source, crons in sorted(BACKSTOP.items()):
        # `payroll` is exempt because nothing watches it: its hour is a
        # statutory boundary in Sofia rather than a window, and no probe ever
        # opens the upstream it reads.
        if source not in WATCHED:
            continue
        for cron in crons:
            overlap = sorted(_cron_field(cron, 1) & watched_hours)
            assert not overlap, (
                f"refresh-{source}.yml's backstop `{cron}` fires in UTC hour(s) "
                f"{overlap}, which `watch.yml` also polls."
            )


def test_the_probe_reads_the_upstream_the_connector_fetches() -> None:
    """A probe pointed at a cube nothing publishes from watches the wrong thing.

    It fails green in both directions: a stale URL answers 404 and reports a
    probe failure that looks like an outage, and a URL for a NEIGHBOURING cube
    answers 200 with a timestamp that moves on somebody else's calendar. So
    every probe target has to be a string the connector itself carries.
    """
    connectors = "\n".join(
        (PACKAGE / "sources" / f"{name}.py").read_text("utf-8")
        for name in ("eurostat", "nsi", "bnb")
    )
    # The ЕЦБ keys are assembled rather than written out, so they are compared
    # as values: a 16-dimension CBD2 key exists nowhere in that file as text.
    ecb_keys = {
        *SERIES_KEYS.values(),
        *CONSUMER_KEYS.values(),
        *BSI_KEYS.values(),
        *(cbd2_npl_key(scope) for scope in CBD2_NPL_SCOPES),
    }
    for source, releases in sorted(WATCHED.items()):
        for release in releases:
            # Stem rather than filename: НСИ's housing workbooks are named in
            # `HOUSING_WORKBOOKS` without the extension, because the connector
            # discovers their URL off НСИ's own pages instead of building it.
            target = release.url.rsplit("/", 1)[-1].split("?")[0].removesuffix(".xlsx")
            assert target in connectors or target in ecb_keys, (
                f"{source}: nothing under sources/ fetches {target!r}, which "
                f"{release.label} is watched at."
            )


def test_each_arm_watches_the_bnb_workbooks_it_downloads(monkeypatch: pytest.MonkeyPatch) -> None:
    """БНБ upload their files minutes apart, so watching a neighbour's passes for
    months. The day they re-issue one alone, the arm that reads it never starts.
    """

    def named_only(url: str) -> bytes:
        raise LookupError(url)

    monkeypatch.setattr(bnb, "_download", named_only)
    readers = set()
    for source, function in ARMS.items():
        downloads = set()
        for name in getattr(cli, function).__code__.co_names:
            if getattr(getattr(cli, name, None), "__module__", "") == bnb.__name__:
                with pytest.raises(LookupError) as reached:
                    getattr(bnb, name)()
                downloads.add(reached.value.args[0])
        watched = {r.url for r in WATCHED.get(source, ()) if r.url.startswith(BNB_DOWNLOAD)}
        assert watched == downloads, f"{source} downloads {downloads} and watches {watched}"
        readers |= {source} if downloads else set()
    assert readers == {"mortgage", "credit"}


def test_the_calendar_and_the_connectors_agree_on_where_an_api_lives() -> None:
    """A base URL copied here is a probe that can outlive the endpoint it names."""
    eurostat = (PACKAGE / "sources" / "eurostat.py").read_text("utf-8")
    ecb = (PACKAGE / "sources" / "ecb.py").read_text("utf-8")
    assert f'BASE = "{ESTAT_BASE}"' in eurostat, "ESTAT_BASE has drifted from sources/eurostat.py"
    assert f'BASE = "{ECB_BASE}"' in ecb, "ECB_BASE has drifted from sources/ecb.py"


def test_the_watcher_imports_nothing_the_runner_would_have_to_install() -> None:
    """A tick runs on the runner's own Python, before the pipeline exists.

    That is what makes a tick cheap enough to run twelve times a day: no venv, no
    pip. One `import httpx` — or one import of a module that reaches
    it — turns every tick into a full install, and the failure is not an error
    message but a schedule quietly becoming too expensive to keep.
    """
    bare = ("watch", "release_calendar", "stamps", "stuck", "clock")
    allowed = {"vyarno_pipeline", *(f"vyarno_pipeline.{module}" for module in bare)}
    for module in (f"{module}.py" for module in bare):
        tree = ast.parse((PACKAGE / module).read_text("utf-8"))
        for node in ast.walk(tree):
            names = []
            if isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module:
                names = [node.module]
            for name in names:
                root = name.split(".")[0]
                assert name in allowed or root in sys.stdlib_module_names, (
                    f"{module} imports {name}, which is not in the standard library. "
                    f"The watcher runs before `pip install`."
                )


def test_a_window_is_read_in_its_publisher_s_own_timezone() -> None:
    """Written in UTC a window drifts an hour against the release twice a year.

    НСИ's window opens at 09:00 Sofia whatever the season, so 06:30 UTC is
    inside it in summer and half an hour short of it in winter. A
    calendar that could not tell those apart would either miss a winter release
    or poll an hour nobody publishes in.
    """
    summer = datetime(2026, 8, 11, 6, 30, tzinfo=UTC)
    winter = datetime(2026, 2, 11, 6, 30, tzinfo=UTC)
    assert "region-salary" in releases_due(summer)
    assert "region-salary" not in releases_due(winter)
    assert "region-salary" in releases_due(winter.replace(hour=7, minute=30))


# Eurostat's own release calendar as read on 22 December 2026, each at 11:00
# Brussels (ec.europa.eu/eurostat/news/release-calendar, "Euro indicators").
EUROSTAT_DATED = {
    ("hicp", "prc_hicp_minr"): (
        *("2026-01-07", "2026-01-19", "2026-02-04", "2026-02-25", "2026-03-03", "2026-03-18"),
        *("2026-03-31", "2026-04-16", "2026-04-30", "2026-05-20", "2026-06-02", "2026-06-17"),
        *("2026-07-01", "2026-07-17", "2026-07-31", "2026-08-19", "2026-09-01", "2026-09-17"),
        *("2026-10-02", "2026-10-16", "2026-11-04", "2026-11-18", "2026-12-01", "2026-12-17"),
        *("2027-01-06", "2027-01-19", "2027-02-02", "2027-02-24", "2027-03-02", "2027-03-17"),
    ),
    ("unemployment", "une_rt_m"): (
        *("2026-01-08", "2026-01-30", "2026-03-04", "2026-04-01", "2026-04-30", "2026-06-01"),
        *("2026-07-02", "2026-07-30", "2026-09-01", "2026-10-01", "2026-10-30", "2026-12-02"),
        *("2027-01-07", "2027-02-01", "2027-03-04"),
    ),
    ("house-market", "prc_hpi_q"): (
        *("2026-01-09", "2026-04-07", "2026-07-02", "2026-10-01", "2027-01-11"),
    ),
}


def test_a_window_holds_every_day_eurostat_date_for_the_release() -> None:
    """The days nobody entered as named, which is what every window is for.

    A release outside its window waits for a sweep, which nobody stays up for.
    December's flash is the one the papers run all through January, and it
    lands on the 6th or the 7th.
    """
    for (source, cube), days in EUROSTAT_DATED.items():
        release = next(r for r in WATCHED[source] if r.label.startswith(cube))
        for day in days:
            at = datetime.fromisoformat(f"{day}T11:00").replace(tzinfo=ZoneInfo("Europe/Brussels"))
            assert release.due(at), f"{cube} is dated {day}, and {source}'s window is shut"


def test_a_day_the_backstop_covers_does_not_end_a_window() -> None:
    """The regions' population is watched but for the 15th, and that is one window.

    Cut there, a figure read on 5 March is waited for all over again from the
    16th, and an outage is called late on the 14th with six weeks still open.
    """
    people = next(r for r in WATCHED["house-market"] if r.label.startswith("demo_r_pjanaggr3"))
    assert not people.dated, "a calendar names its day, so its window is not what decides"
    began = datetime(2027, 3, 1, 7, 45, tzinfo=UTC)
    for day in (datetime(2027, 3, 20, 9, tzinfo=UTC), datetime(2027, 4, 24, 9, tzinfo=UTC)):
        assert people.opened(day) == began
    assert people.ran_out(began, datetime(2027, 4, 30, 21, tzinfo=UTC)) is None
    closed = datetime(2027, 4, 30, 21, 45, tzinfo=UTC)
    assert people.ran_out(began, closed) == closed


def _release(source: str, label: str) -> Release:
    return next(r for r in WATCHED[source] if r.label.startswith(label))


@pytest.mark.parametrize(
    ("source", "label", "now", "served", "awaited"),
    [
        # A week before БНБ's day their window is open, and nothing is due.
        ("mortgage", "БНБ s_ir_loan_oa", "2026-12-28T10:00", "2026-11-26T07:37", False),
        ("mortgage", "БНБ s_ir_loan_oa", "2026-12-30T10:00", "2026-11-26T07:37", True),
        ("mortgage", "БНБ s_ir_loan_oa", "2026-12-30T12:20", "2026-12-30T07:37", False),
        # Their day came and the file did not: still waited for in January.
        ("mortgage", "БНБ s_ir_loan_oa", "2027-01-04T10:00", "2026-11-26T07:37", True),
        # Saved on the Friday, out on the Monday.
        ("region-salary", "НСИ Labour", "2027-02-15T09:05", "2027-02-12T09:44", False),
        # The first estimate comes six days after the full release before it.
        ("hicp", "prc_hicp_minr", "2027-03-02T09:00", "2027-02-24T10:00", True),
        ("hicp", "prc_hicp_minr", "2027-03-02T10:05", "2027-03-02T10:00", False),
        # Loaded again as members report, two days before the day it is due.
        ("unemployment", "une_rt_m", "2027-01-07T09:00", "2027-01-05T22:00", True),
        # Past the last named day, whatever moved since the window opened.
        ("unemployment", "une_rt_m", "2028-01-07T09:00", "2027-12-20T22:00", True),
        ("unemployment", "une_rt_m", "2028-01-07T10:05", "2028-01-07T10:00", False),
    ],
)
def test_a_tick_waits_for_the_release_the_calendar_names(
    source: str, label: str, now: str, served: str, awaited: bool
) -> None:
    now, served = (datetime.fromisoformat(at).replace(tzinfo=UTC) for at in (now, served))
    release = _release(source, label)
    assert release.due_between(now - timedelta(hours=3), now + timedelta(hours=3))
    assert release.awaits(served, now) is awaited


def test_every_named_day_is_watched_and_none_meets_its_backstop() -> None:
    """Eurostat's house prices are out on 30 June and 29 September 2027, and the
    ЕЦБ's bad loans on 12 February: days no month's own stretch of them holds.

    An hour after it too: a tick stays only while a band is open, and a file
    takes minutes to be served and a refused request a few more.
    """
    for source, releases in WATCHED.items():
        for release in releases:
            for at in release.named:
                for minutes in (0, 40 if release.tz == CET else 60):
                    held = release.due(at + timedelta(minutes=minutes))
                    assert held, f"{release.label}: shut {minutes} minutes after {at}"
                for cron in BACKSTOP[source]:
                    clash = at.month in _cron_field(cron, 3) and at.day in _cron_field(cron, 2)
                    assert not clash, f"refresh-{source}'s `{cron}` meets {release.label}"


def test_a_person_is_asked_for_the_next_days_before_the_named_ones_run_out() -> None:
    """Past the last named day a release has its window and nothing else, and
    /kalendar/ goes back to a stretch of days without anybody having decided it.
    """
    [asked] = [due for due, what in HAND_READ if "release_calendar.py#CALENDARS" in what]
    ends = dict.fromkeys(CALENDARS, date.min)
    for release in (r for releases in WATCHED.values() for r in releases if r.named):
        ends[release.publisher] = max(ends[release.publisher], release.named[-1].date())
    for publisher, last in ends.items():
        read = CALENDARS[publisher].read
        # The check runs on Mondays, so a week has to be left for it.
        assert read < asked <= last - timedelta(days=7), f"{publisher}: read by {last}"


def test_a_source_owns_the_payloads_the_refresh_gives_it() -> None:
    """`hicp` writes two files and `house_market` is a prefix of two more.

    `payload_stems` is a copy of `refresh_report.owns`, kept because a watcher
    tick may import nothing this module cannot. Two copies of one rule drift in
    the direction nobody watches, and the drift is silent both ways: the arm
    publishes a payload the watcher then never counts as read, or the watcher
    dispatches an arm for a file the refresh does not own. So the copies are
    compared over the payloads that actually exist rather than over an example.
    """
    stems = ["hicp_headline", "hicp_categories", "house_market", "house_market_structure"]
    assert payload_stems("hicp", stems) == ["hicp_headline", "hicp_categories"]
    assert payload_stems("house-market", stems) == ["house_market", "house_market_structure"]
    assert payload_stems("credit", stems) == []

    published = sorted(path.stem for path in (ROOT / "data" / "published").glob("*.json"))
    for source in sorted(set(ARMS)):
        assert payload_stems(source, published) == [s for s in published if owns(source, s)], (
            f"`payload_stems` and `refresh_report.owns` disagree about what "
            f"`--source {source}` writes."
        )


def test_the_page_reads_the_windows_this_table_declares(tmp_path: Path) -> None:
    """`/kalendar/` says when each figure is next due, and reads it from a copy.

    The site runs no Python, so the copy is `data/release_calendar.json`, and a
    window widened here and not exported is a page telling readers the old one
    while every workflow polls the new. So the committed file has to be the
    export byte for byte, and the command that writes it is run here too.
    """
    out = tmp_path / "release_calendar.json"
    result = CliRunner().invoke(main, ["export-calendar", "--out", str(out)])
    assert result.exit_code == 0, result.output
    assert out.read_bytes() == site_export().encode("utf-8")
    committed = (ROOT / "data" / "release_calendar.json").read_text("utf-8")
    assert committed == site_export(), (
        "data/release_calendar.json is not this table's export. From pipeline/, run "
        "`vyarno-pipeline export-calendar --out ../data/release_calendar.json` and commit it."
    )


def test_the_export_names_each_release_by_what_a_payload_cites() -> None:
    """The shape `view/releases.js` reads, and the one join it makes.

    A payload's `source_url` names the cube, series or file that dates it, and
    the page matches that against `names`: a URL segment, unique in its arm. Two
    releases under one name would let the page date a payload by either window.
    """
    table = json.loads(site_export())
    arms = [arm["arm"] for arm in table["watched"] + table["not_watched"]]
    assert sorted(arms) == sorted([*WATCHED, *NOT_WATCHED])
    for arm in table["watched"] + table["not_watched"]:
        assert payload_stems(arm["arm"], [arm["owns"]]) == [arm["owns"]], arm["arm"]
    for arm in table["watched"]:
        names = [release["names"] for release in arm["releases"]]
        assert len(set(names)) == len(names), f"{arm['arm']} names two releases alike: {names}"
        for release in arm["releases"]:
            assert re.fullmatch(r"[\w.\-]+", release["names"]), release["names"]
            assert set(release["months"]) <= set(range(1, 13)), release
            assert release["days"] and set(release["days"]) <= set(range(1, 32)), release
