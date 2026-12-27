"""Ask every upstream that could have published since the last tick whether it has.

Run by `.github/workflows/watch.yml` whenever GitHub deliver one of its ticks.
It answers one question per upstream — *is what this publisher serves now what
the arm reading it read last?* — and prints the arms that need dispatching. That
is the whole reason this exists: the refresh itself takes three minutes and a
runner install, and a poll that paid that cost could not run on this cadence.

**A tick covers the time since the tick before it, never the instant it runs
at.** GitHub deliver a scheduled tick hours late, so a tick reading the wall
clock finds the morning's window closed and probes nothing.
`sweep` takes `since` instead and does whatever came due after it: the windows
`release_calendar.py` opened, and everything once a sweep instant has passed.

**And a tick that lands near a window stays for it.** The next one may be hours
away, so `stay` asks again every twenty minutes until the release it is waiting
for has come, the window has closed or a later tick is waiting in its place, and
starts the arm from here.

**Nothing here decides anything about the data.** A probe reads a timestamp,
never a value; the pipeline re-fetches from scratch and every gate runs as it
always did. The worst a wrong probe can do is dispatch a refresh that finds
nothing changed, which the refresh already detects and skips.

**It must not import a module that reaches httpx.** The watcher runs on the
runner's own Python before the pipeline is installed, which is what keeps a
tick to a minute or two. stdlib only, and `test_release_calendar.py` holds it to
that.

**A tick is red only when the watcher itself could not do its work.** What it
finds wrong with an arm or an address is one issue the owner is told of once
(`stuck.py`), so a red tick is never the tenth mail about the same file.

    python3 -m vyarno_pipeline.watch [--all] [--ticks JSON] [--repo PATH] [--mended]
                                     [--last-run JSON] [--dispatch] [--stay]

`--dispatch` starts the arms and writes the issues, with the token in
`GH_TOKEN`; without it both are only printed. `--all` probes every upstream
whatever is due, which is what a hand dispatch wants. `--ticks` is the watcher's
own run history, which is where `since` comes from. `--mended` is a tick after
a merge that touched the pipeline: every red arm is tried at once.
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

from vyarno_pipeline import stamps, stuck
from vyarno_pipeline.release_calendar import (
    BACKSTOP,
    EUROSTAT_UPDATED,
    HTTP_LAST_MODIFIED,
    WATCHED,
    Release,
    backstop_gap,
    closing,
    payload_stems,
    releases_due,
    sweep_due,
)
from vyarno_pipeline.stuck import Stuck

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
# docs/architecture.md §"What starts a refresh" has what it buys, for about
# three hours a day of a runner that is asleep.
STAY_LEAD = timedelta(hours=3)
STAY_EVERY = timedelta(minutes=20)
STAY_MAX = timedelta(hours=5, minutes=15)

# Statuses that say the upstream would not answer THIS request now, not that
# the address is wrong: on 2026-11-18 НСИ sent one runner 403 for all seven
# files that answer the same request with 200 elsewhere. A 404, a missing
# marker or a body that does not parse is the probe's premise failing: fatal.
TRANSIENT_STATUSES = frozenset({403, 429})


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
# lets go. Three is enough for a push that failed or an upload that came in two
# parts, and an arm still red after them is tried once a day (`RED_AGAIN`).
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


# A red arm whose publisher serves the same file is tried again this long after
# its last run: what stopped it is mended by a merge, or upstream under a stamp
# that did not move, and a monthly backstop is four weeks of an old figure.
RED_AGAIN = timedelta(days=1)

# A red run says so itself, through `refresh.yml`. One nobody has been told of
# a day on is a run that never reached the step that tells.
RED_GRACE = timedelta(hours=24)

# GitHub start a backstop up to a day after its cron (27 hours at worst in
# December 2026), so an arm is overdue only this long past its longest gap.
BACKSTOP_GRACE = timedelta(days=3)


def _found(source: str, why: str, since: datetime, run: dict[str, Any]) -> Stuck:
    """`why` about this arm, with what `watch.yml` read off the run's log."""
    said = " ".join(str(run.get("error") or "").split())
    return Stuck(source, why, since, said, run.get("html_url") or "")


