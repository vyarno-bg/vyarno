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
from datetime import UTC, datetime, timedelta
from email.message import Message
from itertools import pairwise
from pathlib import Path

import pytest

from vyarno_pipeline import stamps, stuck, watch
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


def _ran_at(instant: str, stamp: datetime | None = None) -> dict[str, list[dict[str, str]]]:
    """A run history where every arm last ran at `instant`, on files stamped `stamp`.

    Without a stamp the runs left no record of what they read.
    """
    return {
        source: [{"conclusion": "success", "created_at": instant, **_read(source, stamp)}]
        for source in WATCHED
    }


def _read(source: str, stamp: datetime | None, **files: datetime) -> dict[str, str]:
    """The line a run of `source` prints, every file of it stamped `stamp` but those in `files`."""
    if stamp is None:
        return {}
    held = {
        release.names: next((at for part, at in files.items() if part in release.names), stamp)
        for release in WATCHED[source]
    }
    return {"read": f"2026-11-26T10:01:42.5Z {stamps.line(held)}"}


def test_a_marker_past_the_last_run_dispatches_that_arm(monkeypatch, tmp_path) -> None:
    monkeypatch.setattr(watch, "marker_of", _markers(PUBLISHED))
    result = watch.sweep(
        tmp_path,
        IN_WINDOW,
        watch_all=False,
        last_runs=_ran_at("2026-08-01T00:00:00Z"),
    )
    assert "region-salary" in _sources(result)
    assert result["failed"] == {}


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

    # Broken rather than unlucky: past the retries it is no longer started on
    # every tick, and `red_again` gives it one try a day.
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


# Three releases saved before they were served, as (served from, stamped), with
# what each file carried before. The 26 November rows are off the watcher's own
# logs, the other two are the publishers' calendars with that morning's habit.
OCTOBER = datetime(2026, 10, 26, 14, 7, tzinfo=UTC)
SAVED_FIRST = {
    "26 November": (
        "credit",
        {
            "BSI": ("2026-11-26T09:00", "2026-11-26T09:00"),
            "БНБ": ("2026-11-26T12:00", "2026-11-26T07:37"),
        },
        ("2026-11-25T22:41", "2026-11-26T09:59", "2026-11-26T16:31", "2026-11-26T22:32"),
        ("2026-11-26T09:59", "2026-11-26T16:31"),
    ),
    "30 December": (
        "credit",
        {
            "BSI": ("2026-12-30T09:00", "2026-12-30T09:00"),
            "БНБ": ("2026-12-30T12:00", "2026-12-30T07:37"),
        },
        ("2026-12-29T19:40", "2026-12-30T09:25", "2026-12-30T12:35", "2026-12-30T19:40"),
        ("2026-12-30T09:25", "2026-12-30T12:35"),
    ),
    # Saved on a Friday, out on the Monday, and read blind on the Saturday.
    "15 February": (
        "region-salary",
        {"НСИ": ("2027-02-15T09:00", "2027-02-12T09:44")},
        ("2027-02-13T12:36", "2027-02-14T12:35", "2027-02-15T09:20", "2027-02-15T19:40"),
        ("2027-02-15T09:20",),
    ),
}


@pytest.mark.parametrize("case", SAVED_FIRST)
def test_a_file_saved_before_it_is_served_is_read_once_it_is_served(
    monkeypatch, tmp_path, case: str
) -> None:
    """БНБ stamped 26 November's files at 07:37 UTC and served them from 12:00.

    refresh-credit ran at 09:59 for the ЕЦБ, read October's off БНБ, and every
    tick after held the file older than the run: six days without the figure,
    each of them green. What a run read is played here as the runs are: served
    at that minute, stamped by the publisher.
    """
    source, releases, looks, starts = SAVED_FIRST[case]
    at = [datetime.fromisoformat(look).replace(tzinfo=UTC) for look in looks]

    def _served(release, now: datetime) -> datetime:
        for part, (out, stamped) in releases.items():
            if part in release.label and now >= datetime.fromisoformat(out).replace(tzinfo=UTC):
                return datetime.fromisoformat(stamped).replace(tzinfo=UTC)
        return OCTOBER

    def _ran(now: datetime) -> dict[str, str]:
        read = {release.names: _served(release, now) for release in WATCHED[source]}
        run = {"conclusion": "success", "created_at": now.isoformat()}
        return {**run, "read": stamps.line(read)}

    runs = _ran_at(looks[0] + "Z", OCTOBER) | {source: [_ran(at[0])]}
    started = []
    for since, now in pairwise(at):
        monkeypatch.setattr(watch, "marker_of", lambda release, now=now: _served(release, now))
        if source in _sources(watch.sweep(tmp_path, now, False, runs, since)):
            started.append(now.strftime("%Y-%m-%dT%H:%M"))
            runs[source] = [_ran(now + timedelta(minutes=1)), *runs[source]]
    assert started == list(starts)


OLD, FRESH = datetime(2026, 11, 26, 7, 37, tzinfo=UTC), datetime(2026, 12, 30, 7, 37, tzinfo=UTC)
LOOK = datetime(2026, 12, 30, 12, 35, tzinfo=UTC)


@pytest.mark.parametrize(
    ("runs", "served", "found"),
    [
        ([("success", "09:25", OLD)], FRESH, watch.NEW),
        ([("success", "09:25", FRESH)], FRESH, watch.SAME),
        # Older than what was read: a withdrawn upload, or a second server.
        ([("success", "09:25", FRESH)], OLD, watch.UNSURE),
        # No record: only a stamp later than the run answers by itself.
        ([("success", "09:25", None)], FRESH, watch.UNSURE),
        ([("success", "05:00", None)], FRESH, watch.NEW),
        ([], OLD, watch.NEW),
        # A refresh by hand from a person's machine leaves no run here: the arm
        # goes once for nothing, and then says itself what it read.
        ([("success", "2026-12-10T03:26", OLD)], FRESH, watch.NEW),
        # Unlucky on it, so again; and broken on it, so not until it is another file.
        ([("failure", "09:25", FRESH), ("success", "03:00", OLD)], FRESH, watch.NEW),
        ([("failure", "09:25", FRESH)] * 4 + [("success", "03:00", OLD)], FRESH, watch.SAME),
        ([("failure", "09:25", OLD)] * 4 + [("success", "03:00", OLD)], FRESH, watch.NEW),
        ([("failure", "09:25", None)] * 4 + [("success", "03:00", OLD)], FRESH, watch.UNSURE),
        # Under way since ten minutes ago, and since an hour: that one has read.
        ([(None, "12:25", None), ("success", "03:00", OLD)], FRESH, watch.SAME),
        ([(None, "11:35", None), ("success", "03:00", OLD)], FRESH, watch.NEW),
        ([(None, "11:35", FRESH), ("success", "03:00", OLD)], FRESH, watch.SAME),
    ],
)
def test_a_release_is_new_by_the_stamp_the_arm_read(runs, served, found) -> None:
    release = next(r for r in WATCHED["credit"] if "s_ir_loan_oa_hh_bg" in r.label)
    history = [
        {
            "conclusion": conclusion,
            "created_at": at if "T" in at else f"2026-12-30T{at}:00Z",
            **({"read": stamps.line({release.names: stamp})} if stamp else {}),
        }
        for conclusion, at, stamp in runs
    ]
    assert watch.verdict(release, served, history, LOOK)[0] == found


