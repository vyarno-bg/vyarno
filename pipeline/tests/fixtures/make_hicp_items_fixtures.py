"""Record the HICP cubes at full depth, for the item list's tests.

Run from the repo root:

    python pipeline/tests/fixtures/make_hicp_items_fixtures.py

`make_hicp_fixtures.py` keeps the divisions and groups, which is what the
categories and the CLI need. The item list goes four levels deeper, and the
cases its gates exist for only occur down there: an HICP split covering part of
its parent (olive oil under vegetable oils), a series too young for an annual
rate (games of chance), one that starts after the long anchor. So these keep
EVERY code, at the few periods `build_items` and the gates read: the weights
year, the reference month's rate, each December the item list publishes, and
the month twelve before the reference month.

Recorded at the 2026-11 release. What they cannot hold is every month in
between, so `validate_item_months` is exercised on the shallow fixtures and on
built cases instead.
"""

from __future__ import annotations

import httpx
from make_hicp_fixtures import BASE, _trim, _write

from vyarno_pipeline.hicp_items import ITEMS_INDEX_SINCE_YEAR

REF_PERIOD = "2026-11"
WEIGHTS_YEAR = "2026"
INDEX_PERIODS = [f"{y}-12" for y in range(ITEMS_INDEX_SINCE_YEAR, 2026)] + ["2025-11", REF_PERIOD]


def main() -> None:
    with httpx.Client(timeout=180.0, follow_redirects=True) as client:

        def get(dataset: str, **params: object) -> dict:
            r = client.get(
                f"{BASE}/{dataset}", params={"format": "JSON", "lang": "EN", "geo": "BG", **params}
            )
            r.raise_for_status()
            return r.json()

        iw = get("prc_hicp_iw", lastTimePeriod=1)
        every = set(iw["dimension"]["coicop18"]["category"]["index"])
        _write("eurostat_hicp_items_iw_bg.json", _trim(iw, "coicop18", every, [WEIGHTS_YEAR]))

        rch = get("prc_hicp_minr", unit="RCH_A", sinceTimePeriod=REF_PERIOD)
        _write("eurostat_hicp_items_rch_bg.json", _trim(rch, "coicop18", every, [REF_PERIOD]))

        i15 = get("prc_hicp_minr", unit="I15", sinceTimePeriod=f"{ITEMS_INDEX_SINCE_YEAR}-01")
        _write("eurostat_hicp_items_i15_bg.json", _trim(i15, "coicop18", every, INDEX_PERIODS))

    print("wrote 3 item fixtures")


if __name__ == "__main__":
    main()
