"""Can the figure audit still fail, and does it still speak for every number?

The audit itself needs a network and is a command (`vyarno-pipeline audit`).
Offline there are three things to hold: that every number in `data/published/`
has somebody named behind it, that a figure which disagrees with its publisher
is named and nothing else is, and that the audit's own decoders read what the
publishers send.
"""

from __future__ import annotations

import ast
import copy
import json
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from click.testing import CliRunner

from vyarno_pipeline import audit, audit_book, cli
from vyarno_pipeline.audit import Answer, Refused, Retired

from .test_nsi import (
    _LATEST_PERIOD,
    _LATEST_Q1,
    _PRIOR_PERIODS,
    _build_edition,
    _build_sector_xlsx,
)

PUBLISHED = Path(__file__).resolve().parents[2] / "data" / "published"
FIXTURES = Path(__file__).parent / "fixtures"
PAYLOADS = audit.payloads(str(PUBLISHED))


@pytest.mark.parametrize("name", sorted(PAYLOADS))
def test_every_published_number_has_a_publisher_or_a_sum_behind_it(name: str) -> None:
    payload = PAYLOADS[name]
    book = audit_book.open_book(name, payload)
    paths = list(audit.numbers(payload))
    assert len(paths) == len(set(paths)), "two numbers share a path, so one goes unread"
    assert audit.unclaimed(book, payload)[0] == []
    claimed = {f.path for f in book.figures if f.value is not None} | {w[0] for w in book.worked}
    assert claimed - set(paths) <= {"classification.weights_ref_year", "shape.ref_year"}
    assert [w for w in book.worked if abs(w[1] - w[2]) > 1e-9] == []


def test_a_field_nobody_declared_is_unclaimed() -> None:
    payload = {**PAYLOADS["unemployment"], "youth_pct": 9.9}
    findings, _ = audit.audit({"unemployment": payload}, _publisher(PAYLOADS))
    assert [(f.verdict, f.path) for f in findings] == [("UNCLAIMED", "youth_pct")]


def test_the_audit_shares_no_code_with_what_it_audits() -> None:
    # A shared key table or decoder would agree with the connector by being it.
    for module in (audit, audit_book):
        tree = ast.parse(Path(module.__file__).read_text(encoding="utf-8"))
        ours = {n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and n.level}
        assert ours <= {"audit_book"}
        named = [a.name for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names]
        named += [n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and not n.level]
        assert not [m for m in named if m and m.startswith("vyarno_pipeline")]


# --- the comparison ----------------------------------------------------------

# Payloads published exactly as the publisher prints them, so a publisher that
# agrees with them can be written down from the book itself.
VERBATIM = ("unemployment", "eu_compare")
NOW = datetime(2026, 12, 22, 9, tzinfo=UTC)


def _publisher(published, stamp=None, change=None):
    """A stand-in publisher that agrees with `published` until `change` edits it."""
    answers: dict[audit_book.Table, Answer] = {}
    for name in VERBATIM:
        book = audit_book.open_book(name, published[name])
        for figure in book.figures:
            answer = answers.setdefault(figure.cells[0].table, Answer({}, stamp))
            if figure.value is not None:
                cell = figure.cells[0]
                answer.cells[cell.coords, cell.period] = figure.value
        for _, flag, cell in book.flags:
            if flag:
                answers[cell.table].flags[cell.coords, cell.period] = flag
    if change:
        change(answers)
    return lambda table, cells: answers[table]


def _audit(name, *, payload=None, stamp=None, change=None, asking=None):
    asking = asking or _publisher(PAYLOADS, stamp, change)
    findings, tallies = audit.audit({name: payload or PAYLOADS[name]}, asking, NOW)
    return findings, tallies, audit.report(findings, tallies)


@pytest.mark.parametrize("name", VERBATIM)
def test_a_publisher_that_agrees_holds_every_number(name: str) -> None:
    findings, [tally], (_, code) = _audit(name)
    assert findings == []
    assert tally.held == tally.numbers > 0
    assert code == 0