def test_a_run_that_left_no_record_costs_one_run_and_never_the_release(
    monkeypatch, tmp_path
) -> None:
    """GitHub drop a log after ninety days, and a log can fail to download."""
    monkeypatch.setattr(watch, "marker_of", _markers(OLD))
    runs = _ran_at("2026-12-20T03:00:00Z")

    def _credit(now: datetime) -> list[dict[str, str]]:
        found = watch.sweep(tmp_path, now, True, runs)["refresh"]
        return [entry for entry in found if entry["source"] == "credit"]

    soon, later = (datetime(2026, 12, 20, hour, tzinfo=UTC) for hour in (8, 10))
    assert _credit(soon) == [], "started again inside the six hours a doubt waits"
    [entry] = _credit(later)
    assert "nothing says which version" in entry["detected"]
    runs["credit"].insert(0, {**runs["credit"][0], "created_at": "2026-12-20T10:01:00Z"})
    runs["credit"][0]["read"] = entry["read"]
    assert _credit(later + timedelta(days=9)) == [], "a run that says what it read was doubted"


def test_two_arms_that_read_one_file_each_answer_for_themselves(monkeypatch, tmp_path) -> None:
    """`credit` and `mortgage` read one БНБ workbook, and one of them ran too early."""
    shared = {r.names for r in WATCHED["credit"]} & {r.names for r in WATCHED["mortgage"]}
    assert any("s_ir_loan_oa_hh_bg" in name for name in shared)
    monkeypatch.setattr(watch, "marker_of", lambda r: FRESH if "БНБ" in r.label else OLD)
    runs = _ran_at("2026-12-30T12:20:00Z", OLD)
    runs["credit"][0] |= _read("credit", OLD, s_ir=FRESH)
    assert _sources(watch.sweep(tmp_path, LOOK, True, runs)) == {"mortgage"}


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


def test_an_arm_red_for_a_day_that_nobody_was_told_of_is_told_by_the_watcher() -> None:
    """refresh-credit, 27-28 October 2026: four red runs, then 40 hours of nothing.

    A run that fails says so itself. One GitHub never gave a machine to, or
    whose last job died, leaves only its red, and a day of that is enough.
    """
    runs = _runs(
        *[(run["conclusion"], run["created_at"]) for run in CREDIT_OCTOBER],
        error='step "Run pipeline" / ERROR: ECB fetch failed: 504\n and no more',
        html_url="https://github.com/o/r/actions/runs/1",
    )
    healthy = _ran_at("2026-10-21T13:00:00Z")["hicp"]
    evening = datetime(2026, 10, 28, 9, 45, tzinfo=UTC)
    assert watch.arm_alarms({"credit": runs, "hicp": healthy}, evening) == {}
    night = datetime(2026, 10, 28, 15, 45, tzinfo=UTC)
    told = watch.arm_alarms({"credit": runs, "hicp": healthy}, night)
    assert set(told) == {"credit"}
    assert told["credit"].why == "red"
    assert told["credit"].since == datetime(2026, 10, 27, 15, 31, tzinfo=UTC)
    assert told["credit"].said.endswith("ECB fetch failed: 504 and no more")
    assert told["credit"].url.endswith("actions/runs/1")

    # A fifth attempt in flight does not make four failures not have happened.
    retrying = [{"conclusion": None, "created_at": "2026-10-28T15:39:00Z"}, *runs]
    assert set(watch.arm_alarms({"credit": retrying}, night)) == {"credit"}
    green = _runs(("success", "2026-10-28T15:00:00Z"))
    assert watch.arm_alarms({"credit": [*green, *runs]}, night) == {}


def test_an_arm_with_no_green_run_inside_its_backstop_s_gap_is_an_alarm() -> None:
    """A disabled workflow or a cron that stopped firing leaves no red run to count."""
    healthy = {"mortgage": _runs(("success", "2026-12-10T03:09:00Z"))}
    assert watch.arm_alarms(healthy, datetime(2026, 12, 20, 7, 0, tzinfo=UTC)) == {}
    # The 9th of January comes and goes, GitHub's worst lateness with it.
    overdue = watch.arm_alarms(healthy, datetime(2027, 1, 13, 4, 0, tzinfo=UTC))["mortgage"]
    assert (overdue.why, overdue.since) == (
        "overdue",
        datetime(2026, 12, 10, 3, 9, tzinfo=UTC),
    )
    # A quarterly arm is held to a quarter, not to a month.
    quarterly = {"region-salary": _runs(("success", "2026-08-22T07:07:00Z"))}
    assert watch.arm_alarms(quarterly, datetime(2026, 11, 18, 7, 0, tzinfo=UTC)) == {}
    assert watch.arm_alarms(quarterly, datetime(2026, 11, 28, 7, 0, tzinfo=UTC))


def _look(monkeypatch, tmp_path, runs, now: datetime, *flags: str, **said) -> tuple[int, list]:
    """One hand tick over `runs`: its exit code, and what it had to say on GitHub."""
    told: list[tuple[dict, dict]] = []
    (tmp_path / "runs.json").write_text(json.dumps(runs), "utf-8")
    args = ["--repo", str(tmp_path), "--all", "--dispatch", *flags]
    code = watch.main(
        [*args, "--last-run", str(tmp_path / "runs.json")],
        now=now,
        start=lambda source, _detected: said.setdefault("started", []).append(source),
        settle=lambda found, ended, _at: told.append((found, ended)),
    )
    return code, told


