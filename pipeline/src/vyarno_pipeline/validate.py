"""Validation gates. Publish blocks if any of these raise.

Seven gates guard the HICP publish:

1. **Classification agreement** — the weights cube and the rates cube must
   agree, code by code, on what each code *means*. A shared code string is not
   evidence of a shared meaning: joining two classification versions by raw CP
   code puts one bucket's weight next to another bucket's rate.
2. **Chain reconciliation** — the published divisions must reproduce the
   official all-items index movement through HICP's own chain-linking
   identity, to ±0.02 pp.
3. **Basket-sum sanity** — Σ(w·r) must land near the headline. A loose band
   by design (see `BASKET_SUM_TOLERANCE_PP`); the tight check is gate 2.
4. **Group consistency** — each division's groups must sum to the division's
   own weight.
5. **Coverage** — every category has an index value for every required year,
   and on a full release its rate and its index at the payload's month. The
   headline's own index and the series beside it cover a longer window.
6. **Link status** — every published URL returns 200 AND its body looks like
   an actual Eurostat response (NOT just the status code — Eurostat returns
   200 with an error payload on rate-limit / invalid params, and a naive
   200-check would silently pass that).
7. **Flash marker** — `is_flash` agrees with the two months the headline
   payload publishes. The site prints the marker beside the rate, so a wrong
   one either calls a settled figure an estimate or lets an estimate render as
   settled.

The rest guard other payloads, and they are listed apart because each gates a
different file rather than an eighth property of the same one:

8. **Sector wages** — every activity carries both language names and a value at
   the payload's own reference period, no two rows resolve to one activity, and
   the headline IS the published cell rather than anything computed from it.
9. **Unemployment** — the headline is the series' own cell at `ref_period`, and
   every status flag is one of Eurostat's letters at a month the series carries.
10. **Bulgaria among the 27** — each of `eu_compare.json`'s six cross-sections
    is current, in its unit, names every member it lacks, carries Bulgaria and
    Eurostat's own EU figure, and agrees with the site's own inflation and
    unemployment at a month both carry.
"""

from __future__ import annotations

import itertools
import re
import time
from collections.abc import Callable, Iterable
from datetime import date

import httpx

from vyarno_pipeline.payroll import EMPLOYER_RATE_DERIVATION
from vyarno_pipeline.regions import NUTS3_BY_REGION
from vyarno_pipeline.sources.eurostat import (
    CONSTRUCTION_BASE_YEAR,
    EU_COMPARE,
    EU_COMPARE_AGGREGATE,
    EU_MEMBER_STATES,
    HOUSE_EU_AGGREGATES,
    HOUSE_EU_NOT_PUBLISHED,
    PAY_HISTORY,
    PRICE_TO_INCOME_BASE_YEAR,
)

# ---------------------------------------------------------------------------
# Tolerances
# ---------------------------------------------------------------------------

# Gate 2 — the chain-linked reconciliation. HICP is an annually chain-linked
# Laspeyres index: within a year, the aggregate index relative to the previous
# December is EXACTLY the weighted mean of each division's index relative to
# that same December, using the current year's weights:
#
#     I_total(m) / I_total(Dec, y-1)  ==  Σ_i w_i(y) · I_i(m) / I_i(Dec, y-1)
#
# That is an identity, not an approximation: measured against live BG data for
# every month of 2021-01…2026-06 (66 months), the largest deviation is 0.0091
# pp, at 2021-02 and 2021-05. Fourteen of the 66 exceed 0.005 pp, so 0.005 is
# NOT the ceiling. 0.02 pp leaves ~2.2x headroom over the observed worst case,
# which is Eurostat's 2-decimal index rounding and nothing else. Do NOT widen
# it — if this trips, the weights, the rates and the index are not describing
# the same basket.
#
# To re-measure: pull prc_hicp_iw for every vintage and prc_hicp_minr I15 for
# CP00 + the divisions, then run this gate month by month with the weights
# vintage matching each month's year.
CHAIN_TOLERANCE_PP: float = 0.02

# Gate 3 — the naive Σ(w·r) vs headline band.
#
# Σ(weight × annual rate) is what the SPA computes for the user's basket, so
# it is worth sanity-checking, but it is NOT an identity: the 12-month window
# straddles the December chain-link, and the official aggregate re-weights at
# that link. The residual grows with the dispersion of category rates, so on
# correct weights and correct rates the two differ by up to a few tenths of a
# point in some months, by method and not by error.
#
# This band is therefore deliberately loose. It catches a gross failure (a
# division dropped, a weight vector off by 10×); gate 2 holds the weights and
# the indices finely, and `validate_rates_from_index` the rates. Read
# docs/math.md §"Two reconciliations" before touching it: tightening it would
# fail on correct data.
BASKET_SUM_TOLERANCE_PP: float = 0.5

# Gate 3 — each published 12-month rate against the row's own index.
#
# Eurostat take the rate from the index before rounding it and print it to one
# decimal, so the two agree within rounding on both. Over every Bulgarian code
# and month from 2001 to 2026-11, 101 thousand cells, the widest gap is 0.106.
RATE_FROM_INDEX_TOLERANCE_PP: float = 0.15

# Gate 4 — a division's groups must sum to the division. Eurostat publishes
# per-thousand weights rounded to 2 decimals, so 13 divisions' worth of
# children can miss by a couple of hundredths of a per-mille.
GROUP_SUM_TOLERANCE_PCT: float = 0.02


class ValidationError(Exception):
    """Raised when a validation gate fails. Publish must abort."""


# ---------------------------------------------------------------------------
# Gate 1 — classification agreement
# ---------------------------------------------------------------------------

_LABEL_NOISE = re.compile(r"[^a-z0-9]+")


def _norm_label(label: str) -> str:
    """Normalise an upstream label for comparison (case, punctuation, spacing).

    Deliberately conservative: it folds "Insurance and financial services" and
    "insurance & financial services" together, but keeps "Insurance and
    financial services" distinct from "Miscellaneous goods and services".
    Only cosmetic variation is absorbed; a different bucket still fails.
    """
    return _LABEL_NOISE.sub(" ", label.lower().replace("&", " and ")).strip()


def validate_classification_agreement(
    codes: list[str],
    weight_labels: dict[str, str],
    rate_labels: dict[str, str],
    weights_dim: str,
    rates_dim: str,
) -> None:
    """The weights cube and the rates cube must describe the SAME buckets.

    Three checks, in the order a mismatch actually shows up:

    1. **Same dimension name.** ECOICOP ver.1 cubes are keyed by `coicop`,
       ver.2 by `coicop18`. Two different dimension names mean two different
       classifications, and no per-code comparison below is even meaningful.
    2. **Same code set.** Every code we publish must exist in BOTH cubes. This
       is what catches a division that exists in one version and not the other
       — ver.1 has no CP13 at all.
    3. **Same label per code.** The cubes' own English names for each code
       must match. This is what catches a shared code string standing for two
       different buckets: the ver.1 weights cube calls CP12 "Miscellaneous
       goods and services" while the ver.2 rate cube calls it "Insurance and
       financial services", so joining them by raw code puts one bucket's
       weight next to another bucket's rate on the same card.

    Args:
        codes: the codes about to be published (divisions + groups).
        weight_labels: {code → label} from the weights cube.
        rate_labels: {code → label} from the rates cube.
        weights_dim / rates_dim: the COICOP dimension each cube used.
    """
    if weights_dim != rates_dim:
        raise ValidationError(
            f"classification: weights cube is keyed by {weights_dim!r} but the "
            f"rates cube is keyed by {rates_dim!r}. These are different ECOICOP "
            f"versions — joining them by raw CP code mixes classifications."
        )

    missing_w = [c for c in codes if c not in weight_labels]
    missing_r = [c for c in codes if c not in rate_labels]
    if missing_w or missing_r:
        raise ValidationError(
            f"classification: code(s) absent from a cube — "
            f"missing from weights: {missing_w or 'none'}; "
            f"missing from rates: {missing_r or 'none'}. A code that exists in "
            f"only one cube cannot have a weight and a rate that mean the same "
            f"thing."
        )

    mismatches = [
        (c, weight_labels[c], rate_labels[c])
        for c in codes
        if _norm_label(weight_labels[c]) != _norm_label(rate_labels[c])
    ]
    if mismatches:
        detail = "; ".join(
            f"{c}: weights say {wl!r} but rates say {rl!r}" for c, wl, rl in mismatches
        )
        raise ValidationError(
            f"classification: {len(mismatches)} code(s) mean different things in "
            f"the two cubes — {detail}. Publishing would show one bucket's "
            f"weight next to another bucket's rate."
        )


def validate_meta_labels_cover(codes: list[str], meta: dict[str, tuple]) -> None:
    """Every published code needs a friendly BG/EN name.

    Without this, a new upstream code would crash the transform or, worse, be
    silently skipped, which is how a whole division can vanish from the basket
    without anyone noticing.
    """
    missing = [c for c in codes if c not in meta]
    if missing:
        raise ValidationError(
            f"classification: {len(missing)} published code(s) have no friendly "
            f"name in COICOP_META: {missing}. Add Bulgarian/English names in "
            f"transform.py — do not drop the codes."
        )


# ---------------------------------------------------------------------------
# Gate 2 — chain-linked reconciliation
# ---------------------------------------------------------------------------


def validate_chain_reconciliation(
    categories: list,
    total_index_by_period: dict[str, float],
    division_index_by_period: dict[str, dict[str, float]],
    ref_period: str,
    weights_year: str,
) -> None:
    """Reproduce the official all-items index from the divisions, exactly.

    HICP's own aggregation identity within a year `y`, linked at December of
    `y-1`:

        I_total(m) / I_total(Dec, y-1)  ==  Σ_i w_i(y) · I_i(m) / I_i(Dec, y-1)

    We rebuild the left side from the published divisions and compare. Because
    it is an identity rather than an approximation, it holds to a few
    thousandths of a percentage point on correct data — which makes it a real
    test of whether the weights, the rates and the index all describe the same
    basket, on the same classification, at the same vintage.

    Its power, on live BG data at 2026-06:
        weights from the wrong classification → −0.3445 pp  → FAILS
        weights from the right one            → −0.0036 pp  → passes

    Args:
        categories: the CategoryObservation list (divisions only).
        total_index_by_period: {"YYYY-MM": index} for CP00/TOTAL, raw upstream
            base (any base works — the identity is a ratio).
        division_index_by_period: {cp_code: {"YYYY-MM": index}}, same base.
        ref_period: the month being reconciled, e.g. "2026-06".
        weights_year: the vintage of `weight_pct`, e.g. "2026". Must be the
            year of `ref_period` — mixing a weight year with a different rate
            year is the drift this whole gate exists to catch.
    """
    year = ref_period.split("-")[0]
    if weights_year != year:
        raise ValidationError(
            f"chain reconciliation: weights are the {weights_year} vintage but "
            f"the rates are {ref_period}. HICP re-weights every January, so "
            f"these describe different baskets. The new item weights come with "
            f"January's full release in late February: refresh again once both "
            f"are up, see docs/validation-gates.md."
        )
    link = f"{int(year) - 1}-12"

    if link not in total_index_by_period or ref_period not in total_index_by_period:
        raise ValidationError(
            f"chain reconciliation: TOTAL index missing {link!r} or "
            f"{ref_period!r} — cannot rebuild the aggregate."
        )

    total_weight = sum(c.weight_pct for c in categories)
    if abs(total_weight - 100.0) > 0.05:
        raise ValidationError(
            f"chain reconciliation: division weights sum to {total_weight:.4f}%, "
            f"expected 100% (sum of {len(categories)} divisions)"
        )

    rebuilt = 0.0
    for c in categories:
        series = division_index_by_period.get(c.cp_code, {})
        if link not in series or ref_period not in series:
            raise ValidationError(
                f"chain reconciliation: {c.cp_code} index missing {link!r} or {ref_period!r}"
            )
        rebuilt += c.weight_pct * series[ref_period] / series[link]
    rebuilt = 100.0 * rebuilt / total_weight

    actual = 100.0 * total_index_by_period[ref_period] / total_index_by_period[link]
    gap = abs(rebuilt - actual)
    if gap > CHAIN_TOLERANCE_PP:
        raise ValidationError(
            f"chain reconciliation: divisions rebuild the all-items index as "
            f"{rebuilt:.4f} (Dec {int(year) - 1} = 100) but Eurostat publishes "
            f"{actual:.4f}; gap {gap:.4f} pp > {CHAIN_TOLERANCE_PP} pp. The "
            f"weights, the rates and the index are not describing the same "
            f"basket — check that all three come from ECOICOP ver.2 cubes."
        )


# ---------------------------------------------------------------------------
# Gate 3 — basket-sum sanity
# ---------------------------------------------------------------------------


def validate_reconciliation(
    categories: list,
    headline_rate_pct: float,
) -> None:
    """Σ(w_i × r_i) / Σw_i must land within a loose band of the headline.

    This mirrors the arithmetic the SPA does for the user's basket, so a gross
    error here would be visible on screen. It is NOT an identity — see
    `BASKET_SUM_TOLERANCE_PP` for why a gap is correct on correct data, and
    `validate_chain_reconciliation` for the exact check.
    """
    tw = sum(c.weight_pct for c in categories)
    if abs(tw - 100.0) > 0.05:
        raise ValidationError(
            f"weights do not sum to 100: got {tw:.4f} (sum of {len(categories)} categories)"
        )
    weighted = sum(c.weight_pct * c.annual_rate_pct for c in categories) / tw
    gap = abs(weighted - headline_rate_pct)
    if gap > BASKET_SUM_TOLERANCE_PP:
        raise ValidationError(
            f"basket sum: weighted Σ(w·r)={weighted:.4f}% vs headline="
            f"{headline_rate_pct:.4f}%, gap={gap:.4f}pp > tolerance "
            f"{BASKET_SUM_TOLERANCE_PP}pp"
        )


