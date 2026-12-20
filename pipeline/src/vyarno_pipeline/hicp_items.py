"""`hicp_items.json`: every item Bulgaria's HICP basket weights, and its gates.

`hicp_categories.json` stops at the groups because the calculator's basket does.
Eurostat publish Bulgaria's index four levels further down, to the class, the
subclass and a few HICP-only splits below that (bread apart from other bakery
products, diesel apart from petrol), and `/ceni/` lists all of it. The same
three cubes feed both payloads, fetched once by the `hicp` arm, so an item and
the division above it cannot come from two releases.

**An item is a code Eurostat weight for Bulgaria this year**, nothing else. The
weights cube is the classification's answer for the country: a code at zero
weight has no rate behind it, and a code with an index but no weight would be a
price nobody's basket contains. `validate_item_coverage` holds the payload to
exactly that set, in both directions.

**What is published is Eurostat's, and the arithmetic is the reader's.** Each
item carries the annual rate as the cube states it, its December readings from
`ITEMS_INDEX_SINCE_YEAR` and its newest month, so the page divides two of
Eurostat's own index values exactly as `mirror.js#rateFor` does for a division.
Nothing here computes a change.

Docs: `docs/sources/eurostat.md` §"Every item", `docs/validation-gates.md`
§"Item gates".
"""

from __future__ import annotations

import re
from typing import Any

from vyarno_pipeline.ecoicop_bg import AGGREGATE_NAMES, ECOICOP2_BG, HICP_SPLITS_BG
from vyarno_pipeline.sources.eurostat import INDEX_BASE_YEAR, HicpCube
from vyarno_pipeline.transform import api_url_rate, index_api_url
from vyarno_pipeline.validate import ValidationError, validate_status_flags

# The oldest December an item publishes, and so the long window /ceni/ offers:
# the last year-end before the 2021-23 price wave, and the year the savings card
# already divides by. 370 of the 374 codes Bulgaria weights in 2026 reach it;
# the four that start later publish the Decembers they have and no more.
ITEMS_INDEX_SINCE_YEAR: int = 2020

# Eurostat's special aggregates, in the pairs that each split the whole basket
# in two: what is a good and what is a service, energy and everything else,
# prices an authority sets or steers and the rest.
AGGREGATE_PAIRS: tuple[tuple[str, str], ...] = (
    ("GD", "SERV"),
    ("NRG", "TOT_X_NRG"),
    ("AP", "TOT_X_AP"),
)

# CP00 is the all-items index, published as `total` rather than as an item.
ITEM_CODE_RE = re.compile(r"^CP(?!00)\d{2,6}$")
# Eurostat's goods/services tag at the end of a label: non-durable,
# semi-durable, durable, service. A classification fact, not part of the name.
_LABEL_TAG = re.compile(r"\s*\((ND|SD|D|S)\)$")

# Weights arrive in per mille to two decimals and are published in percent to
# three, so each one is within half of 0.001 percentage points of the truth.
WEIGHT_HALF_UNIT_PCT = 0.0005
# Index levels arrive to two decimals.
INDEX_HALF_UNIT = 0.005


def item_codes_in_basket(weights: HicpCube) -> list[str]:
    """Every COICOP code at any depth that carries a weight this year, sorted.

    Sorted by code is classification order: a parent sorts before its
    children, so the list reads as the tree.
    """
    year = max(str(r["time"]) for r in weights.rows)
    return sorted(
        r["coicop"]
        for r in weights.rows
        if str(r["time"]) == year and ITEM_CODE_RE.match(r["coicop"]) and r["value"] > 0
    )


def item_level(code: str) -> int:
    """1 for a division, 2 group, 3 class, 4 subclass, 5 an HICP-only split."""
    return 0 if code == "CP00" else len(code) - 3


def item_parent(code: str) -> str:
    return "CP00" if item_level(code) == 1 else code[:-1]


