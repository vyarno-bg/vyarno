"""Bulgaria among the 27: the connector, transform and gates of `eu_compare.json`.

Offline, against the six cubes as Eurostat answered on 2026-12-20, each the
probe (the last few periods) and the query at the period it chose, with every
dimension left intact, and the two of `pay_history` as they answered on
2026-12-22.

A ranking has no arithmetic of ours in it, so every test here is about the
slice: which period, which members, whose EU figure, which unit. Each is a
way to publish a plausible ranking with something wrong in it.
"""

from __future__ import annotations

import copy
import json
import statistics
from datetime import date
from pathlib import Path

import httpx
import pytest
import respx
from click.testing import CliRunner

from vyarno_pipeline import cli, clock
from vyarno_pipeline.sources.eurostat import (
    EU_COMPARE,
    EU_MEMBER_STATES,
    PAY_HISTORY,
    _cube_to_rows,
    fetch_eu_compare,
    fetch_pay_history_bg,
)
from vyarno_pipeline.transform import build_eu_compare_payload
from vyarno_pipeline.validate import (
    ValidationError,
    validate_eu_compare,
    validate_eu_compare_against_site,
    validate_pay_history,
)

EUROSTAT_BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"
FIXTURES = Path(__file__).parent / "fixtures"
AS_OF = date(2026, 12, 20)

# Written out rather than read off `EU_COMPARE`, so a code changed in the
# connector is a route this file never registered instead of a fixture that
# quietly follows it.
DATASETS = {
    "inflation": "prc_hicp_minr",
    "price_level": "tec00120",
    "net_earnings": "earn_nt_net",
    "minimum_wage": "earn_mw_cur",
    "unemployment": "une_rt_m",
    "gdp_per_head": "tec00114",
}


@pytest.fixture(autouse=True)
def _run_on_the_day_the_cubes_were_captured(monkeypatch: pytest.MonkeyPatch) -> None:
    """The gate refuses a month too old for the run's date, and these never age."""
    monkeypatch.setattr(clock, "today", lambda: AS_OF)


def _fixture(key: str, probe: bool = False) -> dict:
    name = f"eurostat_eu_compare_{key}{'_probe' if probe else ''}.json"
    return json.loads((FIXTURES / name).read_text("utf-8"))


def _pay_fixture(dataset: str) -> dict:
    return json.loads((FIXTURES / f"eurostat_pay_history_{dataset}.json").read_text("utf-8"))


def _encode(template: dict, rows: list[dict]) -> dict:
    """The rows as a cube of `template`'s dimensions, so a test can add a period."""
    cube = copy.deepcopy(template)
    for dim in cube["id"]:
        seen = list(dict.fromkeys(str(r[dim]) for r in rows))
        cube["dimension"][dim]["category"]["index"] = {code: i for i, code in enumerate(seen)}
        labels = cube["dimension"][dim]["category"].get("label", {})
        cube["dimension"][dim]["category"]["label"] = {c: labels.get(c, c) for c in seen}
    cube["size"] = [len(cube["dimension"][d]["category"]["index"]) for d in cube["id"]]
    cube["value"], cube["status"] = {}, {}
    for r in rows:
        linear = 0
        for dim, size in zip(cube["id"], cube["size"], strict=True):
            linear = linear * size + cube["dimension"][dim]["category"]["index"][str(r[dim])]
        cube["value"][str(linear)] = r["value"]
        if r.get("status"):
            cube["status"][str(linear)] = r["status"]
    return cube


def _serve(responses: dict[str, tuple[dict, dict]]) -> dict[str, respx.Route]:
    """Answer each dataset's probe with its probe and a `time=` query with its cube."""

    def answer(key: str):
        probe, cube = responses[key]

        def reply(request: httpx.Request) -> httpx.Response:
            # `earn_nt_net` answers for two blocks: the ranking's net and the history's gross.
            if request.url.params.get("estruct") == "GRS":
                return httpx.Response(200, json=_pay_fixture("earn_nt_net"))
            return httpx.Response(200, json=cube if "time" in request.url.params else probe)

        return reply

    respx.get(f"{EUROSTAT_BASE}/earn_gr_nace").respond(json=_pay_fixture("earn_gr_nace"))
    return {
        key: respx.get(f"{EUROSTAT_BASE}/{DATASETS[key]}").mock(side_effect=answer(key))
        for key in responses
    }


