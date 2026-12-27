"""The property-market connectors, transform and gates.

Offline, against trimmed real cubes. The fixtures are the live 2026-Q2
responses cut down to a few quarters with every dimension left intact, so a
reshape upstream shows up here as a parse failure rather than as a fixture
nobody recognises.

What each test is for, since none of them is checking a number for its own
sake:

- the connectors, that a filter which matches nothing fails loudly. Eurostat
  answer an unknown unit or a misspelled purchase code with 200 OK and an
  empty `value` map, so every wrong query in this module succeeds.
- the transform, that a quarter reaches the payload only when BOTH cubes carry
  it. The value cube starts two years earlier than the count cube.
- the gates, that the one derived figure on the page reproduces from the two
  published figures beside it, and that the two purchase codes have not been
  swapped.
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import httpx
import pytest
import respx

from vyarno_pipeline.sources.eurostat import (
    ConstructionCubes,
    CubeFetch,
    EuHousePrices,
    HousingConditionsEu,
    _cube_to_rows,
    fetch_construction_bg,
    fetch_first_population_bg,
    fetch_house_price_index_eu,
    fetch_house_price_index_real_bg,
    fetch_house_sales_count_bg,
    fetch_house_sales_value_bg,
    fetch_housing_conditions_eu,
    fetch_housing_structure_bg,
    fetch_population_by_region_bg,
    fetch_price_to_income_eu,
)
from vyarno_pipeline.transform import (
    build_house_market_payload,
    build_house_market_structure_payload,
    build_house_price_eu_blocks,
    build_population_block,
)
from vyarno_pipeline.validate import (
    ValidationError,
    _validate_population,
    validate_house_market,
    validate_house_market_structure,
)

EUROSTAT_BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"
FIXTURES = Path(__file__).parent / "fixtures"

# **The dataset codes are written out here, never imported from the module under
# test.** Every route this file registers and every fixture it labels is keyed
# by one of them, so importing the constants would make the whole file agree
# with whatever `sources/eurostat.py` currently says — including the two sales
# codes exchanged, which differ by one letter and would invert `avg_deal_eur`
# end to end while the derivation still reproduced from whatever was in the two
# blocks. `hsnq` counts dwellings and `hsvq` is what was paid for them.
COUNT_DATASET = "prc_hpi_hsnq"
VALUE_DATASET = "prc_hpi_hsvq"
INDEX_DATASET = "prc_hpi_q"
REAL_INDEX_DATASET = "tipsho30"
TENURE_DATASET = "ilc_lvho02"
CENSUS_DWELLINGS_DATASET = "cens_21dwob_r3"
HOUSING_OVERBURDEN_DATASET = "ilc_lvho07a"
PERMITS_DATASET = "sts_cobp_q"
PERMITS_ANNUAL_DATASET = "sts_cobp_a"
CONSTRUCTION_COST_DATASET = "sts_copi_q"
PRICE_TO_INCOME_DATASET = "tipsho60"
OVERCROWDING_DATASET = "ilc_lvho05a"
WITH_PARENTS_DATASET = "ilc_lvps08"
POPULATION_DATASET = "demo_r_pjanaggr3"
FIRST_POPULATION_DATASET = "demo_gind"

STRUCTURE_FIXTURES = {
    TENURE_DATASET: "eurostat_tenure_bg.json",
    CENSUS_DWELLINGS_DATASET: "eurostat_census_dwellings_bg.json",
    HOUSING_OVERBURDEN_DATASET: "eurostat_housing_overburden_bg.json",
}


def _cube(name: str) -> dict:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def _fetch(name: str, dataset: str) -> CubeFetch:
    """A fixture as the connector would have returned it."""
    return CubeFetch(
        _cube_to_rows(_cube(name)),
        dataset,
        f"{EUROSTAT_BASE}/{dataset}?format=JSON&lang=EN&geo=BG",
        f"https://ec.europa.eu/eurostat/databrowser/view/{dataset}/default/table?lang=en",
    )


# The EU as Eurostat define it today, written out for the reason the dataset
# codes are: a member dropped from the connector's own list would leave the
# connector and the gate agreeing on a ranking one country short.
EU_MEMBERS = (
    "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "ES", "FI", "FR", "HR", "HU",
    "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK",
)  # fmt: skip


def _eu() -> EuHousePrices:
    return EuHousePrices(
        _fetch("eurostat_house_price_index_eu.json", INDEX_DATASET),
        _fetch("eurostat_house_price_real_eu.json", REAL_INDEX_DATASET),
        _fetch("eurostat_house_price_rate_eu.json", INDEX_DATASET),
    )


CONSTRUCTION_FIXTURES = {
    PERMITS_DATASET: "eurostat_building_permits_bg.json",
    PERMITS_ANNUAL_DATASET: "eurostat_building_permits_annual_bg.json",
    CONSTRUCTION_COST_DATASET: "eurostat_construction_cost_bg.json",
}


def _construction() -> ConstructionCubes:
    return ConstructionCubes(*(_fetch(name, ds) for ds, name in CONSTRUCTION_FIXTURES.items()))


@pytest.fixture
def market() -> dict:
    return build_house_market_payload(
        _fetch("eurostat_house_sales_count_bg.json", COUNT_DATASET),
        _fetch("eurostat_house_sales_value_bg.json", VALUE_DATASET),
        _fetch("eurostat_house_price_index_bg.json", INDEX_DATASET),
        _fetch("eurostat_house_price_real_bg.json", REAL_INDEX_DATASET),
        date(2026, 8, 12),
        eu=_eu(),
        construction=_construction(),
    )


@pytest.fixture
def structure() -> dict:
    return build_house_market_structure_payload(
        {ds: _fetch(name, ds) for ds, name in STRUCTURE_FIXTURES.items()},
        date(2026, 8, 12),
        price_to_income=_fetch("eurostat_price_to_income_eu.json", PRICE_TO_INCOME_DATASET),
        conditions=HousingConditionsEu(
            _fetch("eurostat_overcrowding_eu.json", OVERCROWDING_DATASET),
            _fetch("eurostat_with_parents_eu.json", WITH_PARENTS_DATASET),
        ),
        population=_fetch("eurostat_population_nuts3_bg.json", POPULATION_DATASET),
        first_population=_fetch("eurostat_population_first_bg.json", FIRST_POPULATION_DATASET),
    )


# --- the connectors --------------------------------------------------------


@respx.mock
def test_a_filter_that_matches_nothing_raises_instead_of_publishing_an_empty_series():
    """The whole failure mode of this module: a wrong filter returns 200 OK.

    `unit=NR` misspelled, `purchase=DW_EXIST` instead of `DW_EXST`, a period
    format the cube does not use — Eurostat answer all of them with a valid
    envelope and an empty `value` map. `_cube_to_rows` emits no rows for absent
    cells, which is correct and is also why nothing further down would notice:
    the payload would carry an empty series and every gate over it would pass
    vacuously.
    """
    empty = _cube("eurostat_house_sales_count_bg.json") | {"value": {}}
    respx.get(f"{EUROSTAT_BASE}/{COUNT_DATASET}").mock(return_value=httpx.Response(200, json=empty))
    with pytest.raises(ValueError, match="expected at least"):
        fetch_house_sales_count_bg(geo="BG")


def _cube_of_quarters(n: int, unit: str = "NR") -> dict:
    """A sales cube carrying `n` quarters, for the checks that need a full window.

    The committed fixtures are trimmed to three quarters so the diff stays
    readable, and the connectors refuse a response with too few periods —
    correctly, since that is what a filter matching nothing looks like. A test
    about the URL rather than about the data builds its own cube instead of
    being the reason that guard is loosened.
    """
    periods = [f"{2017 + i // 4}-Q{i % 4 + 1}" for i in range(n)]
    return {
        "id": ["freq", "unit", "geo", "time", "purchase"],
        "size": [1, 1, 1, n, 1],
        "dimension": {
            "freq": {"category": {"index": {"Q": 0}}},
            "unit": {"category": {"index": {unit: 0}}},
            "geo": {"category": {"index": {"BG": 0}}},
            "time": {"category": {"index": {p: i for i, p in enumerate(periods)}}},
            "purchase": {"category": {"index": {"TOTAL": 0}}},
        },
        "value": {str(i): 10000 + i for i in range(n)},
    }


@respx.mock
def test_the_connector_publishes_the_query_it_actually_ran():
    """The URL and the rows come out of one call so they cannot drift.

    A reader who does not believe a figure is told to re-run the query behind
    it, so the query has to be the one that produced the figure — not a URL
    assembled separately from constants that were right when they were typed.
    """
    respx.get(f"{EUROSTAT_BASE}/{COUNT_DATASET}").mock(
        return_value=httpx.Response(200, json=_cube_of_quarters(37))
    )
    fetched = fetch_house_sales_count_bg(geo="BG")
    requested = str(respx.calls.last.request.url)
    assert fetched.api_url == requested, (
        "the published api_url is not the URL the connector fetched, so a "
        "reader re-running it can get a different answer from the one published"
    )
    for pinned in ("geo=BG", "unit=NR"):
        assert pinned in fetched.api_url, f"{pinned} is missing from the published query"
    # No period bound, in either direction. A window pinned in code is a date
    # somebody has to maintain against an upstream nobody controls, and the
    # series is meant to grow — backwards on a backfill as well as forwards.
    assert "TimePeriod" not in fetched.api_url, (
        "the query bounds the period. The window belongs to the cube, not to us: "
        "pinning it freezes a date in the source that nothing will update."
    )


@respx.mock
def test_the_count_and_the_value_come_from_the_cubes_that_hold_them():
    """`hsnq` counts dwellings, `hsvq` is what was paid, and one letter separates them.

    Exchanged at the source, nothing downstream can tell: both connectors still
    fetch a cube that answers, the transform still pairs them on their shared
    quarters, and the gate's derivation check still reproduces — value over
    count is precisely what it recomputes, whichever name points at which cube.
    What inverts is the one figure on the page: an average deal of €58,000
    becomes €0.000017. So each connector's code is pinned to the unit that
    identifies it — a number of dwellings against euro — rather than to the
    module's own constants, which would agree with the exchange.
    """
    respx.get(f"{EUROSTAT_BASE}/{COUNT_DATASET}").mock(
        return_value=httpx.Response(200, json=_cube_of_quarters(45, unit="NR"))
    )
    respx.get(f"{EUROSTAT_BASE}/{VALUE_DATASET}").mock(
        return_value=httpx.Response(200, json=_cube_of_quarters(45, unit="EUR"))
    )

    count = fetch_house_sales_count_bg(geo="BG")
    assert count.dataset == COUNT_DATASET
    assert f"/{COUNT_DATASET}?" in count.api_url
    assert "unit=NR" in count.api_url, "the deal count is not being asked for as a number"

    value = fetch_house_sales_value_bg(geo="BG")
    assert value.dataset == VALUE_DATASET
    assert f"/{VALUE_DATASET}?" in value.api_url
    assert "unit=EUR" in value.api_url, "what households paid is not being asked for in euro"


@respx.mock
def test_every_structure_cube_is_pinned_to_one_slice_of_its_own_population():
    """Each of the four crosses several dimensions, and each has a wrong TOTAL.

    Tenure is crossed with household composition and poverty status; the census
    with building type; overburden with age, sex and poverty status. Leaving any
    of them unpinned returns hundreds of cells, and the transform would have to
    guess which one is the country — a guess that produces a plausible
    percentage every time.
    """
    for dataset, name in STRUCTURE_FIXTURES.items():
        respx.get(f"{EUROSTAT_BASE}/{dataset}").mock(
            return_value=httpx.Response(200, json=_cube(name))
        )
    fetched = fetch_housing_structure_bg(geo="BG")
    assert set(fetched) == set(STRUCTURE_FIXTURES)

    required = {
        TENURE_DATASET: ("hhcomp=TOTAL", "rskpovth=TOTAL"),
        CENSUS_DWELLINGS_DATASET: ("building=TOTAL",),
        HOUSING_OVERBURDEN_DATASET: ("age=TOTAL", "sex=T", "rskpovth=TOTAL"),
    }
    for dataset, pins in required.items():
        url = fetched[dataset].api_url
        for pin in pins:
            assert pin in url, f"{dataset} is not pinned to {pin} — its slice is a guess"


# --- the transform ---------------------------------------------------------


def test_a_quarter_reaches_the_average_only_when_both_cubes_carry_it(market):
    """The two cubes are published over different windows.

    The value series starts 2015-Q1 and the count series 2017-Q1, so eight
    quarters carry a value and no count. `value ÷ nothing` is not a small
    error — it is a figure with no denominator, and the way it would show up on
    the page is as an average deal for a quarter nobody counted.
    """
    deals = market["deals"]["series_by_period"]
    values = market["value"]["series_by_period"]
    avg = market["avg_deal_eur"]["series_by_period"]
    assert avg, "no quarter survived the pairing"
    for period in avg:
        assert period in deals and period in values, (
            f"{period} has an average deal but is missing from one of the two "
            f"cubes it is supposed to be computed from"
        )


def test_the_derivation_is_disclosed_with_the_queries_that_reproduce_it(market):
    """Eurostat permit derivation on condition it is stated to the end user.

    Stating it is not only a licence condition — it is the whole answer to
    somebody who thinks the number is invented. The payload names both cubes and
    publishes both queries, so the claim is checkable without trusting us.
    """
    block = market["avg_deal_eur"]
    assert block["_role"].startswith("DERIVED BY US"), "the derivation is not marked as ours"
    assert set(block["derived_from"]) == {VALUE_DATASET, COUNT_DATASET}
    assert len(block["derived_from_api_urls"]) == 2
    notes = market["notes"]
    assert "MODIFICATION NOTICE" in notes, "the envelope does not disclose the modification"
    assert "not responsible" in notes, "Eurostat's non-responsibility clause is missing"


def test_the_scope_the_page_depends_on_is_stated_in_the_payload(market):
    """The register counts every sale deed, so it is the higher number.

    Putting these counts beside the register's without saying so reads as a
    contradiction, and it is the one mistake on this subject that would cost
    the project its credibility. The payload carries the sentence so a consumer
    that renders the figure has the qualification in hand.
    """
    assert "households" in market["disclaimer"].lower()
    assert "register" in market["disclaimer"].lower()


# --- the gates -------------------------------------------------------------


def test_the_gates_pass_on_the_published_cubes(market, structure):
    validate_house_market(market)
    validate_house_market_structure(structure)


def test_an_average_that_does_not_reproduce_is_refused(market):
    """The identity a reader could check by hand, checked before publishing.

    An average built from a different quarter's denominator is arithmetically
    fine, internally consistent, and wrong in a way no plausibility band
    catches — every figure stays the right order of magnitude.
    """
    period = market["ref_period"]
    market["avg_deal_eur"]["series_by_period"][period]["total"] *= 1.2
    with pytest.raises(ValidationError, match="does not reproduce"):
        validate_house_market(market)


@pytest.mark.parametrize(("off_by_eur", "refused"), [(0.009, False), (0.011, True)])
def test_the_average_may_differ_from_the_quotient_by_its_rounding_and_no_more(
    market, off_by_eur: float, refused: bool
):
    """The test above is 20% out. The quotient is rounded to the cent, so a
    cent is the whole allowance, and a wider one admits a neighbouring
    quarter's denominator."""
    period = min(market["avg_deal_eur"]["series_by_period"])
    quotient = (
        market["value"]["series_by_period"][period]["total"]
        / market["deals"]["series_by_period"][period]["total"]
    )
    market["avg_deal_eur"]["series_by_period"][period]["total"] = quotient + off_by_eur
    if refused:
        with pytest.raises(ValidationError, match="does not reproduce"):
            validate_house_market(market)
    else:
        validate_house_market(market)


