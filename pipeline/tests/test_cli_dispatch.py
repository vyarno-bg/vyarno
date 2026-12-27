"""`refresh --source <name>` reaches the right arm, and `--source all` reaches every one.

The `_refresh_*` functions are network-driven orchestration and are
exercised end to end elsewhere (`test_cli.py` drives the HICP arm through respx
against real trimmed Eurostat cubes; `test_cli_mortgage.py` does the same for
the mortgage arm). What no test covered was the dispatcher above them — forty
lines of pure branching with nothing fetched, which is both the cheapest thing
in the file to test and the one with a bug class of its own.

That bug class is specific: **a connector added without being wired into
`all`.** The pipeline is refreshed in practice with `--source all`, so a source
that works perfectly when named explicitly and is missing from the `all` branch
produces exactly the failure this project is built to prevent — a published
panel where every payload but one is current, that one is months old, and
nothing says so.
The staleness banner would catch it eventually, off the oldest payload, but
"eventually" is after it has shipped.

Asserting the arms are *reached* rather than what they do keeps this fast,
offline, and indifferent to how any one of them works.
"""

from __future__ import annotations

import ast
import hashlib
import re
import runpy
import ssl
import sys
import time
import tomllib
from collections import Counter
from pathlib import Path

import httpx
import pytest
import respx
from click.testing import CliRunner

from vyarno_pipeline import cli
from vyarno_pipeline.automerge import HOLD_LABELS
from vyarno_pipeline.refresh_report import Report, github_output, owns

# Every arm, and the `--source` value that should reach it. This mapping is the
# test: adding a connector means adding a line here, and the `all` test below
# then requires it to be wired into the bulk refresh too.
#
# **An arm missing from here is worse than untested.** The fixture patches what
# this names and nothing else, so an unlisted arm is not skipped by `--source
# all` — it RUNS, against its live upstream, inside a suite that is supposed to
# be offline and under a second. The coverage assertion below then passes
# because the arm it forgot is not in the set it compares, and the suite stays
# green on a network call nobody meant to make. `pytest -m live` is where a
# fetch belongs.
ARMS = {
    "hicp": "_refresh_hicp",
    "unemployment": "_refresh_unemployment",
    "mortgage": "_refresh_mortgage",
    "credit": "_refresh_credit",
    "city-price": "_refresh_city_price",
    "region-salary": "_refresh_region_salary",
    "sector-salary": "_refresh_sector_salary",
    "salary-dist": "_refresh_salary_dist",
    "payroll": "_refresh_payroll",
    "house-market": "_refresh_house_market",
    "nsi-housing": "_refresh_nsi_housing",
    "eu-compare": "_refresh_eu_compare",
}

# What each arm is allowed to write. A refresh derives this from the source name
# itself (`refresh_report.owns`), so this table is the other direction: the files
# the arms actually write, held against the rule — see the test below.
ARM_PAYLOADS = {
    "hicp": ["hicp_headline.json", "hicp_categories.json", "hicp_items.json"],
    "unemployment": ["unemployment.json"],
    "mortgage": ["mortgage.json"],
    "credit": ["credit.json"],
    "city-price": ["city_price.json"],
    "region-salary": ["region_salary.json"],
    "sector-salary": ["sector_salary.json"],
    "salary-dist": ["salary_dist.json"],
    "payroll": ["payroll.json", "payroll_benefits.json", "payroll_tax_rules.json"],
    "house-market": ["house_market.json", "house_market_structure.json"],
    "nsi-housing": ["nsi_housing.json"],
    "eu-compare": ["eu_compare.json"],
}

# The gates each arm runs, as call sites in its own body, in the terms
# `docs/validation-gates.md` uses. A count rather than a set because the same
# gate guards several legs: the mortgage arm bounds four rate series with four
# calls, and losing any is a gate gone. A call inside a loop is one site however
# many series it is run over.
ARM_GATES = {
    "hicp": {
        "validate_classification_agreement": 2,  # gate 1, and again over every item
        "validate_meta_labels_cover": 1,  # gate 1, the names half
        "validate_chain_reconciliation": 1,  # gate 2
        "validate_reconciliation": 1,  # gate 3
        "validate_rates_from_index": 1,  # gate 3, row by row
        "validate_group_consistency": 1,  # gate 4
        "validate_coverage": 1,  # gate 5
        "validate_reference_month": 1,  # gate 5, the month half
        "validate_every_month": 1,  # gate 5, over the rents by month
        "validate_headline_coverage": 1,  # gate 5, over the headline's own index
        "validate_link_status": 1,  # gate 6
        "validate_rate_history": 1,  # gate 5, over the headline's monthly rate
        "validate_headline_flash": 1,  # gate 7
        "validate_no_float_noise": 2,  # the categories and the item list
        "validate_item_names": 1,  # the item gates, full release only
        "validate_item_coverage": 1,
        "validate_item_months": 1,
        "validate_item_weights": 1,
        "validate_item_chain": 1,
    },
    "unemployment": {"validate_unemployment": 1, "validate_curves_contiguous": 1},  # gate 9
    "mortgage": {
        "validate_rate_series": 5,  # the fifth over the months БНБ had first
        "validate_aprc_above_aar": 1,
        "validate_fixation_rows": 1,
        "cross_check_fixation_rates": 1,
        "validate_new_business_split": 1,
        "cross_check_new_business_volume": 1,
        "cross_check_outstanding": 1,
        "validate_published_freshness": 1,
        "validate_curves_contiguous": 1,
        "validate_no_float_noise": 1,
    },
    "credit": {
        "validate_product_series": 2,  # again over the months БНБ had first
        "validate_business_splice": 1,
        "validate_aprc_above_aar": 1,
        "validate_card_above_mortgage": 1,
        "validate_stock_series": 3,
        "validate_card_nesting": 1,
        "cross_check_stock_rate": 3,
        "validate_savings_series": 2,
        "validate_savings_window": 1,
        "cross_check_household_stock": 1,
        "validate_npl_scopes": 1,
        "validate_npl_freshness": 1,
        "validate_published_freshness": 1,
        "validate_curves_contiguous": 1,
        "validate_no_float_noise": 1,
    },
    "city-price": {"validate_city_price": 1},
    "region-salary": {"validate_region_salary": 1, "validate_preliminary_years": 1},
    "sector-salary": {"validate_sector_salary": 1, "validate_preliminary_years": 1},  # gate 8
    # No gate of its own: the ladder is one cube reshaped, and the transform
    # refuses a shape it cannot build from.
    "salary-dist": {},
    "payroll": {"validate_payroll": 1, "validate_benefits": 1, "validate_tax_rules": 1},
    "house-market": {
        "validate_house_market": 1,
        "validate_house_market_structure": 1,
        "validate_link_status": 1,
    },
    "nsi-housing": {
        "validate_nsi_housing": 1,
        "validate_hpi_across_publishers": 1,
        "validate_sales_across_publishers": 1,
        "validate_permits_across_publishers": 1,
    },
    "eu-compare": {  # gate 10
        "validate_eu_compare": 1,
        "validate_pay_history": 1,
        "validate_eu_compare_against_site": 1,
        "validate_link_status": 1,
    },
}

