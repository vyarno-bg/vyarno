"""Tests for the mortgage panel's gates and lending limits.

These are the anti-poison checks. A wrong upstream number must stop the
pipeline, never reach someone deciding on a home loan — so each gate is
tested against both the recorded-real values (must pass) and the specific
wrong values we know are possible (must raise).

The bounds test is calibrated on the two real historical mis-reads:
Austria's corporate outstanding rate (3.37%, in range — which is why the
identity check in `ecb.py`, not the bounds, is what catches it) and BNB's
consumer-credit column (14.83%, out of range — caught here).
"""

import json
import re
from datetime import date, timedelta
from pathlib import Path

import pytest

from vyarno_pipeline.credit import at_bnb_precision
from vyarno_pipeline.mortgage import (
    APRC_BELOW_AAR_TOLERANCE_PP,
    BNB_LENDING_LIMITS,
    CROSS_CHECK_TOLERANCE_PP,
    MAX_STALENESS_DAYS,
    MIN_SERIES_MONTHS,
    NEW_BUSINESS_VOLUME_TOLERANCE_PCT,
    PRUDENT_DSTI_PCT,
    RATE_MAX_PCT,
    RATE_MIN_PCT,
    MortgageValidationError,
    all_loans_in_euro,
    cross_check_fixation_rates,
    cross_check_new_business_volume,
    cross_check_outstanding,
    latest_period,
    lending_limits_at,
    newest_shared_period,
    rate_ahead_of_ecb,
    series_through,
    validate_aprc_above_aar,
    validate_fixation_rows,
    validate_freshness,
    validate_new_business_split,
    validate_published_freshness,
    validate_rate_series,
)
from vyarno_pipeline.sources.bnb import (
    FIXATION_BUCKETS,
    FIXATION_SHEET,
    parse_housing_fixation_xlsx,
    parse_new_rate_xlsx,
)


def series(start_year: int, months: int, value: float) -> dict[str, float]:
    """A synthetic monthly series long enough to clear the length gate."""
    out = {}
    year, month = start_year, 1
    for _ in range(months):
        out[f"{year}-{month:02d}"] = value
        month += 1
        if month == 13:
            year, month = year + 1, 1
    return dict(sorted(out.items()))


PROJECT_ROOT = Path(__file__).resolve().parents[2]
PUBLISHED = PROJECT_ROOT / "data" / "published" / "mortgage.json"


# ---------------------------------------------------------------------------
# Rate bounds and completeness
# ---------------------------------------------------------------------------


def test_accepts_a_plausible_series():
    validate_rate_series(series(2020, 36, 2.43), "test")


def test_rejects_the_consumer_credit_misread():
    """14.83% is the neighbouring BNB column. It must never pass as a mortgage."""
    bad = series(2020, 36, 2.43) | {"2023-01": 14.8261}
    with pytest.raises(MortgageValidationError, match="outside the plausible BG"):
        validate_rate_series(bad, "BNB outstanding")


@pytest.mark.parametrize("value", [0.0, -1.0, RATE_MAX_PCT + 0.01, 99.0])
def test_rejects_out_of_band_values(value):
    bad = series(2020, 36, 2.43) | {"2022-06": value}
    with pytest.raises(MortgageValidationError, match="outside the plausible BG"):
        validate_rate_series(bad, "test")


def test_bounds_bracket_the_real_bg_history_without_being_useless():
    """Wide enough for the real range, tight enough to catch consumer credit."""
    assert RATE_MIN_PCT < 2.40, "must admit the 2026 low"
    assert RATE_MAX_PCT > 8.0, "must admit the 2008-era outstanding peak"
    assert RATE_MAX_PCT < 14.0, "must still reject the 14.83% consumer column"


def test_rejects_a_truncated_series():
    """Two years of months, written out, either side of the floor.

    A length built as `MIN_SERIES_MONTHS - 1` is one month short of whatever
    the floor happens to be, so it agrees with a floor of three — and a reply
    carrying a quarter of the series would then publish as complete. The SPA
    draws a trend line off this, and three months cannot show a market.
    """
    assert MIN_SERIES_MONTHS == 24
    validate_rate_series(series(2024, 24, 2.43), "test")
    with pytest.raises(MortgageValidationError, match="expected at least"):
        validate_rate_series(series(2025, 23, 2.43), "test")


def test_rejects_an_empty_series():
    with pytest.raises(MortgageValidationError, match="empty"):
        validate_rate_series({}, "test")


def test_rejects_a_non_numeric_value():
    bad = series(2020, 36, 2.43) | {"2022-06": None}
    with pytest.raises(MortgageValidationError, match="expected a number"):
        validate_rate_series(bad, "test")


