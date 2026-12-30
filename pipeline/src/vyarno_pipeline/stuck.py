"""One GitHub issue for a figure that has stopped: opened once, closed once.

    python3 -m vyarno_pipeline.stuck --source hicp --result failure --code 3 …

GitHub mail a failed run to whoever started it, and the runs that matter here
are started by a workflow, so nobody hears of them. An issue assigned to the
owner is one mail when a figure stops and one when it moves again, and it says
which figure and why. `refresh.yml` opens it minutes after the run that failed;
`watch.py` opens what no run can say: a publisher silent past its own day, a file
that moved, an arm nothing has run, a weekly audit that found a difference.

**One per arm, whatever goes wrong with it next.** A failure on top of an open
issue rewrites the text and mails nobody. The issue carries its arm and its
reason in a comment only the machine reads (`MARK`), and only issues this
repository's own workflows opened are looked at.

stdlib only, like `watch.py`: both callers run it on the runner's own Python.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.request
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from vyarno_pipeline.clock import SOFIA
from vyarno_pipeline.release_calendar import LOCAL_SOURCES

TIMEOUT = 20.0
RETRIES = 2
RETRY_WAIT = 3.0

#: What the title calls each arm's figure, by the arm's name in `--source`.
FIGURES: dict[str, str] = {
    "hicp": "inflation",
    "unemployment": "unemployment",
    "mortgage": "mortgage interest rates",
    "credit": "loan and deposit interest rates",
    "house-market": "home sales",
    "nsi-housing": "NSI's home prices and sales",
    "city-price": "asking prices for homes",
    "region-salary": "average wages by region",
    "sector-salary": "average wages by economic activity",
    "salary-dist": "the wage distribution",
    "eu-compare": "Bulgaria in the EU",
    "payroll": "taxes and social contributions",
}
AUDIT = "audit"

#: What stopped it, and what a person has to do about it.
WHY: dict[str, tuple[str, str]] = {
    "gate": (
        "The new figures failed our checks, so they are not published.",
        "See which figure trips the check and whether the mistake is the publisher's or "
        "ours. `docs/validation-gates.md` says what each check guards.",
    ),
    "shape": (
        "The publisher's file has a different layout and we can no longer read it.",
        "The code that reads the file has to be fixed.",
    ),
    "address": (
        "The file is no longer at the address we fetch it from, or the certificate of "
        "their site fails verification.",
        "The new address has to be found.",
    ),
    "moved": (
        "The file is no longer at the address where we watch for its release.",
        "The new address has to be found. Until then a new release goes unnoticed.",
    ),
    # A step out of time ends with no exit code, so this cannot blame either side.
    "broke": (
        "The run stopped at one of our own steps, on an error or out of time.",
        "See which step it stopped at, and what it was waiting for.",
    ),
    "red": (
        "The refresh has been ending in an error since {since}.",
        "See which step it stops at.",
    ),
    "tests": (
        "The figures passed the checks, but the pages that show them failed their tests "
        "and the change did not reach the site.",
        "See which test fails in the pull request.",
    ),
    "silent": (
        "The publisher has not answered our requests since {since}, and the new data "
        "should already be out.",
        "There is nothing to fix on our side. The refresh starts by itself once they answer.",
    ),
    "overdue": (
        "No refresh has passed since {since}, and neither has the backstop run.",
        "Check whether GitHub has disabled the workflow.",
    ),
}
#: Whose green ends which. A run says nothing about an address only the watcher
#: asks, nor about the tests its own pull request has yet to meet.
BY_A_RUN = frozenset({"gate", "shape", "address", "broke", "red", "silent", "overdue"})
BY_TESTS = frozenset({"tests"})
#: The reds the watcher starts again a day later (`watch.py#RED_AGAIN`).
TRIED_AGAIN = BY_A_RUN - {"silent", "overdue"}

#: `vyarno-pipeline refresh`'s exit codes. Any other end is a step of ours.
CODES = {"2": "shape", "3": "gate", "4": "address"}

MARK = re.compile(r"<!-- stuck:([a-z-]+):([a-z]+) -->")
OPENED_BY = "github-actions%5Bbot%5D"


@dataclass(frozen=True)
class Stuck:
    """What has stopped, why, since when, and the last thing the log said."""

    source: str
    why: str
    since: datetime
    said: str = ""
    url: str = ""


def _sofia(at: datetime) -> str:
    # `%B` is English here: nothing in this process sets a locale.
    local = at.astimezone(SOFIA)
    return f"{local.day} {local:%B %Y, %H:%M} Sofia time"


def letter(stuck: Stuck) -> tuple[str, str]:
    """The issue's title and body, in English like the rest of what we put on GitHub."""
    since = _sofia(stuck.since)
    if stuck.source == AUDIT:
        title = "A figure on the site differs from its source"
        lines = [
            "The weekly check opened the sources and found a figure that is no longer the "
            "same there.",
            "The end of the log says which. If the publisher corrected it, the refresh brings "
            "the correction by itself. If it does not, the cause is on our side.",
        ]
    else:
        figure = FIGURES[stuck.source]
        why, what = WHY[stuck.why]
        title = f"Data on {figure} has stopped updating"
        lines = [
            f"The data on {figure} is not being refreshed.",
            f"**Why:** {why.format(since=since)}",
            f"**What next:** {what}",
        ]
        if stuck.why == "silent" and stuck.source in LOCAL_SOURCES:
            lines.append(
                "If their site opens for you, they refuse only GitHub's machines. Then "
                f"`make refresh-local SOURCE={stuck.source}` from your computer gets the data."
            )
        again = "We try again every day and after every fix in `pipeline/`. "
        lines.append(
            "The site keeps the previous data, with its period. "
            f"{again if stuck.why in TRIED_AGAIN else ''}Once a run passes, this issue "
            "closes by itself."
        )
    if stuck.said:
        lines.append("Last from the log:\n\n```text\n" + stuck.said.replace("`", "'") + "\n```")
    if stuck.url:
        lines.append(f"[Full log]({stuck.url})")
    lines.append(f"<!-- stuck:{stuck.source}:{stuck.why} -->")
    return title, "\n\n".join(lines) + "\n"