def test_a_headline_average_that_is_not_the_dated_quarter_is_refused(market):
    """The block's headline against the cell the block's own `ref_period` names.

    The reproduction check above walks `series_by_period` and never opens
    `latest`, so the headline is the one figure in this file the derivation
    cannot vouch for: it stays inside the band, the series under it still
    reproduces from both cubes, and `ref_period` goes on naming a quarter the
    headline no longer carries.

    **The fixture is round-tripped through JSON first, because that is the form
    this can go wrong in.** `transform.py` hands `latest` the same dict object
    as the series' newest entry, so in memory the two cannot disagree and the
    mutation below would move both. Serialising splits them into the two
    independent objects the published file carries — which is what the file
    keeps, what a hand-edit touches one of, and what
    `test_published_contracts.py` re-reads.
    """
    market = json.loads(json.dumps(market))
    market["avg_deal_eur"]["latest"]["total"] *= 1.2
    with pytest.raises(ValidationError, match="must BE the cell the payload dates"):
        validate_house_market(market)


def test_swapping_the_two_purchase_codes_is_refused(market):
    """`DW_NEW` and `DW_EXST` differ by one letter, and a swap stays plausible.

    Swapped at the source, counts and values move together, so the derivation
    still reproduces exactly and the band still passes. What does not survive is
    the relationship between them: a new build costs more per transaction than
    an existing dwelling in every quarter of the published series.

    The swap is applied to all three blocks for that reason. Swapping only the
    average trips the derivation check instead, which proves nothing about this
    guard — the failure being modelled is a mislabelling upstream of the
    arithmetic, where every figure still reproduces from every other.
    """
    for block in ("deals", "value", "avg_deal_eur"):
        for row in market[block]["series_by_period"].values():
            row["new"], row["existing"] = row["existing"], row["new"]
    with pytest.raises(ValidationError, match="DW_NEW and DW_EXST"):
        validate_house_market(market)


