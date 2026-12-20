"""The watcher dispatches on a release and on nothing else.

Two failures, opposite and both silent. **Dispatching when nothing published**
runs the pipeline against four public APIs on every tick, finds no change,
opens no pull request, and the only trace is a run history nobody reads.
**Not dispatching when something did** leaves the figure the newspapers are
running on out of this site until a backstop cron fires days later — which is
the whole failure the watcher exists to remove, arriving through the watcher.

So the direction of the comparison, what it is compared against, and what a
failed probe does are each asserted here. Nothing in this file touches the
network: `marker_of` is what the upstream would have said.
"""

from __future__ import annotations

import http.client
import io
import json
import re
import urllib.error
from datetime import UTC, datetime
from email.message import Message
from pathlib import Path

import pytest

from vyarno_pipeline import watch
from vyarno_pipeline.release_calendar import WATCHED

# Inside the НСИ wage window (2026-08-11, 09:30 Sofia) and inside nothing else
# that day. `test_release_calendar.py` owns the window arithmetic; this is a
# fixed instant to run the dispatch logic at.
IN_WINDOW = datetime(2026, 8, 11, 6, 30, tzinfo=UTC)

PUBLISHED = datetime(2026, 8, 11, 7, 54, tzinfo=UTC)


def _markers(value: datetime):
    def _fake(_release):
        return value

    return _fake


def _sources(result: dict) -> set[str]:
    return {entry["source"] for entry in result["refresh"]}


def _ran_at(instant: str) -> dict[str, list[dict[str, str]]]:
    """A run history where every arm last read its upstream at `instant`."""
    return {source: [{"conclusion": "success", "created_at": instant}] for source in WATCHED}


def test_a_marker_past_the_last_run_dispatches_that_arm(monkeypatch, tmp_path) -> None:
    monkeypatch.setattr(watch, "marker_of", _markers(PUBLISHED))
    result = watch.sweep(
        tmp_path,
        IN_WINDOW,
        watch_all=False,
        last_runs=_ran_at("2026-08-01T00:00:00Z"),
    )
    assert "region-salary" in _sources(result)
    assert result["failed"] == []


def test_a_marker_behind_the_last_run_dispatches_nothing(monkeypatch, tmp_path) -> None:
    """The arm has already read this release. Running again republishes nothing."""
    monkeypatch.setattr(watch, "marker_of", _markers(PUBLISHED))
    result = watch.sweep(
        tmp_path,
        IN_WINDOW,
        watch_all=False,
        last_runs=_ran_at("2026-08-11T09:00:00Z"),
    )
    assert result["refresh"] == []
    assert result["probed"] > 0, "nothing was probed, so this proves nothing"


def test_a_release_a_red_run_died_on_is_read_again() -> None:
    """2026-08-27: both БНБ arms went red at 11:58 on a file uploaded at 09:52.

    A failed run DID read that upstream, so counting it as the clock put the
    marker permanently behind the run and every tick after it reported
    `unchanged`. The release reached the site four days later, when a different
    publisher moved. So the clock holds at the last success while an arm is
    unlucky, and lets go once it is broken.
    """
    ok = {"conclusion": "success", "created_at": "2026-08-27T01:01:22Z"}
    red = {"conclusion": "failure", "created_at": "2026-08-27T11:58:25Z"}
    assert watch.clock_of([red, ok]) == ok["created_at"]

    # Broken rather than unlucky: past the retries the arm stops being
    # re-dispatched and waits for its monthly backstop.
    reds = [
        {"conclusion": "failure", "created_at": f"2026-08-2{day}T11:58:25Z"}
        for day in (9, 8, 7, 6, 5)
    ]
    assert len(reds) > watch.FAILED_RUN_RETRIES
    assert watch.clock_of([*reds, ok]) == reds[0]["created_at"]

    # A run that never reached its first request read nothing at all.
    for never_started in ("startup_failure", "cancelled", "skipped"):
        unread = {"conclusion": never_started, "created_at": "2026-08-27T23:00:00Z"}
        assert watch.clock_of([unread, ok]) == ok["created_at"], never_started
        assert watch.clock_of([unread]) is None

    # A run with no conclusion yet is reading the upstream now. Held behind
    # it, the clock dispatches the same arm again on top of itself, red runs
    # under it or not.
    running = {"conclusion": None, "created_at": "2026-08-27T12:10:00Z"}
    assert watch.clock_of([running, ok]) == running["created_at"]
    assert watch.clock_of([running, red, ok]) == running["created_at"]