def test_an_arm_that_needs_a_person_is_told_and_the_tick_is_green(monkeypatch, tmp_path) -> None:
    """A red tick says the watcher could not work. Failing it over an arm mailed the owner
    once a tick about one file, and never said which figure in words of its own."""
    monkeypatch.setattr(watch, "marker_of", _markers(datetime(2026, 10, 27, 8, 0, tzinfo=UTC)))
    runs = _ran_at("2026-10-20T00:00:00Z") | {"credit": CREDIT_OCTOBER}
    started: list[str] = []
    now = datetime(2026, 10, 28, 15, 45, tzinfo=UTC)
    code, [(found, ended)] = _look(monkeypatch, tmp_path, runs, now, started=started)
    assert code == 0
    assert {source: what.why for source, what in found.items()} == {"credit": "red"}
    assert "hicp" in started, "an alarm held back an arm whose upstream had moved"
    assert ended["hicp"] >= stuck.BY_A_RUN | {"moved"}
    assert ended["credit"] == {"moved"}, "a red arm's issue was closed because its file answers"

    # A run under way may be about to open the issue this answer would close.
    runs["hicp"] = [{"conclusion": None, "created_at": now.isoformat()}, *runs["hicp"]]
    _, [(_, ended)] = _look(monkeypatch, tmp_path, runs, now)
    assert ended["hicp"] == {"moved"}


def test_an_issue_github_would_not_take_fails_the_tick(monkeypatch, tmp_path) -> None:
    """Nothing else is left to tell anybody, and GitHub mail a scheduled tick that is red."""
    monkeypatch.setattr(watch, "marker_of", _markers(PUBLISHED))

    def _refuse(*_args) -> None:
        raise urllib.error.URLError("503")

    (tmp_path / "runs.json").write_text(json.dumps({"credit": CREDIT_OCTOBER}), "utf-8")
    args = ["--repo", str(tmp_path), "--dispatch", "--last-run", str(tmp_path / "runs.json")]
    now = datetime(2026, 10, 28, 15, 45, tzinfo=UTC)
    assert watch.main(args, now=now, start=lambda *_: None, settle=_refuse) == 1


def test_a_red_arm_is_tried_once_a_day_and_at_once_after_a_merge(monkeypatch, tmp_path) -> None:
    """25 December 2026: refresh-hicp red for 64 hours over a link that opened again at once.

    Its files had not moved, so no marker would start it, and what mends the
    other kind of red is a merge.
    """
    monkeypatch.setattr(watch, "marker_of", _markers(datetime(2026, 12, 17, 10, 0, tzinfo=UTC)))
    stamp = datetime(2026, 12, 17, 10, 0, tzinfo=UTC)
    runs = _ran_at("2026-12-20T00:00:00Z", stamp)
    red = {"conclusion": "failure", "created_at": "2026-12-25T13:26:00Z"}
    runs["hicp"] = [red | _read("hicp", stamp), *runs["hicp"]]

    def _started(at: str, mended: bool = False) -> set[str]:
        now = datetime.fromisoformat(at)
        since = now - timedelta(minutes=5)
        return _sources(watch.sweep(tmp_path, now, False, runs, since, mended=mended))

    assert _started("2026-12-25T19:30:00+00:00") == set()
    assert _started("2026-12-25T19:30:00+00:00", mended=True) == {"hicp"}
    assert _started("2026-12-26T13:30:00+00:00") == {"hicp"}
    # Whatever the arm was last tried for, the next try is a day after it.
    silent = {"conclusion": "success", "created_at": "2026-12-26T13:31:00Z", "unanswered": True}
    runs["hicp"] = [silent, *runs["hicp"]]
    assert _started("2026-12-26T14:00:00+00:00") == set()
    runs["hicp"] = runs["hicp"][2:]
    assert _started("2026-12-27T13:30:00+00:00", mended=True) == set(), "a green arm was restarted"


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
        tmp_path, IN_WINDOW, watch_all=False, last_runs={"hicp": _ran_at("2026-08-01")["hicp"]}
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
    clock at the moment it ran. НСИ's wage window on 2026-08-11 is 06:00-14:00
    UTC: a tick at 14:30 whose predecessor ran at 13:45 is the only thing that
    will ever look at the last quarter-hour of that day.
    """
    monkeypatch.setattr(watch, "marker_of", _markers(PUBLISHED))
    runs = _ran_at("2026-08-01T00:00:00Z")
    late = datetime(2026, 8, 11, 14, 30, tzinfo=UTC)
    by_the_clock = watch.sweep(tmp_path, late, watch_all=False, last_runs=runs)
    assert by_the_clock["probed"] == 0, "the fixture is inside a window"

    since = datetime(2026, 8, 11, 13, 45, tzinfo=UTC)
    covered = watch.sweep(tmp_path, late, watch_all=False, last_runs=runs, since=since)
    assert _sources(covered) == {"region-salary", "sector-salary"}
    assert not covered["everything"], "no sweep instant lies between 13:45 and 14:30"

    # Twenty minutes after a tick that looked, outside every window and with no
    # sweep instant between: nothing is due, and no publisher is asked.
    soon = datetime(2026, 8, 11, 14, 50, tzinfo=UTC)
    quiet = watch.sweep(tmp_path, soon, watch_all=False, last_runs=runs, since=late)
    assert quiet["probed"] == 0

    # Five hours of silence: a sweep instant passed, so every upstream is due.
    everything = sum(len(releases) for releases in WATCHED.values())
    silent = watch.sweep(
        tmp_path,
        datetime(2026, 8, 11, 19, 30, tzinfo=UTC),
        watch_all=False,
        last_runs=runs,
        since=late,
    )
    assert silent["probed"] == everything


def test_the_last_tick_that_looked_is_the_one_that_finished_or_is_waiting() -> None:
    """A tick that was cancelled, or a hand run still going, is nothing to lean on.

    A scheduled one still going has looked and is waiting for a window. Read as
    nothing, it would turn every tick beside it into a full sweep.
    """
    waiting = {"conclusion": None, "created_at": "2026-12-20T07:00:00Z", "event": "schedule"}
    ticks = [
        {**waiting, "event": "workflow_dispatch"},
        {"conclusion": "cancelled", "created_at": "2026-12-20T03:10:00Z"},
        {"conclusion": "failure", "created_at": "2026-12-19T23:58:00Z"},
        {"conclusion": "success", "created_at": "2026-12-19T20:28:00Z"},
    ]
    assert watch.previous_tick(ticks) == datetime(2026, 12, 19, 23, 58, tzinfo=UTC)
    assert watch.previous_tick([waiting, *ticks]) == datetime(2026, 12, 20, 7, 0, tzinfo=UTC)
    assert watch.previous_tick(ticks[:2]) == watch.EPOCH
    assert watch.previous_tick([]) == watch.EPOCH


def _tick(
    monkeypatch,
    tmp_path,
    at: str,
    publishes,
    down=(),
    before=(),
    unstarted=0,
    said=None,
    leave=lambda _now: False,
):
    """One scheduled tick as `watch.yml` runs it: its exit code, its looks, what it started.

    `publishes` is when each upstream moves, by a part of its label; every other
    one last moved three weeks before. `down` answers nothing until the instant
    given, and GitHub refuse the first `unstarted` starts. `said` collects what
    each look would write on GitHub.
    """
    said = [] if said is None else said
    clock = [datetime.fromisoformat(at)]
    ago = {days: clock[0] - timedelta(days=days) for days in (1, 21)}
    looks, started, refused = [clock[0]], [], []

    def _marker(release):
        for part, until in dict(down).items():
            if part in release.label and clock[0] < datetime.fromisoformat(until):
                raise watch.ProbeError(f"{release.label}: HTTP Error 503", transient=True)
        moves = [datetime.fromisoformat(v) for k, v in publishes.items() if k in release.label]
        return next((m for m in moves if m <= clock[0]), ago[21])

    def _start(source: str, _detected: str) -> None:
        if len(refused) < unstarted:
            refused.append(source)
            raise urllib.error.URLError("503")
        started.append((clock[0], source))

    def _wait(moment: datetime) -> datetime:
        assert moment > clock[0], "waited for an instant already gone"
        clock[0] = moment
        looks.append(moment)
        return moment

    monkeypatch.setattr(watch, "marker_of", _marker)
    slept = (clock[0] - timedelta(hours=2)).isoformat()
    earlier = {"conclusion": "success", "created_at": slept, "event": "schedule"}
    for name, value in {
        "ticks": [*before, earlier],
        "runs": _ran_at(ago[1].isoformat(), ago[21]),
    }.items():
        (tmp_path / f"{name}.json").write_text(json.dumps(value), "utf-8")
    code = watch.main(
        [
            *("--repo", str(tmp_path), "--ticks", str(tmp_path / "ticks.json")),
            *("--last-run", str(tmp_path / "runs.json"), "--dispatch", "--stay"),
        ],
        now=clock[0],
        start=_start,
        wait=_wait,
        settle=lambda found, ended, at: said.append((at, found, ended)),
        leave=leave,
    )
    return code, looks, started


# 17 December 2026, 11:00 in Brussels: November's prices and the PPP round.
ELEVEN = "2026-12-17T10:00:00+00:00"
FULL_HICP = {"prc_hicp_minr": ELEVEN, "tec00": ELEVEN}


def test_a_tick_that_lands_before_a_release_waits_and_reads_it(monkeypatch, tmp_path) -> None:
    """The next tick may be ten hours away; this one is already here.

    Inside twenty minutes of the release, once per arm, and gone by the time
    the window closes at 11:45 in Brussels.
    """
    for at in ("2026-12-17T05:30:00+00:00", "2026-12-17T07:12:00+00:00"):
        code, looks, started = _tick(monkeypatch, tmp_path, at, FULL_HICP)
        assert code == 0
        assert sorted(source for _, source in started) == ["eu-compare", "hicp"]
        late = {when - datetime.fromisoformat(ELEVEN) for when, _ in started}
        assert late and all(timedelta(0) <= lag <= watch.STAY_EVERY for lag in late)
        assert all(b - a == watch.STAY_EVERY for a, b in pairwise(looks))
        assert looks[-1] <= datetime(2026, 12, 17, 10, 45, tzinfo=UTC)


def test_a_tick_waits_for_the_last_window_of_the_morning(monkeypatch, tmp_path) -> None:
    """1 December: ЕЦБ's closes at 10:45 in Frankfurt, and the flash is out at 11:00."""
    flash = {"prc_hicp_minr — rate": "2026-12-01T10:00:00+00:00"}
    _, _, started = _tick(monkeypatch, tmp_path, "2026-12-01T06:50:00+00:00", flash)
    assert started == [(datetime(2026, 12, 1, 10, 10, tzinfo=UTC), "hicp")]