def test_an_average_outside_the_band_is_refused(market):
    """The band catches a unit error, not a market move — it is 3x wide at each end."""
    market["deals"]["series_by_period"][market["ref_period"]]["total"] = 1.0
    market["value"]["series_by_period"][market["ref_period"]]["total"] = 1.0
    market["avg_deal_eur"]["series_by_period"][market["ref_period"]] = {"total": 1.0}
    with pytest.raises(ValidationError, match="band"):
        validate_house_market(market)


def test_a_tenure_split_that_is_not_one_population_is_refused(structure):
    """Owners plus renters is the population, and a wrong slice misses by whole points."""
    structure["tenure"]["rent_pct"] = 40.0
    with pytest.raises(ValidationError, match="not the published total"):
        validate_house_market_structure(structure)


@pytest.mark.parametrize(("off_by_pp", "refused"), [(0.19, False), (0.21, True)])
def test_the_tenure_split_may_miss_its_total_by_a_rounding_step_and_no_more(
    structure, off_by_pp: float, refused: bool
):
    """Two shares published to one decimal can miss their sum by 0.2 pp at most."""
    tenure = structure["tenure"]
    tenure["rent_pct"] = tenure["total_pct"] - tenure["owner_pct"] + off_by_pp
    if refused:
        with pytest.raises(ValidationError, match="not the published total"):
            validate_house_market_structure(structure)
    else:
        validate_house_market_structure(structure)


# --- the deflated index, and the publisher's own flags ----------------------


def test_the_deflated_index_is_published_beside_the_nominal_one(market):
    """The one comparison this site exists to make, applied to property.

    Nominally the index sits far above its 2008 peak; deflated it does not, and
    a page that draws two decades of prices in the money of the day and
    cannot show the other line has left out the correction it was built for.

    Both come back on the SAME base and the same quarters, which is what lets
    them be drawn on one axis with nothing rescaled in the browser.
    """
    real = market["price_index_real"]
    nominal = market["price_index"]
    assert real["dataset"] == REAL_INDEX_DATASET
    assert real["base_year"] == nominal["base_year"]
    assert set(real["series_by_period"]) <= set(nominal["series_by_period"])
    # A flat map of period → level. `tipsho30` has no purchase dimension, so a
    # split here would be one we invented.
    for period, value in real["series_by_period"].items():
        assert isinstance(value, float), f"{period} is {value!r}, not a bare level"
    assert real["api_url"] != nominal["api_url"]
    assert "deflat" in real["note"].lower()


