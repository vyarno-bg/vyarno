"""Tests for the CLI entry point.

We mock httpx via respx so the full refresh path runs without network. The
canned responses are REAL trimmed Eurostat cubes (see
`fixtures/make_hicp_fixtures.py`), so these exercise the actual parser,
the actual ver.2 labels and the actual BG weights — not a stub that merely
resembles them.

The failure-mode tests mutate a copy of a fixture, which means each one
describes a specific way upstream can break and proves the CLI exits with
the documented code (2 = input/transform, 3 = gate, 4 = network).
"""

import json
from datetime import date
from pathlib import Path

import httpx
import pytest
import respx
from click.testing import CliRunner

from vyarno_pipeline import cli, clock
from vyarno_pipeline.cli import _completed_years, main
from vyarno_pipeline.sources.eurostat import _to_cube

FIXTURES = Path(__file__).parent / "fixtures"
MINR_URL = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr"
IW_URL = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_iw"
INW_V1_URL = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_inw"


def _fixture(name: str) -> dict:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


#: The fixture cubes were captured in mid-2026 and end at 2026-06, so the run
#: that reads them is a 2026 run. Read off the wall clock instead, every test
#: here that reaches the coverage gate starts demanding a December the capture
#: can never hold, on the first of January.
CAPTURED = date(2026, 7, 20)


@pytest.fixture(autouse=True)
def _run_on_the_day_the_cubes_were_captured(monkeypatch):
    monkeypatch.setattr(clock, "today", lambda: CAPTURED)


@pytest.fixture
def cubes() -> dict[str, dict]:
    """Fresh, independently mutable copies of the live cubes."""
    return {
        "rch": _fixture("eurostat_hicp_rch_bg.json"),
        "history": _fixture("eurostat_hicp_rch_total_bg.json"),
        "i15": _fixture("eurostat_hicp_i15_bg.json"),
        "iw": _fixture("eurostat_hicp_iw_bg.json"),
    }


def _rates(request, cubes: dict[str, dict]) -> dict:
    """The rate cube a call asks for: every code's last months, or one code's history.

    Upstream both are one cube, so the history takes the all-items cells of the
    other: a test that moves the headline moves the month drawn under it.
    """
    if request.url.params.get("coicop18") != "TOTAL":
        return cubes["rch"]
    history = json.loads(json.dumps(cubes["history"]))
    months = history["dimension"]["time"]["category"]["index"]
    for row in _to_cube(cubes["rch"], "prc_hicp_minr").rows:
        if row["coicop"] == "CP00":
            history["value"][str(months.setdefault(row["time"], len(months)))] = row["value"]
    history["size"][history["id"].index("time")] = len(months)
    return history


def _link_check(request) -> bool:
    """The gate asks for the published address, and only the connector for JSON."""
    return "format" not in request.url.params


def _mock(cubes: dict[str, dict], *, rate_side_effect=None) -> None:
    """Route prc_hicp_minr by its `unit` filter, and prc_hicp_iw to the weights."""

    def minr(request):
        if request.url.params["unit"] == "RCH_A":
            if rate_side_effect is not None:
                return rate_side_effect(request)
            return httpx.Response(200, json=_rates(request, cubes))
        return httpx.Response(200, json=cubes["i15"])

    respx.get(MINR_URL).mock(side_effect=minr)
    respx.get(IW_URL).mock(return_value=httpx.Response(200, json=cubes["iw"]))