def test_an_arm_github_refused_to_start_is_started_at_the_next_look(monkeypatch, tmp_path) -> None:
    """And where there is no next look the tick is red: the release is still unread."""
    at, flash = "2026-12-01T06:50:00+00:00", {"prc_hicp_minr — rate": "2026-12-01T10:00:00+00:00"}
    code, _, started = _tick(monkeypatch, tmp_path, at, flash, unstarted=1)
    assert (code, started) == (0, [(datetime(2026, 12, 1, 10, 30, tzinfo=UTC), "hicp")])
    assert _tick(monkeypatch, tmp_path, at, flash, unstarted=99)[::2] == (1, [])


def test_a_tick_waits_for_nothing_it_has_seen_and_for_no_night_batch(monkeypatch, tmp_path) -> None:
    """A runner asleep for a release that has come is asleep for nothing."""
    # Everything with a window that day is out: weights and unemployment too.
    out = {**FULL_HICP, "prc_hicp_iw": ELEVEN, "une_rt_m": "2026-12-02T10:00:00+00:00"}
    _, looks, _ = _tick(monkeypatch, tmp_path, "2026-12-17T09:50:00+00:00", out)
    assert looks[-1] == datetime(2026, 12, 17, 10, 10, tzinfo=UTC)

    # 21:00 in Brussels, two hours before the batch; and 05:50 in Sofia, over
    # three hours before the first window of the day.
    for at in ("2026-12-17T20:00:00+00:00", "2026-12-18T03:50:00+00:00"):
        _, looks, _ = _tick(monkeypatch, tmp_path, at, {})
        assert len(looks) == 1, f"the tick at {at} waited"


def test_a_tick_waits_on_the_day_that_is_named_and_not_through_the_week_before(
    monkeypatch, tmp_path
) -> None:
    """БНБ's window opens on the 24th, and their calendar says the 30th at 14:00."""
    served = {"prc_hicp_minr": ELEVEN, "НСИ H": "2026-12-22T13:43:00+00:00"}
    _, looks, _ = _tick(monkeypatch, tmp_path, "2026-12-28T08:10:00+00:00", served)
    assert len(looks) == 1, "a runner slept through a day nothing was due on"

    out = {"ЕЦБ BSI": "2026-12-30T09:00:00+00:00", "БНБ": "2026-12-30T12:00:00+00:00"}
    _, looks, started = _tick(monkeypatch, tmp_path, "2026-12-30T08:10:00+00:00", served | out)
    assert [(at, source) for at, source in started if source in ("credit", "mortgage")] == [
        (datetime(2026, 12, 30, 9, 10, tzinfo=UTC), "credit"),
        (datetime(2026, 12, 30, 12, 10, tzinfo=UTC), "credit"),
        (datetime(2026, 12, 30, 12, 10, tzinfo=UTC), "mortgage"),
    ]
    assert looks[-1] == datetime(2026, 12, 30, 12, 10, tzinfo=UTC)


