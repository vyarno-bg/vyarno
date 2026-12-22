"""Live upstream probes. **Skipped by default** — run them deliberately:

    pytest -m live            # only these
    pytest -m live -q -x      # stop at the first upstream that moved

Everything else in the suite is offline (fixtures + respx), because a test
that needs the internet cannot be a gate. These are the opposite: they hit
Eurostat, the ECB, NSI, BNB and imot.bg through the REAL connectors and
assert the live response still has the shape the parsers expect.

Why they exist: every wrong number this project has shipped came from an
upstream moving while the offline fixtures kept passing — a discontinued
cube frozen at Dec 2025, an ECB filter that stopped applying, a BNB
workbook column that shifted. Fixtures pin the parser; these pin the
premise. Run them when a refresh looks odd, and before believing a fixture.

They assert on SHAPE and PLAUSIBILITY, never on an exact current value —
upstream numbers change every month by design, and a test that pinned one
would fail for the wrong reason and get muted.

An environment that blocks an upstream (datacenter IPs get 403 from
imot.bg; BNB omits an intermediate TLS cert) reports SKIP with the reason,
not a failure: "the network here can't reach it" is not evidence that the
endpoint moved.
"""

from __future__ import annotations

import re
from datetime import UTC, date, datetime

import httpx
import pytest

from vyarno_pipeline import clock
from vyarno_pipeline.ecoicop_bg import ECOICOP2_BG, REGULATION_BG_XHTML, parse_annex
from vyarno_pipeline.mortgage import RATE_MAX_PCT, RATE_MIN_PCT
from vyarno_pipeline.payroll import BG_PAYROLL_TABLE, NSI_SECTION_DIVISIONS
from vyarno_pipeline.regions import PRICED_REGIONS, REGIONS, REGIONS_BY_CODE, SOFIA_CITY_CODE
from vyarno_pipeline.release_calendar import WATCHED
from vyarno_pipeline.sources.bnb import fetch_housing_stock_rate_bg
from vyarno_pipeline.sources.dv import fetch_tzpb_appendix
from vyarno_pipeline.sources.ecb import (
    CONSUMER_KEYS,
    OUTSTANDING_SERIES_START,
    SERIES_KEY_DIMS,
    SERIES_KEYS,
    fetch_mir_series,
)
from vyarno_pipeline.sources.eurostat import (
    CP_DIVISIONS,
    EU_COMPARE,
    EU_MEMBER_STATES,
    EVERYDAY_CODES,
    HEADLINE_SINCE_YEAR,
    INDEX_SINCE_YEAR,
    UNEMPLOYMENT_SINCE_PERIOD,
    fetch_eu_compare,
    fetch_hicp_index_bg,
    fetch_hicp_rates_bg,
    fetch_hicp_weights_bg,
    fetch_unemployment_bg,
    group_codes_in_basket,
)
from vyarno_pipeline.sources.imot import _min_districts_for, fetch_city_prices
from vyarno_pipeline.sources.nsi import fetch_region_salaries_eu, fetch_sector_salary_eu
from vyarno_pipeline.watch import ProbeError, marker_of

pytestmark = pytest.mark.live


def _skip_if_blocked_here(exc: Exception, upstream: str, hint: str):
    """Turn an environment-level block into a skip with the reason named."""
    pytest.skip(f"{upstream} unreachable from this environment ({exc!r}). {hint}")


def _months_old(period: str, today: date | None = None) -> int:
    """Whole months between a "YYYY-MM" period and today."""
    today = today or clock.today()
    year, month = (int(p) for p in period.split("-")[:2])
    return (today.year - year) * 12 + (today.month - month)


