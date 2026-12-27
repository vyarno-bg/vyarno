"""`refresh --source credit` end to end, on a book made up for the purpose.

The arm reads some forty series from three publishers and no recorded set of
them is committed, so its connectors are replaced here by one invented book
whose figures agree with each other the way the real ones do. That says nothing
about ЕЦБ or БНБ, which `test_ecb.py` and `test_bnb.py` hold on recorded
responses. What it holds is the arm between them: that a cell БНБ did not
compute is refused by a gate in words, at exit 3, with nothing written.
"""

import json
from datetime import date
from pathlib import Path

import pytest
from click.testing import CliRunner

from vyarno_pipeline import cli, clock
from vyarno_pipeline.sources.bnb import LOAN_PURPOSES
from vyarno_pipeline.sources.ecb import (
    BSI_KEYS,
    BUSINESS_KEYS,
    CBD2_NPL_SCOPES,
    CONSUMER_KEYS,
    SERIES_KEYS,
    cbd2_npl_key,
)

from .test_published_contracts import splice_misstatements, spliced_blocks

#: Seven weeks after the book's newest month, which is the lag MIR runs at.
PINNED_TODAY = date(2026, 8, 17)
NEWEST = "2026-06"


def _months(first: str, last: str = NEWEST) -> list[str]:
    year, month = int(first[:4]), int(first[5:])
    out = []
    while f"{year}-{month:02d}" <= last:
        out.append(f"{year}-{month:02d}")
        year, month = year + month // 12, month % 12 + 1
    return out


# What households owe, block by block, and what each block is charged. The
# overdraft block holds €500 m of card balances at 16%, so the €300 m left is
# charged 6%: the rate the ЕЦБ's overdraft series below has to agree with. The
# block's own rate comes out at 12.25%, within the 4 dp БНБ store a rate at.
BLOCKS = {"consumer": (11_000.0, 7.0), "housing": (18_000.0, 3.0), "other": (500.0, 5.0)}
OVERDRAFT_EUR_M, CARD_EUR_M, CARD_RATE = 800.0, 500.0, 16.0
OVERDRAFT_RATE = (300.0 * 6.0 + CARD_EUR_M * CARD_RATE) / OVERDRAFT_EUR_M
TOTAL_EUR_M = sum(volume for volume, _ in BLOCKS.values()) + OVERDRAFT_EUR_M
BLENDED_RATE = (
    sum(volume * rate for volume, rate in BLOCKS.values()) + OVERDRAFT_EUR_M * OVERDRAFT_RATE
) / TOTAL_EUR_M

# One flat rate per ЕЦБ MIR series, by the name cli.py knows its key under.
MIR_RATES = {
    "consumer_aar": 9.0,
    "consumer_aprc": 10.0,
    "consumer_volume": 700.0,
    "overdraft_aar": 6.0,
    "card_aar": 21.0,
    "deposit_overnight": 0.01,
    "deposit_term": 1.5,
    "deposit_term_volume": 300.0,
    "deposit_term_stock": 0.5,
    "household_stock": round(BLENDED_RATE, 2),
    "new_business_aar": 2.5,
    "business_aar": 3.5,
    "business_small_volume": 100.0,
}


def _mir(key: str, start_period: str = "2020-01", **_ignored) -> dict[str, float]:
    """A lev leg stops at the changeover; a euro leg runs to the newest month."""
    names = {v: k for k, v in {**SERIES_KEYS, **CONSUMER_KEYS, **BUSINESS_KEYS}.items()}
    stem, _, currency = names[key].rpartition("_")
    last = "2025-12" if currency == "bgn" else NEWEST
    return dict.fromkeys(_months(start_period, last), MIR_RATES[stem])


def _cbd2(key: str, **_ignored) -> dict[str, float]:
    ratio = {"households": 2.4, "corporations": 4.7, "all": 3.0}
    scope = next(s for s in CBD2_NPL_SCOPES if cbd2_npl_key(s) == key)
    quarters = [f"{y}-Q{q}" for y in range(2020, 2027) for q in range(1, 5)]
    return {q: ratio[scope] for q in quarters if q <= "2026-Q1"}


def _bsi(key: str, **_ignored) -> dict[str, float]:
    # Loans sit 3% above БНБ's total: BSI counts the NPISH lending БНБ leaves out.
    level = {BSI_KEYS["household_deposits"]: 56_000.0, BSI_KEYS["household_loans"]: 31_106.0}
    return dict.fromkeys(_months("2022-01"), level[key])