def test_a_tick_leaves_to_the_one_that_came_after_it(monkeypatch, tmp_path) -> None:
    """Two hours apart, three ticks of one morning would each ask everything.

    The later one stays: its list of what each arm last did is two hours fresher.
    """
    came = datetime(2026, 12, 17, 7, 25, tzinfo=UTC)
    _, looks, _ = _tick(
        monkeypatch,
        tmp_path,
        "2026-12-17T05:23:00+00:00",
        FULL_HICP,
        leave=lambda now: now >= came + watch.SETTLED,
    )
    assert looks[-1] - (came + watch.SETTLED) < watch.STAY_EVERY, "it looked on beside the other"


NOON = datetime(2026, 12, 30, 12, 0, tzinfo=UTC)


@pytest.mark.parametrize(
    ("run", "leaves"),
    [
        ({}, True),
        # Started by `wake.yml`, which waits; by a person or a merge, which do not.
        ({"event": "workflow_dispatch", "actor": {"login": "github-actions[bot]"}}, True),
        ({"event": "workflow_dispatch"}, False),
        ({"event": "push"}, False),
        # Itself, one before it, one over, and one that may be over in a minute.
        ({"id": 7}, False),
        ({"id": 6}, False),
        ({"status": "completed"}, False),
        ({"run_started_at": "2026-12-30T11:54:00Z"}, False),
    ],
    ids=str,
)
def test_only_a_later_tick_that_is_waiting_relieves_this_one(monkeypatch, run, leaves) -> None:
    """Leaving to one that ends at once is a morning with nobody in it."""
    later = {
        "id": 8,
        "event": "schedule",
        "status": "in_progress",
        "actor": {"login": "a-person"},
        "run_started_at": "2026-12-30T11:45:00Z",
    }
    monkeypatch.setenv("GITHUB_RUN_ID", "7")
    monkeypatch.setattr(stuck, "call", lambda *_: {"workflow_runs": [later | run]})
    assert watch._relieved(NOON) is leaves

    def _down(*_args):
        raise urllib.error.URLError("503")

    monkeypatch.setattr(stuck, "call", _down)
    assert watch._relieved(NOON) is False


def test_what_a_look_finds_is_said_as_it_ends_and_never_undoes_a_run_s_own_word(
    monkeypatch, tmp_path
) -> None:
    """A tick can wait five hours, and an arm it started can fail its gate in two minutes.

    So each look says what it found. Only the first may close what a run opened:
    this tick read the runs before the one that failed.
    """
    said: list = []
    at = "2026-12-17T07:12:00+00:00"
    _, looks, started = _tick(monkeypatch, tmp_path, at, FULL_HICP, said=said)
    assert [when for when, _, _ in said] == looks
    assert started
    assert said[0][2]["hicp"] >= stuck.BY_A_RUN
    for _, _, ended in said[1:]:
        assert all(whys == {"moved"} for whys in ended.values())
    assert any("hicp" in ended for _, _, ended in said[1:])


def test_a_publisher_back_while_a_tick_waits_is_read_within_the_hour(monkeypatch, tmp_path) -> None:
    """НСИ down at the first look, up at 09:30: the same tick starts the arm twice.

    Unseen at first, which is the run a refused probe has earned, and again once
    the files answer. Recorded as an ordinary run, the first would have been
    the clock, and the release behind the outage older than it.
    """
    code, _, started = _tick(
        monkeypatch,
        tmp_path,
        "2026-12-22T06:30:00+00:00",
        {"HPI": "2026-12-22T05:00:00+00:00", "HSI": "2026-12-22T05:00:00+00:00"},
        {"НСИ": "2026-12-22T09:30:00+00:00"},
    )
    housing = [when for when, source in started if source == "nsi-housing"]
    back = datetime(2026, 12, 22, 9, 30, tzinfo=UTC)
    assert code == 0
    assert len(housing) == 2
    assert back <= housing[1] <= back + watch.OWED_EVERY


def test_an_arm_github_would_not_start_fails_the_tick_and_not_the_others(
    monkeypatch, tmp_path
) -> None:
    refresh = [{"source": "credit", "detected": "x"}, {"source": "mortgage", "detected": "y"}]
    runs: dict[str, list] = {"mortgage": []}
    sent = []

    def _start(source: str, detected: str) -> None:
        if source == "credit":
            raise urllib.error.URLError("503")
        sent.append((source, detected))

    assert watch.start_arms(refresh, runs, IN_WINDOW, _start) == ["credit"]
    assert sent == [("mortgage", "y")]
    # Running, so the next look does not start it again; and credit is not.
    assert runs["mortgage"][0] == {"conclusion": None, "created_at": IN_WINDOW.isoformat()}
    assert "credit" not in runs


def test_an_arm_is_started_by_the_call_github_documents(monkeypatch) -> None:
    """Nothing but this reaches GitHub, and a wrong address is a 404 every tick."""
    for name, value in {
        "GITHUB_REPOSITORY": "vyarno-bg/vyarno",
        "GITHUB_REF_NAME": "main",
        "GH_TOKEN": "t",
    }.items():
        monkeypatch.setenv(name, value)
    monkeypatch.delenv("GITHUB_API_URL", raising=False)
    monkeypatch.setattr(watch.time, "sleep", lambda _s: None)
    calls = []

    def _open(request, timeout):
        calls.append(request)
        if len(calls) == 1:
            raise _status(502)
        return io.BytesIO()

    monkeypatch.setattr(watch.urllib.request, "urlopen", _open)
    watch.start_arm("hicp", "prc_hicp_minr published")
    assert len(calls) == 2, "a 502 was not asked again"
    assert calls[1].full_url == (
        "https://api.github.com/repos/vyarno-bg/vyarno/actions/workflows/refresh-hicp.yml/dispatches"
    )
    assert calls[1].get_method() == "POST"
    assert calls[1].get_header("Authorization") == "Bearer t"
    assert json.loads(calls[1].data) == {
        "ref": "main",
        "inputs": {"detected": "prc_hicp_minr published"},
    }


TUESDAY = datetime(2027, 1, 12, 9, 0, tzinfo=UTC)


