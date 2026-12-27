"""Ask every upstream that could have published since the last tick whether it has.

Run by `.github/workflows/watch.yml` whenever GitHub deliver one of its ticks.
It answers one question per upstream — *is what this publisher serves now what
the arm reading it read last?* — and prints the arms that need dispatching. That
is the whole reason this exists: the refresh itself takes three minutes and a
runner install, and a poll that paid that cost could not run on this cadence.

**A tick covers the time since the tick before it, never the instant it runs
at.** GitHub deliver about one scheduled tick in eight, hours late, so a tick
reading the wall clock finds the morning's window closed and probes nothing.
`sweep` takes `since` instead and does whatever came due after it: the windows
`release_calendar.py` opened, and everything once a sweep instant has passed.

**And a tick that lands near a window stays for it.** The next one may be ten
hours away, so `stay` asks again every twenty minutes until the release it is
waiting for has come or the window has closed, and starts the arm from here.

**Nothing here decides anything about the data.** A probe reads a timestamp,
never a value; the pipeline re-fetches from scratch and every gate runs as it
always did. The worst a wrong probe can do is dispatch a refresh that finds
nothing changed, which the refresh already detects and skips.

**It must not import a module that reaches httpx.** The watcher runs on the
runner's own Python before the pipeline is installed, which is what keeps a
tick short enough to ask for every twenty minutes. stdlib only, and
`test_release_calendar.py` holds it to that.

    python3 -m vyarno_pipeline.watch [--all] [--ticks JSON] [--repo PATH] [--cadence JSON]
                                     [--last-run JSON] [--dispatch] [--stay]

`--dispatch` starts the arms, with the token in `GH_TOKEN`; without it they are
only printed. `--all` probes every upstream whatever is due, which is what a
hand dispatch wants. `--ticks` is the watcher's own run history, which is where `since` comes
from. `--cadence` is `site/scripts/payload-cadence.mjs`'s table, which decides
whose transient failures may be a warning (`backed`).
"""

from __future__ import annotations

import argparse
import http.client
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any

from vyarno_pipeline import stamps
from vyarno_pipeline.release_calendar import (
    BACKSTOP,
    EUROSTAT_UPDATED,
    HTTP_LAST_MODIFIED,
    LOCAL_SOURCES,
    WATCHED,
    Release,
    backstop_gap,
    closing,
    payload_stems,
    releases_due,
    sweep_due,
)

# Named rather than anonymous, because four public services are being polled
# on a schedule and an operator reading their own logs should be able to
# tell who this is and stop us without guessing.
USER_AGENT = "vyarno.bg release watcher (+https://vyarno.bg)"

TIMEOUT = 20.0

# Attempts, not retries: one retry, then the probe is reported. Never as
# "nothing new" — a probe that gives up silently stops the watcher watching.
RETRIES = 2
RETRY_WAIT = 3.0

# A host that names its own wait in `Retry-After` is given it, up to here: a
# tick has ten minutes, and every probe waiting as long as it is asked has not.
RETRY_AFTER_MAX = 30.0

# One publisher is asked at most this often. НСИ's seven files went out 0.4 s
# apart and 12 of December 2026's 39 sweeps came back 429, 403 or 5xx.
HOST_GAP = 2.0

# Two files refused running and the rest of that host's are not asked on this
# tick: НСИ refuse a runner, not a file, and each further request is a retry
# and a wait spent on the same answer.
HOST_REFUSALS = 2

# A refused probe inside the release's own window starts the arm unseen, this
# long after the arm last ran: the connector asks with its own client and may
# get through. Six hours is one run early in НСИ's eight-hour band and one
# after it closes, where a day apart reads a morning's release a day late.
BLIND_EVERY = timedelta(hours=6)

# How a tick waits for a release: when a window is open or opens this soon, how
# often it looks again, and when it leaves, inside GitHub's six hours for a job.
# Over the ticks GitHub delivered on 1-21 December 2026 an 11:00 release is
# found a median 6 hours late without this and 20 minutes with it, for about
# two hours a day of a runner that is asleep.
STAY_LEAD = timedelta(hours=3)
STAY_EVERY = timedelta(minutes=20)
STAY_MAX = timedelta(hours=5, minutes=15)

# Statuses that say the upstream would not answer THIS request now, not that
# the address is wrong: on 2026-11-18 НСИ sent one runner 403 for all seven
# files that answer the same request with 200 elsewhere. A 404, a missing
# marker or a body that does not parse is the probe's premise failing: fatal.
TRANSIENT_STATUSES = frozenset({403, 429})

