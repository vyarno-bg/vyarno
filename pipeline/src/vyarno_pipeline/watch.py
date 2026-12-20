"""Ask every upstream that could have published since the last tick whether it has.

Run by `.github/workflows/watch.yml` whenever GitHub deliver one of its ticks.
It answers one question per upstream — *has this publisher moved since the arm
reading it last ran?* — and prints the arms that need dispatching. That is the
whole reason this exists: the refresh itself takes three minutes and a runner
install, and a poll that paid that cost could not run on this cadence at all.

**A tick covers the time since the tick before it, never the instant it runs
at.** GitHub deliver about one scheduled tick in eight, hours late, so a tick
reading the wall clock finds the morning's window closed and probes nothing.
`sweep` takes `since` instead and does whatever came due after it: the windows
`release_calendar.py` opened, and everything once a sweep instant has passed.

**Nothing here decides anything about the data.** A probe reads a timestamp,
never a value; the pipeline re-fetches from scratch and every gate runs as it
always did. The worst a wrong probe can do is dispatch a refresh that finds
nothing changed, which the refresh already detects and skips.

**It must not import a module that reaches httpx.** The watcher runs on the
runner's own Python before the pipeline is installed, which is what keeps a
tick short enough to ask for every twenty minutes. stdlib only, and
`test_release_calendar.py` holds it to that.

    python3 -m vyarno_pipeline.watch [--all] [--ticks JSON] [--repo PATH] [--cadence JSON]

`--all` probes every upstream whatever is due, which is what a hand dispatch
wants. `--ticks` is the watcher's own run history, which is where `since` comes
from. `--cadence` is `site/scripts/payload-cadence.mjs`'s table, which decides
whose transient failures may be a warning (`backed`).
"""

from __future__ import annotations

import argparse
import http.client
import json
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from pathlib import Path

