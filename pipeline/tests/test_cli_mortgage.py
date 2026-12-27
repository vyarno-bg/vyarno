"""End-to-end tests for `refresh --source mortgage`.

Runs the whole arm — fetch, splice, gates, publish — with respx serving the
committed fixtures, so no network is touched. Asserts both the happy path and
that each failure mode exits with the documented code:

    0  published
    2  upstream shape/identity changed
    3  a gate failed
    4  network/TLS

The exit codes matter operationally: the maintenance runbook tells whoever is
refreshing the data what a non-zero exit means, and "do not commit" depends on
it being right.
"""

import json
import math
from datetime import date
from pathlib import Path

import httpx
import pytest
import respx
from click.testing import CliRunner

from vyarno_pipeline import cli, clock
from vyarno_pipeline.cli import main
from vyarno_pipeline.sources.bnb import FIXATION_BUCKETS
from vyarno_pipeline.sources.bnb import FIXATION_URL as BNB_FIXATION_URL
from vyarno_pipeline.sources.bnb import SOURCE_URL as BNB_URL
from vyarno_pipeline.sources.ecb import BASE as ECB_BASE
from vyarno_pipeline.sources.ecb import SERIES_KEYS, fixation_rate_key

from .test_published_contracts import splice_misstatements, spliced_blocks

FIXTURES = Path(__file__).parent / "fixtures"


# A run of `refresh --source mortgage` ends with a freshness gate that refuses
# any `ref_period` older than 150 days, where the comparison is against
# `clock.today()` rather than against the fixture's own `as_of`. The recorded
# fixtures pin specific months — newest is БНБ 2026-04 — and a real clock that
# has walked past 2026-09-28 trips the gate on every test in this file, even
# though none of them is asserting freshness. Pinning the clock to a date
# inside the fixture's window keeps the suite green on every contributor's
# machine, no matter when they run it, and isolates the freshness gate to the
# tests that actually exercise it (`test_live_upstreams.py`).
#
# **When to update this date.** Advance it whenever the fixtures advance. The
# constraint is: the pinned date must fall within 150 days of the newest
# fixture `ref_period`. Проверявай с: `pytest -x --collect-only` against the
# new fixtures and read the assertion messages on the freshness gate.
PINNED_TODAY = date(2026, 8, 27)


@pytest.fixture(autouse=True)
def _pin_clock_within_fixture_window(monkeypatch: pytest.MonkeyPatch) -> None:
    """Hold `clock.today()` at a date the recorded fixtures can stand on."""
    monkeypatch.setattr(clock, "today", lambda: PINNED_TODAY)


# Which recorded fixture answers which series key.
FIXTURE_FOR_KEY = {
    SERIES_KEYS["new_business_aar_bgn"]: "ecb_mir_bg_new_business_aar_bgn.json",
    SERIES_KEYS["new_business_aar_eur"]: "ecb_mir_bg_new_business_aar_eur.json",
    SERIES_KEYS["new_business_aprc_bgn"]: "ecb_mir_bg_new_business_aprc_bgn.json",
    SERIES_KEYS["new_business_aprc_eur"]: "ecb_mir_bg_new_business_aprc_eur.json",
    SERIES_KEYS["new_business_volume_bgn"]: "ecb_mir_bg_new_business_volume_bgn.json",
    SERIES_KEYS["new_business_volume_eur"]: "ecb_mir_bg_new_business_volume_eur.json",
    SERIES_KEYS["outstanding_aar_eur"]: "ecb_mir_bg_outstanding_aar_eur.json",
    **{
        SERIES_KEYS[f"new_business_{leg}_{ccy}"]: f"ecb_mir_bg_new_business_{leg}_{ccy}.json"
        for leg in ("aar_pure", "aar_reneg", "vol_pure", "vol_reneg")
        for ccy in ("bgn", "eur")
    },
    **{
        fixation_rate_key(bucket, ccy): f"ecb_mir_bg_fixation_{bucket}_{ccy.lower()}.json"
        for bucket in FIXATION_BUCKETS
        for ccy in ("BGN", "EUR")
    },
}


def _load(name: str) -> dict:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def _mock_all(ecb_overrides: dict[str, dict] | None = None) -> None:
    """Route every ECB series key and the BNB workbook to its fixture."""
    overrides = ecb_overrides or {}
    for key, fixture in FIXTURE_FOR_KEY.items():
        payload = overrides.get(key, _load(fixture))
        respx.get(url__startswith=f"{ECB_BASE}/MIR/{key}").mock(
            return_value=httpx.Response(200, json=payload)
        )
    respx.get(BNB_URL).mock(
        return_value=httpx.Response(
            200,
            content=(FIXTURES / "bnb_housing_loans_oa_hh_bg.xlsx").read_bytes(),
        )
    )
    respx.get(BNB_FIXATION_URL).mock(
        return_value=httpx.Response(
            200,
            content=(FIXTURES / "bnb_housing_new_business_fixation_bg.xlsx").read_bytes(),
        )
    )