# A transient failure is a warning only where freshness-check.yml's per-payload
# cadence reports the same outage within a quarter: the arm stops publishing,
# its `as_of` freezes, and the weekly check fires a week past its cadence.
# `salary_dist`'s four-yearly cadence would report a dead SES probe years late.
BACKSTOP_DAYS = 99


class ProbeError(RuntimeError):
    """An upstream could not be asked. Never confused with "nothing new"."""

    def __init__(self, message: str, transient: bool = False) -> None:
        super().__init__(message)
        self.transient = transient


def _transient(err: BaseException | None) -> bool:
    """Would asking again later plausibly get an answer? See TRANSIENT_STATUSES."""
    if isinstance(err, urllib.error.HTTPError):
        return err.code in TRANSIENT_STATUSES or err.code >= 500
    return isinstance(err, (OSError, http.client.HTTPException))


def backed(source: str, cadence: dict[str, int] | None) -> bool:
    """Does freshness-check report this arm's outage within BACKSTOP_DAYS?"""
    days = [cadence[stem] for stem in payload_stems(source, sorted(cadence or {}))]
    return bool(days) and min(days) <= BACKSTOP_DAYS


_asked: dict[str, float] = {}


def _host(url: str) -> str:
    return urllib.parse.urlsplit(url).hostname or url


def _pace(host: str) -> None:
    """Wait until `host` was last asked `HOST_GAP` ago."""
    wait = _asked.get(host, float("-inf")) + HOST_GAP - time.monotonic()
    if wait > 0:
        time.sleep(wait)
    _asked[host] = time.monotonic()


def _request(url: str, method: str) -> tuple[dict[str, str], bytes]:
    _pace(_host(url))
    request = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
        return dict(response.headers), response.read()


def _fetch_marker(release: Release) -> datetime:
    """The instant this upstream says it last published."""
    if release.marker == EUROSTAT_UPDATED:
        _, body = _request(release.url, "GET")
        updated = json.loads(body).get("updated")
        if not updated:
            raise ProbeError(f"{release.label}: the response carries no `updated` field")
        return stamps.instant(updated)
    if release.marker == HTTP_LAST_MODIFIED:
        headers, _ = _request(release.url, "HEAD")
        stamp = headers.get("Last-Modified")
        if not stamp:
            raise ProbeError(f"{release.label}: the response carries no Last-Modified header")
        return stamps.instant(stamp)
    raise ProbeError(f"{release.label}: unknown marker {release.marker!r}")


def retry_wait(err: BaseException, now: datetime) -> float:
    """Seconds before asking again: the host's `Retry-After` when it sends one.

    Either form the header takes, never less than `RETRY_WAIT` and never more
    than `RETRY_AFTER_MAX`.
    """
    asked = err.headers.get("Retry-After") if isinstance(err, urllib.error.HTTPError) else None
    if not asked:
        return RETRY_WAIT
    try:
        seconds = float(asked)
    except ValueError:
        try:
            seconds = (parsedate_to_datetime(asked).astimezone(UTC) - now).total_seconds()
        except (TypeError, ValueError):
            return RETRY_WAIT
    return min(max(seconds, RETRY_WAIT), RETRY_AFTER_MAX)


def _fetch_period(release: Release) -> str:
    """The newest period Bulgaria's cell carries, `""` where it has no value there."""
    _, body = _request(release.url, "GET")
    cell = json.loads(body)
    periods = cell.get("dimension", {}).get("time", {}).get("category", {}).get("index")
    if periods is None:
        raise ProbeError(f"{release.label}: the response names no period")
    return max(periods, default="") if cell.get("value") else ""


def _with_retry(release: Release, fetch: Callable[[Release], Any]) -> Any:
    """`fetch` with one retry, so a dropped connection is not a red run."""
    last: Exception | None = None
    for attempt in range(RETRIES):
        try:
            return fetch(release)
        except (OSError, http.client.HTTPException, ValueError, ProbeError) as err:
            last = err
            if attempt + 1 < RETRIES:
                time.sleep(retry_wait(err, datetime.now(UTC)))
    said = str(last) if isinstance(last, ProbeError) else f"{release.label}: {last}"
    raise ProbeError(said, transient=_transient(last))


def marker_of(release: Release) -> datetime:
    return _with_retry(release, _fetch_marker)


def brings_a_period(repo: Path, release: Release) -> bool:
    """Does this release's stamp stand for a period of Bulgaria's we do not publish?

    Yes for every cube whose stamp already says so. Asked only of a stamp that
    has moved, so a quiet cube costs the one request.
    """
    if not release.ours:
        return True
    file, *path = release.ours
    published = repo / "data" / "published" / file
    if not published.exists():
        return True
    held: Any = json.loads(published.read_text("utf-8"))
    for key in path:
        held = held[key]
    return _with_retry(release, _fetch_period) > held