# A gate is a call to one of these. The names are the pipeline's own
# convention, which is what lets the table above be checked without listing the
# functions a second time.
GATE_PREFIXES = ("validate_", "cross_check_")


@pytest.fixture
def called(monkeypatch) -> list[str]:
    """Replace every refresh arm with a recorder. Nothing touches the network."""
    seen: list[str] = []

    def recorder(name):
        def _fn(*_args, **_kwargs):
            seen.append(name)

        return _fn

    for arm in ARMS.values():
        monkeypatch.setattr(cli, arm, recorder(arm))
    return seen


def _run(tmp_path: Path, source: str):
    return CliRunner().invoke(cli.main, ["refresh", "--source", source, "--out", str(tmp_path)])


@pytest.mark.parametrize(("source", "arm"), sorted(ARMS.items()))
def test_each_source_reaches_its_own_arm(tmp_path: Path, called, source: str, arm: str) -> None:
    result = _run(tmp_path, source)
    assert result.exit_code == 0, result.output
    assert called == [arm], f"--source {source} ran {called or 'nothing'}, expected [{arm}]"


def test_source_all_runs_every_one_of_them(tmp_path: Path, called) -> None:
    """The whole point of the file. A source missing here is a silently stale payload."""
    result = _run(tmp_path, "all")
    assert result.exit_code == 0, result.output

    missing = sorted(set(ARMS.values()) - set(called))
    assert not missing, (
        f"`--source all` does not run {missing}. A connector that only refreshes "
        f"when named explicitly leaves its payload behind on every bulk refresh, "
        f"which is the panel going quietly out of date one file at a time."
    )
    assert len(called) == len(set(called)), f"`--source all` runs an arm twice: {called}"


@respx.mock
@pytest.mark.parametrize("source", sorted(ARMS))
def test_each_arm_is_reachable_when_the_module_is_run_as_a_script(
    tmp_path: Path, monkeypatch, source: str
) -> None:
    """`python -m vyarno_pipeline.cli` runs `main()` where the guard stands.

    An arm defined below the guard does not exist yet when `main()` dispatches
    to it, so `-m` dies on a NameError for that arm alone while the console
    script, which imports the whole module first, is unaffected. Every upstream
    is unreachable here, so the arm that is reached exits 4 on its first fetch.
    """
    respx.route().mock(side_effect=httpx.ConnectError("no route to host"))
    monkeypatch.setattr(time, "sleep", lambda _seconds: None)
    monkeypatch.setattr(
        sys, "argv", ["vyarno_pipeline.cli", "refresh", "--source", source, "--out", str(tmp_path)]
    )

    with pytest.raises(SystemExit) as stopped:
        runpy.run_path(cli.__file__, run_name="__main__")

    assert stopped.value.code == 4, f"--source {source} exited {stopped.value.code}"
    assert not list(tmp_path.iterdir())


def _arm_bodies() -> dict[str, ast.FunctionDef]:
    """Each `--source` name against the body of the arm it reaches, parsed."""
    tree = ast.parse(Path(cli.__file__).read_text("utf-8"))
    arm_of = {handler: source for source, handler in ARMS.items()}
    return {
        arm_of[node.name]: node
        for node in tree.body
        if isinstance(node, ast.FunctionDef) and node.name in arm_of
    }


def _calls(body: ast.AST, prefixes: tuple[str, ...]) -> list[ast.Call]:
    """The calls to a bare name with one of these prefixes, in source order."""
    found = [
        node
        for node in ast.walk(body)
        if isinstance(node, ast.Call)
        and isinstance(node.func, ast.Name)
        and node.func.id.startswith(prefixes)
    ]
    return sorted(found, key=lambda call: (call.lineno, call.col_offset))


# `city-price` reads 27 independent pages and skips the one that will not
# parse, so a refusal on every page ends as "no city could be read", exit 4.
SKIPS_A_REFUSED_PAGE = {"city-price"}


@pytest.mark.parametrize("source", sorted(set(ARMS) - SKIPS_A_REFUSED_PAGE))
def test_a_connector_refusing_its_response_exits_2_in_every_arm(
    tmp_path: Path, monkeypatch, source: str
) -> None:
    """A connector raises ValueError on a response that fails its shape check.

    An arm that wraps its fetch for the network alone lets that through as a
    traceback and exit 1, which the runbook reads as "the code is broken"
    where exit 2 says "the upstream changed". The fetch is read off the arm's
    own body, so an arm added tomorrow is held to this without a line here.
    """
    first_fetch = _calls(_arm_bodies()[source], ("fetch_",))[0].func.id

    def refuses(*_args, **_kwargs):
        raise ValueError("no rows in response")

    monkeypatch.setattr(cli, first_fetch, refuses)
    result = _run(tmp_path, source)

    assert result.exit_code == 2, f"{first_fetch} refusing exited {result.exit_code}"
    assert "no rows in response" in result.output
    assert not list(tmp_path.iterdir())


@pytest.mark.parametrize("source", sorted(ARMS))
def test_every_arm_calls_the_gates_the_table_gives_it(source: str) -> None:
    """A gate that is not called protects no published number.

    Most arms are driven by no end-to-end test, so nothing else
    notices a `validate_*` line replaced by `pass`: the gate's own tests still
    pass, because the gate still works. This reads the arm's body instead. It
    proves the call is there and no more; whether the right series reaches it
    is what the driven arms' failing-fixture tests are for.
    """
    counted = Counter(call.func.id for call in _calls(_arm_bodies()[source], GATE_PREFIXES))
    expected = Counter(ARM_GATES[source])

    assert counted == expected, (
        f"`--source {source}`: no longer called {dict(expected - counted) or 'nothing'}; "
        f"called but not in ARM_GATES {dict(counted - expected) or 'nothing'}. A gate "
        f"dropped from an arm stops nothing; a gate added to one belongs in the table."
    )