def _live_responses() -> dict[str, tuple[dict, dict]]:
    return {key: (_fixture(key, probe=True), _fixture(key)) for key in DATASETS}


def _indicator(key: str):
    return next(i for i in EU_COMPARE if i.key == key)


@pytest.fixture
def payload() -> dict:
    with respx.mock:
        _serve(_live_responses())
        fetches = {i.key: fetch_eu_compare(i) for i in EU_COMPARE}
        history = [fetch_pay_history_bg(span) for span in PAY_HISTORY]
    return build_eu_compare_payload(fetches, history, AS_OF)


# --- the connector ----------------------------------------------------------


@respx.mock
def test_the_period_is_the_newest_that_carries_bulgaria_and_the_eu() -> None:
    """A month with Bulgaria and no EU figure is a flash, and the ranking skips it.

    The euro-area flash carries Bulgaria's rate and its euro-area neighbours'
    a fortnight before the rest; ranked, it would read as Bulgaria against a
    fifth of the EU. The probe here is the live one with such a month added.
    """
    probe = _fixture("inflation", probe=True)
    rows = _cube_to_rows(probe)
    flash = [
        {**r, "time": "2026-12", "value": r["value"] + 0.1}
        for r in rows
        if r["time"] == "2026-11" and r["geo"] in {"BG", "DE", "FR", "IT", "ES"}
    ]
    routes = _serve({"inflation": (_encode(probe, rows + flash), _fixture("inflation"))})

    fetch = fetch_eu_compare(_indicator("inflation"))

    asked = routes["inflation"].calls.last.request.url.params
    assert asked["time"] == "2026-11", "ranked a month the EU figure is not out for"
    assert "time=2026-11" in fetch.api_url, "the published link does not name its period"
    assert set(asked.get_list("geo")) == {"EU27_2020", *EU_MEMBER_STATES}


@respx.mock
def test_a_period_only_some_members_carry_is_not_the_newest() -> None:
    """Three members report November's unemployment early; the EU and Bulgaria do not."""
    routes = _serve({"unemployment": (_fixture("unemployment", True), _fixture("unemployment"))})
    fetch_eu_compare(_indicator("unemployment"))
    assert routes["unemployment"].calls.last.request.url.params["time"] == "2026-10"


@respx.mock
def test_no_period_with_both_anchors_fails_rather_than_ranking_without_them() -> None:
    probe = _fixture("price_level", probe=True)
    rows = [r for r in _cube_to_rows(probe) if r["geo"] != "EU27_2020"]
    _serve({"price_level": (_encode(probe, rows), _fixture("price_level"))})
    with pytest.raises(ValueError, match="none of the last 2 periods carries BG and EU27_2020"):
        fetch_eu_compare(_indicator("price_level"))


@respx.mock
def test_the_minimum_wage_asks_for_no_eu_figure_and_anchors_on_bulgaria() -> None:
    """Eurostat compute no EU minimum wage, so asking for one would find no period."""
    routes = _serve({"minimum_wage": (_fixture("minimum_wage", True), _fixture("minimum_wage"))})
    fetch_eu_compare(_indicator("minimum_wage"))
    asked = routes["minimum_wage"].calls.last.request.url.params
    assert asked["time"] == "2026-S2"
    assert "EU27_2020" not in asked.get_list("geo")
    assert asked.get_list("currency") == ["EUR", "PPS"]


@respx.mock
def test_a_code_that_changed_its_meaning_fails_before_a_figure_is_read() -> None:
    """`TOTAL` relabelled is a 200 with 28 plausible rates for something else."""
    cube = _fixture("inflation")
    cube["dimension"]["coicop18"]["category"]["label"]["TOTAL"] = "Food"
    _serve({"inflation": (_fixture("inflation", True), cube)})
    with pytest.raises(ValueError, match="coicop18 reads 'Food'"):
        fetch_eu_compare(_indicator("inflation"))


# --- the transform ----------------------------------------------------------