def _run(tmp_path: Path):
    return CliRunner().invoke(main, ["refresh", "--source", "mortgage", "--out", str(tmp_path)])


def _ecb_without_its_newest_month(key: str, months_missing: int = 1) -> dict:
    """One ЕЦБ fixture as it reads before that month's release lands.

    БНБ upload their workbooks from the 24th and MIR's month arrives between
    the last day of M+1 and the 5th of M+2, so this is the state of the pair
    for a few days every month, not a hypothetical. More than one month
    missing is a series that has stopped being published.
    """
    payload = _load(FIXTURE_FOR_KEY[key])
    months = payload["structure"]["dimensions"]["observation"][0]["values"]
    for _ in range(months_missing):
        newest = str(len(months) - 1)
        months.pop()
        for series in payload["dataSets"][0]["series"].values():
            series["observations"].pop(newest, None)
    return payload


# ---------------------------------------------------------------------------
# Happy path
# ---------------------------------------------------------------------------


@respx.mock
def test_publishes_both_tiers_and_exits_zero(tmp_path):
    _mock_all()
    result = _run(tmp_path)
    assert result.exit_code == 0, result.output

    payload = json.loads((tmp_path / "mortgage.json").read_text(encoding="utf-8"))
    assert payload["schema_version"] == "4.2"
    assert payload["headline"] == "new_business"
    assert payload["new_business"]["value_pct"] == 2.43
    assert payload["new_business"]["aprc"]["value_pct"] == 2.77
    assert payload["outstanding_stock"]["value_pct"] == pytest.approx(2.6717, abs=1e-4)
    assert payload["cross_check"]["status"] == "ok"
    assert payload["lending_limits"]["min_down_payment_pct"] == 15.0


@respx.mock
def test_a_new_loans_rate_is_out_for_the_month_bnb_had_first(tmp_path):
    """The recorded pair: June 2026 is in БНБ's workbook and May is the ЕЦБ's last."""
    _mock_all()
    assert _run(tmp_path).exit_code == 0

    block = json.loads((tmp_path / "mortgage.json").read_text("utf-8"))["new_business"]
    assert (block["source"], block["ref_period"]) == ("ecb", "2026-05")
    assert max(block["series_by_period"]) == "2026-05"
    early = block["early"]
    assert (early["source"], early["ref_period"]) == ("bnb", "2026-06")
    assert early["series_by_period"] == {"2026-06": early["value_pct"]} == {"2026-06": 2.4072}
    assert early["source_url"].startswith("https://www.bnb.bg/")


@respx.mock
def test_a_month_neither_bank_carries_stops_the_run(tmp_path, monkeypatch):
    """Drawn, the hole between them would be a straight line nobody measured."""
    _mock_all()
    fetched = cli.fetch_housing_fixation_bg
    monkeypatch.setattr(
        cli,
        "fetch_housing_fixation_bg",
        lambda: [
            row | {"period": "2026-07"} if row["period"] == "2026-06" else row for row in fetched()
        ],
    )
    result = _run(tmp_path)
    assert result.exit_code == 3, result.output
    assert "2026-05→2026-07" in result.output


@respx.mock
def test_the_bnb_legs_publish_the_month_the_ecb_also_carry(tmp_path):
    """The 2026-08-27 red run: БНБ at July, MIR at June, the buckets at May.

    Taking each side's own newest reading made that a 2.8634 pp disagreement
    on `5y_to_10y` and exited 3. Both publishers were right, so the arm
    publishes the month they share and the month БНБ had first waits for the
    run after MIR catch up.
    """
    _mock_all(
        ecb_overrides={
            key: _ecb_without_its_newest_month(key)
            for key in (
                SERIES_KEYS["outstanding_aar_eur"],
                *(fixation_rate_key(bucket, "EUR") for bucket in FIXATION_BUCKETS),
            )
        }
    )
    result = _run(tmp_path)
    assert result.exit_code == 0, result.output

    payload = json.loads((tmp_path / "mortgage.json").read_text(encoding="utf-8"))
    # The workbooks run to 2026-05 and 2026-06; the ЕЦБ now stop a month short
    # of each, and each block follows its own cross-check partner.
    assert payload["outstanding_stock"]["ref_period"] == "2026-04"
    assert payload["outstanding_stock"]["value_pct"] == pytest.approx(2.6798, abs=1e-4)
    assert payload["fixation"]["ref_period"] == "2026-05"
    assert payload["cross_check"]["delta_pp"] < 0.01

    # And the curve stops where the card does: pinning the card alone left the
    # workbook's extra month drawing the last point of the chart above it, at a
    # reading no cross-check ran at.
    stock = payload["outstanding_stock"]
    assert max(stock["series_by_period"]) == stock["ref_period"]
    assert stock["series_by_period"][stock["ref_period"]] == stock["value_pct"]
    fixation = payload["fixation"]
    assert max(fixation["floating_share_by_period"]) == fixation["ref_period"]
    assert fixation["floating_share_by_period"][fixation["ref_period"]] == pytest.approx(
        fixation["buckets"][0]["share_pct"]
    )