def _git(repo: Path, *args: str) -> str:
    result = subprocess.run(
        ["git", "-C", str(repo), *args],
        capture_output=True,
        text=True,
        check=False,
    )
    return result.stdout.strip() if result.returncode == 0 else ""


EPOCH = datetime.fromtimestamp(0, tz=UTC)

# A run that never reached its first request read nothing: `startup_failure`
# and `skipped` never entered the job, and a cancelled one can have been
# stopped before the fetch. Counting any of them advances the clock past a
# release nobody looked at.
UNREAD_CONCLUSIONS = frozenset({"startup_failure", "cancelled", "skipped"})

# How many red runs in a row still count as "come back to this".
#
# **A failed run DID read its upstream**, so taking it as the clock makes the
# arm swallow the release it died on: the next tick sees a marker older than the
# run and reports `unchanged` for ever. That is what happened to БНБ's
# 2026-08-27 upload — the credit and mortgage arms went red on it at 11:58, and
# every tick after that read the 09:52 marker as already seen. Counting only the
# green runs is the opposite failure, and the one this rule was first written to
# avoid: an arm broken on a bad payload re-runs on every tick, for ever.
#
# So a failure holds the clock at the last success for this many ticks and then
# lets go. Three is enough for a transient upstream or a same-day fix to land,
# and short of the monthly backstop, which is the answer to an arm actually
# broken.
FAILED_RUN_RETRIES = 3


# An arm whose publisher did not answer is started again this long after it last
# ran, once every probe of it gets through: НСИ can answer a HEAD and refuse the
# connector, and its own 503 asks to be left alone for five minutes.
OWED_EVERY = timedelta(hours=1)


def _instant(stamp: str) -> datetime:
    return datetime.fromisoformat(stamp.replace("Z", "+00:00")).astimezone(UTC)


def _read(run: dict[str, Any]) -> bool:
    """Did this run read its upstream? A red one did: it read what it died on.

    `unanswered` is a green run of `refresh.yml` whose publisher gave it
    nothing, so its hour says when we asked and never when we last looked.
    """
    return run.get("conclusion") not in UNREAD_CONCLUSIONS and not run.get("unanswered")


def silent_since(runs: list[dict[str, Any]]) -> datetime | None:
    """When the publisher stopped answering this arm, None where it has not.

    The oldest of the unanswered runs at the head of the list. A run queued or
    running ends the streak: it is the next attempt, and it is already asking.
    """
    first = None
    for run in runs:
        if run.get("conclusion") in UNREAD_CONCLUSIONS:
            continue
        if not run.get("unanswered"):
            break
        first = _instant(run["created_at"])
    return first