def _gate_errors() -> dict[str, str]:
    """Each gate cli.py imports, against the exception its module raises."""
    raised_by = {
        "vyarno_pipeline.validate": "ValidationError",
        "vyarno_pipeline.hicp_items": "ValidationError",
        "vyarno_pipeline.mortgage": "MortgageValidationError",
        "vyarno_pipeline.credit": "MortgageValidationError",
    }
    tree = ast.parse(Path(cli.__file__).read_text("utf-8"))
    return {
        alias.name: raised_by[node.module]
        for node in tree.body
        if isinstance(node, ast.ImportFrom) and node.module in raised_by
        for alias in node.names
        if alias.name.startswith(GATE_PREFIXES)
    }


def _exits_on(handler: ast.ExceptHandler, error: str, code: int) -> bool:
    caught = set(ast.unparse(handler.type).strip("()").split(", "))
    return error in caught and any(
        isinstance(n, ast.Call)
        and ast.unparse(n.func) == "sys.exit"
        and [ast.literal_eval(a) for a in n.args] == [code]
        for n in ast.walk(handler)
    )


@pytest.mark.parametrize("source", sorted(ARMS))
def test_a_refusing_gate_exits_3_before_the_arm_writes_anything(source: str) -> None:
    """A gate that raises outside its handler is a traceback and exit 1.

    And one that runs after the write has refused a payload already on disk.
    Both leave the call in place, so the count above stays green. Held on the
    source because most arms have no fixture that could make their gate raise.
    """
    arm = _arm_bodies()[source]
    errors = _gate_errors()
    guarded = {
        id(call): handler
        for block in ast.walk(arm)
        if isinstance(block, ast.Try)
        for statement in block.body
        for call in _calls(statement, GATE_PREFIXES)
        for handler in block.handlers
        if _exits_on(handler, errors[call.func.id], 3)
    }
    first_write = min(call.lineno for call in _calls(arm, ("write_",)))

    for call in _calls(arm, GATE_PREFIXES):
        name = call.func.id
        assert id(call) in guarded, (
            f"`--source {source}` calls {name} where no handler turns its "
            f"{errors[name]} into exit 3."
        )
        assert call.lineno < first_write, (
            f"`--source {source}` calls {name} after it has started writing."
        )


def test_a_link_no_server_would_open_ends_the_arm_as_an_outage() -> None:
    """Gate 6 fetches, so in every arm that calls it the server's own failure is an exit 4.

    Beside its exit 3 and never inside it: `watch.py` comes back to an outage
    within the hour and to a refused figure once a day.
    """
    calling = [source for source in ARMS if "validate_link_status" in ARM_GATES[source]]
    assert calling
    for source in calling:
        [block] = [
            block
            for block in ast.walk(_arm_bodies()[source])
            if isinstance(block, ast.Try) and _calls(block, ("validate_link_status",))
        ]
        assert any(_exits_on(h, "httpx.HTTPError", 4) for h in block.handlers), source


def test_a_failed_arm_names_what_all_already_wrote_and_keeps_its_exit_code(
    tmp_path: Path, called, monkeypatch
) -> None:
    """A mid-run failure has to name every payload it has already written.

    `--source all` is eight publishes rather than one transaction: an arm writes
    its file as soon as its own gates pass, so a failure partway through leaves
    `data/published/` holding two refresh dates. Each arm exits the process from
    inside itself, so the only thing a bare run prints is the failing arm's own
    message — and the operator's next move (re-run one arm, or all eight)
    depends on knowing which of the other seven are current.

    Exit code 4 is the network arm's, and it has to survive being reported on:
    swallowing it into a generic 1 loses the distinction between an upstream
    being unreachable and a gate refusing the data, which is the difference
    between waiting and investigating.
    """

    def dies(*_args, **_kwargs):
        raise SystemExit(4)

    monkeypatch.setattr(cli, "_refresh_city_price", dies)
    result = _run(tmp_path, "all")

    assert result.exit_code == 4, f"the arm's own exit code was lost: {result.exit_code}"
    out = result.output
    assert "stopped at 'city-price'" in out, out
    # Written before the failure, and named so they are not refreshed again.
    for landed in ("hicp", "unemployment", "mortgage"):
        assert landed in out.split("written this run:")[1].split("not reached:")[0], (
            f"`{landed}` completed but the failure report does not list it"
        )
    # Never started, and named so they are not assumed current.
    for skipped in ("region-salary", "sector-salary", "salary-dist", "payroll"):
        assert skipped in out.split("not reached:")[1], (
            f"`{skipped}` never ran but the failure report does not list it"
        )
    assert "_refresh_payroll" not in called, "an arm after the failure still ran"


def _dying(monkeypatch, codes: list[int]) -> tuple[list[int], list[float]]:
    """Make the credit arm exit with each of `codes` in turn, then succeed."""
    attempts: list[int] = []
    slept: list[float] = []

    def arm(*_args, **_kwargs):
        attempts.append(len(attempts) + 1)
        if len(attempts) <= len(codes):
            raise SystemExit(codes[len(attempts) - 1])

    monkeypatch.setattr(cli, "_refresh_credit", arm)
    monkeypatch.setattr(cli.time, "sleep", slept.append)
    return attempts, slept


def _retrying(tmp_path: Path, *flags: str):
    args = ["refresh", "--source", "credit", "--out", str(tmp_path), *flags]
    return CliRunner().invoke(cli.main, args)


def test_an_unattended_run_tries_again_when_the_upstream_does_not_answer(
    tmp_path: Path, monkeypatch
) -> None:
    """refresh-credit's only November backstop died on an ЕЦБ 504 and waited a month.

    Exit 4 is the one failure a later attempt cures, so the run that nobody is
    watching makes two more, and the waits are the ones the constant names.
    """
    attempts, slept = _dying(monkeypatch, [4, 4])
    result = _retrying(tmp_path, "--retry-network")
    assert result.exit_code == 0, result.output
    assert len(attempts) == 3
    assert slept == list(cli.NETWORK_RETRY_WAITS)


def test_the_retry_is_bounded_and_keeps_the_exit_code(tmp_path: Path, monkeypatch) -> None:
    """An upstream that stays down ends the run as exit 4, after three attempts and no more."""
    attempts, _ = _dying(monkeypatch, [4, 4, 4, 4, 4])
    result = _retrying(tmp_path, "--retry-network")
    assert result.exit_code == 4
    assert len(attempts) == 1 + len(cli.NETWORK_RETRY_WAITS)


def _answer(status: int) -> httpx.HTTPStatusError:
    request = httpx.Request("GET", "https://www.nsi.bg/statistical-data/99")
    return httpx.HTTPStatusError(
        f"HTTP {status}", request=request, response=httpx.Response(status, request=request)
    )