from vyarno_pipeline.release_calendar import (
    EUROSTAT_UPDATED,
    HTTP_LAST_MODIFIED,
    WATCHED,
    Release,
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

# Statuses that say the upstream would not answer THIS request now, not that
# the address is wrong: on 2026-11-18 НСИ sent one runner 403 for all seven
# files that answer the same request with 200 elsewhere. A 404, a missing
# marker or a body that does not parse is the probe's premise failing: fatal.
TRANSIENT_STATUSES = frozenset({403, 429})

# A transient failure is a warning only where freshness-check.yml's per-payload
# cadence reports the same outage within a quarter: the arm stops publishing,
# its `as_of` freezes, and the weekly check fires once it is a cadence old.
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


def _request(url: str, method: str) -> tuple[dict[str, str], bytes]:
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
        return datetime.fromisoformat(updated).astimezone(UTC)
    if release.marker == HTTP_LAST_MODIFIED:
        headers, _ = _request(release.url, "HEAD")
        stamp = headers.get("Last-Modified")
        if not stamp:
            raise ProbeError(f"{release.label}: the response carries no Last-Modified header")
        return parsedate_to_datetime(stamp).astimezone(UTC)
    raise ProbeError(f"{release.label}: unknown marker {release.marker!r}")


def marker_of(release: Release) -> datetime:
    """`_fetch_marker` with one retry, so a dropped connection is not a red run."""
    last: Exception | None = None
    for attempt in range(RETRIES):
        try:
            return _fetch_marker(release)
        except (OSError, http.client.HTTPException, ValueError, ProbeError) as err:
            last = err
            if attempt + 1 < RETRIES:
                time.sleep(RETRY_WAIT)
    said = str(last) if isinstance(last, ProbeError) else f"{release.label}: {last}"
    raise ProbeError(said, transient=_transient(last))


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
# never entered the job, and a cancelled one can have been stopped before the
# fetch. Counting either advances the clock past a release nobody looked at.
UNREAD_CONCLUSIONS = frozenset({"startup_failure", "cancelled"})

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


def clock_of(runs: list[dict[str, str]]) -> str | None:
    """Which of an arm's runs counts as the last time it read its upstream.

    `runs` is newest first, as `watch.yml` reads them off the API. Returns that
    run's `created_at`, or None where nothing has read this upstream yet.
    """
    read = [run for run in runs if run.get("conclusion") not in UNREAD_CONCLUSIONS]
    if not read:
        return None
    reds = next((i for i, run in enumerate(read) if run.get("conclusion") == "success"), -1)
    holding = 0 < reds <= FAILED_RUN_RETRIES
    return (read[reds] if holding else read[0]).get("created_at")


def last_read(
    repo: Path, source: str, last_runs: dict[str, list[dict[str, str]]] | None
) -> datetime:
    """When this arm last fetched its upstream — which is what a marker beats.

    **The question is when we last LOOKED, not when we last published.** A
    commit date answers the wrong one: `unemployment.json` was touched on
    2026-08-17 by a run that read a cube Eurostat had already updated on
    2026-08-12 and found nothing new to publish, so against a commit date the
    July rate we are missing looks like a release we already have. The `as_of`
    date is wrong in the other direction — it is a day rather than an instant,
    so any marker later in that same day reads as new for ever and the arm is
    dispatched on every tick.

    So the clock is the arm's own last workflow run, which advances exactly
    when we read the upstream and makes a dispatched refresh its own
    acknowledgement. Which run that is, when the newest are red, is `clock_of`:
    a failure read the upstream and published nothing, and both answers to that
    are a way to miss a release.

    **`last_runs` is the whole answer whenever `watch.yml` supplies one**, so
    an arm missing from it, or carrying no run that read anything, has never
    read this upstream and its clock is the epoch.
    Falling back to git there read the tip commit instead: `git log -- <path>`
    on the watcher's `fetch-depth: 1` clone dates every payload to that one
    commit, so the clock was "the last push to main" and a release landing
    before an unrelated push was never seen. Credit, house-market and
    nsi-housing sat on it. The fallback below is for a hand run off a full
    checkout, where there is no run history to be had.
    """
    if last_runs is not None:
        recorded = clock_of(last_runs.get(source) or [])
        if not recorded:
            return EPOCH
        return datetime.fromisoformat(recorded.replace("Z", "+00:00")).astimezone(UTC)

    published = repo / "data" / "published"
    stems = sorted(path.stem for path in published.glob("*.json"))
    files = [f"data/published/{stem}.json" for stem in payload_stems(source, stems)]
    stamps = []
    for ref in ("HEAD", f"origin/data/{source}"):
        for path in files:
            iso = _git(repo, "log", "-1", "--format=%cI", ref, "--", path)
            if iso:
                stamps.append(datetime.fromisoformat(iso).astimezone(UTC))
    return max(stamps) if stamps else EPOCH


# A tick that ran to a verdict looked, red or green: what it could not read is
# asked again at the next sweep instant. Counting only green ticks would turn
# every tick into a full sweep for as long as one probe stays broken.
LOOKED_CONCLUSIONS = frozenset({"success", "failure"})


def previous_tick(ticks: list[dict[str, str]]) -> datetime:
    """When the watcher last looked, from its own runs, newest first.

    The epoch where none of them finished: nothing has looked, so everything
    is due.
    """
    for tick in ticks:
        if tick.get("conclusion") in LOOKED_CONCLUSIONS and tick.get("created_at"):
            return datetime.fromisoformat(tick["created_at"].replace("Z", "+00:00")).astimezone(UTC)
    return EPOCH


def sweep(
    repo: Path,
    now: datetime,
    watch_all: bool,
    last_runs: dict[str, str] | None,
    cadence: dict[str, int] | None = None,
    since: datetime | None = None,
) -> dict[str, object]:
    """Probe every upstream that came due and report which arms the release moved past.

    `since` is the last tick that looked: every window open after it is probed,
    and every upstream once a sweep instant has passed. Without one, only the
    windows open at `now` are, which is a hand run with no history.

    `failed` fails the tick; `refused` is a transient failure of an arm that
    `backed` says freshness-check covers, and is a warning.
    """
    everything = watch_all or (since is not None and sweep_due(since, now))
    watching = WATCHED if everything else releases_due(now, since)
    refresh: list[dict[str, str]] = []
    failed: list[str] = []
    refused: list[str] = []
    probed = 0

    for source, releases in sorted(watching.items()):
        ours = last_read(repo, source, last_runs)
        newest: tuple[datetime, Release] | None = None
        for release in releases:
            probed += 1
            try:
                marker = marker_of(release)
            except ProbeError as err:
                if err.transient and backed(source, cadence):
                    print(f"  REFUSED {err}", file=sys.stderr)
                    refused.append(release.label)
                else:
                    print(f"  FAILED {err}", file=sys.stderr)
                    failed.append(release.label)
                continue
            ahead = marker > ours
            print(
                f"  {source}: {release.label} — upstream {marker.isoformat()}, "
                f"ours {ours.isoformat()} — {'NEW' if ahead else 'unchanged'}",
                file=sys.stderr,
            )
            if ahead and (newest is None or marker > newest[0]):
                newest = (marker, release)
        if newest:
            refresh.append(
                {
                    "source": source,
                    "detected": f"{newest[1].label} published {newest[0].isoformat()}",
                }
            )

    return {
        "refresh": refresh,
        "probed": probed,
        "failed": failed,
        "refused": refused,
        "since": since.isoformat() if since else None,
        "everything": everything,
    }


def main(argv: list[str] | None = None) -> int:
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
            "JSON of [{conclusion, created_at}, ...] newest first — the watcher's "
            "own earlier runs. See `previous_tick`."
        ),
    )
    parser.add_argument(
        "--last-run",
        help=(
            "JSON of {source: [{conclusion, created_at}, ...]} newest first — "
            "each arm's own run history. See `last_read` and `clock_of`."
        ),
    )
    parser.add_argument(
        "--cadence",
        help=(
            "JSON of {payload stem: cadence days}, as payload-cadence.mjs prints it. "
            "Without it no arm is `backed` and every failed probe fails the tick."
        ),
    )
    args = parser.parse_args(argv)

    last_runs = json.loads(Path(args.last_run).read_text("utf-8")) if args.last_run else None
    cadence = json.loads(Path(args.cadence).read_text("utf-8")) if args.cadence else None
    ticks = json.loads(Path(args.ticks).read_text("utf-8")) if args.ticks else None
    since = previous_tick(ticks) if ticks is not None else None
    now = datetime.now(UTC)
    result = sweep(Path(args.repo).resolve(), now, args.all, last_runs, cadence, since)
    print(json.dumps(result))

    refused = result["refused"]
    if refused:
        print(
            f"::warning::{len(refused)} probe(s) refused for now, freshness-check covers "
            f"a lasting outage: {', '.join(refused)}",
            file=sys.stderr,
        )
    failed = result["failed"]
    if failed:
        print(f"::error::{len(failed)} probe(s) failed: {', '.join(failed)}", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":  # pragma: no cover — the workflow's entry point
    raise SystemExit(main())