def test_one_wrong_figure_is_named_and_nothing_else_is() -> None:
    payload = copy.deepcopy(PAYLOADS["eu_compare"])
    payload["price_level"]["values"]["RO"] += 0.1
    findings, _, (lines, code) = _audit("eu_compare", payload=payload)
    assert [(f.verdict, f.path) for f in findings] == [("WRONG", "price_level.values.RO")]
    assert "tec00120" in findings[0].said and code == 3
    assert "eu_compare.json price_level.values.RO" in lines[0]


@pytest.mark.parametrize(("published", "held"), [(26.58, True), (26.59, False), (26.57, False)])
def test_a_share_is_held_against_the_whole_the_ecb_print(published: float, held: bool) -> None:
    """R 30.04 and P 82.95 against an N of 113.00: each is rounded on its own.

    Over P+R the share is 26.59, so a figure read right would be called wrong,
    and a run red every week for that hides the day one really is.
    """
    payload = copy.deepcopy(PAYLOADS["mortgage"])
    split = payload["new_business_split"]
    split["renegotiated_share_by_period"][split["ref_period"]] = published
    book = audit_book.open_book("mortgage", payload)
    [share] = [
        f
        for f in book.figures
        if f.path == f"new_business_split.renegotiated_share_by_period.{split['ref_period']}"
    ]
    printed = {"R": 30.04, "P": 82.95, "N": 113.0}
    again = share.publish(*(printed[cell.coords[0][1][-1]] for cell in share.cells))
    assert (again == share.value) is held


@pytest.mark.parametrize(
    ("loaded", "verdict", "code"),
    [
        # Up when we wrote ours: we misread it, or read another cell.
        (datetime(2026, 1, 1, tzinfo=UTC), "WRONG", 3),
        (NOW - audit.GRACE - timedelta(hours=1), "LATE", 3),
        (NOW - audit.GRACE + timedelta(hours=1), "MOVED", 0),
    ],
)
def test_whose_move_a_difference_is_turns_on_when_the_publisher_loaded_it(
    loaded, verdict, code
) -> None:
    payload = {**PAYLOADS["unemployment"], "as_of": "2026-12-01"}

    def restate(answers):
        cells = answers[audit_book.JOBLESS].cells
        cells[min(cells)] += 0.1

    findings, tallies, (_, exits) = _audit(
        "unemployment", payload=payload, stamp=loaded, change=restate
    )
    page = audit.summary(findings, tallies, exits)
    assert ("1 were restated in the last two days" in page) == (verdict == "MOVED")
    first = min(payload["series_by_period"])
    assert [(f.verdict, f.path) for f in findings] == [(verdict, f"series_by_period.{first}")]
    assert exits == code


def test_a_sum_over_two_workbooks_is_held_against_both_of_them() -> None:
    """БНБ's household total beside BSI's: three blocks in one file, the overdrafts in another.

    `outstanding` prints that total as well, but not for the days BSI have a
    month and MIR do not, and those days come every month.
    """
    book = audit_book.open_book("credit", PAYLOADS["credit"])
    [total] = [f for f in book.figures if f.path == "savings.cross_check.bnb_eur_m"]
    loans, revolving = audit_book.LOANS, audit_book.REVOLVING
    assert [cell.table for cell in total.cells] == [loans, loans, loans, revolving]
    alone = audit_book.Book("credit", NOW.date() - timedelta(days=21), figures=[total])
    payload = {"savings": {"cross_check": {"bnb_eur_m": total.value}}}
    blocks = [1000.0, 2000.0, 3000.0, round(total.value - 6000, 3)]

    def audited(overdrafts, said=None):
        *three, last = [(cell.coords, cell.period) for cell in total.cells]
        answers = {
            loans: Answer(dict(zip(three, blocks, strict=False)), NOW - timedelta(days=30)),
            revolving: said or Answer({last: overdrafts}, NOW - timedelta(hours=1)),
        }
        findings, tally = audit.reconcile(alone, payload, answers, NOW)
        return [f.verdict for f in findings], tally.held, sum(tally.missed.values())

    assert audited(blocks[3]) == ([], 1, 0)
    # The second file was loaded an hour ago and the first before we wrote.
    assert audited(blocks[3] + 1) == (["MOVED"], 0, 0)
    assert audited(blocks[3], said="www.bnb.bg: HTTP 503") == ([], 0, 1)
    assert audited(blocks[3], said=Answer({}, NOW)) == (["GONE"], 0, 0)