def test_eurostat_flags_travel_with_the_points_they_are_on(market):
    """A break, an estimate and a provisional reading are the publisher's words.

    Twenty-one years drawn as one unbroken line crosses two breaks Eurostat
    declared and seventeen quarters they call estimates. The page cannot decline
    to draw that unless the payload carries it, and a flag at a quarter the
    series does not hold would mark nothing.
    """
    for key in ("price_index", "price_index_real"):
        block = market[key]
        flags = block["status_by_period"]
        assert flags, f"{key} carries no flags at all — the cube publishes them"
        assert set(flags) <= set(block["series_by_period"]), (
            f"{key} flags a quarter its own series does not carry"
        )
    # The nominal block is split by purchase type and its flags are too, so a
    # renderer marking the total does not have to guess which field a letter is
    # about.
    nominal = market["price_index"]["status_by_period"]
    assert all(isinstance(v, dict) for v in nominal.values())
    assert any("total" in v for v in nominal.values())
    # The deflated block has no split, so its flags are bare letters.
    assert all(isinstance(v, str) for v in market["price_index_real"]["status_by_period"].values())


def test_an_index_on_the_wrong_base_is_refused(market):
    """`I15_Q` and `I25_Q` are one series on two bases and both answer 200.

    The base year is definitional: its four quarters average to 100 by
    construction. Anything else means the cube we read is not the cube we named
    — and the wrong one still draws a perfectly plausible line, three times
    flatter and with today at 109 instead of 273.
    """
    validate_house_market(market)  # the real payload passes

    rebased = json.loads(json.dumps(market))
    base = rebased["price_index"]["base_year"]
    for period in list(rebased["price_index"]["series_by_period"]):
        if period.startswith(f"{base}-Q"):
            for field in rebased["price_index"]["series_by_period"][period]:
                rebased["price_index"]["series_by_period"][period][field] *= 0.4
    with pytest.raises(ValidationError, match="different base"):
        validate_house_market(rebased)


def test_a_flag_outside_eurostats_own_vocabulary_is_refused(market):
    """A marker a reader cannot look up is worse than no marker."""
    tampered = json.loads(json.dumps(market))
    period = next(iter(tampered["price_index_real"]["status_by_period"]))
    tampered["price_index_real"]["status_by_period"][period] = "X"
    with pytest.raises(ValidationError, match="not one of Eurostat"):
        validate_house_market(tampered)

    orphan = json.loads(json.dumps(market))
    orphan["price_index_real"]["status_by_period"]["1999-Q1"] = "b"
    with pytest.raises(ValidationError, match="does not carry"):
        validate_house_market(orphan)


@respx.mock
def test_the_deflated_cube_refuses_a_filter_that_matches_nothing():
    """Same failure mode as every other cube here: a wrong unit answers 200."""
    empty = _cube("eurostat_house_price_real_bg.json") | {"value": {}}
    respx.get(f"{EUROSTAT_BASE}/{REAL_INDEX_DATASET}").mock(
        return_value=httpx.Response(200, json=empty)
    )
    with pytest.raises(ValueError, match="expected at least"):
        fetch_house_price_index_real_bg(geo="BG")


# --- Bulgaria against the EU -----------------------------------------------


def _eu_cube(geos: list[str], n: int = 46) -> dict:
    """An index cube over `geos` and `n` quarters from 2015-Q1, for the connector.

    The committed EU fixtures are trimmed to seven quarters, under the window
    the connector insists on for the reason `_cube_of_quarters` gives.
    """
    periods = [f"{2015 + i // 4}-Q{i % 4 + 1}" for i in range(n)]
    return {
        "id": ["freq", "purchase", "unit", "geo", "time"],
        "size": [1, 1, 1, len(geos), n],
        "dimension": {
            "freq": {"category": {"index": {"Q": 0}}},
            "purchase": {"category": {"index": {"TOTAL": 0}}},
            "unit": {"category": {"index": {"I15_Q": 0}}},
            "geo": {"category": {"index": {g: i for i, g in enumerate(geos)}}},
            "time": {"category": {"index": {p: i for i, p in enumerate(periods)}}},
        },
        "value": {str(i): 100.0 for i in range(len(geos) * n)},
    }


@respx.mock
def test_the_eu_comparison_asks_for_every_member_and_refuses_a_short_answer():
    """One request names every country, and a country it does not get back fails it.

    The repeated `geo=` form is the one multi-value filter Eurostat honour, and
    it drops a code the cube does not carry without an error. Greece is the one
    member neither cube publishes; any other absence is a ranking one row short.
    """
    published = ["EU27_2020", "EA21", *(g for g in EU_MEMBERS if g != "EL")]
    route = respx.get(f"{EUROSTAT_BASE}/{INDEX_DATASET}").mock(
        return_value=httpx.Response(200, json=_eu_cube(published))
    )
    fetched = fetch_house_price_index_eu()
    requested = str(route.calls.last.request.url)
    assert fetched.api_url == requested
    for geo in (*EU_MEMBERS, "EU27_2020", "EA21"):
        assert f"geo={geo}&" in f"{requested}&", f"{geo} is not asked for"
    assert "purchase=TOTAL" in requested and "unit=I15_Q" in requested

    route.mock(return_value=httpx.Response(200, json=_eu_cube([g for g in published if g != "PT"])))
    with pytest.raises(ValueError, match="no rows for PT"):
        fetch_house_price_index_eu()


def test_only_greece_is_excused_from_the_comparison(market):
    """The gate skips a member declared unpublished, so the declaration is the hole.

    Adding a lagging country to `HOUSE_EU_NOT_PUBLISHED` would get a refresh
    past the missing-member gate and publish a ranking without it, with every
    check green.
    """
    for key in ("price_index_eu", "price_index_real_eu"):
        block = market[key]
        assert set(block["not_published"]) == {"EL"}
        assert set(block["series_by_geo"]) == {*EU_MEMBERS, "EU27_2020", "EA21"} - {"EL"}


def test_greece_stops_being_unpublished_the_day_its_index_arrives():
    """One cube may load it before the other, and each block speaks for its own."""
    eu = _eu()
    greek = [{**row, "geo": "EL"} for row in eu.nominal.rows if row["geo"] == "PT"]
    blocks = build_house_price_eu_blocks(
        eu._replace(nominal=eu.nominal._replace(rows=[*eu.nominal.rows, *greek]))
    )
    assert blocks["price_index_eu"]["not_published"] == {}
    assert "EL" in blocks["price_index_eu"]["series_by_geo"]
    assert set(blocks["price_index_real_eu"]["not_published"]) == {"EL"}


@pytest.mark.parametrize("key", ["price_index_eu", "price_index_real_eu"])
def test_a_member_missing_from_the_comparison_is_refused(market, key):
    del market[key]["series_by_geo"]["RO"]
    with pytest.raises(ValidationError, match="no series for RO"):
        validate_house_market(market)