def _outage(source: str, runs: list[dict[str, Any]], now: datetime) -> Stuck | None:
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
    if not late or max(min(late), silent + RED_GRACE) > now:
        return None
    return _found(source, "silent", silent, next(run for run in runs if run.get("unanswered")))


def arm_alarms(last_runs: dict[str, list[dict[str, Any]]], now: datetime) -> dict[str, Stuck]:
    """Which arms a person has to hear about, and what stopped each.

    Three conditions on the runs that read their upstream: the newest has been
    red for `RED_GRACE` with nothing turning it green; the publisher is silent
    and its release late (`_outage`); or none is green inside the longest gap
    the backstop leaves.
    """
    alarms: dict[str, Stuck] = {}
    for source, runs in sorted(last_runs.items()):
        done = [run for run in runs or [] if run.get("conclusion") is not None and _read(run)]
        reds = next(
            (i for i, run in enumerate(done) if run.get("conclusion") == "success"), len(done)
        )
        green = _instant(done[reds]["created_at"]) if reds < len(done) else None
        found = None
        if reds:
            first = _instant(done[reds - 1]["created_at"])
            if now - first >= RED_GRACE:
                found = _found(source, "red", first, done[0])
        elif silent_since(runs or []):
            found = _outage(source, runs, now)
        elif (
            green
            and source in BACKSTOP
            and now - green > backstop_gap(source, now.year) + BACKSTOP_GRACE
        ):
            found = _found(source, "overdue", green, done[0])
        if found:
            alarms[source] = found
    return alarms


def healthy(runs: list[dict[str, Any]] | None) -> bool:
    """Is this arm's newest run a green one that read its upstream?

    Not while one is under way: it may be about to open the issue this answer
    would close.
    """
    ran = (run for run in runs or [] if run.get("conclusion") not in UNREAD_CONCLUSIONS)
    newest = next(ran, {})
    return newest.get("conclusion") == "success" and _read(newest)


def red_again(runs: list[dict[str, Any]], now: datetime, mended: bool) -> datetime | None:
    """When a red arm nothing upstream has moved for went red, if it is due another try."""
    read = [run for run in runs if _read(run)]
    if not read or read[0].get("conclusion") != "failure":
        return None
    due = mended or now - last_attempt({"it": runs}, "it") >= RED_AGAIN
    return _instant(read[0]["created_at"]) if due else None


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


def audit_alarm(runs: list[dict[str, Any]] | None) -> Stuck | None:
    """A red audit found a figure that differs from its source, until a green one does not."""
    newest = next((run for run in runs or [] if run.get("conclusion") in LOOKED_CONCLUSIONS), None)
    if newest is None or newest["conclusion"] == "success":
        return None
    return _found(stuck.AUDIT, stuck.AUDIT, _instant(newest["created_at"]), newest)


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


# A tick with nothing to wait for is over in two minutes, six where it queued
# for a runner, so one still running after ten is waiting.
SETTLED = timedelta(minutes=10)


def relieved(runs: list[dict[str, Any]], me: int, now: datetime) -> bool:
    """Is a later tick waiting, in `watch.yml`'s own runs? Then this one may leave.

    The later one, because it read what every arm last did when it came. A tick
    that took over from one before it would act on a list hours old, and start
    again what the first had started.
    """
    return any(
        run["id"] > me
        and run["status"] == "in_progress"
        and now - _instant(run["run_started_at"]) >= SETTLED
        and (run["event"] == "schedule" or run["actor"]["login"] == "github-actions[bot]")
        for run in runs
    )


def _relieved(now: datetime) -> bool:
    """`relieved`, asked of GitHub. With no answer nobody has come, and this tick stays."""
    try:
        runs = stuck.call("GET", "actions/workflows/watch.yml/runs?per_page=10")["workflow_runs"]
    except OSError as err:
        print(f"::warning::could not read the watcher's own runs: {err}", file=sys.stderr)
        return False
    return relieved(runs, int(os.environ["GITHUB_RUN_ID"]), now)