def _set_value(cube: dict, code: str, new_value: float) -> None:
    """Overwrite every observation for one COICOP code, in place."""
    dims: list[str] = cube["id"]
    sizes: list[int] = cube["size"]
    dim = "coicop" if "coicop" in dims else "coicop18"
    axis = dims.index(dim)
    stride = 1
    for s in sizes[axis + 1 :]:
        stride *= s
    target = cube["dimension"][dim]["category"]["index"][code]
    for key in list(cube["value"]):
        if (int(key) // stride) % sizes[axis] == target:
            cube["value"][key] = new_value


def _value(cube: dict, code: str) -> float:
    """One COICOP code's observation, from a cube that holds a single period."""
    probe = json.loads(json.dumps(cube))
    _set_value(probe, code, float("inf"))
    (key,) = (k for k, v in probe["value"].items() if v == float("inf"))
    return cube["value"][key]


def _run(tmp_path: Path, *extra: str):
    return CliRunner().invoke(
        main,
        ["refresh", "--source", "hicp", "--out", str(tmp_path), *extra],
    )


# ---------------------------------------------------------------------------
# Happy path
# ---------------------------------------------------------------------------


@respx.mock
def test_refresh_hicp_publishes_thirteen_divisions_with_their_groups(tmp_path: Path, cubes):
    """End-to-end on real BG data: weights + rates + index → 13 divisions,
    each with its ECOICOP level-2 groups → both files on disk."""
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 0, f"CLI failed:\n{result.output}"
    payload = json.loads((tmp_path / "hicp_categories.json").read_text(encoding="utf-8"))
    codes = [c["cp_code"] for c in payload["categories"]]
    assert codes == [f"CP{n:02d}" for n in range(1, 14)]
    assert sum(len(c["groups"]) for c in payload["categories"]) >= 40
    assert all(c["groups"] for c in payload["categories"]), "every division drills down"
    assert (tmp_path / "hicp_headline.json").exists()


@respx.mock
def test_published_cp12_is_insurance_and_cp13_exists(tmp_path: Path, cubes):
    """Every row describes one bucket, and CP13 is published.

    Joined across classification versions, a CP12 card carries the ver.1
    *Miscellaneous* weight (5.898%) beside the ver.2 *Insurance* rate (3.9%),
    and CP13 — personal care and other services, 4.4% of the basket — is not
    published at all.
    """
    _mock(cubes)

    assert _run(tmp_path, "--skip-link-check").exit_code == 0
    cats = {
        c["cp_code"]: c
        for c in json.loads((tmp_path / "hicp_categories.json").read_text(encoding="utf-8"))[
            "categories"
        ]
    }

    cp12 = cats["CP12"]
    assert cp12["eurostat_label"] == "Insurance and financial services"
    assert cp12["weight_pct"] < 3.0, "the ver.1 Miscellaneous weight was 5.898%"
    assert "insurance" in cp12["en_name"].lower()

    cp13 = cats["CP13"]
    assert cp13["eurostat_label"].startswith("Personal care")
    assert cp13["weight_pct"] > 3.0
    # CP12 and CP13 together are what ver.1's single CP12 covered.
    assert cp12["weight_pct"] + cp13["weight_pct"] == pytest.approx(5.84, abs=0.3)


@respx.mock
def test_published_envelope_names_both_ver2_datasets(tmp_path: Path, cubes):
    """The classification block is the provenance a future reader checks when
    they wonder whether weights and rates are on the same version."""
    _mock(cubes)

    assert _run(tmp_path, "--skip-link-check").exit_code == 0
    payload = json.loads((tmp_path / "hicp_categories.json").read_text(encoding="utf-8"))

    c = payload["classification"]
    assert c["version"] == "ECOICOP ver.2"
    assert c["coicop_dim"] == "coicop18"
    assert c["division_count"] == 13
    assert c["rates_dataset"] == "prc_hicp_minr"
    assert c["weights_dataset"] == "prc_hicp_iw"
    assert c["weights_ref_year"] == "2026"
    assert all(cat["dataset"] == "prc_hicp_minr+prc_hicp_iw" for cat in payload["categories"])


@respx.mock
def test_refresh_hicp_publishes_the_headline_from_cp00_at_its_own_month(tmp_path: Path, cubes):
    """The headline must be TOTAL's own latest RCH_A reading, not a category's.

    Publishing a category rate as the all-items headline would be the single
    most visible wrong number on the site, and no reconciliation gate can
    catch it (they compare against whatever headline is passed).
    """
    _mock(cubes)

    assert _run(tmp_path, "--skip-link-check").exit_code == 0
    headline = json.loads((tmp_path / "hicp_headline.json").read_text(encoding="utf-8"))
    assert headline["headline_rate_pct"] == pytest.approx(5.2)
    assert headline["ref_period"] == "2026-06"
    # Written on both shapes, so a consumer never has to read an absent key as
    # "not a flash" — which is also what an envelope predating the field means.
    assert headline["is_flash"] is False

    # …and the categories payload carries the SAME month. One cube, one call,
    # one month: were these to disagree, the site's data panel would date two
    # payloads from a single refresh differently and one would be wrong. Asserted
    # here because it is the wiring into both writers that can drift.
    categories = json.loads((tmp_path / "hicp_categories.json").read_text(encoding="utf-8"))
    assert categories["ref_period"] == headline["ref_period"]
    assert {c["ref_period"] for c in categories["categories"]} == {headline["ref_period"]}


@respx.mock
def test_refresh_hicp_carries_the_headline_index_back_to_2000(tmp_path: Path, cubes):
    """`/inflacia/` offers every year from 2000; the basket's rows still start at 2003.

    The values are the cube's own, typed out here: December 2005 is what the
    page divides by for its opening example, for the whole basket and for bread.
    """
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 0, result.output
    headline = json.loads((tmp_path / "hicp_headline.json").read_text(encoding="utf-8"))
    years = [str(y) for y in range(2000, 2026)]
    assert list(headline["index_by_year"]) == years
    assert (headline["index_by_year"]["2000"], headline["index_by_year"]["2005"]) == (57.03, 73.2)
    assert headline["api_url_index"].endswith("coicop18=TOTAL&unit=I15&sinceTimePeriod=2000-01")
    bread, fuel = headline["everyday"]
    assert (bread["cp_code"], fuel["cp_code"]) == ("CP0111", "CP0722")
    assert (bread["index_by_year"]["2005"], fuel["index_by_year"]["2005"]) == (57.52, 83.7)
    for row in (bread, fuel):
        assert list(row["index_by_year"]) == years
        assert row["latest_index"]["time"] == headline["latest_index"]["time"]

    categories = json.loads((tmp_path / "hicp_categories.json").read_text(encoding="utf-8"))
    assert {min(c["index_by_year"]) for c in categories["categories"]} == {"2003"}


@respx.mock
def test_rents_are_published_for_every_month_since_2010(tmp_path: Path, cubes):
    """What `/market/` draws, ending on the reading its own row carries."""
    _mock(cubes)

    assert _run(tmp_path, "--skip-link-check").exit_code == 0
    payload = json.loads((tmp_path / "hicp_categories.json").read_text(encoding="utf-8"))
    rents = payload["rents"]
    months = rents["index_by_period"]
    row = next(
        g for c in payload["categories"] for g in c["groups"] if g["cp_code"] == rents["cp_code"]
    )
    assert (rents["cp_code"], rents["index_base_year"]) == ("CP041", row["index_base_year"])
    assert (min(months), max(months), len(months)) == ("2010-01", "2026-06", 198)
    assert months["2026-06"] == row["latest_index"]["value"]
    assert months["2024-12"] == row["index_by_year"]["2024"]
    assert rents["api_url_index"] == row["api_url_index"]


@respx.mock
def test_rents_with_a_month_missing_are_not_published(tmp_path: Path, cubes, monkeypatch):
    _mock(cubes)
    real = cli.fetch_hicp_index_bg

    def fetch(**kwargs):
        cube = real(**kwargs)
        gone = ("CP041", "2015-07")
        return cube._replace(rows=[r for r in cube.rows if (r["coicop"], r["time"]) != gone])

    monkeypatch.setattr(cli, "fetch_hicp_index_bg", fetch)
    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "rents: 2010-01..2026-06 is off by ['2015-07']" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_the_headline_carries_its_rate_for_every_month_since_2020(tmp_path: Path, cubes):
    """What a new month is drawn against. September 2022, the peak, typed out."""
    _mock(cubes)

    assert _run(tmp_path, "--skip-link-check").exit_code == 0
    headline = json.loads((tmp_path / "hicp_headline.json").read_text(encoding="utf-8"))
    rates = headline["rate_by_period"]
    assert (min(rates), max(rates), len(rates)) == ("2020-01", "2026-06", 78)
    assert (rates["2022-09"], rates["2026-06"]) == (15.6, headline["headline_rate_pct"])
    assert headline["api_url"].endswith("coicop18=TOTAL&unit=RCH_A&sinceTimePeriod=2020-01")


@pytest.mark.parametrize(
    ("month", "value", "said"),
    [
        ("2022-09", None, "is off by ['2022-09']"),
        ("2026-06", None, "is off by ['2026-06']"),
        ("2026-06", 5.3, "5.3% at 2026-06 and the headline 5.2%"),
    ],
)
@respx.mock
def test_a_rate_history_with_a_hole_or_from_another_release_is_not_published(
    tmp_path: Path, cubes, monkeypatch, month: str, value: float | None, said: str
):
    _mock(cubes)
    real = cli.fetch_hicp_rate_history

    def fetch(**kwargs):
        cube = real(**kwargs)
        rows = [r for r in cube.rows if r["time"] != month]
        gone = next(r for r in cube.rows if r["time"] == month)
        return cube._replace(rows=rows + ([{**gone, "value": value}] if value else []))

    monkeypatch.setattr(cli, "fetch_hicp_rate_history", fetch)
    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert said in result.output
    assert not (tmp_path / "hicp_headline.json").exists()


@pytest.mark.parametrize(
    ("code", "month", "said"),
    [
        ("TOTAL", "2001-12", "CP00 carries 2000..2025, missing [2001]"),
        ("CP0722", "2011-12", "CP0722 carries 2000..2025, missing [2011]"),
        ("CP0111", "2026-06", "CP0111 ends at 2026-05 and the all-items index at 2026-06"),
    ],
)
@respx.mock
def test_a_year_or_a_month_missing_beside_the_headline_stops_the_release(
    tmp_path: Path, cubes, code: str, month: str, said: str
):
    """A hole is a year a reader picks and gets nothing for; a row a month behind
    is a second «now» in one table. No other gate reads any of the three."""
    _drop_month(cubes["i15"], code, month)
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert said in result.output
    assert not (tmp_path / "hicp_headline.json").exists()


@respx.mock
def test_refresh_hicp_publishes_every_item_the_basket_weights(tmp_path: Path, cubes):
    """The item list rides the same three cubes, so it is at the headline's month.

    The shared fixtures stop at the groups, which makes them a basket of
    divisions and groups as far as the list can tell: every weighted code, the
    aggregate pairs and the total, each at 2026-06 with its Decembers from 2020.
    """
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 0, result.output
    items = json.loads((tmp_path / "hicp_items.json").read_text(encoding="utf-8"))
    weighted = sorted(
        c for c, v in _weights(cubes["iw"]).items() if c != "TOTAL" and c.startswith("CP") and v > 0
    )
    assert [i["cp_code"] for i in items["items"]] == weighted
    assert items["ref_period"] == "2026-06"
    assert items["total"]["latest_index"]["time"] == "2026-06"
    assert {a["cp_code"] for a in items["aggregates"]} == {
        "GD",
        "SERV",
        "NRG",
        "TOT_X_NRG",
        "AP",
        "TOT_X_AP",
    }
    years = ["2020", "2021", "2022", "2023", "2024", "2025"]
    assert all(list(i["index_by_year"]) == years for i in items["items"])
    for gate in ("item coverage", "item months", "item weights", "item chain"):
        assert gate in result.output


def _weights(cube: dict) -> dict[str, float]:
    codes = {i: c for c, i in cube["dimension"]["coicop18"]["category"]["index"].items()}
    axis = cube["id"].index("coicop18")
    stride = 1
    for s in cube["size"][axis + 1 :]:
        stride *= s
    return {codes[(int(k) // stride) % cube["size"][axis]]: v for k, v in cube["value"].items()}


def _drop_month(cube: dict, code: str, month: str) -> None:
    """Delete one code's reading at one month, as a cube with a hole returns it."""
    ids = cube["id"]
    index = {d: cube["dimension"][d]["category"]["index"] for d in ids}
    strides = [1] * len(ids)
    for i in range(len(ids) - 2, -1, -1):
        strides[i] = strides[i + 1] * cube["size"][i + 1]
    want = {"coicop18": index["coicop18"][code], "time": index["time"][month]}
    for key in list(cube["value"]):
        at = {d: (int(key) // strides[i]) % cube["size"][i] for i, d in enumerate(ids)}
        if all(at[d] == v for d, v in want.items()):
            del cube["value"][key]


@respx.mock
def test_a_hole_inside_an_items_window_stops_the_whole_release(tmp_path: Path, cubes):
    """One group missing April 2023 leaves every Eurostat figure intact and makes
    its since-2020 change a ratio across a month nobody priced. The run stops
    before writing anything: the item list is one of the release's three files."""
    _drop_month(cubes["i15"], "CP072", "2023-04")
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "CP072 has no index at 2023-04" in result.output
    for name in ("hicp_items.json", "hicp_categories.json", "hicp_headline.json"):
        assert not (tmp_path / name).exists(), name


# ---------------------------------------------------------------------------
# The flash release
# ---------------------------------------------------------------------------


@respx.mock
def test_refresh_publishes_a_flash_headline_and_leaves_the_categories_alone(tmp_path: Path, cubes):
    """Eurostat's flash carries the all-items rate alone, about two weeks early.

    `eurostat_hicp_rch_bg_flash.json` is the real cube at that moment: 2026-07
    holds TOTAL 4.1 and nothing else, while the divisions and the whole index
    cube are still at 2026-06. The run must publish the headline at its own
    month and stop there — writing divisions would mean publishing June's rates
    under a July date, and the categories file on disk is a complete, correct
    June payload that the flash gives no reason to touch.
    """
    cubes["rch"] = _fixture("eurostat_hicp_rch_bg_flash.json")
    # A previous full release, already on disk. Byte-compared afterwards rather
    # than checked for absence: the failure this guards against is a rewrite
    # that moves `as_of` forward while every figure inside stays June's, and a
    # file that merely EXISTS afterwards would pass an existence check.
    stale = tmp_path / "hicp_categories.json"
    stale.write_text('{"ref_period": "2026-06", "categories": []}\n', encoding="utf-8")
    before = stale.read_bytes()
    stale_items = tmp_path / "hicp_items.json"
    stale_items.write_text('{"ref_period": "2026-06", "items": []}\n', encoding="utf-8")
    before_items = stale_items.read_bytes()
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 0, result.output
    headline = json.loads((tmp_path / "hicp_headline.json").read_text(encoding="utf-8"))
    assert headline["headline_rate_pct"] == pytest.approx(4.1)
    assert headline["ref_period"] == "2026-07"
    assert stale.read_bytes() == before, "the flash rewrote hicp_categories.json"
    assert stale_items.read_bytes() == before_items, "the flash rewrote hicp_items.json"

    # The index stays at the last month Eurostat published one for, naming that
    # month itself. Dropping the key would send the SPA to its fallback, which
    # rebuilds the since-2020 cumulative from the divisions — a different number
    # under prose that tells the reader the official index failed to load.
    assert headline["latest_index"] == {"time": "2026-06", "value": pytest.approx(148.86)}
    assert headline["index_by_year"]["2020"] == pytest.approx(106.43)
    assert {row["latest_index"]["time"] for row in headline["everyday"]} == {"2026-06"}
    assert "FLASH" in headline["notes"], "the payload does not say the two months differ on purpose"
    # The field the site reads. The note above is prose for whoever opens the
    # JSON; this is what puts «експресна оценка» on the banner, and a run that
    # writes one without the other leaves the page stating an estimate as
    # settled while the payload explains itself to nobody who renders it.
    assert headline["is_flash"] is True
    assert headline["rate_by_period"]["2026-07"] == headline["headline_rate_pct"]

    # Gates 1, 5 and 6 keep their inputs on this path; 2, 3 and 4 do not.
    assert "classification agreement" in result.output
    assert "coverage" in result.output
    assert "SKIPPED" in result.output and "chain reconciliation" in result.output
    assert "GATE FAILED" not in result.output


@respx.mock
def test_a_missing_index_month_is_not_mistaken_for_a_flash(tmp_path: Path, cubes):
    """The detection needs BOTH halves, and this is the half that earns the second.

    Delete the headline's month from the index cube of a FULL release and the
    first condition — "no index at the headline's month" — holds on its own. If
    that were the whole test, a cube that lost a month upstream would be read as
    a flash and skip the three gates that exist to notice, publishing a headline
    nothing had reconciled. The divisions still carry 2026-06, so it is not a
    flash, and gate 2 fires exactly as it does for any other broken index.
    """
    cube = cubes["i15"]
    tcat = cube["dimension"]["time"]["category"]
    time_axis = cube["id"].index("time")
    stride = 1
    for s in cube["size"][time_axis + 1 :]:
        stride *= s
    dropped = tcat["index"]["2026-06"]
    n_time = cube["size"][time_axis]
    cube["value"] = {
        k: v for k, v in cube["value"].items() if (int(k) // stride) % n_time != dropped
    }
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "FLASH" not in result.output
    assert "chain reconciliation" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


# ---------------------------------------------------------------------------
# Gate failures — every one of these must leave the published files untouched
# ---------------------------------------------------------------------------


@respx.mock
def test_refresh_aborts_when_the_weights_cube_is_the_archived_ver1_one(tmp_path: Path, cubes):
    """THE regression. Point the weights fetch at `prc_hicp_inw` (ECOICOP
    ver.1) and the refresh must die before anything is written.

    This is the exact configuration that shipped: ver.1 weights joined to
    ver.2 rates by raw CP code. Exit 2 — the response fails its shape check
    (`coicop`, not `coicop18`) before any gate even runs.
    """
    cubes["iw"] = _fixture("eurostat_hicp_inw_v1_bg.json")
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 2, result.output
    assert "coicop18" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_aborts_when_a_code_means_different_things_in_the_two_cubes(tmp_path: Path, cubes):
    """The label half of the same regression, isolated: same dimension name,
    but the weights cube calls CP12 by its ver.1 name."""
    cubes["iw"]["dimension"]["coicop18"]["category"]["label"]["CP12"] = (
        "Miscellaneous goods and services"
    )
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "GATE FAILED" in result.output
    assert "CP12" in result.output
    assert "Insurance and financial services" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_aborts_when_the_weights_vintage_lags_the_rates(tmp_path: Path, cubes):
    """HICP re-weights every January, and the new weights come with January's
    full release in late February. If its rates load first, publishing them on
    last year's weights would mix baskets."""
    tcat = cubes["iw"]["dimension"]["time"]["category"]
    tcat["index"] = {"2025": 0}
    tcat["label"] = {"2025": "2025"}
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "vintage" in result.output or "2025" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_aborts_when_a_division_stops_reconciling(tmp_path: Path, cubes):
    """Corrupt one division's index and the chain gate must catch it: the
    divisions stop rebuilding Eurostat's own all-items movement."""
    _set_value(cubes["i15"], "CP07", 100.0)  # flat transport index
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "chain reconciliation" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_aborts_when_the_basket_weights_do_not_sum_to_100(tmp_path: Path, cubes):
    """A basket that doesn't sum means the weight cube changed shape.

    Publishing anyway would silently rescale every personal-inflation number.
    This is an input-shape failure, so exit 2 — checked before the transform
    runs, so the operator gets a sentence rather than a pydantic traceback.
    """
    _set_value(cubes["iw"], "CP01", 115.0)  # half of BG's real food weight
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 2, result.output
    assert "weights sum to" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
@pytest.mark.parametrize(("off_by_pp", "refused"), [(0.4, False), (0.6, True)])
def test_the_basket_may_miss_100_by_half_a_point_and_no_further(
    tmp_path: Path, cubes, off_by_pp: float, refused: bool
):
    """The test above is 11 points out, which a band ten times wider still refuses.

    Inside the band the run goes on to the gates, and they are what stop a
    basket this far from 100: exit 3 there, where the shape check is exit 2.
    """
    per_mille = _value(cubes["iw"], "CP01") + off_by_pp * 10
    _set_value(cubes["iw"], "CP01", per_mille)
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert ("basket weights sum to" in result.output) is refused, result.output
    assert result.exit_code == (2 if refused else 3), result.output
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_aborts_when_the_headline_diverges_from_the_basket(tmp_path: Path, cubes):
    """Σ(w·r) is a loose band, but a headline a full point away from the
    basket means the two are not the same vintage or the same country."""
    _set_value(cubes["rch"], "TOTAL", 12.0)
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "basket sum" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_aborts_when_a_divisions_groups_stop_adding_up_to_it(tmp_path: Path, cubes):
    """One group's weight goes missing and every division still sums to 100.

    Gates 2 and 3 read the divisions alone and pass, so this is the only thing
    between the reader and a food division that shrinks when it is opened.
    """
    _set_value(cubes["iw"], "CP011", 1.0)
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "GATE FAILED: groups: CP01" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_aborts_on_coverage_failure(tmp_path: Path, cubes):
    """Punch a hole in the middle of the index and the coverage gate must
    fail: 2022 would render as a broken anchor in the year dropdown.

    One year and only one. Every other reading stays, so the earlier gates pass
    on their own inputs and this one is what actually fires — dropping the
    floor year or the chain link would abort in the transform instead, and the
    test would go green on the wrong failure.
    """
    cube = cubes["i15"]
    tcat = cube["dimension"]["time"]["category"]
    dropped = {tcat["index"]["2022-12"]}
    time_axis = cube["id"].index("time")
    stride = 1
    for s in cube["size"][time_axis + 1 :]:
        stride *= s
    n_time = cube["size"][time_axis]
    cube["value"] = {
        k: v for k, v in cube["value"].items() if (int(k) // stride) % n_time not in dropped
    }
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "coverage" in result.output.lower()
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
@pytest.mark.parametrize(
    ("code", "half_a_point_off"),
    # A group of the basket, and a row only the list on `/ceni/` carries.
    [("CP011", 2.7), ("SERV", 8.9)],
)
def test_a_believable_rate_that_is_not_the_row_s_own_refuses_the_publish(
    tmp_path: Path, cubes, code: str, half_a_point_off: float
):
    """Half a point on one row moves no basket sum anybody would notice."""
    _set_value(cubes["rch"], code, half_a_point_off)
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert f"rate from index: {code}" in result.output
    assert not (tmp_path / "hicp_categories.json").exists()


def _drop_cell(cube: dict, code: str, period: str) -> None:
    """Remove one code's observation at one month, leaving every other cell."""
    dims, sizes = cube["id"], cube["size"]
    strides = [1] * len(dims)
    for i in range(len(dims) - 2, -1, -1):
        strides[i] = strides[i + 1] * sizes[i + 1]
    pinned = {
        dims.index("coicop18"): cube["dimension"]["coicop18"]["category"]["index"][code],
        dims.index("time"): cube["dimension"]["time"]["category"]["index"][period],
    }
    cube["value"] = {
        k: v
        for k, v in cube["value"].items()
        if any((int(k) // strides[axis]) % sizes[axis] != at for axis, at in pinned.items())
    }


@respx.mock
@pytest.mark.parametrize(
    ("cube", "code", "named"),
    [
        # A division's rate a month behind: the basket sum absorbs one
        # believable rate, and the chain gate reads indices, not rates.
        ("rch", "CP05", "CP05 is at {'rate': '2026-05'}"),
        # A group's index a month behind: no other gate reads a group's months.
        ("i15", "CP011", "CP011 (group of CP01) is at {'index': '2026-05'}"),
    ],
)
def test_a_code_eurostat_has_not_filled_for_the_month_refuses_the_publish(
    tmp_path: Path, cubes, cube: str, code: str, named: str
):
    """The transform takes each code's newest reading, so without this gate a
    code missing the release month is published with last month's figure under
    this month's `ref_period`, and the run exits 0."""
    _drop_cell(cubes[cube], code, "2026-06")
    _mock(cubes)

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert named in result.output
    assert not (tmp_path / "hicp_categories.json").exists()
    assert not (tmp_path / "hicp_headline.json").exists()


def test_a_year_counts_as_completed_once_its_december_is_published() -> None:
    """Eurostat publishes December in mid-January. Until it does, last year is
    still the partial one; from February a December that never arrived is the
    gate's business, not a reason to ask for less."""
    through_2025 = dict.fromkeys(range(2003, 2026), 100.0)
    through_2026 = {**through_2025, 2026: 100.0}

    assert _completed_years(2003, date(2026, 7, 20), through_2025)[-1] == 2025
    assert _completed_years(2003, date(2027, 1, 7), through_2025)[-1] == 2025
    assert _completed_years(2003, date(2027, 1, 20), through_2026)[-1] == 2026
    assert _completed_years(2003, date(2027, 2, 3), through_2025)[-1] == 2026
    assert _completed_years(2003, date(2027, 1, 7), through_2025)[0] == 2003


@respx.mock
def test_a_january_run_publishes_before_eurostat_has_released_december(
    tmp_path: Path, cubes, monkeypatch
):
    """The capture holds no 2026-12, which is what every run between New Year
    and Eurostat's full December release sees. Demanding 2026 by the calendar
    exited 3 on correct data, and the December flash went with it."""
    _mock(cubes)
    monkeypatch.setattr(clock, "today", lambda: date(2027, 1, 7))

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 0, f"CLI failed:\n{result.output}"
    assert "every completed year 2003→2025" in result.output


@respx.mock
def test_a_december_still_missing_in_february_fails_coverage(tmp_path: Path, cubes, monkeypatch):
    _mock(cubes)
    monkeypatch.setattr(clock, "today", lambda: date(2027, 2, 3))

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 3, result.output
    assert "coverage" in result.output and "[2026]" in result.output


@respx.mock
def test_refresh_link_gate_rejects_a_200_with_an_error_body(tmp_path: Path, cubes):
    """The link gate runs for real when --skip-link-check is absent.

    Eurostat answers 200 with an error payload when rate-limited, so the gate
    inspects the body. The data fetch succeeds; the link-check requests (which
    re-request each published RCH_A api_url, and therefore carry a coicop18
    filter the bulk fetch does not) get the error payload.
    """

    def rate_side_effect(request):
        if _link_check(request):
            return httpx.Response(200, json={"error": "Too Many Requests"})
        return httpx.Response(200, json=_rates(request, cubes))

    _mock(cubes, rate_side_effect=rate_side_effect)

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "link" in result.output.lower()
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_link_gate_covers_the_INDEX_extract_the_ui_actually_links_to(tmp_path: Path, cubes):
    """The "↗" the user clicks is the index extract at a year anchor.

    A gate checking only `api_url` covers the RCH_A extract — 13 of the 118
    URLs we publish — while the SPA's verify link resolves to `api_url_index`
    whenever the anchor is a year, and every one of the 46 group rows carries
    its own pair. A provenance gate that skips the links the reader clicks is
    not gating provenance.

    Here ONLY the I15 link-check calls return an error body, and the refresh
    must still fail.
    """

    def index_only_error(request):
        # Link-check calls carry a single-code coicop18 filter; the bulk
        # index fetch does not. The headline's TOTAL pair has its own test.
        code = request.url.params.get("coicop18", "")
        if code.startswith("CP") and request.url.params["unit"] == "I15":
            return httpx.Response(200, json={"error": "Too Many Requests"})
        return None

    def minr(request):
        if request.url.params["unit"] == "RCH_A":
            return httpx.Response(200, json=_rates(request, cubes))
        return index_only_error(request) or httpx.Response(200, json=cubes["i15"])

    respx.get(MINR_URL).mock(side_effect=minr)
    respx.get(IW_URL).mock(return_value=httpx.Response(200, json=cubes["iw"]))

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "link" in result.output.lower()
    assert "unit=I15" in result.output, "the gate failed on something, but not on the index extract"
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_link_gate_reaches_the_group_rows_too(tmp_path: Path, cubes):
    """46 group rows each publish their own two links, and the drill-down
    renders them. Only the group (5-character CPnnn) link-checks fail here."""

    def minr(request):
        code = request.url.params.get("coicop18", "")
        if code.startswith("CP") and len(code) > 4:  # a group link-check, e.g. CP072
            return httpx.Response(200, json={"error": "Too Many Requests"})
        if request.url.params["unit"] == "RCH_A":
            return httpx.Response(200, json=_rates(request, cubes))
        return httpx.Response(200, json=cubes["i15"])

    respx.get(MINR_URL).mock(side_effect=minr)
    respx.get(IW_URL).mock(return_value=httpx.Response(200, json=cubes["iw"]))

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "link" in result.output.lower()
    assert not (tmp_path / "hicp_categories.json").exists()


@respx.mock
def test_refresh_link_gate_reaches_the_headlines_own_pair(tmp_path: Path, cubes):
    """`hicp_headline.json` cites the all-items extracts, which no division or
    group row does. Only those two link-checks fail here."""

    def minr(request):
        if _link_check(request) and request.url.params.get("coicop18") == "TOTAL":
            return httpx.Response(200, json={"error": "Too Many Requests"})
        if request.url.params["unit"] == "RCH_A":
            return httpx.Response(200, json=_rates(request, cubes))
        return httpx.Response(200, json=cubes["i15"])

    respx.get(MINR_URL).mock(side_effect=minr)
    respx.get(IW_URL).mock(return_value=httpx.Response(200, json=cubes["iw"]))

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "coicop18=TOTAL" in result.output
    assert not (tmp_path / "hicp_headline.json").exists()


@respx.mock
def test_refresh_link_gate_rejects_an_EMPTY_but_well_formed_cube(tmp_path: Path, cubes):
    """A 200 with `value: {}` is a failed query, not a small dataset.

    A predicate accepting a body carrying EITHER `dimension` OR `value` lets
    a well-formed envelope with nothing in it pass (docs/data-sources.md
    §"Body-checked link validation" —
    body-checked link validation).
    """

    def minr(request):
        if _link_check(request):
            return httpx.Response(200, json={"dimension": {}, "value": {}})
        if request.url.params["unit"] == "RCH_A":
            return httpx.Response(200, json=_rates(request, cubes))
        return httpx.Response(200, json=cubes["i15"])

    respx.get(MINR_URL).mock(side_effect=minr)
    respx.get(IW_URL).mock(return_value=httpx.Response(200, json=cubes["iw"]))

    result = _run(tmp_path)

    assert result.exit_code == 3, result.output
    assert "link" in result.output.lower()


def test_is_real_estat_cube_demands_both_keys_and_a_non_empty_value() -> None:
    from vyarno_pipeline.cli import _is_real_estat_cube

    assert _is_real_estat_cube({"dimension": {"geo": {}}, "value": {"0": 5.2}})
    # Eurostat's 200-with-an-error-payload, the whole reason this is a
    # predicate and not a status-code check.
    assert not _is_real_estat_cube({"error": "Too Many Requests"})
    # Either key alone is not enough — the old check was an `or`.
    assert not _is_real_estat_cube({"value": {"0": 5.2}})
    assert not _is_real_estat_cube({"dimension": {"geo": {}}})
    # Well-formed and empty is a failed filter.
    assert not _is_real_estat_cube({"dimension": {"geo": {}}, "value": {}})
    assert not _is_real_estat_cube([])


@respx.mock
def test_refresh_exits_4_on_network_failure(tmp_path: Path, cubes):
    """A network error is exit 4, distinct from a gate failure — the runbook
    branches on the code."""
    respx.get(IW_URL).mock(side_effect=httpx.ConnectError("no route to host"))

    result = _run(tmp_path, "--skip-link-check")

    assert result.exit_code == 4, result.output
    assert "network" in result.output.lower()