def test_a_cell_the_publisher_does_not_serve_is_gone() -> None:
    def withdraw(answers):
        cells = answers[audit_book.ACROSS_EU["net_earnings"]].cells
        del cells[next(key for key in cells if ("geo", "HR") in key[0])]

    findings, *_ = _audit("eu_compare", change=withdraw)
    assert [(f.verdict, f.path) for f in findings] == [("GONE", "net_earnings.values.HR")]


def test_a_member_printed_as_having_no_figure_must_have_none() -> None:
    table = audit_book.ACROSS_EU["price_level"]
    payload = copy.deepcopy(PAYLOADS["eu_compare"])
    del payload["price_level"]["values"]["SE"]
    payload["price_level"]["missing"].append("SE")
    findings, *_ = _audit("eu_compare", payload=payload)
    assert [f.path for f in findings] == ["price_level.missing.SE"]
    assert table.dataset in findings[0].said


def test_a_skipped_month_and_a_dropped_flag_are_wrong() -> None:
    payload = copy.deepcopy(PAYLOADS["unemployment"])
    month = sorted(payload["series_by_period"])[5]
    del payload["series_by_period"][month]
    findings, *_ = _audit("unemployment", payload=payload)
    assert [f.verdict for f in findings] == ["WRONG"] and month in findings[0].said

    def mark(answers):
        answer = answers[audit_book.JOBLESS]
        answer.flags[min(answer.cells)] = "b"

    findings, *_ = _audit("unemployment", change=mark)
    assert ["'b' by the publisher" in f.said for f in findings] == [True]


def test_a_newer_period_is_reported_and_is_not_a_wrong_figure() -> None:
    def release(answers):
        cells = answers[audit_book.JOBLESS].cells
        coords, _ = max(cells, key=lambda key: key[1])
        cells[coords, "2099-01"] = 4.0

    findings, _, (_, code) = _audit("unemployment", change=release)
    assert [f.verdict for f in findings] == ["BEHIND"] and "2099-01" in findings[0].said
    assert code == 0


def test_a_refusal_holds_nothing_and_a_retired_table_is_gone() -> None:
    def refuse(table, cells):
        raise Refused("ec.europa.eu: HTTP 503")

    findings, [tally], (lines, code) = _audit("unemployment", asking=refuse)
    assert findings == [] and tally.held == 0 and code == 4
    assert any("HTTP 503" in line for line in lines)

    def retire(table, cells):
        raise Retired("ec.europa.eu: HTTP 404")

    findings, _, (_, code) = _audit("unemployment", asking=retire)
    assert {f.verdict for f in findings} == {"GONE"} and code == 3


def _books(serve):
    """Every workbook as `serve` has it, beside a Eurostat that agrees with us."""
    agrees = _publisher(PAYLOADS)

    def asking(table, cells):
        return serve(table) if audit._is_book(table) else agrees(table, cells)

    published = {name: PAYLOADS[name] for name in ("unemployment", "nsi_housing")}
    findings, tallies = audit.audit(published, asking, NOW)
    return findings, tallies, audit.report(findings, tallies)