def test_rejects_unsorted_periods():
    ordered = series(2020, 36, 2.43)
    shuffled = {k: ordered[k] for k in reversed(list(ordered))}
    with pytest.raises(MortgageValidationError, match="not sorted"):
        validate_rate_series(shuffled, "test")


# ---------------------------------------------------------------------------
# APRC ≥ AAR
# ---------------------------------------------------------------------------


def test_accepts_aprc_above_aar():
    validate_aprc_above_aar({"2026-05": 2.43}, {"2026-05": 2.77})


def test_rejects_aprc_below_aar_because_fees_cannot_be_negative():
    with pytest.raises(MortgageValidationError, match="Fees cannot be negative"):
        validate_aprc_above_aar({"2026-05": 2.77}, {"2026-05": 2.43})


def test_tolerates_rounding_sized_inversions():
    """Two independently rounded series may cross by a hair. That's fine."""
    delta = APRC_BELOW_AAR_TOLERANCE_PP / 2
    validate_aprc_above_aar({"2026-05": 2.43}, {"2026-05": 2.43 - delta})


def test_compares_only_overlapping_periods():
    """The BGN and EUR legs end at different months; no spurious failure."""
    validate_aprc_above_aar({"2026-05": 2.43}, {"2026-04": 1.0})


# ---------------------------------------------------------------------------
# Freshness
# ---------------------------------------------------------------------------


def test_accepts_a_recent_reference_month():
    validate_freshness("2026-05", date(2026, 7, 24), "ECB MIR")


def test_rejects_a_stale_reference_month():
    with pytest.raises(MortgageValidationError, match="do not ship a stale"):
        validate_freshness("2024-01", date(2026, 7, 24), "ECB MIR")


def test_staleness_limit_accommodates_the_lag_without_admitting_a_stopped_source():
    """150 days: past MIR's 6–8 week lag, well short of two quarters.

    Both edges have to be pinned, because a floor alone is satisfied by a limit
    twice the width. Six months past the reference month, "the ЕЦБ stopped
    publishing in January" and "the panel is current" are the same payload —
    the site would go on quoting the January rate under a July `as_of`, which
    is the one failure this gate exists for.
    """
    assert MAX_STALENESS_DAYS == 150
    validate_freshness("2026-05", date(2026, 7, 24), "ECB MIR")  # 53 days: the normal lag
    with pytest.raises(MortgageValidationError, match="do not ship a stale"):
        validate_freshness("2026-01", date(2026, 7, 24), "ECB MIR")  # 173 days


def test_the_window_is_counted_from_the_day_the_reference_month_closes():
    """A month's rate describes the whole month, so its age starts when it ends.

    Counted from the first instead, every series is a month older than it is
    and a release with a month of its window left is refused.
    """
    closes = date(2026, 4, 1)
    validate_freshness("2026-03", closes + timedelta(days=MAX_STALENESS_DAYS), "ECB MIR")
    with pytest.raises(MortgageValidationError, match="do not ship a stale"):
        validate_freshness("2026-03", closes + timedelta(days=MAX_STALENESS_DAYS + 1), "ECB MIR")


def test_freshness_handles_a_december_reference_month():
    """Month arithmetic must roll the year over correctly."""
    validate_freshness("2025-12", date(2026, 1, 15), "ECB MIR")
    with pytest.raises(MortgageValidationError):
        validate_freshness("2025-12", date(2026, 12, 15), "ECB MIR")


def _blocks() -> dict:
    """A nested block, a `*_ref_period` beside a block's own and a list row."""
    return {
        "new_business": {
            "ref_period": "2026-05",
            "aprc": {"ref_period": "2026-05"},
            "stock_ref_period": "2026-05",
            "buckets": [{"ref_period": "2026-05"}],
        },
        "other": {"ref_period": "2026-05"},
    }


@pytest.mark.parametrize(
    ("age", "named"),
    [
        (lambda b: b["other"], "other.ref_period"),
        (lambda b: b["new_business"]["aprc"], "new_business.aprc.ref_period"),
        (lambda b: b["new_business"]["buckets"][0], "new_business.buckets[0].ref_period"),
    ],
)
def test_every_month_a_published_block_carries_is_held_to_the_window(age, named):
    """The walker, not a call per series, so each fails by its own path."""
    today = date(2026, 7, 24)
    validate_published_freshness(_blocks(), today)
    blocks = _blocks()
    age(blocks)["ref_period"] = "2026-01"
    with pytest.raises(MortgageValidationError, match=re.escape(f"{named}: latest period 2026-01")):
        validate_published_freshness(blocks, today)


def test_a_suffixed_month_is_held_to_the_window_too():
    blocks = _blocks()
    blocks["new_business"]["stock_ref_period"] = "2026-01"
    with pytest.raises(MortgageValidationError, match=re.escape("new_business.stock_ref_period")):
        validate_published_freshness(blocks, date(2026, 7, 24))


