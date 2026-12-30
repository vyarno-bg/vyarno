"""The owner hears of a figure that stopped once, in words, and once when it moves.

The failure this file is about is a mail that says nothing or comes ten times.
GitHub are played by a dictionary: no test here reaches the network.
"""

from __future__ import annotations

import io
import json
import re
from datetime import UTC, datetime
from pathlib import Path

import pytest

from vyarno_pipeline import stuck
from vyarno_pipeline.cli import REFRESH_SOURCES

WORKFLOWS = Path(__file__).resolve().parents[2] / ".github" / "workflows"
NOW = datetime(2026, 12, 30, 12, 24, tzinfo=UTC)
CYRILLIC = re.compile("[\u0400-\u04ff]")


class GitHub:
    """The issues of one repository, and every mail their owner would get."""

    def __init__(self) -> None:
        self.issues: list[dict] = []
        self.mailed: list[str] = []

    def call(self, method: str, path: str, body: dict | None = None):
        if path.startswith("actions/runs?"):
            assert "event=schedule" in path
            return {"workflow_runs": [{"actor": {"login": "the-owner"}}]}
        if method == "GET":
            assert "state=open" in path and "creator=github-actions%5Bbot%5D" in path
            return [issue for issue in self.issues if issue["state"] == "open"]
        if method == "POST":
            issue = {"number": len(self.issues) + 1, "state": "open", **body}
            self.issues.append(issue)
            if body["assignees"]:
                self.mailed.append(f"opened: {body['title']}")
            return issue
        issue = self.issues[int(path.split("/")[1]) - 1]
        if body.get("state", issue["state"]) != issue["state"]:
            self.mailed.append(f"{body['state']}: {issue['title']}")
        issue.update(body)
        return issue


@pytest.fixture
def github(monkeypatch) -> GitHub:
    fake = GitHub()
    monkeypatch.setattr(stuck, "call", fake.call)
    return fake


def _run(result: str, code: str = "", said: str = "", source: str = "credit") -> None:
    args = ["--source", source, "--result", result, "--code", code, "--said", said]
    assert stuck.main([*args, "--url", "https://github.com/o/r/actions/runs/1"], now=NOW) == 0


def test_a_gate_that_trips_is_one_mail_and_the_run_that_passes_another(github) -> None:
    """Four red runs over the same file, 27-28 October 2026, then a green one."""
    for said in ("GATE FAILED: a", "GATE FAILED: a", "GATE FAILED: b"):
        _run("failure", "3", said)
    [issue] = github.issues
    assert "GATE FAILED: b" in issue["body"], "the issue still quotes the first failure"
    assert issue["assignees"] == ["the-owner"], "nobody watches this repository"
    _run("success")
    assert issue["state"] == "closed"
    assert issue["body"].startswith("Fixed on 30 December 2026")
    title = "Data on loan and deposit interest rates has stopped updating"
    assert github.mailed == [f"opened: {title}", f"closed: {title}"]
    # And the next time it stops is a new one.
    _run("failure", "3")
    assert len(github.issues) == 2


def test_a_run_that_answers_nothing_says_nothing(github) -> None:
    for result in ("cancelled", "skipped", ""):
        _run(result)
    _run("failure", "tests", source="a-branch-somebody-named")
    assert github.issues == []


def test_a_green_run_ends_what_a_run_can_know_about(github) -> None:
    """An address only the watcher asks, and a page that fails its own tests, outlive it."""
    for source, why in (("hicp", "moved"), ("credit", "tests"), ("mortgage", "silent")):
        stuck.tell(stuck.Stuck(source, why, NOW), [])
        _run("success", source=source)
    assert [issue["state"] for issue in github.issues] == ["open", "open", "closed"]
    # A refresh from a person's own machine is on a branch with the day in it.
    _run("success", "tests", source="credit-2026-12-30")
    assert github.issues[1]["state"] == "closed"


def test_a_look_opens_what_is_new_and_closes_only_what_it_was_told_is_over(github) -> None:
    moved = stuck.Stuck("hicp", "moved", NOW, "prc_hicp_minr: HTTP Error 404")
    differs = stuck.Stuck(stuck.AUDIT, stuck.AUDIT, NOW)
    for _ in range(3):
        stuck.settle({"hicp": moved, stuck.AUDIT: differs}, {}, NOW)
    assert len(github.issues) == len(github.mailed) == 2
    # Every other arm answering is no news about this one, nor is its own green run.
    stuck.settle({stuck.AUDIT: differs}, {"credit": frozenset({"moved"})}, NOW)
    stuck.settle({stuck.AUDIT: differs}, {"hicp": stuck.BY_A_RUN}, NOW)
    assert github.issues[0]["state"] == "open"
    stuck.settle({}, {"hicp": frozenset({"moved"}), stuck.AUDIT: frozenset({stuck.AUDIT})}, NOW)
    assert {issue["state"] for issue in github.issues} == {"closed"}