def test_a_renamed_heading_is_not_a_wrong_figure() -> None:
    """One heading moved in one workbook: it is named, and the other lines are held.

    The readers of БНБ's and НСИ's files meet them on a runner and nowhere else,
    so a heading neither side can match is as likely ours as theirs.
    """
    fixtures = {
        audit_book.HOMES: "nsi_HPI_1.3.xlsx",
        audit_book.HOMES_SOLD: "nsi_HSI_2.3.2.xlsx",
        audit_book.HOMES_PAID: "nsi_HSI_2.1.2.xlsx",
        audit_book.QUARTER_PERMITS: "nsi_Construction_1_2.xlsx",
        audit_book.CITY_HOMES: "nsi_HPI_2.6.xlsx",
        audit_book.CITY_SALES: "nsi_HSI_2.4.5.xlsx",
    }

    def serve(table):
        lines = audit.read_nsi(audit.sheets_of((FIXTURES / fixtures[table]).read_bytes()))
        moved = {"Нови жилища": "Нови жилища, общо"} if table is audit_book.HOMES else {}
        renamed = {(moved.get(line, line), when): value for (line, when), value in lines.items()}
        return Answer({((("line", line),), when): v for (line, when), v in renamed.items()})

    findings, [_, housing], (_, code) = _books(serve)
    unread = [f for f in findings if f.verdict == "UNREAD"]
    assert [("'Нови жилища'" in f.said, f.verdict) for f in unread] == [(True, "UNREAD")]
    assert list(housing.missed) == ["HPI_1.3.xlsx: under a heading this does not find"]
    assert housing.held > 200 and code != 4


def test_one_publisher_s_broken_workbook_leaves_the_others_held(monkeypatch) -> None:
    """A decoder trips in its own way on each new layout, and none may end the run."""
    for served in (b"PK not a zip", b"<html>Request Rejected</html>"):
        monkeypatch.setattr(audit, "_get", lambda url, body=served: (body, None))
        monkeypatch.setattr(audit, "HOST_GAP", 0.0)
        findings, [jobless, housing], (lines, code) = _books(lambda t: audit.ask(t, []))
        assert findings == [] and code == 0
        assert jobless.held == jobless.numbers and housing.held == 0
        assert sum(housing.missed.values()) > 200
        assert any("not checked" in line and "HPI_1.3.xlsx" in line for line in lines) == (
            served.startswith(b"PK")
        )


def test_a_host_that_refuses_twice_is_asked_for_nothing_more() -> None:
    """A file costs three minutes when НСИ hang, and they serve five of them."""
    asked = []

    def serve(table):
        asked.append(table)
        raise Refused("www.nsi.bg: timed out")

    _, [_, housing], (_, code) = _books(serve)
    assert len(asked) == audit.HOST_REFUSALS == 2 and code == 0
    assert any("not asked, after refusing 2" in why for why in housing.missed)


def test_a_run_out_of_time_says_so_and_still_reports(monkeypatch) -> None:
    monkeypatch.setattr(audit, "BUDGET", -1.0)
    findings, tallies, (_, code) = _audit("unemployment")
    assert findings == [] and code == 4
    assert "out of time" in audit.summary(findings, tallies, code)


@pytest.mark.parametrize(
    ("served", "code", "said"),
    [
        (Refused("vyarno.bg: HTTP 503"), 4, "Nobody answered, so nothing was checked"),
        (Retired("vyarno.bg: HTTP 404"), 3, "differ from their publisher"),
        (b"<!doctype html>", 3, "is not a payload"),
    ],
)
def test_the_run_s_page_tells_a_silence_from_a_wrong_figure(
    monkeypatch, tmp_path, served, code, said
) -> None:
    def get(url):
        if isinstance(served, Exception):
            raise served
        return served, None

    monkeypatch.setattr(audit, "_get", get)
    page = tmp_path / "summary.md"
    args = ["audit", "--site", "https://vyarno.bg", "--step-summary", str(page)]
    assert CliRunner().invoke(cli.main, args).exit_code == code
    assert said in page.read_text("utf-8")
    assert ("No figure is in doubt" in page.read_text("utf-8")) == (code == 4)


