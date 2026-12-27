"""Can the citation check still fail?

`citations.py` is a check that mostly reports OK, which is the shape of thing
that quietly stops working. So these hold the two halves it would fail at: the
verdicts have to be reachable, and the walk has to reach every citation in every
payload — a URL nothing visits is a URL nothing checks, and the report would say
so in a total nobody reads.

Offline. The network half is the command itself, deliberately out of `make
check` (`citations.py` §"Where it runs").
"""

from __future__ import annotations

import json
from pathlib import Path
from urllib.parse import urlparse

import httpx
import pytest
import respx

from vyarno_pipeline.citations import (
    BROKEN,
    FETCH_ATTEMPTS,
    LIVENESS,
    OK,
    REVISED,
    STALE,
    UNCHECKABLE,
    UNCHECKED,
    _compare,
    _derived,
    _spliced,
    check_ecb,
    extract,
    tolerance_for,
    verify,
)

PUBLISHED = Path(__file__).resolve().parents[2] / "data" / "published"

# Every host the walk knows how to read. A citation to anything else has to be
# named in UNCHECKABLE with a reason, which is what the last test holds.
READABLE_HOSTS = {"data-api.ecb.europa.eu", "ec.europa.eu"}


def test_a_value_that_moved_is_a_revision_and_not_a_broken_link():
    live = {"2026-05": 8.95, "2026-06": 8.76}
    assert _compare(live, {"2026-06": 8.76})[0] == OK
    verdict, detail, _ = _compare(live, {"2026-06": 8.90})
    assert verdict == REVISED
    assert "published 8.9" in detail and "upstream 8.76" in detail


def test_a_response_with_none_of_the_payloads_periods_is_broken():
    # The failure this exists for: a key that still resolves, still returns
    # SDMX, and describes a different series. Every period misses.
    verdict, detail, _ = _compare({"1999-01": 1.0}, {"2026-06": 8.76})
    assert verdict == BROKEN
    assert "serves something else" in detail


def test_an_upstream_ahead_of_the_payload_is_stale_and_not_a_fault():
    verdict, _, _ = _compare({"2026-06": 8.76, "2026-07": 8.80}, {"2026-06": 8.76})
    assert verdict == STALE


def test_a_citation_with_nothing_to_check_says_so_rather_than_passing():
    # `LIVENESS` and `OK` must not be the same word in the report: one means the
    # URL resolved and nothing was compared.
    verdict, _, checked = _compare({"2026-06": 8.76}, {})
    assert verdict == LIVENESS
    assert checked == 0


def test_the_tolerance_is_the_rounding_the_payload_already_did():
    # 8.76 against 8.7551 is the same figure; 8.76 against 8.90 is not.
    assert abs(8.7551 - 8.76) <= tolerance_for(8.76)
    assert abs(8.90 - 8.76) > tolerance_for(8.76)
    # An integer-valued payload figure is not given two decimals of slack.
    assert tolerance_for(1225.0) < 1.0


def test_a_spliced_series_is_only_held_to_the_currency_its_url_serves():
    # Every wording the payloads use for it, because no block uses all three and
    # missing one holds a BGN month to a euro key.
    assert _spliced({"dataset": "MIR …BGN.N spliced with …EUR.N"})
    assert _spliced({"unit": "millions, currency of the period"})
    assert _spliced({"_role": "the evidence for the BGN→EUR splice"})
    assert not _spliced({"dataset": "MIR M.BG.B.L22.A.R.A.2250.EUR.N"})


def test_a_derived_total_is_checked_through_its_components():
    node = {
        "total_eur_m": 30_862.889,
        "blocks": [{"block": "housing", "volume_eur_m": 18_580.075}],
        "source_url": "https://www.bnb.bg/x.xlsx",
    }
    assert _derived(node, "")
    # The sum is ours and is in no cell of the workbook; the addend is a cell.
    ((_, _, want),) = [(w, u, x) for w, u, x, _ in extract(node)]
    assert want == {"housing": 18_580.075}