def validate_rates_from_index(
    rates: Iterable[tuple[str, float]],
    index_by_code: dict[str, dict[str, float]],
    ref_period: str,
) -> None:
    """Every 12-month rate is the change its own index shows over the same year.

    The basket sum sees a wrong rate only once it moves the whole basket by half
    a point, and a heavy January reweighting moves it that far with every rate
    right. This asks each row instead, and no weight comes into it.
    """
    year_before = f"{int(ref_period[:4]) - 1}{ref_period[4:]}"
    for code, rate in rates:
        index = index_by_code.get(code, {})
        now, then = index.get(ref_period), index.get(year_before)
        if not now or not then:
            raise ValidationError(
                f"rate from index: {code} publishes {rate}% at {ref_period} and its index "
                f"has no {year_before if now else ref_period} to take it from."
            )
        computed = 100 * (now / then - 1)
        if abs(computed - rate) > RATE_FROM_INDEX_TOLERANCE_PP:
            raise ValidationError(
                f"rate from index: {code} publishes {rate}% at {ref_period} and its index "
                f"moved {computed:.3f}% over that year ({then} to {now}). One of the two "
                f"is another code's or another month's."
            )


# ---------------------------------------------------------------------------
# Gate 4 — group consistency
# ---------------------------------------------------------------------------


def validate_group_consistency(categories: list) -> None:
    """Each division's groups must sum to the division's own weight.

    The groups are what the SPA's detailed mode lets the user re-split. If
    they did not add up to their parent, drilling into a division would
    silently change the size of that division in the user's basket.

    Also checks every group names its parent correctly and that no division
    is left without groups — a division whose children vanished upstream
    would render as a dead "expand" affordance.
    """
    for c in categories:
        if not c.groups:
            raise ValidationError(
                f"groups: {c.cp_code} has no groups. Eurostat publishes level-2 "
                f"detail for every division; an empty list means the fetch or "
                f"the group discovery broke."
            )
        for g in c.groups:
            if g.parent_cp_code != c.cp_code:
                raise ValidationError(
                    f"groups: {g.cp_code} is nested under {c.cp_code} but names "
                    f"{g.parent_cp_code} as its parent"
                )
            if not g.cp_code.startswith(c.cp_code):
                raise ValidationError(f"groups: {g.cp_code} is not a child code of {c.cp_code}")
        child_sum = sum(g.weight_pct for g in c.groups)
        if abs(child_sum - c.weight_pct) > GROUP_SUM_TOLERANCE_PCT:
            raise ValidationError(
                f"groups: {c.cp_code} weight is {c.weight_pct:.4f}% but its "
                f"{len(c.groups)} groups sum to {child_sum:.4f}% "
                f"(gap {abs(child_sum - c.weight_pct):.4f} pp > "
                f"{GROUP_SUM_TOLERANCE_PCT} pp)"
            )


# ---------------------------------------------------------------------------
# Gate 5 — coverage
# ---------------------------------------------------------------------------


def validate_coverage(
    categories: list,
    years: list[int],
) -> None:
    """Every category AND every group must have an index value for every
    required year.

    Any anchor year (2020..latest) must be computable from the published JSON,
    at both levels — the detailed mode offers the same "since year Y" anchors
    the division view does. A missing year = the site fails to render that
    anchor = ship blocker.

    **`years` has no default, deliberately, and must not be given one.** A
    hardcoded `range(2020, 2027)` demands the CURRENT year, and
    `rows_to_yearly_index` drops the current year until its December reading is
    published — so a defaulted call raises on correct data for eleven months
    out of twelve, and starts demanding 2027 of its own accord in January.
    `cli.py` does not hit it because it passes the
    completed-year window explicitly; anyone calling the gate directly did.

    The window is a property of the run, not of this module: the caller knows
    `since_year` and `as_of`, and naming it at the call site is what keeps the
    partial-year exclusion in one place instead of two that can disagree.
    """
    for c in categories:
        missing = [y for y in years if y not in c.index_by_year]
        if missing:
            raise ValidationError(
                f"coverage: {c.cp_code} missing years {missing} (required: {years})"
            )
        for g in getattr(c, "groups", []):
            missing = [y for y in years if y not in g.index_by_year]
            if missing:
                raise ValidationError(
                    f"coverage: {g.cp_code} (group of {c.cp_code}) missing years "
                    f"{missing} (required: {years})"
                )


def validate_headline_coverage(
    total_by_year: dict[int, float],
    total_latest: dict,
    everyday: list[dict],
    years: list[int],
) -> None:
    """Every offered year is there, for the whole basket and for each row beside it.

    `/inflacia/` offers every year between the first and the newest, so a hole
    is a year a reader picks and gets nothing for. The rows also end on the
    all-items index's own month: bread at October beside everything at November
    is two different «now»s in one table.
    """
    series = {"CP00": (total_by_year, total_latest)}
    for row in everyday:
        by_year = {int(y): v for y, v in row["index_by_year"].items()}
        series[row["cp_code"]] = (by_year, row["latest_index"])
    for code, (by_year, latest) in series.items():
        if sorted(by_year) != years:
            missing = [y for y in years if y not in by_year]
            raise ValidationError(
                f"headline coverage: {code} carries {min(by_year, default=None)}.."
                f"{max(by_year, default=None)}, missing {missing} of {years[0]}..{years[-1]}"
            )
        if latest["time"] != total_latest["time"]:
            raise ValidationError(
                f"headline coverage: {code} ends at {latest['time']} and the all-items "
                f"index at {total_latest['time']}"
            )


def validate_every_month(
    series: dict[str, float], since_year: int, ref_period: str, what: str
) -> None:
    """Every month from January of `since_year` to `ref_period` and no other.

    A chart draws a hole as a straight line nobody measured, and a pace worked
    out from a month that is not there falls back to the one before it.
    """
    year, month = divmod(int(ref_period[:4]) * 12 + int(ref_period[5:]) - 1, 12)
    count = (year - since_year) * 12 + month + 1
    months = [f"{since_year + i // 12}-{i % 12 + 1:02d}" for i in range(count)]
    if sorted(series) != months:
        odd = sorted(set(months) ^ set(series))
        raise ValidationError(f"{what}: {months[0]}..{ref_period} is off by {odd}")


def validate_rate_history(
    history: dict[str, float], since_year: int, ref_period: str, rate: float
) -> None:
    """Every month from January of `since_year` to the headline's, ending on it.

    The months come from a call of their own, so they can be read before a
    release the headline is read after: the chart would then stop a month short
    of the figure printed over it.
    """
    validate_every_month(history, since_year, ref_period, "rate history")
    if history[ref_period] != rate:
        raise ValidationError(
            f"rate history: {history[ref_period]}% at {ref_period} and the headline {rate}%, "
            f"two readings of one cell. Eurostat updated between the two calls; run it again."
        )


def validate_reference_month(categories: list, ref_period: str) -> None:
    """Every division AND group carries its rate and its index at `ref_period`.

    The transform takes each code's newest reading, so a code Eurostat has not
    yet filled for the release month arrives at the month before, and the
    payload would print last month's rate under this month's date. Neither a
    band nor the chain identity sees it: the stale rate is a believable rate,
    and no gate before this one reads a group's months at all.
    """
    rows = [(c.cp_code, c) for c in categories]
    rows += [(f"{g.cp_code} (group of {c.cp_code})", g) for c in categories for g in c.groups]
    for code, row in rows:
        months = {"rate": row.ref_period, "index": str(row.latest_index.get("time", ""))}
        stale = {k: v for k, v in months.items() if v != ref_period}
        if stale:
            raise ValidationError(
                f"coverage: {code} is at {stale} but the payload's reference "
                f"month is {ref_period}. Eurostat has not filled that code for the "
                f"release month; publishing would date its older reading as current."
            )


# ---------------------------------------------------------------------------
# Gate 6 — link status
# ---------------------------------------------------------------------------


# One HTTP 500 among 95 answers kept refresh-hicp red for 64 hours from 25
# December 2026. A server failing is no verdict on the URL, so it is asked
# again; a 4xx or the wrong body is one, and is not.
LINK_ATTEMPTS = 3
LINK_RETRY_WAIT = 5.0


def _link_answer(client: httpx.Client, url: str) -> httpx.Response:
    """GET, asked again where the server failed rather than answered."""
    for attempt in range(1, LINK_ATTEMPTS + 1):
        try:
            response = client.get(url)
            if response.status_code >= 500 or response.status_code == 429:
                response.raise_for_status()
            return response
        except httpx.HTTPError:
            if attempt == LINK_ATTEMPTS:
                raise
        time.sleep(LINK_RETRY_WAIT * attempt)
    raise AssertionError("the last attempt neither returned nor raised")


def validate_link_status(
    urls: list[str],
    predicate: Callable[[dict], bool],
    timeout: float = 30.0,
) -> None:
    """Every URL must answer 200 AND its body must satisfy `predicate`.

    NB: Eurostat returns 200 with an error payload on rate-limit / invalid params.
    A naive 200-check would pass that; the predicate forces body inspection.

    A server that fails every attempt raises its own `httpx.HTTPError`: the arm
    publishes nothing, and exits as it does for any publisher that is down.
    """
    with httpx.Client(timeout=timeout, follow_redirects=True) as client:
        for url in urls:
            r = _link_answer(client, url)
            if r.status_code != 200:
                raise ValidationError(f"link: {url} → HTTP {r.status_code}")
            try:
                payload = r.json()
            except Exception as e:
                raise ValidationError(f"link: {url} body is not JSON: {e}") from e
            if not predicate(payload):
                raise ValidationError(
                    f"link: {url} body failed validation predicate "
                    f"(looks like an error payload, not a real Eurostat response)"
                )


# ---------------------------------------------------------------------------
# Gate 7 — the flash marker
# ---------------------------------------------------------------------------


def validate_headline_flash(
    ref_period: str,
    latest_index_time: str,
    flash: bool,
) -> None:
    """`is_flash` must agree with the two months the headline payload carries.

    Eurostat's flash publishes the all-items rate about two weeks before the
    index and the divisions, so on a flash `ref_period` is one month ahead of
    `latest_index.time` and on a full release the two name the same month.
    That equivalence is what makes the marker checkable at all: nothing else in
    the payload records which release it came from, and the flag is written
    from a detection at the top of the run that a future edit could get wrong
    in either direction.

    Both directions cost the reader something, which is why this is an
    equivalence and not a one-sided check. A missing marker renders Eurostat's
    early estimate on the banner in the same voice as a settled figure, and
    that figure moves when the full release lands. A spurious one hangs
    «експресна оценка» on a rate Eurostat has finalised, so a reader who
    checks against the cube finds the two agree and the site hedging anyway —
    which costs more than it saves, because the whole argument for the marker
    is that it appears only when it is true.

    The index ahead of the rate is a third state and it is not a release shape:
    Eurostat publish the rate for a month at or before the index for it, never
    after, so this is a mis-selected series rather than a flash to be marked.
    """
    if not ref_period or not latest_index_time:
        raise ValidationError(
            f"flash marker: the headline needs both months to be checkable — "
            f"ref_period={ref_period!r}, latest_index.time={latest_index_time!r}. "
            f"A payload that names only one cannot say whether its rate is an "
            f"estimate or a settled reading."
        )
    if latest_index_time > ref_period:
        raise ValidationError(
            f"flash marker: the index is at {latest_index_time} but the rate is "
            f"at {ref_period}. Eurostat never publish an index ahead of the "
            f"all-items rate for the same month — one of the two series is the "
            f"wrong extract."
        )
    split = latest_index_time != ref_period
    if flash and not split:
        raise ValidationError(
            f"flash marker: is_flash is set but the index and the rate are both "
            f"at {ref_period}, which is the full release. Publishing would print "
            f"«експресна оценка» over a figure Eurostat has settled."
        )
    if split and not flash:
        raise ValidationError(
            f"flash marker: the rate is at {ref_period} and the index still at "
            f"{latest_index_time}, which is Eurostat's flash, but is_flash is "
            f"not set. Publishing would render an early estimate in the same "
            f"voice as a settled figure."
        )


# ---------------------------------------------------------------------------
# The by-sector wage gate — НСИ, Labour_1.1.2.1
# ---------------------------------------------------------------------------

# A monthly gross wage outside this band is not a sector average, it is a
# mis-parse. The floor sits below the 2019 low (Accommodation and food service
# activities, 365 EUR) with room to spare, and the ceiling far above the 2026
# high (Information and communication, 3176) so a real sector outgrowing the
# band is a decade away. Widening it is not how a tripped gate gets fixed: the
# failure it exists for is a column index landing on an index number, a count of
# employees, or a percentage — all of which fall outside it by orders of
# magnitude, and none of which look wrong on the screen.
SECTOR_WAGE_MIN_EUR: float = 200.0
SECTOR_WAGE_MAX_EUR: float = 20000.0


def validate_sector_salary(sectors: list[dict], ref_period: str) -> None:
    """Gate the by-sector wage payload before it is written.

    The connector's own guards cover the sheet: block bounds, row count, the
    two editions agreeing cell for cell. This gate covers the PAYLOAD, and the
    property it exists for is the one nothing on screen would reveal —
    **`value_eur` is selected from the series, never computed.** §2.1.1 of НСИ's
    licence forbids distributing производни произведения, so a headline this
    pipeline calculated rather than read would be a licence breach that looks
    exactly like a correct number (docs/legal.md §НСИ).
    """
    if not sectors:
        raise ValidationError("sector wages: no activities parsed")

    seen_en: set[str] = set()
    seen_bg: set[str] = set()
    for s in sectors:
        en, bg = s.get("en_name", ""), s.get("bg_name", "")
        if not en or not bg:
            raise ValidationError(
                f"sector wages: an activity is missing a name in one language "
                f"({en!r} / {bg!r}). Both editions are published by НСИ and the "
                f"picker renders a blank line for a missing string, not a fallback."
            )
        if en in seen_en or bg in seen_bg:
            raise ValidationError(
                f"sector wages: duplicate activity name ({en!r} / {bg!r}). Two "
                f"rows resolved to one activity, so one section's wage is missing."
            )
        seen_en.add(en)
        seen_bg.add(bg)

        series = s.get("series_by_period", {})
        if ref_period not in series:
            raise ValidationError(
                f"sector wages: {en!r} has no value at the payload's own ref_period {ref_period}."
            )
        # Selected, not computed. Identity rather than a tolerance, because
        # there is no arithmetic here that could legitimately round.
        if s.get("value_eur") != series[ref_period]:
            raise ValidationError(
                f"sector wages: {en!r} publishes {s.get('value_eur')} at "
                f"{ref_period} but its series carries {series[ref_period]}. The "
                f"headline must BE the published cell, not a figure derived from it."
            )
        for period, value in series.items():
            if not SECTOR_WAGE_MIN_EUR <= value <= SECTOR_WAGE_MAX_EUR:
                raise ValidationError(
                    f"sector wages: {en!r} at {period} is {value} EUR, outside "
                    f"{SECTOR_WAGE_MIN_EUR}-{SECTOR_WAGE_MAX_EUR}. That is not a "
                    f"monthly wage — the parse landed on the wrong column."
                )