def test_a_quarter_is_refused_rather_than_skipped_by_the_monthly_window():
    with pytest.raises(MortgageValidationError, match="is not a month"):
        validate_published_freshness({"npl": {"ref_period": "2026-Q2"}}, date(2026, 7, 24))


# ---------------------------------------------------------------------------
# BNB vs ECB cross-check
# ---------------------------------------------------------------------------


def test_the_real_pair_agrees():
    result = cross_check_outstanding({"2026-05": 2.6717}, {"2026-05": 2.67}, "2026-05")
    assert result["status"] == "ok"
    assert result["delta_pp"] < 0.01


def test_rejects_the_blended_workbook_value():
    """4.12% (all household loans) vs 2.67% — the gate that catches the file mix-up."""
    with pytest.raises(MortgageValidationError, match="same book"):
        cross_check_outstanding({"2026-05": 4.1209}, {"2026-05": 2.67}, "2026-05")


def test_tolerance_is_tight_because_these_are_the_same_data():
    """BNB reports MIR to the ECB, so only rounding should separate them.

    An absolute, and a pair either side of it built from written-out figures.
    A ceiling of 0.5 admits 0.5 itself — two-thirds wider than the band, on the
    one gate that catches either side's outstanding-stock read drifting — and a
    pair expressed as `± CROSS_CHECK_TOLERANCE_PP / 2` agrees with whatever
    width is set. They agreed to 0.002 pp at 2026-05.
    """
    assert CROSS_CHECK_TOLERANCE_PP == 0.30
    cross_check_outstanding({"2026-05": 2.67}, {"2026-05": 2.92}, "2026-05")  # 0.25 pp
    with pytest.raises(MortgageValidationError, match="same book"):
        cross_check_outstanding({"2026-05": 2.67}, {"2026-05": 3.02}, "2026-05")  # 0.35 pp


# ---------------------------------------------------------------------------
# Lending limits (BNB borrower-based measures)
# ---------------------------------------------------------------------------


def test_limits_match_the_bnb_press_release():
    """Verbatim from PR_20240911_1_EN, in force 2024-10-01."""
    limits = lending_limits_at(date(2026, 7, 24))
    assert limits["ltv_max_pct"] == 85.0
    assert limits["dsti_max_pct"] == 50.0
    assert limits["maturity_max_years"] == 30
    assert limits["effective_from"] == "2024-10-01"


def test_min_down_payment_is_derived_from_the_ltv_cap():
    """15% down is the regulatory floor, not a convention we invented."""
    limits = lending_limits_at(date(2026, 7, 24))
    assert limits["min_down_payment_pct"] == 15.0
    assert limits["min_down_payment_pct"] == 100 - limits["ltv_max_pct"]


def test_dsti_is_measured_against_net_income():
    """The app's cap is a % of NET pay, so the units must match."""
    limits = lending_limits_at(date(2026, 7, 24))
    assert "net" in limits["dsti_income_basis"].lower()


def test_our_guidance_line_is_stricter_than_the_regulator_and_the_market():
    """The app must not flatter. 30% < ~38.5% observed < 50% legal ceiling.

    30 is written out because the ordering alone admits anything up to 38.5 —
    and a line set at 37 is still "stricter than the market" while being no
    line at all: it approves every payment BG borrowers already average. What
    the 30 is for is the difference between a payment a bank signs off and one
    that leaves room to live, and `AGENTS.md` lists loosening it under NEVER.
    """
    limits = lending_limits_at(date(2026, 7, 24))
    assert PRUDENT_DSTI_PCT == 30.0
    assert limits["observed_weighted_avg_dsti_pct"] > PRUDENT_DSTI_PCT, (
        "our line must be stricter than what BG borrowers actually carry"
    )
    assert limits["observed_weighted_avg_dsti_pct"] < limits["dsti_max_pct"]
    assert limits["prudent_dsti_pct"] == PRUDENT_DSTI_PCT


def test_raises_before_the_measures_took_effect():
    with pytest.raises(MortgageValidationError, match="No BNB lending-limit entry"):
        lending_limits_at(date(2024, 1, 1))


def test_a_limit_is_in_force_on_the_day_it_takes_effect():
    """«In force since 2024-10-01» includes the first of October."""
    entry = BNB_LENDING_LIMITS[-1]
    first_day = date.fromisoformat(entry["effective_from"])
    assert lending_limits_at(first_day)["effective_from"] == entry["effective_from"]