def _runs(*pairs: tuple[str | None, str], **extra: str) -> list[dict[str, str]]:
    """Runs newest first from (conclusion, created_at); `extra` goes on the newest."""
    runs = [{"conclusion": conclusion, "created_at": at} for conclusion, at in pairs]
    runs[0].update(extra)
    return runs


CREDIT_OCTOBER = _runs(
    ("failure", "2026-10-28T07:18:00Z"),
    ("failure", "2026-10-28T00:41:00Z"),
    ("failure", "2026-10-27T21:27:00Z"),
    ("failure", "2026-10-27T15:31:00Z"),
    ("success", "2026-10-09T17:40:00Z"),
)


def test_an_arm_red_as_often_as_the_watcher_retries_fails_the_tick() -> None:
    """refresh-credit, 27-28 October 2026: four red runs, then 40 hours of nothing.

    Every one ran as github-actions[bot], which GitHub mail a failure to
    nobody for. The third failure is where `clock_of` is about to let go of
    the release, so the tick after it is the one that has to say so, with the
    arm and what it died on.
    """
    third = _runs(
        *[(run["conclusion"], run["created_at"]) for run in CREDIT_OCTOBER[1:]],
        error='step "Run pipeline" / ERROR: ECB fetch failed: 504\n::add-mask::x',
        html_url="https://github.com/o/r/actions/runs/1",
    )
    now = datetime(2026, 10, 28, 1, 40, tzinfo=UTC)
    since = datetime(2026, 10, 27, 21, 40, tzinfo=UTC)
    alarms = watch.arm_alarms(
        {"credit": third, "hicp": _ran_at("2026-10-21T13:00:00Z")["hicp"]}, now, since
    )
    assert alarms["standing"] == []
    assert len(alarms["raise"]) == 1, alarms
    said = alarms["raise"][0]
    assert said.startswith("refresh-credit: its last 3 runs failed")
    assert "ECB fetch failed: 504" in said and "actions/runs/1" in said
    assert "\n" not in said and "::" not in said, "a log line could issue a workflow command"

    # Two failures in: the watcher is still retrying and nobody is needed yet.
    two = watch.arm_alarms({"credit": third[1:]}, datetime(2026, 10, 27, 21, 40, tzinfo=UTC), since)
    assert two == {"raise": [], "standing": []}

    # A fourth attempt in flight does not make three failures not have happened.
    retrying = [{"conclusion": None, "created_at": "2026-10-28T01:39:00Z"}, *third]
    assert watch.arm_alarms({"credit": retrying}, now, since)["raise"]


def test_a_standing_alarm_fails_one_tick_a_day_and_the_tick_after_anything_new() -> None:
    """An alert on every tick is one somebody mutes, and hicp is red for weeks each winter."""
    runs = {"credit": CREDIT_OCTOBER}
    # The fourth failure landed at 07:18: the first tick after it raises.
    fresh = watch.arm_alarms(
        runs, datetime(2026, 10, 28, 9, 45, tzinfo=UTC), datetime(2026, 10, 28, 5, 45, tzinfo=UTC)
    )
    assert len(fresh["raise"]) == 1
    # Nothing new by the next tick: named in a warning, and the tick is green.
    quiet = watch.arm_alarms(
        runs, datetime(2026, 10, 28, 13, 45, tzinfo=UTC), datetime(2026, 10, 28, 9, 45, tzinfo=UTC)
    )
    assert quiet["raise"] == [] and len(quiet["standing"]) == 1
    # The next morning's first tick says it again, and so does any hand run.
    morning = watch.arm_alarms(
        runs, datetime(2026, 10, 29, 6, 5, tzinfo=UTC), datetime(2026, 10, 28, 22, 5, tzinfo=UTC)
    )
    assert len(morning["raise"]) == 1
    assert (
        len(watch.arm_alarms(runs, datetime(2026, 10, 28, 13, 45, tzinfo=UTC), None)["raise"]) == 1
    )