@pytest.mark.parametrize("key", ["price_index_eu", "price_index_real_eu"])
def test_a_member_on_another_base_is_refused(market, key):
    """`I25_Q` for one country ranks it against the rest by the rebasing factor."""
    for period in list(market[key]["series_by_geo"]["PT"]):
        market[key]["series_by_geo"]["PT"][period] *= 0.6
    with pytest.raises(ValidationError, match=r"PT\] averages"):
        validate_house_market(market)


@pytest.mark.parametrize(
    ("key", "own"), [("price_index_eu", "price_index"), ("price_index_real_eu", "price_index_real")]
)
def test_bulgarias_row_in_the_comparison_is_the_series_the_page_draws(market, key, own):
    """A different purchase type for every country passes every per-country check.

    New dwellings for all 27 are on the right base, complete and flagged; only
    Bulgaria's own row, held against the index the rest of the page draws,
    shows the slice moved.
    """
    newest = max(market[key]["series_by_geo"]["BG"])
    market[key]["series_by_geo"]["BG"][newest] += 0.01
    with pytest.raises(ValidationError, match=f"{own} carries"):
        validate_house_market(market)


def test_a_member_that_stopped_publishing_is_refused(market):
    series = market["price_index_eu"]["series_by_geo"]["SE"]
    for period in [p for p in series if not p.startswith("2015")]:
        del series[period]
    with pytest.raises(ValidationError, match="stopped publishing"):
        validate_house_market(market)


def test_the_rates_are_read_at_the_quarter_the_index_ends(market):
    block = market["price_index_eu"]
    block["rate_ref_period"] = "2026-Q1"
    with pytest.raises(ValidationError, match="compares two releases"):
        validate_house_market(market)


def test_a_country_indexed_at_the_rate_quarter_without_a_rate_is_refused(market):
    del market["price_index_eu"]["annual_rate_pct"]["HU"]
    with pytest.raises(ValidationError, match="HU carry an index"):
        validate_house_market(market)


def test_bulgarias_rate_in_the_cross_section_is_its_own(market):
    market["price_index_eu"]["annual_rate_pct"]["BG"] += 0.1
    with pytest.raises(ValidationError, match="its own block says"):
        validate_house_market(market)


# --- supply: permits and the cost of building -------------------------------


def _drop(cube: dict, dim: str, code: str) -> dict:
    """The cube as Eurostat answer a query that matched no cell of `dim=code`."""
    at = cube["id"].index(dim)
    stride = 1
    for size in cube["size"][at + 1 :]:
        stride *= size
    position = cube["dimension"][dim]["category"]["index"][code]
    kept = {
        k: v for k, v in cube["value"].items() if int(k) // stride % cube["size"][at] != position
    }
    return cube | {"value": kept}


@respx.mock
def test_the_supply_queries_ask_for_the_raw_residential_series():
    """Each code here has a neighbour that answers 200 with a plausible series.

    `SCA` is a model re-estimated every release, `CPA_F41001` adds
    residences for communities back in, and `PRC_PRR` holds cells Eurostat
    imputed from `COST`. And the seasonally adjusted series has no rate on a
    year earlier, so a query that drifted to it loses a unit and fails.
    """
    routes = {
        ds: respx.get(f"{EUROSTAT_BASE}/{ds}").mock(
            return_value=httpx.Response(200, json=_cube(name))
        )
        for ds, name in CONSTRUCTION_FIXTURES.items()
    }
    fetched = fetch_construction_bg(geo="BG")
    expected = (
        (fetched.permits, PERMITS_DATASET, "BPRM_DW", ("I21", "PCH_SM")),
        (fetched.permits_annual, PERMITS_ANNUAL_DATASET, "BPRM_DW", ("THS", "I21")),
        (fetched.cost, CONSTRUCTION_COST_DATASET, "COST", ("I21", "PCH_SM")),
    )
    for cube, dataset, indicator, units in expected:
        assert cube.dataset == dataset
        requested = str(routes[dataset].calls.last.request.url)
        assert cube.api_url == requested
        pinned = ("geo=BG", "s_adj=NSA", "cpa2_1=CPA_F41001_X_410014", f"indic_bt={indicator}")
        for param in (*pinned, *(f"unit={u}" for u in units)):
            assert f"{param}&" in f"{requested}&", f"{dataset} does not pin {param}"

    routes[CONSTRUCTION_COST_DATASET].mock(
        return_value=httpx.Response(
            200,
            json=_drop(_cube(CONSTRUCTION_FIXTURES[CONSTRUCTION_COST_DATASET]), "unit", "PCH_SM"),
        )
    )
    with pytest.raises(ValueError, match="unit=PCH_SM"):
        fetch_construction_bg(geo="BG")


def test_eurostats_provisional_flags_travel_with_the_construction_cost(market):
    """No gate can see a flag the transform dropped: every figure is still right."""
    cost = market["construction_cost"]
    assert cost["status_by_period"]["2026-Q3"] == "p"
    assert cost["rate_status_by_period"]["2026-Q3"] == "p"
    assert "2023-Q4" not in cost["status_by_period"]


@pytest.mark.parametrize("key", ["building_permits", "construction_cost"])
def test_a_supply_rate_of_another_series_is_refused(market, key):
    """Eurostat's rate has to reproduce from the index a year apart, within rounding."""
    market[key]["annual_rate_pct"]["2025-Q2"] += 0.2
    with pytest.raises(ValidationError, match="rate is of another series"):
        validate_house_market(market)


@pytest.mark.parametrize("key", ["building_permits", "construction_cost"])
def test_a_supply_index_on_another_base_is_refused(market, key):
    """Rescaled whole, the rates still reproduce; only the base year shows it."""
    series = market[key]["series_by_period"]
    for period in series:
        series[period] = round(series[period] * 1.25, 1)
    with pytest.raises(ValidationError, match="does not average 100"):
        validate_house_market(market)


@pytest.mark.parametrize("key", ["building_permits", "construction_cost"])
def test_a_quarter_with_an_index_a_year_back_and_no_rate_is_refused(market, key):
    del market[key]["annual_rate_pct"]["2026-Q3"]
    with pytest.raises(ValidationError, match="no annual rate there"):
        validate_house_market(market)


@pytest.mark.parametrize("key", ["building_permits", "construction_cost"])
def test_a_supply_block_dated_by_another_quarter_is_refused(market, key):
    market[key]["ref_period"] = "2026-Q2"
    with pytest.raises(ValidationError, match="its series ends at 2026-Q3"):
        validate_house_market(market)


@pytest.mark.parametrize(("as_of", "refused"), [("2027-09-30", False), ("2027-10-01", True)])
def test_a_supply_series_four_quarters_behind_is_the_last_one_published(market, as_of, refused):
    """2026-Q3 is four quarters before 2027-Q3 and five before 2027-Q4."""
    market["as_of"] = as_of
    if refused:
        with pytest.raises(ValidationError, match="quarters before the payload's own date"):
            validate_house_market(market)
    else:
        validate_house_market(market)