def test_the_command_exits_with_the_verdict(monkeypatch, tmp_path) -> None:
    payload = copy.deepcopy(PAYLOADS["unemployment"])
    payload["value"] += 0.1
    (tmp_path / "unemployment.json").write_text(json.dumps(payload), encoding="utf-8")
    asking = _publisher(PAYLOADS)
    held = audit.audit
    monkeypatch.setattr(audit, "audit", lambda published, log: held(published, asking))
    result = CliRunner().invoke(cli.main, ["audit", "--published", str(tmp_path)])
    assert result.exit_code == 3
    assert "unemployment.json value: published" in result.output


# --- the decoders ------------------------------------------------------------


def _cube() -> dict:
    # Time is not the fastest dimension here, and geo is out of the alphabet's
    # order: a decoder that assumes either reads a neighbour.
    return {
        "id": ["time", "geo", "unit"],
        "size": [2, 3, 1],
        "updated": "2026-12-16T11:00:00+0100",
        "dimension": {
            "time": {"category": {"index": {"2026-Q1": 0, "2026-Q2": 1}}},
            "geo": {
                "category": {"index": {"RO": 0, "BG": 1, "EL": 2}, "label": {"BG": "Bulgaria"}}
            },
            "unit": {"category": {"index": {"PC": 0}}},
        },
        "value": {"0": 1.0, "1": 2.0, "2": 3.0, "3": 4.0, "4": 5.0},
        "status": {"4": "p", "5": ":"},
    }


def test_a_cube_is_read_by_its_own_dimension_order() -> None:
    table = audit_book.eurostat("any", geo=("BG", "EL", "RO"), unit="PC")
    answer = audit.decode_eurostat(_cube(), table)
    bulgaria = table.at("2026-Q2", geo="BG")
    assert answer.cells[bulgaria.coords, "2026-Q2"] == 5.0
    assert answer.cells[bulgaria.coords, "2026-Q1"] == 2.0
    assert (table.at("2026-Q2", geo="EL").coords, "2026-Q2") not in answer.cells
    assert answer.flags[bulgaria.coords, "2026-Q2"] == "p"
    assert answer.labels["geo", "BG"] == "Bulgaria"
    assert answer.stamp == datetime(2026, 12, 16, 10, tzinfo=UTC)


def test_a_dimension_nobody_named_is_not_guessed() -> None:
    with pytest.raises(Retired, match="unit"):
        audit.decode_eurostat(_cube(), audit_book.eurostat("any", geo=("BG", "EL", "RO")))


def test_an_ecb_message_is_read_by_its_own_key_order() -> None:
    message = {
        "structure": {
            "dimensions": {
                "series": [
                    {"values": [{"id": "M"}]},
                    {"values": [{"id": "BGN"}, {"id": "EUR"}]},
                ],
                "observation": [{"values": [{"id": "2025-12"}, {"id": "2026-01"}]}],
            }
        },
        "dataSets": [
            {
                "series": {
                    "0:0": {"observations": {"0": [2.4, 0]}},
                    "0:1": {"observations": {"0": [None, 0], "1": [2.5, 0]}},
                }
            }
        ],
    }
    assert audit.decode_ecb(message, None).cells == {
        ((("key", "M.BGN"),), "2025-12"): 2.4,
        ((("key", "M.EUR"),), "2026-01"): 2.5,
    }


def test_every_ecb_series_of_a_flow_is_asked_for_at_once(monkeypatch) -> None:
    asked = []

    def serve(url):
        asked.append(url)
        empty = {"dimensions": {"series": [], "observation": [{"values": []}]}}
        return json.dumps({"structure": empty, "dataSets": [{"series": {}}]}).encode(), None

    monkeypatch.setattr(audit, "_get", serve)
    table = audit_book.RATES
    audit.ask(table, [table.at("2026-01", key="M.A2C.EUR"), table.at("2007-01", key="M.A2B.BGN")])
    assert asked == [f"{audit.ECB}MIR/M.A2B+A2C.BGN+EUR?format=jsondata&startPeriod=2007-01"]