def sweep(
    repo: Path,
    now: datetime,
    watch_all: bool,
    last_runs: dict[str, list[dict[str, Any]]] | None,
    since: datetime | None = None,
    lead: timedelta = timedelta(0),
    mended: bool = False,
) -> dict[str, Any]:
    """Probe every upstream that came due and report which arms the release moved past.

    `since` is the last tick that looked: every window open after it is probed,
    and every upstream once a sweep instant has passed. Without one, only the
    windows open at `now` are, which is a hand run with no history. `lead`
    counts a window that opens this soon as open, for a tick about to wait for it.

    `failed` is what each arm's address answered where asking again cannot
    help: a 404, or a body with no marker in it. `refused` is a warning. An arm
    refused inside its own window is started unseen, `BLIND_EVERY` apart, and
    its own silence is what a person is told of once the release is late.
    `answered` names the arms every file of which was asked for and got through.

    An arm whose publisher did not answer its last run is owed one: it is
    probed on every tick, window or not, and started when every probe gets
    through, whatever the markers say. A red arm nothing has moved for is
    started again too (`red_again`), all of them at once where `mended`.
    """
    everything = watch_all or (since is not None and sweep_due(since, now))
    owed = {source for source in WATCHED if silent_since((last_runs or {}).get(source) or [])}
    watching = (
        WATCHED
        if everything
        else releases_due(now + lead, since) | {source: WATCHED[source] for source in owed}
    )
    refresh: list[dict[str, Any]] = []
    failed: dict[str, str] = {}
    answering: list[str] = []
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
                    print(f"  REFUSED {err}", file=sys.stderr)
                    refused.append(release.label)
                else:
                    print(f"  FAILED {err}", file=sys.stderr)
                    failed.setdefault(source, str(err))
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
        # All it reads, not all that was due: a look that never asked for the
        # address that moved would call it mended, and the next look moved again.
        all_answered = answered == len(WATCHED[source])
        if all_answered:
            answering.append(source)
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

    for source, runs in sorted((last_runs or {}).items()):
        red = red_again(runs or [], now, mended)
        if red and source not in {entry["source"] for entry in refresh}:
            detected = f"nothing new upstream, tried again: red since {red.isoformat()}"
            refresh.append({"source": source, "detected": detected})

    return {
        "refresh": refresh,
        "answered": answering,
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
    body = {"ref": os.environ["GITHUB_REF_NAME"], "inputs": inputs or {}}
    stuck.call("POST", f"actions/workflows/{name}/dispatches", body)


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
    last_runs: dict[str, list[dict[str, Any]]],
    first: dict[str, Any],
    unstarted: list[str],
    start: Callable[[str, str], None],
    wait: Callable[[datetime], datetime] = _sleep_until,
    heard: Callable[[dict[str, Any], datetime], None] = lambda *_: None,
    leave: Callable[[datetime], bool] = _relieved,
) -> list[str]:
    """Look again every `STAY_EVERY` while a release is awaited. Returns what is not started.

    Each look is a tick of its own, covering the time since the look before it.
    `first` is what this tick already found, and a start it lost is forgotten
    once a later look gets it. `heard` is told of each look as it ends, because
    what one finds at 11:05 is five hours old when the tick is over. `leave` is
    asked before each: two ticks waiting would ask everything twice.
    """
    closes = closing(now, STAY_LEAD)
    if closes is None:
        return unstarted
    until = min(closes, now + STAY_MAX)
    markers = dict(first["markers"])
    looked, moment = now, now + STAY_EVERY
    while moment <= until and (waiting := awaited(looked, until, markers)):
        names = ", ".join(sorted({release.label.split(" — ")[0] for release in waiting}))
        print(f"waiting for {names} until {until.isoformat()}", file=sys.stderr)
        now = wait(moment)
        if leave(now):
            print("a later tick is waiting, so this one leaves", file=sys.stderr)
            break
        result = sweep(repo, now, False, last_runs, looked)
        looked, moment = now, now + STAY_EVERY
        markers |= result["markers"]
        again = start_arms(result["refresh"], last_runs, now, start)
        sent = {entry["source"] for entry in result["refresh"]}
        unstarted = sorted({*(name for name in unstarted if name not in sent), *again})
        heard(result, now)
    return unstarted