@respx.mock
def test_the_committed_volume_is_what_the_arm_writes_from_the_recorded_months(tmp_path):
    """Every field saying what the series is, and every month the fixtures also
    carry. A month before the changeover is the ЕЦБ's whole millions of lev at the
    fixed rate plus the loans signed in euro."""
    _mock_all()
    assert _run(tmp_path).exit_code == 0
    fresh = json.loads((tmp_path / "mortgage.json").read_text("utf-8"))
    committed = json.loads(
        (FIXTURES.parents[2] / "data" / "published" / "mortgage.json").read_text("utf-8")
    )
    assert committed["schema_version"] == fresh["schema_version"]
    ours, theirs = (
        fresh["new_business"]["monthly_volume"],
        committed["new_business"]["monthly_volume"],
    )
    # `splice` ranks its join over every month, past where the fixtures stop.
    described = {k for k in ours if k not in ("ref_period", "value", "series_by_period", "splice")}
    assert {k: ours[k] for k in described} == {k: theirs[k] for k in described}
    assert list(ours) == list(theirs)
    shared = ours["series_by_period"].keys() & theirs["series_by_period"].keys()
    assert len(shared) > 70 and {p for p in shared if p < "2026-01"}
    assert {p: ours["series_by_period"][p] for p in shared} == {
        p: theirs["series_by_period"][p] for p in shared
    }
    assert ours["series_by_period"]["2025-12"] == 829.82  # 1389 m lev / 1.95583 + 119.64
    split = fresh["new_business_split"]["renegotiated_share_by_period"]
    assert split["2025-12"] == 23.6  # (366 / 1.95583 + 8.69) of that


@respx.mock
def test_the_committed_splice_account_is_what_the_arm_writes_from_the_recorded_months(tmp_path):
    """The words and each join's two months are held to the arm's output here; the
    median and the rank are taken over months the fixtures stop short of, and
    `test_every_committed_splice_states_its_join` holds those instead."""
    _mock_all()
    assert _run(tmp_path).exit_code == 0
    fresh = json.loads((tmp_path / "mortgage.json").read_text("utf-8"))
    committed = json.loads(
        (FIXTURES.parents[2] / "data" / "published" / "mortgage.json").read_text("utf-8")
    )
    assert splice_misstatements(fresh) == []
    assert len(list(spliced_blocks(fresh))) == 3
    ours, theirs = fresh["new_business"], committed["new_business"]
    assert ours["methodology_change"] == theirs["methodology_change"]
    # 119.64 m in euro against 1389 m lev, the EUR and BGN legs' 2025-12.
    assert "euro, 14.4% of new lending in 2025-12" in ours["methodology_change"]
    at_join = ("last_month_before", "first_month_after", "value_before", "value_after", "step")
    for block in (lambda nb: nb, lambda nb: nb["aprc"], lambda nb: nb["monthly_volume"]):
        assert block(ours)["dataset"] == block(theirs)["dataset"]
        mine, shipped = block(ours)["splice"], block(theirs)["splice"]
        assert {k: mine[k] for k in at_join} == {k: shipped[k] for k in at_join}


def _one_float_step_under(fetch):
    """A БНБ reader as it can come back: every amount the neighbouring float."""

    def read() -> list[dict]:
        def nudge(key: str, value):
            if isinstance(value, dict):
                return {k: nudge(key, v) for k, v in value.items()}
            if isinstance(value, float) and value and key.endswith("_eur_m"):
                return math.nextafter(value, 0.0)
            return value

        return [{k: nudge(k, v) for k, v in row.items()} for row in fetch()]

    return read