def test_an_issue_somebody_else_wrote_is_left_alone(github) -> None:
    """Anybody may open one here, and one of ours can lose its mark to an edit."""
    github.issues.append({"number": 1, "state": "open", "title": "x", "body": None})
    _run("success")
    assert github.issues[0]["state"] == "open"


@pytest.mark.parametrize("source", REFRESH_SOURCES)
def test_every_arm_has_a_name_the_owner_reads(source: str) -> None:
    """An arm with none would crash the one step that says it is broken."""
    title, body = stuck.letter(stuck.Stuck(source, "gate", NOW))
    assert title == f"Data on {stuck.FIGURES[source]} has stopped updating"
    assert not CYRILLIC.search(title + body), "the owner asked for issues in English"
    assert set(stuck.FIGURES) == set(REFRESH_SOURCES)


@pytest.mark.parametrize("why", [*stuck.WHY, stuck.AUDIT])
def test_every_reason_reads_as_a_sentence_and_finds_its_own_issue_again(why: str) -> None:
    source = stuck.AUDIT if why == stuck.AUDIT else "region-salary"
    said = "::error::a ``` b"
    title, body = stuck.letter(stuck.Stuck(source, why, NOW, said, "https://example.org/run"))
    assert stuck.MARK.search(body).groups() == (source, why)
    assert "{" not in title + body and "—" not in title + body
    assert not CYRILLIC.search(title + body), "the owner asked for issues in English"
    assert body.count("```") == 2, "the log's own backticks closed the block"
    if why in {"silent", "red", "overdue"}:
        assert "since 30 December 2026, 14:24 Sofia time" in body, "the hour is not Sofia's"
    # Only a figure whose publisher refuses GitHub's machines can be read from home.
    assert ("make refresh-local SOURCE=region-salary" in body) == (why == "silent")
    # A daily try is promised where the watcher makes one.
    assert ("We try again every day" in body) == (why in stuck.TRIED_AGAIN)


def test_a_failure_after_the_pipeline_passed_does_not_quote_it(github) -> None:
    """A run that died on an ЕЦБ 504, tried again, passed, and could not push."""
    _run("failure", "0", "ERROR: ECB fetch failed: 504")
    assert "504" not in github.issues[0]["body"]
    assert "<!-- stuck:credit:broke -->" in github.issues[0]["body"]


def test_github_is_asked_again_and_an_empty_answer_is_not_an_error(monkeypatch) -> None:
    for name, value in {"GITHUB_REPOSITORY": "o/r", "GH_TOKEN": "t"}.items():
        monkeypatch.setenv(name, value)
    monkeypatch.delenv("GITHUB_API_URL", raising=False)
    monkeypatch.setattr(stuck.time, "sleep", lambda _s: None)
    answers = [OSError("reset"), io.BytesIO(b'{"number": 7}'), io.BytesIO(b"")]
    asked = []

    def _open(request, timeout):
        asked.append(request)
        answer = answers.pop(0)
        if isinstance(answer, OSError):
            raise answer
        return answer

    monkeypatch.setattr(stuck.urllib.request, "urlopen", _open)
    assert stuck.call("PATCH", "issues/7", {"state": "closed"}) == {"number": 7}
    assert asked[1].full_url == "https://api.github.com/repos/o/r/issues/7"
    assert (asked[1].get_method(), json.loads(asked[1].data)) == ("PATCH", {"state": "closed"})
    assert stuck.call("GET", "issues") is None


def _permissions(job: str) -> set[str]:
    return set(re.findall(r"^      ([a-z-]+: (?:read|write))\b", job, re.M))


def test_every_arm_lends_the_refresh_all_it_asks_for() -> None:
    """GitHub refuse the whole run, before its first step, where a caller lends less.

    That is a `startup_failure` no job is left to report.
    """
    asked = _permissions((WORKFLOWS / "refresh.yml").read_text("utf-8"))
    assert "issues: write" in asked
    held = {ask.split(":")[0] for ask in asked if ask.endswith("write")}
    asked -= {f"{scope}: read" for scope in held}
    arms = sorted(WORKFLOWS.glob("refresh-*.yml"))
    assert arms
    for arm in arms:
        assert _permissions(arm.read_text("utf-8")) == asked, arm.name


def test_the_refresh_hands_over_what_the_issue_quotes() -> None:
    """The names are typed in one job and read in another, and a wrong one is an empty string."""
    text = (WORKFLOWS / "refresh.yml").read_text("utf-8")
    run = text.split("- name: Run pipeline")[1].split("- name: ")[0]
    outputs = text.split("    outputs:\n")[1].split("    concurrency:")[0]
    tell = text.split("\n  tell:\n")[1]
    for name in ("unanswered", "code", "said"):
        assert f'"{name}=' in run or f"{name}=yes" in run
        assert f"{name}: ${{{{ steps.run.outputs.{name} }}}}" in outputs
        assert f"needs.refresh.outputs.{name}" in tell
    assert "needs: [refresh, ci-push]" in tell and "!cancelled()" in tell
    # Its own failure must not read as the arm's.
    assert "continue-on-error: true" in tell