@pytest.mark.parametrize(
    ("runs", "owed"),
    [
        (None, False),
        ([], True),
        (_runs(("success", "2027-01-11T08:00:00Z")), False),
        # The scheduled one ran late last week and this week's was dropped.
        (_runs(("success", "2027-01-04T10:00:00Z")), False),
        (_runs(("success", "2027-01-04T08:00:00Z")), True),
        # A red run held figures and found one that differs.
        (_runs(("failure", "2027-01-11T08:00:00Z")), False),
        # Nobody answered yesterday's, or an hour ago's: once a day until one does.
        (_runs(("success", "2027-01-11T08:00:00Z"), unanswered=True), True),
        (_runs(("success", "2027-01-12T08:00:00Z"), unanswered=True), False),
        (_runs((None, "2027-01-12T08:55:00Z")), False),
    ],
)
def test_an_audit_nobody_ran_is_started_by_the_watcher(runs, owed) -> None:
    """GitHub drop scheduled runs in silence, and this one is asked for weekly."""
    assert watch.audit_owed(runs, TUESDAY) is owed


def test_a_red_audit_is_an_alarm_until_a_green_one() -> None:
    """GitHub mail nobody about a red run another workflow started."""
    red = _runs((None, "2027-01-12T08:59:00Z"), ("failure", "2027-01-12T05:00:00Z"))
    red[1]["error"] = "hicp_headline.json value"
    alarm = watch.audit_alarm(red)
    assert alarm and alarm.source == stuck.AUDIT
    assert alarm.said == "hicp_headline.json value"
    assert watch.audit_alarm([*_runs(("success", "2027-01-19T05:00:00Z")), *red]) is None
    assert watch.audit_alarm(None) is None


def test_a_tick_starts_the_audit_it_owes_and_fails_where_it_cannot(monkeypatch, tmp_path) -> None:
    monkeypatch.setattr(watch, "marker_of", lambda release: TUESDAY - timedelta(days=9))
    started: list[int] = []
    said: list[tuple[set, frozenset | None]] = []

    def _refuse() -> None:
        raise urllib.error.URLError("503")

    def _run(audits, start_audit, *more: str) -> int:
        (tmp_path / "ticks.json").write_text(
            json.dumps(_runs(("success", "2027-01-12T08:40:00Z"))), "utf-8"
        )
        (tmp_path / "audits.json").write_text(json.dumps(audits), "utf-8")
        files = ("--ticks", str(tmp_path / "ticks.json"), "--audits", str(tmp_path / "audits.json"))
        return watch.main(
            ["--repo", str(tmp_path), *files, *more],
            now=TUESDAY,
            start=lambda *_: None,
            start_audit=start_audit,
            settle=lambda found, ended, _at: said.append((set(found), ended.get("audit"))),
        )

    assert _run([], lambda: started.append(1)) == 0 and started == [], "started by a dry run"
    assert _run([], lambda: started.append(1), "--dispatch") == 0 and started == [1]
    assert _run([], _refuse, "--dispatch") == 1
    # A red one is said, and closed by the green one after it.
    assert _run(_runs(("failure", "2027-01-12T08:00:00Z")), _refuse, "--dispatch") == 0
    assert said[-1] == ({"audit"}, None)
    assert _run(_runs(("success", "2027-01-12T08:00:00Z")), _refuse, "--dispatch") == 0
    assert said[-1] == (set(), {"audit"})


def test_github_gives_a_waiting_tick_the_time_it_takes() -> None:
    """A job killed at its timeout is a red run, for a tick that did its work."""
    workflow = (
        Path(__file__).resolve().parents[2] / ".github" / "workflows" / "watch.yml"
    ).read_text("utf-8")
    minutes = timedelta(minutes=int(re.search(r"timeout-minutes: (\d+)", workflow)[1]))
    assert watch.STAY_MAX + watch.STAY_EVERY <= minutes < timedelta(hours=6)
    # One tick waiting must not hold the next, or a hand run, in a queue.
    assert "concurrency:" not in workflow
    # What each trigger asks for: `stay` and `red_again` are nothing without it.
    assert '"$BY_HAND" == true ]]; then ARGS+=(--all)' in workflow
    assert '"$MENDED" == true ]]; then ARGS+=(--mended)' in workflow
    assert "else ARGS+=(--stay); fi" in workflow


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
    assert not set(result["failed"]) & set(result["answered"])
    assert _sources(result), "one failed probe silenced every arm in the window"


def test_a_file_that_moved_is_one_issue_and_never_a_red_tick(monkeypatch, tmp_path) -> None:
    """A 404 or a missing marker: the watcher has stopped seeing that arm at all.

    Every tick that probed it would fail, for days, and the owner learns to
    delete that mail unread. Its arm keeps running by hand and by its backstop.
    """

    def _broken(release):
        if release.label.startswith("НСИ HPI_1.3"):
            raise watch.ProbeError(f"{release.label}: HTTP Error 404")
        return PUBLISHED

    monkeypatch.setattr(watch, "marker_of", _broken)
    code, [(found, ended)] = _look(
        monkeypatch, tmp_path, _ran_at("2026-08-12T00:00:00Z"), IN_WINDOW
    )
    assert code == 0
    assert {source: what.why for source, what in found.items()} == {"nsi-housing": "moved"}
    assert "HTTP Error 404" in found["nsi-housing"].said
    assert "moved" not in ended["nsi-housing"] and "moved" in ended["region-salary"]


def test_a_look_that_did_not_ask_for_a_file_does_not_call_it_mended(monkeypatch, tmp_path) -> None:
    """30 December: БНБ's window is open, the ЕЦБ's file that moved is not due till 5 January.

    Counting what was asked for alone, the look at БНБ closed the issue and the
    next whole sweep opened it: four mails that day over one address.
    """
    due = datetime(2026, 12, 30, 11, 45, tzinfo=UTC)
    monkeypatch.setattr(watch, "marker_of", lambda _release: PUBLISHED)
    part = watch.sweep(tmp_path, due, False, _ran_at("2026-12-29T00:00:00Z"), due)
    assert 0 < part["probed"] < len(WATCHED["credit"])
    assert "credit" not in part["answered"]
    whole = watch.sweep(tmp_path, due, True, _ran_at("2026-12-29T00:00:00Z"), due)
    assert "credit" in whole["answered"]


def _refusing(label_part: str):
    def _fake(release):
        if label_part in release.label:
            raise watch.ProbeError(f"{release.label}: HTTP Error 403", transient=True)
        return PUBLISHED

    return _fake


