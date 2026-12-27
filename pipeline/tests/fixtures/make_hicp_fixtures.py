"""Regenerate the committed HICP cube fixtures from live Eurostat.

Run from the repo root when Eurostat reshapes a cube or Bulgaria's group set
changes:

    python pipeline/tests/fixtures/make_hicp_fixtures.py

It writes six files next to this script, each a REAL Eurostat ND-cube
response trimmed to the codes and periods the tests need — same `id` / `size`
/ `dimension` / `value` layout the connector parses in production, so a test
that passes against them is testing the real parser, not a hand-written stub.

    eurostat_hicp_iw_bg.json       ECOICOP ver.2 item weights (prc_hicp_iw)
    eurostat_hicp_rch_bg.json      ver.2 annual rates      (prc_hicp_minr RCH_A)
    eurostat_hicp_rch_total_bg.json  the all-items rate for every month, alone
    eurostat_hicp_rch_bg_flash.json  the same cube one month on, mid-flash
    eurostat_hicp_i15_bg.json      ver.2 monthly index     (prc_hicp_minr I15)
    eurostat_hicp_inw_v1_bg.json   ARCHIVED ver.1 weights  (prc_hicp_inw)

The last one is deliberate: it is the input that produced the July-2026
cross-version bug, kept so the regression test can prove the
classification-agreement gate rejects it.

The flash cube is the other release shape the CLI has to handle, and it can
only be captured at the fortnight it describes: the all-items rate for a month
with no divisions and no index behind it yet. Regenerated outside that window
it becomes a third ordinary month, and the flash test then proves nothing while
still passing.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import httpx

from vyarno_pipeline.hicp_items import AGGREGATE_PAIRS, ITEMS_INDEX_SINCE_YEAR
from vyarno_pipeline.sources.eurostat import (
    EVERYDAY_CODES,
    HEADLINE_SINCE_YEAR,
    RATE_SINCE_YEAR,
    RENTS_CODE,
    RENTS_SINCE_YEAR,
)

BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"
HERE = Path(__file__).parent


def _months(first: str, last: str) -> list[str]:
    year, month = (int(p) for p in first.split("-"))
    out = []
    while f"{year}-{month:02d}" <= last:
        out.append(f"{year}-{month:02d}")
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)
    return out


# Periods the tests need: every December from `HEADLINE_SINCE_YEAR` (the first
# year `hicp_headline.json` carries), then EVERY month from the item list's
# first December to the newest published one, because `validate_item_months`
# refuses a window with a hole in it.
INDEX_PERIODS = [f"{y}-12" for y in range(HEADLINE_SINCE_YEAR, ITEMS_INDEX_SINCE_YEAR)] + _months(
    f"{ITEMS_INDEX_SINCE_YEAR}-12", "2026-06"
)
# And every month of the one code the payload publishes month by month.
RENT_PERIODS = _months(f"{RENTS_SINCE_YEAR}-01", INDEX_PERIODS[-1])
# The aggregate pairs `hicp_items.json` publishes beside the items.
AGGREGATES = {code for pair in AGGREGATE_PAIRS for code in pair}
RATE_PERIODS = ["2026-05", "2026-06"]
# The flash fixture adds the month Eurostat published the all-items rate for
# ahead of everything else. It is a SEPARATE file rather than a third period on
# the shared one because the shared fixture's expectations are the full release
# — 5.2% at 2026-06, thirteen divisions, an index at every month — and a flash
# month contradicts all three.
FLASH_RATE_PERIODS = [*RATE_PERIODS, "2026-07"]


def _decode(payload: dict) -> list[tuple[dict[str, str], float]]:
    """Flat `value` keys → [({dim: member}, value)], row-major, last dim fastest."""
    dims: list[str] = payload["id"]
    sizes: list[int] = payload["size"]
    inv = [{v: k for k, v in payload["dimension"][d]["category"]["index"].items()} for d in dims]

    decoded: list[tuple[dict[str, str], float]] = []
    for linear_str, val in payload["value"].items():
        rem = int(linear_str)
        idxs: list[int] = []
        for s in reversed(sizes):
            idxs.insert(0, rem % s)
            rem //= s
        decoded.append(({dims[i]: inv[i][idxs[i]] for i in range(len(dims))}, val))
    return decoded


def _trim(
    payload: dict,
    dim: str,
    keep_codes: set[str],
    keep_times: list[str],
    more_times: dict[str, list[str]] | None = None,
) -> dict:
    """Rebuild an ND-cube keeping only `keep_codes` × `keep_times`, with the
    further months `more_times` names for a code of its own."""
    more = {code: set(times) for code, times in (more_times or {}).items()}
    dims: list[str] = payload["id"]
    cats = [payload["dimension"][d]["category"] for d in dims]
    decoded = _decode(payload)

    wanted = sorted(set(keep_times).union(*more.values()))
    times = [t for t in wanted if t in payload["dimension"]["time"]["category"]["index"]]
    kept = [
        (row, val)
        for row, val in decoded
        if row[dim] in keep_codes and row["time"] in more.get(row[dim], set()).union(keep_times)
    ]
    codes = sorted({row[dim] for row, _ in kept}, key=lambda c: (c != "TOTAL", c))

    new_cats: dict[str, dict] = {}
    new_sizes: list[int] = []
    for d, cat in zip(dims, cats):
        if d == dim:
            members = codes
        elif d == "time":
            members = times
        else:
            members = list(cat["index"].keys())
        new_cats[d] = {
            "label": cat.get("label", {}).get(d, d),
            "category": {
                "index": {m: i for i, m in enumerate(members)},
                "label": {m: cat.get("label", {}).get(m, m) for m in members},
            },
        }
        new_sizes.append(len(members))

    strides: list[int] = []
    acc = 1
    for s in reversed(new_sizes):
        strides.insert(0, acc)
        acc *= s
    values: dict[str, float] = {}
    for row, val in kept:
        linear = sum(
            new_cats[d]["category"]["index"][row[d]] * strides[i] for i, d in enumerate(dims)
        )
        values[str(linear)] = val

    return {
        "version": payload.get("version", "2.0"),
        "class": "dataset",
        "label": payload["label"],
        "source": payload.get("source", "ESTAT"),
        "updated": payload.get("updated", ""),
        "value": values,
        "id": dims,
        "size": new_sizes,
        "dimension": new_cats,
    }


def _write(name: str, payload: dict) -> None:
    """Write one fixture, in the shape the committed ones already have.

    `encoding` and `newline` are both explicit because neither default is the
    same on every machine. Text mode writes in the locale encoding, which on a
    Bulgarian Windows box is cp1251 and turns the Cyrillic category labels
    `ensure_ascii=False` preserves into mojibake; and it translates "\\n" to
    `os.linesep`, which rewrites every file CRLF. Either one makes a
    regenerated fixture differ from the committed one in every line while the
    data inside it is identical — a diff nobody can review.
    """
    (HERE / name).write_text(
        json.dumps(payload, ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8",
        newline="\n",
    )


def main() -> None:
    with httpx.Client(timeout=180.0, follow_redirects=True) as client:

        def get(dataset: str, **params: object) -> dict:
            r = client.get(
                f"{BASE}/{dataset}", params={"format": "JSON", "lang": "EN", "geo": "BG", **params}
            )
            r.raise_for_status()
            return r.json()

        iw = get("prc_hicp_iw", lastTimePeriod=1)
        keep = (
            {"TOTAL"}
            | AGGREGATES
            | {
                c
                for c in iw["dimension"]["coicop18"]["category"]["index"]
                if re.fullmatch(r"CP\d{2,3}", c)
            }
        )
        _write("eurostat_hicp_iw_bg.json", _trim(iw, "coicop18", keep, ["2026"]))

        # From the first month the fixtures name rather than the last N, so a
        # run months after the capture still reaches them.
        rch = get("prc_hicp_minr", unit="RCH_A", sinceTimePeriod=RATE_PERIODS[0])
        _write("eurostat_hicp_rch_bg.json", _trim(rch, "coicop18", keep, RATE_PERIODS))

        # The flash fixture keeps the aggregates too — FOOD, NRG, SERV and the
        # rest — because a flash publishes those alongside TOTAL, and they are
        # what makes "is this month a flash?" a question rather than a lookup.
        # Trimmed to the divisions alone, the cube would say the flash month
        # holds nothing but TOTAL, and a detector keyed on "any code other than
        # the headline's" would pass here and fail on the first live flash.
        flash_codes = keep | {
            row["coicop18"] for row, _ in _decode(rch) if row["time"] == FLASH_RATE_PERIODS[-1]
        }
        _write(
            "eurostat_hicp_rch_bg_flash.json",
            _trim(rch, "coicop18", flash_codes, FLASH_RATE_PERIODS),
        )

        # The all-items rate alone, as `fetch_hicp_rate_history` asks for it.
        since = f"{RATE_SINCE_YEAR}-01"
        every = get("prc_hicp_minr", unit="RCH_A", coicop18="TOTAL", sinceTimePeriod=since)
        months = _months(since, RATE_PERIODS[-1])
        _write("eurostat_hicp_rch_total_bg.json", _trim(every, "coicop18", {"TOTAL"}, months))

        i15 = get("prc_hicp_minr", unit="I15", sinceTimePeriod=f"{HEADLINE_SINCE_YEAR}-01")
        kept = keep | set(EVERYDAY_CODES)
        rents = {RENTS_CODE: RENT_PERIODS}
        _write("eurostat_hicp_i15_bg.json", _trim(i15, "coicop18", kept, INDEX_PERIODS, rents))

        inw = get("prc_hicp_inw", lastTimePeriod=1)
        keep_v1 = {"CP00"} | {
            c
            for c in inw["dimension"]["coicop"]["category"]["index"]
            if re.fullmatch(r"CP\d{2}", c)
        }
        _write("eurostat_hicp_inw_v1_bg.json", _trim(inw, "coicop", keep_v1, ["2025"]))

    print("wrote 6 fixtures to", HERE)


if __name__ == "__main__":
    main()