@respx.mock
def test_an_amount_read_back_with_float_noise_publishes_what_bnb_printed(tmp_path, monkeypatch):
    """The recorded workbooks' published months happen to read back clean;
    1946.5919999999999 for 1946.592 is what the next upload can hand over."""
    _mock_all()
    assert _run(tmp_path).exit_code == 0
    clean = json.loads((tmp_path / "mortgage.json").read_text("utf-8"))

    for name in ("fetch_housing_stock_rate_bg", "fetch_housing_fixation_bg"):
        monkeypatch.setattr(cli, name, _one_float_step_under(getattr(cli, name)))
    result = _run(tmp_path)

    assert result.exit_code == 0, result.output
    noisy = json.loads((tmp_path / "mortgage.json").read_text("utf-8"))
    assert noisy["outstanding_stock"]["book_volume_eur_m"] == 18162.993
    assert {k: v for k, v in noisy.items() if k != "published_at"} == {
        k: v for k, v in clean.items() if k != "published_at"
    }


@respx.mock
def test_output_reports_the_cross_check_so_a_refresher_can_see_it(tmp_path):
    _mock_all()
    result = _run(tmp_path)
    assert "BNB 2.6717% vs ECB 2.67%" in result.output
    assert "gate:" in result.output


@respx.mock
def test_history_is_spliced_bgn_then_eur(tmp_path):
    _mock_all()
    _run(tmp_path)
    nb = json.loads((tmp_path / "mortgage.json").read_text(encoding="utf-8"))["new_business"]
    s = nb["series_by_period"]
    assert s["2025-12"] == 2.48  # BGN leg
    assert s["2026-01"] == 2.46  # EUR leg
    assert "BGN" in nb["currency_history"] and "EUR" in nb["currency_history"]


@respx.mock
def test_no_financer_reference_survives_anywhere_in_the_payload(tmp_path):
    _mock_all()
    _run(tmp_path)
    raw = (tmp_path / "mortgage.json").read_text(encoding="utf-8").lower()
    assert "financer" not in raw
    assert "indicative_offer" not in raw


# ---------------------------------------------------------------------------
# Exit codes
# ---------------------------------------------------------------------------


@respx.mock
def test_exit_4_when_ecb_is_unreachable(tmp_path):
    _mock_all()
    respx.get(url__startswith=f"{ECB_BASE}/MIR/{SERIES_KEYS['new_business_aar_bgn']}").mock(
        side_effect=httpx.ConnectError("down")
    )
    result = _run(tmp_path)
    assert result.exit_code == 4
    assert "ECB MIR fetch failed" in result.output


@respx.mock
def test_exit_4_when_bnb_is_unreachable_and_hints_at_the_tls_quirk(tmp_path):
    _mock_all()
    respx.get(BNB_URL).mock(
        side_effect=httpx.ConnectError("unable to get local issuer certificate")
    )
    result = _run(tmp_path)
    assert result.exit_code == 4
    assert "docs/sources/bnb.md §'TLS setup'" in result.output, (
        "the operator needs to be pointed at the documented fix"
    )


@respx.mock
def test_exit_2_when_the_ecb_returns_the_wrong_series(tmp_path):
    """The old bug's shape: filter ignored, many series returned."""
    payload = _load(FIXTURE_FOR_KEY[SERIES_KEYS["new_business_aar_eur"]])
    only = next(iter(payload["dataSets"][0]["series"].values()))
    payload["dataSets"][0]["series"] = {
        "0:0:0:0:0:0:0:0:0:0": only,
        "0:1:0:0:0:0:0:0:0:0": only,
    }
    _mock_all(ecb_overrides={SERIES_KEYS["new_business_aar_eur"]: payload})
    result = _run(tmp_path)
    assert result.exit_code == 2
    assert "shape/identity check failed" in result.output


@respx.mock
def test_exit_2_when_the_bnb_workbook_layout_changes(tmp_path):
    _mock_all()
    respx.get(BNB_URL).mock(return_value=httpx.Response(200, content=b"not an xlsx at all"))
    result = _run(tmp_path)
    assert result.exit_code == 2


@respx.mock
def test_exit_3_when_a_gate_fails(tmp_path):
    """Swap AAR and APRC so the fees-cannot-be-negative gate trips."""
    aar_key = SERIES_KEYS["new_business_aar_eur"]
    aprc_key = SERIES_KEYS["new_business_aprc_eur"]
    _mock_all(
        ecb_overrides={
            aar_key: _load(FIXTURE_FOR_KEY[aprc_key]),
            aprc_key: _load(FIXTURE_FOR_KEY[aar_key]),
        }
    )
    result = _run(tmp_path)
    # The identity check fires first (each response names its real series),
    # which is itself the stronger guarantee; either way we must not publish.
    assert result.exit_code in (2, 3)
    assert not (tmp_path / "mortgage.json").exists()


