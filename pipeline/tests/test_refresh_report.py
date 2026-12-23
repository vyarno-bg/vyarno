"""A refresh opens a pull request when an upstream republished, and at no other time.

The failure this file catches has shipped once: a pull request titled «data
refresh: hicp as of 2026-08-21» whose entire diff was fifteen dates — one `as_of`
in each of the two HICP payloads, plus a `published_at` inside every one of
`hicp_categories.json`'s thirteen category rows. Eurostat had republished
nothing, and this project spends exactly one human look on a published figure.

Two properties keep it out, and they are worth keeping apart. The run-stamped
fields have to leave the comparison AT EVERY DEPTH, because a strip that reaches
the top level of a payload leaves those thirteen in place. And the comparison has
to be RUN by something: a check that reads the workflow and confirms it NAMES the
right fields agrees, correctly and uselessly, with a strip that never reaches
them.

So the tests below call `refresh_report.py`, and the pair fed to the first of
them is the pair from that pull request, byte for byte. `test_cli_dispatch.py`
keeps the other half: that `refresh.yml` asks this module rather than deciding
for itself.
"""

from __future__ import annotations

import json
import re
import subprocess
from datetime import date, timedelta
from pathlib import Path

import pytest

from vyarno_pipeline.mortgage import BNB_LENDING_LIMITS, lending_limits_at
from vyarno_pipeline.refresh_report import (
    RUN_STAMPED,
    build_report,
    committed_reader,
    gone_back,
    has_real_change,
    owns,
    periods,
    step_summary,
    strip_run_stamps,
)

FIXTURES = Path(__file__).parent / "fixtures"
PUBLISHED = Path(__file__).resolve().parents[2] / "data" / "published"

# The two committed versions of `hicp_categories.json` either side of the
# refresh commit, verbatim. They are kept whole rather than cut down because the
# claim under test is that NOTHING in them differs but the dates, and a trimmed
# payload only supports that claim for the rows somebody chose to keep.
PR_135_BEFORE = FIXTURES / "hicp_categories_2026_08_19.json"
PR_135_AFTER = FIXTURES / "hicp_categories_2026_08_21.json"


# Days an act names, which the run's own day can meet and not move: a payroll
# refresh runs on 1 January and on the last days of November, January and April.
SET_BY_AN_ACT = {"gazette_date", "effective_from", "effective_to"} | {
    "employer_from",
    "employer_until",
    "employer_pays_by",
    "return_from",
    "return_until",
}


def _load(path: Path) -> dict:
    return json.loads(path.read_text("utf-8"))


def _paths_holding(node: object, wanted: object, path: str = "") -> list[str]:
    """Every path in `node` whose leaf value is `wanted`, at any depth."""
    if isinstance(node, dict):
        return [p for k, v in node.items() for p in _paths_holding(v, wanted, f"{path}.{k}")]
    if isinstance(node, list):
        return [p for i, v in enumerate(node) for p in _paths_holding(v, wanted, f"{path}[{i}]")]
    return [path] if node == wanted else []


def test_a_pair_that_differs_only_by_the_day_it_was_fetched_is_not_a_refresh() -> None:
    """The exact pair from the pull request that moved no number.

    Reading Eurostat twice across a weekend produces this: identical rates,
    identical weights, identical index history, a later run date. A comparison
    that calls it a change opens a branch, a pull request and a CI run over two
    days of the calendar — and the arm it happens to be on is the one that
    refreshes most often, on two crons plus a watcher on both release windows.
    """
    before, after = _load(PR_135_BEFORE), _load(PR_135_AFTER)
    assert before != after, "the fixtures are identical, so this asserts nothing"

    assert not has_real_change(after, before), (
        "the pair from the pull request reads as a data refresh. Every field that "
        "differs between these two files holds the date the pipeline ran."
    )


def test_a_figure_moving_by_a_tenth_of_a_point_is_a_refresh() -> None:
    """The other direction, on the same pair, so the test above cannot pass by inertia.

    A comparison that answered "no change" to everything would satisfy the first
    test perfectly, and would stop the site publishing anything ever — silently,
    because a run that skips its commit still exits 0.
    """
    before = _load(PR_135_BEFORE)
    after = _load(PR_135_AFTER)
    after["categories"][0]["annual_rate_pct"] += 0.1

    assert has_real_change(after, before), (
        "a moved annual rate did not read as a data refresh, so the arm publishes nothing"
    )