def validate_preliminary_years(payload: dict) -> None:
    """Gate the stars of a НСИ wage payload, by area or by sector.

    A star the parse misses prints a figure НСИ may still correct as a settled
    one, and no check on the figures can see it. The years run on from the first
    starred one to the newest: НСИ finish them in order, so a gap is a title this
    did not read.
    """
    name = payload.get("payload_name")
    rows = payload.get("regions") or payload.get("sectors") or []
    held = sorted({period[:4] for row in rows for period in row["series_by_period"]})
    starred = payload.get("preliminary_years")
    if starred is None or list(starred) != held[len(held) - len(starred) :]:
        raise ValidationError(
            f"{name}: НСИ's preliminary years read as {starred}, which are not the last "
            f"of the years in the file, {held}. A star was missed, or read off a title "
            f"that is not a year's."
        )
    if payload.get("is_preliminary") != (payload["ref_period"][:4] in starred):
        raise ValidationError(
            f"{name}: is_preliminary is {payload.get('is_preliminary')} at "
            f"{payload['ref_period']}, and the starred years are {starred}."
        )


# ---------------------------------------------------------------------------
# The regional wage gate — НСИ, Labour_1.1.2.2
# ---------------------------------------------------------------------------

# A monthly gross wage outside this band is not an област average, it is a
# mis-parse. The same band as the by-sector gate, and for the same reason: the
# failure it exists for is a column index landing on an index number, a count of
# employees or a percentage, all of which miss by orders of magnitude. The
# observed range is narrower than the sector one — 968 (Blagoevgrad) to 1915
# (Sofia-city) at 2026-Q1, against 365 to 3176 across sectors — because
# averaging a whole область over every activity in it is what a regional figure
# does. Do not tighten it onto the observed range: the series runs back to 2020,
# when Vidin was at 405.
REGION_WAGE_MIN_EUR: float = 200.0
REGION_WAGE_MAX_EUR: float = 20000.0


def validate_region_salary(regions: list[dict], ref_period: str, expected_codes: list[str]) -> None:
    """Gate the regional wage payload before it is written.

    The connector's own guards cover the sheet: the full set of области present
    and no unknown ones, the two editions agreeing cell for cell, Sofia-city as
    the maximum. This gate covers the PAYLOAD, and the property it exists for is
    the one nothing on screen would reveal — **`value_eur` is selected from the
    series, never computed.** §2.1.1 of НСИ's licence forbids distributing
    производни произведения, so a headline this pipeline calculated rather than
    read would be a licence breach that looks exactly like a correct number
    (docs/legal.md §НСИ).

    `expected_codes` is passed in rather than imported so the gate states what
    it is checking against and a caller cannot get a pass by publishing a table
    that agrees with itself.
    """
    if not regions:
        raise ValidationError("region wages: no области parsed")

    codes = [r.get("code", "") for r in regions]
    if codes != list(expected_codes):
        raise ValidationError(
            f"region wages: the payload carries {len(codes)} области in an order "
            f"or a set that is not `regions.py#REGIONS`. Every consumer of this "
            f"file joins it to `city_price.json` by code, so a code that is "
            f"missing, renamed or duplicated silently unpairs a wage from a price."
        )

    for r in regions:
        code, en, bg = r.get("code", ""), r.get("en_name", ""), r.get("bg_name", "")
        if not en or not bg:
            raise ValidationError(
                f"region wages: {code!r} is missing a name in one language "
                f"({en!r} / {bg!r}). Both editions are published by НСИ and the "
                f"picker renders a blank line for a missing string, not a fallback."
            )
        series = r.get("series_by_period", {})
        if ref_period not in series:
            raise ValidationError(
                f"region wages: {code!r} has no value at the payload's own ref_period {ref_period}."
            )
        # Selected, not computed. Identity rather than a tolerance, because
        # there is no arithmetic here that could legitimately round.
        if r.get("value_eur") != series[ref_period]:
            raise ValidationError(
                f"region wages: {code!r} publishes {r.get('value_eur')} at "
                f"{ref_period} but its series carries {series[ref_period]}. The "
                f"headline must BE the published cell, not a figure derived from it."
            )
        for period, value in series.items():
            if not REGION_WAGE_MIN_EUR <= value <= REGION_WAGE_MAX_EUR:
                raise ValidationError(
                    f"region wages: {code!r} at {period} is {value} EUR, outside "
                    f"{REGION_WAGE_MIN_EUR}-{REGION_WAGE_MAX_EUR}. That is not a "
                    f"monthly wage — the parse landed on the wrong column."
                )


# ---------------------------------------------------------------------------
# The per-city price gate — имот.bg, sredni-ceni
# ---------------------------------------------------------------------------


def validate_city_price(cities: list[dict], covered_codes: list[str]) -> None:
    """Gate the per-city €/m² payload before it is written.

    The connector's own guards cover each page: the sales-URL check, the
    fractional-value refusal, that city's district floor and the drop ceiling.
    This gate covers the PAYLOAD, and every property it holds is one that would
    otherwise ship a figure looking exactly like a correct one.

    `covered_codes` is passed in rather than imported so the gate states what it
    is checking against and a run cannot pass by agreeing with itself. It is the
    same list the payload publishes as `city_pages`, which is what lets the SPA
    tell «имот.bg publish no city here» from «this refresh did not reach that
    city» — two claims that look identical in the data and only one of which may
    be made in имот.bg's name.
    """
    if not cities:
        raise ValidationError("city prices: no city was read")

    known = set(covered_codes)
    seen: set[str] = set()
    for c in cities:
        code = c.get("code", "")
        if code not in known:
            raise ValidationError(
                f"city prices: {code!r} is not one of the {len(known)} cities "
                f"`regions.py` covers. Every consumer joins this file to "
                f"`region_salary.json` by code, so a code with no wage beside it "
                f"renders a price under a place the reader cannot be told the "
                f"wage for."
            )
        if code in seen:
            raise ValidationError(f"city prices: {code!r} appears twice")
        seen.add(code)

        if not c.get("bg_name") or not c.get("en_name"):
            raise ValidationError(
                f"city prices: {code!r} is missing a name in one language. The "
                f"picker renders a blank line for a missing string, not a fallback."
            )

        median = c.get("eur_per_m2_median")
        if not isinstance(median, (int, float)) or not 100 <= median <= 10_000:
            raise ValidationError(
                f"city prices: {code!r} publishes a median of {median} €/m², "
                f"outside the per-district sanity bounds every row that built it "
                f"had to clear. A median outside them cannot have come from rows "
                f"inside them."
            )
        if not (c.get("eur_per_m2_min", 0) <= median <= c.get("eur_per_m2_max", 0)):
            raise ValidationError(
                f"city prices: {code!r} publishes a median of {median} outside "
                f"its own min-max range ({c.get('eur_per_m2_min')}-"
                f"{c.get('eur_per_m2_max')}). The summary is not describing the "
                f"rows it was computed from."
            )

        history = c.get("historical") or []
        years = [row.get("year") for row in history]
        if years != sorted(years):
            raise ValidationError(f"city prices: {code!r} publishes its years out of order")
        if len(set(years)) != len(years):
            raise ValidationError(f"city prices: {code!r} publishes a year twice")
        # **The run has to be unbroken, and this is where that is checked rather
        # than assumed.** The whole reason a baseline is chosen per city is that
        # имот.bg's coverage of it grew over two decades; a gap in the published
        # years means two coverage eras are being compared as one series, and
        # the percentage over them would read as a price move.
        if years and years != list(range(years[0], years[-1] + 1)):
            raise ValidationError(
                f"city prices: {code!r} has a gap in its published years "
                f"({years[0]}..{years[-1]}). The since-baseline percentage spans "
                f"the whole range, so a gap makes it a comparison across two "
                f"different samples."
            )
        if history:
            # December's prices filed under January's year read as twelve
            # months in which nothing moved, in every city at once.
            snapshot = c.get("snapshot_date")
            if snapshot and int(snapshot[-4:]) != years[-1]:
                raise ValidationError(
                    f"city prices: {code!r} files имот.bg's snapshot of {snapshot} "
                    f"under {years[-1]}, so its newest year is another year's prices."
                )
            if c.get("baseline_year") != years[0]:
                raise ValidationError(
                    f"city prices: {code!r} names {c.get('baseline_year')} as its "
                    f"baseline but its oldest published year is {years[0]}."
                )
            if history[0].get("since_baseline_median_pct") != 0.0:
                raise ValidationError(
                    f"city prices: {code!r} publishes a non-zero change at its own "
                    f"baseline year, so the series is measured from somewhere else."
                )
            if c.get("since_baseline_median_pct") != history[-1].get("since_baseline_median_pct"):
                raise ValidationError(
                    f"city prices: {code!r} headlines a since-baseline change that "
                    f"is not its newest published year's. The headline and the "
                    f"chart would disagree, and only one of them can be right."
                )
            # And the level the percentage was measured from. The check above
            # holds the two PERCENTAGES together, so a headline median that
            # drifted from the newest year's while both figures stayed inside
            # this city's own min-max passes everything else here: the €/m² the
            # home block prices a flat with is one number and the series the
            # chart draws ends at another, with the change between them still
            # reading as correct because it was computed from the second.
            if median != history[-1].get("eur_per_m2_median"):
                raise ValidationError(
                    f"city prices: {code!r} headlines {median} €/m² but its newest "
                    f"published year ({years[-1]}) carries "
                    f"{history[-1].get('eur_per_m2_median')}. These are the same "
                    f"reading, so the headline must BE that cell — the change "
                    f"beside it was measured from the series, not from the headline."
                )


# ---------------------------------------------------------------------------
# The property market gates — Eurostat, prc_hpi_*
# ---------------------------------------------------------------------------

# What an average Bulgarian dwelling transaction can plausibly be, in euro.
#
# **Measured on the real series before it was written, which is the only way a
# band means anything.** From 2017 to 2026-Q1 it ran from about €30,000 to
# about €83,000, so the floor is a third of the low and the ceiling six times
# the high. That is deliberately loose: this gate is not watching the market,
# it is watching for a unit error. Dividing euro by nothing, reading the count
# cube as the value cube, or picking up a value in the hundreds of millions
# without its denominator all land orders of magnitude outside it, and every
# one of those looks like an ordinary number on screen.
#
# Tightening it around the current level would make it fail on a genuine market
# move, which is the failure that teaches people to widen tolerances.
AVG_DEAL_MIN_EUR: float = 10_000.0
AVG_DEAL_MAX_EUR: float = 500_000.0


def validate_house_market(payload: dict) -> None:
    """Gate `house_market.json` before it is written.

    Three properties, and the first is the one that would be invisible on the
    page: **the derived average has to be the published value divided by the
    published count, at the same quarter**. The payload carries all three
    numbers, so a reader can check it — and so can this. An average assembled
    from a different quarter's denominator is arithmetically fine, internally
    consistent, and wrong in a way no band would catch.
    """
    deals = payload.get("deals", {}).get("series_by_period", {})
    values = payload.get("value", {}).get("series_by_period", {})
    avg = payload.get("avg_deal_eur", {}).get("series_by_period", {})
    if not deals or not values or not avg:
        raise ValidationError(
            "house market: the payload is missing one of deals, value or "
            "avg_deal_eur. Each of the three is what makes the other two "
            "checkable by a reader."
        )

    for period, row in sorted(avg.items()):
        for field, derived in row.items():
            n = deals.get(period, {}).get(field)
            v = values.get(period, {}).get(field)
            if not n or v is None:
                raise ValidationError(
                    f"house market: avg_deal_eur has {field} at {period} but the "
                    f"published count or value for that quarter does not. The "
                    f"average would be the only figure of the three a reader "
                    f"could not check."
                )
            # Identity, not a tolerance: the payload rounds the quotient to two
            # decimals and nothing else happens to it, so anything further out
            # is a different denominator rather than a rounding difference.
            if abs(derived - v / n) > 0.01:
                raise ValidationError(
                    f"house market: avg_deal_eur[{period}][{field}] is {derived}, "
                    f"but the published value {v} over the published count {n} is "
                    f"{v / n:.2f}. The disclosed derivation does not reproduce."
                )
            if not AVG_DEAL_MIN_EUR <= derived <= AVG_DEAL_MAX_EUR:
                raise ValidationError(
                    f"house market: avg_deal_eur[{period}][{field}] is {derived:,.0f} "
                    f"EUR, outside the {AVG_DEAL_MIN_EUR:,.0f}–{AVG_DEAL_MAX_EUR:,.0f} "
                    f"band. That band is three times wider than the observed "
                    f"series at each end, so a figure outside it is a unit error "
                    f"rather than a market move — find which cube was read wrong."
                )

    # New builds cost more than existing dwellings per transaction, every
    # quarter of the published series, and by a wide margin. This is not a
    # market opinion: it is the arithmetic check that the two purchase codes
    # have not been swapped, which is otherwise a silent relabelling — both
    # series stay plausible and every figure on the page moves.
    for period, row in sorted(avg.items()):
        new, existing = row.get("new"), row.get("existing")
        if new is not None and existing is not None and new <= existing:
            raise ValidationError(
                f"house market: at {period} the average NEW dwelling deal "
                f"({new:,.0f}) is not above the average EXISTING one "
                f"({existing:,.0f}). DW_NEW and DW_EXST differ by one letter and "
                f"swapping them keeps both series plausible — check the codes "
                f"before assuming the market did this."
            )

    # `latest` is the block's headline, and it is the series' own cell at
    # `ref_period`. The loop above walks every quarter against the two cubes it
    # came from and never opens `latest`, so a headline that stopped being the
    # cell it names is the one figure in this file with no check on it — dated
    # by a `ref_period` that goes on naming the quarter it no longer carries.
    #
    # **A refresh cannot break this and that is not a reason to leave it
    # unstated.** `transform.py` hands `latest` the same dict object as the
    # newest series entry, so the two agree by identity until they are
    # serialised; the published file carries them as two independent objects,
    # and from there on it is an ordinary duplicated figure that an edit can
    # move one of. `test_published_contracts.py` runs this gate over the
    # committed payload, which is where the identity stops holding for free.
    ref_period = payload.get("ref_period")
    latest = payload.get("avg_deal_eur", {}).get("latest", {})
    at_ref = avg.get(ref_period, {})
    for field, headline in sorted(latest.items()):
        if field not in at_ref:
            raise ValidationError(
                f"house market: avg_deal_eur.latest carries {field!r} but the "
                f"series has no {field!r} at the payload's own ref_period "
                f"{ref_period!r}."
            )
        if headline != at_ref[field]:
            raise ValidationError(
                f"house market: avg_deal_eur.latest[{field}] is {headline} but the "
                f"series carries {at_ref[field]} at {ref_period}. The headline must "
                f"BE the cell the payload dates, not a figure beside it."
            )

    rates = payload.get("price_index", {}).get("annual_rate_pct", {})
    if not rates:
        raise ValidationError(
            "house market: no annual rate of change. It is Eurostat's own "
            "published figure and the one the НСИ cross-check reconciles against."
        )

    _validate_index_base(payload)
    _validate_status_flags(payload)
    _validate_eu_comparison(payload)
    _validate_construction(payload)