def test_a_member_without_a_figure_is_named_and_never_zero(payload: dict) -> None:
    """Malta's October unemployment was not out; it is missing, not ranked last or first."""
    block = payload["unemployment"]
    assert block["missing"] == ["MT"]
    assert "MT" not in block["values"]
    assert len(block["values"]) == 26
    assert block["values"]["BG"] == 3.4
    assert block["ref_period"] == "2026-10"


def test_the_five_without_a_minimum_wage_are_excused_and_not_missing(payload: dict) -> None:
    block = payload["minimum_wage"]
    none = {"AT", "DK", "FI", "IT", "SE"}
    assert set(block["not_applicable"]) == none
    assert block["missing"] == []
    assert not none & set(block["values"]), "a member with no minimum wage was ranked"
    assert set(block["values_pps"]) == set(block["values"])
    assert len(block["values"]) == 22
    assert block["eu"] is None
    assert (block["values"]["BG"], block["values_pps"]["BG"]) == (620.0, 993.0)


def test_the_eu_figure_is_eurostats_own_and_not_the_members_mean(payload: dict) -> None:
    """Each member counts by its weight in Eurostat's figure and equally in a mean.

    Net earnings show it plainest: a mean of the 27 sat about €1,500 under the
    EU's own 2025 figure, because the small members' wages count as much as
    Germany's in it.
    """
    block = payload["net_earnings"]
    assert block["eu"] == 29953.62
    assert statistics.mean(block["values"].values()) < block["eu"] - 1000
    assert payload["inflation"]["eu"] == 3.7
    assert payload["price_level"]["eu"] == 100.0
    assert payload["gdp_per_head"]["eu"] == 100.0


def test_every_block_links_the_query_that_returns_its_digits(payload: dict) -> None:
    for indicator in EU_COMPARE:
        block = payload[indicator.key]
        assert block["dataset"] == DATASETS[indicator.key]
        assert f"/{DATASETS[indicator.key]}?" in block["api_url"]
        assert f"time={block['ref_period']}" in block["api_url"]
        assert block["note"], f"{indicator.key} says nothing about what it measures"


def test_the_flags_eurostat_set_reach_the_payload(payload: dict) -> None:
    """2025 GDP per head is provisional for eleven members, Bulgaria not among them."""
    flags = payload["gdp_per_head"]["status"]
    assert len(flags) == 11 and set(flags.values()) == {"p"}
    assert "BG" not in flags


# --- the gates ----------------------------------------------------------------


def test_the_live_shape_passes_its_gate(payload: dict) -> None:
    validate_eu_compare(payload)


def _drop_three_more(p: dict) -> None:
    for geo in ("AT", "BE", "CY"):
        p["unemployment"]["values"].pop(geo)
    p["unemployment"]["missing"] = ["AT", "BE", "CY", "MT"]


@pytest.mark.parametrize(
    ("break_it", "says"),
    [
        (lambda p: p["inflation"]["values"].pop("BG"), "no figure for Bulgaria"),
        (lambda p: p["price_level"]["values"].pop("DE"), r"lacks \['DE'\] but names \[\]"),
        (_drop_three_more, r"lacks \['AT', 'BE', 'CY', 'MT'\]"),
        (lambda p: p["minimum_wage"]["values"].update(AT=0.0), "not a member with a figure"),
        (lambda p: p["minimum_wage"]["not_applicable"].pop("SE"), "lacks \\['SE'\\]"),
        (lambda p: p["unemployment"]["values"].update(BG=104.0), "outside 0.5..35.0"),
        (lambda p: p["minimum_wage"]["values_pps"].pop("RO"), "PPS column covers other"),
        (lambda p: p["net_earnings"].update(eu=None), "no EU27_2020 figure"),
        (lambda p: p["minimum_wage"].update(eu=700.0), "an EU figure Eurostat do not publish"),
        (lambda p: p["gdp_per_head"].update(eu=99.0), "where it is 100 by definition"),
        (lambda p: p["inflation"].update(ref_period="2026-07"), "5 months behind"),
        (lambda p: p["gdp_per_head"]["status"].update(BG="x"), "not one of Eurostat's"),
        (lambda p: p.update(ref_period="2025"), "not dated by its newest block"),
    ],
    ids=[
        "bulgaria-absent",
        "member-dropped-unnamed",
        "four-missing",
        "excused-member-ranked",
        "excused-list-shrunk",
        "neighbouring-unit",
        "pps-column-short",
        "eu-figure-absent",
        "eu-figure-invented",
        "index-not-100",
        "stale-month",
        "unknown-flag",
        "envelope-misdated",
    ],
)
def test_the_gate_refuses_a_plausible_ranking_with_something_wrong(
    payload: dict, break_it, says: str
) -> None:
    broken = copy.deepcopy(payload)
    break_it(broken)
    with pytest.raises(ValidationError, match=says):
        validate_eu_compare(broken)