@pytest.fixture
def book(monkeypatch: pytest.MonkeyPatch) -> dict:
    """БНБ's two workbooks as the connectors return them, wired into the arm."""
    months = _months("2007-01")
    book = {
        "loans": {
            purpose: [
                {"period": m, "volume_eur_m": BLOCKS[purpose][0], "rate_pct": BLOCKS[purpose][1]}
                for m in months
            ]
            for purpose in LOAN_PURPOSES
        },
        "revolving": [
            {
                "period": m,
                "overdraft_eur_m": OVERDRAFT_EUR_M,
                "overdraft_rate_pct": OVERDRAFT_RATE,
                "card_eur_m": CARD_EUR_M,
                "card_rate_pct": CARD_RATE,
                "card_outside_grace_eur_m": 370.0,
                "card_outside_grace_rate_pct": 21.0,
            }
            for m in months
        ],
        "consumer": dict.fromkeys(months, MIR_RATES["consumer_aar"]),
    }
    monkeypatch.setattr(clock, "today", lambda: PINNED_TODAY)
    monkeypatch.setattr(cli, "fetch_mir_series", _mir)
    monkeypatch.setattr(cli, "fetch_cbd2_series", _cbd2)
    monkeypatch.setattr(cli, "fetch_bsi_series", _bsi)
    monkeypatch.setattr(cli, "fetch_loan_stock_bg", lambda: book["loans"])
    monkeypatch.setattr(cli, "fetch_overdraft_card_stock_bg", lambda: book["revolving"])
    monkeypatch.setattr(cli, "fetch_consumer_rate_bg", lambda: book["consumer"])
    return book


def _run(tmp_path: Path):
    return CliRunner().invoke(cli.main, ["refresh", "--source", "credit", "--out", str(tmp_path)])


def test_a_book_that_agrees_with_itself_publishes(tmp_path: Path, book) -> None:
    """The control: every refusal below is one cell away from this run."""
    result = _run(tmp_path)

    assert result.exit_code == 0, result.output
    payload = json.loads((tmp_path / "credit.json").read_text("utf-8"))
    overdraft = payload["overdraft"]
    assert (overdraft["stock_eur_m"], overdraft["stock_rate_pct"]) == (300.0, 6.0)
    assert payload["outstanding"]["total_eur_m"] == TOTAL_EUR_M
    assert payload["outstanding"]["ref_period"] == NEWEST


def test_a_consumer_loans_rate_is_out_for_the_month_bnb_had_first(tmp_path: Path, book) -> None:
    book["consumer"]["2026-07"] = 9.0712
    assert _run(tmp_path).exit_code == 0
    block = json.loads((tmp_path / "credit.json").read_text("utf-8"))["consumer"]
    assert (block["ref_period"], block["value_pct"]) == (NEWEST, 9.0)
    assert (block["early"]["ref_period"], block["early"]["value_pct"]) == ("2026-07", 9.0712)


def test_a_consumer_rate_that_is_no_longer_the_ecbs_stops_the_run(tmp_path: Path, book) -> None:
    book["consumer"] |= {NEWEST: 2.43, "2026-07": 2.41}
    result = _run(tmp_path)
    assert result.exit_code == 3, result.output
    assert "stopped being one rate" in result.output


def test_every_block_spliced_at_the_changeover_states_its_join(tmp_path: Path, book) -> None:
    assert _run(tmp_path).exit_code == 0
    payload = json.loads((tmp_path / "credit.json").read_text("utf-8"))
    spliced = sorted(where for where, _ in spliced_blocks(payload))
    assert spliced == ["business_lending", "card", "consumer", "overdraft"]
    assert splice_misstatements(payload) == []


def _blank(book: dict, workbook: str, month: str, cell: str) -> None:
    rows = book["revolving"] if workbook == "revolving" else book["loans"][workbook]
    next(row for row in rows if row["period"] == month)[cell] = None