def test_an_annual_permit_count_two_years_short_is_refused(market):
    annual = market["building_permits"]["annual"]
    for year in ("2024", "2025"):
        del annual["dwellings_thousands_by_year"][year], annual["index_by_year"][year]
    annual["ref_period"] = "2023"
    with pytest.raises(ValidationError, match="more than 2 years before"):
        validate_house_market(market)


def test_a_permit_count_of_another_building_type_is_refused(market):
    """The count a reader sees is the level of the index it is published beside."""
    market["building_permits"]["annual"]["dwellings_thousands_by_year"]["2023"] += 3
    with pytest.raises(ValidationError, match="another building type"):
        validate_house_market(market)


def test_the_annual_permits_are_the_quarters_they_add_up_to(market):
    """A count and an index that agree with each other and not with the quarters.

    The annual cube cut on another slice is internally consistent; only its
    mean against the quarterly series beside it shows it is not the same one.
    """
    annual = market["building_permits"]["annual"]
    counts, index = annual["dwellings_thousands_by_year"], annual["index_by_year"]
    counts["2024"] = round(counts["2024"] * 1.1, 1)
    index["2024"] = round(100 * counts["2024"] / counts["2021"], 1)
    with pytest.raises(ValidationError, match="two slices of the cube"):
        validate_house_market(market)


@pytest.mark.parametrize(
    ("path", "period"),
    [
        (("building_permits", "status_by_period"), "2026-Q3"),
        (("construction_cost", "rate_status_by_period"), "2026-Q3"),
        (("building_permits", "annual", "status_by_year"), "2025"),
    ],
)
def test_a_supply_flag_outside_eurostats_vocabulary_is_refused(market, path, period):
    node = market
    for key in path:
        node = node[key]
    node[period] = "i"
    with pytest.raises(ValidationError, match="not one of Eurostat's"):
        validate_house_market(market)


# --- house prices against income, every member -----------------------------


@respx.mock
def test_price_to_income_asks_for_both_units_and_excuses_no_member():
    """Greece is the house price cubes' gap, not this one's.

    The exemption `_require_geos` gives the price indices would let a refresh
    publish this cross-section a country short with every check green.
    """
    cube = _cube("eurostat_price_to_income_eu.json")
    route = respx.get(f"{EUROSTAT_BASE}/{PRICE_TO_INCOME_DATASET}").mock(
        return_value=httpx.Response(200, json=cube)
    )
    fetched = fetch_price_to_income_eu()
    requested = str(route.calls.last.request.url)
    assert fetched.api_url == requested
    for param in ("unit=PTIR_LT_AVG", "unit=PTIR_I25", "geo=EL", "geo=BG", "geo=EU27_2020"):
        assert f"{param}&" in f"{requested}&", f"tipsho60 is not asked for {param}"

    route.mock(return_value=httpx.Response(200, json=_drop(cube, "geo", "EL")))
    with pytest.raises(ValueError, match="no rows for EL"):
        fetch_price_to_income_eu()


def test_a_country_short_of_a_year_misses_its_own_average(structure):
    """A window cut at 2005 leaves Bulgaria's mean far from the 100 it is defined by."""
    series = structure["price_to_income"]["series_by_geo"]["BG"]
    for year in [y for y in series if y < "2005"]:
        del series[year]
    with pytest.raises(ValidationError, match=r"price_to_income\[BG\] averages"):
        validate_house_market_structure(structure)


@pytest.mark.parametrize(("shift", "refused"), [(0.1, False), (0.2, True)])
def test_the_average_may_miss_100_by_the_rounding_and_no_more(structure, shift, refused):
    """Twenty-six years each moved by `shift`/26 move the mean by `shift`/26."""
    series = structure["price_to_income"]["series_by_geo"]["PT"]
    for year in series:
        series[year] = round(series[year] + shift / len(series), 6)
    if refused:
        with pytest.raises(ValidationError, match=r"price_to_income\[PT\] averages"):
            validate_house_market_structure(structure)
    else:
        validate_house_market_structure(structure)


def test_every_member_is_in_the_price_to_income_cross_section(structure):
    del structure["price_to_income"]["series_by_geo"]["EL"]
    with pytest.raises(ValidationError, match="no series for EL"):
        validate_house_market_structure(structure)


def test_a_member_that_stopped_reporting_is_refused(structure):
    series = structure["price_to_income"]["series_by_geo"]["SE"]
    for year in ("2024", "2025"):
        del series[year]
    # Rescaled so its own average still holds, which leaves only the lag to see.
    mean = sum(series.values()) / len(series)
    for year in series:
        series[year] = series[year] * 100 / mean
    with pytest.raises(ValidationError, match="ends at 2023"):
        validate_house_market_structure(structure)


def test_bulgarias_fixed_base_index_is_the_same_series(structure):
    """One year of the 2025-based index from another edition breaks the identity."""
    index = structure["price_to_income"]["index_bg"]["series_by_period"]
    index["2015"] += 1.0
    with pytest.raises(ValidationError, match="not one series"):
        validate_house_market_structure(structure)


def test_the_fixed_base_reads_100_in_its_base_year(structure):
    index = structure["price_to_income"]["index_bg"]["series_by_period"]
    for year in index:
        index[year] = round(index[year] * 1.1, 2)
    with pytest.raises(ValidationError, match="does not read 100 in 2025"):
        validate_house_market_structure(structure)


@pytest.mark.parametrize(("as_of", "refused"), [("2027-12-31", False), ("2028-01-01", True)])
def test_a_price_to_income_year_two_editions_old_is_the_last_one_published(
    structure, as_of, refused
):
    structure["as_of"] = as_of
    if refused:
        with pytest.raises(ValidationError, match="more than 2 years before"):
            validate_house_market_structure(structure)
    else:
        validate_house_market_structure(structure)


def test_price_to_income_flags_travel_and_are_eurostats_own(structure):
    block = structure["price_to_income"]
    assert block["status_by_geo"]["BG"]["2025"] == "dp"
    block["status_by_geo"]["BG"]["2025"] = "i"
    with pytest.raises(ValidationError, match="not one of Eurostat's"):
        validate_house_market_structure(structure)


# --- overcrowding and young adults in the parental household ----------------