@pytest.mark.parametrize("refused", ["НСИ", "ЕЦБ MIR", "earn_ses_monthly"])
def test_a_refused_probe_is_a_warning(monkeypatch, tmp_path, capsys, refused: str) -> None:
    """2026-11-18: НСИ sent one runner 403 for all seven files and the tick went red.

    Nine of a hundred ticks were red that way, every one an upstream that
    answered again. A refusal that lasts is the arm's own silence, below.
    """
    monkeypatch.setattr(watch, "marker_of", _refusing(refused))
    started: list[str] = []
    runs = _ran_at("2026-08-01T00:00:00Z")
    code, [(found, _)] = _look(monkeypatch, tmp_path, runs, IN_WINDOW, started=started)
    assert (code, found) == (0, {})
    assert started, "a refused probe held back the arms that answered"
    assert "::warning::" in capsys.readouterr().err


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
        result = watch.sweep(tmp_path, at, True, history)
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
    by_hand = watch.sweep(tmp_path, now, True, None)
    assert not any("refused" in entry["detected"] for entry in by_hand["refresh"])


# НСИ's outage of December 2026, played forward. The housing files are uploaded
# behind the 503 page, before the arm's last attempts at them: the marker is
# older than every one of those runs, and that is the case that lost a release.
OUTAGE_BEGAN = datetime(2026, 12, 19, 14, 0, tzinfo=UTC)
UPLOADED = datetime(2026, 12, 22, 9, 5, tzinfo=UTC)
# Hours between the ticks GitHub delivered from 17 to 22 December 2026.
TICK_GAPS = (4.7, 2.1, 7.4, 6.7, 4.9, 6.6, 0.9, 5.3, 10.0, 3.2, 2.5, 8.8)


def _play_outage(monkeypatch, tmp_path, back: datetime) -> tuple[list, list, list]:
    """Tick after tick to a fortnight past `back`: the ticks, the runs, the alarms."""
    december, november = datetime(2026, 12, 1, tzinfo=UTC), datetime(2026, 11, 12, tzinfo=UTC)
    runs = _ran_at("2026-12-19T12:00:00Z", december) | {
        source: _runs(("success", "2026-11-21T19:44:00Z"), **_read(source, november))
        for source in ("nsi-housing", "region-salary", "sector-salary")
    }
    at, ticks, started, raised = OUTAGE_BEGAN, [], [], []

    def _marker(release):
        if "НСИ" not in release.label:
            return december
        if at < back:
            raise watch.ProbeError(f"{release.label}: HTTP Error 503", transient=True)
        housing = "HPI" in release.label or "HSI" in release.label
        return UPLOADED if housing else november

    monkeypatch.setattr(watch, "marker_of", _marker)
    while at < back + timedelta(days=14):
        since, at = at, at + timedelta(hours=TICK_GAPS[len(ticks) % len(TICK_GAPS)])
        ticks.append(at)
        result = watch.sweep(tmp_path, at, False, runs, since)
        assert result["failed"] == {}, "an outage at the publisher was taken for a moved file"
        # The alarm reads the runs as they stood when the tick began, and only
        # НСИ's: no other arm's backstop fires in here to keep it green.
        housing = {"nsi-housing": runs["nsi-housing"]}
        raised += [(at, alarm) for alarm in watch.arm_alarms(housing, at).values()]
        for entry in result["refresh"]:
            started.append((at, entry["source"]))
            run = {"conclusion": "success", "created_at": at.isoformat(), "unanswered": at < back}
            run |= {} if at < back else {"read": entry["read"]}
            runs[entry["source"]] = [run, *runs[entry["source"]]]
    return ticks, started, raised


@pytest.mark.parametrize(
    "back",
    [
        datetime(2026, 12, 23, 6, 0, tzinfo=UTC),  # the morning after the upload
        datetime(2026, 12, 27, 23, 30, tzinfo=UTC),  # a Sunday night
        datetime(2026, 12, 28, 16, 0, tzinfo=UTC),  # an hour after the window closed
        datetime(2026, 12, 31, 22, 10, tzinfo=UTC),  # ten minutes into the new year
        datetime(2027, 1, 9, 3, 0, tzinfo=UTC),
        datetime(2027, 2, 2, 17, 0, tzinfo=UTC),
    ],
    ids=str,
)
def test_the_first_tick_after_an_outage_reads_the_release_behind_it(
    monkeypatch, tmp_path, back: datetime
) -> None:
    """Any day, any hour, window or not: one tick, one run, and the release is read."""
    ticks, started, _ = _play_outage(monkeypatch, tmp_path, back)
    first = next(tick for tick in ticks if tick >= back)
    housing = [at for at, source in started if source == "nsi-housing"]
    assert [at for at in housing if at >= back] == [first], (
        "the arm did not run once, on the first tick that got an answer"
    )
    # Six hours apart while a window was open, and not at all between the sales'
    # and the permits', or between the permits' two.
    asked = [at for at in housing if at < back]
    assert all(b - a >= watch.BLIND_EVERY for a, b in pairwise(asked))
    for shut, opens in (("2026-12-29T03:00", "2027-01-01"), ("2027-01-11T03:00", "2027-01-24")):
        idle = [at.isoformat() for at in asked if shut < at.isoformat() < opens]
        assert not idle, f"started blind with no window open: {idle}"


def test_a_backstop_lost_to_an_outage_is_run_again_whatever_the_markers_say(
    monkeypatch, tmp_path
) -> None:
    """The run reads more than the probes do, so no marker need have moved for it.

    29 December's backstop met НСИ down with the release read a week before.
    The tick is one no window and no sweep instant calls for, and the arm goes
    first thing it can: an hour after it last asked, once every file answers.
    """
    runs = {
        "nsi-housing": [
            {"conclusion": "success", "created_at": "2026-12-30T05:30:00Z", "unanswered": True},
            {"conclusion": "success", "created_at": "2026-12-23T09:00:00Z"},
        ]
    }

    def _at(hour: int, minute: int) -> dict[str, object]:
        now = datetime(2026, 12, 30, hour, minute, tzinfo=UTC)
        since = datetime(2026, 12, 30, 5, 45, tzinfo=UTC)
        return watch.sweep(tmp_path, now, False, runs, since)

    monkeypatch.setattr(watch, "marker_of", _markers(UPLOADED))
    assert _at(6, 20)["refresh"] == [], "started again fifty minutes after it was refused"
    due = _at(6, 50)
    assert not due["everything"]
    assert _sources(due) == {"nsi-housing"}
    assert "answers again" in due["refresh"][0]["detected"]

    # One file still refused, and another newer than anything the arm has read:
    # the run needs them all, so it would only meet the same refusal.
    monkeypatch.setattr(watch, "marker_of", _refusing("HPI_2.6"))
    runs["nsi-housing"][1]["created_at"] = "2026-08-01T00:00:00Z"
    assert _at(6, 50)["refresh"] == []