@pytest.mark.parametrize(
    ("met", "code"),
    [
        (_answer(503), 5),
        (_answer(429), 5),
        (_answer(403), 5),
        (httpx.ConnectTimeout("timed out"), 5),
        (_answer(404), 4),
        (_answer(410), 4),
        (httpx.ConnectError("[SSL: CERTIFICATE_VERIFY_FAILED] unable to get issuer"), 4),
    ],
    ids=lambda value: str(value)[:40],
)
def test_an_unattended_run_tells_an_outage_from_a_failure_of_ours(
    tmp_path: Path, monkeypatch, met: Exception, code: int
) -> None:
    """НСИ served its own 503 page for three days and the owner was mailed «investigate».

    A publisher that does not answer is 5, which `refresh.yml` ends green on. A
    file that moved and a certificate we cannot check are 4 and stay red: nobody
    but us mends either. By hand both are 4, as every arm exits.
    """

    def unreachable(*_args, **_kwargs):
        raise met

    monkeypatch.setattr(cli, "fetch_region_salaries_eu", unreachable)
    monkeypatch.setattr(cli.time, "sleep", lambda _seconds: None)
    args = ["refresh", "--source", "region-salary", "--out", str(tmp_path)]
    assert CliRunner().invoke(cli.main, [*args, "--retry-network"]).exit_code == code
    assert CliRunner().invoke(cli.main, args).exit_code == 4


@pytest.mark.parametrize("code", [2, 3])
def test_a_gate_or_a_changed_upstream_is_never_tried_again(
    tmp_path: Path, monkeypatch, code: int
) -> None:
    """The same payload fails the same gate a minute later; trying again only delays the red."""
    attempts, slept = _dying(monkeypatch, [code, 0])
    result = _retrying(tmp_path, "--retry-network")
    assert result.exit_code == code
    assert (len(attempts), slept) == (1, [])


def test_a_run_by_hand_meets_a_network_failure_once(tmp_path: Path, monkeypatch) -> None:
    """имот.bg answers a cloud address with a 403 that four minutes will not change."""
    attempts, slept = _dying(monkeypatch, [4, 0])
    result = _retrying(tmp_path)
    assert result.exit_code == 4
    assert (len(attempts), slept) == (1, [])


def test_the_refresh_workflow_asks_for_the_retry() -> None:
    """The flag is opt-in, so a workflow that drops it is back to one attempt, silently."""
    workflow = (
        Path(__file__).resolve().parents[2] / ".github" / "workflows" / "refresh.yml"
    ).read_text("utf-8")
    step = next(
        block
        for block in re.split(r"^      - name: ", workflow, flags=re.M)
        if block.startswith("Run pipeline")
    )
    command = [line.strip() for line in step.splitlines() if not line.lstrip().startswith("#")]
    assert "--retry-network \\" in command, "the flag is named in a comment and passed nowhere"


def test_an_unknown_source_exits_2_and_says_what_the_real_ones_are(tmp_path: Path, called) -> None:
    """Silence on a typo would read as success and publish nothing, which is worse.

    The rejection comes from `--source`'s `click.Choice`, before `refresh()` is
    entered — which is why the message lists every valid source rather than only
    naming the bad one. `refresh()` keeps its own `else: unknown source` branch
    for a direct call from Python, and that branch is unreachable through the
    CLI; do not delete it to chase the coverage line, and do not expect it here.
    """
    result = _run(tmp_path, "hicp-categories")
    assert result.exit_code == 2, result.output
    assert "invalid value for '--source'" in result.output.lower()
    for source in ARMS:
        assert source in result.output, f"the error does not offer `{source}` as an alternative"
    assert called == []


def test_the_output_directory_is_created_before_any_arm_runs(tmp_path: Path, called) -> None:
    """A refresh into a fresh checkout must not fail on a missing directory."""
    target = tmp_path / "does" / "not" / "exist"
    result = _run(target, "payroll")
    assert result.exit_code == 0, result.output
    assert target.is_dir()


# The workflow that refreshes an arm, or the reason there is none.
#
# `city-price` is the whole exception list and it is not an oversight:
# `имот.bg` answers a datacenter IP with a 403, so the arm cannot run on a
# hosted runner at all and is refreshed from an ordinary Bulgarian connection
# by hand (`docs/data-sources.md` §"Where you fetch from is part of the
# connector's design"). Anything else added here needs a reason of that kind —
# "not written yet" is the state this test exists to fail on.
REFRESHED_BY_HAND = {"city-price"}


def test_every_arm_is_either_scheduled_or_named_as_manual() -> None:
    """An arm with no workflow and no exception is a payload that never updates.

    `--source all` reaching every arm proves the dispatcher is complete; it says
    nothing about whether anything ever CALLS it. A connector can be written,
    gated, wired into `all`, published once — and then sit at that first
    `as_of` forever, because the file that would fire it monthly was never
    added. Nothing else notices in time: CI does not refresh, a green pipeline
    run is a run that happened, and the freshness check reports the age of a
    payload rather than the absence of a schedule. The staleness banner is the
    backstop, and by then a reader has already been shown the stale figure.

    So the reconciliation is the test, in both directions. A workflow naming a
    source the CLI does not offer is the same defect from the other side: it
    fails every month with an invalid `--source`, in a scheduled run nobody
    watches.
    """
    workflow_dir = Path(__file__).resolve().parents[2] / ".github" / "workflows"
    scheduled = {
        match.group(1)
        for path in workflow_dir.glob("refresh-*.yml")
        for match in [re.search(r"^\s+source:\s*(\S+)\s*$", path.read_text("utf-8"), re.M)]
        if match
    }

    unscheduled = sorted(set(ARMS) - scheduled - REFRESHED_BY_HAND)
    assert not unscheduled, (
        f"no refresh workflow fires {unscheduled}, and nothing names them manual. "
        f"Add .github/workflows/refresh-<source>.yml, or put the source in "
        f"REFRESHED_BY_HAND with the reason it cannot run on a runner."
    )

    unknown = sorted(scheduled - set(ARMS))
    assert not unknown, (
        f"a refresh workflow passes --source {unknown}, which the CLI does not "
        f"accept. That run fails on click's own validation, monthly, unwatched."
    )