def bg_name_for(code: str) -> tuple[str, bool] | None:
    """(name, is it ours) — the regulation's where it names the code."""
    if code in ECOICOP2_BG:
        return ECOICOP2_BG[code], False
    if code in HICP_SPLITS_BG:
        return HICP_SPLITS_BG[code], True
    return None


def validate_item_names(codes: list[str]) -> None:
    """Every item has a Bulgarian name before anything is built.

    A code Eurostat start publishing that neither the regulation nor our splits
    name fails the run rather than reaching the page under its English label
    or not at all.
    """
    missing = [c for c in codes if bg_name_for(c) is None]
    if missing:
        raise ValidationError(
            f"items: {len(missing)} code(s) Bulgaria's basket weights have no Bulgarian "
            f"name: {missing}. Read the regulation's annex for it, or add Eurostat's "
            f"HICP split to ecoicop_bg.HICP_SPLITS_BG — never publish it unnamed."
        )


def _months_back(period: str, n: int) -> str:
    year, month = (int(p) for p in period.split("-"))
    total = year * 12 + (month - 1) - n
    return f"{total // 12}-{total % 12 + 1:02d}"


def _series_by_code(cube: HicpCube) -> dict[str, dict[str, dict[str, Any]]]:
    out: dict[str, dict[str, dict[str, Any]]] = {}
    for r in cube.rows:
        out.setdefault(r["coicop"], {})[str(r["time"])] = r
    return out


def _upstream(code: str) -> str:
    """Our `CP00` is Eurostat's `TOTAL`; every other code is theirs as it stands."""
    return "TOTAL" if code == "CP00" else code


def _row(
    code: str,
    *,
    index: dict[str, dict[str, Any]],
    rates: dict[str, dict[str, Any]],
    weight_per_mille: float,
    label: str,
    names: tuple[str, str, bool],
    opened: str,
) -> dict[str, Any]:
    """One code as published: Eurostat's readings, our selection of them.

    `opened` is the cube's first month: a series starting there may be older
    than the request, and only one starting later is known to open where it does.
    """
    if not index:
        raise ValueError(f"{code}: carries a weight but no index reading")
    latest_month = max(index)
    decembers = {
        p[:4]: float(index[p]["value"])
        for p in sorted(index)
        if p.endswith("-12") and int(p[:4]) >= ITEMS_INDEX_SINCE_YEAR
    }
    rate_month = max(rates) if rates else None
    bg_name, en_name, ours = names
    row: dict[str, Any] = {
        "cp_code": code,
        "bg_name": bg_name,
        "en_name": en_name,
        "eurostat_label": label,
        "names_ours": ours,
        "weight_pct": round(weight_per_mille / 10.0, 3),
        "annual_rate_pct": float(rates[rate_month]["value"]) if rate_month else None,
        "ref_period": rate_month or latest_month,
        "index_by_year": decembers,
        "latest_index": {"time": latest_month, "value": float(index[latest_month]["value"])},
    }
    # A series Eurostat open after the base year reads 100 in its first month,
    # under the same unit label: "2015=100" for CP0947 is 100.00 in 2025-12. The
    # envelope's base is not true of such a row, so the row names its own. One
    # that opens elsewhere than 100 is linked to the base, and it is true.
    first_month = min(index)
    if (
        first_month > opened
        and first_month > f"{INDEX_BASE_YEAR}-12"
        and float(index[first_month]["value"]) == 100.0
    ):
        row["index_reference_period"] = first_month
    # A link is printed only where it returns a figure: a code too new for an
    # annual rate has no rate extract worth opening.
    if rate_month:
        row["api_url"] = api_url_rate(_upstream(code))
    row["api_url_index"] = index_api_url(_upstream(code), since_year=ITEMS_INDEX_SINCE_YEAR)
    # Eurostat's own letters, on the readings published and nowhere else.
    shown = [*(f"{y}-12" for y in decembers), latest_month]
    flags = {p: index[p]["status"] for p in shown if index[p].get("status")}
    if flags:
        row["status_by_period"] = flags
    if rate_month and rates[rate_month].get("status"):
        row["annual_rate_status"] = rates[rate_month]["status"]
    return row