# A member whose newest quarter is further behind the newest in the block than
# this has stopped publishing rather than lagged: the latest release found every
# member at the same quarter, and a year is four releases late.
EU_LAG_QUARTERS_MAX = 4


def _quarter_number(period: str) -> int:
    year, quarter = period.split("-Q")
    return int(year) * 4 + int(quarter) - 1


def _validate_eu_comparison(payload: dict) -> None:
    """Every country is present, on the named base, and Bulgaria is the page's own series.

    The ranking a page reads off these blocks has no figure of ours in it, so
    what can go wrong is the slice: a member missing, a country on another base
    or purchase type, or the cross-section of rates from a different quarter.
    Each is a plausible table with one row wrong in it.
    """
    expected = [
        g for g in (*HOUSE_EU_AGGREGATES, *EU_MEMBER_STATES) if g not in HOUSE_EU_NOT_PUBLISHED
    ]
    pairs = (("price_index_eu", "price_index"), ("price_index_real_eu", "price_index_real"))
    for key, own_key in pairs:
        block = payload.get(key) or {}
        series = block.get("series_by_geo") or {}
        missing = [g for g in expected if not series.get(g)]
        if missing:
            raise ValidationError(
                f"house market: {key} has no series for {', '.join(missing)}. A ranking "
                f"over the rest would read as complete."
            )
        base = block.get("base_year")
        newest = max(max(s) for s in series.values())
        for geo, points in series.items():
            quarters = [points.get(f"{base}-Q{q}") for q in range(1, 5)]
            if None in quarters or min(points) != f"{base}-Q1":
                raise ValidationError(
                    f"house market: {key}[{geo}] does not start at {base}-Q1 with all "
                    f"four quarters of its base year, which every member's series covers."
                )
            mean = sum(quarters) / 4  # type: ignore[arg-type]
            if abs(mean - 100) > 0.05:
                raise ValidationError(
                    f"house market: {key}[{geo}] averages {mean:.2f} across {base}, not "
                    f"100. One country on another base ranks against the rest by the "
                    f"whole rebasing factor."
                )
            lag = _quarter_number(newest) - _quarter_number(max(points))
            if lag > EU_LAG_QUARTERS_MAX:
                raise ValidationError(
                    f"house market: {key}[{geo}] ends at {max(points)}, {lag} quarters "
                    f"behind {newest}. That is a member that stopped publishing, and a "
                    f"ranking would compare its old figure with everyone's new one."
                )
            validate_status_flags(
                points, (block.get("status_by_geo") or {}).get(geo), f"house market: {key}[{geo}]"
            )

        # Bulgaria's row is the page's own index, cell for cell. A different
        # purchase type or unit for every country passes every check above.
        own = payload.get(own_key, {}).get("series_by_period", {})
        for period, value in series["BG"].items():
            mine = own.get(period)
            mine = mine.get("total") if isinstance(mine, dict) else mine
            if mine != value:
                raise ValidationError(
                    f"house market: {key}[BG][{period}] is {value} but {own_key} carries "
                    f"{mine}. The comparison has to rank the series the page draws."
                )

    block = payload["price_index_eu"]
    rates = block.get("annual_rate_pct") or {}
    rate_period = block.get("rate_ref_period")
    nominal = block["series_by_geo"]
    if rate_period != max(nominal["BG"]):
        raise ValidationError(
            f"house market: the EU rates are at {rate_period} but Bulgaria's index ends "
            f"at {max(nominal['BG'])}. A 1-year rank read at another quarter than the "
            f"index beside it compares two releases."
        )
    unrated = [g for g, points in nominal.items() if rate_period in points and g not in rates]
    if unrated:
        raise ValidationError(
            f"house market: {', '.join(unrated)} carry an index at {rate_period} and no "
            f"annual rate there, so the 1-year ranking would be short by them."
        )
    bg_rate = payload["price_index"]["annual_rate_pct"].get(rate_period, {}).get("total")
    if bg_rate is not None and rates.get("BG") != bg_rate:
        raise ValidationError(
            f"house market: Bulgaria's rate in the EU cross-section is {rates.get('BG')}, "
            f"its own block says {bg_rate} at {rate_period}."
        )
    validate_status_flags(rates, block.get("rate_status"), "house market: EU annual rates")


# Bulgaria's permits and costs reach Eurostat about eleven weeks after the
# quarter closes, so a payload normally carries the quarter two before the one
# it is dated in. Four is two missed releases: a series that stopped.
CONSTRUCTION_LAG_QUARTERS_MAX = 4
# The annual count lands with the fourth quarter, a year or two behind.
CONSTRUCTION_LAG_YEARS_MAX = 2
# Every construction figure is printed to one decimal, so each is this far at
# most from the unrounded figure Eurostat computed the others from.
HALF_STEP = 0.05


def _ratio_bound(a: float, b: float) -> float:
    """The furthest 100·a/b can sit from the unrounded ratio, a and b each printed to one decimal."""
    return 100 * max(
        (a + HALF_STEP) / (b - HALF_STEP) - a / b, a / b - (a - HALF_STEP) / (b + HALF_STEP)
    )


def _validate_construction(payload: dict) -> None:
    """Permits and costs are each one series, published four ways that must agree.

    Eurostat print the quarterly index, its rate on a year earlier, the annual
    index and the annual count, each to one decimal and each from the same
    unrounded series. Held to each other within those roundings, a slice taken
    on another building type, another adjustment or another base breaks at
    least one identity while every number in it still looks like a permit count.
    """
    as_of = date.fromisoformat(payload["as_of"])
    for key in ("building_permits", "construction_cost"):
        block = payload.get(key) or {}
        series = block.get("series_by_period") or {}
        rates = block.get("annual_rate_pct") or {}
        if not series or block.get("base_year") != CONSTRUCTION_BASE_YEAR:
            raise ValidationError(f"house market: {key} carries no series on the 2021 base")
        if block.get("ref_period") != max(series):
            raise ValidationError(
                f"house market: {key} is dated {block.get('ref_period')} but its series "
                f"ends at {max(series)}."
            )
        lag = as_of.year * 4 + (as_of.month - 1) // 3 - _quarter_number(max(series))
        if lag > CONSTRUCTION_LAG_QUARTERS_MAX:
            raise ValidationError(
                f"house market: {key} ends at {max(series)}, {lag} quarters before the "
                f"payload's own date. Bulgaria stopped reporting, or the query cut it short."
            )
        base = [series.get(f"{CONSTRUCTION_BASE_YEAR}-Q{q}") for q in range(1, 5)]
        if None in base or abs(sum(base) / 4 - 100) > HALF_STEP:  # type: ignore[arg-type]
            raise ValidationError(
                f"house market: {key} does not average 100 across "
                f"{CONSTRUCTION_BASE_YEAR}. It is on another base than the one it names."
            )
        # The rate is Eurostat's own, so it reproduces from the index a year
        # apart or the two are different series: SCA instead of NSA, or
        # another building type, both of which answer 200 to the same query.
        for period, level in sorted(series.items()):
            year, quarter = period.split("-Q")
            earlier = series.get(f"{int(year) - 1}-Q{quarter}")
            if earlier is None:
                continue
            if period not in rates:
                raise ValidationError(
                    f"house market: {key} has the index at {period} and a year before "
                    f"it, and no annual rate there."
                )
            computed = 100 * (level / earlier - 1)
            if abs(computed - rates[period]) > _ratio_bound(level, earlier) + HALF_STEP + 1e-9:
                raise ValidationError(
                    f"house market: {key} publishes {rates[period]}% at {period}, but its "
                    f"own index gives {computed:.2f}%. The rate is of another series."
                )
        orphans = sorted(set(rates) - set(series))
        if orphans:
            raise ValidationError(
                f"house market: {key} has annual rates at {orphans[:3]} with no index there."
            )
        validate_status_flags(series, block.get("status_by_period"), f"house market: {key}")
        validate_status_flags(
            rates, block.get("rate_status_by_period"), f"house market: {key} rates"
        )

    permits = payload["building_permits"]["series_by_period"]
    annual = payload["building_permits"].get("annual") or {}
    counts = annual.get("dwellings_thousands_by_year") or {}
    index = annual.get("index_by_year") or {}
    base = str(CONSTRUCTION_BASE_YEAR)
    if not counts or base not in counts or base not in index:
        raise ValidationError(
            f"house market: the annual permit count does not reach {base}, the year "
            f"both indices are a share of."
        )
    if annual.get("ref_period") != max(counts):
        raise ValidationError(
            f"house market: the annual permits are dated {annual.get('ref_period')} but "
            f"the count ends at {max(counts)}."
        )
    if as_of.year - int(max(counts)) > CONSTRUCTION_LAG_YEARS_MAX:
        raise ValidationError(
            f"house market: the newest annual permit count is {max(counts)}, more than "
            f"{CONSTRUCTION_LAG_YEARS_MAX} years before the payload's own date."
        )
    # The count is the level the annual index is a ratio of, and the annual
    # index is the mean of the quarters. Together they tie the number a reader
    # sees, thousands of dwellings, to the quarterly series dated beside it.
    for year, count in sorted(counts.items()):
        if year not in index:
            raise ValidationError(f"house market: {year}'s permit count has no index beside it")
        computed = 100 * count / counts[base]
        if abs(computed - index[year]) > _ratio_bound(count, counts[base]) + HALF_STEP + 1e-9:
            raise ValidationError(
                f"house market: {count} thousand permits in {year} is {computed:.2f} on "
                f"the {base} base, but the annual index says {index[year]}. The count is "
                f"of another building type than the index."
            )
    for year, level in sorted(index.items()):
        quarters = [permits.get(f"{year}-Q{q}") for q in range(1, 5)]
        if None in quarters:
            continue
        mean = sum(quarters) / 4  # type: ignore[arg-type]
        if abs(mean - level) > 2 * HALF_STEP + 1e-9:
            raise ValidationError(
                f"house market: the quarterly permit index averages {mean:.2f} across "
                f"{year} and the annual one says {level}. They are two slices of the cube."
            )
    validate_status_flags(counts, annual.get("status_by_year"), "house market: annual permits")


# Eurostat's own flag letters, and the combinations they publish them in. A
# letter outside this set is a vocabulary we have not read, and rendering it as
# a footnote nobody can look up is worse than failing here.
STATUS_FLAGS: frozenset[str] = frozenset({"e", "b", "p", "d", "u", "n", "c", "f", "s", "z"})


def _validate_index_base(payload: dict) -> None:
    """Both indices average 100 across the base year they name.

    **The identity that catches a wrong unit**, which is otherwise invisible:
    `I15_Q` and `I25_Q` are the same series on two bases, both return 200, and
    both draw a plausible line — one of them just puts today at 109 instead of
    273. The base year is definitional, so its four quarters average to 100 by
    construction and anything else means the cube we read is not the cube we
    named.

    It also holds the deflated series to the SAME base as the nominal one, which
    is what lets the page draw them on one axis without rescaling anything.
    """
    for key in ("price_index", "price_index_real"):
        block = payload.get(key, {})
        series = block.get("series_by_period", {})
        base = block.get("base_year")
        if not series or not base:
            raise ValidationError(f"house market: {key} carries no series or no base year")
        quarters = [
            v.get("total") if isinstance(v, dict) else v
            for p, v in series.items()
            if p.startswith(f"{base}-Q")
        ]
        quarters = [q for q in quarters if q is not None]
        if len(quarters) != 4:
            raise ValidationError(
                f"house market: {key} carries {len(quarters)} quarters of its own base "
                f"year {base}, not four. The base year is what 100 means here."
            )
        mean = sum(quarters) / 4
        if abs(mean - 100) > 0.05:
            raise ValidationError(
                f"house market: {key} averages {mean:.2f} across {base}, not 100. "
                f"It is on a different base than the one it names — I15_Q and I25_Q "
                f"both answer 200 and both draw a plausible line."
            )

    # The two indices are the same statistic deflated and not, so they cover the
    # same quarters. A gap means one of them was filtered differently.
    nominal = set(payload["price_index"]["series_by_period"])
    real = set(payload["price_index_real"]["series_by_period"])
    if not real <= nominal:
        raise ValidationError(
            f"house market: the deflated index carries {len(real - nominal)} quarters the "
            f"nominal one does not ({sorted(real - nominal)[:3]}). They are one series "
            f"published twice; a quarter in one and not the other is a wrong slice."
        )