def test_every_workflow_that_commits_does_so_under_an_identity() -> None:
    """A runner has no git identity, so `git commit` there aborts with exit 128.

    It aborts at the end of the job, after the install, the live fetch and a
    correct payload written to disk — so every step before it is green and the
    one thing the run exists to do is the one thing that does not happen. On a
    cron, that is a month of a payload not publishing and a red mark nobody is
    looking at.

    The assertion is that the two live in the SAME `run:` block, which is the
    only arrangement that cannot come apart: a separate configure step can be
    moved, renamed, made conditional or dropped while the commit step still
    reads as complete on its own.
    """
    workflows = Path(__file__).resolve().parents[2] / ".github" / "workflows"
    committing = {
        (path.name, block)
        for path in workflows.glob("*.yml")
        for block in re.split(r"^      - name: ", path.read_text("utf-8"), flags=re.M)
        if re.search(r"^\s+git commit\b", block, re.M)
    }
    assert any(name == "refresh.yml" for name, _ in committing), (
        "no step in refresh.yml runs `git commit` — has the publish path moved?"
    )
    for file, block in committing:
        name = f"{file}: {block.splitlines()[0].strip()}"
        assert re.search(r"^\s+git config user\.email\b", block, re.M), (
            f"the `{name}` step commits without setting user.email in the same block. "
            f"A runner carries no identity: git aborts with exit 128 after the work it "
            f"commits is already done."
        )
        assert re.search(r"^\s+git config user\.name\b", block, re.M), (
            f"the `{name}` step commits without setting user.name in the same block."
        )


def test_what_builds_the_package_is_the_locked_one() -> None:
    """pip builds in isolation unless told not to, and isolation ignores the lock.

    `pip install -e .` then downloads the newest setuptools with no hash and runs
    it, in the refresh job among others, which holds a token that can push. The
    second half is `make lock` losing its flag: the installs would then build
    with whatever setuptools the runner's image carries.
    """
    root = Path(__file__).resolve().parents[2]
    installs = [
        (path.name, line.strip())
        for path in [*(root / ".github" / "workflows").glob("*.yml"), root / "Makefile"]
        for line in path.read_text("utf-8").splitlines()
        if re.search(r"pip install\b.*\s-e\s", line)
    ]
    assert {"refresh.yml", "audit.yml", "ci.yml", "Makefile"} <= {name for name, _ in installs}
    for name, line in installs:
        assert "--no-build-isolation" in line and "--no-deps" in line, f"{name}: {line}"

    pyproject = tomllib.loads((root / "pipeline" / "pyproject.toml").read_text("utf-8"))
    for requirement in pyproject["build-system"]["requires"]:
        package = re.match(r"[\w-]+", requirement).group()
        for lock in ("requirements.txt", "requirements-dev.txt"):
            text = (root / "pipeline" / lock).read_text("utf-8")
            assert re.search(rf"^{package}==\S+ \\\n\s+--hash=", text, re.M), (
                f"{lock} does not pin {package}, which builds the package"
            )


def test_every_refresh_arm_hands_the_reusable_workflow_its_push_key() -> None:
    """A reusable workflow sees only the secrets its caller passes.

    `refresh.yml` takes PUSH_DEPLOY_KEY as optional, because a refresh without
    it still publishes. So an arm that drops the line is not an error anywhere:
    its runs go green, `ci-push` skips, and every pull request it opens waits on
    required checks that nothing starts.
    """
    workflows = Path(__file__).resolve().parents[2] / ".github" / "workflows"
    callers = [
        path
        for path in sorted(workflows.glob("*.yml"))
        if "uses: ./.github/workflows/refresh.yml" in path.read_text("utf-8")
    ]
    assert callers, "no workflow calls refresh.yml — has the arm layout moved?"
    for path in callers:
        assert re.search(
            r"^    secrets:\n      PUSH_DEPLOY_KEY: \$\{\{ secrets\.PUSH_DEPLOY_KEY \}\}$",
            path.read_text("utf-8"),
            re.M,
        ), f"{path.name} calls refresh.yml without passing PUSH_DEPLOY_KEY."


def test_data_pr_skips_exactly_the_committer_the_refresh_bot_commits_as() -> None:
    """The deploy key's push in `ci-push` reaches data-pr.yml like a person's.

    data-pr.yml labels a head commit with no `Refresh-Flags:` trailer
    `needs-review`, and a refresh bot commit carries none, so it tells the two
    apart by committer. Rename the identity in refresh.yml alone and every bot
    refresh is held for a person, with every run green.
    """
    workflows = Path(__file__).resolve().parents[2] / ".github" / "workflows"
    names = set(
        re.findall(
            r'git config user\.name "([^"]+)"', (workflows / "refresh.yml").read_text("utf-8")
        )
    )
    assert len(names) == 1, f"refresh.yml commits under {sorted(names)}, expected one name"
    skipped = re.findall(
        r"github\.event\.head_commit\.committer\.name != '([^']+)'",
        (workflows / "data-pr.yml").read_text("utf-8"),
    )
    assert skipped == list(names), (
        f"data-pr.yml skips committer {skipped}, but refresh.yml commits as {sorted(names)}."
    )


def test_every_arm_that_fetches_bnb_is_given_the_intermediate() -> None:
    """`www.bnb.bg` does not always send its intermediate, and the fix is per arm.

    `refresh.yml` appends the missing GeoTrust link to certifi's bundle under an
    `if:` naming the arms, so an arm that fetches БНБ and is not named runs the
    same handshake without it. That is green for exactly as long as БНБ's edge
    happens to serve a full chain, and then exits 4 with no rate at all — the
    failure the step exists to remove, arriving at the arm nobody listed. It was
    `credit`, whose two workbooks are the same host as `mortgage`'s.

    Derived from the imports rather than from a list: a third arm reaching
    `sources/bnb.py` has to be named in that condition, and this is what says so.
    """
    package = Path(__file__).resolve().parents[1] / "src" / "vyarno_pipeline"
    tree = ast.parse((package / "cli.py").read_text("utf-8"))

    from_bnb = {
        alias.asname or alias.name
        for node in ast.walk(tree)
        if isinstance(node, ast.ImportFrom) and node.module == "vyarno_pipeline.sources.bnb"
        for alias in node.names
    }
    arm_of = {handler: source for source, handler in ARMS.items()}
    fetches_bnb = {
        arm_of[node.name]
        for node in ast.walk(tree)
        if isinstance(node, ast.FunctionDef) and node.name in arm_of
        if {n.id for n in ast.walk(node) if isinstance(n, ast.Name)} & from_bnb
    }
    assert fetches_bnb, "no arm imports from sources/bnb.py — has the connector moved?"

    workflow = (
        Path(__file__).resolve().parents[2] / ".github" / "workflows" / "refresh.yml"
    ).read_text("utf-8")
    step = next(
        block for block in re.split(r"^      - name: ", workflow, flags=re.M) if "certifi" in block
    )
    condition = next(line for line in step.splitlines() if line.strip().startswith("if:"))
    missing = sorted(arm for arm in fetches_bnb if f"'{arm}'" not in condition)
    assert not missing, (
        f"{missing} fetch(es) www.bnb.bg but the certificate step's condition does "
        f"not name them: {condition.strip()}"
    )