def test_an_outage_is_quiet_until_the_release_is_late(monkeypatch, tmp_path) -> None:
    """«Some action failed. Investigate and fix», for a site showing its own 503 page.

    НСИ's calendar names 23 December, and their day ends at 17:00 in Sofia.
    Before that nothing is late and there is nothing to do; from then on it
    stands, whatever else the arm's runs do, until they answer.
    """
    closes, back = datetime(2026, 12, 23, 15, 0, tzinfo=UTC), datetime(2027, 1, 13, tzinfo=UTC)
    _, _, quiet = _play_outage(monkeypatch, tmp_path, datetime(2026, 12, 23, 6, 0, tzinfo=UTC))
    assert quiet == [], "an outage that ended before the release reached a person"

    ticks, _, raised = _play_outage(monkeypatch, tmp_path, back)
    first = next(tick for tick in ticks if tick >= back)
    assert [at for at, _ in raised] == [tick for tick in ticks if closes <= tick <= first]
    assert {(alarm.why, alarm.since) for _, alarm in raised} == {("silent", ticks[0])}


@pytest.mark.parametrize("source", sorted(WATCHED))
def test_a_silence_that_lasts_is_told_in_every_arm(monkeypatch, tmp_path, source: str) -> None:
    """A refused probe is a warning because of this, in the four-yearly arm as in the monthly.

    Refused for good from the day after its last green run, each arm is an
    alarm no later than its next window's end, or its backstop's longest gap.
    """
    monkeypatch.setattr(watch, "marker_of", _refusing(""))
    began = datetime(2026, 12, 28, tzinfo=UTC)
    runs = {source: _runs(("success", "2026-12-27T09:00:00Z"))}
    at = began
    while not (told := watch.arm_alarms(runs, at)):
        since, at = at, at + timedelta(hours=8)
        assert at < began + timedelta(days=330), "nobody would ever hear of it"
        for entry in watch.sweep(tmp_path, at, False, runs, since)["refresh"]:
            if entry["source"] != source:
                continue
            assert entry["unseen"]
            run = {"conclusion": "success", "created_at": at.isoformat(), "unanswered": True}
            runs[source] = [run, *runs[source]]
    assert told[source].why == "silent"
    windows = [release.ran_out(began, at) for release in WATCHED[source]]
    assert any(windows) or at - began >= watch.backstop_gap(source, at.year)


def test_an_unanswered_run_is_never_the_clock_and_never_the_last_green() -> None:
    """`refresh.yml` ends green on an outage, and a green run is what the clock trusts."""
    silent = {"conclusion": "success", "created_at": "2026-12-22T07:49:00Z", "unanswered": True}
    read = {"conclusion": "success", "created_at": "2026-09-29T18:07:00Z", "unanswered": False}
    red = {"conclusion": "failure", "created_at": "2026-12-20T11:45:00Z"}
    assert watch.clock_of([silent, read]) == read["created_at"]
    assert watch.clock_of([silent]) is None
    assert watch.silent_since([silent, red, read]) == watch._instant(silent["created_at"])
    assert watch.silent_since([red, silent, read]) is None
    running = {"conclusion": None, "created_at": "2026-12-22T09:00:00Z"}
    assert watch.silent_since([running, silent, read]) is None, "the next attempt is under way"

    # An arm that is broken stays an alarm of its own with an outage on top.
    broken = {"credit": [silent, *CREDIT_OCTOBER[:3]]}
    assert watch.arm_alarms(broken, datetime(2026, 12, 22, 9, 0, tzinfo=UTC))["credit"].why == "red"

    # Payroll is polled by nothing: its schedule's longest gap is what is late.
    payroll = {"payroll": [silent | {"created_at": "2027-01-01T16:59:00Z"}, read]}
    late = watch.arm_alarms(payroll, datetime(2027, 1, 3, 9, 0, tzinfo=UTC))
    assert late["payroll"].why == "silent"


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


@pytest.mark.parametrize(
    ("cell", "starts"),
    [
        ({"2026-Q3": 0}, False),
        ({"2026-Q4": 0}, True),
        # The cube has the quarter, for a member that is not Bulgaria.
        (None, False),
    ],
)
def test_another_country_s_quarter_starts_nothing(monkeypatch, tmp_path, cell, starts) -> None:
    """One permits cube holds every member, and its stamp moves when any of them reports.

    Watched on the stamp alone it starts the arm four times a week for figures
    this site does not show; not watched, Bulgaria's own quarter waits for the
    next release of something else, up to three months behind the news.
    """
    published = tmp_path / "data" / "published"
    published.mkdir(parents=True)
    period = {"ref_period": "2026-Q3"}
    (published / "house_market.json").write_text(
        json.dumps(
            {
                "building_permits": {**period, "annual": {"ref_period": "2026"}},
                "construction_cost": period,
            }
        ),
        "utf-8",
    )
    moved = datetime(2027, 2, 16, 10, 0, tzinfo=UTC)
    monkeypatch.setattr(
        watch, "marker_of", lambda r: moved if r.ours else moved - timedelta(days=30)
    )

    def _answer(url: str, _method: str) -> tuple[dict[str, str], bytes]:
        index = (cell or {"2026-Q4": 0}) if "sts_cobp_q" in url else {"2026": 0}
        time = {"category": {"index": index}}
        body = {"value": {"1": 97.4} if cell else {}, "dimension": {"time": time}}
        return {}, json.dumps(body).encode()

    monkeypatch.setattr(watch, "_request", _answer)
    runs = _ran_at("2027-02-15T09:00Z", moved - timedelta(days=30))
    result = watch.sweep(tmp_path, moved + timedelta(hours=1), watch_all=True, last_runs=runs)
    assert _sources(result) == ({"house-market"} if starts else set())
    assert result["failed"] == {}
    # Still awaited, so a tick waiting for the quarter does not go home on it.
    label = next(r.label for r in WATCHED["house-market"] if "sts_cobp_q" in r.label)
    assert (datetime.fromisoformat(result["markers"][label]) == moved) is starts


def test_the_period_a_cube_is_held_to_is_one_the_payload_carries() -> None:
    """A path that names nothing raises on the tick that needs it, in February."""
    published = Path(__file__).resolve().parents[2] / "data" / "published"
    held = [release for releases in WATCHED.values() for release in releases if release.ours]
    assert held, "nothing is watched by Bulgaria's own period"
    for release in held:
        file, *path = release.ours
        value = json.loads((published / file).read_text("utf-8"))
        for key in path:
            value = value[key]
        assert re.fullmatch(r"\d{4}(-Q[1-4])?", value), f"{release.label} is held to {value!r}"