def test_a_publisher_s_own_date_moving_is_a_refresh() -> None:
    """`snapshot_date` is имот.bg's newest published snapshot, not the day we looked.

    It is the one date in `data/published/` that looks like a run stamp and is
    the opposite of one: when it moves, имот.bg have published a new snapshot and
    the payload beside it is new data. Adding it to `RUN_STAMPED` would suppress
    exactly the refresh the city arm exists for.
    """
    assert "snapshot_date" not in RUN_STAMPED
    committed = {"as_of": "2026-08-16", "cities": [{"code": "SOF", "snapshot_date": "13.8.2026"}]}
    published = {"as_of": "2026-08-21", "cities": [{"code": "SOF", "snapshot_date": "20.8.2026"}]}

    assert has_real_change(published, committed)


def test_a_limit_bnb_moved_is_a_refresh_in_a_month_no_rate_moves() -> None:
    """The page prices a mortgage by the limits in the payload, so they publish alone.

    БНБ's decision reaches a reader on its own day only from a payload built
    after it was entered: the page takes `next` by the reader's date, and
    until a refresh carries it the old down payment stands past that day.
    """
    committed = _load(PUBLISHED / "mortgage.json")
    day = date.fromisoformat(BNB_LENDING_LIMITS[-1]["effective_from"])

    def built(on: date) -> dict:
        return {**committed, "as_of": on.isoformat(), "lending_limits": lending_limits_at(on)}

    eve, unannounced = built(day - timedelta(days=1)), built(day - timedelta(days=1))
    assert eve["lending_limits"]["next"]["effective_from"] == day.isoformat()
    del unannounced["lending_limits"]["next"]

    assert has_real_change(eve, unannounced)
    assert has_real_change(built(day), eve)
    assert not has_real_change(built(day + timedelta(days=1)), built(day))


def _dated(payload: dict, when: str, today: str) -> dict:
    """`payload` with everything after the period `when` taken out of it."""

    def cut(node: object, key: str = "") -> object:
        if isinstance(node, dict):
            return {
                k: cut(v, k)
                for k, v in node.items()
                if not (re.fullmatch(r"\d{4}-Q\d", k) and k > when)
            }
        if isinstance(node, list):
            return [cut(v) for v in node]
        return when if key == "ref_period" else node

    return {**cut(payload), "as_of": today}


def test_last_year_s_wages_read_as_the_newest_are_refused(tmp_path: Path) -> None:
    """НСИ name a sheet for each year, and one renamed leaves the year before it
    the newest there is: their own cells, every gate green, three quarters old.

    A real change to the comparison above, so without this it is committed,
    opened and merged by nobody. The revision beside it is what must still pass:
    the same quarter with another figure in it.
    """
    committed = _load(PUBLISHED / "sector_salary.json")
    newest = committed["ref_period"]
    before = f"{int(newest[:4]) - 1}-Q4"
    older = _dated(committed, before, "2027-03-01")
    revised = json.loads(json.dumps({**committed, "as_of": "2027-03-01"}))
    revised["sectors"][0]["series_by_period"][newest] += 5

    def report(payload: dict):
        (tmp_path / "sector_salary.json").write_text(json.dumps(payload), "utf-8")
        return build_report(tmp_path, "sector-salary", {}, lambda _: committed, date(2027, 3, 1))

    refused = report(older)
    assert has_real_change(older, committed)
    assert refused.older[0].startswith(f"sector_salary.json: ref_period {newest} -> {before}")
    assert before in step_summary(refused, "sector-salary")
    assert report(revised).older == ()
    assert report(revised).real_change