def test_a_second_citation_in_the_block_keeps_its_own_component():
    # The four blocks of what households owe come out of two workbooks, and the
    # overdraft one is cited separately. Holding the loan workbook to all four
    # reported a cell missing that was never supposed to be in it.
    node = {
        "total_eur_m": 100.0,
        "blocks": [
            {"block": "housing", "volume_eur_m": 60.0},
            {"block": "overdraft", "volume_eur_m": 40.0},
        ],
        "source_url": "https://www.bnb.bg/loans.xlsx",
        "overdraft_source_url": "https://www.bnb.bg/overdrafts.xlsx",
    }
    wants = {where: want for where, _, want, _ in extract(node)}
    assert wants["source_url"] == {"housing": 60.0}
    assert "overdraft" not in wants["source_url"]


def test_a_bare_url_beside_two_series_checks_neither_rather_than_merging_them():
    # `non_performing` carries households and corporations beside a source_url
    # that is the household key. Merged, the household series was held to the
    # corporate figures and reported a revision every quarter on a correct
    # payload — the check reporting a fault it invented.
    node = {
        "ref_period": "2026-Q1",
        "households_by_period": {"2026-Q1": 2.37},
        "corporations_by_period": {"2026-Q1": 4.74},
        "source_url": "https://data-api.ecb.europa.eu/service/data/CBD2/Q.BG…",
    }
    ((_, _, want, _),) = extract(node)
    assert want == {}


def test_a_eurostat_citation_is_read_at_the_unit_it_declares():
    # One block, two cubes: the annual rate and the index. Picked by field-name
    # order instead, «2,3%» was held against an index of 182,45 on all thirteen
    # divisions at once.
    node = {
        "ref_period": "2026-06",
        "value": 182.45,
        "annual_rate_pct": 2.3,
        "api_url": "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=BG&unit=RCH_A",
        "api_url_index": "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=BG&unit=I15",
    }
    wants = {where: want for where, _, want, _ in extract(node)}
    assert wants["api_url"] == {"2026-06": 2.3}
    assert wants["api_url_index"] == {"2026-06": 182.45}


def test_the_headline_rate_is_held_to_its_own_citation():
    """`hicp_headline.json` names its rate `headline_rate_pct`; unmapped, its
    `api_url` would be fetched and compared with nothing. The link serves every
    month of `rate_by_period`, so each is held to it, the headline's included."""
    payload = json.loads((PUBLISHED / "hicp_headline.json").read_text(encoding="utf-8"))
    wants = {where: want for where, _, want, _ in extract(payload)}
    assert wants["api_url"] == payload["rate_by_period"]
    assert wants["api_url"][payload["ref_period"]] == payload["headline_rate_pct"]
    latest = payload["latest_index"]
    assert wants["api_url_index"][latest["time"]] == latest["value"]