#: SHA-256 of the DER of `pipeline/certs/geotrust-ev-rsa-ca-g2.pem`: GeoTrust EV
#: RSA CA G2, serial 0D601262C8A7721A6EAB0361E5619580, signed by DigiCert Global
#: Root G2, valid to 2030-07-02. `docs/sources/bnb.md` §"TLS setup" says how to
#: replace it.
BNB_INTERMEDIATE_SHA256 = "2d140f20b8a96e2b4d2f1cc5aca5e5a1e7dc56a7491e510906960f38d2d21aef"


def test_the_bnb_intermediate_is_the_committed_one_and_verified_before_it_is_trusted() -> None:
    """What is appended to the trust store is a root for every fetch the arm makes.

    The leaf names its issuer at an AIA URL, which is plain HTTP: anyone on the
    path of that one request can answer with a certificate of their own, and
    then answer for `www.bnb.bg` in a job that pushes a payload that merges
    itself. So the certificate is a file in the tree, held here to
    the fingerprint of the one DigiCert issued, and each workflow has to verify
    it against certifi's roots BEFORE the line that appends it. One certificate
    and no more: a second block in the file would be trusted with the first and
    hashed by nothing.
    """
    root = Path(__file__).resolve().parents[2]
    relative = "pipeline/certs/geotrust-ev-rsa-ca-g2.pem"
    pem = (root / relative).read_text("ascii")

    assert pem.count("-----BEGIN CERTIFICATE-----") == 1, "exactly one certificate"
    fingerprint = hashlib.sha256(ssl.PEM_cert_to_DER_cert(pem.strip())).hexdigest()
    assert fingerprint == BNB_INTERMEDIATE_SHA256, (
        f"{relative} is not the pinned intermediate (sha256 {fingerprint})."
    )

    for name in ("refresh.yml", "audit.yml"):
        workflow = (root / ".github" / "workflows" / name).read_text("utf-8")
        step = next(
            block
            for block in re.split(r"^      - name: ", workflow, flags=re.M)
            if "certifi" in block
        )
        ran = [line.strip() for line in step.splitlines() if not line.lstrip().startswith("#")]
        verified = [i for i, line in enumerate(ran) if line.startswith("openssl verify ")]
        appended = [i for i, line in enumerate(ran) if '>> "$BUNDLE"' in line]
        assert f"PEM={relative}" in ran, f"{name} does not trust the committed file"
        assert len(appended) == 1 and ran[appended[0]] == 'cat "$PEM" >> "$BUNDLE"', (
            f"{name} appends something other than the committed file: {ran}"
        )
        assert verified and verified[0] < appended[0], (
            f"{name} appends the certificate before verifying it, or never verifies it"
        )
        assert '-CAfile "$BUNDLE" "$PEM"' in ran[verified[0]], ran[verified[0]]
        assert "set -euo pipefail" in ran, f"{name}: a failed verify must stop the step"
        fetched = [line for line in ran if "http://" in line or "cacerts" in line]
        assert not fetched, f"{name} still downloads a certificate to trust: {fetched}"


def test_neither_workflow_decides_for_itself_how_old_is_too_old() -> None:
    """Both age checks read the manifest's cadence, and neither carries a number.

    `refresh.yml` lists the other payloads that have gone quiet in the
    pull-request body so a reviewer sees what a reader would see;
    `freshness-check.yml` fails the weekly run on the same line. A literal in
    either is wrong in a way that reports green: **one threshold cannot serve
    these rhythms.** HICP is monthly, the Eurostat property cubes and НСИ's wage
    tables are quarterly, and the SES ladder behind `salary_dist` is
    disseminated every four years — so a flat thirty days reports a healthy
    quarterly payload stale for sixty-one days of every ninety-one and
    `salary_dist` for all but a month of four. An alert wrong two weeks in three
    is one nobody opens, and it is the only thing watching for a refresh arm
    that has quietly stopped firing.

    Holding the two to each other is not enough: a number they agree on still drifts from the manifest both of them are
    describing. So each has to READ `payload-cadence.mjs`, which prints
    `PAYLOADS`' own `cadenceDays`. The site's banner is the same table at 1.5×
    (`view/freshness.js#payloadStatus`), which is the headroom between the alert
    and anything a reader sees.
    """
    root = Path(__file__).resolve().parents[2]
    workflow_dir = root / ".github" / "workflows"

    emitter = root / "site" / "scripts" / "payload-cadence.mjs"
    assert emitter.exists(), (
        f"{emitter} is gone. Both workflows shell out to it for the per-payload "
        f"cadence; without it each has to carry its own number again."
    )

    for name in ("refresh.yml", "freshness-check.yml"):
        text = (workflow_dir / name).read_text("utf-8")
        assert "payload-cadence.mjs" in text, (
            f"{name} does not read the payload manifest's cadence. A threshold it "
            f"picks for itself cannot serve a monthly release and a four-yearly "
            f"survey at once, and it fails by crying stale on healthy data."
        )
        literal = re.findall(r"^\s*threshold_days = (\d+)\s*$", text, re.M)
        assert not literal, (
            f"{name} assigns threshold_days = {literal[0]} rather than reading it "
            f"per payload. That is the shape this test exists to keep out: it is "
            f"silently wrong for every payload whose upstream is not monthly."
        )


def test_only_the_weekly_alert_allows_for_a_release_that_slipped() -> None:
    """`--alert` is asked for by the alert, and by nothing a reader's view rests on.

    Two releases of a monthly series come 29 to 36 days apart, so
    `freshness-check.yml` asks `payload-cadence.mjs` for the line a week past
    the cadence; without the flag it reports the upstream's calendar as an arm
    that stopped, which is the alert nobody opens. The pull-request body means
    the cadence itself: a reviewer is shown what the page shows a reader.
    """
    workflows = Path(__file__).resolve().parents[2] / ".github" / "workflows"

    def asks(name: str) -> list[str]:
        lines = (workflows / name).read_text("utf-8").splitlines()
        return [
            line.split("payload-cadence.mjs")[1].split(">")[0].strip()
            for line in lines
            if "payload-cadence.mjs" in line and not line.lstrip().startswith("#")
        ]

    assert asks("freshness-check.yml") == ["--alert"]
    assert asks("refresh.yml") == [""]