def build_items(index_cube: HicpCube, rate_cube: HicpCube, weights_cube: HicpCube) -> dict:
    """`{total, aggregates, items}` for every weighted code, in classification order.

    Raises ValueError where a code the weights name has no index, and where one
    of the aggregates is missing from any of the three cubes: both are a cube
    that changed shape, and the arm exits 2 on them.
    """
    year = max(str(r["time"]) for r in weights_cube.rows)
    weights = {r["coicop"]: float(r["value"]) for r in weights_cube.rows if str(r["time"]) == year}
    index = _series_by_code(index_cube)
    rates = _series_by_code(rate_cube)
    opened = min(str(r["time"]) for r in index_cube.rows)

    def eurostat_names(code: str) -> tuple[str, str, bool]:
        named = bg_name_for(code)
        if named is None:
            raise ValueError(f"{code}: no Bulgarian name (validate_item_names runs first)")
        label = rate_cube.labels.get(code, "")
        return named[0], _LABEL_TAG.sub("", label), named[1]

    items = []
    for code in item_codes_in_basket(weights_cube):
        row = _row(
            code,
            index=index.get(code, {}),
            rates=rates.get(code, {}),
            weight_per_mille=weights[code],
            label=rate_cube.labels.get(code, ""),
            names=eurostat_names(code),
            opened=opened,
        )
        items.append(
            {"cp_code": code, "parent_cp_code": item_parent(code), "level": item_level(code), **row}
        )

    def aggregate(code: str) -> dict[str, Any]:
        if code not in weights or code not in index or code not in rates:
            raise ValueError(f"{code}: Eurostat's aggregate is missing from a cube")
        bg, en = AGGREGATE_NAMES[code]
        return _row(
            code,
            index=index[code],
            rates=rates[code],
            weight_per_mille=weights[code],
            label=rate_cube.labels.get(code, ""),
            names=(bg, en, True),
            opened=opened,
        )

    pairs = []
    for left, right in AGGREGATE_PAIRS:
        pairs.append({**aggregate(left), "pair": right})
        pairs.append({**aggregate(right), "pair": left})
    return {"total": {**aggregate("CP00"), "level": 0}, "aggregates": pairs, "items": items}


# ---------------------------------------------------------------------------
# Gates
# ---------------------------------------------------------------------------


def _every(payload: dict) -> list[dict]:
    return [payload["total"], *payload["aggregates"], *payload["items"]]


def validate_item_coverage(
    payload: dict,
    weighted: list[str],
    raw_index: dict[str, dict[str, float]],
    ref_period: str,
) -> None:
    """The list is the basket, and each row holds what Eurostat hold and no more.

    Three properties, each a way the page would print something untrue:

    1. **Exactly the weighted codes.** A code dropped is a price missing from a
       page that says it lists every one; a code added is one nobody's basket
       holds.
    2. **A December is published if and only if the cube has it.** A year a
       series does not reach is absent rather than filled, and one it does
       reach is not left out.
    3. **A rate where twelve months exist, none where they do not.** Eurostat
       publish no annual rate for a series younger than a year, so a code
       reaching back that far with no rate is a missing figure, and one
       carrying a rate it could not have is a figure from somewhere else.
    """
    published = [i["cp_code"] for i in payload["items"]]
    if sorted(published) != sorted(weighted) or len(set(published)) != len(published):
        raise ValidationError(
            f"items: the list is not the basket. Weighted but not published: "
            f"{sorted(set(weighted) - set(published))}; published but not weighted: "
            f"{sorted(set(published) - set(weighted))}; listed twice: "
            f"{sorted({c for c in published if published.count(c) > 1})}."
        )
    last_year = int(ref_period[:4]) - (0 if ref_period.endswith("-12") else 1)
    for row in _every(payload):
        code = row["cp_code"]
        raw = raw_index.get(code, {})
        want = {
            str(y): raw[f"{y}-12"]
            for y in range(ITEMS_INDEX_SINCE_YEAR, last_year + 1)
            if f"{y}-12" in raw
        }
        if row["index_by_year"] != want:
            raise ValidationError(
                f"items: {code} publishes Decembers {row['index_by_year']} but the cube "
                f"holds {want}. A year the series does not reach is left out, never "
                f"filled, and one it reaches is published as the cube states it."
            )
        has_year = _months_back(ref_period, 12) in raw
        if has_year != (row["annual_rate_pct"] is not None):
            raise ValidationError(
                f"items: {code} has {'no' if has_year else 'an'} annual rate but its "
                f"index {'does' if has_year else 'does not'} reach "
                f"{_months_back(ref_period, 12)}. Eurostat publish a rate exactly where "
                f"twelve months of index exist."
            )
        if row.get("status_by_period"):
            shown = {
                **{f"{y}-12": v for y, v in row["index_by_year"].items()},
                row["latest_index"]["time"]: row["latest_index"]["value"],
            }
            validate_status_flags(shown, row["status_by_period"], f"items: {code}")