HOUSING, REVOLVING, FIXATION = (
    "bnb_housing_loans_oa_hh_bg.xlsx",
    "bnb_overdraft_card_oa_hh_bg.xlsx",
    "bnb_housing_new_business_fixation_bg.xlsx",
)
MORTGAGE, CARDS = "Жилищни кредити · в евро", "в т.ч. кредитни карти · в евро"


@pytest.mark.parametrize(
    ("fixture", "line", "month", "value"),
    [
        (HOUSING, f"rate · {MORTGAGE} · ", "2026-05", 2.6717),
        (HOUSING, f"amount · {MORTGAGE} · ", "2026-05", 18162.993),
        (HOUSING, "amount · Кредити за потребление · в евро · ", "2026-05", 11076.933),
        (REVOLVING, "rate · Овърдрафт · в евро · ", "2026-06", 13.1999),
        (REVOLVING, f"amount · {CARDS} · ", "2026-06", 490.317),
        (REVOLVING, f"rate · {CARDS} · в т.ч. извън безлихвен гратисен период", "2026-06", 21.1636),
        (FIXATION, f"amount · {MORTGAGE} · до 1 година", "2026-06", 763.908),
        (FIXATION, f"rate · {MORTGAGE} · над 10 години", "2026-06", 2.5234),
    ],
)
def test_a_bnb_cell_is_found_by_its_headings(fixture, line, month, value) -> None:
    lines = audit.read_bnb(audit.sheets_of((FIXTURES / fixture).read_bytes()))
    assert lines[line, month] == pytest.approx(value)


@pytest.mark.parametrize(
    ("fixture", "line", "quarter", "value"),
    [
        ("nsi_HPI_1.3.xlsx", "Общ ИЦЖ", "2022-Q1", 11.5),
        ("nsi_HPI_1.3.xlsx", "Съществуващи жилища", "2026-Q1", 16.3),
        ("nsi_HPI_2.6.xlsx", "София · Общ ИЦЖ", "2015-Q1", 6.7),
        ("nsi_HPI_2.6.xlsx", "София · Нови жилища", "2026-Q1", 16.2),
        ("nsi_HPI_2.6.xlsx", "Пловдив · Общ ИЦЖ", "2026-Q1", 8.8),
        ("nsi_HSI_2.4.5.xlsx", "София · Общ ППЖ", "2022-Q1", 6.4),
        ("nsi_HSI_2.4.5.xlsx", "Пловдив · Общ ППЖ", "2022-Q1", -6.0),
        ("nsi_HSI_2.3.2.xlsx", "Общ ППЖ", "2026-Q3", -23.9),
        ("nsi_HSI_2.1.2.xlsx", "Нови жилища", "2026-Q3", -7.9),
        ("nsi_Construction_1_2.xlsx", "Жилищни сгради - брой жилища", "2025-Q4", 15642),
    ],
)
def test_an_nsi_housing_cell_is_found_by_its_headings(fixture, line, quarter, value) -> None:
    lines = audit.read_nsi(audit.sheets_of((FIXTURES / fixture).read_bytes()))
    assert lines[line, quarter] == pytest.approx(value, abs=0.05)


def test_a_wage_is_the_quarters_and_not_a_months() -> None:
    regions = audit.read_nsi(audit.sheets_of(_build_edition(bulgarian=True)))
    assert regions["София(столица)", _LATEST_PERIOD] == 1916.0
    assert regions["София(столица)", _PRIOR_PERIODS[3]] == 1919.0
    sectors = audit.read_nsi(audit.sheets_of(_build_sector_xlsx(bulgarian=True)))
    assert sectors["Общо", _LATEST_PERIOD] == _LATEST_Q1[0]
    # March stands under III in the monthly block, and no third quarter is out.
    assert {quarter for _, quarter in sectors} == {_PRIOR_PERIODS[0], _LATEST_PERIOD}


