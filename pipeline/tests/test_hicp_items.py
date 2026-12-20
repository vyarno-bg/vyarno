"""The item list and its gates, on Eurostat's 2026-11 release at full depth.

The `eurostat_hicp_items_*` fixtures hold every code Eurostat publish for
Bulgaria at the periods the list reads (`make_hicp_items_fixtures.py`). Each
gate is shown passing on that release and failing on one deliberate change to
it, so a gate that stopped looking would turn its failing half green.
"""

import copy
import json
from pathlib import Path

import pytest

from vyarno_pipeline.hicp_items import (
    build_items,
    item_codes_in_basket,
    validate_item_chain,
    validate_item_coverage,
    validate_item_months,
    validate_item_names,
    validate_item_weights,
)
from vyarno_pipeline.sources.eurostat import _to_cube
from vyarno_pipeline.validate import ValidationError

FIXTURES = Path(__file__).parent / "fixtures"
REF = "2026-11"


def _cube(name: str, dataset: str):
    return _to_cube(json.loads((FIXTURES / name).read_text(encoding="utf-8")), dataset)


WEIGHTS = _cube("eurostat_hicp_items_iw_bg.json", "prc_hicp_iw")
RATES = _cube("eurostat_hicp_items_rch_bg.json", "prc_hicp_minr")
INDEX = _cube("eurostat_hicp_items_i15_bg.json", "prc_hicp_minr")
RAW: dict[str, dict[str, float]] = {}
for _r in INDEX.rows:
    RAW.setdefault(_r["coicop"], {})[_r["time"]] = float(_r["value"])
CODES = item_codes_in_basket(WEIGHTS)
BUILT = build_items(INDEX, RATES, WEIGHTS)


@pytest.fixture
def payload() -> dict:
    return copy.deepcopy(BUILT)


def _item(payload: dict, code: str) -> dict:
    return next(i for i in payload["items"] if i["cp_code"] == code)


# ---------------------------------------------------------------------------
# What is built
# ---------------------------------------------------------------------------


def test_every_weighted_code_is_listed_once_in_classification_order(payload):
    codes = [i["cp_code"] for i in payload["items"]]
    assert codes == CODES == sorted(CODES)
    assert len(codes) == 374
    levels = {lvl: sum(1 for i in payload["items"] if i["level"] == lvl) for lvl in range(1, 6)}
    assert levels == {1: 13, 2: 46, 3: 110, 4: 197, 5: 8}
    for i in payload["items"]:
        assert i["parent_cp_code"] == ("CP00" if i["level"] == 1 else i["cp_code"][:-1])


def test_the_names_are_the_regulations_except_below_it(payload):
    """Ours exactly where the regulation stops, and the tag off the English."""
    diesel = _item(payload, "CP07221")
    assert (diesel["bg_name"], diesel["en_name"], diesel["eurostat_label"]) == (
        "Дизелово гориво",
        "Diesel",
        "Diesel (ND)",
    )
    assert not diesel["names_ours"]
    ours = sorted(i["cp_code"] for i in payload["items"] if i["names_ours"])
    assert ours == sorted(i["cp_code"] for i in payload["items"] if i["level"] == 5)
    assert _item(payload, "CP011131")["bg_name"] == "Хляб"


def test_a_late_series_publishes_the_decembers_it_has_and_no_rate_it_cannot(payload):
    assert list(_item(payload, "CP01169")["index_by_year"]) == ["2024", "2025"]
    games = _item(payload, "CP0947")
    assert list(games["index_by_year"]) == ["2025"]
    assert games["annual_rate_pct"] is None
    assert "api_url" not in games, "no rate, so no rate extract to open"
    assert games["api_url_index"].endswith("coicop18=CP0947&unit=I15&sinceTimePeriod=2020-01")


def test_a_row_names_its_own_base_where_the_envelopes_is_not_true_of_it(payload):
    """Eurostat's "2015=100" reads 100 in the first month of a series opened later."""
    rows = [payload["total"], *payload["aggregates"], *payload["items"]]
    named = {
        r["cp_code"]: r["index_reference_period"] for r in rows if "index_reference_period" in r
    }
    assert named == {"CP0947": "2025-12", "CP09470": "2025-12", "CP13303": "2022-12"}
    for code, month in named.items():
        assert RAW[code][month] == 100.0
        assert min(RAW[code]) == month
    # Opened later at a level linked to the base, so the base is true of it.
    assert min(RAW["CP01169"]) == "2024-12" and RAW["CP01169"]["2024-12"] != 100.0
    # And a series reading 100 at the cube's own first month is older than the
    # request, not opened there.
    assert RAW["CP06310"][min(RAW["CP06310"])] == 100.0


def test_every_figure_is_the_cubes_own(payload):
    bread = _item(payload, "CP011131")
    assert bread["latest_index"] == {"time": REF, "value": RAW["CP011131"][REF]}
    assert bread["index_by_year"]["2025"] == RAW["CP011131"]["2025-12"]
    assert bread["weight_pct"] == 1.082


def test_the_aggregates_come_in_pairs_and_the_total_is_eurostats(payload):
    pairs = {a["cp_code"]: a["pair"] for a in payload["aggregates"]}
    assert pairs == {
        "GD": "SERV",
        "SERV": "GD",
        "NRG": "TOT_X_NRG",
        "TOT_X_NRG": "NRG",
        "AP": "TOT_X_AP",
        "TOT_X_AP": "AP",
    }
    total = payload["total"]
    assert total["cp_code"] == "CP00" and total["weight_pct"] == 100.0
    assert "coicop18=TOTAL&" in total["api_url"], "Eurostat do not know our CP00"