def test_an_annual_figure_is_current_until_the_year_after_next_is_out(payload: dict) -> None:
    """2025 read in December 2027 is the newest Eurostat would have; 2024 is not."""
    later = copy.deepcopy(payload)
    later["as_of"] = "2027-12-20"
    later["inflation"]["ref_period"] = later["ref_period"] = "2027-11"
    later["unemployment"]["ref_period"] = "2027-10"
    later["minimum_wage"]["ref_period"] = "2027-S2"
    validate_eu_compare(later)
    later["price_level"]["ref_period"] = "2024"
    with pytest.raises(ValidationError, match="price_level at 2024 is 47 months behind"):
        validate_eu_compare(later)


# --- average pay through the years ---------------------------------------------


def test_every_year_of_pay_is_a_cell_of_the_cube_its_span_links(payload: dict) -> None:
    """2005 is what the page opens on: 2,004.80 euro a year, 327 leva a month."""
    older, newer = payload["pay_history"]["spans"]
    assert list(older["by_year"]) == [str(y) for y in range(2000, 2008)]
    assert list(newer["by_year"]) == [str(y) for y in range(2008, 2020)]
    assert (older["by_year"]["2005"], newer["by_year"]["2019"]) == (2004.8, 7851.91)
    for span, asked in (
        (older, ("/earn_gr_nace?", "worktime=TOT_FTE", "nace_r1=C-O", "untilTimePeriod=2007")),
        (newer, ("/earn_nt_net?", "estruct=GRS", "ecase=P1_NCH_AW100", "sinceTimePeriod=2008")),
    ):
        assert all(part in span["api_url"] for part in asked), span["api_url"]
    assert payload["pay_history"]["unit"] == "EUR_per_year"
    validate_pay_history(payload)


@respx.mock
def test_a_pay_code_that_changed_its_meaning_fails_before_a_figure_is_read() -> None:
    cube = _pay_fixture("earn_gr_nace")
    cube["dimension"]["currency"]["category"]["label"]["EUR"] = "National currency"
    respx.get(f"{EUROSTAT_BASE}/earn_gr_nace").respond(json=cube)
    with pytest.raises(ValueError, match="currency reads 'National currency'"):
        fetch_pay_history_bg(PAY_HISTORY[0])


@pytest.mark.parametrize(
    ("break_it", "says"),
    [
        (lambda s: s[0]["by_year"].pop("2003"), "not every year 2000..2007"),
        (
            lambda s: s[1]["by_year"].update({"2008": 3328.05 * 1.95583}),
            r"in 2007 and 6509.* in 2008",
        ),
        (lambda s: s[1]["by_year"].update({"2012": 3598.4}), "in 2011 and 3598.4 in 2012"),
    ],
    ids=["a-year-short", "lev-at-the-join", "net-for-one-year"],
)
def test_the_gate_refuses_a_pay_history_that_changes_slice(
    payload: dict, break_it, says: str
) -> None:
    broken = copy.deepcopy(payload)
    break_it(broken["pay_history"]["spans"])
    with pytest.raises(ValidationError, match=says):
        validate_pay_history(broken)


# --- against the rest of the site ---------------------------------------------


SITE_HEADLINE = {
    "as_of": AS_OF.isoformat(),
    "ref_period": "2026-11",
    "is_flash": False,
    "headline_rate_pct": 6.0,
}
SITE_JOBLESS = {"as_of": AS_OF.isoformat(), "series_by_period": {"2026-09": 3.4, "2026-10": 3.4}}


