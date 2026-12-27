"""What an arm says it read reaches the watcher, stamp for stamp.

Four hands pass it on: a connector notes a response, the CLI prints the line,
`watch.yml` finds it in the run's log, and `watch.py` compares it with what the
publisher serves. A hand that drops it costs a refresh that finds nothing new;
one that passes on the wrong stamp costs the release, on a green run.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import textwrap
from datetime import UTC, datetime
from pathlib import Path

import httpx
import pytest
import respx
from click.testing import CliRunner

from vyarno_pipeline import cli, stamps, watch
from vyarno_pipeline.release_calendar import WATCHED
from vyarno_pipeline.sources import bnb, ecb, eurostat, nsi

WATCH = Path(__file__).resolve().parents[2] / ".github" / "workflows" / "watch.yml"
SAVED = datetime(2026, 11, 26, 7, 37, 16, tzinfo=UTC)
HEADER = {"Last-Modified": "Thu, 26 Nov 2026 07:37:16 GMT"}


@pytest.fixture(autouse=True)
def _nothing_read():
    stamps.start()
    yield
    stamps.start()


@respx.mock
def test_every_connector_says_which_version_it_read() -> None:
    """The four that read a watched upstream, each by the marker its probe reads."""
    respx.get("https://e.test/une_rt_m").respond(json={"updated": "2026-11-26T08:37:16+0100"})
    respx.get("https://e.test/MIR/M.BG.B").respond(json={}, headers=HEADER)
    respx.get("https://e.test/s_ir.xlsx").respond(content=b"PK", headers=HEADER)
    respx.get("https://e.test/Labour.xlsx").respond(content=b"PK", headers=HEADER)

    eurostat._get("https://e.test/une_rt_m", {"geo": "BG"})
    ecb._fetch_with_retry("https://e.test/MIR/M.BG.B?format=jsondata", 5.0, lambda _payload: {})
    bnb._download("https://e.test/s_ir.xlsx")
    nsi._get_xlsx("https://e.test/Labour.xlsx")
    said = stamps.parse(stamps.line())
    assert said == dict.fromkeys(("une_rt_m", "M.BG.B", "s_ir.xlsx", "Labour.xlsx"), SAVED)


@respx.mock
def test_a_refusal_is_not_a_version(monkeypatch) -> None:
    """БНБ's firewall answers 200 with a page of its own, in the file's place."""
    monkeypatch.setattr(bnb, "RETRY_WAIT", 0)
    respx.get("https://e.test/s_ir.xlsx").respond(content=bnb.FIREWALL_MARKER, headers=HEADER)
    with pytest.raises(httpx.HTTPStatusError):
        bnb._download("https://e.test/s_ir.xlsx")
    assert stamps.parse(stamps.line()) == {}


def test_a_file_read_twice_keeps_its_older_stamp_and_a_bad_stamp_is_left_out() -> None:
    for stamp in ("2026-11-26T07:37:16+00:00", "2026-10-26T14:07:10+00:00", None, "soon"):
        stamps.note("https://e.test/a/s_ir.xlsx?x=1", stamp)
    stamps.note("https://e.test/a/other.xlsx", None)
    read = {"s_ir.xlsx": datetime(2026, 10, 26, 14, 7, 10, tzinfo=UTC)}
    assert stamps.parse(f"2026-11-26T10:01:42.5Z {stamps.line()}\r") == read
    for nothing in (None, "", "no such line", stamps.SAID + "{oops", stamps.SAID + "[1]"):
        assert stamps.parse(nothing) == {}, nothing


def test_a_run_says_what_it_read_however_it_ends(monkeypatch, tmp_path) -> None:
    """The last attempt's files and no earlier one's: that is what was published from."""
    monkeypatch.setattr(cli, "NETWORK_RETRY_WAITS", (0, 0))
    ends = {"tries": [], "codes": []}

    def _arm(*_args) -> None:
        code = ends["codes"][len(ends["tries"])]
        ends["tries"].append(code)
        stamps.note(f"https://e.test/try{len(ends['tries'])}", SAVED.isoformat())
        if code:
            raise SystemExit(code)

    monkeypatch.setattr(cli, "_refresh_unemployment", _arm)
    args = ["refresh", "--source", "unemployment", "--out", str(tmp_path), "--retry-network"]
    for codes in ([0], [3], [4, 0], [4, 4, 4]):
        ends |= {"tries": [], "codes": codes}
        result = CliRunner().invoke(cli.main, args)
        assert result.exit_code == codes[-1]
        said = [line for line in result.output.splitlines() if stamps.SAID in line]
        assert len(said) == len(codes)
        assert stamps.parse(said[-1]) == {f"try{len(codes)}": SAVED}


# `actions/github-script` as far as the step uses it, over answers from a file.
GITHUB = """
const answers = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
const actions = {
  listRepoWorkflows: async () => ({ data: { workflows: answers.workflows } }),
  listWorkflowRuns: async ({ workflow_id }) => ({ data: { workflow_runs: answers.runs[workflow_id] || [] } }),
  listJobsForWorkflowRun: async ({ run_id }) => ({ data: { jobs: answers.jobs[run_id] } }),
  downloadJobLogsForWorkflowRun: async ({ job_id }) => {
    if (!answers.logs[job_id]) throw new Error('410 Gone');
    return { data: answers.logs[job_id] };
  },
};
const github = { rest: { actions } };
const context = { repo: { owner: 'o', repo: 'r' }, runId: 99 };
const core = { info: () => {}, warning: () => {} };
"""


def test_the_watcher_s_workflow_finds_the_line_in_the_log(monkeypatch, tmp_path) -> None:
    """The step nothing else runs: GitHub's answers in, `watch.py`'s files out.

    The arm's log, not the last job's: a refresh that published has a second
    job that pushes, and its log says nothing of any publisher.
    """
    if not shutil.which("node"):
        pytest.skip("the runners' own Node runs this step")
    read = {release.names: SAVED for release in WATCHED["credit"]}
    log = f"2026-11-26T10:00:00.1Z → fetching\n2026-11-26T10:01:42.5Z {stamps.line(read)}\nnext\n"
    gate = "2026-11-27T09:00:00.1Z ##[error]Process completed with exit code 3.\n"
    arm = {"name": "refresh / refresh", "steps": [{"name": "Run pipeline"}]}
    push = {"id": 12, "name": "refresh / ci-push", "conclusion": "success", "steps": []}
    refused = [{"name": "Run pipeline", "conclusion": "failure"}]
    answers = {
        "workflows": [{"path": f".github/workflows/refresh-{s}.yml"} for s in ("credit", "hicp")],
        "runs": {
            "refresh-credit.yml": [
                {"id": 2, "conclusion": "failure", "created_at": "2026-11-27T08:59:00Z"},
                {"id": 1, "conclusion": "success", "created_at": "2026-11-26T09:59:00Z"},
            ],
            "refresh-hicp.yml": [
                {"id": 3, "conclusion": "success", "created_at": "2026-08-01T09:00:00Z"}
            ],
        },
        "jobs": {
            "1": [push, {**arm, "id": 11, "conclusion": "success"}],
            "2": [{**arm, "id": 21, "conclusion": "failure", "steps": refused}],
            "3": [{**arm, "id": 31, "conclusion": "success"}],
        },
        "logs": {"11": log, "21": log + gate},
    }
    (tmp_path / "answers.json").write_text(json.dumps(answers), "utf-8")
    step = WATCH.read_text("utf-8").split("script: |\n")[1].split("\n      - name:")[0]
    script = textwrap.dedent(step).replace("/tmp/", f"{tmp_path.as_posix()}/")
    (tmp_path / "step.cjs").write_text(
        f"{GITHUB}\n(async () => {{\n{script}\n}})();\n", encoding="utf-8"
    )
    done = subprocess.run(
        ["node", str(tmp_path / "step.cjs"), str(tmp_path / "answers.json")],
        check=False,
        capture_output=True,
        encoding="utf-8",
    )
    assert done.returncode == 0, done.stderr

    runs = json.loads((tmp_path / "last-run.json").read_text("utf-8"))
    red, green = runs["credit"]
    assert stamps.parse(green["read"]) == stamps.parse(red["read"]) == read
    assert "exit code 3" in red["error"] and "Run pipeline" in red["error"]
    assert "read" not in runs["hicp"][0], "a log GitHub has dropped read as something"
    look = datetime(2026, 11, 27, 9, 30, tzinfo=UTC)
    for release in WATCHED["credit"]:
        assert watch.verdict(release, SAVED, runs["credit"], look)[0] == watch.SAME