def readings(runs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The runs of an arm that read its upstream, from the one that counts back.

    `runs` is newest first, as `watch.yml` reads them off the API. Empty where
    nothing has read this upstream yet.
    """
    read = [run for run in runs if _read(run)]
    # No conclusion yet: queued or running, so it is reading the upstream now.
    if not read or read[0].get("conclusion") is None:
        return read
    reds = next((i for i, run in enumerate(read) if run.get("conclusion") == "success"), -1)
    return read[reds:] if 0 < reds <= FAILED_RUN_RETRIES else read


def clock_of(runs: list[dict[str, Any]]) -> str | None:
    """When the run that counts as this arm's last reading started."""
    return next((run.get("created_at") for run in readings(runs)), None)


# How long a run found under way is left to finish: `refresh.yml` stops one at
# twenty minutes. Past that it has read, and its own stamps are the next tick's
# to see, so the runs before it answer here and the worst is one run too many.
RUNNING_FOR = timedelta(minutes=25)

NEW, SAME, UNSURE = "NEW", "unchanged", "not known"


def verdict(
    release: Release, marker: datetime, runs: list[dict[str, Any]], now: datetime
) -> tuple[str, datetime]:
    """Is what the publisher serves now what this arm read last, and what was that?

    By the stamp the run itself read (`stamps.py`). The hour it ran at only
    helps where it left none: a file stamped after it is new, and about any
    other the answer is `UNSURE`, which costs one run and never a release. So
    is a file older than the one read: a withdrawn upload, or a second server.
    """
    counted = readings(runs)
    if not counted:
        return NEW, EPOCH
    last, clock = counted[0], _instant(counted[0]["created_at"])
    if last.get("conclusion") is None and "read" not in last:
        if now - clock < RUNNING_FOR:
            return SAME, clock
        return verdict(release, marker, runs[runs.index(last) + 1 :], now)
    broken = last.get("conclusion") == "failure"
    kept = [last] if broken else [last, *(r for r in counted if r.get("conclusion") == "success")]
    for run in kept:
        held = stamps.parse(run.get("read")).get(release.names)
        if held:
            return (SAME if marker == held else NEW if marker > held else UNSURE), held
    return (NEW if marker > clock else UNSURE), clock


# An arm the watcher starts runs as github-actions[bot], and GitHub mail a
# failed run to whoever triggered it: nobody. A scheduled tick does reach the
# owner, so the tick carries the arm's alarm. refresh-credit failed four times
# on 27-28 October 2026 and nothing ran, or told anyone, for 40 hours.
RED_GRACE = timedelta(hours=24)

# GitHub start a backstop up to a day after its cron (27 hours at worst in
# December 2026), so an arm is overdue only this long past its longest gap.
BACKSTOP_GRACE = timedelta(days=3)

# An outage is said once, when it has cost a release, and then weekly: it ends
# when the publisher ends it, and a daily red nobody can act on is one muted.
OUTAGE_REMIND = timedelta(days=7)

# A standing alarm fails one tick a day, the first after 05:40 UTC, and the
# tick after anything new. What an arm is red for can take days to end, and an
# alert on every tick of them is one muted.
REMIND_HOURS = (5,)


def _said(run: dict[str, Any]) -> str:
    """What `watch.yml` read off the run's log, as one line no runner parses."""
    said = " ".join(str(run.get("error") or "").split()).replace("::", ": :")
    where = run.get("html_url") or ""
    return "".join((f" Last error: {said}." if said else "", f" {where}" if where else ""))


def _outage(source: str, runs: list[dict[str, Any]], now: datetime) -> tuple[datetime, str] | None:
    """The publisher has stopped answering this arm and the release is late.

    Late is the end of the day its publisher's calendar names, or of the arm's
    window where none is named, with nothing read since the silence began, or
    its backstop's longest gap where nothing is watched. Until then
    an outage is a warning in a green tick: no figure is late, nothing here is
    broken, and the watcher is already asking on every tick.
    """
    silent = silent_since(runs)
    if silent is None:
        return None
    shut = [release.ran_out(silent, now) for release in WATCHED.get(source, ())]
    late = [at for at in shut if at]
    green = next((run for run in runs if run.get("conclusion") == "success" and _read(run)), None)
    if green and source in BACKSTOP:
        late.append(_instant(green["created_at"]) + backstop_gap(source, now.year) + BACKSTOP_GRACE)
    since = max(min(late), silent + RED_GRACE) if late else now + RED_GRACE
    if since > now:
        return None
    newest = next(run for run in runs if run.get("unanswered"))
    at_home = (
        f" If their site opens in your browser it is GitHub's machines they refuse, and "
        f"`make refresh-local SOURCE={source}` asks from yours."
        if source in LOCAL_SOURCES
        else ""
    )
    return (
        since + (now - since) // OUTAGE_REMIND * OUTAGE_REMIND,
        f"refresh-{source}: its publisher has not answered since {silent.isoformat()} and the "
        f"release due by now is late. Nothing here needs mending: the arm starts on the first "
        f"tick that gets an answer.{at_home}{_said(newest)}",
    )


def arm_alarms(
    last_runs: dict[str, list[dict[str, Any]]], now: datetime, since: datetime | None
) -> dict[str, list[str]]:
    """Which arms need a person, split by whether this tick is the one that says so.

    Three conditions on the runs that read their upstream, each naming the arm:
    the newest are red as many times as `clock_of` retries; the newest has been
    red for `RED_GRACE` with nothing turning it green; or none is green inside
    the longest gap the backstop leaves. An arm whose publisher is silent is
    judged by `_outage` in place of the third. `raise` fails the tick,
    `standing` is a warning.
    """
    remind = since is None or sweep_due(since, now, REMIND_HOURS)
    alarms: dict[str, list[str]] = {"raise": [], "standing": []}
    for source, runs in sorted(last_runs.items()):
        runs = runs or []
        done = [run for run in runs if run.get("conclusion") is not None and _read(run)]
        greens = [run for run in done if run.get("conclusion") == "success"]
        reds = next(
            (i for i, run in enumerate(done) if run.get("conclusion") == "success"), len(done)
        )
        found: tuple[datetime, str] | None = None
        if reds:
            first, newest = _instant(done[reds - 1]["created_at"]), _instant(done[0]["created_at"])
            if reds >= FAILED_RUN_RETRIES:
                found = (
                    newest,
                    f"refresh-{source}: its last {reds} runs failed, the newest at "
                    f"{newest.isoformat()}.{_said(done[0])}",
                )
            elif now - first >= RED_GRACE:
                found = (
                    first + RED_GRACE,
                    f"refresh-{source}: red since {first.isoformat()} and nothing has "
                    f"turned it green.{_said(done[0])}",
                )
        daily = remind
        if found is None and silent_since(runs):
            found, daily = _outage(source, runs, now), since is None
        elif found is None and greens and source in BACKSTOP:
            limit = backstop_gap(source, now.year) + BACKSTOP_GRACE
            green = _instant(greens[0]["created_at"])
            if now - green > limit:
                found = (
                    green + limit,
                    f"refresh-{source}: no green run since {green.isoformat()}, and its "
                    f"backstop is never more than {limit.days - BACKSTOP_GRACE.days} days apart.",
                )
        if found:
            fresh = since is not None and since < found[0] <= now
            alarms["raise" if daily or fresh else "standing"].append(found[1])
    return alarms


# The figure audit is asked for weekly. One that has held nothing for this long
# was dropped by GitHub or met a silence, and is started here, a day apart.
AUDIT_EVERY = timedelta(days=8)
AUDIT_AGAIN = timedelta(days=1)


def audit_owed(runs: list[dict[str, Any]] | None, now: datetime) -> bool:
    """Has `audit.yml` held no figure for `AUDIT_EVERY`, with none tried today?

    A red run held figures: that is how it knows one differs, and running it
    again finds the same. None is a repository without the workflow.
    """
    if runs is None:
        return False
    held = next((_instant(run["created_at"]) for run in runs if _read(run)), EPOCH)
    tried = last_attempt({"audit": runs}, "audit")
    return now - held > AUDIT_EVERY and now - tried > AUDIT_AGAIN


def audit_alarm(runs: list[dict[str, Any]] | None, since: datetime | None) -> tuple[str, str]:
    """What a red audit calls for: `raise` once, `standing` after it, or nothing.

    GitHub mail the owner about a red run on a schedule and nobody about one
    this workflow started, so only that one has to fail a tick to be heard.
    """
    newest = next((run for run in runs or [] if run.get("conclusion") in LOOKED_CONCLUSIONS), None)
    if newest is None or newest["conclusion"] == "success":
        return "", ""
    ended = _instant(newest.get("updated_at") or newest["created_at"])
    fresh = newest.get("event") != "schedule" and (since is None or ended > since)
    return "raise" if fresh else "standing", f"the weekly figure audit is red.{_said(newest)}"


def last_attempt(last_runs: dict[str, list[dict[str, Any]]], source: str) -> datetime:
    """When this arm last started at all, red, green or still running."""
    for run in last_runs.get(source) or []:
        if run.get("conclusion") not in UNREAD_CONCLUSIONS and run.get("created_at"):
            return _instant(run["created_at"])
    return EPOCH


def last_commit(repo: Path, source: str) -> datetime:
    """When this arm's payloads were last committed: a hand run's only history.

    Never the watcher's, which always supplies one: `watch.yml` checks out at
    `fetch-depth: 1`, where `git log -- <path>` dates every payload to the tip
    commit, and a release older than the last push to main is never seen.
    """
    published = repo / "data" / "published"
    stems = sorted(path.stem for path in published.glob("*.json"))
    files = [f"data/published/{stem}.json" for stem in payload_stems(source, stems)]
    committed = []
    for ref in ("HEAD", f"origin/data/{source}"):
        for path in files:
            iso = _git(repo, "log", "-1", "--format=%cI", ref, "--", path)
            if iso:
                committed.append(datetime.fromisoformat(iso).astimezone(UTC))
    return max(committed) if committed else EPOCH


# A tick that ran to a verdict looked, red or green: what it could not read is
# asked again at the next sweep instant. Counting only green ticks would turn
# every tick into a full sweep for as long as one probe stays broken.
LOOKED_CONCLUSIONS = frozenset({"success", "failure"})


def _staying(tick: dict[str, str]) -> bool:
    """Is this scheduled tick still running? Then it looked, and it is waiting for a window."""
    return tick.get("conclusion") is None and tick.get("event") == "schedule"


def previous_tick(ticks: list[dict[str, str]]) -> datetime:
    """When the watcher last looked, from the runs before this one, newest first.

    The epoch where none of them did: nothing has looked, so everything is due.
    """
    for tick in ticks:
        looked = tick.get("conclusion") in LOOKED_CONCLUSIONS or _staying(tick)
        if looked and tick.get("created_at"):
            return _instant(tick["created_at"])
    return EPOCH


def stay_from(ticks: list[dict[str, str]], now: datetime) -> datetime:
    """When this tick may start waiting: at once, or once the tick that is waiting must stop."""
    others = [_instant(tick["created_at"]) + STAY_MAX for tick in ticks if _staying(tick)]
    return max([now, *others])


def sweep(
    repo: Path,
    now: datetime,
    watch_all: bool,
    last_runs: dict[str, list[dict[str, Any]]] | None,
    cadence: dict[str, int] | None = None,
    since: datetime | None = None,
    lead: timedelta = timedelta(0),
) -> dict[str, Any]:
    """Probe every upstream that came due and report which arms the release moved past.

    `since` is the last tick that looked: every window open after it is probed,
    and every upstream once a sweep instant has passed. Without one, only the
    windows open at `now` are, which is a hand run with no history. `lead`
    counts a window that opens this soon as open, for a tick about to wait for it.

    `failed` fails the tick; `refused` is a warning, for a transient failure of
    an arm `backed` says freshness-check covers or of a host that is refusing
    everyone else too. Either way an arm refused inside its own window is
    started unseen, `BLIND_EVERY` apart.

    An arm whose publisher did not answer its last run is owed one: it is
    probed on every tick, window or not, and started when every probe gets
    through, whatever the markers say.
    """
    everything = watch_all or (since is not None and sweep_due(since, now))
    owed = {source for source in WATCHED if silent_since((last_runs or {}).get(source) or [])}
    watching = (
        WATCHED
        if everything
        else releases_due(now + lead, since) | {source: WATCHED[source] for source in owed}
    )
    refresh: list[dict[str, Any]] = []
    failed: list[str] = []
    refused: list[str] = []
    refusals: dict[str, int] = {}
    markers: dict[str, str] = {}
    probed = 0

    for source, releases in sorted(watching.items()):
        runs = (last_runs or {}).get(source) or []
        committed = last_commit(repo, source) if last_runs is None else None
        newest: tuple[datetime, Release] | None = None
        doubted: Release | None = None
        unseen: list[Release] = []
        served: dict[str, datetime] = {}
        answered = 0
        for release in releases:
            host = _host(release.url)
            down = refusals.get(host, 0) >= HOST_REFUSALS
            try:
                if down:
                    raise ProbeError(
                        f"{release.label}: not asked, {host} refused the "
                        f"{HOST_REFUSALS} requests before it",
                        transient=True,
                    )
                probed += 1
                marker = served[release.names] = marker_of(release)
                if committed is None:
                    found, ours = verdict(release, marker, runs, now)
                else:
                    found, ours = NEW if marker > committed else SAME, committed
                if found != SAME and not brings_a_period(repo, release):
                    found, marker = SAME, EPOCH
            except ProbeError as err:
                if err.transient:
                    refusals[host] = refusals.get(host, 0) + 1
                    unseen.append(release)
                if err.transient and (down or backed(source, cadence)):
                    print(f"  REFUSED {err}", file=sys.stderr)
                    refused.append(release.label)
                else:
                    print(f"  FAILED {err}", file=sys.stderr)
                    failed.append(release.label)
                continue
            refusals[host] = 0
            markers[release.label] = marker.isoformat()
            answered += 1
            print(
                f"  {source}: {release.label} — upstream {marker.isoformat()}, "
                f"ours {ours.isoformat()} — {found}",
                file=sys.stderr,
            )
            if found == NEW and (newest is None or marker > newest[0]):
                newest = (marker, release)
            elif found == UNSURE:
                doubted = doubted or release
        attempt = last_attempt(last_runs or {}, source)
        all_answered = answered == len(releases)
        if source in owed and now - attempt < OWED_EVERY:
            print(
                f"  {source}: did not answer at {attempt.isoformat()}, left alone", file=sys.stderr
            )
        elif newest and (all_answered or source not in owed):
            refresh.append(
                {
                    "source": source,
                    "detected": f"{newest[1].label} published {newest[0].isoformat()}",
                    "read": stamps.line(served),
                }
            )
        elif source in owed and all_answered:
            refresh.append(
                {
                    "source": source,
                    "detected": f"{releases[0].label}: the publisher answers again, and did "
                    f"not at {attempt.isoformat()}",
                    "read": stamps.line(served),
                }
            )
        elif doubted and now - attempt >= BLIND_EVERY:
            refresh.append(
                {
                    "source": source,
                    "detected": f"{doubted.label}: nothing says which version of it was read last",
                    "read": stamps.line(served),
                }
            )
        elif unseen and last_runs is not None:
            blind = [release for release in unseen if release.due_between(attempt, now)]
            if blind and now - attempt >= BLIND_EVERY:
                print(f"  {source}: refused inside its window — started unseen", file=sys.stderr)
                refresh.append(
                    {
                        "source": source,
                        "detected": f"{blind[0].label}: probe refused inside its release "
                        "window, so the arm reads without one",
                        "unseen": True,
                    }
                )

    return {
        "refresh": refresh,
        "probed": probed,
        "failed": failed,
        "refused": refused,
        "markers": markers,
        "since": since.isoformat() if since else None,
        "everything": everything,
    }


def start_arm(source: str, detected: str) -> None:
    """Start one arm, telling it what was seen upstream."""
    start_workflow(f"refresh-{source}.yml", {"detected": detected})


def start_workflow(name: str, inputs: dict[str, str] | None = None) -> None:
    """Dispatch a workflow on the branch this runs from."""
    api = os.environ.get("GITHUB_API_URL", "https://api.github.com")
    request = urllib.request.Request(
        f"{api}/repos/{os.environ['GITHUB_REPOSITORY']}/actions/workflows/{name}/dispatches",
        data=json.dumps({"ref": os.environ["GITHUB_REF_NAME"], "inputs": inputs or {}}).encode(
            "utf-8"
        ),
        method="POST",
        headers={
            "Authorization": f"Bearer {os.environ['GH_TOKEN']}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
        },
    )
    for attempt in range(RETRIES + 1):
        try:
            urllib.request.urlopen(request, timeout=TIMEOUT).close()
            return
        except OSError:
            if attempt == RETRIES:
                raise
            time.sleep(RETRY_WAIT)


def start_arms(
    refresh: list[dict[str, Any]],
    last_runs: dict[str, list[dict[str, Any]]],
    now: datetime,
    start: Callable[[str, str], None],
) -> list[str]:
    """Start each arm and record the run. Returns those GitHub would not start.

    The run stands as having read what the probe was served, so a tick that
    waits starts the arm again when another file of it comes, and not before.

    One refused call must not take the arms after it down: their releases would
    wait for the next tick GitHub deliver, which has been hours. An arm started
    unseen is taken to have been refused as the probe was, so a publisher that
    answers later in the same tick is read then.
    """
    refused = []
    for entry in refresh:
        try:
            start(entry["source"], entry["detected"])
        except OSError as err:
            refused.append(entry["source"])
            print(f"::error::refresh-{entry['source']} was not started: {err}", file=sys.stderr)
            continue
        print(f"::notice::started refresh-{entry['source']}: {entry['detected']}", file=sys.stderr)
        run: dict[str, Any] = {"conclusion": None, "created_at": now.isoformat()}
        if entry.get("read"):
            run["read"] = entry["read"]
        if entry.get("unseen"):
            run |= {"conclusion": "success", "unanswered": True}
        last_runs[entry["source"]] = [run, *(last_runs.get(entry["source"]) or [])]
    return refused


def awaited(now: datetime, until: datetime, markers: dict[str, str]) -> list[Release]:
    """The releases with a window open before `until` that nobody has seen out yet.

    One that has come leaves the rest of its window to the four-hourly sweeps
    (`Release.awaits`). One that would not answer is still awaited: that is how
    an outage ending mid-morning is noticed.
    """
    return [
        release
        for releases in WATCHED.values()
        for release in releases
        if release.due_between(now, until)
        and (
            release.label not in markers
            or release.awaits(datetime.fromisoformat(markers[release.label]), until)
        )
    ]


def _sleep_until(moment: datetime) -> datetime:
    time.sleep(max(0.0, (moment - datetime.now(UTC)).total_seconds()))
    return datetime.now(UTC)


def stay(
    repo: Path,
    now: datetime,
    begin: datetime,
    last_runs: dict[str, list[dict[str, Any]]],
    cadence: dict[str, int] | None,
    first: dict[str, Any],
    failing: list[str],
    start: Callable[[str, str], None],
    wait: Callable[[datetime], datetime] = _sleep_until,
) -> list[str]:
    """Look again every `STAY_EVERY` while a release is awaited. Returns what still fails.

    Each look is a tick of its own, covering the time since the look before it.
    `begin` is `stay_from`: two ticks waiting at once would ask everything twice.
    `first` is what this tick already found, and a probe or a start it lost is
    forgotten once a later look gets it: fifteen looks must not mail fifteen
    times as often as one.
    """
    closes = closing(begin, STAY_LEAD)
    if closes is None:
        return failing
    until = min(closes, now + STAY_MAX)
    markers = dict(first["markers"])
    looked, moment = now, begin + STAY_EVERY
    while moment <= until and (waiting := awaited(looked, until, markers)):
        names = ", ".join(sorted({release.label.split(" — ")[0] for release in waiting}))
        print(f"waiting for {names} until {until.isoformat()}", file=sys.stderr)
        now = wait(moment)
        result = sweep(repo, now, False, last_runs, cadence, looked)
        looked, moment = now, now + STAY_EVERY
        markers |= result["markers"]
        unstarted = start_arms(result["refresh"], last_runs, now, start)
        settled = {*result["markers"], *(entry["source"] for entry in result["refresh"])}
        failing = [name for name in failing if name not in settled]
        failing = sorted({*failing, *result["failed"], *unstarted})
    return failing


def main(
    argv: list[str] | None = None,
    now: datetime | None = None,
    start: Callable[[str, str], None] = start_arm,
    wait: Callable[[datetime], datetime] = _sleep_until,
    start_audit: Callable[[], None] = lambda: start_workflow("audit.yml"),
) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=".", help="repository root (default: cwd)")
    parser.add_argument(
        "--all",
        action="store_true",
        help="probe every upstream, whatever is due",
    )
    parser.add_argument(
        "--ticks",
        help=(
            "JSON of [{conclusion, created_at, event}, ...] newest first — the "
            "watcher's own earlier runs. See `previous_tick` and `stay_from`."
        ),
    )
    parser.add_argument(
        "--last-run",
        help=(
            "JSON of {source: [{conclusion, created_at, read}, ...]} newest first — "
            "each arm's own run history, with the stamps a run read. See `verdict`."
        ),
    )
    parser.add_argument(
        "--audits",
        help="JSON of audit.yml's own runs, newest first. See `audit_owed` and `audit_alarm`.",
    )
    parser.add_argument(
        "--cadence",
        help=(
            "JSON of {payload stem: cadence days}, as payload-cadence.mjs prints it. "
            "Without it no arm is `backed` and every failed probe fails the tick."
        ),
    )
    parser.add_argument(
        "--dispatch",
        action="store_true",
        help="start the arms on GitHub, with GH_TOKEN; without it they are only printed",
    )
    parser.add_argument(
        "--stay",
        action="store_true",
        help="with --dispatch: wait for a window that is open or about to be. See `stay`.",
    )
    args = parser.parse_args(argv)

    last_runs = json.loads(Path(args.last_run).read_text("utf-8")) if args.last_run else None
    cadence = json.loads(Path(args.cadence).read_text("utf-8")) if args.cadence else None
    ticks = json.loads(Path(args.ticks).read_text("utf-8")) if args.ticks else None
    audits = json.loads(Path(args.audits).read_text("utf-8")) if args.audits else None
    since = previous_tick(ticks) if ticks is not None else None
    now = now or datetime.now(UTC)
    repo = Path(args.repo).resolve()
    lead = STAY_LEAD if args.stay else timedelta(0)
    result = sweep(repo, now, args.all, last_runs, cadence, since, lead)
    alarms = arm_alarms(last_runs or {}, now, None if args.all else since)
    how, said = audit_alarm(audits, since)
    if how:
        alarms[how].append(said)
    result["alarms"] = alarms["raise"]
    print(json.dumps(result))

    # Before anything below can end the tick: what failed to answer is no
    # reason to sit on the release of an upstream that did.
    runs = last_runs or {}
    unstarted = start_arms(result["refresh"], runs, now, start) if args.dispatch else []
    if args.dispatch and audit_owed(audits, now):
        try:
            start_audit()
            print("::notice::started audit: none has held a figure for a week", file=sys.stderr)
        except OSError as err:
            unstarted.append("audit")
            print(f"::error::audit was not started: {err}", file=sys.stderr)

    for standing in alarms["standing"]:
        print(f"::warning::{standing}", file=sys.stderr)
    for alarm in alarms["raise"]:
        print(f"::error::{alarm}", file=sys.stderr)

    refused = result["refused"]
    if refused:
        print(
            f"::warning::{len(refused)} probe(s) refused for now, freshness-check covers "
            f"a lasting outage: {', '.join(refused)}",
            file=sys.stderr,
        )
    failed = [*result["failed"], *unstarted]
    if args.dispatch and args.stay:
        begin = stay_from(ticks or [], now)
        failed = stay(repo, now, begin, runs, cadence, result, failed, start, wait)
    if failed:
        print(f"::error::{len(failed)} failed: {', '.join(failed)}", file=sys.stderr)
    return 1 if failed or alarms["raise"] else 0


if __name__ == "__main__":  # pragma: no cover — the workflow's entry point
    raise SystemExit(main())