def test_bulgaria_s_rates_are_the_site_s_own_at_a_month_both_carry(payload: dict) -> None:
    held = validate_eu_compare_against_site(payload, SITE_HEADLINE, SITE_JOBLESS)
    assert held == ["hicp_headline.json", "unemployment.json"]

    with pytest.raises(ValidationError, match=r"6.0% here and 5.9% in hicp_headline.json"):
        validate_eu_compare_against_site(
            payload, {**SITE_HEADLINE, "headline_rate_pct": 5.9}, SITE_JOBLESS
        )
    with pytest.raises(ValidationError, match=r"3.4% here and 3.5% in unemployment.json"):
        validate_eu_compare_against_site(
            payload, SITE_HEADLINE, {**SITE_JOBLESS, "series_by_period": {"2026-10": 3.5}}
        )


def test_a_flash_or_another_month_compares_nothing(payload: dict) -> None:
    """The headline may be December's flash while the ranking holds November."""
    for headline in ({"is_flash": True}, {"ref_period": "2026-12"}):
        other = {**SITE_HEADLINE, "headline_rate_pct": 5.0, **headline}
        assert validate_eu_compare_against_site(payload, other, None) == []
    later = {**SITE_JOBLESS, "series_by_period": {"2026-11": 9.9}}
    assert validate_eu_compare_against_site(payload, None, later) == []


def test_a_month_eurostat_corrected_between_two_runs_holds_neither_file_back(
    payload: dict,
) -> None:
    """A seasonally adjusted month is revised by the release after it. The
    unemployment refresh and this one would each be refused against the other's
    committed file, and neither could merge first."""
    before = {"as_of": "2026-12-01"}
    held = validate_eu_compare_against_site(
        payload,
        {**SITE_HEADLINE, "headline_rate_pct": 5.9, **before},
        {"series_by_period": {"2026-10": 3.5}, **before},
    )
    assert held == []


@respx.mock
def test_the_arm_writes_nothing_when_bulgaria_disagrees_with_the_site(
    tmp_path: Path, monkeypatch
) -> None:
    """The reconciliation runs inside the arm, against the payloads on disk."""
    _serve(_live_responses())
    (tmp_path / "hicp_headline.json").write_text(
        json.dumps({**SITE_HEADLINE, "headline_rate_pct": 5.9})
    )
    monkeypatch.setattr(clock, "today", lambda: AS_OF)
    result = CliRunner().invoke(
        cli.main,
        ["refresh", "--source", "eu-compare", "--out", str(tmp_path), "--skip-link-check"],
    )
    assert result.exit_code == 3, result.output
    assert not (tmp_path / "eu_compare.json").exists()


@respx.mock
@pytest.mark.parametrize(
    ("met", "code"),
    [
        (httpx.ConnectTimeout("Eurostat timed out"), 5),
        (ValidationError("link: … → HTTP 404"), 3),
    ],
)
def test_a_link_check_tells_a_server_that_is_down_from_a_link_that_is_wrong(
    tmp_path: Path, monkeypatch, met: Exception, code: int
) -> None:
    """The payload was right and every gate on it had passed: nothing here to mend."""

    def refuses(*_args, **_kwargs):
        raise met

    _serve(_live_responses())
    monkeypatch.setattr(cli, "validate_link_status", refuses)
    monkeypatch.setattr(cli.time, "sleep", lambda _seconds: None)
    args = ["refresh", "--source", "eu-compare", "--out", str(tmp_path), "--retry-network"]
    result = CliRunner().invoke(cli.main, args)
    assert result.exit_code == code, result.output
    assert not (tmp_path / "eu_compare.json").exists()


@respx.mock
def test_the_arm_writes_the_file_and_says_what_it_could_not_check(tmp_path: Path) -> None:
    _serve(_live_responses())
    result = CliRunner().invoke(
        cli.main,
        ["refresh", "--source", "eu-compare", "--out", str(tmp_path), "--skip-link-check"],
    )
    assert result.exit_code == 0, result.output
    assert "gate PARTIAL" in result.output
    written = json.loads((tmp_path / "eu_compare.json").read_text("utf-8"))
    assert written["inflation"]["values"]["BG"] == 6.0
    assert written["pay_history"]["spans"][0]["by_year"]["2005"] == 2004.8