def test_limits_tighten_on_the_day_the_2026_decision_sets():
    """PR_20261207: LTV-O 80%, DSTI-O 45%, 30 years unchanged, from 2027-02-01.

    Both sides of the day, because the entry is in the table before it is in
    force and `lending_limits_at` is what keeps the two apart.
    """
    eve = lending_limits_at(date(2027, 1, 31))
    assert (eve["ltv_max_pct"], eve["dsti_max_pct"]) == (85.0, 50.0)
    assert eve["min_down_payment_pct"] == 15.0

    day = lending_limits_at(date(2027, 2, 1))
    assert day["effective_from"] == "2027-02-01"
    assert (day["ltv_max_pct"], day["dsti_max_pct"]) == (80.0, 45.0)
    assert day["maturity_max_years"] == 30
    assert day["min_down_payment_pct"] == 20.0
    assert "PR_20261207" in day["source_url"]


def test_the_entry_that_follows_is_published_beside_the_one_in_force():
    """`next` is what lets the site change over on БНБ's day rather than on
    the day of our next refresh, so it has to be the whole block the site
    reads — derived figures included — and it has to stop once it is in force.
    """
    eve = lending_limits_at(date(2027, 1, 31))
    assert eve["next"] == lending_limits_at(date(2027, 2, 1))
    assert eve["next"]["min_down_payment_pct"] == 20.0
    assert eve["next"]["prudent_dsti_pct"] == PRUDENT_DSTI_PCT
    assert "next" not in eve["next"]
    assert "next" not in lending_limits_at(
        date.fromisoformat(BNB_LENDING_LIMITS[-1]["effective_from"])
    )


def test_every_entry_keeps_our_line_under_the_market_and_the_market_under_the_law():
    """The ordering the page prints, for each decision and not only today's:
    a tighter legal ceiling must not slide under what borrowers carry without
    this saying so, and no entry may bring the law down to our own line.
    """
    for entry in BNB_LENDING_LIMITS:
        assert PRUDENT_DSTI_PCT < entry["observed_weighted_avg_dsti_pct"] < entry["dsti_max_pct"]
        assert 0 < entry["ltv_max_pct"] < 100
        assert entry["source_url"].startswith(("https://bnb.bg/", "https://www.bnb.bg/"))


def test_the_sites_offline_limits_are_this_table():
    """`content.js#HOME.lendingLimits` is what the page falls back to when
    `mortgage.json` never arrives, by the reader's date. It is a second copy of
    a legal figure, so it is read out of the file and held to this table row
    for row — an entry added here with no row there is a page that goes on
    quoting the old down payment offline.
    """
    src = (PROJECT_ROOT / "site" / "src" / "lib" / "content.js").read_text(encoding="utf-8")
    block = re.search(r"lendingLimits:\s*\[(.*?)\]", src, re.DOTALL)
    assert block is not None, "content.js no longer defines HOME.lendingLimits"
    rows = re.findall(
        r'from:\s*"([0-9-]+)",\s*minDownPaymentPct:\s*([0-9.]+),\s*'
        r"dstiMaxPct:\s*([0-9.]+),\s*maturityMaxYears:\s*([0-9]+)",
        block.group(1),
    )
    assert [(f, float(d), float(s), int(y)) for f, d, s, y in rows] == [
        (
            e["effective_from"],
            100.0 - e["ltv_max_pct"],
            e["dsti_max_pct"],
            e["maturity_max_years"],
        )
        for e in BNB_LENDING_LIMITS
    ]


def test_limit_entries_are_dated_and_ordered():
    """Same audit-trail discipline as BG_PAYROLL_TABLE: append, never mutate."""
    dates = [e["effective_from"] for e in BNB_LENDING_LIMITS]
    assert dates == sorted(dates)
    assert len(set(dates)) == len(dates)


# ---------------------------------------------------------------------------
# The published artefact
# ---------------------------------------------------------------------------


def test_published_json_passes_every_gate_it_claims_to():
    """The committed mortgage.json must satisfy the gates that produced it."""
    payload = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    nb, os_ = payload["new_business"], payload["outstanding_stock"]

    validate_rate_series(nb["series_by_period"], "published new business")
    validate_rate_series(nb["aprc"]["series_by_period"], "published APRC")
    validate_rate_series(os_["series_by_period"], "published outstanding")
    validate_aprc_above_aar(nb["series_by_period"], nb["aprc"]["series_by_period"])
    assert payload["cross_check"]["delta_pp"] <= CROSS_CHECK_TOLERANCE_PP


def test_published_json_has_no_scraped_offer_tier():
    """There is no scraped offered-rate tier, and one must not appear."""
    raw = PUBLISHED.read_text(encoding="utf-8")
    assert "financer" not in raw.lower()
    payload = json.loads(raw)
    for dead_key in ("indicative_offer", "sector_average", "aggregate_outstanding"):
        assert dead_key not in payload, f"schema 1.0 key {dead_key} still present"


def test_published_json_names_its_headline_tier_explicitly():
    """The SPA reads `headline` rather than inferring from key order."""
    payload = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    assert payload["schema_version"] == "4.2"
    assert payload["headline"] == "new_business"
    assert payload["headline"] in payload