def validate_status_flags(series: dict, status: dict | None, what: str) -> None:
    """Every published flag is a letter Eurostat actually use, at a real period.

    The flags exist so the page can decline to draw an unbroken line across a
    break the publisher declared. A flag at a period the series does not carry
    would mark nothing; a letter outside Eurostat's own vocabulary would render
    as a footnote a reader cannot look up.

    Takes the two maps rather than a payload, because the two shapes that reach
    it are `{period: letter}` and `{period: {field: letter}}` and neither one is
    a payload's whole shape. One implementation for both: a second copy is a
    second place the vocabulary can fall behind Eurostat's.
    """
    for period, flags in (status or {}).items():
        if period not in series:
            raise ValidationError(f"{what} flags {period}, which its own series does not carry.")
        entries = flags.items() if isinstance(flags, dict) else [(None, flags)]
        for field, letter in entries:
            if not set(str(letter)) <= STATUS_FLAGS:
                at = f"{period}/{field}" if field else period
                raise ValidationError(
                    f"{what} flags {at} as {letter!r}, which is not one of Eurostat's "
                    f"own letters ({''.join(sorted(STATUS_FLAGS))}). A marker a reader "
                    f"cannot look up is worse than none."
                )


# Holes a publisher documents in a series we publish as a curve, keyed
# "<payload>.<path> <last before>→<first after>", each valued with that
# publisher's own reason and where they give it. None exists: every curve in
# data/published/ ran unbroken when this gate was written.
DOCUMENTED_GAPS: dict[str, str] = {}

_PERIOD = re.compile(r"^(\d{4})(?:-(\d{2})|-Q([1-4]))?$")


def _next_period(period: str) -> str:
    """The period after a "YYYY", "YYYY-MM" or "YYYY-Qn"."""
    year, month, quarter = _PERIOD.match(period).groups()  # type: ignore[union-attr]
    if month:
        return f"{int(year) + int(month) // 12}-{int(month) % 12 + 1:02d}"
    if quarter:
        return f"{int(year) + int(quarter) // 4}-Q{int(quarter) % 4 + 1}"
    return str(int(year) + 1)


def validate_curves_contiguous(
    payload: dict, what: str, documented: dict[str, str] = DOCUMENTED_GAPS
) -> None:
    """Every period-keyed map of figures a payload publishes runs without a hole.

    A chart joins the two readings either side of a missing month with one
    straight segment, so the hole draws as a trend nobody measured. Found by
    shape rather than by key name, so a curve added later is held to it; a map
    of letters, the status flags, is sparse by design and is not a curve.
    """

    def walk(node: object, path: str) -> None:
        if isinstance(node, list):
            for i, item in enumerate(node):
                walk(item, f"{path}[{i}]")
            return
        if not isinstance(node, dict):
            return
        figures = all(
            v is None or (isinstance(v, int | float) and not isinstance(v, bool))
            for v in node.values()
        )
        if len(node) > 1 and figures and all(_PERIOD.match(str(k)) for k in node):
            periods = sorted(str(k) for k in node)
            for earlier, later in itertools.pairwise(periods):
                gap = f"{what}.{path} {earlier}→{later}"
                if _next_period(earlier) != later and gap not in documented:
                    raise ValidationError(
                        f"{gap}: the curve skips from {earlier} to {later}. Drawn, the "
                        f"hole is a straight line nobody measured; a gap the publisher "
                        f"documents goes in DOCUMENTED_GAPS with their reason."
                    )
            return
        for key, value in node.items():
            walk(value, f"{path}.{key}" if path else str(key))

    walk(payload, "")


# No publisher behind data/published/ stores a figure past four decimals, so a
# float still carrying digits at six is binary noise: БНБ's 1946.592 read back
# as 1946.5919999999999, or a per-thousand weight divided by ten.
NOISE_DECIMALS = 6


def validate_no_float_noise(payload: object, what: str) -> None:
    """Refuse a figure that is not at the precision its publisher prints.

    The arms round each series at intake; this holds what is about to be
    written, so arithmetic after the rounding cannot reintroduce the noise.
    """

    def walk(node: object, path: str) -> None:
        if isinstance(node, float) and node != round(node, NOISE_DECIMALS):
            raise ValidationError(
                f"{what}.{path} is {node!r}, a figure no publisher printed. "
                f"Round the series to its publisher's precision before it is published."
            )
        if isinstance(node, dict):
            for key, value in node.items():
                walk(value, f"{path}.{key}" if path else str(key))
        elif isinstance(node, list):
            for i, value in enumerate(node):
                walk(value, f"{path}[{i}]")

    walk(payload, "")


def _validate_status_flags(payload: dict) -> None:
    """The house market's two indices, through the shared flag check."""
    for key in ("price_index", "price_index_real"):
        block = payload.get(key, {})
        validate_status_flags(
            block.get("series_by_period", {}), block.get("status_by_period"), f"house market: {key}"
        )


def validate_house_market_structure(payload: dict) -> None:
    """Gate `house_market_structure.json` before it is written.

    Every figure here is a published cell, so there is no derivation to
    reproduce. What there is instead is a set of identities each cube asserts
    about itself — the tenure split is one population and the census counts are
    one stock — and a cube sliced on the wrong dimension breaks them while every
    individual number still looks like a percentage.
    """
    tenure = payload.get("tenure", {})
    own, rent = tenure.get("owner_pct"), tenure.get("rent_pct")
    total = tenure.get("total_pct")
    if own is None or rent is None or total is None:
        raise ValidationError("housing structure: the tenure split is incomplete")
    # EU-SILC publishes each share to one decimal, so the two halves of a split
    # population can miss 100 by a rounding step. 0.2 pp allows that and
    # nothing more — a slice taken over the wrong household composition misses
    # by whole points.
    if abs(own + rent - total) > 0.2:
        raise ValidationError(
            f"housing structure: owners ({own}) plus renters ({rent}) is "
            f"{own + rent}, not the published total {total}. These are one "
            f"population split two ways, so a gap means the slice is not the "
            f"whole population — check hhcomp and rskpovth."
        )
    if tenure.get("owner_with_mortgage_pct", 0) > own:
        raise ValidationError(
            "housing structure: more owners carry a mortgage than there are "
            "owners. OWN_L is a subset of OWN."
        )

    census = payload.get("census_dwellings", {})
    total_dw = census.get("total")
    occupied, unoccupied = census.get("occupied"), census.get("unoccupied")
    if not total_dw or occupied is None or unoccupied is None:
        raise ValidationError("housing structure: the census dwelling counts are incomplete")
    # The census also carries an "unknown occupancy" bucket, so occupied plus
    # unoccupied is at most the total rather than exactly it.
    if occupied + unoccupied > total_dw:
        raise ValidationError(
            f"housing structure: occupied ({occupied:,.0f}) plus unoccupied "
            f"({unoccupied:,.0f}) exceeds the total dwelling stock "
            f"({total_dw:,.0f}). They are subsets of it."
        )

    _validate_price_to_income(payload)
    for key in ("overcrowding", "with_parents"):
        _validate_eu_share(payload, key)
    _validate_population(payload)


# The three broad groups `demo_r_pjanaggr3` splits a population into.
POPULATION_GROUPS = ("Y_LT15", "Y15-64", "Y_GE65")


def _validate_population(payload: dict) -> None:
    """Every област once, its age groups adding to its total, the 28 to the country.

    Counts are whole people, so both sums are exact. A wrong `sex` or `unit`
    answers 200 with plausible counts and survives neither; a region dropped
    or filed twice breaks the second. Two codes swapped survive both, which is
    why the fetch checks every code's label.
    """
    block = payload.get("population") or {}
    regions = block.get("series_by_region") or {}
    expected = {code: nuts for code, (nuts, _) in NUTS3_BY_REGION.items()}
    if set(regions) != set(expected) or block.get("nuts3_by_region") != expected:
        raise ValidationError(
            f"population: the области are not regions.py's 28 under their NUTS codes "
            f"(missing {sorted(set(expected) - set(regions))}, "
            f"extra {sorted(set(regions) - set(expected))})."
        )
    national = block.get("national") or {}
    years = sorted(national.get("TOTAL") or {})
    if not years or int(years[-1]) - int(years[0]) + 1 != len(years):
        raise ValidationError(f"population: Bulgaria's years are not one unbroken run: {years}")
    status = {"Bulgaria": block.get("national_status"), **(block.get("status_by_region") or {})}
    for name, by_age in {"Bulgaria": national, **regions}.items():
        if sorted(by_age) != sorted(("TOTAL", *POPULATION_GROUPS)):
            raise ValidationError(
                f"population: {name} carries {sorted(by_age)}, not the total and three groups"
            )
        for age, points in by_age.items():
            if sorted(points) != years:
                raise ValidationError(f"population: {name} {age} covers other years than Bulgaria")
            if not all(isinstance(v, int) and v > 0 for v in points.values()):
                raise ValidationError(
                    f"population: {name} {age} has a count that is not a positive whole number"
                )
            validate_status_flags(
                points, (status.get(name) or {}).get(age), f"population {name} {age}"
            )
        for year in years:
            parts = sum(by_age[age][year] for age in POPULATION_GROUPS)
            if parts != by_age["TOTAL"][year]:
                raise ValidationError(
                    f"population: {name}'s three age groups add to {parts:,} in {year}, "
                    f"not its total of {by_age['TOTAL'][year]:,}."
                )
    for age in ("TOTAL", *POPULATION_GROUPS):
        for year in years:
            summed = sum(by_age[age][year] for by_age in regions.values())
            if summed != national[age][year]:
                raise ValidationError(
                    f"population: the 28 области add to {summed:,} ({age}, {year}), "
                    f"not Bulgaria's {national[age][year]:,}. One is missing, doubled "
                    f"or from another slice."
                )
    if block.get("ref_period") != years[-1]:
        raise ValidationError(
            f"population is dated {block.get('ref_period')} but its series ends at {years[-1]}"
        )
    if date.fromisoformat(payload["as_of"]).year - int(years[-1]) > ANNUAL_AGE_YEARS_MAX:
        raise ValidationError(
            f"population: the newest 1 January is {years[-1]}, more than "
            f"{ANNUAL_AGE_YEARS_MAX} years before the payload's own date."
        )
    if ahead := block.get("first_estimate"):
        _validate_first_estimate(ahead, years[-1], national["TOTAL"][years[-1]])


# The widest year in the regions' cube is 2002's, 3.4%, and it holds a census.
POPULATION_STEP_MAX = 0.05


def _validate_first_estimate(ahead: dict, last_year: str, last_total: int) -> None:
    """The years follow the regions' own without a gap, and are the same quantity.

    `demo_gind` holds births, deaths and mid-year averages under one dimension.
    The first two are a hundredth of the population and the step catches them;
    the average is not, which is why the fetch checks the label.
    """
    points = ahead.get("series_by_period") or {}
    years = sorted(points)
    if [int(y) for y in years] != [int(last_year) + i + 1 for i in range(len(years))] or not years:
        raise ValidationError(
            f"population: the country's first estimates are for {years}, which does not "
            f"follow {last_year}"
        )
    if ahead.get("ref_period") != years[-1]:
        raise ValidationError(
            f"population: the first estimate is dated {ahead.get('ref_period')}, not {years[-1]}"
        )
    validate_status_flags(points, ahead.get("status_by_period"), "population first estimate")
    before = last_total
    for year in years:
        total = points[year]
        if not isinstance(total, int) or abs(total / before - 1) > POPULATION_STEP_MAX:
            raise ValidationError(
                f"population: the first estimate for {year} is {total}, against {before:,} "
                f"a year earlier. Another indicator, or not a whole number of people."
            )
        before = total


# EU-SILC prints every share to one decimal, so a headline and either half of
# its population are each this far at most from the figures they round.
TENTH = 0.05


def _validate_eu_share(payload: dict, key: str) -> None:
    """Every member present, current, a share, and Bulgaria's between its halves.

    A headline is the average of the two halves of its population, so it lies
    between them; `rskpovth=A_60` or `sex=M` in its place is a plausible share
    on its own, and the halves are the only thing that sees the swap.
    """
    block = payload.get(key) or {}
    series = block.get("series_by_geo") or {}
    missing = [g for g in (*HOUSE_EU_AGGREGATES, *EU_MEMBER_STATES) if not series.get(g)]
    if missing:
        raise ValidationError(f"housing structure: {key} has no series for {', '.join(missing)}")
    newest = max(max(points) for points in series.values())
    for geo, points in series.items():
        if not all(0 <= v <= 100 for v in points.values()):
            raise ValidationError(f"housing structure: {key}[{geo}] has a share outside 0-100")
        if int(newest) - int(max(points)) > EU_ANNUAL_LAG_YEARS_MAX:
            raise ValidationError(
                f"housing structure: {key}[{geo}] ends at {max(points)}, behind {newest}. "
                f"A cross-section would set its old year against everyone's new one."
            )
        validate_status_flags(points, (block.get("status_by_geo") or {}).get(geo), f"{key}[{geo}]")

    bg = series["BG"]
    if block.get("ref_period") != max(bg):
        raise ValidationError(
            f"housing structure: {key} is dated {block.get('ref_period')} but Bulgaria's "
            f"series ends at {max(bg)}."
        )
    as_of = date.fromisoformat(payload["as_of"])
    if as_of.year - int(max(bg)) > ANNUAL_AGE_YEARS_MAX:
        raise ValidationError(
            f"housing structure: {key}'s newest year is {max(bg)}, more than "
            f"{ANNUAL_AGE_YEARS_MAX} years before the payload's own date."
        )
    halves = list((block.get("bg_halves") or {}).values())
    if len(halves) != 2:
        raise ValidationError(f"housing structure: {key} carries {len(halves)} halves, not two")
    for code, points in block["bg_halves"].items():
        validate_status_flags(
            points, (block.get("bg_halves_status") or {}).get(code), f"{key}[BG {code}]"
        )
    for year, value in sorted(bg.items()):
        low, high = sorted(h.get(year, float("nan")) for h in halves)
        if not low - 2 * TENTH - 1e-9 <= value <= high + 2 * TENTH + 1e-9:
            raise ValidationError(
                f"housing structure: Bulgaria's {key} is {value} in {year}, outside its two "
                f"halves ({low}, {high}). The headline is their average, so this is "
                f"another slice of the cube in its place."
            )