def _quarters_old(period: str, today: date | None = None) -> int:
    """Whole quarters between a "YYYY-Qn" period and today."""
    today = today or clock.today()
    year, quarter = period.split("-Q")
    return (today.year - int(year)) * 4 + ((today.month - 1) // 3 + 1 - int(quarter))


# How many months of the rate cube a detail probe reads. One is wrong for the
# reason `_newest_month_carrying` explains; three spans a flash window plus the
# full release before it, with a month to spare.
DETAIL_WINDOW = 3


def _newest_month_carrying(cube, required: set[str]) -> str:
    """The newest month with every one of `required` in it — not the newest month.

    **Eurostat's flash is the whole reason this is not `max(times)`.** The
    all-items rate for a month is published about two weeks before that month's
    divisions exist, so for two or three weeks in every month the newest month
    in this cube carries aggregates and nothing else. That is not a fault: it is
    the regime this site is built for, where `hicp_headline.json` moves to the
    flash month and `hicp_categories.json` stays exactly where the last full
    release left it (`docs/validation-gates.md` §"Gate 2", `docs/math.md`
    §"Eurostat's flash release separates them").

    A probe reading the newest month and expecting detail under it therefore
    reports "upstream reshaped the cube" on roughly a fifth of all days, against
    an upstream that is behaving exactly as documented. That is the failure mode
    the live suite can least afford — its entire value is that a red run means
    something, and a probe that cries wolf every month is one somebody stops
    running, taking the real signal with it.

    Reading the newest COMPLETE month instead keeps the assertion strict about
    what it actually cares about: that the detail is still published somewhere
    recent. The freshness check at each call site is what stops a widened window
    from hiding a cube that has genuinely stopped.
    """
    by_month: dict[str, set[str]] = {}
    for row in cube.rows:
        by_month.setdefault(row["time"], set()).add(row["coicop"])
    complete = [m for m, codes in by_month.items() if required <= codes]
    assert complete, (
        f"no month in {sorted(by_month)} carries all {len(required)} required codes. "
        f"That is wider than a flash window — the newest month being partial is "
        f"normal, every month being partial is a reshape."
    )
    return max(complete)


# ---------------------------------------------------------------------------
# Eurostat — the headline, the categories, the weights
# ---------------------------------------------------------------------------


def test_eurostat_still_serves_the_live_rate_cube():
    """prc_hicp_minr (RCH_A) must answer for CP00 + all 13 ver.2 divisions and
    be current.

    This is the cube the headline and every category rate come from. Its
    predecessor `prc_hicp_manr` was discontinued and froze — silently, with
    HTTP 200 — which is precisely what the freshness assertion catches.
    """
    cube = fetch_hicp_rates_bg(geo="BG", last_periods=3)
    by_cp: dict[str, list] = {}
    for r in cube.rows:
        by_cp.setdefault(r["coicop"], []).append(r)

    assert {"CP00", *CP_DIVISIONS} <= set(by_cp), (
        f"the live cube no longer returns every ver.2 division: "
        f"missing {sorted({'CP00', *CP_DIVISIONS} - set(by_cp))}"
    )
    latest = max(r["time"] for r in cube.rows)
    assert _months_old(latest) <= 4, (
        f"latest published rate is {latest} — more than 4 months old. The "
        f"cube may have been discontinued (this is how prc_hicp_manr died)."
    )
    headline = max(by_cp["CP00"], key=lambda r: r["time"])
    assert -5.0 < float(headline["value"]) < 30.0, (
        f"headline rate {headline['value']}% at {headline['time']} is outside "
        f"any plausible band — check the unit dimension."
    )


def test_eurostat_still_serves_the_index_back_to_the_floor():
    """Every code we publish must reach the floor, at both levels.

    **Asked of every code rather than of the cube**, because the floor is set by
    the shallowest one: `CP122` starts at 2003-12 for BG where most of the
    basket starts at 1996-12, and a check on TOTAL alone would pass through the
    exact case `INDEX_SINCE_YEAR` exists for. Gate 5 catches this at refresh
    time; catching it here says whether the floor can move rather than only that
    today's publish is safe.
    """
    published = ["CP00", *CP_DIVISIONS, *group_codes_in_basket(fetch_hicp_weights_bg(geo="BG"))]
    by_cp: dict[str, set[str]] = {}
    for r in fetch_hicp_index_bg(geo="BG").rows:
        by_cp.setdefault(r["coicop"], set()).add(str(r["time"]))

    # `HEADLINE_SINCE_YEAR` is a fetch of its own: the call above starts later.
    link = f"{HEADLINE_SINCE_YEAR}-12"
    further = fetch_hicp_index_bg(geo="BG", since_year=HEADLINE_SINCE_YEAR).rows
    reach = {r["coicop"] for r in further if r["time"] == link}
    assert reach >= {"CP00", *EVERYDAY_CODES}, f"{link} is gone from a row of hicp_headline.json"

    link = f"{INDEX_SINCE_YEAR}-12"
    short = [cp for cp in published if link not in by_cp.get(cp, set())]
    assert not short, (
        f"{short} carry no {link} reading. It is the denominator of the oldest "
        f"anchor the site offers, and gate 5 will fail the next refresh."
    )


def test_une_rt_m_still_starts_where_we_ask_it_to():
    """`UNEMPLOYMENT_SINCE_PERIOD` is the cube's own first month, so the whole
    series reaches the chart.

    Asked of the published cell rather than of the cube, because the three
    pinned dimensions each have a neighbour with a longer history: a filter that
    silently stopped matching would leave this passing on somebody else's rows.
    A month EARLIER than we ask for is a backfill and not a failure — it means
    the constant can move, which is what the assertion names.
    """
    rows = [
        r
        for r in fetch_unemployment_bg(geo="BG", since_period="1990-01")
        if r.get("s_adj") == "SA"
        and r.get("sex") == "T"
        and r.get("age") == "TOTAL"
        and r.get("unit") == "PC_ACT"
    ]
    assert rows, "the SA × T × TOTAL × PC_ACT cell is gone — re-enumerate the cube"
    first = min(str(r["time"]) for r in rows)
    assert first <= UNEMPLOYMENT_SINCE_PERIOD, (
        f"une_rt_m now starts at {first}, after the {UNEMPLOYMENT_SINCE_PERIOD} "
        f"we ask for — /how/'s chart is drawing a window Eurostat no longer fill."
    )


@pytest.mark.parametrize("indicator", EU_COMPARE, ids=lambda i: i.key)
def test_every_eu_comparison_cube_still_answers_every_member(indicator):
    """Each of the six cross-sections still has Bulgaria, the EU and most members.

    The fetch already refuses a relabelled code and a period without its
    anchors. What only the live cube can say is whether a member stopped
    reporting, which the page would name as missing and the gate allows up to
    three of.
    """
    fetch = fetch_eu_compare(indicator)
    geos = {str(r["geo"]) for r in fetch.rows}
    expected = set(EU_MEMBER_STATES) - set(indicator.not_applicable)
    assert "BG" in geos
    assert ("EU27_2020" in geos) == indicator.aggregate
    assert len(expected - geos) <= 3, f"{indicator.dataset} lacks {sorted(expected - geos)}"


def test_eurostat_ver2_weights_still_sum_to_the_full_basket():
    """prc_hicp_iw is per-thousand; the 13 ver.2 divisions must sum to ~1000.

    A basket that stops summing means Eurostat reshuffled the divisions, and
    the chain-reconciliation gate would start failing on the next refresh.
    """
    cube = fetch_hicp_weights_bg(geo="BG", last_periods=1)
    latest_year = max(str(r["time"]) for r in cube.rows)
    by_code = {r["coicop"]: float(r["value"]) for r in cube.rows if str(r["time"]) == latest_year}
    per_mille = sum(by_code[cp] for cp in CP_DIVISIONS)
    assert abs(per_mille - 1000.0) <= 5.0, (
        f"live {CP_DIVISIONS[0]}..{CP_DIVISIONS[-1]} weights sum to {per_mille} "
        f"per-thousand, expected 1000"
    )
    assert cube.dim == "coicop18", (
        f"the weights cube is keyed by {cube.dim!r} — that is the archived "
        f"ver.1 classification, not ver.2"
    )


def test_eurostat_weights_and_rates_still_agree_on_what_each_code_means():
    """The live cross-version check — the premise the whole basket rests on.

    `prc_hicp_iw` and `prc_hicp_minr` must give the SAME English label for
    every code we publish. In July 2026 they did not: the weights came from
    the ver.1 `prc_hicp_inw`, where CP12 means "Miscellaneous goods and
    services", while the rates came from ver.2, where CP12 means "Insurance
    and financial services". Offline fixtures cannot catch that drift
    recurring — only a live probe can.
    """
    from vyarno_pipeline.validate import validate_classification_agreement

    weights = fetch_hicp_weights_bg(geo="BG", last_periods=1)
    # Labels are dimension metadata and do not vary by month, so the window is
    # not about what is compared — it is about the fetch completing at all.
    # `fetch_hicp_rates_bg` requires every division to be present in what comes
    # back, and at the flash month none of them is, so a one-month window makes
    # this raise for two weeks out of every four. One year the weights really
    # did come from a ver.1 cube while the rates came from ver.2; the probe that
    # would catch that recurring must not be the one people have learned to
    # ignore.
    rates = fetch_hicp_rates_bg(geo="BG", last_periods=DETAIL_WINDOW)
    codes = [*CP_DIVISIONS, *group_codes_in_basket(weights)]

    validate_classification_agreement(
        codes=codes,
        weight_labels=weights.labels,
        rate_labels=rates.labels,
        weights_dim=weights.dim,
        rates_dim=rates.dim,
    )


def test_eurostat_still_publishes_group_level_detail_for_bg():
    """The detailed mode needs level-2 (group) weights AND rates for BG.

    If Eurostat stopped publishing them, every division's drill-down would
    empty out — the group-consistency gate would fail the refresh, and this
    probe says why.

    Asserted at the newest month that carries the whole group set rather than at
    the newest month full stop, because during a flash window those are not the
    same month and only one of them is a claim about Eurostat.
    """
    weights = fetch_hicp_weights_bg(geo="BG", last_periods=1)
    groups = group_codes_in_basket(weights)
    assert len(groups) >= 40, f"only {len(groups)} groups in BG's basket"
    parents = {g[:4] for g in groups}
    assert parents == set(CP_DIVISIONS), (
        f"divisions with no groups: {sorted(set(CP_DIVISIONS) - parents)}"
    )

    cube = fetch_hicp_rates_bg(geo="BG", last_periods=DETAIL_WINDOW, codes=groups)
    month = _newest_month_carrying(cube, set(groups))
    rated = {r["coicop"] for r in cube.rows if r["time"] == month}
    assert set(groups) <= rated, (
        f"at {month}, groups with a weight but no rate: {sorted(set(groups) - rated)}"
    )
    # The window above is wide enough to step over a flash month, which is also
    # wide enough to step over a cube that quietly stopped. This is what keeps
    # the first from buying the second: the newest COMPLETE month still has to be
    # recent. A flash costs one month, so anything past two is not a flash.
    assert _months_old(month) <= 3, (
        f"the newest month with full group detail is {month} — too old to be a "
        f"flash window, so the detail has stopped being published"
    )


def test_the_regulation_still_names_every_code_the_way_the_table_does():
    """The Bulgarian names come out of the Official Journal, not out of memory.

    An act in force is not edited in place, so a difference here means the
    Publications Office now serves a corrigendum or a different manifestation at
    that address, and either is a human's call before the names change.
    """
    response = httpx.get(REGULATION_BG_XHTML, timeout=60.0, follow_redirects=True)
    response.raise_for_status()
    assert parse_annex(response.text) == ECOICOP2_BG


# ---------------------------------------------------------------------------
# ECB MIR — the mortgage tiers
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("name", sorted(SERIES_KEYS))
def test_every_ecb_series_key_still_resolves(name):
    """Each fully-specified key must return exactly its own series.

    `fetch_mir_series` passes `expect_key`, so this also re-proves the
    identity check against live data: the day the ECB stops applying a
    filter, this fails instead of shipping another country's rate.
    """
    from vyarno_pipeline.sources.ecb import EURO_SWITCH_PERIOD

    series = fetch_mir_series(SERIES_KEYS[name])
    assert series, f"{name}: the live response carried no observations"
    latest = max(series)
    if name.endswith("_bgn"):
        # The BGN legs END at eurozone entry by design — they are the
        # pre-changeover half of the splice, not a live series. What must
        # hold is that they still reach the changeover, or the spliced
        # history would have a hole at the seam.
        assert latest >= EURO_SWITCH_PERIOD or _months_old(latest) >= 1, latest
        assert max(series) >= "2025-12", (
            f"{name}: BGN leg ends at {latest}, before the euro changeover "
            f"({EURO_SWITCH_PERIOD}) — the spliced history would have a gap"
        )
    else:
        assert _months_old(latest) <= 5, (
            f"{name}: latest observation {latest} is stale; MIR normally runs 6-8 weeks behind"
        )
    # Which band applies is read off the key's own DATA_TYPE_MIR slot, never off
    # the spelling of `name`. A substring test for "volume" matched the two
    # `new_business_volume_*` keys and missed the four `new_business_vol_*`
    # splits added beside them, so a percent band was asserted over a figure in
    # millions of euro — four of these went red on healthy upstreams, and a
    # probe that is red on correct data is one people stop running.
    data_type = SERIES_KEYS[name].split(".")[SERIES_KEY_DIMS.index("DATA_TYPE_MIR")]
    if data_type in ("R", "C"):
        assert RATE_MIN_PCT <= series[latest] <= RATE_MAX_PCT, (
            f"{name}: {series[latest]}% at {latest} is outside the plausible "
            f"BG mortgage band — the wrong cell or the wrong series"
        )
    else:
        # Monthly new lending, in millions of euro, and BG runs in the hundreds.
        # The floor is the rate band's own ceiling because the failure is the
        # same one the branch above names: a volume that reads like a percentage
        # is the rate cell answering under a volume key.
        assert series[latest] > RATE_MAX_PCT, (
            f"{name}: {series[latest]} at {latest} sits inside the rate band — "
            f"a lending volume that reads like a percentage is the wrong cell"
        )


# The three stock rates the constant below is a window over. They are split
# across two dicts because two of them feed `credit.json` and one feeds
# `mortgage.json`, so neither dict alone is "the three" the comment beside
# `OUTSTANDING_SERIES_START` describes.
_STOCK_KEYS = {
    name: key for name, key in {**SERIES_KEYS, **CONSUMER_KEYS}.items() if key.endswith(".O")
}


@pytest.mark.parametrize("name", sorted(_STOCK_KEYS))
def test_the_outstanding_stock_keys_still_reach_the_month_we_ask_them_from(name):
    """`OUTSTANDING_SERIES_START` is a window, not the month these series begin.

    The three stock keys start in three different months — probed 2026-08-22,
    A22 at 2013-04, A20 at 2019-12 and only L22 at 2022-01 — so the constant is
    the month all three are known to carry. Reading it as "there is nothing
    before it" is the mistake the comment beside it now names, and this is that
    comment made executable: a start EARLIER than the constant is the ordinary
    case here rather than a backfill, and only a start LATER than it means the
    window we fetch has an end the data does not fill.

    Asked with `start_period` at the constant itself, because that is the
    request the arm actually sends — a probe reaching further back would pass on
    months no gate ever sees.
    """
    series = fetch_mir_series(_STOCK_KEYS[name], start_period=OUTSTANDING_SERIES_START)
    assert series, f"{name}: nothing at or after {OUTSTANDING_SERIES_START}"
    first = min(series)
    assert first == OUTSTANDING_SERIES_START, (
        f"{name} answers a request from {OUTSTANDING_SERIES_START} with "
        f"{first} first — the window the cross-check fetches has an end the ЕЦБ "
        f"no longer fill, so the constant has to move or this key has stopped "
        f"being one all three share."
    )


# ---------------------------------------------------------------------------
# NSI — the regional wage table, all 28 oblasti
# ---------------------------------------------------------------------------


def test_nsi_workbook_still_carries_every_oblast_row():
    """Both editions must download and still carry all 28 district rows.

    NSI republishes these files on their own schedule; a renamed row, an added
    oblast, a shifted header or the two editions falling out of step are all
    caught by the connector's own guards, and this exercises them against the
    live workbooks rather than the fixture.

    The names are what the fixture cannot check. `regions.py` holds NSI's row
    labels as literal strings, and a fixture built from that table agrees with
    it by construction — so only a live read can tell us the labels are still
    theirs.
    """
    try:
        result = fetch_region_salaries_eu()
    except httpx.HTTPError as e:
        _skip_if_blocked_here(e, "NSI", "See docs/data-sources.md §NSI regional wage.")

    assert [r["code"] for r in result["regions"]] == [r.code for r in REGIONS], (
        "the live workbook no longer resolves to regions.py#REGIONS in order"
    )
    top = max(result["regions"], key=lambda r: r["value_eur"])
    assert top["code"] == SOFIA_CITY_CODE, (
        f"highest live wage is {top['code']} — Sofia-city must be, or the rows "
        f"were read against the wrong labels"
    )
    for r in result["regions"]:
        assert r["value_eur"] > 500, (r["code"], r["value_eur"])
        assert r["en_name"] and r["bg_name"], r["code"]
    assert re.fullmatch(r"\d{4}-Q[1-4]", result["ref_period"]), (
        f"NSI headline period {result['ref_period']!r} is not a quarter — the "
        "connector is reading the monthly sheet again"
    )
    assert _quarters_old(result["ref_period"]) <= 3, (
        f"latest NSI quarter {result['ref_period']} is stale"
    )


def test_nsi_still_publishes_both_editions_of_the_by_activity_table():
    """Both language editions must download and still agree, section by section.

    This arm reads TWO files where every other reads one, and that is what it
    is here for. `Labour_1.1.2.1_EUR_EN.xlsx` carries the English section names
    and `_EUR.xlsx` the Bulgarian ones, and the payload needs both — a run that
    got only one of them would have to invent the other language, which is the
    single thing this feature must not do. So there are two URLs, two sheet
    naming conventions (`{year}NaceRev2` against `{year}КИД2008`) and two ways
    for NSI to move a file, and none of them is exercised by the sibling probe
    above: `1.1.2.2` can sit exactly where it always has while `1.1.2.1` is
    renamed.

    Without this the first thing to notice would be a `--source all` run dying
    at exit 4 partway through, with the arms before it already rewritten on
    disk. That is the shape of failure the live suite exists to move earlier.

    `fetch_sector_salary_eu` raises rather than returns on a changed structure,
    so several of the connector's own guards are asserted just by getting here:
    the per-year block bounds, the 20-row count, and the cell-for-cell
    agreement that makes pairing the editions by position safe.
    """
    # **A 404 here is the finding, not an environment result.** The blanket
    # `except httpx.HTTPError` the probes above use turns every status into a
    # skip, and for imot.bg that is right — it answers datacenter IPs with 403,
    # so a block genuinely is about the network. NSI serve these files to
    # anyone. A 404 or a 410 from them means the workbook was renamed or
    # withdrawn, which is the single thing this test exists to report, and
    # skipping it would report "unreachable from this environment" over exactly
    # the failure that has to be loud.
    #
    # Everything else still skips: a 403, a rate limit, a 5xx or a timeout is
    # not evidence the file moved.
    try:
        result = fetch_sector_salary_eu()
    except httpx.HTTPStatusError as e:
        if e.response.status_code in (404, 410):
            raise AssertionError(
                f"NSI returned {e.response.status_code} for a by-activity workbook "
                f"({e.request.url}). The file was renamed or withdrawn — find its new "
                f"name in the timeseries directory and move SECTOR_SOURCE_URL_EN / _BG "
                f"together, since the two editions have to stay the same table."
            ) from e
        _skip_if_blocked_here(
            e, "NSI", "See docs/data-sources.md §'gross wage by economic activity'."
        )
    except httpx.TransportError as e:
        _skip_if_blocked_here(
            e, "NSI", "See docs/data-sources.md §'gross wage by economic activity'."
        )

    sectors = result["sectors"]
    # 19 NACE Rev 2 sections plus NSI's all-activities row. Pinned as a count
    # rather than a floor: a section appearing or disappearing is a
    # classification change, and КИД-2025 replaced КИД-2008 on 2025-01-01
    # without NSI having moved this table onto it yet. When they do, this is
    # where it should surface.
    assert len(sectors) == 20, f"NSI now publish {len(sectors)} activities, not 19 + Total"

    assert re.fullmatch(r"\d{4}-Q[1-4]", result["ref_period"]), (
        f"NSI by-activity period {result['ref_period']!r} is not a quarter — the "
        "connector is reading the monthly block again, where March carries the "
        "annual bonus and reads ~14% high"
    )
    assert _quarters_old(result["ref_period"]) <= 3, (
        f"latest NSI by-activity quarter {result['ref_period']} is stale"
    )

    for s in sectors:
        assert s["en_name"] and s["bg_name"], f"an activity is missing a name: {s}"
        # The payload gate's own band, re-checked against what NSI serve today.
        assert 200 <= s["value_eur"] <= 20000, s
        assert s["value_eur"] == s["series_by_period"][result["ref_period"]], (
            f"{s['en_name']}: the headline is not the published cell at "
            f"{result['ref_period']} — NSI's licence forbids distributing a "
            f"derived figure (docs/legal.md §НСИ)"
        )

    # **The all-activities row sits strictly inside the sections**, which is the
    # connector's wrong-block guard: `Total` appears in column 0 of four rows on
    # every sheet, two of them section titles with no data, so a read that
    # drifted onto the ownership block or the monthly table lands outside the
    # range it should be the middle of.
    total = next(s for s in sectors if s["en_name"] == "Total")
    others = [s["value_eur"] for s in sectors if s["en_name"] != "Total"]
    assert min(others) < total["value_eur"] < max(others), (
        f"all-activities {total['value_eur']} is outside the section range "
        f"[{min(others)}, {max(others)}] — the parse is on the wrong block"
    )

    # Two editions, not the same file twice. Serving the English workbook at
    # both URLs would pair row for row and agree on every cell — the check that
    # makes pairing safe cannot see it — and the Bulgarian card would render
    # NSI's English names under an NSI credit. The sheet-name regexes are what
    # actually refuse it; this pins the outcome from the other side.
    same = [s["en_name"] for s in sectors if s["en_name"] == s["bg_name"]]
    assert not same, f"both editions returned the same labels for: {same}"


# ---------------------------------------------------------------------------
# BNB — the outstanding housing book
# ---------------------------------------------------------------------------


def test_bnb_workbook_still_parses_and_agrees_with_the_ecb():
    """The BNB housing column must parse and match ECB MIR's outstanding series.

    They are the same book (BNB reports MIR to the ECB), so agreement is
    evidence both cells are still being read correctly — the live version of
    the cross-check gate.
    """
    from vyarno_pipeline.mortgage import CROSS_CHECK_TOLERANCE_PP

    try:
        rows = fetch_housing_stock_rate_bg()
    except httpx.HTTPError as e:
        _skip_if_blocked_here(
            e,
            "BNB",
            "BNB omits an intermediate certificate; see docs/data-sources.md §'BNB TLS setup'.",
        )
    latest = rows[-1]
    assert 0.25 <= latest["rate_pct"] <= 12.0, latest
    ecb = fetch_mir_series(SERIES_KEYS["outstanding_aar_eur"])
    shared = sorted(set(ecb) & {r["period"] for r in rows})
    assert shared, "BNB and ECB no longer overlap on any month"
    month = shared[-1]
    bnb_pct = next(r["rate_pct"] for r in rows if r["period"] == month)
    assert abs(bnb_pct - ecb[month]) <= CROSS_CHECK_TOLERANCE_PP, (
        f"{month}: BNB {bnb_pct}% vs ECB {ecb[month]}% — one read is wrong"
    )


# ---------------------------------------------------------------------------
# imot.bg — the per-city €/m² pages
# ---------------------------------------------------------------------------


def test_imot_pages_still_carry_the_district_price_block():
    """The read depends on one JS literal and one date list; confirm both.

    imot.bg blocks datacenter IPs, so a 403 here is an environment result rather
    than a layout change — it skips with that said out loud. Which means this
    test only ever runs where the refresh itself is run, and it is the only
    thing standing between a changed page and a payload nobody checked: the
    offline suite asserts against fixtures, and a fixture is exactly what cannot
    go stale on its own.

    Three cities rather than all 27, and these three: the largest, so the parse
    meets the widest value range; the smallest, because it is the one a flat
    district floor used to reject; and one in between. A full sweep belongs to
    the refresh, not to a test.
    """
    for code in ("sofiya", "targovishte", "ruse"):
        region = REGIONS_BY_CODE[code]
        try:
            raw = fetch_city_prices(region)
        except httpx.HTTPStatusError as e:
            if e.response.status_code in (403, 429):
                _skip_if_blocked_here(
                    e,
                    "imot.bg",
                    "It blocks datacenter IPs; run this from a normal network.",
                )
            raise
        except httpx.HTTPError as e:
            _skip_if_blocked_here(e, "imot.bg", "Network error, not a layout change.")

        assert raw["n_districts"] >= _min_districts_for(region), (
            f"{code}: {raw['n_districts']} districts parsed, below its floor"
        )
        assert all(100 <= v <= 10_000 for v in raw["districts"].values())

        # imot.bg's own snapshot list, which is the ONLY thing that says how old
        # these prices are — `as_of` is the day we looked, not the day they
        # recomputed. The extractor this replaced looked for «обновена на» and
        # matched nothing on any page ever, and only a live read can catch that
        # class of mistake: the offline test asserts against a fixture we wrote.
        assert re.fullmatch(r"\d{1,2}\.\d{1,2}\.\d{4}", raw["snapshot_date"] or ""), (
            f"{code}: imot.bg served the district block but no parseable "
            f'<select name="date"> snapshot list (got {raw["snapshot_date"]!r}). '
            f"Without it the payload can only be dated by the day we looked. "
            f"Check the page's own date list against "
            f"sources/imot.py#_snapshot_dates before trusting these as current."
        )


def test_the_imot_city_dropdown_still_offers_exactly_the_cities_we_cover():
    """`regions.py`'s slug table is data that cannot be computed, so it can only
    go stale.

    A city imot.bg adds would be missing from the picker with nothing to say so,
    and one they retire would 404 on a refresh. Both are silent against the
    fixtures, because the fixtures are built from this same table — so the
    dropdown is the only witness.
    """
    try:
        r = httpx.get(
            "https://www.imot.bg/sredni-ceni",
            timeout=30.0,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (Vyarno.bg data pipeline)"},
        )
        r.raise_for_status()
    except httpx.HTTPStatusError as e:
        if e.response.status_code in (403, 429):
            _skip_if_blocked_here(e, "imot.bg", "It blocks datacenter IPs.")
        raise
    except httpx.HTTPError as e:
        _skip_if_blocked_here(e, "imot.bg", "Network error, not a layout change.")

    html = r.content.decode("windows-1251", errors="replace")
    select = re.search(
        r"<select[^>]*\bname\s*=\s*[\"']?town[\"']?[^>]*>(.*?)</select>",
        html,
        re.DOTALL | re.IGNORECASE,
    )
    assert select, 'imot.bg no longer renders a <select name="town"> city list'
    # imot.bg serves <option> tags WITHOUT explicit </option> closes (HTML5
    # permits it; every browser accepts it). Match either form: a closed
    # <option>X</option> ends at the next <, an unclosed one ends at the next
    # <option or </select. The invariant the assertion protects — that the
    # dropdown offers exactly the 27 cities in PRICED_REGIONS — is unchanged.
    offered = {
        m.strip()
        for m in re.findall(r"<option[^>]*>([^<]+?)(?=<option|</select|$)", select.group(1))
    }
    ours = {r.city_bg for r in PRICED_REGIONS}
    assert ours <= offered, (
        f"imot.bg no longer offers {sorted(ours - offered)} — regions.py names "
        f"cities their dropdown does not, so a refresh would 404 on them"
    )
    assert not (offered - ours), (
        f"imot.bg now offers {sorted(offered - ours)}, which regions.py does not "
        f"cover. Add the row, with the slug read from its Location header, or a "
        f"whole city stays invisible to the picker with nothing saying so."
    )


# ---------------------------------------------------------------------------
# Държавен вестник — the ТЗПБ appendix behind the employer's side of the wedge
# ---------------------------------------------------------------------------


def test_dv_still_serves_the_zbdoo_material_the_payroll_table_addresses():
    """Each dated entry's `idMat` must still resolve to the act it names.

    This is the one upstream addressed by an opaque id rather than by a query
    anyone could reconstruct, so it is also the one that can silently start
    pointing somewhere else. `fetch_tzpb_appendix` refuses a material whose own
    header disagrees with the entry, and this is what runs that refusal against
    the live gazette rather than against a fixture of it.

    Shape and span, never the individual rates: ЗБДОО resets them every year by
    design, and a test pinning this year's would fail on the law changing.
    """
    for entry in BG_PAYROLL_TABLE:
        citation = entry["tzpb"]
        try:
            got = fetch_tzpb_appendix(
                citation["dv_material_id"],
                citation["appendix"],
                expect_issue=citation["gazette_issue"],
                expect_date=citation["gazette_date"].isoformat(),
            )
        except httpx.HTTPError as e:
            _skip_if_blocked_here(e, "dv.parliament.bg", "Network error, not a layout change.")

        activities = got["activities"]
        assert len(activities) >= 80, (
            f"{citation['appendix']} now carries {len(activities)} economic "
            f"activities. ЗБДОО appendices run to 87; a short read publishes no "
            f"ТЗПБ rate for whatever it dropped."
        )
        rates = {row["rate_pct"] for row in activities.values()}
        assert min(rates) >= 0.4 and max(rates) <= 1.1, (
            f"{citation['appendix']} spans {min(rates)}–{max(rates)}%, outside "
            f"КСО чл. 6, ал. 1, т. 7. Either the code moved or this is no "
            f"longer the rate column."
        )
        # Every division the section join names has to be present, or a whole
        # НСИ section loses its range with nothing on screen to say so.
        for section, divisions in NSI_SECTION_DIVISIONS.items():
            missing = [d for d in divisions if d not in activities]
            assert not missing, (
                f"{citation['appendix']} no longer carries КИД division(s) "
                f"{missing}, which NSI_SECTION_DIVISIONS maps to «{section}». "
                f"КИД has been renumbered — re-derive the join."
            )


# ---------------------------------------------------------------------------
# The release watcher's probes — one request each, against every upstream
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("source", sorted(WATCHED))
def test_every_watched_upstream_still_answers_with_a_publication_marker(source: str):
    """A probe that stops answering stops the watcher, and nothing else notices.

    The watcher reports a failed probe as a red tick, which is the signal — but
    only for as long as somebody reads it, and a tick fires 54 times a day. So
    this is where a moved endpoint is found deliberately: it runs the real
    `marker_of` against every row of the calendar and asserts each returns an
    instant in the past rather than a 404 or a response with no stamp on it.

    Shape and plausibility, never a particular date: these move by design.
    """
    for release in WATCHED[source]:
        try:
            marker = marker_of(release)
        except ProbeError as e:
            _skip_if_blocked_here(e, release.label, "Probe failed from here, not upstream.")
        assert marker < datetime.now(UTC), (
            f"{release.label} reports a publication instant in the future "
            f"({marker.isoformat()}). Nothing this site publishes would beat it."
        )
        assert marker.year >= 2020, (
            f"{release.label} answered {marker.isoformat()}, which is older than "
            f"any series here. That is a default timestamp, not a release."
        )