def test_published_headline_is_the_aar_not_the_aprc():
    """The payment is computed from the interest rate; APRC would overstate it."""
    nb = json.loads(PUBLISHED.read_text(encoding="utf-8"))["new_business"]
    assert nb["value_pct"] < nb["aprc"]["value_pct"]
    assert "annualised agreed rate" in nb["rate_basis"].lower()


def test_published_tiers_carry_provenance_and_a_role():
    payload = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    for name in ("new_business", "outstanding_stock"):
        tier = payload[name]
        assert tier["_role"], f"{name} must say what question it answers"
        assert tier["source"] in ("ecb", "bnb")
        assert tier["source_url"].startswith("https://")
        assert tier["ref_period"] and tier["value_pct"] is not None
        assert tier["methodology_change"], f"{name} must flag the 2026 euro break"


def test_published_json_flags_the_eurozone_methodology_break():
    payload = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    for name in ("new_business", "outstanding_stock"):
        note = payload[name]["methodology_change"]
        assert "2026-01-01" in note
        assert "euro" in note.lower()


def test_published_lending_limits_are_present_for_the_spa():
    """Held to the table at the payload's own date, not to a literal: a figure
    written here is right until the day БНБ's next decision takes effect, and
    then fails the refresh that publishes the correct one.
    """
    payload = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    limits = payload["lending_limits"]
    table = lending_limits_at(date.fromisoformat(payload["as_of"]))
    for key in ("effective_from", "ltv_max_pct", "dsti_max_pct", "maturity_max_years"):
        assert limits[key] == table[key], key
    assert limits["min_down_payment_pct"] == 100 - limits["ltv_max_pct"]
    assert limits["prudent_dsti_pct"] < limits["dsti_max_pct"]
    # A payload built before an entry was added carries no `next`; one that
    # does carry it has to be carrying the table's.
    if "next" in limits:
        assert limits["next"] == table["next"]


def test_latest_period_picks_the_newest_month():
    assert latest_period({"2025-12": 1.0, "2026-05": 2.0, "2026-01": 3.0}) == "2026-05"
    with pytest.raises(MortgageValidationError):
        latest_period({})


# ---------------------------------------------------------------------------
# The fixed/floating split, and the renegotiation split — schema 3.0
# ---------------------------------------------------------------------------

FIXATION_XLSX = Path(__file__).parent / "fixtures" / "bnb_housing_new_business_fixation_bg.xlsx"


def _fixation_row(**over):
    row = {
        "period": "2026-06",
        "total_eur_m": 100.0,
        "total_rate_pct": 2.406,
        "volume_eur_m": dict(zip(FIXATION_BUCKETS, [99.0, 1.0, 0.0, 0.0])),
        "rate_pct": dict(zip(FIXATION_BUCKETS, [2.4, 3.0, 0.0, 2.5])),
    }
    return {**row, **over}


def test_fixation_buckets_must_add_up_to_the_total_bnb_prints():
    rows = [_fixation_row(period=f"2025-{m:02d}") for m in range(1, 13)] * 3
    validate_fixation_rows(rows)
    # A bucket dropping out of the workbook leaves every other cell intact, so
    # nothing but the sum can see it.
    rows[5] = _fixation_row(volume_eur_m=dict(zip(FIXATION_BUCKETS, [90.0, 1.0, 0.0, 0.0])))
    with pytest.raises(MortgageValidationError, match="buckets sum to"):
        validate_fixation_rows(rows)


def test_a_bucket_that_was_lent_into_must_carry_a_plausible_rate():
    rows = [_fixation_row(period=f"2025-{m:02d}") for m in range(1, 13)] * 3
    rows[2] = _fixation_row(rate_pct=dict(zip(FIXATION_BUCKETS, [24.0, 3.0, 0.0, 2.5])))
    with pytest.raises(MortgageValidationError, match="outside"):
        validate_fixation_rows(rows)
    # A bucket nobody lent into prints 0, and 0 is not a rate to be judged.
    rows[2] = _fixation_row(
        total_rate_pct=2.4,
        volume_eur_m=dict(zip(FIXATION_BUCKETS, [100.0, 0.0, 0.0, 0.0])),
        rate_pct=dict(zip(FIXATION_BUCKETS, [2.4, 0.0, 0.0, 0.0])),
    )
    validate_fixation_rows(rows)


@pytest.mark.parametrize(
    "rates",
    [[2.4, 2.5, 0.0, 3.0], [2.4, 0.3, 0.0, 2.5]],
    ids=["two-buckets-swapped", "a-decimal-point-in-a-thin-one"],
)
def test_the_four_rates_blend_to_the_one_bnb_print_for_the_whole(rates: list[float]):
    """Every rate here is one a bucket has had, and no amount is out of place."""
    rows = [_fixation_row(period=f"2025-{m:02d}") for m in range(1, 13)] * 3
    rows[4] = _fixation_row(rate_pct=dict(zip(FIXATION_BUCKETS, rates)))
    with pytest.raises(MortgageValidationError, match="buckets blend to"):
        validate_fixation_rows(rows)