def test_a_refresh_that_did_not_merge_itself_is_named_the_next_day() -> None:
    """Every arm but one opens a PR, and a payload reaches a reader through a merge.

    A refresh PR merges itself on green CI within minutes, so one a day old is
    red or was never armed, and it is a figure no reader is getting. A label
    `automerge.py` holds is a person's decision and is passed over, so the two
    lists have to be one.

    This workflow may read the pull requests and may never take a write scope
    over them: what merges is `automerge.py` under branch protection, and a
    report that could also merge would be a second, unguarded route to `main`.
    """
    text = (
        Path(__file__).resolve().parents[2] / ".github" / "workflows" / "freshness-check.yml"
    ).read_text("utf-8")
    job = text.split("\n  waiting:\n")[1].split("\n  deployed:\n")[0]
    # `watcher` starts a run and touches no pull request: its scope is its own.
    reports = text.replace(text.split("\n  watcher:\n")[1].split("\n\n")[0], "")

    assert "pulls.list" in job and "days >= 1) core.setFailed(" in job
    # Held is a person's decision for a week, and then one nobody has taken: the
    # figures behind the label are as unread as those behind a red run.
    assert "if (held && days >= 7) core.setFailed(" in job
    held = re.search(r"const HELD = \[(.+)\];", job)
    assert held and set(re.findall(r"'([^']+)'", held[1])) == HOLD_LABELS
    assert re.search(r"^\s+pull-requests: read\s*$", job, re.M), (
        "the waiting job does not take `pull-requests: read`, so it can see nothing."
    )
    assert not re.search(r": write\s*$", reports, re.M), (
        "freshness-check.yml has taken a write scope. This workflow reports what "
        "has not merged; it must not become a second route to main beside "
        "automerge.py (docs/architecture.md)."
    )
    for forbidden in ("pulls.merge", "enablePullRequestAutoMerge", "gh pr merge"):
        assert forbidden not in text, (
            f"freshness-check.yml calls {forbidden}. Merging belongs to "
            f"automerge.py, which arms only a PR branch protection is holding; "
            f"a report that merges skips that guard."
        )


def test_the_live_site_is_asked_on_a_schedule_and_no_job_hides_another() -> None:
    """A deploy the host failed, and a script its dashboard added, raise no run.

    `main` carries the new figures and every check here is green while readers
    keep the old ones, so `freshness-check.yml` asks the origin: `deployed`
    daily, because a week is too long to serve stale figures unnoticed, and
    `headers` weekly beside the payload ages. `visits` is daily too, because a
    day the counter missed cannot be counted later, and `waiting`, because a
    refresh nobody merged is a figure a day late. Each is its own job with no
    `needs:`, so a dashboard finding that stays red for weeks cannot stand in
    for a failed deploy. The daily cron is told apart by comparing
    `github.event.schedule` with its own text, which breaks in silence when one
    of the two strings is edited: every job would then answer every tick, or
    the daily one would start nothing.

    `ci.yml` is here for the same reason. A merge by the workflow token starts
    no run, so its weekly cron is the only thing that checks `main` between two
    pushes by a person.
    """
    workflows = Path(__file__).resolve().parents[2] / ".github" / "workflows"
    text = (workflows / "freshness-check.yml").read_text("utf-8")
    crons = re.findall(r'^\s+- cron: "([^"]+)"\s*$', text, re.M)
    jobs = dict(
        zip(
            re.findall(r"^  (\w+):\s*$", text.split("\njobs:\n")[1], re.M),
            re.split(r"^  \w+:\s*$", text.split("\njobs:\n")[1], flags=re.M)[1:],
            strict=True,
        )
    )
    ran = {
        name: "\n".join(line for line in body.splitlines() if not line.lstrip().startswith("#"))
        for name, body in jobs.items()
    }

    assert "check-live-version.mjs" in ran["deployed"]
    assert "check:headers" in ran["headers"]
    assert "check-live-visits.mjs" in ran["visits"]
    for name, body in ran.items():
        assert "needs:" not in body, f"{name} waits on another job, which can hide it"
    for name in ("deployed", "headers", "visits"):
        assert "ref: main" in ran[name], f"{name} must compare the origin with main"

    skipped = {
        name: re.findall(r"^    if: github\.event\.schedule != '([^']+)'\s*$", body, re.M)
        for name, body in ran.items()
    }
    for name in ("deployed", "visits", "waiting"):
        assert skipped[name] == [], f"{name} must answer every trigger"
    assert skipped["check"] == skipped["headers"], skipped
    assert len(skipped["check"]) == 1, skipped
    assert skipped["check"][0] in crons, (
        f"the weekly jobs skip {skipped['check'][0]!r}, which is not one of the "
        f"crons this workflow declares ({crons}), so they answer the daily tick too"
    )
    assert len(crons) == 2, f"one weekly cron and one daily, not {crons}"

    ci = (workflows / "ci.yml").read_text("utf-8")
    triggers = ci.split("\non:\n")[1].split("\npermissions:")[0]
    for trigger in ("push:", "pull_request:", "workflow_dispatch:", "schedule:"):
        assert re.search(rf"^  {trigger}\s*$", triggers, re.M), f"ci.yml lost `{trigger}`"
    assert re.search(r'^    - cron: "\d+ \d+ \* \* \d"\s*$', triggers, re.M), (
        "ci.yml's schedule is no longer one weekly cron"
    )


def test_what_waits_for_a_person_is_asked_weekly_and_holds_back_no_figure() -> None:
    """A date only a person can move is in no required check, and is in a mail.

    `payroll.calendar_gap`, `hand_reads_due` and `verify:dates` are tested where
    they live, and a function nothing schedules warns nobody. All three read the
    date, so inside a required check any of them would hold back every data
    refresh over an act, a text or a file the data has nothing to do with: CI
    asks in a job of its own, and the Monday run is the one that tells somebody.
    Each step runs whatever the one before it found, or a red one hides the next.
    The five required names are the ones branch protection waits for.
    """
    workflows = Path(__file__).resolve().parents[2] / ".github" / "workflows"
    ci = (workflows / "ci.yml").read_text("utf-8")
    job = ci.split("\n  calendar:\n")[1].split("\n  data:\n")[0]
    assert "pytest -q -m calendar" in job and "continue-on-error: true" in job
    assert "npm run verify:dates" in job
    assert ci.count("-m calendar") == 1 and ci.count("verify:dates") == 1
    name = re.search(r"name: (.+)", job)[1]
    required = ci.split("THESE FIVE `name:` VALUES")[1].split("# A renamed job")[0]
    assert name not in required and required.count(" · ") == 5

    text = (workflows / "freshness-check.yml").read_text("utf-8")
    check = text.split("\n  check:\n")[1].split("\n  waiting:\n")[0]
    steps = re.split(r"^      - name: ", check, flags=re.M)
    for asked, fails in (
        ("payload-cadence.mjs --alert", "sys.exit(1 if old else 0)"),
        ("calendar_gap(today), *hand_reads_due(today)", "sys.exit(1 if owed else 0)"),
        ("run: node --test site/scripts/verify_tree_dates.mjs\n", ""),
    ):
        step = next((step for step in steps if asked in step), None)
        assert step, f"the Monday run no longer asks `{asked}`"
        assert fails in step, f"`{asked}` can answer and leave the run green"
        assert "if: always()" in step or step is steps[2], f"a red step hides `{asked}`"