@pytest.mark.parametrize(
    ("was", "now", "older"),
    [
        ("2026-11", "2026-10", True),
        ("2026-Q3", "2025-Q4", True),
        ("2026-S2", "2026-S1", True),
        ("2025", "2024", True),
        ("12.11.2026", "5.11.2026", True),
        ("2026-12", "2027-01", False),
        ("2025-Q4", "2026-Q1", False),
        ("28.12.2026", "4.1.2027", False),
        # A series that changed its step: the year that ends with the quarter.
        ("2025-Q4", "2025", False),
        ("2026-Q1", "2025", True),
    ],
)
def test_periods_compare_by_when_they_end(was: str, now: str, older: bool) -> None:
    key = "snapshot_date" if "." in was else "ref_period"
    assert bool(gone_back({key: now}, {key: was})) is older


def test_every_arm_s_payload_is_held_to_its_period() -> None:
    """A payload that names its period some new way is one this never compares.

    The law arm is the exception: its dates come out of our own tables. The
    newest key of a series counts as well, because the deflated index is a cube
    of its own under a period the other one sets.
    """
    for path in sorted(PUBLISHED.glob("*.json")):
        named = dict(periods(_load(path)))
        assert bool(named) is not owns("payroll", path.stem), path.name
    market = dict(periods(_load(PUBLISHED / "house_market.json")))
    assert {"price_index_real.series_by_period", "deals.series_by_period"} <= market.keys()


def test_a_flag_a_revision_clears_is_not_a_period_gone_back() -> None:
    """Eurostat take the `p` off a quarter when they settle it, and the newest
    quarter still flagged is then an earlier one."""
    series = {"2026-Q1": 1.0, "2026-Q2": 2.0}
    was = {"series_by_period": series, "status_by_period": {"2026-Q1": "p", "2026-Q2": "p"}}
    now = {"series_by_period": series, "status_by_period": {"2026-Q1": "p"}}
    assert not gone_back(now, was)


def test_no_committed_payload_carries_a_run_stamp_the_comparison_keeps() -> None:
    """Held against the files in `data/published/`, at every depth.

    `transform.py` writes `published_at=as_of`, so a field holding the payload's
    own `as_of` is the run date restated and moves on any run that lands on a new
    calendar day. Every one of them has to come out of the comparison, wherever
    in the payload it sits, which is why this scans the real payloads rather than
    a list of field names somebody remembered to write down: the name is already
    in the set, and the depth is what a list of names cannot say.
    """
    payloads = sorted(PUBLISHED.glob("*.json"))
    assert payloads, f"no payloads under {PUBLISHED} — this test is asserting nothing"

    for path in payloads:
        payload = _load(path)
        as_of = payload.get("as_of")
        assert as_of, f"{path.name} carries no as_of, so there is no run date to look for"
        surviving = [
            path_
            for path_ in _paths_holding(strip_run_stamps(payload), as_of)
            if path_.rsplit(".", 1)[-1] not in SET_BY_AN_ACT
        ]
        assert not surviving, (
            f"{path.name} still carries its own as_of at {surviving} after the run "
            f"stamps are dropped, so this arm reports a data refresh on any run "
            f"that lands on a new day. If that field is OURS, name it in "
            f"RUN_STAMPED; if it is the publisher's own date that happens to fall "
            f"on the run date, the payload really has changed and the fix is not here."
        )


def test_a_payload_the_ref_does_not_carry_yet_is_a_first_publish(tmp_path: Path) -> None:
    """A new source has nothing to compare against and has to land.

    Treating "absent" as "unchanged" is the worst-behaved shape available: the
    arm writes a correct, fully gated payload, the run skips its own commit, and
    the report reads as a successful refresh for as long as nobody looks.
    """
    (tmp_path / "credit.json").write_text(json.dumps({"as_of": "2026-08-21", "value": 3.1}))

    report = build_report(
        published_dir=tmp_path,
        source="credit",
        cadence={"credit": 40},
        committed=lambda _path: None,
        today=date(2026, 8, 21),
    )

    assert report.real_change
    assert report.changed == ("credit.json",)