def test_one_red_run_nothing_turned_green_in_a_day_is_an_alarm() -> None:
    """Payroll's month-end run is the only one that month: red, it stays red for four weeks."""
    runs = {
        "payroll": _runs(("failure", "2026-10-31T22:59:00Z"), ("success", "2026-10-30T23:10:00Z"))
    }
    same_night = datetime(2026, 11, 1, 3, 0, tzinfo=UTC)
    assert watch.arm_alarms(runs, same_night, datetime(2026, 10, 31, 23, 0, tzinfo=UTC)) == {
        "raise": [],
        "standing": [],
    }
    a_day_on = watch.arm_alarms(
        runs, datetime(2026, 11, 2, 1, 45, tzinfo=UTC), datetime(2026, 11, 1, 21, 45, tzinfo=UTC)
    )
    assert a_day_on["raise"] and a_day_on["raise"][0].startswith("refresh-payroll: red since")


def test_an_arm_with_no_green_run_inside_its_backstop_s_gap_is_an_alarm() -> None:
    """A disabled workflow or a cron that stopped firing leaves no red run to count."""
    healthy = {"mortgage": _runs(("success", "2026-12-10T03:09:00Z"))}
    assert watch.arm_alarms(healthy, datetime(2026, 12, 20, 7, 0, tzinfo=UTC), None) == {
        "raise": [],
        "standing": [],
    }
    # The 9th of January comes and goes, GitHub's worst lateness with it.
    overdue = watch.arm_alarms(healthy, datetime(2027, 1, 13, 4, 0, tzinfo=UTC), None)
    assert overdue["raise"] and "no green run since 2026-12-10" in overdue["raise"][0]
    # A quarterly arm is held to a quarter, not to a month.
    quarterly = {"nsi-housing": _runs(("success", "2026-09-29T18:07:00Z"))}
    assert watch.arm_alarms(quarterly, datetime(2026, 12, 20, 7, 0, tzinfo=UTC), None) == {
        "raise": [],
        "standing": [],
    }
    assert watch.arm_alarms(quarterly, datetime(2027, 1, 3, 7, 0, tzinfo=UTC), None)["raise"]


def test_the_tick_goes_red_for_an_arm_that_needs_a_person(monkeypatch, tmp_path, capsys) -> None:
    """The exit code is the alert, and the arms that answered are still printed for dispatch."""
    monkeypatch.setattr(watch, "marker_of", _markers(datetime(2026, 10, 27, 8, 0, tzinfo=UTC)))
    runs = _ran_at("2026-10-20T00:00:00Z") | {"credit": CREDIT_OCTOBER}
    (tmp_path / "runs.json").write_text(json.dumps(runs), "utf-8")
    args = ["--repo", str(tmp_path), "--all", "--last-run", str(tmp_path / "runs.json")]
    assert watch.main(args, now=datetime(2026, 10, 28, 9, 45, tzinfo=UTC)) == 1
    captured = capsys.readouterr()
    printed = json.loads(captured.out)
    assert len(printed["alarms"]) == 1 and "refresh-credit" in printed["alarms"][0]
    assert "::error::refresh-credit" in captured.err
    assert "hicp" in _sources(printed), "an alarm held back an arm whose upstream had moved"

    (tmp_path / "runs.json").write_text(json.dumps(_ran_at("2026-10-20T00:00:00Z")), "utf-8")
    assert watch.main(args, now=datetime(2026, 10, 28, 9, 45, tzinfo=UTC)) == 0