# A member whose newest year is further behind the newest in its block than
# this has stopped reporting: every member reached 2025 in the 2026 editions of
# tipsho60, ilc_lvho05a and ilc_lvps08.
EU_ANNUAL_LAG_YEARS_MAX = 1
# Each annual edition carries the year before it lands (tipsho60's on
# 2026-11-03, EU-SILC's in June), so a payload holds the year before its own,
# or two before it until the edition is out.
ANNUAL_AGE_YEARS_MAX = 2
# Both units are printed to two decimals.
HUNDREDTH = 0.005


def _validate_price_to_income(payload: dict) -> None:
    """Every member against its own long-run average, which is what 100 means.

    The average is over the years the cube publishes, so each country's
    published ratios averaging 100, within the rounding of the figures
    averaged, is the cube's definition; a window cut short, a unit swapped for
    the 2025 index, or a country's series spliced from another edition each
    misses it by whole points. Bulgaria's fixed-base index holds the same
    years to the same series.
    """
    block = payload.get("price_to_income") or {}
    series = block.get("series_by_geo") or {}
    missing = [g for g in (*HOUSE_EU_AGGREGATES, *EU_MEMBER_STATES) if not series.get(g)]
    if missing:
        raise ValidationError(
            f"housing structure: price_to_income has no series for {', '.join(missing)}. "
            f"tipsho60 carries every member, Greece included."
        )
    newest = max(max(points) for points in series.values())
    for geo, points in series.items():
        mean = sum(points.values()) / len(points)
        if abs(mean - 100) > HUNDREDTH + 1e-9:
            raise ValidationError(
                f"housing structure: price_to_income[{geo}] averages {mean:.3f} over the "
                f"{len(points)} years it carries, not 100. The ratio is defined against "
                f"that average, so a year is missing or the unit is not the ratio."
            )
        if int(newest) - int(max(points)) > EU_ANNUAL_LAG_YEARS_MAX:
            raise ValidationError(
                f"housing structure: price_to_income[{geo}] ends at {max(points)}, behind "
                f"{newest}. A cross-section would set its old year against everyone's new one."
            )
        validate_status_flags(
            points, (block.get("status_by_geo") or {}).get(geo), f"price_to_income[{geo}]"
        )

    ratio = series["BG"]
    if block.get("ref_period") != max(ratio):
        raise ValidationError(
            f"housing structure: price_to_income is dated {block.get('ref_period')} but "
            f"Bulgaria's ratio ends at {max(ratio)}."
        )
    as_of = date.fromisoformat(payload["as_of"])
    if as_of.year - int(max(ratio)) > ANNUAL_AGE_YEARS_MAX:
        raise ValidationError(
            f"housing structure: the newest price-to-income year is {max(ratio)}, more "
            f"than {ANNUAL_AGE_YEARS_MAX} years before the payload's own date."
        )

    fixed = block.get("index_bg") or {}
    index = fixed.get("series_by_period") or {}
    base = str(PRICE_TO_INCOME_BASE_YEAR)
    if set(index) != set(ratio) or abs(index.get(base, 0) - 100) > HUNDREDTH:
        raise ValidationError(
            f"housing structure: Bulgaria's {base}-based index does not cover the "
            f"ratio's years, or does not read 100 in {base}."
        )
    # The ratio is the index over its own mean, so each year reproduces within
    # what printing both, and the mean, to two decimals allows.
    mean = sum(index.values()) / len(index)
    for year, level in sorted(index.items()):
        computed = 100 * level / mean
        bound = HUNDREDTH + computed * (HUNDREDTH / level + HUNDREDTH / mean) + 1e-9
        if abs(computed - ratio[year]) > bound:
            raise ValidationError(
                f"housing structure: Bulgaria's index {level} in {year} is {computed:.3f} "
                f"against its own average, but the published ratio is {ratio[year]}. The "
                f"two units are not one series."
            )
    validate_status_flags(index, fixed.get("status_by_period"), "price_to_income.index_bg")


# ---------------------------------------------------------------------------
# The НСИ housing gates
# ---------------------------------------------------------------------------


def validate_nsi_housing(payload: dict) -> None:
    """Gate `nsi_housing.json`: every published figure is a cell НСИ published.

    Gate 8's shape, for the same licence reason. §2.1.1 forbids distributing
    производни произведения, so a headline this pipeline calculated rather than
    selected is a breach that looks exactly like a correct number — and the only
    way to tell from the payload alone is that the headline and the series
    entry at its own reference period are the SAME cell.

    An identity rather than a tolerance, because there is no arithmetic between
    them that could legitimately round.
    """
    for key, cell in (
        ("national_price_index_yoy", "value_pct"),
        ("national_deals_yoy", "value_pct"),
        ("national_value_yoy", "value_pct"),
        ("building_permits", "value"),
    ):
        block = payload.get(key, {})
        period = block.get("ref_period")
        series = block.get("series_by_period", {})
        if not period or period not in series:
            raise ValidationError(
                f"nsi housing: {key} names a ref_period its own series does not "
                f"carry, so the headline is dated by a quarter nobody published."
            )
        if block.get(cell) != series[period]:
            raise ValidationError(
                f"nsi housing: the {key} headline {block.get(cell)} is not the "
                f"published cell at {period}, which is {series[period]}. A figure "
                f"we computed rather than selected is a licence breach that reads as "
                f"a correct number."
            )

    # The one date on `/kalendar/` that is the publisher's and not our first read,
    # so a day read off another row of their table reads as news that is not.
    permits = payload["building_permits"]
    released = str(permits.get("released_on") or "")
    year, quarter = permits["ref_period"].split("-Q")
    if not f"{year}-{int(quarter) * 3:02d}-31" < released <= payload["as_of"]:
        raise ValidationError(
            f"nsi housing: the permits for {permits['ref_period']} are dated "
            f"{released!r}, which is not between the quarter's end and "
            f"{payload['as_of']}, the day we read them."
        )

    for key in ("city_price_index_yoy", "city_deals_yoy"):
        block = payload.get(key, {})
        cities = block.get("cities", [])
        if not cities:
            raise ValidationError(f"nsi housing: {key} carries no cities")
        seen = set()
        for city in cities:
            code = city.get("code")
            if code in seen:
                raise ValidationError(f"nsi housing: {key} lists {code!r} twice")
            seen.add(code)
            if not city.get("name_bg") or not city.get("name_en"):
                raise ValidationError(
                    f"nsi housing: {key} city {code!r} is missing a name in one "
                    f"language. The page renders a blank line for a missing "
                    f"string, not a fallback."
                )
            at = city.get("ref_period")
            city_series = city.get("series_by_period", {})
            if at not in city_series:
                raise ValidationError(
                    f"nsi housing: {key} city {code!r} names {at} and its series does not carry it"
                )
            if city["value_pct"] != city_series[at]:
                raise ValidationError(
                    f"nsi housing: {key} city {code!r} headlines {city['value_pct']} "
                    f"but the published cell at {at} is {city_series[at]}."
                )


def validate_hpi_across_publishers(nsi_housing: dict, house_market: dict) -> None:
    """НСИ's own house price index change must equal Eurostat's, at one decimal.

    **The strongest gate here.** These are the same statistic reaching us by two
    routes — НСИ compile it and Eurostat disseminate it — so they are not merely
    close, they are the same number printed twice. Anything else means we read
    the wrong quarter, the wrong column or the wrong purchase type on one side,
    and each of those produces a figure that looks entirely reasonable on the
    page. One check catches all three.

    Compared at every quarter BOTH carry, because a misread moves the whole
    series. **While one of them is a release ahead, the newest shared quarter may
    differ**: the release that adds a quarter may also correct the one before
    it, Eurostat follow НСИ by a few days, and refused, neither file could go
    first. Once both carry the release the correction is in both.

    **No overlap at all is still a failure**: they are the same series, and two
    non-overlapping windows mean one of them is not what we think it is.

    If this fails, the bug is ours. Do not soften it into a band.
    """
    nsi = nsi_housing.get("national_price_index_yoy", {}).get("series_by_period", {})
    estat = house_market.get("price_index", {}).get("annual_rate_pct", {})
    if not nsi or not estat:
        raise ValidationError(
            "hpi cross-check: one of the two publishers' rate series is empty, "
            "so the reconciliation could not run at all."
        )
    shared = sorted(set(nsi) & set(estat))
    if not shared:
        raise ValidationError(
            f"hpi cross-check: НСИ publish {min(nsi)}..{max(nsi)} and Eurostat "
            f"{min(estat)}..{max(estat)}, and the two share no quarter. They are "
            f"the same statistic, so non-overlapping windows mean one of them is "
            f"not the series it is taken for."
        )

    def apart(period: str) -> str | None:
        """What the two publish at `period`, where it is not one figure."""
        for field in ("total", "new", "existing"):
            theirs, ours = nsi[period].get(field), estat[period].get(field)
            # Both publish to one decimal, so equality is the right comparison and
            # the tolerance exists only to absorb float representation.
            if theirs is not None and ours is not None and abs(theirs - ours) > 0.051:
                return f"at {period} НСИ publish {theirs}% for {field} and Eurostat {ours}%"
        return None

    a_release_apart = max(nsi) != max(estat) and len(shared) > 1
    settled = shared[:-1] if a_release_apart else shared
    if gap := next(filter(None, map(apart, reversed(settled))), None):
        raise ValidationError(
            f"hpi cross-check: {gap}. These are the same statistic by two routes. A gap "
            f"means a wrong quarter, a wrong column or a wrong purchase type on our "
            f"side — find which. Do not widen this."
        )


def _changes_agree(
    what: str,
    printed: dict[str, dict[str, float]],
    levels: dict[str, dict[str, float]],
    kinds: tuple[str, ...],
) -> None:
    """НСИ's printed change against the one Eurostat's own levels give.

    Where `validate_hpi_across_publishers` meets one number printed twice, here
    Eurostat print the level and НСИ the change, so the two part by a rounding:
    0.053 at the widest of 204 cells read 2026-12-27, and 0.1 is one digit of
    what НСИ print. The newest shared quarter may differ while one publisher is
    a release ahead, for that gate's reason.
    """

    def theirs(period: str, kind: str) -> float | None:
        year, quarter = period.split("-")
        now = levels.get(period, {}).get(kind)
        before = levels.get(f"{int(year) - 1}-{quarter}", {}).get(kind)
        return None if not now or not before else (now / before - 1) * 100

    shared = sorted(p for p in printed if theirs(p, kinds[0]) is not None)
    if not shared:
        raise ValidationError(
            f"{what} cross-check: НСИ and Eurostat share no quarter with a year before "
            f"it, so nothing could be compared. They are the same statistic."
        )
    a_release_apart = max(printed) != max(levels) and len(shared) > 1
    for period in shared[:-1] if a_release_apart else shared:
        for kind in kinds:
            ours, other = printed[period].get(kind), theirs(period, kind)
            if ours is not None and other is not None and abs(ours - other) > 0.1:
                raise ValidationError(
                    f"{what} cross-check: at {period} НСИ print a change of {ours}% for "
                    f"{kind} and Eurostat's levels give {other:.2f}%. A gap means a wrong "
                    f"quarter, a wrong row or a wrong measure on our side. Do not widen this."
                )


def validate_sales_across_publishers(nsi_housing: dict, house_market: dict) -> None:
    """НСИ's changes in sales are the changes in Eurostat's own counts and sums.

    The page multiplies Eurostat's quarter a year ago by НСИ's change to say
    what the newest quarter came to, which is right only while the two are one
    statistic: this is the check that they are, over every quarter both have.
    """
    kinds = ("total", "new", "existing")
    for what, key, block in (
        ("sales count", "national_deals_yoy", "deals"),
        ("sales value", "national_value_yoy", "value"),
    ):
        _changes_agree(
            what,
            nsi_housing.get(key, {}).get("series_by_period", {}),
            house_market.get(block, {}).get("series_by_period", {}),
            kinds,
        )


def validate_permits_across_publishers(nsi_housing: dict, house_market: dict) -> None:
    """НСИ's quarters of permits add up to the year Eurostat print, in thousands.

    The page sets НСИ's quarters of this year beside Eurostat's earlier years,
    in one chart, so a count of buildings read for one of dwellings would stand
    there as a collapse. Whole years only, at the decimal Eurostat print. Once
    НСИ are into a later year they may have corrected the last whole one, and
    Eurostat print a year once: that year may differ while an earlier one holds.
    """
    quarters = nsi_housing.get("building_permits", {}).get("series_by_period", {})
    block = house_market.get("building_permits", {}).get("annual", {})
    years = block.get("dwellings_thousands_by_year", {})
    added = {
        year: sum(quarters[f"{year}-Q{q}"] for q in (1, 2, 3, 4))
        for year in sorted(years)
        if all(f"{year}-Q{q}" in quarters for q in (1, 2, 3, 4))
    }
    a_release_apart = len(added) > 1 and max(quarters)[:4] > max(years)
    for year in list(added)[:-1] if a_release_apart else added:
        if abs(added[year] / 1000 - years[year]) > 0.051:
            raise ValidationError(
                f"permits cross-check: НСИ's four quarters of {year} add up to {added[year]} "
                f"dwellings and Eurostat print {years[year]} thousand. They are the same "
                f"count, so one side is another row or another year."
            )
    if not added:
        raise ValidationError(
            "permits cross-check: НСИ's quarters cover no year Eurostat have printed, so "
            "nothing could be compared."
        )


# ---------------------------------------------------------------------------
# The payroll payload — both sides of the wedge, and the ТЗПБ block
# ---------------------------------------------------------------------------