def validate_item_months(
    payload: dict, raw_index: dict[str, dict[str, float]], ref_period: str
) -> None:
    """Every row at the release month, and every window unbroken.

    The reference month is the freshness half: a code Eurostat have not filled
    for this release arrives at last month and would print under this month's
    date. The contiguity half is what lets a since-December figure stand: a
    series with a hole between the December it is divided by and today stopped
    being measured in between, and a ratio across that hole is a change nobody
    priced.
    """
    for row in _every(payload):
        code = row["cp_code"]
        months = {"rate": row["ref_period"], "index": row["latest_index"]["time"]}
        stale = {k: v for k, v in months.items() if v != ref_period}
        if stale:
            raise ValidationError(
                f"items: {code} is at {stale} but the release is {ref_period}. Eurostat "
                f"have not filled it for this month; publishing would date an older "
                f"reading as current."
            )
        raw = raw_index.get(code, {})
        first = min((f"{y}-12" for y in row["index_by_year"]), default=ref_period)
        month = first
        while month < ref_period:
            if month not in raw:
                raise ValidationError(
                    f"items: {code} has no index at {month}, inside the window from "
                    f"{first} to {ref_period} its figures are divided across. A change "
                    f"across a hole is one nobody measured."
                )
            month = _months_back(month, -1)


def _children(items: list[dict]) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = {}
    for item in items:
        out.setdefault(item["parent_cp_code"], []).append(item)
    return out


def _weight_bound(n_children: int) -> float:
    # Each of n children and the parent is off by up to half a unit, plus a
    # hair for the binary sum.
    return (n_children + 1) * WEIGHT_HALF_UNIT_PCT + 1e-9


def validate_item_weights(payload: dict) -> None:
    """Each level adds up to the one above it, to the precision weights carry.

    Within ECOICOP proper, a parent IS its children, so their weights sum to its
    own within rounding: a family that does not is a level read from a
    different vintage, or a child missing. Below the subclass, Eurostat's HICP
    splits may cover part of their parent only (Bulgaria's olive oil is
    1.1‰ of vegetable oils' 3.51‰), so there the children may not EXCEED it.
    The three aggregate pairs each split the whole basket.
    """
    total = payload["total"]["weight_pct"]
    families = _children(payload["items"])
    by_code = {i["cp_code"]: i for i in payload["items"]}
    for parent, kids in families.items():
        own = total if parent == "CP00" else by_code[parent]["weight_pct"]
        summed = sum(k["weight_pct"] for k in kids)
        bound = _weight_bound(len(kids))
        partial = all(k["level"] == 5 for k in kids)
        if summed > own + bound or (not partial and summed < own - bound):
            raise ValidationError(
                f"items: {parent} weighs {own:.3f}% but its {len(kids)} children sum to "
                f"{summed:.3f}% (bound ±{bound:.4f}). "
                + (
                    "An HICP split may cover part of its parent, never more than all of it."
                    if partial
                    else "A level that does not add up to the one above it "
                    "is a different vintage or a missing child."
                )
            )
    aggregates = {a["cp_code"]: a for a in payload["aggregates"]}
    for left, right in AGGREGATE_PAIRS:
        summed = aggregates[left]["weight_pct"] + aggregates[right]["weight_pct"]
        if abs(summed - total) > _weight_bound(2):
            raise ValidationError(
                f"items: {left} and {right} sum to {summed:.3f}% of the basket, not "
                f"{total:.3f}%. Each pair is Eurostat's split of the whole."
            )