def test_an_arm_never_run_is_dispatched_however_recent_the_commits_are(
    monkeypatch, tmp_path
) -> None:
    """A supplied run history is the whole answer, and absent from it means never read.

    The failure this replaces was invisible on every green tick. `watch.yml`
    checks out at `fetch-depth: 1`, where `git log -1 -- <payload>` answers with
    the tip commit whatever that commit touched — so an arm missing from the run
    history got a clock reading "the last push to main". A release that landed
    minutes before an unrelated push then read as `unchanged` for ever, and the
    only thing that ever published it was a backstop cron a month later.

    So the repository below is deliberately the hostile case: a payload
    committed seconds ago, which the old fallback would have read as a
    just-refreshed arm.
    """
    published = tmp_path / "data" / "published"
    published.mkdir(parents=True)
    (published / "region_salary.json").write_text("{}", "utf-8")
    for args in (
        ("init", "-q", "-b", "main"),
        ("config", "user.email", "a@b.c"),
        ("config", "user.name", "A"),
        ("add", "-A"),
        ("commit", "-qm", "just now"),
    ):
        watch._git(tmp_path, *args)

    monkeypatch.setattr(watch, "marker_of", _markers(PUBLISHED))
    told = watch.sweep(
        tmp_path, IN_WINDOW, watch_all=False, last_runs={"hicp": "2026-08-01T00:00:00Z"}
    )
    assert "region-salary" in _sources(told), (
        "an arm absent from the run history has never read its upstream, and was not dispatched"
    )

    # `null` is what the workflow writes for an arm with no run at all, and it
    # has to mean the same thing as the key being missing.
    explicit = watch.sweep(tmp_path, IN_WINDOW, watch_all=False, last_runs={"region-salary": None})
    assert "region-salary" in _sources(explicit)

    # And with no run history at all — a person running this by hand — the
    # commit date is all there is, so the same repository answers the other way.
    by_hand = watch.sweep(tmp_path, IN_WINDOW, watch_all=False, last_runs=None)
    assert "region-salary" not in _sources(by_hand)


def test_an_arm_outside_its_window_is_not_even_probed(monkeypatch, tmp_path) -> None:
    """A window is what keeps four public APIs from being polled around the clock.

    An empty `last_runs` is the never-run case for every arm, which reads as
    "the upstream is ahead" — so every arm probed here is an arm dispatched, and
    the difference between the two runs is the window.
    """
    monkeypatch.setattr(watch, "marker_of", _markers(PUBLISHED))
    windowed = watch.sweep(tmp_path, IN_WINDOW, watch_all=False, last_runs={})
    everything = watch.sweep(tmp_path, IN_WINDOW, watch_all=True, last_runs={})
    assert windowed["probed"] < everything["probed"]
    assert "nsi-housing" not in _sources(windowed), "watched on a day НСИ do not publish"
    assert "nsi-housing" in _sources(everything), "the wide sweep skipped an upstream"


def test_a_tick_delivered_late_probes_the_window_it_missed(monkeypatch, tmp_path) -> None:
    """26 of the 31 window ticks of 1-20 December 2026 logged `"probed": 0`.

    Each was asked for inside a window, delivered after it closed, and read the
    clock at the moment it ran. НСИ's wage window on 2026-08-11 is 06:00-10:00
    UTC: a tick at 10:30 whose predecessor ran at 09:45 is the only thing that
    will ever look at the last quarter-hour of that morning.
    """
    monkeypatch.setattr(watch, "marker_of", _markers(PUBLISHED))
    runs = _ran_at("2026-08-01T00:00:00Z")
    late = datetime(2026, 8, 11, 10, 30, tzinfo=UTC)
    by_the_clock = watch.sweep(tmp_path, late, watch_all=False, last_runs=runs)
    assert by_the_clock["probed"] == 0, "the fixture is inside a window"

    since = datetime(2026, 8, 11, 9, 45, tzinfo=UTC)
    covered = watch.sweep(tmp_path, late, watch_all=False, last_runs=runs, since=since)
    assert _sources(covered) == {"region-salary", "sector-salary"}
    assert not covered["everything"], "no sweep instant lies between 09:45 and 10:30"

    # Twenty minutes after a tick that looked, outside every window and with no
    # sweep instant between: nothing is due, and no publisher is asked.
    soon = datetime(2026, 8, 11, 10, 50, tzinfo=UTC)
    quiet = watch.sweep(tmp_path, soon, watch_all=False, last_runs=runs, since=late)
    assert quiet["probed"] == 0

    # Five hours of silence: a sweep instant passed, so every upstream is due.
    everything = sum(len(releases) for releases in WATCHED.values())
    silent = watch.sweep(
        tmp_path,
        datetime(2026, 8, 11, 15, 30, tzinfo=UTC),
        watch_all=False,
        last_runs=runs,
        since=late,
    )
    assert silent["probed"] == everything