def _validate_payroll_block(payload: dict, where: str) -> None:
    """The gate on one parameter set — the one in force, or the one that follows.

    The employee half has never needed one: it is five constants that a pytest
    parity check already holds against `mirror.js`. The employer half does,
    because it is the first payroll figure assembled from a FETCH, and every
    way that fetch can go quietly wrong ends as a labour cost that looks
    finished.

    Four properties, each a wrong number on screen rather than an exception:

      1. **The ТЗПБ block exists.** Without it the site has no accident rate at
         all, and the employer's cost renders 0,4–1,1 points light — inside
         every plausible band, for every reader at once.
      2. **Its span is КСО чл. 6, ал. 1, т. 7's.** A range that has escaped
         «от 0,4 до 1,1 на сто» is a parse that left the rate column.
      3. **Every НСИ section has a range.** A section the join lost renders no
         employer figure for whoever picked it, and nothing else notices.
      4. **Every employer line is the one its own statute sums to**, and the
         five of them are the whole breakdown. ТЗПБ is published apart because
         it is not one rate, so folding the 0,4% floor in — as a sixth key, or
         into a line with the total made to agree — is right for the sectors at
         the floor and wrong for the rest, under a figure claiming to be the
         whole employer cost.

         Checked against `EMPLOYER_RATE_DERIVATION` rather than against a
         literal total, because the level is parliament's: a gate written as a
         ceiling on the sum fires the year a fund is raised and blames the
         appendix. The derivation moves in the same edit as the statute, so
         this asks the only question that stays answerable — does each line
         equal the pieces of law it cites.
    """
    wa = payload.get("work_accident")
    if not wa:
        raise ValidationError(
            f"{where}: no `work_accident` block. ТЗПБ is employer-only and per "
            "economic activity, so its absence does not read as zero — it reads "
            "as a labour cost that is complete and up to 1,1% of gross short. "
            "The ДВ fetch is not best-effort; fix it rather than publishing."
        )

    lo, hi = wa.get("min"), wa.get("max")
    if not isinstance(lo, float) or not isinstance(hi, float) or not 0.004 <= lo <= hi <= 0.011:
        raise ValidationError(
            f"{where}: ТЗПБ spans {lo}–{hi}, outside КСО чл. 6, ал. 1, т. 7's "
            f"«от 0,4 до 1,1 на сто». ЗБДОО may place any activity anywhere "
            f"inside that span and nowhere outside it, so this is the act "
            f"disagreeing with the code it is set under, not a wide year."
        )

    for key, cite in payload.items():
        if key.endswith("_source") and not cite.get("source_url"):
            raise ValidationError(
                f"{where}: `{key}` cites ДВ бр. {cite.get('gazette_issue')} and "
                f"carries no link, so this run did not open the act the figure "
                f"is said to be printed in."
            )

    sections = wa.get("by_nsi_section") or {}
    for name, band in sections.items():
        s_lo, s_hi = band.get("min"), band.get("max")
        if not (isinstance(s_lo, float) and isinstance(s_hi, float) and lo <= s_lo <= s_hi <= hi):
            raise ValidationError(
                f"{where}: section {name!r} spans {s_lo}–{s_hi}, which is not "
                f"inside the act's own {lo}–{hi}. A section's range is a "
                f"selection from the appendix and cannot exceed it."
            )
    if not sections:
        raise ValidationError(
            f"{where}: `by_nsi_section` is empty, so no reader's sector resolves "
            "to a ТЗПБ range and the card falls back to the whole span for "
            "everyone — silently more vague than the law is."
        )

    employer = payload.get("employer_contrib_rates") or {}
    stated = employer.get("total")
    summed = round(sum(v for k, v in employer.items() if k != "total"), 6)
    if stated != summed:
        raise ValidationError(
            f"{where}: employer lines sum to {summed} under a stated total of "
            f"{stated}. The breakdown and the total must be the same number."
        )
    if stated is None:
        raise ValidationError(
            f"{where}: `employer_contrib_rates` states no total. The site prints "
            "it as the employer's whole capped share, and takes a set short of "
            "any part as no law at all."
        )
    lines = set(employer) - {"total"}
    if lines != set(EMPLOYER_RATE_DERIVATION):
        raise ValidationError(
            f"{where}: the employer breakdown is keyed {sorted(lines)}, not the "
            f"{sorted(EMPLOYER_RATE_DERIVATION)} capped funds. ТЗПБ belongs "
            f"under `work_accident` as a range, and a sixth line here folds a "
            f"rate that differs by sector into a total that claims not to vary."
        )
    for fund, working in EMPLOYER_RATE_DERIVATION.items():
        derived = round(sum(working["employer_parts"]) / 100, 6)
        if round(employer[fund], 6) != derived:
            raise ValidationError(
                f"{where}: the employer's {fund} line is published at "
                f"{employer[fund]}, and {working['statute']} sums to {derived}. "
                f"A line that is over its statute by a ТЗПБ-sized amount is the "
                f"shape a folded accident rate takes once the total is made to "
                f"agree with it; a line that is over for any other reason is a "
                f"table that has drifted from the working beside it."
            )


def validate_payroll(payload: dict) -> None:
    """Gate `payroll.json` before it is written.

    The set in force and, where the table already holds one, the set that
    follows it: the site moves onto `next` by the reader's own date with no
    refresh in between, so `next` is a published parameter set and is held to
    every rule the first one is. Two rules are its own. It must take effect
    AFTER the day the payload is stamped, or a reader's date picks a set the
    payload also calls current; and a scheduled change must carry a date the
    site can compare, or it is applied never, or always.
    """
    _validate_payroll_block(payload, "payroll")

    for change in payload.get("scheduled_changes") or []:
        try:
            date.fromisoformat(change.get("effective_from"))
        except (TypeError, ValueError):
            raise ValidationError(
                f"payroll: the scheduled {change.get('field')!r} change takes "
                f"effect on {change.get('effective_from')!r}, which is not a "
                f"date. The site applies it from that day by comparing strings."
            ) from None
        value = change.get("value_eur")
        if not isinstance(value, float) or value <= 0:
            raise ValidationError(
                f"payroll: the scheduled {change.get('field')!r} change is to "
                f"{value!r}, not a euro amount."
            )
        if "gazette_issue" in change and not change.get("source_url"):
            raise ValidationError(
                f"payroll: the scheduled {change.get('field')!r} change cites ДВ "
                f"бр. {change['gazette_issue']} and carries no link, so this run "
                f"did not open the act. The site applies the figure from its "
                f"date; an amount nobody compared with its decree may not get "
                f"that far."
            )

    following = payload.get("next")
    if following is None:
        return
    _validate_payroll_block(following, "payroll.next")
    try:
        ahead = date.fromisoformat(following.get("effective_from")) > date.fromisoformat(
            payload.get("as_of")
        )
    except (TypeError, ValueError):
        ahead = False
    if not ahead:
        raise ValidationError(
            f"payroll.next: takes effect {following.get('effective_from')!r}, "
            f"not after this payload's own as_of {payload.get('as_of')!r}. A set "
            f"already in force belongs at the top level."
        )


# ---------------------------------------------------------------------------
# The benefits payload — a year's amounts, and the months an average reaches
# ---------------------------------------------------------------------------


def _validate_benefits_block(block: dict, where: str) -> None:
    """The gate on one year's rules and amounts, `next` included."""
    cite = block.get("amounts_source") or {}
    if not cite.get("source_url"):
        raise ValidationError(
            f"{where}: the year's amounts cite ДВ бр. {cite.get('gazette_issue')} and "
            f"carry no link, so this run did not open the act they are printed in."
        )
    if not block["effective_from"] <= block["effective_to"]:
        raise ValidationError(
            f"{where}: in force from {block['effective_from']} to {block['effective_to']}. "
            f"The page reads the end to know when the amounts are last year's."
        )
    out_of_work = block["unemployment"]
    lowest, highest = out_of_work["day_min_eur"], out_of_work["day_max_eur"]
    if not 0 < lowest < highest:
        raise ValidationError(
            f"{where}: unemployment pays between {lowest} and {highest} € a day. The two "
            f"limits of чл. 11 are exchanged, or one was not transcribed."
        )
    if not block["maternity"]["child_care_month_eur"] > highest:
        raise ValidationError(
            f"{where}: {block['maternity']['child_care_month_eur']} € for a month of "
            f"childcare is under one day of unemployment benefit, so чл. 11 and чл. 12 "
            f"are in each other's place."
        )
    for case in ("sick", "maternity", "unemployment"):
        for key, value in block[case].items():
            if key.endswith("rate") and not 0 < value < 1:
                raise ValidationError(f"{where}: {case}.{key} is {value}, not a share of pay.")
    bands = out_of_work["duration"]
    ends = [b["up_to_years"] for b in bands]
    lengths = [b["months"] for b in bands]
    closed = ends[:-1]
    if ends[-1] is not None or None in closed or closed != sorted(set(closed)):
        raise ValidationError(
            f"{where}: the bands of чл. 54в end at {ends}. They rise and the last is open, "
            f"or some length of service reads no band or two."
        )
    if lengths != sorted(set(lengths)):
        raise ValidationError(f"{where}: чл. 54в pays longer for longer service, not {lengths}.")


def validate_benefits(payload: dict, payroll: dict) -> None:
    """Gate `payroll_benefits.json` before it is written.

    Three things only this file can get wrong. The four amounts are typed from
    one act, so their order is checked against each other. The average reaches
    24 months back from any month a reader may open the page in, the January
    after a late refresh included, so every one of those months needs its
    working days and a ceiling: one missing divides by too little and pays too
    much. And the page reads this beside `payroll.json`, so the pay step in
    force must be the parameter set that file publishes.
    """
    _validate_benefits_block(payload, "benefits")
    for case, rows in payload["sources"].items():
        for row in rows:
            _opened(row, f"benefits, {case}")

    as_of = date.fromisoformat(payload["as_of"])
    days, steps = payload["working_days_by_month"], payload["pay_steps"]
    starts = [s["from"] for s in steps]
    if starts != sorted(set(starts)):
        raise ValidationError(f"benefits: pay steps begin {starts}, not in order.")
    longest = max(payload[case]["average_months"] for case in ("sick", "maternity", "unemployment"))
    now = as_of.year * 12 + as_of.month - 1
    for index in range(now - longest, now + 2):
        month = f"{index // 12}-{index % 12 + 1:02d}"
        if month < starts[0]:
            raise ValidationError(f"benefits: no ceiling on insurable income for {month}.")
        if not 15 <= days.get(month, 0) <= 23:
            raise ValidationError(
                f"benefits: {month} has {days.get(month)} working days. A month has between "
                f"15 and 23, whatever its holidays."
            )

    in_force = [s for s in steps if s["from"] <= payload["as_of"][:7]][-1]
    ours = (
        in_force["max_insurable_income_eur"],
        in_force["employee_rate"],
        in_force["income_tax_rate"],
    )
    theirs = (
        payroll["max_insurable_income_eur"],
        payroll["employee_contrib_rates"]["total"],
        payroll["income_tax_rate"],
    )
    if ours != theirs:
        raise ValidationError(
            f"benefits: pay is averaged under ceiling, share and tax {ours}, and "
            f"payroll.json publishes {theirs}. One table feeds both."
        )

    following = payload.get("next")
    if following is None:
        return
    _validate_benefits_block(following, "benefits.next")
    if not payload["as_of"] < following["effective_from"]:
        raise ValidationError(
            f"benefits.next: in force from {following['effective_from']}, not after this "
            f"payload's own as_of {payload['as_of']}."
        )


# ---------------------------------------------------------------------------
# The tax rules payload — a relief printed three times, and a fee's shares
# ---------------------------------------------------------------------------

# The act rounds a monthly and a quarterly sum to the cent, so a year of twelve
# may be off by twelve of them and a year of four by four.
_MONTHS_OFF_EUR = 0.12
_QUARTERS_OFF_EUR = 0.04


def _opened(cite: dict, what: str) -> None:
    if not cite.get("source_url"):
        raise ValidationError(
            f"{what} cites {cite.get('provision')}, ДВ бр. {cite.get('gazette_issue')}, and "
            f"carries no link, so this run did not open the act it is printed in."
        )


def _validate_relief_year(year: dict, rate: float) -> None:
    """One income year, held to the act's own monthly and quarterly sums."""
    where = f"child relief for {year['income_year']}"
    _opened(year["source"], where)
    sums = year["children_eur"]
    if len(sums) != 3 or not 0 < sums[0] < sums[1] < sums[2]:
        raise ValidationError(f"{where}: {sums} for one, two and three or more children.")
    rows = [
        (f"{n} child(ren)", *row)
        for n, row in enumerate(
            zip(sums, year["month_children_eur"], year["quarter_tax_children_eur"], strict=True), 1
        )
    ]
    rows.append(
        (
            "a child with a disability",
            year["disability_eur"],
            year["month_disability_eur"],
            year["quarter_tax_disability_eur"],
        )
    )
    for who, base, month, quarter in rows:
        if abs(12 * month - base) > _MONTHS_OFF_EUR:
            raise ValidationError(
                f"{where}, {who}: {base} € a year and {month} € a month are not the same "
                f"relief, and the act prints both."
            )
        if abs(4 * quarter - base * rate) > _QUARTERS_OFF_EUR:
            raise ValidationError(
                f"{where}, {who}: {rate:.0%} of {base} € is not four times the {quarter} € the "
                f"act takes off a quarter's tax."
            )
    days = [year[k] for k in ("employer_from", "employer_until", "return_from", "return_until")]
    of_year = [d[:4] == str(year["income_year"]) for d in days]
    if days != sorted(days) or of_year != [True, True, False, False]:
        raise ValidationError(
            f"{where}: claimed on {days}. The employer's window closes with the year and the "
            f"return is filed in the next one."
        )


def _validate_spending(year: dict) -> None:
    """The relief for money paid, whose three sums the act prints once.

    It allows the same amount for each child up to three, and never as much as
    the relief that needs no paper. An act that changes either is one to read.
    """
    where = f"relief for money paid in {year['income_year']}"
    spending = year["spending"]
    for cite in (spending["source"], *spending["rules"].values()):
        _opened(cite, where)
    sums = spending["children_eur"]
    if sums != [n * sums[0] for n in (1, 2, 3)]:
        raise ValidationError(f"{where}: {sums} € is not the same amount for each child.")
    if not 0 < sums[0] < year["children_eur"][0]:
        raise ValidationError(
            f"{where}: {sums[0]} € for one child, against {year['children_eur'][0]} € that "
            f"needs no paper. The two reliefs are exchanged, or a digit is out of place."
        )