# ---------------------------------------------------------------------------
# The gates pass on the release...
# ---------------------------------------------------------------------------


def test_the_gates_hold_on_the_recorded_release(payload):
    validate_item_names(CODES)
    validate_item_coverage(payload, CODES, RAW, REF)
    validate_item_weights(payload)
    validate_item_chain(payload, RAW, REF)


# ---------------------------------------------------------------------------
# ...and each one fails on the change it exists for
# ---------------------------------------------------------------------------


def test_a_code_nobody_named_stops_the_run():
    with pytest.raises(ValidationError, match="CP099999"):
        validate_item_names([*CODES, "CP099999"])


def test_a_dropped_item_is_not_the_basket(payload):
    payload["items"] = [i for i in payload["items"] if i["cp_code"] != "CP07222"]
    with pytest.raises(ValidationError, match="CP07222"):
        validate_item_coverage(payload, CODES, RAW, REF)


def test_a_december_the_series_never_reached_is_not_filled(payload):
    _item(payload, "CP01169")["index_by_year"]["2020"] = 100.0
    with pytest.raises(ValidationError, match="CP01169"):
        validate_item_coverage(payload, CODES, RAW, REF)


def test_a_missing_rate_where_a_year_of_index_exists_fails(payload):
    _item(payload, "CP07221")["annual_rate_pct"] = None
    with pytest.raises(ValidationError, match="CP07221 has no annual rate"):
        validate_item_coverage(payload, CODES, RAW, REF)


def test_a_rate_for_a_series_younger_than_a_year_fails(payload):
    _item(payload, "CP0947")["annual_rate_pct"] = 2.0
    with pytest.raises(ValidationError, match="CP0947 has an annual rate"):
        validate_item_coverage(payload, CODES, RAW, REF)


def test_a_flag_letter_nobody_can_look_up_fails(payload):
    _item(payload, "CP07221")["status_by_period"] = {REF: "q"}
    with pytest.raises(ValidationError, match="CP07221"):
        validate_item_coverage(payload, CODES, RAW, REF)


def test_a_subclass_that_outweighs_its_share_breaks_its_class(payload):
    _item(payload, "CP07222")["weight_pct"] += 0.01
    with pytest.raises(ValidationError, match="CP0722 weighs"):
        validate_item_weights(payload)


def test_a_split_heavier_than_its_parent_fails(payload):
    _item(payload, "CP011513")["weight_pct"] = 0.4
    with pytest.raises(ValidationError, match="CP01151"):
        validate_item_weights(payload)


def test_a_pair_that_does_not_split_the_basket_fails(payload):
    payload["aggregates"][0]["weight_pct"] += 0.01
    with pytest.raises(ValidationError, match="GD and SERV"):
        validate_item_weights(payload)


def test_one_subclass_moved_a_percent_breaks_its_familys_chain(payload):
    raw = copy.deepcopy(RAW)
    raw["CP07222"][REF] = round(raw["CP07222"][REF] * 1.01, 2)
    with pytest.raises(ValidationError, match="CP0722's movement"):
        validate_item_chain(payload, raw, REF)


def test_the_chain_bound_admits_a_last_digit_and_nothing_like_a_real_move(payload):
    """Rounding is inside the bound; a hundredth of a point on a big family is not."""
    raw = copy.deepcopy(RAW)
    raw["CP07222"][REF] = round(raw["CP07222"][REF] + 0.01, 2)
    validate_item_chain(payload, raw, REF)
    raw["CP07222"][REF] = round(raw["CP07222"][REF] + 0.5, 2)
    with pytest.raises(ValidationError):
        validate_item_chain(payload, raw, REF)


# ---------------------------------------------------------------------------
# The months gate reads every month of a window, which these fixtures do not
# hold, so it runs on built rows
# ---------------------------------------------------------------------------


def _months_row(code: str, years: dict[str, float], latest: str) -> dict:
    return {
        "cp_code": code,
        "ref_period": latest,
        "index_by_year": years,
        "latest_index": {"time": latest, "value": 101.0},
    }


def _months_payload(*rows: dict) -> dict:
    return {"total": rows[0], "aggregates": [], "items": list(rows[1:])}


def _every_month(first: str, last: str) -> dict[str, float]:
    year, month = (int(p) for p in first.split("-"))
    out = {}
    while f"{year}-{month:02d}" <= last:
        out[f"{year}-{month:02d}"] = 100.0
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)
    return out


def test_an_unbroken_window_passes_and_a_hole_inside_it_fails():
    raw = {"CP00": _every_month("2020-12", REF), "CP07": _every_month("2024-12", REF)}
    payload = _months_payload(
        _months_row("CP00", {"2020": 100.0, "2025": 100.0}, REF),
        _months_row("CP07", {"2024": 100.0, "2025": 100.0}, REF),
    )
    validate_item_months(payload, raw, REF)
    del raw["CP07"]["2026-03"]
    with pytest.raises(ValidationError, match="CP07 has no index at 2026-03"):
        validate_item_months(payload, raw, REF)


def test_a_row_still_at_last_month_fails():
    raw = {"CP00": _every_month("2020-12", REF)}
    payload = _months_payload(_months_row("CP00", {"2020": 100.0}, "2026-10"))
    with pytest.raises(ValidationError, match="the release is 2026-11"):
        validate_item_months(payload, raw, REF)