def _chain_gap(
    parent: dict,
    kids: list[dict],
    raw_index: dict[str, dict[str, float]],
    link: str,
    ref_period: str,
) -> tuple[float, float]:
    """(|published parent − rebuilt parent|, what rounding alone can explain).

    HICP chain-links every December, so within a year the parent's movement
    since the link is the weighted mean of its children's, at this year's
    weights (`validate.validate_chain_reconciliation` is the same identity for
    the divisions). The bound adds up, to first order, what two-decimal indices
    and per-mille weights can each move the two sides by, so the gate is as
    tight as the published precision allows at every depth: a flat tolerance
    loose enough for a one-child family is blind across a twenty-child one.
    """

    def ratio(code: str) -> tuple[float, float]:
        raw = raw_index[code]
        now, then = raw[ref_period], raw[link]
        return now / then, INDEX_HALF_UNIT / now + INDEX_HALF_UNIT / then

    weight = sum(k["weight_pct"] for k in kids)
    rebuilt, slack = 0.0, 0.0
    ratios = [(k["weight_pct"], *ratio(k["cp_code"])) for k in kids]
    for w, r, rel in ratios:
        rebuilt += w * r / weight
        slack += w * r * rel / weight
    for _, r, _ in ratios:
        slack += WEIGHT_HALF_UNIT_PCT * abs(r - rebuilt) / weight
    actual, rel = ratio(parent["cp_code"])
    return abs(actual - rebuilt), slack + actual * rel


def validate_item_chain(
    payload: dict, raw_index: dict[str, dict[str, float]], ref_period: str
) -> None:
    """Every complete family rebuilds its parent's movement since the link month.

    Run over each parent whose children cover it (the weights gate has already
    said which those are), and over the three aggregate pairs, which each
    rebuild the all-items index. Measured on BG's 2026 releases, every family
    at every month January to November lands inside its bound, the closest at
    0.94 of it, so the bound is the property and not a band around it.
    """
    year = int(ref_period[:4])
    link = f"{year - 1}-12"
    total = payload["total"]
    by_code = {i["cp_code"]: i for i in payload["items"]}
    families = [
        (total if parent == "CP00" else by_code[parent], kids)
        for parent, kids in _children(payload["items"]).items()
    ]
    aggregates = {a["cp_code"]: a for a in payload["aggregates"]}
    families += [(total, [aggregates[a], aggregates[b]]) for a, b in AGGREGATE_PAIRS]
    for parent, kids in families:
        if abs(sum(k["weight_pct"] for k in kids) - parent["weight_pct"]) > _weight_bound(
            len(kids)
        ):
            continue  # a partial HICP split: its children are not the whole parent
        try:
            gap, bound = _chain_gap(parent, kids, raw_index, link, ref_period)
        except KeyError as e:
            raise ValidationError(
                f"items: {parent['cp_code']}'s family has no index at {e} — cannot "
                f"rebuild it across {link}→{ref_period}."
            ) from e
        if gap > bound:
            names = ", ".join(k["cp_code"] for k in kids)
            raise ValidationError(
                f"items: {names} rebuild {parent['cp_code']}'s movement since {link} "
                f"{100 * gap:.4f} pp away from Eurostat's own, beyond the "
                f"{100 * bound:.4f} pp the published precision can explain. Their "
                f"weights and indices are not describing the same basket."
            )