def test_every_payload_an_arm_writes_is_owned_by_that_arm() -> None:
    """A payload whose stem does not match its arm never publishes, and CI goes green.

    A refresh works out which files it owns from the `--source` name it was
    given, so the failure this leaves is the worst-behaved one in the pipeline:
    an arm writes a correct, fully-gated payload to disk, the run finds nothing
    of its own changed, the commit and the pull request are skipped, and it
    reports a successful refresh. The payload sits at its first `as_of` for ever
    and the only thing that ever notices is the staleness banner, months later,
    in front of a reader.

    `refresh_report.owns` is called rather than restated: a test carrying its own
    copy of the rule passes whatever the rule does. `hicp` is why it is a prefix
    rather than an equality — one arm, two files. `house-market` is the same
    shape and the reason this test exists: `housing_structure.json` was the
    natural name for its second payload and is owned by no arm at all.
    """
    for source, payloads in sorted(ARM_PAYLOADS.items()):
        for filename in payloads:
            assert owns(source, filename.removesuffix(".json")), (
                f"`--source {source}` writes {filename}, which no arm claims. "
                f"That run publishes nothing and still reports success."
            )


def test_the_payload_table_names_every_arm() -> None:
    """Otherwise an arm added without a payload row is checked by nothing above."""
    assert sorted(ARM_PAYLOADS) == sorted(ARMS), (
        "ARM_PAYLOADS and ARMS disagree about which arms exist, so one of the "
        "two tests above is silently skipping an arm."
    )


def test_the_refresh_workflow_asks_the_pipeline_whether_anything_really_changed() -> None:
    """The decision that opens a pull request is code this repository runs.

    A payload differing only by when it was fetched is not a data refresh, and
    the check that says so has to be able to be WRONG in a test. Written into the
    workflow it cannot: `make check` does not run GitHub Actions, so the only
    thing a test can do with a heredoc is read it and agree with it — which a
    strip that drops the run date at the top level of a payload and nowhere else
    passes comfortably, while opening a pull request whose whole diff is dates.

    So the workflow may call `refresh-report` and may not carry a second copy of
    the decision. `test_refresh_report.py` is what holds the decision itself, on
    the real payloads.

    The output names are checked in the same place because they are the seam: a
    key renamed on one side leaves the commit step reading an empty string, which
    is not `yes`, so the arm goes quiet and every run reports success.
    """
    workflow = (
        Path(__file__).resolve().parents[2] / ".github" / "workflows" / "refresh.yml"
    ).read_text("utf-8")

    assert "vyarno-pipeline refresh-report" in workflow, (
        "refresh.yml no longer asks the pipeline whether the upstream republished. "
        "A comparison written in YAML is executed by nothing in this repository."
    )
    for copied in ("RUN_STAMPED", "git show origin/main", "json.load"):
        assert copied not in workflow, (
            f"refresh.yml carries `{copied}`, so the workflow is deciding for "
            f"itself again. Two copies of this rule means the tested one is not "
            f"necessarily the one that runs."
        )

    emitted = set()
    for report in (
        Report(as_of="2026-08-21", real_change=True, changed=("hicp.json",), stale=("x (9d)",)),
        Report(as_of="unknown", real_change=False, changed=(), stale=()),
    ):
        emitted |= set(re.findall(r"^([a-z_]+)(?:=|<<)", github_output(report), re.M))

    referenced = set(re.findall(r"steps\.meta\.outputs\.([a-z_]+)", workflow))
    missing = sorted(referenced - emitted)
    assert not missing, (
        f"refresh.yml reads {missing} off the report step, and `refresh-report` "
        f"writes no such output. The step that reads it sees an empty string."
    )


def test_nothing_commits_pushes_or_opens_a_pull_request_without_a_real_change() -> None:
    """The answer is only worth having if the publishing steps are gated on it.

    This is the half that lives in the workflow and nowhere else. The comparison
    can be perfect and a run still opens a pull request over two changed dates,
    because the step that commits ran anyway — and the diff a reviewer is then
    asked to look at contains no number at all.
    """
    workflow = (
        Path(__file__).resolve().parents[2] / ".github" / "workflows" / "refresh.yml"
    ).read_text("utf-8")

    publishing = [
        block
        for block in re.split(r"^      - name: ", workflow, flags=re.M)
        if re.search(r"^\s+git commit\b|^\s+git push\b|pulls\.create", block, re.M)
    ]
    assert len(publishing) >= 3, (
        f"expected the commit, the push and the pull request to be three separate "
        f"steps; found {len(publishing)}. Has the publish path moved?"
    )
    for block in publishing:
        name = block.splitlines()[0].strip()
        assert "real_change == 'yes'" in block, (
            f"the `{name}` step runs whatever the comparison decided, so a run that "
            f"re-read the same figures still publishes them."
        )


def test_a_red_ci_run_on_a_data_branch_is_run_again_by_name_and_only_once() -> None:
    """`workflow_run` finds a workflow by its `name:`, and one that matches nothing never fires.

    A rename would leave a layout test that slipped holding a new figure until a
    person looks, with nothing red to say why. The attempt is what stops a page
    that is really broken from being run for ever.
    """
    workflows = Path(__file__).resolve().parents[2] / ".github" / "workflows"
    ci = re.search(r"^name: (.+)$", (workflows / "ci.yml").read_text("utf-8"), re.M)[1]
    text = (workflows / "rerun-data-ci.yml").read_text("utf-8")
    assert f"workflows: [{ci}]" in text and 'branches: ["data/**"]' in text
    again, tell = text.split("\n  again:\n")[1].split("\n  tell:\n")
    assert "workflow_run.conclusion == 'failure'" in again
    assert "workflow_run.run_attempt == 1" in again
    assert re.findall(r"^ +(\S+: write)$", again, re.M) == ["actions: write"]
    assert "actions/checkout" not in again
    # The run that says so starts nothing, and waits for the second failure.
    assert re.findall(r"^ +(\S+: write)$", tell, re.M) == ["issues: write"]
    assert "workflow_run.run_attempt > 1" in tell and "--code tests" in tell