@respx.mock
def test_exit_3_when_the_aprc_falls_below_the_aar(tmp_path):
    """The swap above never reaches this gate; one reading under its AAR does."""
    key = SERIES_KEYS["new_business_aprc_eur"]
    payload = _load(FIXTURE_FOR_KEY[key])
    months = payload["structure"]["dimensions"]["observation"][0]["values"]
    (series,) = payload["dataSets"][0]["series"].values()
    series["observations"][str(len(months) - 1)][0] = 2.0
    _mock_all(ecb_overrides={key: payload})

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "Fees cannot be negative" in result.output
    assert not (tmp_path / "mortgage.json").exists()


@respx.mock
@pytest.mark.parametrize(
    ("stopped", "named"),
    [
        (["new_business_aar_eur"], "new_business.ref_period"),
        (["new_business_aprc_eur"], "new_business.aprc.ref_period"),
        (["new_business_volume_eur"], "new_business.monthly_volume.ref_period"),
        (["outstanding_aar_eur"], "outstanding_stock.ref_period"),
        ([fixation_rate_key(b, "EUR") for b in FIXATION_BUCKETS], "fixation.ref_period"),
        (["new_business_vol_reneg_eur"], "new_business_split.ref_period"),
    ],
)
def test_exit_3_when_any_published_block_has_gone_stale(tmp_path, stopped: list[str], named: str):
    """Every block is dated by its own month, and each can stop alone.

    Stopped at 2026-02, that block's month is past the limit on the pinned
    day while every other stays current. The БНБ blocks are dated by the
    newest month their ЕЦБ partner also carries, which is why the ЕЦБ series
    stopping is what ages them.
    """
    overrides = {}
    for key in (SERIES_KEYS.get(name, name) for name in stopped):
        months = _load(FIXTURE_FOR_KEY[key])["structure"]["dimensions"]["observation"][0]
        newest = months["values"][-1]["id"]
        short = (int(newest[:4]) - 2026) * 12 + int(newest[5:]) - 2
        overrides[key] = _ecb_without_its_newest_month(key, months_missing=short)
    _mock_all(ecb_overrides=overrides)

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert f"{named}: latest period 2026-02" in result.output
    assert not (tmp_path / "mortgage.json").exists()


@respx.mock
def test_exit_3_when_a_published_curve_skips_a_month(tmp_path):
    """MIR omitting one month passes every band and every cross-check, which
    read single months; the chart would join 2026-02 to 2026-04 with a line."""
    key = SERIES_KEYS["new_business_aprc_eur"]
    payload = _load(FIXTURE_FOR_KEY[key])
    months = [v["id"] for v in payload["structure"]["dimensions"]["observation"][0]["values"]]
    for series in payload["dataSets"][0]["series"].values():
        del series["observations"][str(months.index("2026-03"))]
    _mock_all(ecb_overrides={key: payload})

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "mortgage.new_business.aprc.series_by_period 2026-02→2026-04" in result.output
    assert not (tmp_path / "mortgage.json").exists()


@respx.mock
def test_nothing_is_written_when_any_stage_fails(tmp_path):
    """A partial panel must never land on disk."""
    _mock_all()
    respx.get(BNB_URL).mock(side_effect=httpx.ConnectError("down"))
    assert _run(tmp_path).exit_code == 4
    assert not (tmp_path / "mortgage.json").exists()


# ---------------------------------------------------------------------------
# The advertised source list (the CLI's contract with the runbook)
# ---------------------------------------------------------------------------


def test_refresh_advertises_exactly_the_supported_sources(tmp_path):
    """`--source` is what the maintenance runbook tells an operator to type.

    A source added to the CLI without a runbook entry (or the reverse) is how
    a refresh silently stops covering a payload. `mortgage-scrape` in
    particular must not exist: there is no scraped offered-rate tier.
    """
    result = CliRunner().invoke(
        main, ["refresh", "--source", "mortgage-scrape", "--out", str(tmp_path)]
    )
    assert result.exit_code != 0, "an unknown source must not be accepted"

    source_opt = next(p for p in main.commands["refresh"].params if p.name == "source")
    choices = set(source_opt.type.choices)
    assert choices == {
        "hicp",
        "unemployment",
        "mortgage",
        "credit",
        "city-price",
        "region-salary",
        "sector-salary",
        "salary-dist",
        "payroll",
        "house-market",
        "nsi-housing",
        "eu-compare",
        "all",
    }, f"the --source list changed: {sorted(choices)}"
    assert "mortgage-scrape" not in choices
