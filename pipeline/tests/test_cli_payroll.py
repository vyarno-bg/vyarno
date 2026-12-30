"""`refresh --source payroll` end to end, on the committed ДВ pages.

The arm opens the ТЗПБ appendix and the act each cited figure is printed in,
and every one of those pages is a fixture, so the whole arm runs offline. What is held here is the exit code of each
way it can refuse (2 = the appendix no longer fits the table, 3 = the gate),
and that a refusal leaves nothing on disk.
"""

from datetime import date
from pathlib import Path

import httpx
import pytest
from click.testing import CliRunner

from vyarno_pipeline import benefits, cli, clock, tax_rules
from vyarno_pipeline.payroll import BG_PAYROLL_TABLE, NSI_SECTION_DIVISIONS
from vyarno_pipeline.sources import dv

FIXTURES = Path(__file__).parent / "fixtures"
PAGES = {
    "244982": ("dv_zbdoo_2026_tzpb.html", "dv_tax_244982.html"),
    "248405": ("dv_zbdoo_2027_benefits.html", "dv_tax_248405.html"),
    "238961": ("dv_pms_243_2025_min_wage.html",),
    "4611": ("dv_zddfl_2007_flat_tax.html", "dv_tax_4611.html"),
}

PUBLISHED = ["payroll.json", "payroll_benefits.json", "payroll_tax_rules.json"]

#: Inside the term of the entry the committed page belongs to, so the citation
#: the arm verifies the fetch against is that page's own.
PINNED_TODAY = date(2026, 9, 1)


@pytest.fixture(autouse=True)
def _offline_on_the_day_the_page_is_in_force(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(clock, "today", lambda: PINNED_TODAY)

    def page(url: str) -> str:
        material = url.split("=")[1]
        cuts = PAGES.get(material, (f"dv_tax_{material}.html",))
        return "".join((FIXTURES / cut).read_text("utf-8") for cut in cuts)

    monkeypatch.setattr(dv, "_get_page", page)


def _run(tmp_path: Path):
    return CliRunner().invoke(cli.main, ["refresh", "--source", "payroll", "--out", str(tmp_path)])


def _fetch_then(monkeypatch: pytest.MonkeyPatch, spoil) -> None:
    """Let the real connector parse the page, then spoil what it returned."""
    real = cli.fetch_tzpb_appendix

    def fetched(*args, **kwargs):
        table = real(*args, **kwargs)
        spoil(table["activities"])
        return table

    monkeypatch.setattr(cli, "fetch_tzpb_appendix", fetched)


def test_the_committed_appendix_publishes(tmp_path: Path) -> None:
    result = _run(tmp_path)
    assert result.exit_code == 0, result.output
    assert sorted(p.name for p in tmp_path.iterdir()) == PUBLISHED


def test_an_act_is_opened_once_a_run_however_often_it_is_cited_or_retried(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """ДВ drop a runner's connections, a minute each, and the step has fourteen.

    On 2026-12-30 it ran out of them asking for the same 12 acts 31 times.
    """
    real, asked = dv._get_page, []

    def page(url: str) -> str:
        asked.append(url)
        if len(asked) == 5:
            raise httpx.ConnectError("refused")
        return real(url)

    monkeypatch.setattr(dv, "_get_page", page)
    monkeypatch.setattr(cli, "NETWORK_RETRY_WAITS", (0.0, 0.0))
    args = ["refresh", "--source", "payroll", "--retry-network", "--out", str(tmp_path)]
    result = CliRunner().invoke(cli.main, args)

    assert result.exit_code == 0, result.output
    assert "trying again" in result.output
    # The refused one twice, and nothing the first attempt had read a second time.
    assert sorted(asked) == sorted([*set(asked), asked[4]])
    assert len(set(asked)) > 5


def test_a_rate_outside_the_statutory_span_stops_at_the_gate(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The connector refuses such a row itself; the gate is what holds if it stops."""

    def spoil(activities: dict) -> None:
        next(iter(activities.values()))["rate_pct"] = 1.5

    _fetch_then(monkeypatch, spoil)
    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "GATE FAILED" in result.output and "ТЗПБ spans" in result.output
    assert not list(tmp_path.iterdir())


def test_a_benefit_the_act_does_not_print_stops_before_either_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The amounts are typed, so the act is opened and has to say them."""
    act = benefits.BG_BENEFITS_TABLE[0]["act"]
    monkeypatch.setitem(act, "quote", act["quote"].replace("54,78", "54,87"))
    result = _run(tmp_path)

    assert result.exit_code == 2, result.output
    assert "ЗБДОО 2026 чл. 11 и 12" in result.output and "does not contain" in result.output


def test_a_relief_the_act_does_not_print_stops_before_either_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The sums are typed, so the act is opened and has to say them."""
    act = tax_rules.BG_CHILD_RELIEF_TABLE[0]["act"]
    monkeypatch.setitem(act, "quote", act["quote"].replace("3 067,75", "3 076,75"))
    result = _run(tmp_path)

    assert result.exit_code == 2, result.output
    assert "ЗДБРБ 2026" in result.output and "does not contain" in result.output
    assert not list(tmp_path.iterdir())


def test_an_appendix_missing_a_mapped_division_exits_2(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    mapped = next(iter(NSI_SECTION_DIVISIONS.values()))[0]
    _fetch_then(monkeypatch, lambda activities: activities.pop(mapped))
    result = _run(tmp_path)

    assert result.exit_code == 2, result.output
    assert "payroll build failed" in result.output
    assert not (tmp_path / "payroll.json").exists()


def test_read_act_quotes_the_act_beside_the_table_and_writes_nothing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The January entry is a comparison a person makes, so both sides are printed.

    An act ДВ only list is refused rather than reported as touching nothing:
    until the morning of 22 December both of 2027's answered 200 with a title
    and no text.
    """
    fixtures = Path(__file__).parent / "fixtures"
    acts = {
        "244982": (fixtures / "dv_zbdoo_2026_clauses.html").read_text("utf-8"),
        "248405": (fixtures / "dv_zbdoo_2027_listed.html").read_text("utf-8"),
    }

    def _page(url: str) -> str:
        if (material := url.rpartition("=")[2]) not in acts:
            raise httpx.ConnectError("refused")
        return acts[material]

    monkeypatch.setattr(dv, "_get_page", _page)
    read = CliRunner().invoke(cli.main, ["read-act", "244982"])
    assert read.exit_code == 0, read.output
    ceiling = BG_PAYROLL_TABLE[-1]["max_insurable_income_eur"]
    assert f"ceiling €{ceiling:.2f}" in read.output and "pension 6.58% + 8.22%" in read.output
    assert "бр. 68 от 2026-07-28" in read.output and "– 2 300 евро.»" in read.output
    # The other act was not asked for, so what it sets is named as not read.
    assert "NOT FOUND in what was read: the health contribution." in read.output

    assert CliRunner().invoke(cli.main, ["read-act", "244982", "248405"]).exit_code == 2
    assert CliRunner().invoke(cli.main, ["read-act", "1"]).exit_code == 4