def test_the_last_tick_that_looked_is_the_one_that_finished() -> None:
    """A tick still running or cancelled read nothing a later one can lean on."""
    ticks = [
        {"conclusion": None, "created_at": "2026-12-20T07:00:00Z"},
        {"conclusion": "cancelled", "created_at": "2026-12-20T03:10:00Z"},
        {"conclusion": "failure", "created_at": "2026-12-19T23:58:00Z"},
        {"conclusion": "success", "created_at": "2026-12-19T20:28:00Z"},
    ]
    assert watch.previous_tick(ticks) == datetime(2026, 12, 19, 23, 58, tzinfo=UTC)
    assert watch.previous_tick(ticks[:2]) == watch.EPOCH
    assert watch.previous_tick([]) == watch.EPOCH


def test_a_first_tick_with_no_history_probes_everything(monkeypatch, tmp_path, capsys) -> None:
    """`--ticks` with nothing finished in it means nothing has looked, not "now only"."""
    monkeypatch.setattr(watch, "marker_of", _markers(PUBLISHED))
    (tmp_path / "ticks.json").write_text("[]", "utf-8")
    assert watch.main(["--repo", str(tmp_path), "--ticks", str(tmp_path / "ticks.json")]) == 0
    printed = json.loads(capsys.readouterr().out)
    assert printed["probed"] == sum(len(releases) for releases in WATCHED.values())


def test_a_failed_probe_is_reported_and_the_others_still_dispatch(monkeypatch, tmp_path) -> None:
    """An outage at one publisher must not hold the release another one just made.

    A probe that fails is not "nothing new" — the distinction is the reason
    `ProbeError` exists — so it is named and the tick exits non-zero. What it
    may not do is stop the arms that did get an answer.
    """
    first = True

    def _flaky(release):
        nonlocal first
        if first:
            first = False
            raise watch.ProbeError(f"{release.label}: connection reset")
        return PUBLISHED

    monkeypatch.setattr(watch, "marker_of", _flaky)
    result = watch.sweep(
        tmp_path,
        IN_WINDOW,
        watch_all=False,
        last_runs=_ran_at("2026-08-01T00:00:00Z"),
    )
    assert len(result["failed"]) == 1
    assert _sources(result), "one failed probe silenced every arm in the window"


def test_the_tick_fails_when_a_probe_s_premise_does(monkeypatch, tmp_path) -> None:
    """A 404 or a missing marker: the watcher has stopped seeing that arm at all.

    `--all` rather than a frozen clock: the exit code is what is under test,
    and the wide sweep probes regardless of what hour the suite runs at.
    """

    def _broken(release):
        raise watch.ProbeError(f"{release.label}: HTTP Error 404")

    monkeypatch.setattr(watch, "marker_of", _broken)
    cadence = tmp_path / "cadence.json"
    cadence.write_text(json.dumps(_manifest_cadence()), "utf-8")
    assert watch.main(["--repo", str(tmp_path), "--all", "--cadence", str(cadence)]) == 1


MANIFEST = Path(__file__).resolve().parents[2] / "site" / "src" / "lib" / "payloads.js"