@respx.mock
def test_both_conditions_cubes_ask_for_the_headline_and_its_two_halves():
    """`rskpovth=A_60` and `sex=M` are each a plausible share on their own."""
    routes = {
        ds: respx.get(f"{EUROSTAT_BASE}/{ds}").mock(
            return_value=httpx.Response(200, json=_cube(name))
        )
        for ds, name in (
            (OVERCROWDING_DATASET, "eurostat_overcrowding_eu.json"),
            (WITH_PARENTS_DATASET, "eurostat_with_parents_eu.json"),
        )
    }
    fetched = fetch_housing_conditions_eu()
    expected = (
        (
            fetched.overcrowding,
            OVERCROWDING_DATASET,
            ("rskpovth=TOTAL", "rskpovth=A_60", "rskpovth=B_60", "age=TOTAL", "sex=T"),
        ),
        (fetched.with_parents, WITH_PARENTS_DATASET, ("sex=T", "sex=M", "sex=F", "age=Y25-34")),
    )
    for cube, dataset, pinned in expected:
        assert cube.dataset == dataset
        requested = str(routes[dataset].calls.last.request.url)
        assert cube.api_url == requested
        for param in (*pinned, "unit=PC", "geo=EL", "sinceTimePeriod=2015"):
            assert f"{param}&" in f"{requested}&", f"{dataset} does not pin {param}"

    # Greece is in both cubes, so neither may excuse it.
    for dataset, name in (
        (OVERCROWDING_DATASET, "eurostat_overcrowding_eu.json"),
        (WITH_PARENTS_DATASET, "eurostat_with_parents_eu.json"),
    ):
        routes[dataset].mock(return_value=httpx.Response(200, json=_drop(_cube(name), "geo", "EL")))
        with pytest.raises(ValueError, match="no rows for EL"):
            fetch_housing_conditions_eu()
        routes[dataset].mock(return_value=httpx.Response(200, json=_cube(name)))


@pytest.mark.parametrize(("key", "half"), [("overcrowding", "A_60"), ("with_parents", "M")])
def test_a_half_read_as_the_headline_is_another_slice(structure, key, half):
    """The headline is the average of its halves, so a half in its place sits outside.

    Bulgaria's people above the poverty line, or its men, swapped in for the
    whole population: a plausible share every year, and on the far side of
    the real headline from the other half.
    """
    block = structure[key]
    headline = block["series_by_geo"]["BG"]
    block["series_by_geo"]["BG"], block["bg_halves"][half] = block["bg_halves"][half], headline
    with pytest.raises(ValidationError, match="outside its two halves"):
        validate_house_market_structure(structure)


@pytest.mark.parametrize("key", ["overcrowding", "with_parents"])
def test_a_headline_may_sit_past_a_half_by_the_rounding_and_no_more(structure, key):
    block = structure[key]
    halves = sorted(h["2025"] for h in block["bg_halves"].values())
    block["series_by_geo"]["BG"]["2025"] = round(halves[1] + 0.1, 1)
    validate_house_market_structure(structure)
    block["series_by_geo"]["BG"]["2025"] = round(halves[1] + 0.2, 1)
    with pytest.raises(ValidationError, match="outside its two halves"):
        validate_house_market_structure(structure)


@pytest.mark.parametrize("key", ["overcrowding", "with_parents"])
def test_every_member_is_in_each_conditions_cross_section(structure, key):
    del structure[key]["series_by_geo"]["EL"]
    with pytest.raises(ValidationError, match="no series for EL"):
        validate_house_market_structure(structure)


@pytest.mark.parametrize("key", ["overcrowding", "with_parents"])
def test_a_conditions_member_two_years_behind_is_refused(structure, key):
    series = structure[key]["series_by_geo"]["HU"]
    del series["2024"], series["2025"]
    with pytest.raises(ValidationError, match=r"HU\] ends at 2023"):
        validate_house_market_structure(structure)


@pytest.mark.parametrize("key", ["overcrowding", "with_parents"])
def test_a_conditions_block_dated_by_another_year_is_refused(structure, key):
    structure[key]["ref_period"] = "2024"
    with pytest.raises(ValidationError, match="series ends at 2025"):
        validate_house_market_structure(structure)


def test_conditions_flags_are_eurostats_own(structure):
    assert structure["overcrowding"]["status_by_geo"]["LT"]["2025"] == "p"
    structure["with_parents"]["status_by_geo"]["LU"]["2025"] = "i"
    with pytest.raises(ValidationError, match="not one of Eurostat's"):
        validate_house_market_structure(structure)


@pytest.mark.parametrize(("key", "half"), [("overcrowding", "B_60"), ("with_parents", "F")])
def test_the_break_in_2016_travels_with_bulgarias_halves(structure, key, half):
    """A half drawn beside its headline needs the same break the headline has."""
    assert structure[key]["bg_halves_status"][half] == {"2016": "b"}
    structure[key]["bg_halves_status"][half]["2016"] = "i"
    with pytest.raises(ValidationError, match=rf"BG {half}\] flags 2016"):
        validate_house_market_structure(structure)


# --- population by област ---------------------------------------------------

# Three of the 28, written out rather than read from regions.py, for the
# reason the dataset codes are: Sofia-city is the one whose Eurostat label is
# not НСИ's, and Софийска област is the one a lookup by «Sofia» finds instead.
NUTS_WRITTEN_OUT = {"BG311": "vidin", "BG411": "sofiya", "BG412": "sofia-oblast"}


@respx.mock
def test_the_population_query_asks_for_every_age_group_of_every_oblast():
    route = respx.get(f"{EUROSTAT_BASE}/{POPULATION_DATASET}").mock(
        return_value=httpx.Response(200, json=_cube("eurostat_population_nuts3_bg.json"))
    )
    cube = fetch_population_by_region_bg()
    requested = str(route.calls.last.request.url)
    assert cube.dataset == POPULATION_DATASET and cube.api_url == requested
    pinned = (
        "unit=NR",
        "sex=T",
        "sinceTimePeriod=2000",
        "geo=BG",
        *(f"geo={n}" for n in NUTS_WRITTEN_OUT),
    )
    for param in (*pinned, *(f"age={a}" for a in ("TOTAL", "Y_LT15", "Y15-64", "Y_GE65", "UNK"))):
        assert f"{param}&" in f"{requested}&", f"the population query does not pin {param}"

    route.mock(
        return_value=httpx.Response(
            200, json=_drop(_cube("eurostat_population_nuts3_bg.json"), "geo", "BG425")
        )
    )
    with pytest.raises(ValueError, match="no rows for BG425"):
        fetch_population_by_region_bg()


@respx.mock
def test_a_nuts_code_that_names_another_place_fails_the_fetch():
    """A NUTS revision keeps codes that look the same and moves what they mean."""
    cube = _cube("eurostat_population_nuts3_bg.json")
    labels = cube["dimension"]["geo"]["category"]["label"]
    labels["BG411"], labels["BG412"] = labels["BG412"], labels["BG411"]
    respx.get(f"{EUROSTAT_BASE}/{POPULATION_DATASET}").mock(
        return_value=httpx.Response(200, json=cube)
    )
    with pytest.raises(ValueError, match=r"BG411 is 'Sofia', not 'Sofia \(stolitsa\)'"):
        fetch_population_by_region_bg()


