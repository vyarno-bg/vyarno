"""Eurostat JSON API client.

Endpoints:
    https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{dataset}

HICP datasets, all on ECOICOP ver.2:

- `prc_hicp_minr`: monthly cube carrying BOTH the **index** (unit=I15/I25) AND
  the **annual rate of change** (unit=RCH_A) per COICOP code. Source for
  `fetch_hicp_rates_bg` (RCH_A) and `fetch_hicp_index_bg` (I15).
- `prc_hicp_iw`: annual **item weights** per COICOP code. Source for
  `fetch_hicp_weights_bg`.

Both are keyed by `coicop18`, so weight, rate and index for a given code
describe the SAME bucket. That is the load-bearing property, and
`validate.validate_classification_agreement` proves it per code before publish.

**Never read weights from `prc_hicp_inw`.** It is the archived ECOICOP ver.1
cube: 12 divisions, no CP13, CP12 means "Miscellaneous goods and services", it
is keyed by `coicop`, and it rejects `coicop18` with HTTP 400. Joining it to the
ver.2 rate cube by raw CP code puts one bucket's weight beside another bucket's
rate. **A shared code string is not evidence of a shared meaning.**

The official ver.2 index base is 2025=100 (unit=I25); we request I15 (2015=100,
provided as a recalculated back-series) because the whole published back-series
sits on one base there, and every figure the site builds from the index is a
ratio of two of its own members, which does not move when the base does.
Whichever unit we ask for, the values we publish are the ones the cube returns
— see `INDEX_UNIT` below.

Response shape (ND-cube): `id` lists dimensions, `size` their cardinalities,
`dimension.<name>.category.index` maps category label → linear index,
`dimension.<name>.category.label` maps it to the official English name, and
`value` maps linear index → number. We flatten to rows and keep the label map,
because the label is how we PROVE two cubes agree on what a code means.

WHY WE FETCH THE WHOLE BG SLICE IN ONE CALL
-------------------------------------------
Multi-value `coicop18` filters (`A+B+C`) return 200 OK with no value rows — the
query fails *successfully*. An UNFILTERED query (geo + unit only) returns the
complete BG slice in a single response (~570 KB for 78 months of index data,
~6 s), verified value-for-value against a per-code fan-out, which would cost two
requests for every division and group instead.

What makes the single call safe is `_require_codes`: every code we intend to
publish must be present in the response, or the fetch raises. A truncated or
reshaped response fails loudly instead of publishing a partial basket.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from typing import Any, NamedTuple

import httpx

from vyarno_pipeline import stamps
from vyarno_pipeline.regions import NUTS3_BY_REGION
from vyarno_pipeline.sources import HEADERS

BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"

# ---------------------------------------------------------------------------
# HICP classification constants (ECOICOP ver.2)
# ---------------------------------------------------------------------------

# The COICOP dimension name on every ver.2 HICP cube. A cube that answers to
# `coicop` is the archived ver.1 classification and must not be joined with
# these. Asserted per fetch.
COICOP_DIM: str = "coicop18"

# Human-readable name of the classification, published in the JSON envelope so
# a reader of data/published/hicp_categories.json can see which version the
# numbers are on without reading this file.
CLASSIFICATION: str = "ECOICOP ver.2"

# The 13 ver.2 divisions. CP00 is our internal alias for the upstream TOTAL
# (all-items headline). Don't reorder or rename — the published JSON's
# `cp_code` field is part of the site contract.
CP_DIVISIONS: list[str] = [f"CP{n:02d}" for n in range(1, 14)]

# Dataset codes. Both ver.2; both keyed by `coicop18`.
MINR_DATASET: str = "prc_hicp_minr"  # index (I15) + annual rate (RCH_A)
IW_DATASET: str = "prc_hicp_iw"  # item weights

# The index unit we request, and the base year that unit is published on.
# They are one fact and travel together: we publish Eurostat's index values
# untouched, so the base named in the payload has to be the base of the cube
# the verify link resolves to. `prc_hicp_minr` offers exactly two index units,
# I15 and I25 — there is no 2020 base to ask for, which is why the site works
# in ratios instead. Switching to I25 means changing both lines, and every
# published index level moves; no ratio the site renders does.
INDEX_UNIT: str = "I15"
INDEX_BASE_YEAR: int = 2015

# How far back the index history goes, and therefore how far back the site's
# anchor selector reaches. Both halves of this are load-bearing.
#
# **2003 is where the shallowest code we publish begins.** Eurostat carry BG's
# all-items index from 1996-12 and most groups with it, but `CP122` (banking
# and financial services) has no BG reading before 2003-12 — checked against the
# live cube per code, not inferred from the divisions. Gate 5 requires every
# division AND every group to carry every offered year, because the SPA's
# detailed mode divides by a group's own index; a deeper floor would either fail
# the publish or need that gate to accept a per-code start, which is the
# assertion it exists to make. So this moves down only when Eurostat backfill
# CP122, and the check is the cube rather than this comment.
#
# **And it must not go below 1998 even then.** Bulgaria's 1996-97
# hyperinflation is in this series: December 1996 reads 7,28 against 2026-07's
# 149,73, so a «от 1996 г.» anchor prints +1957%, and February 1997 alone ran
# 10,8 → 37,1. Arithmetically it is Eurostat's own ratio; on a page whose
# subject is one household's own prices it is a number that dominates every axis
# and describes an economy that ended with the currency board on 1997-07-01.
INDEX_SINCE_YEAR: int = 2003

# The all-items index and the two series beside it go further back, because no
# basket divides by them: `/inflacia/` asks what a sum of that year is worth.
# **2000 is the first whole year in one lev.** On 1999-07-05 a thousand old
# leva became one, so a sum somebody remembers from 1999 can be in either and
# would be read wrong by a thousand; 1996-97 is the hyperinflation above.
HEADLINE_SINCE_YEAR: int = 2000

# The first year of the all-items RATE by month: the year the interest-rate
# series open on, so two charts beside each other start together.
RATE_SINCE_YEAR: int = 2020

# The rents people pay, and the first year their index is published by month.
# A year of rents is compared month with the same month, so fifteen years back
# from any month of a year that opens in 2025 or later needs January 2010.
RENTS_CODE: str = "CP041"
RENTS_SINCE_YEAR: int = 2010

# What people remember paying for, each with a December reading since 2000:
# cereals and cereal products (bread, flour, rice, pasta) and fuel for the car.
# Bread alone (`CP01113`) starts in December 2012, so it answers half the years.
EVERYDAY_CODES: tuple[str, ...] = ("CP0111", "CP0722")

# A ver.2 GROUP code is a division plus one digit (CP011 "Food", CP072
# "Operation of personal transport equipment", ...). This is the second level
# of the hierarchy and the depth the SPA's detailed mode exposes. Which groups
# exist is discovered from the weights cube at refresh time, never hardcoded —
# Eurostat's group set differs per country and moves between vintages.
GROUP_CODE_RE = re.compile(r"^CP\d{3}$")


class HicpCube(NamedTuple):
    """One fetched HICP slice, with the metadata needed to prove its identity.

    `rows`    — flat rows shaped {freq, unit, coicop, geo, time, value}. The
                upstream `coicop18` dim is normalized to `coicop` and the
                upstream headline code `TOTAL` to our `CP00`, so downstream
                code never has to know the upstream taxonomy.
    `labels`  — {our code → the cube's own official English label}. This is
                what the classification-agreement gate compares across cubes:
                two cubes that give one code different labels are on different
                classifications, and the publish must abort.
    `dataset` — the Eurostat dataset code the rows came from.
    `dim`     — the COICOP dimension name the cube actually used. Must be
                `coicop18` for ver.2.
    """

    rows: list[dict[str, Any]]
    labels: dict[str, str]
    dataset: str
    dim: str


def _cube_to_rows(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Flatten Eurostat's ND-cube response to rows of {dim_label: value}.

    The Eurostat JSON Stats v2 layout encodes values as a flat dict keyed by linear
    index. We decode each linear index back to (i0, i1, ..., iN-1) using the
    `size` array as row-major strides (last dim varies fastest).
    """
    dims: list[str] = payload["id"]
    sizes: list[int] = payload["size"]
    cat_indexes = [payload["dimension"][d]["category"]["index"] for d in dims]
    # invert: linear index → category label
    cat_labels = [{v: k for k, v in ci.items()} for ci in cat_indexes]
    values: dict[str, float] = payload["value"]
    # Eurostat's own flags on their own numbers, keyed by the same linear index
    # as the values: `e` estimated, `b` break in series, `p` provisional, `d`
    # definition differs, and combinations of them. **They are a statement the
    # publisher makes and we do not**, so a series drawn as one unbroken line
    # across a flagged break is a claim they did not make on our behalf.
    # Carried only where present, so a cube with no flags emits the rows it
    # always did.
    status: dict[str, str] = payload.get("status") or {}

    out: list[dict[str, Any]] = []
    for linear_str, val in values.items():
        linear = int(linear_str)
        idxs: list[int] = []
        rem = linear
        for s in reversed(sizes):
            idxs.insert(0, rem % s)
            rem //= s
        row: dict[str, Any] = {dims[i]: cat_labels[i][idxs[i]] for i in range(len(dims))}
        row["value"] = val
        flag = status.get(linear_str)
        if flag:
            row["status"] = flag
        out.append(row)
    return out


def _cube_labels(payload: dict[str, Any], dim: str) -> dict[str, str]:
    """Extract {category code → official English label} for one dimension.

    The label is the cube's own answer to "what does this code mean". Two
    cubes that disagree here are on different classification versions, no
    matter how identical their code strings look.
    """
    cat = payload["dimension"][dim]["category"]
    return {code: cat.get("label", {}).get(code, "") for code in cat["index"]}


def _get(url: str, params: dict[str, Any], timeout: float = 30.0) -> dict[str, Any]:
    """Single GET with sane defaults. Raises on non-2xx."""
    with httpx.Client(timeout=timeout, follow_redirects=True, headers=HEADERS) as client:
        r = client.get(url, params=params)
        r.raise_for_status()
        cube = r.json()
        stamps.note(url, cube.get("updated"))
        return cube


def _assert_ver2_dim(payload: dict[str, Any], dataset: str) -> None:
    """The cube must carry `coicop18`. A cube keyed by `coicop` is ECOICOP
    ver.1 (archived, 12 divisions) and must never reach the transform."""
    if COICOP_DIM not in payload["id"]:
        raise ValueError(
            f"{dataset}: expected the {COICOP_DIM!r} dimension (ECOICOP ver.2), "
            f"got dimensions {payload['id']}. A cube keyed by 'coicop' is the "
            f"archived ver.1 classification — do not join it with ver.2 data."
        )


def _normalize_rows(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Flatten + rename `coicop18`→`coicop` and upstream `TOTAL`→our `CP00`."""
    rows = _cube_to_rows(payload)
    for row in rows:
        code = row.pop(COICOP_DIM)
        row["coicop"] = "CP00" if code == "TOTAL" else code
    return rows


def _require_codes(cube: HicpCube, codes: list[str]) -> None:
    """Every code we intend to publish must be present, or fail loudly.

    This is what makes the single unfiltered fetch safe: without it a
    truncated, reshaped or country-empty response looks exactly like a
    successful refresh, and quietly publishes a partial basket.
    """
    have = {r["coicop"] for r in cube.rows}
    missing = [c for c in codes if c not in have]
    if missing:
        raise ValueError(
            f"{cube.dataset}: response is missing {len(missing)} required "
            f"COICOP codes {missing[:8]}{'…' if len(missing) > 8 else ''} "
            f"(got {len(have)} codes). Upstream reshaped the cube."
        )


def _to_cube(payload: dict[str, Any], dataset: str) -> HicpCube:
    """A fetched ND-cube as a `HicpCube`, ver.2 identity checked first.

    The three steps have to travel together: assert the cube is keyed by
    `coicop18`, keep its own labels, and rename the upstream headline code
    `TOTAL` to our `CP00`. A cube assembled without the assertion is a ver.1
    slice wearing ver.2 field names, and nothing downstream can tell.
    """
    _assert_ver2_dim(payload, dataset)
    labels = _cube_labels(payload, COICOP_DIM)
    labels["CP00"] = labels.pop("TOTAL", "Total")
    return HicpCube(_normalize_rows(payload), labels, dataset, COICOP_DIM)


def _fetch_minr(geo: str, unit: str, extra: dict[str, Any]) -> HicpCube:
    """One unfiltered `prc_hicp_minr` call for a whole (geo × unit) slice."""
    payload = _get(
        f"{BASE}/{MINR_DATASET}",
        {"format": "JSON", "lang": "EN", "geo": geo, "unit": unit, **extra},
        timeout=120.0,
    )
    return _to_cube(payload, MINR_DATASET)


def fetch_hicp_rates_bg(
    geo: str = "BG",
    last_periods: int = 12,
    codes: list[str] | None = None,
) -> HicpCube:
    """Monthly **annual rate of change** (RCH_A) for the most recent months.

    Source: `prc_hicp_minr` (ECOICOP ver.2), unit=RCH_A — the SAME cube
    `fetch_hicp_index_bg` reads the index from, so rate and index are always the
    same live vintage.

    One unfiltered HTTP call returns the complete BG slice: CP00 (headline),
    every division and every group. `codes` is the set that MUST be present
    (defaults to CP00 + the 13 divisions); anything missing raises.
    """
    cube = _fetch_minr(geo, "RCH_A", {"lastTimePeriod": last_periods})
    _require_codes(cube, codes if codes is not None else ["CP00", *CP_DIVISIONS])
    return cube


def fetch_hicp_rate_history(geo: str = "BG") -> HicpCube:
    """The all-items annual rate for every month since `RATE_SINCE_YEAR`.

    Its own call, for one code: `fetch_hicp_rates_bg` reads each code's newest
    month as its rate, and over years rather than months a code Eurostat have
    dropped would arrive with one.
    """
    since = {"coicop18": "TOTAL", "sinceTimePeriod": f"{RATE_SINCE_YEAR}-01"}
    cube = _fetch_minr(geo, "RCH_A", since)
    _require_codes(cube, ["CP00"])
    return cube


def fetch_hicp_index_bg(
    geo: str = "BG",
    since_year: int = INDEX_SINCE_YEAR,
    codes: list[str] | None = None,
) -> HicpCube:
    """Monthly index on `INDEX_UNIT`'s base since `since_year`, one call.

    The values travel through to `data/published/` unchanged — the pipeline
    selects which of them to publish (December, and `INDEX_SINCE_YEAR` onwards)
    and scales none of them. `INDEX_BASE_YEAR` is what the payload names as
    their base, so the two constants are the only place the choice of unit is
    recorded.

    The cube reaches back to 1996-12 whatever we ask for; `INDEX_SINCE_YEAR`
    and `HEADLINE_SINCE_YEAR` carry why we stop where we do.
    """
    cube = _fetch_minr(geo, INDEX_UNIT, {"sinceTimePeriod": f"{since_year}-01"})
    _require_codes(cube, codes if codes is not None else ["CP00", *CP_DIVISIONS])
    return cube


def fetch_hicp_weights_bg(geo: str = "BG") -> HicpCube:
    """Annual HICP **item weights** (per-thousand) for the newest whole vintage.

    Source: `prc_hicp_iw` — the ECOICOP **ver.2** weights cube, keyed by
    `coicop18`, the same dimension `prc_hicp_minr` uses. This is the whole
    point: weight and rate for a code now describe the same bucket.

    Do NOT read weights from `prc_hicp_inw` — the archived ver.1 cube. See the
    module docstring.

    Values are per-thousand (all divisions sum to 1000; CP00/TOTAL is 1000);
    the transform converts to percent. Rows carry `time` = the weight year,
    which the reconciliation gate checks against the rate month's year, so a
    vintage Bulgaria is late with stops a full release there and a flash not.
    """
    payload = _get(
        f"{BASE}/{IW_DATASET}",
        {"format": "JSON", "lang": "EN", "geo": geo, "lastTimePeriod": FILLED_LOOKBACK},
        timeout=60.0,
    )
    cube = _to_cube(payload, IW_DATASET)
    basket = ["CP00", *CP_DIVISIONS]
    _require_codes(cube, basket)
    return cube._replace(rows=_newest_filled(cube.rows, "coicop", basket, IW_DATASET))


def group_codes_in_basket(weights: HicpCube) -> list[str]:
    """The ver.2 GROUP codes Bulgaria actually spends money on, sorted.

    Discovered from the weights cube rather than hardcoded: the group set is
    country- and vintage-specific. Groups with a zero weight are excluded —
    Eurostat carries them for structural completeness but publishes no rate for
    them, so a card for one would be an empty row the user cannot act on.
    """
    latest = _latest_time(weights.rows)
    return sorted(
        r["coicop"]
        for r in weights.rows
        if r["time"] == latest and GROUP_CODE_RE.match(r["coicop"]) and r["value"] > 0
    )


def _latest_time(rows: list[dict[str, Any]]) -> str:
    """The most recent `time` string across rows ("YYYY" or "YYYY-MM")."""
    if not rows:
        raise ValueError("no rows to take a latest period from")
    return max(str(r["time"]) for r in rows)


# `lastTimePeriod=1` is the newest period of the CUBE, and Eurostat load the
# members one by one: for weeks that period holds other countries and not
# Bulgaria, and the answer is 200 with an empty `value`. So a survey is asked
# for its last few periods and read at the newest one that has our figures.
FILLED_LOOKBACK = 5


def _newest_filled(
    rows: list[dict[str, Any]], dim: str, codes: Iterable[str], dataset: str
) -> list[dict[str, Any]]:
    """The rows of the newest period that carries every one of `codes` on `dim`.

    A period with some of them is one still being loaded, so the last whole one
    is read. None at all is a wrong filter or a split that moved, and raises.
    """
    wanted = set(codes)
    have: dict[str, set[str]] = {}
    for r in rows:
        if r.get("value") is not None:
            have.setdefault(str(r["time"]), set()).add(str(r[dim]))
    filled = [period for period, carried in have.items() if wanted <= carried]
    if not filled:
        lacks = {period: sorted(wanted - carried) for period, carried in sorted(have.items())}
        raise ValueError(
            f"{dataset}: no period of the last {FILLED_LOOKBACK} carries every {dim} code this "
            f"reads; each lacks {lacks or 'all of them'}. A filter that matches nothing "
            f"answers 200, so this is a wrong code or a split Eurostat changed."
        )
    return [r for r in rows if str(r["time"]) == max(filled)]


# -------------------------------------------------------------------
# P1 datasets
# -------------------------------------------------------------------

# NO CONNECTOR FOR `ilc_di01`, and none should be added without a consumer.
# Household equivalised disposable income is the wrong unit for any question this
# site asks about one person's salary — it pushes almost every Sofia wage into the
# top few percent. `earn_ses_monthly` below is the right unit. A connector whose
# payload nothing renders is not free either: an unread payload still dates the
# deployed site and still gets cited as a source.

# Structure of Earnings Survey (SES) — the only official BG source for an
# individual-employee gross-earnings distribution. 4-yearly (2018, 2022, ...),
# so it is stale in level but is the freshest distribution SHAPE that exists;
# the reader's browser re-levels it to НСИ's national average. Slice: whole
# economy (B-S_X_O), all occupations, full-time, both sexes, all ages — the
# only sensible default for a "where does my salary stand" ladder.
SES_MONTHLY_DATASET = "earn_ses_monthly"
SES_MONTHLY_SLICE: dict[str, str] = {
    "nace_r2": "B-S_X_O",  # Industry, construction & services (excl. public admin)
    "isco08": "TOTAL",  # all occupations
    "worktime": "FT",  # full-time (comparable monthly figures; PT dilutes)
    "age": "TOTAL",
    "sex": "T",
}
# Who that slice is, published beside the figures: the survey's own scope
# (`earn_ses_main_esms` §3.5–3.6, read in docs/sources/eurostat.md) and our
# full-time pin. A ladder that does not say so reads as every Bulgarian's pay.
SES_POPULATION = (
    "full-time employees (worktime=FT) of enterprises with 10 or more "
    "employees, in NACE Rev. 2 sections B to S excluding O (nace_r2=B-S_X_O); "
    "all occupations, both sexes, all ages. Agriculture (section A), public "
    "administration, defence and compulsory social security (section O), "
    "part-time employees and firms of fewer than 10 are outside it"
)


def _ses_params(geo: str, when: dict[str, Any]) -> dict[str, Any]:
    return {"format": "JSON", "lang": "EN", "geo": geo, **when, **SES_MONTHLY_SLICE}


def ses_api_url(ref_year: str, geo: str = "BG") -> str:
    """The query for the wave `fetch_ses_earnings_bg` read, named by its year:
    the payload's link goes on returning the four figures it prints after the
    next wave is loaded, where the cube's default table shows other slices."""
    params = _ses_params(geo, {"time": ref_year})
    return str(httpx.URL(f"{BASE}/{SES_MONTHLY_DATASET}", params=params))


# indic_se code → our field name. EUR (not PPS) to match the rest of the SPA.
SES_INDICATORS: dict[str, str] = {
    "D1_E_EUR": "d1",  # first decile (bottom-10% threshold)
    "MED_E_EUR": "median",  # median (D5)
    "MEAN_E_EUR": "mean",  # arithmetic mean (the re-leveling anchor point)
    "D9_E_EUR": "d9",  # ninth decile (top-10% threshold)
}


def fetch_ses_earnings_bg(geo: str = "BG") -> dict[str, Any]:
    """Latest SES gross MONTHLY employee earnings for BG (distribution shape).

    Hits `earn_ses_monthly` narrowed to the whole-economy, full-time,
    both-sexes, all-ages slice and pulls the four published distribution
    points: D1, median, mean, D9 (all in EUR).

    Returns a shaped dict:
        {"ref_year": "2022", "d1": 376.0, "median": 705.0,
         "mean": 949.0, "d9": 1700.0, "dataset": ..., "source_url": ...,
         "api_url": ..., "population": ...}

    This is the *individual employee gross earnings* distribution — the correct
    unit for a "where does my salary stand" comparison, unlike `ilc_di01`'s
    household disposable income. SES is 4-yearly, so the LEVEL is stale:
    `transform.build_ses_shape_ladder` fills the gaps between these three
    points and publishes the result at SES's own level; the re-level onto
    НСИ's national average happens in the reader's browser, so each published
    file stays with one publisher. Reads the newest wave that carries all four
    indicators and raises where none does.
    """
    params = _ses_params(geo, {"lastTimePeriod": FILLED_LOOKBACK})
    rows = _cube_to_rows(_get(f"{BASE}/{SES_MONTHLY_DATASET}", params))
    wave = _newest_filled(rows, "indic_se", SES_INDICATORS, SES_MONTHLY_DATASET)
    ref_year = str(wave[0]["time"])
    vals = {
        SES_INDICATORS[r["indic_se"]]: float(r["value"])
        for r in wave
        if r["indic_se"] in SES_INDICATORS
    }
    return {
        "ref_year": ref_year,
        "dataset": SES_MONTHLY_DATASET,
        "source_url": (
            f"https://ec.europa.eu/eurostat/databrowser/view/{SES_MONTHLY_DATASET}"
            "/default/table?lang=en"
        ),
        "api_url": ses_api_url(ref_year, geo),
        "population": SES_POPULATION,
        **vals,
    }


# -------------------------------------------------------------------
# The property market
# -------------------------------------------------------------------

# Three quarterly cubes, all fed by НСИ, all describing the same thing from
# different angles: how many dwellings households bought, what they paid in
# total, and how the price per dwelling moved.
#
# **What is in them is narrower than "House sales" suggests, and the page's
# wording depends on getting this right.** Both the Eurostat ESMS
# (`prc_hpi_inx_esms`) and НСИ's ППЖ metadata (nsi.bg/bg/content/19699) scope
# these to dwellings bought by households AT MARKET PRICES: flats and houses,
# VAT included on new builds, notary and agency fees excluded, the land
# component of the dwelling included. A market price is the test rather than a
# price that changed hands, which is what rules out a sale to a sitting tenant
# at a discount and a sale between family members — both have a price actually
# paid. Standalone land, agricultural land, garages, shops and offices are out,
# as are gifts, inheritances, court-executor sales and self-build. That is why
# the register's «Продажби» column may never be quoted beside these — it counts
# every sale deed, so it is the higher number for the same quarter.
HOUSE_SALES_COUNT_DATASET = "prc_hpi_hsnq"  # number of dwellings sold
HOUSE_SALES_VALUE_DATASET = "prc_hpi_hsvq"  # what was paid for them
HOUSE_PRICE_INDEX_DATASET = "prc_hpi_q"  # the official house price index
# The SAME index deflated by the national accounts deflator for private final
# consumption, on the same base and over the same quarters.
#
# **It is the difference between the two most important sentences this page can
# say**: where prices stand against the 2008 peak in the money of the day, and
# where they stand in what that money buys. A site about that gap cannot draw
# the first line and leave the second out.
HOUSE_PRICE_REAL_DATASET = "tipsho30"

# No `sinceTimePeriod` on any of these, deliberately.
#
# The two sales cubes start at different quarters — the value series runs
# several years further back than the count series — and pinning either window
# in code puts a date in the source that has to be maintained against an
# upstream nobody controls. Asking for everything costs one small response and
# means the series extends by itself, backwards as well as forwards: a
# backfilled quarter appears without an edit, and no year in this file can go
# stale.
#
# What makes that safe is already here. `_cube_to_rows` emits nothing for an
# absent cell rather than a zero, and `build_house_market_payload` pairs the
# two cubes on the quarters they SHARE — so the quarters that carry a value and
# no count simply do not produce an average, instead of producing one divided
# by nothing.

# The value unit, pinned by name rather than taken as it comes.
#
# The cube offers `EUR` and `NAC`, and today they return identical figures for
# every quarter back to 2015-Q1 — Eurostat restated the whole national-currency
# series when Bulgaria adopted the euro. That equality is a fact about their
# current restatement policy, not a property of the units: `NAC` means
# "whatever this country's currency is", so its meaning is defined outside this
# cube and can be redefined without the cube changing shape. `EUR` cannot mean
# anything else. Pinning it costs nothing while they agree and is the whole
# defence if they ever stop, and `_require_periods` raises rather than falling
# back if it is absent — the discipline `sources/ecb.py` applies at the same
# boundary.
HOUSE_SALES_VALUE_UNIT = "EUR"

# The index unit, and the same argument as `INDEX_UNIT` above: the cube offers
# I15_Q and I25_Q, and the whole back-series sits on one base at I15_Q. НСИ
# themselves moved to 2025=100 from the start of 2026 under Regulation (EU)
# 2025/1182 and warn that rates recomputed across the two bases can differ by
# rounding — which is a reason to read the RATE they publish rather than to
# compute one from the index, and `RCH_A` is exactly that figure.
HOUSE_PRICE_INDEX_UNIT = "I15_Q"
HOUSE_PRICE_INDEX_BASE_YEAR = 2015
HOUSE_PRICE_RATE_UNIT = "RCH_A"


def _require_periods(rows: list[dict[str, Any]], dataset: str, unit: str, minimum: int) -> None:
    """The response must carry a plausible number of periods, or fail loudly.

    Eurostat answers a filter that matches nothing with 200 OK and an empty
    `value` map, so a mistyped unit or purchase code produces a successful HTTP
    call, no rows, and — without this — a payload with an empty series in it.
    `_cube_to_rows` emits nothing for an absent cell rather than a zero, which
    is the right behaviour and also the silent one.
    """
    periods = {str(r["time"]) for r in rows}
    if len(periods) < minimum:
        raise ValueError(
            f"{dataset} (unit={unit}): got {len(periods)} periods, expected at "
            f"least {minimum}. A 200 with too few rows is what a wrong unit or "
            f"purchase code looks like — Eurostat filters to nothing and still "
            f"answers OK."
        )


class CubeFetch(NamedTuple):
    """One fetched cube, with the query that produced it.

    The rows and the URL come out of the same call and cannot drift apart,
    which is the whole reason this is a return value rather than a pair of
    functions a caller has to keep in step. Every published figure names the
    query it came from, and a reader who does not believe the figure can run
    the query.
    """

    rows: list[dict[str, Any]]
    dataset: str
    api_url: str
    page_url: str


def house_dataset_url(dataset: str) -> str:
    """The databrowser table a reader clicking through lands on."""
    return f"https://ec.europa.eu/eurostat/databrowser/view/{dataset}/default/table?lang=en"


def house_api_url(dataset: str, params: dict[str, Any]) -> str:
    """The exact API query behind a published figure, as a URL anyone can open.

    Published beside the databrowser link rather than instead of it, because
    the two answer different people. The databrowser page is where a reader
    goes to look; this is what a sceptic runs to get the same digits back, and
    it is the one a machine can check — `validate_link_status` fetches it and
    inspects the BODY, because Eurostat answer a rate-limited or malformed
    query with 200 OK and an error payload.

    It carries the filters the fetcher used, so "where did this come from" has
    a complete answer rather than a dataset name and a shrug. A list value is
    the repeated-parameter form httpx sends for it, `geo=AT&geo=BE`.
    """
    query = "&".join(
        f"{k}={v}"
        for k, values in params.items()
        for v in (values if isinstance(values, list | tuple) else [values])
    )
    return f"{BASE}/{dataset}?{query}"


def fetch_house_sales_count_bg(geo: str = "BG") -> CubeFetch:
    """Dwellings SOLD per quarter, split new / existing / total.

    The count half of the average deal, and the one that says whether a market
    whose prices move is also busier or quieter. Rows are {freq, unit, geo,
    time, purchase, value}.
    """
    params = {"format": "JSON", "lang": "EN", "geo": geo, "unit": "NR"}
    rows = _cube_to_rows(_get(f"{BASE}/{HOUSE_SALES_COUNT_DATASET}", params, timeout=60.0))
    _require_periods(rows, HOUSE_SALES_COUNT_DATASET, "NR", minimum=30)
    return CubeFetch(
        rows,
        HOUSE_SALES_COUNT_DATASET,
        house_api_url(HOUSE_SALES_COUNT_DATASET, params),
        house_dataset_url(HOUSE_SALES_COUNT_DATASET),
    )


def fetch_house_sales_value_bg(geo: str = "BG") -> CubeFetch:
    """What households PAID for those dwellings per quarter, in euro.

    The value half of the average deal. This cube reaches further back than the
    count cube, so the two overlap on fewer quarters than either one carries —
    the transform pairs them and keeps only the quarters that have both.
    """
    params = {"format": "JSON", "lang": "EN", "geo": geo, "unit": HOUSE_SALES_VALUE_UNIT}
    rows = _cube_to_rows(_get(f"{BASE}/{HOUSE_SALES_VALUE_DATASET}", params, timeout=60.0))
    _require_periods(rows, HOUSE_SALES_VALUE_DATASET, HOUSE_SALES_VALUE_UNIT, minimum=40)
    return CubeFetch(
        rows,
        HOUSE_SALES_VALUE_DATASET,
        house_api_url(HOUSE_SALES_VALUE_DATASET, params),
        house_dataset_url(HOUSE_SALES_VALUE_DATASET),
    )


def fetch_house_price_index_bg(geo: str = "BG") -> CubeFetch:
    """The official house price index: the level, and Eurostat's own annual rate.

    Two units in one call — the index on `HOUSE_PRICE_INDEX_UNIT`'s base and
    `RCH_A`, the annual rate of change. The rate is fetched rather than computed
    from the index for a reason НСИ state themselves: the two bases round
    differently, so a rate derived here would disagree in the last decimal with
    the rate both publishers print. That last decimal is what the НСИ↔Eurostat
    reconciliation gate compares.
    """
    params = {"format": "JSON", "lang": "EN", "geo": geo}
    rows = _cube_to_rows(_get(f"{BASE}/{HOUSE_PRICE_INDEX_DATASET}", params, timeout=60.0))
    for unit in (HOUSE_PRICE_INDEX_UNIT, HOUSE_PRICE_RATE_UNIT):
        _require_periods(
            [r for r in rows if r.get("unit") == unit],
            HOUSE_PRICE_INDEX_DATASET,
            unit,
            minimum=40,
        )
    return CubeFetch(
        rows,
        HOUSE_PRICE_INDEX_DATASET,
        house_api_url(HOUSE_PRICE_INDEX_DATASET, params),
        house_dataset_url(HOUSE_PRICE_INDEX_DATASET),
    )


def fetch_house_price_index_real_bg(geo: str = "BG") -> CubeFetch:
    """The deflated house price index — the same series in constant prices.

    One unit, and it is the one that matches: `I15_Q` puts the deflated index on
    the same 2015 base and the same quarterly frequency as the nominal series,
    so the two are drawn against one axis without anything being rescaled here.
    A different unit would still return 200 and a plausible line.

    `tipsho30` has no `purchase` dimension: Eurostat deflate the total only, so
    there is no new-build/existing split to be had and the page may not imply
    one.
    """
    params = {"format": "JSON", "lang": "EN", "geo": geo, "unit": HOUSE_PRICE_INDEX_UNIT}
    rows = _cube_to_rows(_get(f"{BASE}/{HOUSE_PRICE_REAL_DATASET}", params, timeout=60.0))
    _require_periods(rows, HOUSE_PRICE_REAL_DATASET, HOUSE_PRICE_INDEX_UNIT, minimum=40)
    return CubeFetch(
        rows,
        HOUSE_PRICE_REAL_DATASET,
        house_api_url(HOUSE_PRICE_REAL_DATASET, params),
        house_dataset_url(HOUSE_PRICE_REAL_DATASET),
    )


# Bulgaria against the rest of the EU: the same two indices for every member
# state and for the EU and euro-area aggregates. The aggregates are the FIXED
# compositions, so a later enlargement cannot move the comparison under a code
# that still reads "EU": `EA21` is the euro area with Bulgaria in it.
HOUSE_EU_AGGREGATES: tuple[str, ...] = ("EU27_2020", "EA21")
EU_MEMBER_STATES: tuple[str, ...] = (
    "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "ES", "FI", "FR", "HR", "HU",
    "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK",
)  # fmt: skip
# Members neither cube carries, read off both `geo` dimensions on 2026-12-20.
# Still requested: a member Eurostat start publishing arrives without an edit,
# and one that stops is refused by `_require_geos` rather than ranked as absent.
HOUSE_EU_NOT_PUBLISHED: dict[str, str] = {
    "EL": "Eurostat publish no house price index for Greece in prc_hpi_q or tipsho30",
}
# From the first quarter of the base year: every member's series covers it, and
# every change a page ranks on (a year, five, since the base) starts inside it.
HOUSE_EU_SINCE_PERIOD = f"{HOUSE_PRICE_INDEX_BASE_YEAR}-Q1"


class EuHousePrices(NamedTuple):
    """The three EU-wide queries `house_market.json` compares Bulgaria in."""

    nominal: CubeFetch
    real: CubeFetch
    rate: CubeFetch


def _require_geos(
    rows: list[dict[str, Any]],
    dataset: str,
    geos: tuple[str, ...],
    excused: Mapping[str, str] = HOUSE_EU_NOT_PUBLISHED,
) -> None:
    """Every requested country is in the response, or the fetch fails.

    A repeated `geo` parameter naming a country the cube does not carry is
    dropped without an error, so a member that stopped publishing would leave
    the ranking one row shorter and nothing else would notice. `excused` is
    the house price cubes' own gap, and a cube that has Greece passes none.
    """
    present = {str(r.get("geo")) for r in rows}
    missing = [g for g in geos if g not in present and g not in excused]
    if missing:
        raise ValueError(
            f"{dataset}: no rows for {', '.join(missing)}. A geo the cube does not "
            f"carry is dropped from a repeated filter without an error, so a "
            f"ranking built from this response would be short by them."
        )


def _fetch_eu(
    dataset: str,
    filters: dict[str, Any],
    excused: Mapping[str, str] = HOUSE_EU_NOT_PUBLISHED,
) -> CubeFetch:
    """One cube over the EU aggregates and every member state, in one request.

    The repeated-parameter form, `geo=AT&geo=BE`, is the one multi-value
    filter Eurostat honour (`docs/data-sources.md` §"Multi-value filters").
    """
    geos = (*HOUSE_EU_AGGREGATES, *EU_MEMBER_STATES)
    params = {"format": "JSON", "lang": "EN", **filters, "geo": list(geos)}
    rows = _cube_to_rows(_get(f"{BASE}/{dataset}", params, timeout=60.0))
    _require_geos(rows, dataset, geos, excused)
    return CubeFetch(rows, dataset, house_api_url(dataset, params), house_dataset_url(dataset))


def fetch_house_price_index_eu() -> CubeFetch:
    """The nominal index for every member and both aggregates, from the base year."""
    fetched = _fetch_eu(
        HOUSE_PRICE_INDEX_DATASET,
        {
            "purchase": "TOTAL",
            "unit": HOUSE_PRICE_INDEX_UNIT,
            "sinceTimePeriod": HOUSE_EU_SINCE_PERIOD,
        },
    )
    _require_periods(fetched.rows, HOUSE_PRICE_INDEX_DATASET, HOUSE_PRICE_INDEX_UNIT, minimum=40)
    return fetched


def fetch_house_price_index_real_eu() -> CubeFetch:
    """The deflated index, over the same countries and the same window."""
    fetched = _fetch_eu(
        HOUSE_PRICE_REAL_DATASET,
        {"unit": HOUSE_PRICE_INDEX_UNIT, "sinceTimePeriod": HOUSE_EU_SINCE_PERIOD},
    )
    _require_periods(fetched.rows, HOUSE_PRICE_REAL_DATASET, HOUSE_PRICE_INDEX_UNIT, minimum=40)
    return fetched


def fetch_house_price_rate_eu(period: str) -> CubeFetch:
    """Eurostat's own annual rate for every country, at one named quarter.

    The quarter is named rather than `lastTimePeriod=1`, so the published query
    goes on returning the figures it was published with after the next release.
    The rate is read rather than computed from the index for the reason
    `fetch_house_price_index_bg` gives.
    """
    fetched = _fetch_eu(
        HOUSE_PRICE_INDEX_DATASET,
        {"purchase": "TOTAL", "unit": HOUSE_PRICE_RATE_UNIT, "time": period},
    )
    _require_periods(fetched.rows, HOUSE_PRICE_INDEX_DATASET, HOUSE_PRICE_RATE_UNIT, minimum=1)
    return fetched


# House prices against income, for every member: the house price index over
# adjusted gross disposable income per head, published as each country's
# ratio to its own average since 2000 and, beside it, on a fixed 2025 base.
# The cube carries Greece, so nothing is excused.
PRICE_TO_INCOME_DATASET = "tipsho60"
PRICE_TO_INCOME_UNIT = "PTIR_LT_AVG"
PRICE_TO_INCOME_INDEX_UNIT = "PTIR_I25"
PRICE_TO_INCOME_BASE_YEAR = 2025


def fetch_price_to_income_eu() -> CubeFetch:
    """Both units of `tipsho60` for every member and both aggregates.

    The ratio to the long-term average is the unit Eurostat define the
    indicator by, and its 100 is recomputed every edition; the 2025-based
    index is the same series on a base that stays put, which is what lets a
    reader hold one edition against the next.
    """
    units = [PRICE_TO_INCOME_UNIT, PRICE_TO_INCOME_INDEX_UNIT]
    fetched = _fetch_eu(PRICE_TO_INCOME_DATASET, {"unit": units}, excused={})
    for unit in units:
        rows = [r for r in fetched.rows if r.get("unit") == unit]
        _require_periods(rows, PRICE_TO_INCOME_DATASET, unit, minimum=20)
    return fetched


# Supply: how many new dwellings were given a building permit, and what building
# one costs. Both cubes are short-term statistics on a 2021 base, quarterly, and
# the permits are also published as an annual count in thousands of dwellings,
# which is the one figure here with a unit a reader can picture.
PERMITS_DATASET = "sts_cobp_q"
PERMITS_ANNUAL_DATASET = "sts_cobp_a"
CONSTRUCTION_COST_DATASET = "sts_copi_q"
# Residential buildings except residences for communities: the buildings a
# household could buy a dwelling in. The cube's other residential codes split it
# by building size or add dormitories and care homes back in, and the cost cube
# publishes this one code and no other.
RESIDENTIAL_CPA = "CPA_F41001_X_410014"
CONSTRUCTION_INDEX_UNIT = "I21"
CONSTRUCTION_BASE_YEAR = 2021
# Not seasonally adjusted, compared with the same quarter a year earlier, which
# is how the deals count on the page is read. `PCH_SM` exists only on the raw
# series, so a query that drifted to `SCA` comes back without it and fails
# `_require_periods`. The adjusted series is a model Eurostat re-estimate each
# release, and its four quarters do not sum to the annual count.
CONSTRUCTION_SEASONAL = "NSA"
CONSTRUCTION_RATE_UNIT = "PCH_SM"


class ConstructionCubes(NamedTuple):
    """The three supply queries `house_market.json` publishes."""

    permits: CubeFetch
    permits_annual: CubeFetch
    cost: CubeFetch


def fetch_construction_bg(geo: str = "BG") -> ConstructionCubes:
    """Permits for new dwellings, quarterly and annual, and the cost of building them.

    `BPRM_DW` counts dwellings, never buildings or square metres, and `COST` is
    the construction cost index Bulgaria reports: the cube's `PRC_PRR` cells are
    flagged `i` and equal `COST` to the decimal, Eurostat's imputation rather
    than a second measurement.
    """
    shared = {"format": "JSON", "lang": "EN", "geo": geo, "cpa2_1": RESIDENTIAL_CPA}
    calls = {
        "permits": (PERMITS_DATASET, "BPRM_DW", [CONSTRUCTION_INDEX_UNIT, CONSTRUCTION_RATE_UNIT]),
        "permits_annual": (PERMITS_ANNUAL_DATASET, "BPRM_DW", ["THS", CONSTRUCTION_INDEX_UNIT]),
        "cost": (
            CONSTRUCTION_COST_DATASET,
            "COST",
            [CONSTRUCTION_INDEX_UNIT, CONSTRUCTION_RATE_UNIT],
        ),
    }
    out: dict[str, CubeFetch] = {}
    for name, (dataset, indicator, units) in calls.items():
        params = {
            **shared,
            "indic_bt": indicator,
            "s_adj": CONSTRUCTION_SEASONAL,
            "unit": units,
        }
        rows = _cube_to_rows(_get(f"{BASE}/{dataset}", params, timeout=60.0))
        for unit in units:
            _require_periods([r for r in rows if r.get("unit") == unit], dataset, unit, minimum=15)
        out[name] = CubeFetch(
            rows, dataset, house_api_url(dataset, params), house_dataset_url(dataset)
        )
    return ConstructionCubes(**out)


# The three structure cubes. None is quarterly and none is about a transaction —
# together they answer "who owns, who owes, how many homes stand empty, and how
# many people are paying more for housing than they can carry", which is the
# half of the market the transaction series cannot see.
TENURE_DATASET = "ilc_lvho02"  # own / own-with-mortgage / rent
# What the payload cannot do without. `OWN_NL` and `RENT_FR` are published too,
# and are null where Eurostat withhold them.
TENURE_REQUIRED: tuple[str, ...] = ("TOTAL", "OWN", "OWN_L", "RENT", "RENT_MKT")
CENSUS_DWELLINGS_DATASET = "cens_21dwob_r3"  # occupied vs unoccupied, 2021 census
HOUSING_OVERBURDEN_DATASET = "ilc_lvho07a"  # households spending >40% of income on housing


def fetch_housing_structure_bg(geo: str = "BG") -> dict[str, CubeFetch]:
    """The three structure cubes, each over its own slice, keyed by dataset.

    Three calls rather than one, because they share no dimensions beyond `geo`
    and each needs its own filter. Every one of those filters has a wrong answer
    that returns 200:

    - **tenure** is a seven-way split (`TOTAL`, `OWN`, `OWN_L`, `OWN_NL`,
      `RENT`, `RENT_MKT`, `RENT_FR`) crossed with household composition and
      poverty status. `hhcomp=TOTAL` and `rskpovth=TOTAL` are the whole
      population; leaving either unpinned returns 357 cells and the transform
      would have to guess which one is the country. It is asked for a few years
      and read at the newest whole one, which the published query then names.
    - **the census** splits by occupancy AND building type, so `building=TOTAL`
      is what "all dwellings" means. `housing=DW_NOC` alone is the unoccupied
      count; against `DW` it is the share that stood empty.
    - **overburden** is crossed with age, sex and poverty status, and the
      headline is all three at `TOTAL`/`T`/`TOTAL`. The below-poverty slice runs
      several times higher and is not the figure anyone quotes.

    Returns raw rows per dataset; the transform picks the cells.
    """
    calls: dict[str, dict[str, Any]] = {
        TENURE_DATASET: {
            "geo": geo,
            "hhcomp": "TOTAL",
            "rskpovth": "TOTAL",
            "unit": "PC",
            "lastTimePeriod": FILLED_LOOKBACK,
        },
        CENSUS_DWELLINGS_DATASET: {"geo": geo, "building": "TOTAL", "unit": "NR"},
        HOUSING_OVERBURDEN_DATASET: {
            "geo": geo,
            "age": "TOTAL",
            "sex": "T",
            "rskpovth": "TOTAL",
            "unit": "PC",
        },
    }
    out: dict[str, CubeFetch] = {}
    for dataset, filters in calls.items():
        params = {"format": "JSON", "lang": "EN", **filters}
        rows = _cube_to_rows(_get(f"{BASE}/{dataset}", params, timeout=60.0))
        if not rows:
            raise ValueError(
                f"{dataset}: no rows for {geo}. Every filter above has a spelling "
                f"that returns 200 with an empty cube, so an empty response here "
                f"is a wrong dimension code rather than a country with no data."
            )
        if dataset == TENURE_DATASET:
            rows = _newest_filled(rows, "tenure", TENURE_REQUIRED, dataset)
            del params["lastTimePeriod"]
            params["time"] = str(rows[0]["time"])
        out[dataset] = CubeFetch(
            rows, dataset, house_api_url(dataset, params), house_dataset_url(dataset)
        )
    return out


# How people live in their homes, Bulgaria against every member: the share
# in an overcrowded dwelling, and the share of 25-34-year-olds still counted
# in their parents' household. EU-SILC, annual, both from 2015.
OVERCROWDING_DATASET = "ilc_lvho05a"
WITH_PARENTS_DATASET = "ilc_lvps08"
HOUSING_CONDITIONS_SINCE_YEAR = "2015"
# Twenty-five to thirty-four, not the cube's 18-34: under 25 it is the norm
# (over 60% of 20-24-year-olds in six members in 2025, per Eurostat's «Young
# people - housing conditions»), so the wider band mostly measures that.
WITH_PARENTS_AGE = "Y25-34"
# Each headline is published beside the two halves of the population it is
# the average of, which is what the gate holds it between: above and below
# the poverty line for overcrowding, men and women for living with parents.
OVERCROWDING_SLICES = ("TOTAL", "A_60", "B_60")
WITH_PARENTS_SLICES = ("T", "M", "F")


class HousingConditionsEu(NamedTuple):
    """The two EU-SILC cubes, each for every member and both aggregates."""

    overcrowding: CubeFetch
    with_parents: CubeFetch


def fetch_housing_conditions_eu() -> HousingConditionsEu:
    """Overcrowding and living with parents, every member, each with its two halves.

    Both cubes carry Greece, so nothing is excused. The halves come in the
    same request as the headline because `rskpovth=A_60` and `sex=M` answer
    200 with a plausible share each, and a headline outside its two halves
    is the one sign the slice moved.
    """
    since = {"unit": "PC", "sinceTimePeriod": HOUSING_CONDITIONS_SINCE_YEAR}
    overcrowding = _fetch_eu(
        OVERCROWDING_DATASET,
        {**since, "age": "TOTAL", "sex": "T", "rskpovth": list(OVERCROWDING_SLICES)},
        excused={},
    )
    with_parents = _fetch_eu(
        WITH_PARENTS_DATASET,
        {**since, "age": WITH_PARENTS_AGE, "sex": list(WITH_PARENTS_SLICES)},
        excused={},
    )
    for cube, dim, codes in (
        (overcrowding, "rskpovth", OVERCROWDING_SLICES),
        (with_parents, "sex", WITH_PARENTS_SLICES),
    ):
        for code in codes:
            rows = [r for r in cube.rows if r.get(dim) == code]
            _require_periods(rows, cube.dataset, f"{dim}={code}", minimum=8)
    return HousingConditionsEu(overcrowding, with_parents)


# Where Bulgarians live: residents of each област on 1 January, by broad age
# group, as NUTS 3. Annual; the metadata (`demo_r_gind3_esms` §8.1) says each
# year is «released via Eurobase during March-April» of the year after.
POPULATION_DATASET = "demo_r_pjanaggr3"
# Every Bulgarian region carries every year from 2000; 1996-1999 have gaps.
POPULATION_SINCE_YEAR = "2000"
# The three broad groups and `UNK`, which with them makes `TOTAL`. Asked for so
# the transform can see it is empty rather than assume so.
POPULATION_AGES = ("TOTAL", "Y_LT15", "Y15-64", "Y_GE65", "UNK")


def fetch_population_by_region_bg() -> CubeFetch:
    """Population on 1 January for Bulgaria and its 28 NUTS 3 regions, every age group.

    The labels are checked before the rows are read: a NUTS revision keeps
    codes that look the same and moves what they mean, and Eurostat answer
    either version with 200.
    """
    geos = ["BG", *(nuts for nuts, _ in NUTS3_BY_REGION.values())]
    params = {
        "format": "JSON",
        "lang": "EN",
        "unit": "NR",
        "sex": "T",
        "age": list(POPULATION_AGES),
        "sinceTimePeriod": POPULATION_SINCE_YEAR,
        "geo": geos,
    }
    payload = _get(f"{BASE}/{POPULATION_DATASET}", params, timeout=60.0)
    labels = _cube_labels(payload, "geo")
    wrong = [
        f"{nuts} is {labels.get(nuts)!r}, not {label!r}"
        for nuts, label in NUTS3_BY_REGION.values()
        if labels.get(nuts) != label
    ]
    if wrong:
        raise ValueError(
            f"{POPULATION_DATASET}: {'; '.join(wrong)}. The codes in regions.py were "
            f"read against these labels, so a different label is a different area."
        )
    rows = _cube_to_rows(payload)
    _require_geos(rows, POPULATION_DATASET, tuple(geos), excused={})
    for age in POPULATION_AGES:
        aged = [r for r in rows if r.get("age") == age]
        _require_periods(aged, POPULATION_DATASET, f"age={age}", minimum=20)
    return CubeFetch(
        rows,
        POPULATION_DATASET,
        house_api_url(POPULATION_DATASET, params),
        house_dataset_url(POPULATION_DATASET),
    )


# The country's total alone, most of a year before its regions and ages: «First
# demographic estimates (of year T) are released in July of the following year
# (T+1)» (`demo_gind_esms` §8.1).
FIRST_POPULATION_DATASET = "demo_gind"
FIRST_POPULATION_LABEL = "Population on 1 January - total"


def fetch_first_population_bg() -> CubeFetch:
    """Bulgaria's total on each 1 January, the newest of them a first estimate."""
    params = {
        "format": "JSON",
        "lang": "EN",
        "indic_de": "JAN",
        "sinceTimePeriod": POPULATION_SINCE_YEAR,
        "geo": "BG",
    }
    payload = _get(f"{BASE}/{FIRST_POPULATION_DATASET}", params)
    label = _cube_labels(payload, "indic_de").get("JAN")
    if label != FIRST_POPULATION_LABEL:
        raise ValueError(
            f"{FIRST_POPULATION_DATASET}: JAN reads {label!r}, not {FIRST_POPULATION_LABEL!r}. "
            f"The cube's other counts are births and deaths."
        )
    rows = _cube_to_rows(payload)
    _require_periods(rows, FIRST_POPULATION_DATASET, "indic_de=JAN", minimum=20)
    return CubeFetch(
        rows,
        FIRST_POPULATION_DATASET,
        house_api_url(FIRST_POPULATION_DATASET, params),
        house_dataset_url(FIRST_POPULATION_DATASET),
    )


UNEMPLOYMENT_DATASET = "une_rt_m"

# The first month `une_rt_m` carries for BG, so this asks for the whole series
# rather than trimming it. Pinned rather than dropped: without it a backfill
# would redraw `/how/`'s chart with nobody deciding to, and the verify link
# beside the figure has to resolve to the window the chart was drawn from.
#
# Eurostat flag 2009-01 as a break in their own series, which the payload
# carries in `status_by_period` and the chart draws as a rule — the line either
# side of it is not one continuous measurement.
UNEMPLOYMENT_SINCE_PERIOD: str = "2000-01"


def fetch_unemployment_bg(
    geo: str = "BG",
    since_period: str = UNEMPLOYMENT_SINCE_PERIOD,
) -> list[dict[str, Any]]:
    """MONTHLY unemployment rate for BG (15-74, both sexes).

    **`une_rt_m`, not `une_rt_a`.** The annual cube publishes one figure a
    year, so in July 2026 the freshest thing it had was the 2025 average —
    eighteen months old, on a page whose whole promise is that the number
    reflects now. `une_rt_m` carries the same concept monthly and is the
    series Eurostat's own releases and the Bulgarian press quote.

    We hit it with no further filters — the BG slice is small — and the
    transform picks the cell. Returns rows shaped
    {freq, s_adj, age, unit, sex, geo, time, value}.

    Three dimensions have to be pinned and each one has a wrong answer that
    looks right:

    - **`s_adj`** is `NSA` / `SA` / `TC`. Eurostat's headline monthly rate is
      **SA** (seasonally adjusted); `NSA` is the raw reading and swings with
      the season, so a month-to-month comparison of NSA figures measures the
      calendar as much as the labour market.
    - **`age`** is `TOTAL` / `Y_LT25` / `Y25-74`. **`TOTAL` here means 15-74**
      — the monthly cube does not offer a literal `Y15-74` code, which the
      annual cube does. A transform ported across without checking would
      filter to nothing.
    - **`unit`** is `PC_ACT` (percentage of the labour force, the headline) or
      `THS_PER` (thousands of persons). `THS_PER` is not a percentage and
      renders as a preposterous one if it slips through.
    """
    return _cube_to_rows(
        _get(
            f"{BASE}/{UNEMPLOYMENT_DATASET}",
            {"format": "JSON", "lang": "EN", "geo": geo, "sinceTimePeriod": since_period},
        )
    )


# ---------------------------------------------------------------------------
# Bulgaria among the 27
# ---------------------------------------------------------------------------

# Six figures people hold Bulgaria against the rest of the EU by, each from the
# cube Eurostat publish it in, every member and the EU at one period per cube.
# The aggregate is Eurostat's own: a mean of 27 published figures is not the
# EU's figure, because each member counts by its weight in theirs.
EU_COMPARE_AGGREGATE = "EU27_2020"

# Read on 2026-12-20 from `earn_minw_esms` §3.7: «There is no national minimum
# wage in 5 EU Member States [...] (data is flagged (m)). Denmark, Italy,
# Austria, Finland and Sweden [...]: minimum wages are set by sectoral
# collective agreements. No EU aggregates are calculated due to the nature of
# the data». So these five are named as having none and never ranked as zero.
MINIMUM_WAGE_NONE: dict[str, str] = dict.fromkeys(
    ("AT", "DK", "FI", "IT", "SE"),
    "no national minimum wage: minimum wages are set by sectoral collective agreements",
)


class EuIndicator(NamedTuple):
    """One figure ranked across the members: where it is published and how.

    `filters` pins every dimension but `geo` and `time`, each to the code whose
    English label the cube must still give it (`labels`): a code that kept its
    spelling and changed its meaning answers 200 with a plausible cross-section.
    `lookback` is how many periods the probe asks for, enough to find one that
    both `anchors` carry when a member or the aggregate lags the newest.
    """

    key: str
    dataset: str
    filters: dict[str, str | tuple[str, ...]]
    labels: dict[str, str]
    lookback: int
    aggregate: bool
    not_applicable: Mapping[str, str]


EU_COMPARE: tuple[EuIndicator, ...] = (
    # `prc_hicp_minr`, the ver.2 cube the HICP arm reads, so Bulgaria's rate is
    # the calculator's own. `prc_hicp_manr` is the archived ver.1 cube and ends
    # at 2025-12.
    EuIndicator(
        "inflation",
        "prc_hicp_minr",
        {"unit": "RCH_A", "coicop18": "TOTAL"},
        {"unit": "Annual rate of change", "coicop18": "Total"},
        3,
        True,
        {},
    ),
    # The price level of what households buy, EU = 100. `tec00120` is the
    # household-consumption cut of `prc_ppp_ind_1` (COICOP 2018); the COICOP
    # 1999 cube `prc_ppp_ind` stopped at 2024.
    EuIndicator(
        "price_level",
        "tec00120",
        {"indic_ppp": "PLI_EU27_2020", "ppp_cat18": "E011"},
        {
            "indic_ppp": "Price level indices (EU27_2020=100)",
            "ppp_cat18": "Household final consumption expenditure",
        },
        2,
        True,
        {},
    ),
    # Euro only. The PPS column of this cube gives Bulgaria fewer PPS than euro
    # for 2019-2025 (12,374.07 PPS against €14,449.94 in 2025) although its
    # prices are under two thirds of the EU's: the euro series reads as
    # converted with the lev's parity. Every other member's PPS exceed its euro.
    EuIndicator(
        "net_earnings",
        "earn_nt_net",
        {"currency": "EUR", "estruct": "NET", "ecase": "P1_NCH_AW100"},
        {
            "currency": "Euro",
            "estruct": "Net earning",
            "ecase": "Single person without children earning 100% of the average earning",
        },
        2,
        True,
        {},
    ),
    # Both units in one request: the euro amount a reader knows and the same
    # wage in purchasing power. No aggregate exists, so Bulgaria anchors the
    # period alone.
    EuIndicator(
        "minimum_wage",
        "earn_mw_cur",
        {"currency": ("EUR", "PPS")},
        {"currency": "Euro|Purchasing Power Standard"},
        2,
        False,
        MINIMUM_WAGE_NONE,
    ),
    # The series `unemployment.json` reads for Bulgaria, pinned the same way.
    EuIndicator(
        "unemployment",
        UNEMPLOYMENT_DATASET,
        {"s_adj": "SA", "age": "TOTAL", "sex": "T", "unit": "PC_ACT"},
        {
            "s_adj": "Seasonally adjusted data, not calendar adjusted data",
            "age": "Total",
            "sex": "Total",
            "unit": "Percentage of population in the labour force",
        },
        3,
        True,
        {},
    ),
    EuIndicator(
        "gdp_per_head",
        "tec00114",
        {"indic_ppp": "VI_PPS_EU27_2020_HAB", "ppp_cat18": "GDP"},
        {
            "indic_ppp": "Volume indices of real expenditure per capita (in PPS_EU27_2020=100)",
            "ppp_cat18": "Gross domestic product",
        },
        2,
        True,
        {},
    ),
)


def _eu_compare_params(indicator: EuIndicator) -> dict[str, Any]:
    geos = ([EU_COMPARE_AGGREGATE] if indicator.aggregate else []) + list(EU_MEMBER_STATES)
    filters = {k: list(v) if isinstance(v, tuple) else v for k, v in indicator.filters.items()}
    return {"format": "JSON", "lang": "EN", **filters, "geo": geos}


def _require_labels(payload: dict[str, Any], indicator: EuIndicator | PaySpan) -> None:
    """Every pinned code still carries the meaning it was pinned for."""
    for dim, expected in indicator.labels.items():
        got = "|".join(_cube_labels(payload, dim).values()) if dim in payload["id"] else None
        if got != expected:
            raise ValueError(
                f"{indicator.dataset}: {dim} reads {got!r}, not {expected!r}. A code "
                f"that kept its spelling and changed its meaning still answers 200."
            )


def fetch_eu_compare(indicator: EuIndicator) -> CubeFetch:
    """Every member and the EU at the newest period both Bulgaria and the EU carry.

    Bulgaria alone anchors the period where Eurostat publish no EU figure.
    Two requests. The probe finds the period; the second names it, and is the
    query published, so the link goes on returning these figures after the
    next release. Anchoring on the aggregate keeps a flash month out: the
    euro-area flash carries no EU figure, and a period without one cannot draw
    the EU's mark. A member without a figure at that period is absent from the
    rows and named as missing downstream, never filled.
    """
    url = f"{BASE}/{indicator.dataset}"
    base = _eu_compare_params(indicator)
    anchors = {"BG", EU_COMPARE_AGGREGATE} if indicator.aggregate else {"BG"}
    probe = _cube_to_rows(_get(url, {**base, "lastTimePeriod": indicator.lookback}, timeout=60.0))
    carried: dict[str, set[str]] = {}
    for r in probe:
        carried.setdefault(str(r["time"]), set()).add(str(r["geo"]))
    periods = sorted(p for p, geos in carried.items() if anchors <= geos)
    if not periods:
        raise ValueError(
            f"{indicator.dataset}: none of the last {indicator.lookback} periods carries "
            f"{' and '.join(sorted(anchors))}. A filter that matches nothing answers 200."
        )
    params = {**base, "time": periods[-1]}
    payload = _get(url, params, timeout=60.0)
    _require_labels(payload, indicator)
    rows = _cube_to_rows(payload)
    if not anchors <= {str(r["geo"]) for r in rows}:
        raise ValueError(
            f"{indicator.dataset}: {periods[-1]} lost {' or '.join(sorted(anchors))} "
            f"between the probe and the query. The cube was re-loaded mid-run."
        )
    return CubeFetch(
        rows,
        indicator.dataset,
        house_api_url(indicator.dataset, params),
        house_dataset_url(indicator.dataset),
    )


# ---------------------------------------------------------------------------
# Bulgaria's average pay through the years
# ---------------------------------------------------------------------------


class PaySpan(NamedTuple):
    """A run of years of average gross pay, and the cube that carries them.

    `filters` and `labels` work as `EuIndicator`'s do. `who` is whose pay the
    average is over, in the payload, because the two spans differ in it.
    """

    dataset: str
    filters: dict[str, str]
    labels: dict[str, str]
    since: int
    until: int
    who: str


# НСИ's own series starts in 2020 (`sector_salary.json`), so these are the years
# before it. No one cube has them all: Eurostat closed `earn_gr_nace` at the
# change of classification, and `earn_nt_net` has no Bulgarian figure before
# 2008. `nama_10_fte` has every year and is not this figure: it adds an estimate
# of pay nobody declared, a third more than anyone was told they earned in 2005.
PAY_HISTORY: tuple[PaySpan, ...] = (
    PaySpan(
        "earn_gr_nace",
        {"currency": "EUR", "worktime": "TOT_FTE", "sex": "T", "nace_r1": "C-O"},
        {
            "currency": "Euro",
            "worktime": "Total in full-time equivalents",
            "sex": "Total",
            "nace_r1": (
                "All NACE activities (except agriculture; fishing; activities of "
                "households and extra-territorial organizations)"
            ),
        },
        2000,
        2007,
        "employees in full-time equivalents, every activity but farming and fishing",
    ),
    PaySpan(
        "earn_nt_net",
        {"currency": "EUR", "estruct": "GRS", "ecase": "P1_NCH_AW100"},
        {
            "currency": "Euro",
            "estruct": "Gross earning",
            "ecase": "Single person without children earning 100% of the average earning",
        },
        2008,
        2019,
        "the average worker Eurostat's tax model is built on, before tax",
    ),
)


def fetch_pay_history_bg(span: PaySpan) -> CubeFetch:
    """One span of Bulgaria's average gross pay, euro a year, as published."""
    params = {
        "format": "JSON",
        "lang": "EN",
        "geo": "BG",
        **span.filters,
        "sinceTimePeriod": str(span.since),
        "untilTimePeriod": str(span.until),
    }
    payload = _get(f"{BASE}/{span.dataset}", params, timeout=60.0)
    _require_labels(payload, span)
    return CubeFetch(
        _cube_to_rows(payload),
        span.dataset,
        house_api_url(span.dataset, params),
        house_dataset_url(span.dataset),
    )