def _manifest_cadence() -> dict[str, int]:
    """`payload-cadence.mjs`'s table, read the way the contract tests read the manifest."""
    src = MANIFEST.read_text("utf-8")
    pairs = re.findall(r'file:\s*"([a-z_0-9]+)"[\s\S]*?cadenceDays:\s*(\d+)', src)
    assert len(pairs) == len(re.findall(r'file:\s*"', src)), "a payload with no cadenceDays"
    return {stem: int(days) for stem, days in pairs}


def _refusing(label_part: str):
    def _fake(release):
        if label_part in release.label:
            raise watch.ProbeError(f"{release.label}: HTTP Error 403", transient=True)
        return PUBLISHED

    return _fake


@pytest.mark.parametrize(
    ("refused", "with_cadence", "code"),
    [
        ("НСИ", True, 0),  # covered: the 92- and 99-day НСИ payloads go stale and fire
        ("earn_ses_monthly", True, 1),  # not covered: a 1462-day cadence fires years late
        ("НСИ", False, 1),  # no table, no backstop known: red, as before
    ],
)
def test_a_refused_probe_is_a_warning_only_where_freshness_covers_it(
    monkeypatch, tmp_path, capsys, refused: str, with_cadence: bool, code: int
) -> None:
    """2026-11-18: НСИ sent one runner 403 for all seven files and the tick went red.

    Nine of a hundred ticks were red that way, every one an upstream that
    answered again, while a refusal that lasts is reported anyway: the arm
    publishes nothing, `as_of` freezes, and freshness-check fires a cadence on.
    """
    monkeypatch.setattr(watch, "marker_of", _refusing(refused))
    args = ["--repo", str(tmp_path), "--all", "--last-run", str(tmp_path / "runs.json")]
    (tmp_path / "runs.json").write_text(json.dumps(_ran_at("2026-08-01T00:00:00Z")), "utf-8")
    if with_cadence:
        (tmp_path / "cadence.json").write_text(json.dumps(_manifest_cadence()), "utf-8")
        args += ["--cadence", str(tmp_path / "cadence.json")]
    assert watch.main(args, now=IN_WINDOW) == code
    printed = json.loads(capsys.readouterr().out)
    assert _sources(printed), "a refused probe held back the arms that answered"