def call(method: str, path: str, body: dict[str, Any] | None = None) -> Any:
    """One GitHub API request on this repository, asked again where it does not answer."""
    api = os.environ.get("GITHUB_API_URL", "https://api.github.com")
    request = urllib.request.Request(
        f"{api}/repos/{os.environ['GITHUB_REPOSITORY']}/{path}",
        data=None if body is None else json.dumps(body).encode("utf-8"),
        method=method,
        headers={
            "Authorization": f"Bearer {os.environ['GH_TOKEN']}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
        },
    )
    for attempt in range(RETRIES + 1):
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
                said = response.read()
            return json.loads(said) if said else None
        except OSError:
            if attempt == RETRIES:
                raise
            time.sleep(RETRY_WAIT)
    raise AssertionError("the last attempt neither returned nor raised")


def standing() -> dict[str, list[dict[str, Any]]]:
    """The open issues of ours, by arm, each with the reason it was opened for."""
    found: dict[str, list[dict[str, Any]]] = {}
    for issue in call("GET", f"issues?state=open&creator={OPENED_BY}&per_page=100"):
        mark = MARK.search(issue.get("body") or "")
        if mark:
            found.setdefault(mark[1], []).append(
                {"number": issue["number"], "body": issue["body"], "why": mark[2]}
            )
    return found


def owner() -> str:
    """Who GitHub run the schedules as, which is who they mail when one fails.

    Nobody watches this repository, so an issue with no assignee is one nobody
    is told of.
    """
    runs = call("GET", "actions/runs?event=schedule&per_page=1")["workflow_runs"]
    return runs[0]["actor"]["login"] if runs else ""


def tell(stuck: Stuck, issues: list[dict[str, Any]]) -> None:
    """Open the arm's issue, or bring the open one up to date without a second mail."""
    title, body = letter(stuck)
    if issues:
        call("PATCH", f"issues/{issues[0]['number']}", {"title": title, "body": body})
        return
    who = owner()
    call("POST", "issues", {"title": title, "body": body, "assignees": [who] if who else []})


def over(issues: list[dict[str, Any]], ends: frozenset[str], now: datetime) -> None:
    """Close the arm's issues this good news is an answer to."""
    for issue in issues:
        if issue["why"] in ends:
            body = f"Fixed on {_sofia(now)}\n\n{issue['body']}"
            closed = {"state": "closed", "state_reason": "completed", "body": body}
            call("PATCH", f"issues/{issue['number']}", closed)


def settle(found: dict[str, Stuck], ended: dict[str, frozenset[str]], now: datetime) -> None:
    """What one look of the watcher found: open what is new, close what is over.

    `ended` is what each arm is known to be over with. An issue already open is
    left as it stands, with the words of the run that opened it.
    """
    known = standing()
    for source, stuck in found.items():
        if source not in known:
            tell(stuck, [])
    for source, issues in known.items():
        if source not in found:
            over(issues, ended.get(source, frozenset()), now)


def main(argv: list[str] | None = None, now: datetime | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, help="the arm, or a branch's name after data/")
    parser.add_argument(
        "--result", required=True, help="success, failure, or anything else: nothing"
    )
    parser.add_argument("--code", default="", help="the pipeline's exit code, or `tests`")
    parser.add_argument("--said", default="", help="the log's last error")
    parser.add_argument("--url", default="")
    args = parser.parse_args(argv)
    now = now or datetime.now(SOFIA)
    of_tests = args.code == "tests"
    # A refresh from a person's machine is on `data/<source>-<date>`.
    source = re.sub(r"-\d{4}-\d\d-\d\d.*", "", args.source)
    if source not in FIGURES:
        print(f"no figure is refreshed under the name {source}, so there is nothing to say")
    elif args.result == "success":
        over(standing().get(source, []), BY_TESTS if of_tests else BY_A_RUN, now)
    elif args.result == "failure":
        why = "tests" if of_tests else CODES.get(args.code, "broke")
        # A step after a pipeline that ended well: its log's last complaint is
        # an attempt that was made again.
        said = "" if args.code in ("", "0") else " ".join(args.said.split())[:400]
        tell(Stuck(source, why, now, said, args.url), standing().get(source, []))
    return 0


if __name__ == "__main__":  # pragma: no cover — the workflows' entry point
    sys.exit(main())