def test_population_is_keyed_by_the_oblast_codes_the_other_payloads_use(structure):
    block = structure["population"]
    for nuts, code in NUTS_WRITTEN_OUT.items():
        assert block["nuts3_by_region"][code] == nuts
    # Sofia-city holds a fifth of the country, and Софийска област a sixth of that.
    assert block["series_by_region"]["sofiya"]["TOTAL"]["2025"] == 1_295_931
    assert block["series_by_region"]["sofia-oblast"]["TOTAL"]["2025"] == 224_701
    assert block["national"]["TOTAL"]["2025"] == 6_437_360
    assert block["ref_period"] == "2025"
    assert block["ages"] == ["TOTAL", "Y_LT15", "Y15-64", "Y_GE65"]
    assert min(block["national"]["TOTAL"]) == "2000"


def test_people_of_unknown_age_stop_the_transform():
    cube = _cube("eurostat_population_nuts3_bg.json")
    dims = cube["id"]
    index = {d: cube["dimension"][d]["category"]["index"] for d in dims}
    position = {"freq": "A", "unit": "NR", "sex": "T", "age": "UNK", "geo": "BG311", "time": "2024"}
    flat = 0
    for d, size in zip(dims, cube["size"], strict=True):
        flat = flat * size + index[d][position[d]]
    cube["value"][str(flat)] = 12
    cube_fetch = CubeFetch(_cube_to_rows(cube), POPULATION_DATASET, "", "")
    with pytest.raises(ValueError, match="unknown age in BG311 2024"):
        build_house_market_structure_payload(
            {ds: _fetch(name, ds) for ds, name in STRUCTURE_FIXTURES.items()},
            date(2026, 8, 12),
            price_to_income=_fetch("eurostat_price_to_income_eu.json", PRICE_TO_INCOME_DATASET),
            conditions=HousingConditionsEu(
                _fetch("eurostat_overcrowding_eu.json", OVERCROWDING_DATASET),
                _fetch("eurostat_with_parents_eu.json", WITH_PARENTS_DATASET),
            ),
            population=cube_fetch,
            first_population=_fetch("eurostat_population_first_bg.json", FIRST_POPULATION_DATASET),
        )


def test_an_age_group_from_another_slice_breaks_its_oblast_sum(structure):
    """Men aged 15-64 in place of everyone aged 15-64 is a plausible count."""
    group = structure["population"]["series_by_region"]["vidin"]["Y15-64"]
    group["2025"] = group["2025"] // 2
    with pytest.raises(ValidationError, match=r"vidin's three age groups add to"):
        validate_house_market_structure(structure)


def test_an_oblast_counted_twice_breaks_the_national_sum(structure):
    """Both sums of a region hold when its numbers are another region's."""
    regions = structure["population"]["series_by_region"]
    regions["sofia-oblast"] = json.loads(json.dumps(regions["sofiya"]))
    with pytest.raises(ValidationError, match=r"the 28 области add to"):
        validate_house_market_structure(structure)


def test_every_oblast_is_published_once(structure):
    del structure["population"]["series_by_region"]["kardzhali"]
    with pytest.raises(ValidationError, match=r"missing \['kardzhali'\]"):
        validate_house_market_structure(structure)


def test_a_hole_in_the_population_years_is_refused(structure):
    block = structure["population"]
    for by_age in (block["national"], *block["series_by_region"].values()):
        for points in by_age.values():
            del points["2010"]
    with pytest.raises(ValidationError, match="not one unbroken run"):
        validate_house_market_structure(structure)


@pytest.mark.parametrize(("as_of", "refused"), [("2027-12-31", False), ("2028-01-01", True)])
def test_population_two_years_old_is_the_last_edition_allowed(structure, as_of, refused):
    """Called on its own: every other annual block runs out on the same day."""
    structure["as_of"] = as_of
    if refused:
        with pytest.raises(ValidationError, match="newest 1 January is 2025"):
            _validate_population(structure)
    else:
        _validate_population(structure)


@respx.mock
def test_the_first_estimate_is_the_count_on_1_january_and_says_so():
    cube = _cube("eurostat_population_first_bg.json")
    route = respx.get(f"{EUROSTAT_BASE}/{FIRST_POPULATION_DATASET}").mock(
        return_value=httpx.Response(200, json=cube)
    )
    fetched = fetch_first_population_bg()
    assert fetched.api_url == str(route.calls.last.request.url)
    assert "indic_de=JAN" in fetched.api_url and "geo=BG" in fetched.api_url
    # The mid-year average is in the same dimension, a few thousand away.
    cube["dimension"]["indic_de"]["category"]["label"]["JAN"] = "Average population - total"
    route.mock(return_value=httpx.Response(200, json=cube))
    with pytest.raises(ValueError, match="JAN reads 'Average population - total'"):
        fetch_first_population_bg()


def test_the_country_runs_past_its_regions_by_the_years_only_it_has(structure):
    ahead = structure["population"]["first_estimate"]
    assert ahead["series_by_period"] == {"2026": 6_423_207}
    assert ahead["ref_period"] == "2026" and ahead["dataset"] == FIRST_POPULATION_DATASET
    assert "2026" not in structure["population"]["national"]["TOTAL"]
    validate_house_market_structure(structure)


def test_there_is_no_first_estimate_once_the_regions_have_the_year():
    regions = _fetch("eurostat_population_nuts3_bg.json", POPULATION_DATASET)
    first = _fetch("eurostat_population_first_bg.json", FIRST_POPULATION_DATASET)
    same = first._replace(rows=[r for r in first.rows if str(r["time"]) <= "2025"])
    assert build_population_block(regions, same)["first_estimate"] is None


@pytest.mark.parametrize(
    ("points", "ref_period", "said"),
    [
        ({"2027": 6_423_207}, "2027", "does not follow 2025"),
        ({}, "2026", "does not follow 2025"),
        ({"2026": 6_423_207}, "2025", "dated 2025, not 2026"),
        # Bulgaria's deaths in 2025, from the same cube.
        ({"2026": 99_479}, "2026", "Another indicator"),
        ({"2026": 6_423_207.5}, "2026", "Another indicator"),
    ],
)
def test_a_first_estimate_that_does_not_carry_the_line_on_is_refused(
    structure, points, ref_period, said
):
    structure["population"]["first_estimate"] |= {
        "series_by_period": points,
        "ref_period": ref_period,
    }
    with pytest.raises(ValidationError, match=said):
        validate_house_market_structure(structure)


def test_population_counts_are_whole_people(structure):
    structure["population"]["national"]["Y_GE65"]["2025"] += 0.5
    structure["population"]["national"]["TOTAL"]["2025"] += 0.5
    with pytest.raises(ValidationError, match="not a positive whole number"):
        validate_house_market_structure(structure)
