"""The refresh arm's push cannot clobber a branch it did not fetch.

**The branch outlives the run that made it.** `refresh.yml` creates
`data/<source>` fresh from `main` every time, but the branch is only deleted
when its pull request merges — so a refresh that fires while the last one is
still awaiting review meets a `data/<source>` on origin whose history this
branch does not contain. A plain `git push` is refused as non-fast-forward,
and the whole run fails at the last step with a correct payload already
written to disk.

`merge -s ours` resolves that without a force: it records the stale branch as
an ancestor and keeps THIS tree, byte for byte, so the push fast-forwards and
the pull request shows the newest refresh against `main`. Nothing is lost that
anyone wanted — the superseded commit holds an older read of the same
upstream, and the payload it carried is the one this run just re-fetched.

**The lease is what makes that safe.** `merge -s ours` makes the push a
fast-forward, so the `--force-with-lease` never has to force anything: it is
the assertion that the branch being superseded is still the branch that was
fetched, held against the SHA the fetch returned. A branch that moved in
between, such as a manual `git push` from Kiril, is refused with the same
error a plain push would give, rather than being clobbered by a refresh that
never saw it.

The decision lives in YAML, but YAML is not read by `make check` — only this
test does. A workflow that loses the lease loses the only thing standing
between a routine refresh and somebody else's work, and it loses it silently:
the push still succeeds, on a branch nobody is looking at.

Parsing the workflow with stdlib rather than `pyyaml` keeps this test off a
new dev dependency — `pyproject.toml` would carry it for one assertion, and
the pipeline has no other need.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import textwrap
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / ".github" / "workflows" / "refresh.yml"


def _split_steps(text: str) -> list[tuple[str, str]]:
    """Return `(name, body)` for each top-level `- name:` step.

    The workflow has six-space indentation for each step, with the `name:`
    line at column 7. Splitting on `^      - name: ` gives the step bodies,
    each starting with the step's name on its own line; the regex keeps the
    comment lines and run-blocks intact.
    """
    chunks = re.split(r"^      - name: ", text, flags=re.M)
    out: list[tuple[str, str]] = []
    for chunk in chunks[1:]:
        first_line, _, rest = chunk.partition("\n")
        out.append((first_line.strip(), rest))
    return out


def test_push_step_supersedes_a_stale_branch_without_clobbering_it() -> None:
    """`Push` supersedes a stale `data/<source>` without disabling the lease.

    A plain `git push` would refuse the new tip because the local commit is
    not a descendant of the stale remote branch the merge-ours step just
    fetched. `--force-with-lease` is the one exception to the workflow's
    "never force" rule, and it is bounded: the lease holds against the SHA
    the fetch returned, so the push cannot rewrite a branch that moved in
    between.
    """
    text = WORKFLOW.read_text("utf-8")
    steps = _split_steps(text)
    push_steps = [(name, body) for name, body in steps if name == "Push"]
    assert len(push_steps) == 1, (
        f"refresh.yml must have exactly one Push step; found {len(push_steps)}"
    )
    _, push_body = push_steps[0]
    assert "force-with-lease" in push_body, (
        "the Push step must use --force-with-lease; it is the assertion that "
        "the branch being superseded is still the branch that was fetched, and "
        "a plain push has no such assertion."
    )
    assert "merge -s ours" in push_body, (
        "the Push step must keep `merge -s ours` for the supersede path; "
        "removing it is what makes a stale remote branch reject a plain push."
    )
    # The lease has to name the SHA the fetch returned. A bare
    # `--force-with-lease` compares against the local remote-tracking ref,
    # which is stale the moment anything else pushed — so it would protect
    # against nothing.
    assert re.search(r"force-with-lease=\"refs/heads/\$BRANCH:\$EXPECTED\"", push_body), (
        "the Push step's lease must name the SHA the fetch returned "
        "(`--force-with-lease=refs/heads/$BRANCH:$EXPECTED`); a bare "
        "`--force-with-lease` compares against the local remote-tracking ref, "
        "which is stale the moment anything else pushed, and so protects "
        "against nothing."
    )


def test_an_unanswered_run_ends_green_and_the_watcher_knows_it_by_name(tmp_path: Path) -> None:
    """Exit 5 publishes nothing, tells nobody, and leaves the one mark `watch.yml` reads.

    The run is green, so a mark the watcher no longer recognises turns an outage
    into a release that was read: the two files name one step, and nothing but
    this holds them together. The shell is run rather than read, with a pipeline
    that exits as told, because `code=$?` after `set -e` is easy to get wrong.
    """
    steps = dict(_split_steps(WORKFLOW.read_text("utf-8")))
    watch = (WORKFLOW.parent / "watch.yml").read_text("utf-8")
    named = re.search(r"const UNANSWERED = '([^']+)';", watch)[1]
    assert "if: steps.run.outputs.unanswered == 'yes'" in steps[named]
    assert "if: steps.run.outputs.unanswered != 'yes'" in steps["Capture changed files"]
    assert "id: run" in steps["Run pipeline"]

    prints = "→ gate: weights\nGATE FAILED: weights sum to 991\nupstream stamps read: {}"
    for code, ends, more in ((0, 0, ""), (5, 0, "unanswered=yes\n"), (4, 4, ""), (3, 3, "")):
        output = f"code={code}\nsaid=GATE FAILED: weights sum to 991\n{more}"
        ran = _ran(steps["Run pipeline"], ".venv", code, tmp_path, prints)
        # What it printed is still the run's own log, stamps and all.
        assert ran == (ends, output, prints + "\n"), code
    assert _ran(steps["Run pipeline"], ".venv", 0, tmp_path, "ok")[1] == "code=0\nsaid=\n"


def _ran(step: str, venv: str, code: int, tmp_path: Path, prints: str = "") -> tuple[int, str, str]:
    """A step's shell over a pipeline that exits `code`: its own exit, its output, its log.

    What the pipeline `prints` goes to its stderr, where the arms write an error.
    """
    if not shutil.which("bash") or sys.platform == "win32":
        pytest.skip("the runners' shell is bash")
    script = textwrap.dedent(step.split("run: |\n")[1].split("\n\n")[0])
    pipeline = tmp_path / venv / "bin" / "vyarno-pipeline"
    pipeline.parent.mkdir(parents=True, exist_ok=True)
    (tmp_path / "prints").write_text(f"{prints}\n" if prints else "", "utf-8")
    pipeline.write_text(f'#!/bin/sh\ncat "{tmp_path}/prints" >&2\nexit {code}\n', "utf-8")
    pipeline.chmod(0o755)
    out = tmp_path / "output"
    out.write_text("", "utf-8")
    env = {"PATH": os.environ["PATH"], "SOURCE": "hicp", "GITHUB_OUTPUT": str(out)}
    env["GITHUB_STEP_SUMMARY"] = str(tmp_path / "summary")
    env["RUNNER_TEMP"] = str(tmp_path)
    done = subprocess.run(
        ["bash", "-c", script],
        cwd=tmp_path,
        env=env,
        check=False,
        capture_output=True,
        encoding="utf-8",
    )
    return done.returncode, out.read_text("utf-8"), done.stdout


def test_an_audit_nobody_answered_is_green_and_one_that_found_a_figure_is_red(
    tmp_path: Path,
) -> None:
    """The two read alike in a mail that says only «failed», so only one of them fails.

    Read off the audit's own exit codes, with the mark by which `watch.yml`
    knows a green run held nothing and leaves the audit owed.
    """
    text = (WORKFLOW.parent / "audit.yml").read_text("utf-8")
    steps = dict(_split_steps(text))
    watch = (WORKFLOW.parent / "watch.yml").read_text("utf-8")
    named = re.search(r"const UNANSWERED = '([^']+)';", watch)[1]
    assert "if: steps.run.outputs.unanswered == 'yes'" in steps[named]
    assert "w.path.endsWith('/audit.yml')" in watch and "--audits /tmp/audits.json" in watch
    assert re.findall(r"^      (\S+: \w+)$", text.split("permissions:")[1], re.M)[0] == (
        "contents: read"
    )
    assert "id-token" not in text and ": write" not in text
    links = steps["Open every link printed beside a figure"]
    assert "verify-citations" in links and "if: always()" in links, "a red audit hides the links"

    step = steps["Ask every publisher for the figures the site serves"]
    assert "audit --site https://vyarno.bg" in step and "id: run" in step
    for code, ends, said in ((0, 0, ""), (4, 0, "unanswered=yes\n"), (3, 3, ""), (1, 1, "")):
        exits, output, log = _ran(step, "pipeline/.venv", code, tmp_path)
        assert (exits, output) == (ends, said), f"exit {code}"
        assert ("::error::A published figure differs" in log) == (code == 3)


def test_a_bank_that_does_not_answer_is_not_a_certificate_that_fails(tmp_path: Path) -> None:
    """The certificate step asks БНБ once, before the arm that asks three times.

    Stopping there on a timeout ended the run red and unread, for the outage
    the arm behind it is written to wait out. A chain that does not build is
    curl's 60, and that one still stops the run.
    """
    if not shutil.which("bash") or sys.platform == "win32":
        pytest.skip("the runners' shell is bash")
    python = tmp_path / "pipeline" / ".venv" / "bin" / "python"
    python.parent.mkdir(parents=True)
    stubs = {python: f"echo {tmp_path / 'bundle'}", tmp_path / "openssl": "exit 0"}
    (tmp_path / "pipeline" / "certs").mkdir()
    (tmp_path / "pipeline" / "certs" / "geotrust-ev-rsa-ca-g2.pem").write_text("pem", "utf-8")
    env = {
        "PATH": f"{tmp_path}{os.pathsep}{os.environ['PATH']}",
        "GITHUB_ENV": str(tmp_path / "env"),
    }
    steps = dict(_split_steps(WORKFLOW.read_text("utf-8")))
    step = steps["Trust the БНБ intermediate"]
    script = textwrap.dedent(step.split("run: |\n")[1].split("\n\n")[0])
    for exits, ends in ((0, 0), (6, 0), (28, 0), (60, 1)):
        for path, does in {**stubs, tmp_path / "curl": f"exit {exits}"}.items():
            path.write_text(f"#!/bin/sh\n{does}\n", "utf-8")
            path.chmod(0o755)
        done = subprocess.run(["bash", "-c", script], cwd=tmp_path, env=env, check=False)
        assert done.returncode == ends, f"curl exit {exits}"


def test_a_deploy_is_announced_from_the_one_announced_last(tmp_path: Path) -> None:
    """What IndexNow is sent is a comparison, so the older side has to be the right commit.

    Comparing with the commit before this one drops every deploy between two
    runs, and a refresh merges itself without starting one: GitHub raise no
    `push` for what the workflow token merges, which is why this has a schedule.
    """
    text = (WORKFLOW.parent / "indexnow.yml").read_text("utf-8")
    assert "\n  push:\n" in text and re.search(
        r"^  schedule:\n(    #.*\n)*    - cron: ", text, re.M
    )
    assert re.search(r"^    permissions:\n      contents: read$", text, re.M)
    assert ": write" not in text and "secrets." not in text
    steps = dict(_split_steps(text))
    step = steps["Build both and send what changed"]
    assert "steps.last.outputs.cache-hit != 'true'" in step
    assert "cache/restore@" in steps["Find the commit announced last"]
    assert "if: steps.send.outputs.told == 'yes'" in steps["Remember what was announced"]

    if not shutil.which("bash") or sys.platform == "win32":
        pytest.skip("the runners' shell is bash")
    repo, stubs, runner = tmp_path / "repo", tmp_path / "stubs", tmp_path / "runner"
    for folder in (repo, stubs, runner):
        folder.mkdir()
    env = {**os.environ, "PATH": f"{stubs}{os.pathsep}{os.environ['PATH']}"}
    env |= {"RUNNER_TEMP": str(runner), "SENT": str(tmp_path / "sent")}
    (stubs / "npm").write_text("#!/bin/sh\nmkdir -p dist && cp page dist/page\n", "utf-8")
    (stubs / "node").write_text('#!/bin/sh\ncat "$3/page" "$4/page" > "$SENT"\n', "utf-8")
    for stub in stubs.iterdir():
        stub.chmod(0o755)

    def git(*args: str) -> str:
        said = subprocess.run(["git", *args], cwd=repo, env=env, check=True, capture_output=True)
        return said.stdout.decode().strip()

    git("init", "-q")
    (repo / "site").mkdir()
    commits = []
    for page in ("one", "two", "three"):
        (repo / "site" / "page").write_text(f"{page}\n", "utf-8")
        git("add", ".")
        git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", page)
        commits.append(git("rev-parse", "HEAD"))
    script = textwrap.dedent(step.split("run: |\n")[1].split("\n\n")[0])
    gone = "indexnow-" + "0" * 40
    for last, pushed, older in (
        (f"indexnow-{commits[0]}", commits[1], "one"),
        ("", commits[0], "one"),
        (gone, "", "two"),
    ):
        env |= {"LIVE": commits[2], "LAST": last, "PUSHED": pushed}
        subprocess.run(["bash", "-c", script], cwd=repo, env=env, check=True, capture_output=True)
        assert (tmp_path / "sent").read_text("utf-8") == f"{older}\nthree\n", last
        assert (repo / "announced").read_text("utf-8").strip() == commits[2]
        for name in ("before", "after"):
            git("worktree", "remove", "--force", str(runner / name))