def test_the_blend_leaves_room_for_rounding_and_no_more():
    rows = [_fixation_row(period=f"2025-{m:02d}") for m in range(1, 13)] * 3
    validate_fixation_rows([*rows, _fixation_row(total_rate_pct=2.4068)])
    with pytest.raises(MortgageValidationError, match="buckets blend to"):
        validate_fixation_rows([*rows, _fixation_row(total_rate_pct=2.4072)])


def test_bnb_s_own_workbook_blends_in_every_month_it_carries():
    rows = [at_bnb_precision(r) for r in parse_housing_fixation_xlsx(FIXATION_XLSX.read_bytes())]
    validate_fixation_rows(rows * (1 + MIN_SERIES_MONTHS // len(rows)))


def test_pure_new_lending_and_renegotiation_partition_new_business():
    total = {"2026-05": 599.12, "2026-06": 768.56}
    pure = {"2026-05": 479.79, "2026-06": 615.33}
    reneg = {"2026-05": 119.33, "2026-06": 153.23}
    validate_new_business_split(total, pure, reneg)
    with pytest.raises(MortgageValidationError, match="partition"):
        validate_new_business_split(total, pure, {**reneg, "2026-06": 53.23})


def test_the_fixation_total_rate_is_held_to_the_headline_band():
    # The buckets get a band of their own because a thin one holds a single
    # loan; the TOTAL is a market average and gets the headline band. A whole
    # block drifting into consumer credit moves this and no bucket sum.
    rows = [_fixation_row(period=f"2025-{m:02d}") for m in range(1, 13)] * 3
    rows[7] = _fixation_row(total_rate_pct=14.9)
    with pytest.raises(MortgageValidationError, match="headline band"):
        validate_fixation_rows(rows)


def test_a_fixation_cell_that_stopped_parsing_is_not_summed_around():
    # An unreadable cell arrives as None, and None in the volumes would sum as
    # a missing bucket rather than announce itself.
    rows = [_fixation_row(period=f"2025-{m:02d}") for m in range(1, 13)] * 3
    rows[3] = _fixation_row(volume_eur_m=dict(zip(FIXATION_BUCKETS, [99.0, None, 0.0, 0.0])))
    with pytest.raises(MortgageValidationError, match="unreadable cell"):
        validate_fixation_rows(rows)
    rows[3] = _fixation_row(total_eur_m=None)
    with pytest.raises(MortgageValidationError, match="unreadable cell"):
        validate_fixation_rows(rows)


def test_a_truncated_fixation_workbook_is_not_published_as_a_short_history():
    with pytest.raises(MortgageValidationError, match="expected at least"):
        validate_fixation_rows([_fixation_row(period=f"2026-{m:02d}") for m in range(1, 7)])


def test_the_split_legs_must_share_a_month_with_new_business():
    # The pure/renegotiated legs splice from their own BGN keys. A splice that
    # lands on different months leaves three well-formed series that describe
    # no common period, and every per-month check below would simply not run.
    with pytest.raises(MortgageValidationError, match="share no month"):
        validate_new_business_split({"2026-06": 768.56}, {"2025-01": 615.33}, {"2025-01": 153.23})


# The six euro months as both publishers print them, so the numbers the
# tolerance was drawn from are the numbers the test runs on. ЕЦБ MIR
# `A2C.A.B.A` against the printed total of the БНБ workbook's four buckets.
_EURO_VOLUME_ECB = {
    "2026-01": 447.35,
    "2026-02": 545.06,
    "2026-03": 630.89,
    "2026-04": 640.25,
    "2026-05": 599.12,
    "2026-06": 768.56,
}
_EURO_VOLUME_BNB = {
    "2026-01": 446.424,
    "2026-02": 544.191,
    "2026-03": 629.111,
    "2026-04": 638.771,
    "2026-05": 597.461,
    "2026-06": 767.075,
}


def test_the_two_publishers_must_agree_on_how_much_was_lent():
    # Real months, and the point of using them: the two disagree every single
    # one, always in the same direction, and the gate has to pass anyway.
    measured = cross_check_new_business_volume(_EURO_VOLUME_ECB, _EURO_VOLUME_BNB)
    assert measured["months"] == 6
    assert measured["worst_pct"] < NEW_BUSINESS_VOLUME_TOLERANCE_PCT
    # A month read out of step is the narrowest real failure — the workbook's
    # May against MIR's June is 22% — and 2026-04 against 2026-03 is the
    # tightest of the five at 1.74%, so that is the one worth pinning.
    shifted = {**_EURO_VOLUME_BNB, "2026-04": _EURO_VOLUME_BNB["2026-03"]}
    with pytest.raises(MortgageValidationError, match="New-business volume cross-check failed"):
        cross_check_new_business_volume(_EURO_VOLUME_ECB, shifted)


# 2025-12 as the three series print it: MIR's lev leg 1389 m lev, its
# euro-denominated loans 119.64 m, and БНБ's total of every loan, in euro.
_DEC_LEV, _DEC_EURO, _DEC_BNB = 1389.0, 119.64, 830.194


def test_a_month_before_the_changeover_is_the_loans_in_both_currencies():
    """The page's share of homes bought on credit is this over what was paid, and
    the lev leg alone read 78.4% of 2025 where the whole of it is 84.0%."""
    euro = {"2025-12": _DEC_EURO, "2026-01": 447.35}
    whole = all_loans_in_euro({"2025-12": _DEC_LEV}, euro, "2026-01", 1.95583)
    assert whole == {"2025-12": 829.82, "2026-01": 447.35}
    # A lev month with no euro reading beside it is refused, not taken as whole.
    with pytest.raises(MortgageValidationError, match="carries no 2025-12"):
        all_loans_in_euro({"2025-12": _DEC_LEV}, {"2026-01": 447.35}, "2026-01", 1.95583)


def test_the_volume_cross_check_reaches_back_across_the_changeover():
    """БНБ count every loan in euro, so what we publish for a month before the
    changeover is held to their total as it stands: 829.82 against 830.194. Lev
    left unconverted, or the loans made in euro left out, is refused."""
    bnb = {"2025-12": _DEC_BNB, **_EURO_VOLUME_BNB}
    whole = {"2025-12": 829.82, **_EURO_VOLUME_ECB}
    assert cross_check_new_business_volume(whole, bnb)["months"] == 7
    for short in (_DEC_LEV + _DEC_EURO, round(_DEC_LEV / 1.95583, 2)):
        with pytest.raises(MortgageValidationError, match="failed at 2025-12"):
            cross_check_new_business_volume({**whole, "2025-12": short}, bnb)


def test_a_volume_cross_check_with_no_month_to_run_on_is_not_a_pass():
    # The failure this refuses: one publisher stops where the other does not,
    # the overlap empties, and a gate that compared nothing returns green.
    with pytest.raises(MortgageValidationError, match="no month to compare"):
        cross_check_new_business_volume(_EURO_VOLUME_ECB, {"2025-12": 830.194})


def test_the_two_publishers_must_agree_on_each_fixation_bucket():
    bnb = {"up_to_1y": 2.4051, "1y_to_5y": 2.9582, "5y_to_10y": 0.0, "over_10y": 2.5234}
    ecb = {
        b: {"2026-06": v} for b, v in (("up_to_1y", 2.41), ("1y_to_5y", 2.96), ("over_10y", 2.52))
    }
    cross_check_fixation_rates(bnb, ecb, "2026-06")
    with pytest.raises(MortgageValidationError, match="Fixation cross-check"):
        cross_check_fixation_rates(bnb, {"up_to_1y": {"2026-06": 8.76}}, "2026-06")


def test_a_cross_check_runs_at_a_month_both_publishers_carry():
    """БНБ upload four days before the ЕЦБ, so their newest months differ.

    On 2026-08-27 both arms took each side's own newest and compared July
    against June. `newest_shared_period` is the month they agree exists.
    """
    assert (
        newest_shared_period(
            "the outstanding housing book",
            bnb_workbook={"2026-05", "2026-06", "2026-07"},
            ecb_mir={"2026-05", "2026-06"},
        )
        == "2026-06"
    )
    with pytest.raises(MortgageValidationError, match="no month is carried by all"):
        newest_shared_period(
            "the outstanding housing book",
            bnb_workbook={"2026-07"},
            ecb_mir={"2026-06"},
        )


def test_a_series_stops_where_the_block_that_carries_it_publishes():
    """The other half of pinning a block: the curve under the card.

    `newest_shared_period` moves the card back to the month both publishers
    carry and leaves the series untouched, so БНБ's extra month goes on drawing
    the last point of a chart whose card names the month before it.
    """
    series = {"2026-04": 2.68, "2026-05": 2.67, "2026-06": 2.66, "2026-07": 2.65}
    assert series_through(series, "2026-06") == {
        "2026-04": 2.68,
        "2026-05": 2.67,
        "2026-06": 2.66,
    }
    # A block at its publisher's newest keeps the series whole, and a month the
    # series skips cuts at the months it has — the thin fixation buckets do.
    assert series_through(series, "2026-07") == series
    assert max(series_through(series, "2026-06-15")) == "2026-06"


def test_a_bucket_is_read_at_the_month_asked_for_and_never_at_its_own_newest():
    """The 2026-08-27 red run, from the numbers the arm printed.

    `5y_to_10y` is thin enough to skip months — the ЕЦБ omit one nobody lent
    in, so their newest reading was 2026-05 while the workbook was at 2026-07.
    Comparing those two called a €123,000 month «the workbook column and the
    series key have stopped describing the same bucket», 2.8634 pp apart.
    """
    ecb = {"5y_to_10y": {"2026-04": 4.05, "2026-05": 4.07}}
    cross_check_fixation_rates({"5y_to_10y": 1.2066}, ecb, "2026-07")
    with pytest.raises(MortgageValidationError, match="5y_to_10y at 2026-05"):
        cross_check_fixation_rates({"5y_to_10y": 1.2066}, ecb, "2026-05")


def test_bnbs_newer_month_is_read_only_past_the_ecbs_last():
    ecb = {"2026-09": 2.41, "2026-10": 2.43}
    bnb = {"2026-09": 2.4102, "2026-10": 2.4271, "2026-11": 2.4012}
    assert rate_ahead_of_ecb(bnb, ecb, "x") == {
        "ref_period": "2026-11",
        "value_pct": 2.4012,
        "series_by_period": {"2026-11": 2.4012},
    }
    # Level, and a month БНБ have dated but not computed.
    assert rate_ahead_of_ecb(bnb, ecb | {"2026-11": 2.4}, "x") is None
    assert rate_ahead_of_ecb(bnb | {"2026-11": None}, ecb, "x") is None


@pytest.mark.parametrize("october", [8.6487, None])
def test_bnbs_newer_month_is_refused_where_the_last_shared_one_differs(october):
    """The consumer column in the housing one's place, or a cell that stopped parsing."""
    with pytest.raises(MortgageValidationError, match="stopped being one rate"):
        rate_ahead_of_ecb({"2026-10": october, "2026-11": 8.7}, {"2026-10": 2.43}, "x")


def test_a_new_consumer_loan_and_a_new_home_loan_are_two_columns():
    body = FIXATION_XLSX.read_bytes()
    housing, consumer = (parse_new_rate_xlsx(body, p) for p in ("housing", "consumer"))
    newest = max(housing)
    assert housing[newest] == parse_housing_fixation_xlsx(body)[-1]["total_rate_pct"]
    assert consumer[newest] > 3 * housing[newest]


def test_the_bnb_fixation_workbook_reads_as_the_housing_block():
    rows = parse_housing_fixation_xlsx(FIXATION_XLSX.read_bytes())
    assert len(rows) > 200, "the workbook runs monthly from 2007-01"
    latest = rows[-1]
    assert set(latest["volume_eur_m"]) == set(FIXATION_BUCKETS)
    # The claim the whole block exists to make: Bulgaria's mortgage market
    # floats. If this ever reads below half, the column has moved.
    floating = latest["volume_eur_m"]["up_to_1y"] / latest["total_eur_m"]
    assert floating > 0.9, f"{FIXATION_SHEET}: floating share read {floating:.1%}"


def test_a_reordered_housing_block_is_refused_rather_than_read():
    # The guard the bucket band leans on. `BUCKET_RATE_MAX_PCT` is 16 because a
    # thin bucket holds one loan and has reached 14.82% — which also admits the
    # consumer block in this same workbook (4.96-15.95%), so no bound can tell
    # the two apart. Only the labels can, and БНБ reordering the block would
    # otherwise report a floating market as a fixed one.
    import io

    import openpyxl

    wb = openpyxl.load_workbook(io.BytesIO(FIXATION_XLSX.read_bytes()))
    ws = wb[FIXATION_SHEET]
    moved = None
    for row in ws.iter_rows():
        for cell in row:
            if isinstance(cell.value, str) and cell.value.strip() == "над 10 години":
                cell.value = "над 10 години и повече"
                moved = cell.coordinate
                break
        if moved:
            break
    assert moved, "the fixture no longer carries the label this test moves"
    buf = io.BytesIO()
    wb.save(buf)
    with pytest.raises(ValueError, match="rate-fixation buckets"):
        parse_housing_fixation_xlsx(buf.getvalue())


def test_published_json_carries_the_split_and_names_its_one_publisher():
    payload = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    fixation = payload["fixation"]
    assert [b["bucket"] for b in fixation["buckets"]] == list(FIXATION_BUCKETS)
    assert round(sum(b["share_pct"] for b in fixation["buckets"])) == 100
    # The euro leg of MIR publishes no volume by fixation, so this block has one
    # source and the payload has to say so rather than implying two.
    assert fixation["source"] == "bnb"
    assert "no second publisher" in fixation["cross_check"]
    split = payload["new_business_split"]
    assert split["pure_new_eur_m"] + split["renegotiated_eur_m"] > 0
    assert 0 < split["renegotiated_share_pct"] < 100