@pytest.mark.parametrize(
    ("workbook", "month", "cell", "refusal"),
    [
        # An amount years back, which only the totals ever add up.
        ("housing", "2010-03", "volume_eur_m", "housing stock: 2010-03 = None"),
        ("revolving", "2010-03", "overdraft_eur_m", "overdraft stock: 2010-03 = None"),
        # The published month: the subtraction's own inputs, then a rate alone.
        ("revolving", NEWEST, "card_eur_m", "an unreadable cell"),
        ("revolving", NEWEST, "card_rate_pct", "an unreadable cell"),
        ("revolving", NEWEST, "card_outside_grace_rate_pct", "БНБ print no rate here"),
    ],
)
def test_a_cell_bnb_did_not_compute_is_refused_by_a_gate_in_words(
    tmp_path: Path, book, workbook: str, month: str, cell: str, refusal: str
) -> None:
    """БНБ write «nc» in a cell they did not compute and the connector hands
    it on as None "so the absence survives to the gate". Arithmetic that
    reaches the cell first dies on a TypeError and exit 1, and the operator is
    told the code is broken where the workbook is."""
    _blank(book, workbook, month, cell)

    result = _run(tmp_path)

    assert result.exit_code == 3, f"exit {result.exit_code}: {result.exception!r}"
    assert "GATE FAILED" in result.output and refusal in result.output, result.output
    assert not (tmp_path / "credit.json").exists()


@pytest.mark.parametrize(
    ("fetcher", "keys", "refusal"),
    [
        # A series the arm publishes as current beside the block's own month.
        ("mir", {CONSUMER_KEYS["consumer_aprc_eur"]}, "consumer.aprc_ref_period"),
        ("mir", {CONSUMER_KEYS["deposit_term_stock_eur"]}, "deposit_term.stock_ref_period"),
        ("mir", {BUSINESS_KEYS["business_aar_eur"]}, "business_lending.ref_period"),
        # Both legs, since one alone is refused first by the window they share.
        ("bsi", set(BSI_KEYS.values()), "savings.ref_period"),
        # A volume, which has no month of its own and is printed under the rate's.
        ("mir", {CONSUMER_KEYS["consumer_volume_eur"]}, "new consumer lending: carries no 2026-06"),
        (
            "mir",
            {CONSUMER_KEYS["deposit_term_volume_eur"]},
            "new term deposits: carries no 2026-06",
        ),
    ],
)
def test_a_series_that_stopped_alone_is_refused_by_the_month_it_is_published_under(
    tmp_path: Path,
    book,
    monkeypatch: pytest.MonkeyPatch,
    fetcher: str,
    keys: set[str],
    refusal: str,
) -> None:
    """Each of these sits beside a rate that is still current, so nothing but
    its own month can say it stopped. Cut at 2026-02, it is 169 days old on the
    pinned day."""
    fetch = {"mir": _mir, "bsi": _bsi}[fetcher]

    def stopped(asked: str, **kwargs) -> dict[str, float]:
        series = fetch(asked, **kwargs)
        return {p: v for p, v in series.items() if p <= "2026-02"} if asked in keys else series

    monkeypatch.setattr(cli, f"fetch_{fetcher}_series", stopped)

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "GATE FAILED" in result.output and refusal in result.output, result.output
    assert not (tmp_path / "credit.json").exists()


def test_a_published_curve_that_skips_a_month_is_refused(
    tmp_path: Path, book, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A month missing mid-series passes every band and every cross-check,
    which read single months, and the card chart would bridge it."""
    key = CONSUMER_KEYS["card_aar_eur"]

    def holed(asked: str, **kwargs) -> dict[str, float]:
        series = _mir(asked, **kwargs)
        return {p: v for p, v in series.items() if p != "2026-03"} if asked == key else series

    monkeypatch.setattr(cli, "fetch_mir_series", holed)

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "credit.card.series_by_period 2026-02→2026-04" in result.output, result.output
    assert not (tmp_path / "credit.json").exists()


def test_an_amount_read_back_with_float_noise_is_published_at_its_publishers_decimals(
    tmp_path: Path, book, monkeypatch: pytest.MonkeyPatch
) -> None:
    """What both publishers' readers hand back: the float one step under
    БНБ's 11000.592 and the ЕЦБ's 56000.01, which a chart's tooltip prints."""
    next(r for r in book["loans"]["consumer"] if r["period"] == "2010-03")["volume_eur_m"] = (
        11000.591999999999
    )

    def noisy(key: str, **kwargs) -> dict[str, float]:
        series = _bsi(key, **kwargs)
        if key == BSI_KEYS["household_deposits"]:
            series["2023-03"] = 56000.009999999995
        return series

    monkeypatch.setattr(cli, "fetch_bsi_series", noisy)

    result = _run(tmp_path)

    assert result.exit_code == 0, result.output
    payload = json.loads((tmp_path / "credit.json").read_text("utf-8"))
    by_period = payload["outstanding"]["volume_by_period"]
    assert by_period["consumer"]["2010-03"] == 11000.592
    assert by_period["total"]["2010-03"] == TOTAL_EUR_M + 0.592
    assert payload["savings"]["deposits_by_period"]["2023-03"] == 56000.01