def test_an_oblast_is_found_in_the_sheet_that_holds_every_year() -> None:
    """The live regional workbook has such a sheet and it is read first, so a
    label left with its dash there finds none of the file's 756 figures."""
    quarters = ["I", "II", "III", "IV"]
    rows = [
        ["Статистически райони", "Тримесечия на 2025", *[None] * 3, "Тримесечия на 2026"],
        [None, *quarters, *quarters],
        [" -Видин ", 900, 910, 920, 930, 995, 1025, 1036, None],
    ]
    lines = audit.read_nsi({"2025-2026 trimes": rows})
    assert lines["Видин", "2025-Q4"] == 930
    assert lines["Видин", "2026-Q3"] == 1036


def test_a_star_the_file_dropped_is_named() -> None:
    """The stars are read again off the titles, and held against `preliminary_years`."""
    sheets = audit.sheets_of(_build_edition(bulgarian=True))
    assert audit.nsi_open_years(sheets) == {_LATEST_PERIOD[:4]}
    assert audit.nsi_open_years(audit.sheets_of(_build_edition())) == {_LATEST_PERIOD[:4]}

    published = copy.deepcopy(PAYLOADS["sector_salary"])
    book = audit_book.open_book("sector_salary", published)
    served = Answer({f.cells[0][1:]: f.value for f in book.figures})
    served.flags = {cell[1:]: flag for _, flag, cell in book.flags if flag}
    assert _audit("sector_salary", asking=lambda table, cells: served)[0] == []
    published["preliminary_years"] = published["preliminary_years"][1:]
    findings, _, _ = _audit("sector_salary", payload=published, asking=lambda table, cells: served)
    assert len(findings) == 4 * len(published["sectors"])
    assert "marked None here and 'p' by the publisher" in findings[0].said


def test_every_heading_the_book_names_is_in_the_workbook() -> None:
    # БНБ and НСИ refuse most addresses, so a misspelt heading would first be
    # seen as a GONE figure on a scheduled run.
    served = {
        audit_book.LOANS: (audit.read_bnb, HOUSING),
        audit_book.REVOLVING: (audit.read_bnb, REVOLVING),
        audit_book.NEW_LOANS: (audit.read_bnb, FIXATION),
        audit_book.HOMES: (audit.read_nsi, "nsi_HPI_1.3.xlsx"),
        audit_book.HOMES_SOLD: (audit.read_nsi, "nsi_HSI_2.3.2.xlsx"),
        audit_book.HOMES_PAID: (audit.read_nsi, "nsi_HSI_2.1.2.xlsx"),
        audit_book.QUARTER_PERMITS: (audit.read_nsi, "nsi_Construction_1_2.xlsx"),
        audit_book.CITY_HOMES: (audit.read_nsi, "nsi_HPI_2.6.xlsx"),
        audit_book.CITY_SALES: (audit.read_nsi, "nsi_HSI_2.4.5.xlsx"),
    }
    named = defaultdict(set)
    for name in ("mortgage", "credit", "nsi_housing"):
        for figure in audit_book.open_book(name, PAYLOADS[name]).figures:
            for cell in figure.cells:
                named[cell.table].add(dict(cell.coords).get("line"))
    for table, (read, fixture) in served.items():
        lines = read(audit.sheets_of((FIXTURES / fixture).read_bytes()))
        assert named[table] and named[table] <= {line for line, _ in lines}


def test_a_page_that_is_not_a_workbook_is_a_refusal_naming_who_sent_it(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(audit, "_pace", lambda host: None)
    monkeypatch.setattr(audit, "_get", lambda url: (b"<html>Request Rejected</html>", None))
    with pytest.raises(Refused, match=r"www\.bnb\.bg: 29 bytes that are not a workbook"):
        audit._ask(audit_book.REVOLVING, [])