def _validate_disability_relief(rows: list[dict]) -> None:
    """The relief of чл. 18, whose year and month the act prints side by side.

    Every act since 2007 has it for a year and for a month, and twelve of the
    one are the other: a digit out of place in either breaks the pair, and two
    years in each other's place break the order.
    """
    where = "relief for lost working capacity"
    starts = [r["from_income_year"] for r in rows]
    if not rows or starts != sorted(set(starts)):
        raise ValidationError(f"{where}: rows from {starts}, not one after another.")
    for row in rows:
        _opened(row["source"], f"{where} from {row['from_income_year']}")
        if abs(12 * row["month_eur"] - row["year_eur"]) > _MONTHS_OFF_EUR:
            raise ValidationError(
                f"{where} from {row['from_income_year']}: {row['year_eur']} € a year and "
                f"{row['month_eur']} € a month are not the same relief, and the act prints both."
            )
    months = [r["month_eur"] for r in rows]
    if months[0] <= 0 or months != sorted(months):
        raise ValidationError(
            f"{where}: {months} € a month. No act has lowered it, so two years are exchanged "
            f"or чл. 18 has to be read again."
        )


def _validate_contracts(block: dict, rates: dict, where: str) -> None:
    """One year's rules for a fee, held to the payroll set in force on its day."""
    _opened(block["amounts_source"], where)
    if not block["effective_from"] <= block["effective_to"]:
        raise ValidationError(
            f"{where}: in force from {block['effective_from']} to {block['effective_to']}."
        )
    if block["effective_from"] != rates["effective_from"]:
        raise ValidationError(
            f"{where}: in force from {block['effective_from']}, and the payroll set the page "
            f"reads beside it from {rates['effective_from']}."
        )
    lowest, highest = block["self_employed_min_eur"], rates["max_insurable_income_eur"]
    if not 0 < lowest < highest:
        raise ValidationError(
            f"{where}: a self-employed minimum of {lowest} € under a ceiling of {highest} €. "
            f"The two rows of чл. 9 are exchanged, or one was not transcribed."
        )
    if not 0 < block["expenses_rate"] < 1:
        raise ValidationError(f"{where}: {block['expenses_rate']} is not a share of a fee.")
    person, payer = rates["employee_contrib_rates"], rates["employer_contrib_rates"]
    not_in_a_fee = ("total", "sickness_maternity", "unemployment")
    due = {
        "civil_person_rate": sum(v for k, v in person.items() if k not in not_in_a_fee),
        "civil_payer_rate": sum(v for k, v in payer.items() if k not in not_in_a_fee),
        "self_employed_sickness_rate": person["sickness_maternity"] + payer["sickness_maternity"],
    }
    due["self_employed_rate"] = due["civil_person_rate"] + due["civil_payer_rate"]
    for key, rate in due.items():
        if abs(block[key] - rate) > 1e-6:
            raise ValidationError(
                f"{where}: {key} is {block[key]}, and payroll.json's contributions add up to "
                f"{rate:.4f}."
            )


def validate_tax_rules(payload: dict, payroll: dict) -> None:
    """Gate `payroll_tax_rules.json` before it is written.

    The relief's sums are typed from an act that prints each three times: for the
    year, as a cut in the monthly base, and as a quarter's tax. A digit out of
    place in one breaks the other two. A fee's shares are the salary's own
    contributions, so they are held to the payroll set the page reads beside them.
    """
    relief = payload["child_relief"]
    years = [y["income_year"] for y in relief["years"]]
    if not years or years != list(range(years[0], years[0] + len(years))):
        raise ValidationError(f"child relief: income years {years}, not one after another.")
    if relief["income_tax_rate"] != payroll["income_tax_rate"]:
        raise ValidationError(
            f"child relief: worth {relief['income_tax_rate']:.0%} of the base, and payroll.json "
            f"taxes at {payroll['income_tax_rate']:.0%}."
        )
    for year in relief["years"]:
        _validate_relief_year(year, relief["income_tax_rate"])
        if "spending" in year:
            _validate_spending(year)
    for key, cite in relief["rules"].items():
        _opened(cite, f"child relief, «{key}»")
    _validate_disability_relief(payload["disability_relief"])

    _validate_contracts(payload, payroll, "contracts")
    following = payload.get("next")
    if (following is None) != (payroll.get("next") is None):
        raise ValidationError(
            "contracts: payroll.json and this file disagree on whether next year's set is "
            "printed, so on 1 January one page would move and the other stay."
        )
    if following:
        _validate_contracts(following, payroll["next"], "contracts.next")


# ---------------------------------------------------------------------------
# The unemployment payload — the series and the publisher's own marks on it
# ---------------------------------------------------------------------------


def validate_unemployment(payload: dict) -> None:
    """Gate `unemployment.json` before it is written.

    Two properties, and only the second is about the flags.

    **The headline is a cell in the series, not a figure beside it.** The strip
    prints `value` and `/how/` draws `series_by_period`; a headline that is not
    the series' own reading at `ref_period` puts two numbers about one month on
    one page, and nothing else can see it — an identity rather than a band,
    because there is no arithmetic between them that could round.

    **The flags are Eurostat's own letters, at periods the series carries.** BG
    is flagged `b` at 2009-01, and `/how/` draws a rule there rather than
    joining two stretches the publisher declined to call one measurement. A flag
    at a month the series does not carry would mark nothing.
    """
    series = payload.get("series_by_period") or {}
    if not series:
        raise ValidationError(
            "unemployment: no series. The chart on /how/ is the payload's whole "
            "second half, and a headline with nothing behind it renders as one "
            "number nobody can put in context."
        )

    ref = str(payload.get("ref_period", ""))
    if ref not in series:
        raise ValidationError(
            f"unemployment: ref_period {ref!r} is not a month the series carries "
            f"({min(series)}..{max(series)}). The headline and the chart would "
            f"describe different months."
        )
    if payload.get("value") != series[ref]:
        raise ValidationError(
            f"unemployment: the headline is {payload.get('value')}% at {ref} while "
            f"the series reads {series[ref]}% there. They are one cell published twice."
        )

    validate_status_flags(series, payload.get("status_by_period"), "unemployment:")


# ---------------------------------------------------------------------------
# Bulgaria among the 27
# ---------------------------------------------------------------------------

# What a value of each figure can be, wide enough for any member in the cubes'
# own histories and narrow enough that a neighbouring unit falls outside: an
# index instead of a rate, national currency instead of euro, thousands of
# people instead of a percentage. Each published member sat well inside on
# 2026-12-20.
EU_COMPARE_RANGES: dict[str, tuple[float, float]] = {
    "inflation": (-10.0, 40.0),
    "price_level": (30.0, 200.0),
    "net_earnings": (3_000.0, 100_000.0),
    "minimum_wage": (200.0, 5_000.0),
    "unemployment": (0.5, 35.0),
    "gdp_per_head": (20.0, 350.0),
}
EU_COMPARE_PPS_RANGE = (300.0, 5_000.0)
# Members a block may lack at its period, named on the page. Malta's
# unemployment ran a month behind the EU's on 2026-12-20; more than three is a
# cube that changed, not members that lag.
EU_COMPARE_MISSING_MAX = 3
# How old each block's period may be on the payload's own date. A month's rate
# reaches Eurostat about six weeks after it ends; a half-year's minimum wage
# within the next half-year; an annual figure in the year after or the one
# after that.
EU_COMPARE_AGE_MONTHS_MAX = {"monthly": 4, "half-yearly": 13, "annual": 35}


def _period_start(period: str) -> date:
    """The first day a period covers: "2026-11", "2026-S2" and "2025" alike."""
    year, _, rest = period.partition("-")
    if not rest:
        return date(int(year), 1, 1)
    if rest.startswith("S"):
        return date(int(year), 1 if rest == "S1" else 7, 1)
    return date(int(year), int(rest), 1)


def validate_eu_compare(payload: dict) -> None:
    """Every block is one cross-section: current, complete, in its unit, Bulgaria in it.

    A ranking has no figure of ours in it, so what can go wrong is the slice:
    a member dropped without being named, a neighbouring unit, a period older
    than it says, the EU's own figure absent or replaced. Each is a plausible
    ranking with something wrong in it.
    """
    if payload.get("members") != list(EU_MEMBER_STATES):
        raise ValidationError("eu compare: the member list is not the 27 the connector asks for")
    as_of = date.fromisoformat(payload["as_of"])
    for indicator in EU_COMPARE:
        key = indicator.key
        block = payload.get(key) or {}
        values = block.get("values") or {}
        excused = block.get("not_applicable") or {}
        period = str(block.get("ref_period", ""))
        where = f"eu compare: {key} at {period}"
        if "BG" not in values:
            raise ValidationError(f"{where} has no figure for Bulgaria")
        if set(values) - set(EU_MEMBER_STATES) or set(values) & set(excused):
            raise ValidationError(f"{where} ranks a geo that is not a member with a figure")
        absent = [g for g in EU_MEMBER_STATES if g not in values and g not in excused]
        if block.get("missing") != absent or len(absent) > EU_COMPARE_MISSING_MAX:
            raise ValidationError(
                f"{where} lacks {absent} but names {block.get('missing')} as missing. A "
                f"member dropped without being named reads as a ranking of all of them."
            )
        if set(excused) != set(indicator.not_applicable):
            raise ValidationError(f"{where} excuses {sorted(excused)}, not the connector's list")
        low, high = EU_COMPARE_RANGES[key]
        columns = [("values", values, block.get("status"), (low, high))]
        if "values_pps" in block:
            pps = block["values_pps"] or {}
            if set(pps) != set(values):
                raise ValidationError(f"{where}: the PPS column covers other members than euro")
            columns.append(("values_pps", pps, block.get("status_pps"), EU_COMPARE_PPS_RANGE))
        for name, column, status, (lo, hi) in columns:
            outside = {g: v for g, v in column.items() if not lo <= v <= hi}
            if outside:
                raise ValidationError(
                    f"{where}: {name} {outside} outside {lo}..{hi}. That is a neighbouring "
                    f"unit of the same cube, which answers 200 with a plausible column."
                )
            validate_status_flags(column, status, f"{where} {name}")
        eu = block.get("eu")
        if indicator.aggregate and eu is None:
            raise ValidationError(f"{where} has no {EU_COMPARE_AGGREGATE} figure")
        if not indicator.aggregate and eu is not None:
            raise ValidationError(f"{where} carries an EU figure Eurostat do not publish")
        if str(block.get("unit", "")).startswith("index_EU27_2020=100") and eu != 100:
            raise ValidationError(
                f"{where}: the EU reads {eu} on a scale where it is 100 by definition"
            )
        cadence = str(block.get("frequency"))
        start = _period_start(period)
        age = (as_of.year - start.year) * 12 + as_of.month - start.month
        if age > EU_COMPARE_AGE_MONTHS_MAX.get(cadence, -1):
            raise ValidationError(
                f"{where} is {age} months behind the payload's own date, past what a "
                f"{cadence} figure takes to reach Eurostat."
            )
    if payload.get("ref_period") != payload[EU_COMPARE[0].key]["ref_period"]:
        raise ValidationError("eu compare: the envelope is not dated by its newest block")


# How much a year's average pay may add to the year before. The steepest true
# step is 2007 to 2008, 24.9%, and it is also where one cube hands over to the
# other: a neighbouring slice there (lev for euro, a family for one person) is
# the way this block goes wrong, and it lands far outside.
PAY_STEP_MAX = 0.35


def validate_pay_history(payload: dict) -> None:
    """Every year from the first to the last, each above the one before it."""
    spans = (payload.get("pay_history") or {}).get("spans") or []
    by_year: dict[int, float] = {}
    for span, asked in zip(spans, PAY_HISTORY, strict=True):
        years = [int(y) for y in span["by_year"]]
        if years != list(range(asked.since, asked.until + 1)):
            raise ValidationError(
                f"pay history: {asked.dataset} carries {years}, not every year "
                f"{asked.since}..{asked.until}"
            )
        by_year |= {int(y): v for y, v in span["by_year"].items()}
    for (before, low), (year, high) in itertools.pairwise(sorted(by_year.items())):
        if not 0 <= high / low - 1 <= PAY_STEP_MAX:
            raise ValidationError(
                f"pay history: {low} euro a year in {before} and {high} in {year}. Average "
                f"pay has never fallen here or risen by more than {PAY_STEP_MAX:.0%}, so "
                f"one of the two is another slice of its cube."
            )


def validate_eu_compare_against_site(
    payload: dict, hicp_headline: dict | None, unemployment: dict | None
) -> list[str]:
    """Bulgaria's inflation and unemployment here are the site's own, cell for cell.

    The same cube, the same slice, read by two arms, so in two files read on one
    day any difference is a filter one of them got wrong. Read on two days it is
    no error: Eurostat revise a seasonally adjusted month in the release after
    it, the older file cannot know, and refused on it neither file could be
    published first. Returns the names of the files it held.
    """
    held = []
    rate = payload["inflation"]
    if (
        hicp_headline
        and hicp_headline.get("as_of") == payload["as_of"]
        and not hicp_headline.get("is_flash")
        and hicp_headline.get("ref_period") == rate["ref_period"]
    ):
        held.append("hicp_headline.json")
        if hicp_headline.get("headline_rate_pct") != rate["values"]["BG"]:
            raise ValidationError(
                f"eu compare: Bulgaria's inflation at {rate['ref_period']} is "
                f"{rate['values']['BG']}% here and {hicp_headline.get('headline_rate_pct')}% "
                f"in hicp_headline.json, both read on {payload['as_of']}. They are one cell "
                f"of prc_hicp_minr."
            )
    jobless = payload["unemployment"]
    own = ((unemployment or {}).get("series_by_period") or {}).get(jobless["ref_period"])
    if own is not None and unemployment.get("as_of") == payload["as_of"]:
        held.append("unemployment.json")
        if own != jobless["values"]["BG"]:
            raise ValidationError(
                f"eu compare: Bulgaria's unemployment at {jobless['ref_period']} is "
                f"{jobless['values']['BG']}% here and {own}% in unemployment.json, both read "
                f"on {payload['as_of']}. They are one cell of une_rt_m."
            )
    return held