def test_one_publisher_is_never_asked_twice_inside_the_gap(monkeypatch) -> None:
    """НСИ's seven files went out 0.4 s apart, and 12 of December's 39 sweeps were refused."""
    clock = [1000.0]
    slept: list[float] = []

    def _sleep(seconds: float) -> None:
        slept.append(seconds)
        clock[0] += seconds

    monkeypatch.setattr(watch, "_asked", {})
    monkeypatch.setattr(watch.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(watch.time, "sleep", _sleep)

    watch._pace("www.nsi.bg")
    assert slept == [], "the first request to a host waited for nothing"
    clock[0] += 0.4
    watch._pace("www.nsi.bg")
    assert slept == [pytest.approx(watch.HOST_GAP - 0.4)]
    watch._pace("ec.europa.eu")
    assert len(slept) == 1, "one publisher's pace held up another's"
    clock[0] += watch.HOST_GAP
    watch._pace("www.nsi.bg")
    assert len(slept) == 1, "a host last asked a full gap ago was made to wait again"


def _status(code: int, retry_after: str | None = None) -> urllib.error.HTTPError:
    headers = Message()
    if retry_after is not None:
        headers["Retry-After"] = retry_after
    return urllib.error.HTTPError("u", code, "refused", headers, io.BytesIO())


@pytest.mark.parametrize(
    ("err", "seconds"),
    [
        (_status(429, "17"), 17.0),
        (_status(503, "Sun, 20 Dec 2026 07:00:12 GMT"), 12.0),
        (_status(429, "3600"), watch.RETRY_AFTER_MAX),  # a tick has ten minutes
        (_status(429, "0"), watch.RETRY_WAIT),
        (_status(429, "Sun, 20 Dec 2026 06:00:00 GMT"), watch.RETRY_WAIT),  # already past
        (_status(429, "soon"), watch.RETRY_WAIT),
        (_status(429), watch.RETRY_WAIT),
        (TimeoutError("timed out"), watch.RETRY_WAIT),
    ],
)
def test_a_host_that_says_when_to_come_back_is_given_that_long(monkeypatch, err, seconds) -> None:
    """The retry waited a fixed three seconds whatever `Retry-After` said."""
    now = datetime(2026, 12, 20, 7, 0, 0, tzinfo=UTC)
    assert watch.retry_wait(err, now) == pytest.approx(seconds)

    slept: list[float] = []
    monkeypatch.setattr(watch.time, "sleep", slept.append)
    monkeypatch.setattr(watch, "_fetch_marker", lambda _release: (_ for _ in ()).throw(err))
    monkeypatch.setattr(watch, "retry_wait", lambda _err, _now: seconds)
    with pytest.raises(watch.ProbeError):
        watch.marker_of(WATCHED["hicp"][0])
    assert slept == [seconds], "the probe did not wait what `retry_wait` told it to"


def test_a_host_that_refused_twice_is_not_asked_again_that_tick(monkeypatch, tmp_path) -> None:
    """НСИ refuse a runner, not a file: seven retries and seven waits buy the same answer.

    The files that were not asked are still reported, never read as unchanged.
    """
    asked: list[str] = []

    def _refuses_nsi(release):
        asked.append(release.label)
        if "НСИ" in release.label:
            raise watch.ProbeError(f"{release.label}: HTTP Error 429", transient=True)
        return PUBLISHED

    monkeypatch.setattr(watch, "marker_of", _refuses_nsi)
    result = watch.sweep(
        tmp_path,
        IN_WINDOW,
        watch_all=True,
        last_runs=_ran_at("2026-08-11T09:00:00Z"),
        cadence=_manifest_cadence(),
    )
    nsi = [r.label for releases in WATCHED.values() for r in releases if "НСИ" in r.label]
    assert len([label for label in asked if "НСИ" in label]) == watch.HOST_REFUSALS
    assert sorted(result["refused"]) == sorted(nsi)
    assert len(asked) == result["probed"]


def test_an_arm_refused_inside_its_own_window_is_started_unseen(monkeypatch, tmp_path) -> None:
    """НСИ refused the three housing probes on four ticks running with Q3 due, 19-20 December.

    The ticks were green and nothing ran. The connector asks with its own
    client and may get through, and a run that finds nothing new opens nothing.
    """
    monkeypatch.setattr(watch, "marker_of", _refusing("НСИ"))
    now = datetime(2026, 12, 19, 15, 7, tzinfo=UTC)
    runs = _ran_at("2026-12-19T15:00:00Z") | {
        "nsi-housing": _runs(("success", "2026-09-29T18:07:00Z")),
        "region-salary": _runs(("success", "2026-11-21T19:44:00Z")),
    }

    def _blind(history, at=now):
        result = watch.sweep(tmp_path, at, True, history, _manifest_cadence())
        return {
            entry["source"]: entry["detected"]
            for entry in result["refresh"]
            if "refused" in entry["detected"]
        }

    told = _blind(runs)
    assert set(told) == {"nsi-housing"}, "the wage arm's window is November's, not this one"
    assert told["nsi-housing"].startswith("НСИ HPI_1.3.xlsx")

    # Once it has run it is not started again on every refused tick after.
    ran = runs | {"nsi-housing": _runs((None, "2026-12-19T15:08:00Z"))}
    assert _blind(ran, datetime(2026, 12, 19, 20, 28, tzinfo=UTC)) == {}
    # The next morning's band has opened since: one more look, after it closes.
    assert set(_blind(ran, datetime(2026, 12, 20, 11, 30, tzinfo=UTC))) == {"nsi-housing"}
    # Inside the band, twenty minutes after a run: every refused tick of a
    # morning would otherwise start the arm again.
    early = runs | {"nsi-housing": _runs(("success", "2026-12-21T07:10:00Z"))}
    assert _blind(early, datetime(2026, 12, 21, 7, 30, tzinfo=UTC)) == {}
    assert set(_blind(early, datetime(2026, 12, 21, 13, 10, tzinfo=UTC))) == {"nsi-housing"}
    # No window open since the arm last ran: a refusal is only a refusal. And
    # a hand run with no run history has nothing to space the dispatches by.
    after = runs | {"nsi-housing": _runs(("success", "2026-12-29T20:00:00Z"))}
    assert _blind(after, datetime(2026, 12, 30, 15, 7, tzinfo=UTC)) == {}
    by_hand = watch.sweep(tmp_path, now, True, None, _manifest_cadence())
    assert not any("refused" in entry["detected"] for entry in by_hand["refresh"])


def test_freshness_reports_every_arm_s_outage_within_a_quarter_but_ses() -> None:
    """Which arms a refused probe may downgrade, against the manifest as it stands.

    If НСИ refused runners for a month, `region_salary` and `sector_salary`
    (92 days) and `nsi_housing` (99) stop advancing, and a refusal spanning the
    next upload fires the Monday after each is a week past its cadence — within a
    fortnight of the release it cost. `salary_dist` is the one that would not: 1462 days.
    A new arm landing in this set is a decision, not a fixture to update.
    """
    cadence = _manifest_cadence()
    unbacked = {source for source in WATCHED if not watch.backed(source, cadence)}
    assert unbacked == {"salary-dist"}, (
        f"freshness-check does not report an outage of {sorted(unbacked)} within "
        f"{watch.BACKSTOP_DAYS} days, so a refused probe there must stay red."
    )
    for source in ("region-salary", "sector-salary", "nsi-housing"):
        assert watch.backed(source, cadence), f"{source}: a month of НСИ refusing runners"


@pytest.mark.parametrize(
    ("err", "transient"),
    [
        (urllib.error.HTTPError("u", 403, "Forbidden", Message(), io.BytesIO()), True),
        (urllib.error.HTTPError("u", 429, "Too Many", Message(), io.BytesIO()), True),
        (urllib.error.HTTPError("u", 500, "Internal", Message(), io.BytesIO()), True),
        (urllib.error.HTTPError("u", 504, "Gateway", Message(), io.BytesIO()), True),
        (TimeoutError("The read operation timed out"), True),
        (urllib.error.URLError(ConnectionRefusedError(111, "refused")), True),
        (http.client.IncompleteRead(b""), True),
        (urllib.error.HTTPError("u", 404, "Not Found", Message(), io.BytesIO()), False),
        (urllib.error.HTTPError("u", 410, "Gone", Message(), io.BytesIO()), False),
        (watch.ProbeError("x: the response carries no Last-Modified header"), False),
        (ValueError("Expecting value: line 1 column 1"), False),
    ],
)
def test_only_an_upstream_that_may_answer_later_is_transient(monkeypatch, err, transient) -> None:
    """What the ЕЦБ and НСИ actually returned on the red ticks, against what a moved file returns."""

    def _raise(_release):
        raise err

    monkeypatch.setattr(watch, "_fetch_marker", _raise)
    monkeypatch.setattr(watch, "RETRY_WAIT", 0)
    with pytest.raises(watch.ProbeError) as caught:
        watch.marker_of(WATCHED["hicp"][0])
    assert caught.value.transient is transient


@pytest.mark.parametrize("source", sorted(WATCHED))
def test_every_watched_arm_answers_a_marker_the_probe_can_read(source: str) -> None:
    """A marker kind `_fetch_marker` does not know raises rather than returning None."""
    for release in WATCHED[source]:
        assert release.marker in (watch.EUROSTAT_UPDATED, watch.HTTP_LAST_MODIFIED), (
            f"{release.label} is watched with marker {release.marker!r}, which "
            f"`watch.py` cannot read — every tick reports it as a failed probe."
        )