def main(
    argv: list[str] | None = None,
    now: datetime | None = None,
    start: Callable[[str, str], None] = start_arm,
    wait: Callable[[datetime], datetime] = _sleep_until,
    start_audit: Callable[[], None] = lambda: start_workflow("audit.yml"),
    settle: Callable[[dict[str, Stuck], dict[str, frozenset[str]], datetime], None] = stuck.settle,
    leave: Callable[[datetime], bool] = _relieved,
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
            "watcher's own earlier runs. See `previous_tick`."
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
        "--dispatch",
        action="store_true",
        help="start the arms and write the issues on GitHub, with GH_TOKEN; without it only print",
    )
    parser.add_argument(
        "--mended",
        action="store_true",
        help="the pipeline changed: try every red arm again now. See `red_again`.",
    )
    parser.add_argument(
        "--stay",
        action="store_true",
        help="with --dispatch: wait for a window that is open or about to be. See `stay`.",
    )
    args = parser.parse_args(argv)

    last_runs = json.loads(Path(args.last_run).read_text("utf-8")) if args.last_run else None
    ticks = json.loads(Path(args.ticks).read_text("utf-8")) if args.ticks else None
    audits = json.loads(Path(args.audits).read_text("utf-8")) if args.audits else None
    since = previous_tick(ticks) if ticks is not None else None
    now = now or datetime.now(UTC)
    repo = Path(args.repo).resolve()
    runs = last_runs or {}
    lead = STAY_LEAD if args.stay else timedelta(0)

    # Off the run history as this tick began, so for its first look alone: an
    # hour on, an arm that was red then may have gone green, or the other way.
    alarms = arm_alarms(runs, now)
    over = {source: stuck.BY_A_RUN for source, history in runs.items() if healthy(history)}
    differs = audit_alarm(audits)
    if differs:
        alarms[stuck.AUDIT] = differs
    elif healthy(audits):
        over[stuck.AUDIT] = frozenset({stuck.AUDIT})
    untold: list[str] = []

    def heard(
        look: dict[str, Any],
        at: datetime,
        alarms: dict[str, Stuck] | None = None,
        over: dict[str, frozenset[str]] | None = None,
    ) -> None:
        """Say what this look found: once, on GitHub, and in this run's own log."""
        found = {s: Stuck(s, "moved", at, said) for s, said in look["failed"].items()}
        found |= alarms or {}
        for source, what in found.items():
            print(
                f"::warning::{source}: {what.why} since {what.since.isoformat()}", file=sys.stderr
            )
        if not args.dispatch:
            return
        ended = dict(over or {})
        for source in look["answered"]:
            ended[source] = ended.get(source, frozenset()) | {"moved"}
        try:
            settle(found, ended, at)
            untold.clear()
        except OSError as err:
            untold[:] = [f"the issue of {source}" for source in sorted(found)]
            print(f"::warning::could not write the issues: {err}", file=sys.stderr)

    result = sweep(repo, now, args.all, last_runs, since, lead, args.mended)
    print(json.dumps(result | {"alarms": {source: what.why for source, what in alarms.items()}}))

    # Before anything below can end the tick: what failed to answer is no
    # reason to sit on the release of an upstream that did.
    unstarted = start_arms(result["refresh"], runs, now, start) if args.dispatch else []
    if args.dispatch and audit_owed(audits, now):
        try:
            start_audit()
            print("::notice::started audit: none has held a figure for a week", file=sys.stderr)
        except OSError as err:
            unstarted.append("audit")
            print(f"::error::audit was not started: {err}", file=sys.stderr)
    heard(result, now, alarms, over)

    if result["refused"]:
        print(
            f"::warning::{len(result['refused'])} probe(s) refused for now, asked again on "
            f"the next tick: {', '.join(result['refused'])}",
            file=sys.stderr,
        )
    if args.dispatch and args.stay:
        unstarted = stay(repo, now, runs, result, unstarted, start, wait, heard, leave)
    failed = [*unstarted, *untold]
    if failed:
        print(f"::error::not started, or not told: {', '.join(failed)}", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":  # pragma: no cover — the workflow's entry point
    raise SystemExit(main())
