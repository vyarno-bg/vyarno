"""A data pull request merges itself only when branch protection is what holds it.

Two failures, and the second is the one that publishes. **A held PR that merges
anyway** puts a figure somebody flagged in front of every reader. **An armed PR
nothing was holding back** merges the instant auto-merge is switched on, before
the five CI checks have reported at all, which is the gate the whole policy
rests on. A PR merged directly is held to the same gate: every check protection
requires of it, green on the head that is merged. Nothing here touches the
network: `_graphql` is what GitHub would say.
"""

from __future__ import annotations

import ast
import sys
from pathlib import Path

import pytest

from vyarno_pipeline import automerge


def _pr(
    status="BLOCKED",
    labels=(),
    armed=False,
    state="OPEN",
    draft=False,
    paths=("data/published/hicp_headline.json",),
    total=None,
) -> dict:
    return {
        "id": "PR_kw",
        "state": state,
        "isDraft": draft,
        "headRefOid": "570ff0f",
        "mergeStateStatus": status,
        "autoMergeRequest": {"mergeMethod": "REBASE"} if armed else None,
        "labels": {"nodes": [{"name": name} for name in labels]},
        "files": {
            "totalCount": len(paths) if total is None else total,
            "nodes": [{"path": path} for path in paths],
        },
    }


@pytest.mark.parametrize(
    ("pr", "action"),
    [
        (_pr("BLOCKED"), "arm"),
        (_pr("BEHIND"), "arm"),
        (_pr("BLOCKED", labels=["needs-review"]), "held"),
        (_pr("BLOCKED", labels=["Hold"]), "held"),
        (_pr("BLOCKED", labels=["hold"], armed=True), "disarm"),
        (_pr("BLOCKED", armed=True), "armed"),
        (_pr("UNKNOWN"), "wait"),
        (_pr("DIRTY"), "refuse"),
        (_pr("CLEAN"), "verify"),
        (_pr("CLEAN", labels=["needs-review"]), "held"),
        (_pr("CLEAN", paths=("data/published/x.json", "README.md")), "refuse"),
        (_pr("CLEAN", draft=True), "skip"),
        (_pr("UNSTABLE"), "verify"),
        (_pr("HAS_HOOKS"), "refuse"),
        (_pr("BLOCKED", state="MERGED"), "skip"),
        (_pr("BLOCKED", draft=True), "skip"),
        # Only published payloads merge themselves, whatever the branch is called.
        (_pr("BLOCKED", paths=("data/published/x.json", ".github/workflows/ci.yml")), "refuse"),
        (_pr("BLOCKED", paths=("site/src/lib/mirror.js",)), "refuse"),
        (_pr("BLOCKED", paths=("data/published/x.json", "README.md"), armed=True), "disarm"),
        (_pr("BLOCKED", paths=("data/published/x.json",), total=101), "refuse"),
        (_pr("BLOCKED", paths=()), "refuse"),
    ],
)
def test_only_a_pr_branch_protection_is_holding_is_armed(pr: dict, action: str) -> None:
    assert automerge.decide(pr)[0] == action


REQUIRED = ("pipeline", "site", "windows", "authorship", "data")


def _run(name="pipeline", conclusion="SUCCESS", required=True) -> dict:
    return {
        "__typename": "CheckRun",
        "name": name,
        "conclusion": conclusion,
        "isRequired": required,
    }


def _head(*nodes: dict, oid="570ff0f", total=None, rollup=True) -> dict:
    """What `CHECKS` returns: the head commit and every check that reported on it."""
    contexts = {"totalCount": len(nodes) if total is None else total, "nodes": list(nodes)}
    commit = {"oid": oid, "statusCheckRollup": {"contexts": contexts} if rollup else None}
    return {"repository": {"pullRequest": {"commits": {"nodes": [{"commit": commit}]}}}}


# CI runs twice on a same-repo PR, once per trigger, and both report on the head.
GREEN = _head(*[_run(name) for name in REQUIRED * 2], _run("Cloudflare Pages", required=False))


def _scripted(monkeypatch, *answers: dict, head: dict | None = None) -> list[tuple[str, dict]]:
    """Answer each query with the next PR in `answers`; record the mutations."""
    queue = list(answers)
    mutations: list[tuple[str, dict]] = []

    def _fake(query: str, variables: dict, token: str) -> dict:
        if query is automerge.QUERY:
            return {"repository": {"pullRequest": queue.pop(0)}}
        if query is automerge.CHECKS:
            return head or _head()
        mutations.append((query, variables))
        return {}

    monkeypatch.setattr(automerge, "_graphql", _fake)
    monkeypatch.setattr(automerge, "POLL_WAIT", 0)
    return mutations