def test_every_citation_in_every_payload_is_read_or_named_unreadable():
    """The walk reaches all of them, and each has somewhere to go.

    **This is the test that stops the report's totals from lying.** A new
    `source_url` on a host nothing reads would be counted, printed as UNCHECKED
    and scroll past; here it fails until somebody writes the sentence saying
    which it is. The complement matters as much: a citation the walk never
    visits is absent from the totals altogether.
    """
    seen: list[tuple[str, str]] = []
    for path in sorted(PUBLISHED.glob("*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        for _where, url, _, _ in extract(payload):
            seen.append((path.name, url))
    assert seen, "the walk found no citations at all"

    homeless = sorted(
        {
            f"{name} {url}"
            for name, url in seen
            if urlparse(url).netloc not in READABLE_HOSTS
            and urlparse(url).netloc not in UNCHECKABLE
            and not urlparse(url).netloc.endswith("bnb.bg")
            and not url.lower().endswith(".xlsx")
        }
    )
    assert not homeless, (
        "citations on a host with no reader and no entry in UNCHECKABLE. Add a "
        "branch to check_one, or a sentence saying why it cannot be read:\n  "
        + "\n  ".join(homeless[:6])
    )

    # And the walk has to find what a plain grep for a URL finds, or the totals
    # are over a subset nobody declared.
    def grep(node) -> int:
        if isinstance(node, dict):
            return sum(
                1 if isinstance(v, str) and v.startswith("http") and ("url" in k) else grep(v)
                for k, v in node.items()
            )
        if isinstance(node, list):
            return sum(grep(v) for v in node)
        return 0

    total = sum(grep(json.loads(p.read_text(encoding="utf-8"))) for p in PUBLISHED.glob("*.json"))
    assert len(seen) == total, f"the walk visited {len(seen)} citations, a grep finds {total}"


def test_a_series_is_held_to_its_whole_published_history():
    """Not the newest twelve. **The old window was where the last check of any
    kind stopped**: `validate.py`'s gates read the reference-period cell of a
    series and little else, so twelve months back was the edge of everything —
    and a БНБ restatement of 2019 or a Eurostat revision of the recalculated
    I15 back-series moved numbers nothing would re-read.

    Twenty periods rather than thirteen, because thirteen would pass against
    an off-by-one and say nothing about the cap being gone.
    """
    series = {f"2024-{m:02d}": float(m) for m in range(1, 13)}
    series.update({f"2025-{m:02d}": 12.0 + m for m in range(1, 9)})
    node = {
        "ref_period": "2025-08",
        "series_by_period": series,
        "source_url": "https://data-api.ecb.europa.eu/service/data/MIR/M.BG…",
    }
    ((_, _, want, excluded),) = extract(node)
    assert want == series, f"held to {len(want)} of {len(series)} published periods"
    assert excluded == []


def test_a_spliced_series_stops_at_the_changeover_and_says_how_much_it_left():
    """The euro bound stays, and the silence around it does not.

    The cited euro key answers for the pre-2026 months with euro-DENOMINATED
    lending — a niche beside the lev market — so reaching across the seam finds
    real numbers that are the wrong ones. What the widened window may not do is
    leave that unsaid: a check quietly covering a twelfth of what it claims is
    the failure this module argues against in its own header.
    """
    node = {
        "ref_period": "2026-03",
        "dataset": "MIR M.BG.B.A2B.A.R.A.2250.BGN.N spliced with …EUR.N",
        "series_by_period": {
            "2025-10": 8.1,
            "2025-11": 8.2,
            "2025-12": 8.3,
            "2026-01": 8.4,
            "2026-02": 8.5,
            "2026-03": 8.6,
        },
        "source_url": "https://data-api.ecb.europa.eu/service/data/MIR/M.BG…EUR.N",
    }
    ((_, _, want, excluded),) = extract(node)
    assert set(want) == {"2026-01", "2026-02", "2026-03"}
    assert excluded == ["2025-10", "2025-11", "2025-12"], (
        "the pre-changeover months were dropped without being reported, so the "
        "run cannot say it covered half of what the payload publishes"
    )


def _both_currencies(kind: str, lev: list[float], euro: list[float]) -> dict:
    """MIR's answer to a key naming both currencies, over the changeover."""
    dims = [
        ("FREQ", ["M"]),
        ("REF_AREA", ["BG"]),
        ("BS_REP_SECTOR", ["B"]),
        ("BS_ITEM", ["A2B"]),
        ("MATURITY_NOT_IRATE", ["A"]),
        ("DATA_TYPE_MIR", [kind]),
        ("AMOUNT_CAT", ["A"]),
        ("BS_COUNT_SECTOR", ["2250"]),
        ("CURRENCY_TRANS", ["BGN", "EUR"]),
        ("IR_BUS_COV", ["N"]),
    ]
    months = ["2025-11", "2025-12", "2026-01"]
    return {
        "structure": {
            "dimensions": {
                "series": [{"id": d, "values": [{"id": c} for c in cs]} for d, cs in dims],
                "observation": [{"id": "TIME_PERIOD", "values": [{"id": m} for m in months]}],
            }
        },
        "dataSets": [
            {
                "series": {
                    f"0:0:0:0:0:0:0:0:{at}:0": {
                        "observations": {str(i): [v] for i, v in enumerate(leg)}
                    }
                    for at, leg in enumerate((lev, euro))
                }
            }
        ],
    }


@respx.mock
def test_a_link_to_both_currencies_answers_for_every_month_it_prints():
    """The euro key has its own figure for December 2025, and it is not ours."""
    url = "https://data-api.ecb.europa.eu/service/data/MIR/M.BG.B.A2B.A.{}.A.2250.BGN+EUR.N"
    node = {
        "dataset": "MIR …BGN.N spliced with …EUR.N",
        "ref_period": "2026-01",
        "series_by_period": {"2025-11": 9.41, "2025-12": 9.43, "2026-01": 8.9},
        "source_url": url.format("R"),
    }
    ((_, _, want, excluded),) = extract(node)
    assert want == node["series_by_period"] and excluded == []

    rates = _both_currencies("R", [9.41, 9.43], [4.6, 4.53, 8.9])
    amounts = _both_currencies("B", [908.0, 1389.0], [14.8, 119.6, 600.0])
    respx.get(url.format("R")).mock(return_value=httpx.Response(200, json=rates))
    respx.get(url.format("B")).mock(return_value=httpx.Response(200, json=amounts))
    with httpx.Client() as client:
        assert check_ecb(url.format("R"), want, client) == (OK, "", 3)
        # An amount is every loan: the lev ones at the fixed rate plus the euro ones.
        euro = {"2025-11": 479.05, "2025-12": 829.78, "2026-01": 600.0}
        assert check_ecb(url.format("B"), euro, client) == (OK, "", 3)
        verdict, detail, _ = check_ecb(url.format("R"), {**want, "2025-12": 4.53}, client)
    assert verdict == REVISED and "upstream 9.43" in detail


def test_the_index_history_is_held_at_each_years_december():
    """`index_by_year` against the cube the citation already asks for.

    `api_url_index` fetches `sinceTimePeriod=2003-01` and was held to the one
    `latest_index` beside it, so every anchor the site divides by — "up X%
    since 2015" — rested on a figure nothing re-read. A year key means that
    year's DECEMBER reading (`docs/math.md` invariant #4), so the payload's own
    year-end rule is the lookup and this checks the convention with the values.
    """
    node = {
        "ref_period": "2026-07",
        "value": 143.83,
        "latest_index": {"time": "2026-07", "value": 149.73},
        "index_by_year": {"2024": 138.99, "2025": 143.83},
        "api_url_index": "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=BG&unit=I15&sinceTimePeriod=2003-01",
    }
    ((_, _, want, _),) = extract(node)
    assert want == {"2024-12": 138.99, "2025-12": 143.83, "2026-07": 149.73}


def test_the_year_end_level_is_never_dated_by_the_blocks_ref_period():
    """`value` is the newest completed December, not a reading at `ref_period`.

    Caught by running the widened check rather than by reading it: accumulating
    the I15 fields instead of returning the first wrote a December level under
    a July key, and thirteen divisions reported a revision on a payload whose
    every figure was Eurostat's. It is `EUROSTAT_UNIT_FIELDS`' own failure —
    a figure held against the wrong period — one field further in, so the guard
    is that the block's `ref_period` appears only when the freshest reading
    actually carries it.
    """
    node = {
        "ref_period": "2026-07",
        "value": 143.83,
        "latest_index": {"time": "2026-07", "value": 149.73},
        "index_by_year": {"2025": 143.83},
        "api_url_index": "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=BG&unit=I15&sinceTimePeriod=2003-01",
    }
    ((_, _, want, _),) = extract(node)
    assert want["2026-07"] == 149.73, (
        f"the July key carries {want['2026-07']} — the year-end level was dated "
        f"by the block's ref_period instead of by its own December"
    )
    assert want["2025-12"] == 143.83


def test_a_cube_of_every_member_is_held_to_bulgaria_the_eu_and_the_rest():
    """The EU blocks ask Eurostat for every member in one request and were read
    for liveness only, so a page could print digits its own link contradicts."""
    compare = json.loads((PUBLISHED / "eu_compare.json").read_text(encoding="utf-8"))
    for name, block in compare.items():
        if not isinstance(block, dict) or "api_url" not in block:
            continue
        want = {w: v for w, _, v, _ in extract(block)}["api_url"]
        at = block["ref_period"]
        # The minimum wage is asked for in two currencies, so its cells say which.
        euro = "currency=EUR " if name == "minimum_wage" else ""
        assert want[f"{euro}geo=BG time={at}"] == block["values"]["BG"], name
        if block["eu"] is not None:
            assert want[f"geo=EU27_2020 time={at}"] == block["eu"], name
        if "values_pps" in block:
            assert want[f"currency=PPS geo=BG time={at}"] == block["values_pps"]["BG"]
        sizes = len(block["values"]) + len(block.get("values_pps", {}))
        assert len(want) == sizes + (block["eu"] is not None), name

    house = json.loads((PUBLISHED / "house_market.json").read_text(encoding="utf-8"))
    for name in ("price_index_eu", "price_index_real_eu"):
        series = house[name]["series_by_geo"]
        want = {w: v for w, _, v, _ in extract(house[name])}["api_url"]
        for geo in ("BG", "EU27_2020"):
            for when, value in series[geo].items():
                assert want[f"geo={geo} time={when}"] == value, (name, geo, when)
        assert len(want) == sum(len(s) for s in series.values()), name
    rates = house["price_index_eu"]
    want = {w: v for w, _, v, _ in extract(rates)}["api_url_rate"]
    at = rates["rate_ref_period"]
    assert want == {f"geo={g} time={at}": v for g, v in rates["annual_rate_pct"].items()}


def test_a_field_whose_unit_names_no_code_of_the_split_is_not_guessed_at():
    # `tipsho60` is asked for two units and the series beside it names neither.
    # Held to the first code, every member would be a revision every week.
    node = {
        "ref_period": "2025",
        "unit": "ratio_to_long_term_average=100",
        "series_by_geo": {"BG": {"2025": 150.2}, "EU27_2020": {"2025": 101.0}},
        "api_url": "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
        "tipsho60?unit=PTIR_LT_AVG&unit=PTIR_I25&geo=EU27_2020&geo=BG",
    }
    assert extract(node)[0][2] == {}


def test_a_cube_keyed_by_country_is_stale_by_its_newest_period_alone():
    # A member the payload does not print sorts after every one it does.
    want = {"geo=BG time=2026-Q2": 1.0, "geo=EU27_2020 time=2026-Q2": 2.0}
    assert _compare({**want, "geo=SK time=2026-Q2": 3.0}, want)[0] == OK
    assert _compare({**want, "geo=BG time=2026-Q3": 1.1}, want)[0] == STALE


# The network half, mocked. These hold the line between a citation that is
# wrong and an upstream that declined to answer: the 2026-11-05 run printed
# 24 BROKEN that were all one ЕЦБ outage, and nothing in this file noticed.
ECB_URL = (
    "https://data-api.ecb.europa.eu/service/data/MIR/M.BG.B.A2C.A.R.A.2250.EUR.N"
    "?format=jsondata&startPeriod=2026-01"
)
BNB_URL = "https://www.bnb.bg/bnbweb/groups/public/documents/bnb_download/s_ir_loan_oa_hh_bg.xlsx"
WORKBOOK = (Path(__file__).parent / "fixtures" / "bnb_housing_loans_oa_hh_bg.xlsx").read_bytes()
FIREWALL_PAGE = (
    b"<html><head><title>Error</title></head><body><H2>Error</H2>This page can't be "
    b"displayed. Contact support for additional information.<br/>The incident ID is: "
    b"N/A.</body></html>"
)


def _verdict(tmp_path: Path, payload: dict) -> tuple[str, str]:
    (tmp_path / "x.json").write_text(json.dumps(payload), encoding="utf-8")
    (finding,) = verify(tmp_path)
    return finding.verdict, finding.detail


@pytest.fixture
def no_wait(monkeypatch):
    monkeypatch.setattr("vyarno_pipeline.citations.RETRY_WAIT", 0)


@respx.mock
def test_an_upstream_outage_is_unchecked_and_not_a_broken_citation(tmp_path, no_wait):
    route = respx.get(ECB_URL).mock(return_value=httpx.Response(503, text="down"))
    verdict, detail = _verdict(tmp_path, {"source_url": ECB_URL})
    assert verdict == UNCHECKED
    assert "HTTP 503" in detail
    assert route.call_count == FETCH_ATTEMPTS


@respx.mock
def test_a_dead_key_is_still_broken(tmp_path, no_wait):
    route = respx.get(ECB_URL).mock(return_value=httpx.Response(404, text="No results found."))
    assert _verdict(tmp_path, {"source_url": ECB_URL})[0] == BROKEN
    assert route.call_count == 1, "a 4xx is an answer and is never retried"


@respx.mock
def test_a_bnb_firewall_refusal_is_retried_through(tmp_path, no_wait):
    respx.get(BNB_URL).mock(
        side_effect=[
            httpx.Response(200, content=FIREWALL_PAGE),
            httpx.Response(200, content=WORKBOOK),
        ]
    )
    assert _verdict(tmp_path, {"source_url": BNB_URL})[0] == LIVENESS


@respx.mock
def test_a_bnb_firewall_that_never_relents_is_unchecked(tmp_path, no_wait):
    respx.get(BNB_URL).mock(return_value=httpx.Response(200, content=FIREWALL_PAGE))
    verdict, detail = _verdict(tmp_path, {"source_url": BNB_URL})
    assert verdict == UNCHECKED
    assert "firewall" in detail


@respx.mock
def test_any_other_page_in_place_of_a_workbook_is_still_broken(tmp_path, no_wait):
    # The Site Studio shell an unknown bnb.bg path returns with HTTP 200.
    shell = b"<!DOCTYPE html><html><body>" + b"x" * 20_000 + b"</body></html>"
    respx.get(BNB_URL).mock(return_value=httpx.Response(200, content=shell))
    assert _verdict(tmp_path, {"source_url": BNB_URL})[0] == BROKEN


EUROSTAT_URL = (
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr"
    "?unit=RCH_A&geo=EU27_2020&geo=AT&geo=BG&time=2026-11"
)


def _cube(dims: dict[str, list[str]], values: dict[int, float]) -> dict:
    """A JSON-stat answer: the value map keyed by the index flattened over every dimension."""
    return {
        "id": list(dims),
        "size": [len(codes) for codes in dims.values()],
        "dimension": {
            d: {"category": {"index": {c: i for i, c in enumerate(codes)}}}
            for d, codes in dims.items()
        },
        "value": {str(k): v for k, v in values.items()},
    }


@respx.mock
def test_a_cube_of_every_member_is_read_by_its_strides(tmp_path):
    # Read by the time index alone, cell 0 is the EU's 3.7 and it would be
    # filed under every member, Bulgaria's 6.0 included.
    cube = _cube({"geo": ["EU27_2020", "AT", "BG"], "time": ["2026-11"]}, {0: 3.7, 1: 3.0, 2: 6.0})
    respx.get(EUROSTAT_URL).mock(return_value=httpx.Response(200, json=cube))
    block = {"ref_period": "2026-11", "eu": 3.7, "values": {"BG": 6.0}, "api_url": EUROSTAT_URL}
    (tmp_path / "x.json").write_text(json.dumps(block), encoding="utf-8")
    (finding,) = verify(tmp_path)
    assert (finding.verdict, finding.checked) == (OK, 2), finding.detail

    verdict, detail = _verdict(tmp_path, {**block, "values": {"BG": 6.1}})
    assert verdict == REVISED
    assert "geo=BG time=2026-11: published 6.1, upstream 6.0" in detail


@respx.mock
def test_a_response_with_two_cells_for_one_figure_is_broken(tmp_path):
    # The query lost a pin and now serves the index beside the rate: which of
    # the two a printed figure is, nothing in the payload says.
    cube = _cube(
        {"unit": ["I15", "RCH_A"], "geo": ["EU27_2020", "BG"], "time": ["2026-11"]},
        {0: 131.2, 1: 140.9, 2: 3.7, 3: 6.0},
    )
    respx.get(EUROSTAT_URL).mock(return_value=httpx.Response(200, json=cube))
    block = {"ref_period": "2026-11", "eu": 3.7, "values": {"BG": 6.0}, "api_url": EUROSTAT_URL}
    verdict, detail = _verdict(tmp_path, block)
    assert verdict == BROKEN
    assert "varies along ['unit']" in detail