def test_the_commit_is_dated_with_this_arm_s_own_payload(tmp_path: Path) -> None:
    """Never the newest date in the directory, and never a stem that only looks close.

    A commit reading "region-salary as of 2026-08-21" over a payload НСИ dated in
    June dates the review wrong, and that date is the first thing a reviewer
    checks. The hyphen is the trap underneath it: `--source region-salary` writes
    `region_salary.json`, so an arm matched on its own option name owns no files
    at all — which reads as "nothing of mine changed" and publishes nothing while
    reporting success.

    This is where the ownership rule is exercised in both directions, an arm
    claiming too little and one claiming its neighbour's file; the payload names
    the arms really write are held against it in `test_cli_dispatch.py`.
    """
    (tmp_path / "region_salary.json").write_text(json.dumps({"as_of": "2026-06-30"}))
    (tmp_path / "hicp_headline.json").write_text(json.dumps({"as_of": "2026-08-21"}))

    report = build_report(
        published_dir=tmp_path,
        source="region-salary",
        cadence={"region_salary": 120, "hicp_headline": 40},
        committed=lambda _path: None,
        today=date(2026, 8, 21),
    )

    assert report.as_of == "2026-06-30"
    assert report.changed == ("region_salary.json",)


def test_the_staleness_list_reads_each_payload_s_own_cadence(tmp_path: Path) -> None:
    """One threshold cannot serve a monthly release and a four-yearly survey.

    The list is in the pull-request body so a reviewer sees the staleness banner a
    reader would see. A flat number reports the quarterly payloads stale for two
    thirds of every healthy quarter, and a list that is mostly wrong is one a
    reviewer scrolls past on the run where it names something real.

    A payload with no manifest row renders nowhere on the site, so it is named
    rather than passed over.
    """
    (tmp_path / "hicp_headline.json").write_text(json.dumps({"as_of": "2026-08-21"}))
    (tmp_path / "salary_dist.json").write_text(json.dumps({"as_of": "2025-08-21"}))
    (tmp_path / "house_market.json").write_text(json.dumps({"as_of": "2026-06-21"}))
    (tmp_path / "orphan.json").write_text(json.dumps({"as_of": "2026-08-21"}))

    report = build_report(
        published_dir=tmp_path,
        source="hicp",
        cadence={"hicp_headline": 40, "salary_dist": 1500, "house_market": 40},
        committed=lambda _path: None,
        today=date(2026, 8, 21),
    )

    assert report.stale == (
        "house_market (61d, cadence 40d)",
        "orphan (not in the payload manifest)",
    )


def test_the_committed_reader_reads_the_ref_and_not_the_working_tree(tmp_path: Path) -> None:
    """The arm has already overwritten the file the comparison needs.

    Reading the working tree compares a payload with itself, which answers "no
    change" to every refresh there will ever be — the failure that stops
    publishing, reported as a run that went green.
    """
    run = ["git", "-C", str(tmp_path)]
    subprocess.run([*run, "init", "-q"], check=True)
    subprocess.run([*run, "config", "user.email", "t@example.com"], check=True)
    subprocess.run([*run, "config", "user.name", "t"], check=True)
    payload = tmp_path / "data" / "published" / "credit.json"
    payload.parent.mkdir(parents=True)
    payload.write_text(json.dumps({"as_of": "2026-08-19", "value": 3.1}))
    subprocess.run([*run, "add", "-A"], check=True)
    subprocess.run([*run, "commit", "-qm", "committed"], check=True)
    payload.write_text(json.dumps({"as_of": "2026-08-21", "value": 3.4}))

    read = committed_reader(tmp_path, "HEAD")
    assert read(payload) == {"as_of": "2026-08-19", "value": 3.1}
    assert read(payload.parent / "not_published_yet.json") is None


@pytest.mark.parametrize("real_change", [True, False])
def test_the_run_says_on_its_own_page_whether_anything_was_published(real_change: bool) -> None:
    """A correct no-op is a good outcome and has to read as one without opening a log.

    A cached read ends green with a notice folded inside a job that did nothing,
    which in the Actions list is the same picture as a run that published. The
    summary is what the run page renders, so the reviewer who was expecting a
    pull request can see why there is none.
    """
    report = build_report(
        published_dir=PUBLISHED,
        source="hicp",
        cadence={},
        committed=lambda path: None if real_change else _load(path),
        today=date(2026, 8, 21),
    )
    assert report.real_change is real_change

    summary = step_summary(report, "hicp")
    assert "hicp" in summary
    if real_change:
        assert "hicp_headline.json" in summary
    else:
        assert "nothing republished" in summary