def test_a_fresh_refresh_pr_is_armed_on_its_head_once_github_has_looked(monkeypatch) -> None:
    """Straight after a push GitHub reports UNKNOWN; arming then would refuse a good PR."""
    mutations = _scripted(monkeypatch, _pr("UNKNOWN"), _pr("BLOCKED"))
    assert automerge.run("o/r", 211, "t") == 0
    assert mutations == [
        (automerge.ENABLE, {"id": "PR_kw", "oid": "570ff0f", "method": "REBASE"}),
    ], "armed on anything but the head it read, or with another merge method"


def test_a_hold_label_switches_auto_merge_off_and_passes(monkeypatch) -> None:
    mutations = _scripted(monkeypatch, _pr("BLOCKED", labels=["hold"], armed=True))
    assert automerge.run("o/r", 211, "t") == 0
    assert mutations == [(automerge.DISABLE, {"id": "PR_kw"})]


@pytest.mark.parametrize("status", ["CLEAN", "UNSTABLE", "DIRTY"])
def test_nothing_is_armed_where_auto_merge_would_not_wait_for_ci(monkeypatch, status) -> None:
    """Without required checks a PR is CLEAN the moment it opens, and arming merges it."""
    unrequired = _head(*[_run(name, required=False) for name in REQUIRED])
    mutations = _scripted(monkeypatch, _pr(status), head=unrequired)
    assert automerge.run("o/r", 211, "t") == 1
    assert mutations == []


# From 1 January, while no act is printed: every required check green beside a
# red one that is not, and GitHub calls the pull request UNSTABLE for it.
JANUARY = _head(*[_run(name) for name in REQUIRED * 2], _run("calendar", "FAILURE", required=False))


@pytest.mark.parametrize(("status", "head"), [("CLEAN", GREEN), ("UNSTABLE", JANUARY)])
def test_a_pr_released_after_ci_went_green_merges_on_the_head_that_was_checked(
    monkeypatch, status, head
) -> None:
    """`needs-review` comes off a PR whose checks finished: nothing is left to arm.

    GitHub refuses auto-merge on a PR with nothing to wait for, so the PR body's
    "remove the label and it merges itself" was true only when the label came
    off before CI finished. The merge names the head the checks were read on,
    so a push in between is refused by GitHub rather than merged unchecked.
    """
    mutations = _scripted(monkeypatch, _pr(status), head=head)
    assert automerge.run("o/r", 228, "t") == 0
    assert mutations == [
        (automerge.MERGE, {"id": "PR_kw", "oid": "570ff0f", "method": "REBASE"}),
    ]


@pytest.mark.parametrize(
    "head",
    [
        _head(*[_run(name) for name in REQUIRED], _run("site", "FAILURE")),
        # GitHub lets a skipped or neutral run satisfy a required check.
        _head(*[_run(name) for name in REQUIRED[1:]], _run("pipeline", "SKIPPED")),
        _head(*[_run(name) for name in REQUIRED[1:]], _run("pipeline", "NEUTRAL")),
        _head(*[_run(name) for name in REQUIRED[1:]], _run("pipeline", None)),
        _head(*[_run(name) for name in REQUIRED], oid="0ther5ha"),
        _head(*[_run(name) for name in REQUIRED], total=101),
        _head(rollup=False),
    ],
    ids=["failed", "skipped", "neutral", "running", "head-moved", "unread-page", "no-checks"],
)
@pytest.mark.parametrize("status", ["CLEAN", "UNSTABLE"])
def test_a_pr_is_not_merged_on_anything_less_than_every_required_check(
    monkeypatch, status, head
) -> None:
    mutations = _scripted(monkeypatch, _pr(status), head=head)
    assert automerge.run("o/r", 228, "t") == 1
    assert mutations == []


def test_the_label_workflow_can_run_it_with_nothing_installed() -> None:
    """`data-pr-hold.yml` runs it on the runner's own Python, as `watch.yml` does `watch`."""
    tree = ast.parse(Path(automerge.__file__).read_text("utf-8"))
    for node in ast.walk(tree):
        names = []
        if isinstance(node, ast.Import):
            names = [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom) and node.module:
            names = [node.module]
        for name in names:
            assert name.split(".")[0] in sys.stdlib_module_names, (
                f"automerge.py imports {name}; the label workflow installs nothing."
            )
