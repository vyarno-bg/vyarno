"""The tax rules table, its payload and the gate on it.

Every sum here is typed from an act by a person, so each is held to the act's own
words in a committed page, and then to a second place the law says the same thing:
the relief in lev the year before, the monthly and quarterly sums beside it, and
НОИ's table for the self-employed.
"""

from __future__ import annotations

import copy
import re
from datetime import date
from pathlib import Path

import pytest

from vyarno_pipeline.payroll import BGN_PER_EUR, build_payroll_payload
from vyarno_pipeline.sources import dv
from vyarno_pipeline.tax_rules import (
    BG_CHILD_RELIEF_TABLE,
    BG_CONTRACTS_TABLE,
    BG_DISABILITY_RELIEF_TABLE,
    build_tax_rules_payload,
    cited_acts,
)
from vyarno_pipeline.validate import ValidationError, validate_tax_rules

FIXTURES = Path(__file__).parent / "fixtures"
TODAY = date(2026, 12, 22)


@pytest.fixture(autouse=True)
def _pages(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        dv,
        "_get_page",
        lambda url: (FIXTURES / f"dv_tax_{url.rpartition('=')[2]}.html").read_text("utf-8"),
    )


def _open(act: dict) -> dict:
    return dv.fetch_provision(
        act["dv_material_id"],
        expect_issue=act["gazette_issue"],
        expect_date=act["gazette_date"].isoformat(),
        quote=act["quote"],
    )


def _verified(as_of: date) -> dict[int, dict]:
    return {act["dv_material_id"]: _open(act) for act in cited_acts(as_of)}


def _payroll(as_of: date) -> dict:
    """The two payroll sets without their ТЗПБ, which this file never reads."""
    return build_payroll_payload(as_of)


def _payload(as_of: date = TODAY) -> dict:
    return build_tax_rules_payload(as_of, verified=_verified(as_of))


def _euros(quote: str) -> list[float]:
    found = re.findall(r"(\d[\d ]*(?:,\d+)?) евро", quote)
    return [float(n.replace(" ", "").replace(",", ".")) for n in found]


# --- the table against the acts ------------------------------------------------


@pytest.mark.parametrize("act", cited_acts(TODAY), ids=lambda a: a["provision"])
def test_the_cited_page_prints_the_words_beside_the_figure(act: dict) -> None:
    assert _open(act)["source_url"].endswith(str(act["dv_material_id"]))


@pytest.mark.parametrize("entry", BG_CHILD_RELIEF_TABLE, ids=lambda e: str(e["income_year"]))
def test_the_reliefs_are_the_sums_the_quoted_words_print(entry: dict) -> None:
    printed = _euros(entry["act"]["quote"])
    assert printed[:3] == list(entry["children_eur"])
    assert set(printed[3:]) <= {entry["disability_eur"]}


def test_the_relief_for_money_paid_is_the_quoted_sums_and_starts_with_its_act() -> None:
    """The act prints them once, so they are read off its own words."""
    rows = {e["income_year"]: e.get("spending") for e in BG_CHILD_RELIEF_TABLE}
    assert rows[2026] is None
    assert _euros(rows[2027]["act"]["quote"]) == list(rows[2027]["children_eur"])
    published = {y["income_year"]: y for y in _payload()["child_relief"]["years"]}
    assert "spending" not in published[2026]
    assert published[2027]["spending"]["children_eur"] == [2000.0, 4000.0, 6000.0]


def test_the_relief_for_lost_capacity_is_the_sums_the_two_acts_print() -> None:
    """Both quotes print the year's sums first and the month's after them."""
    lev, *euro = BG_DISABILITY_RELIEF_TABLE
    assert re.findall(r"(\d+) лв\.", lev["act"]["quote"]) == [
        str(int(lev[k])) for k in ("year_bgn", "month_bgn")
    ]
    printed = _euros(euro[0]["act"]["quote"])
    assert printed == [e["year_eur"] for e in euro] + [e["month_eur"] for e in euro]
    # Each sum beside its own year, and the last of them open-ended.
    years = re.findall(r"(?:за|от) (20\d\d) г", euro[0]["act"]["quote"])
    assert years == 2 * [str(e["from_income_year"]) for e in euro]


@pytest.mark.parametrize(
    ("as_of", "rows"),
    [
        # Before the act was printed nothing may know the higher sums.
        (date(2026, 9, 1), [(2008, 337.45)]),
        (TODAY, [(2008, 337.45), (2027, 440.0), (2028, 555.0), (2029, 675.0)]),
        (date(2028, 3, 1), [(2028, 555.0), (2029, 675.0)]),
        (date(2031, 3, 1), [(2029, 675.0)]),
    ],
)
def test_the_relief_in_force_leads_and_the_printed_ones_follow(
    as_of: date, rows: list[tuple[int, float]]
) -> None:
    published = build_tax_rules_payload(as_of)["disability_relief"]
    assert [(r["from_income_year"], r["month_eur"]) for r in published] == rows


@pytest.mark.parametrize("entry", BG_CONTRACTS_TABLE, ids=lambda e: str(e["effective_year"]))
def test_the_self_employed_minimum_and_the_ceiling_are_the_act_s(entry: dict) -> None:
    ceiling = _payroll(entry["effective_from"])["max_insurable_income_eur"]
    assert _euros(entry["act"]["quote"]) == [entry["self_employed_min_eur"], ceiling]


def test_the_2026_sums_are_the_lev_ones_at_the_fixed_rate() -> None:
    """ЗДБРБ 2025 printed 6 000, 12 000 and 18 000 lev for the same relief."""
    entry = BG_CHILD_RELIEF_TABLE[0]
    assert entry["children_eur"] == tuple(
        round(lev / BGN_PER_EUR, 2) for lev in (6000, 12000, 18000)
    )
    assert entry["disability_eur"] == round(12000 / BGN_PER_EUR, 2)


def test_the_self_employed_shares_are_the_ones_noi_prints() -> None:
    """14,8 + 5, or 18,3 + 5 with sickness and maternity; ЗБНЗОК adds 8 for health."""
    for block in (_payload(), _payload()["next"]):
        basic, sickness = block["self_employed_rate"], block["self_employed_sickness_rate"]
        assert 100 * basic == pytest.approx(14.8 + 5 + 8)
        assert 100 * (basic + sickness) == pytest.approx(18.3 + 5 + 8)


# --- which year a relief belongs to --------------------------------------------


@pytest.mark.parametrize(
    ("as_of", "years"),
    [
        # Before the 2027 sums were printed, nothing may know them.
        (date(2026, 9, 1), [2026]),
        (TODAY, [2026, 2027]),
        # The new year does not move a relief: 2026's return is open to the end
        # of April, on 2026's sums.
        (date(2027, 1, 1), [2026, 2027]),
        (date(2027, 4, 30), [2026, 2027]),
        (date(2027, 5, 1), [2027]),
        # Past the last window the newest year stays, so the page has something
        # to be dated by.
        (date(2029, 1, 1), [2027]),
    ],
)
def test_an_income_year_is_published_until_its_return_can_no_longer_be_filed(
    as_of: date, years: list[int]
) -> None:
    published = build_tax_rules_payload(as_of)["child_relief"]["years"]
    assert [y["income_year"] for y in published] == years
    if years[0] == 2026:
        assert published[0]["children_eur"] == [3067.75, 6135.5, 9203.25]


def test_the_claim_days_are_the_act_s() -> None:
    first = _payload()["child_relief"]["years"][0]
    assert (first["employer_from"], first["employer_until"]) == ("2026-11-30", "2026-12-31")
    assert first["employer_pays_by"] == "2027-01-31"
    assert (first["return_from"], first["return_until"]) == ("2027-01-10", "2027-04-30")


def test_next_year_s_rules_ride_beside_this_year_s_from_the_day_they_are_printed() -> None:
    assert "next" not in build_tax_rules_payload(date(2026, 12, 21))
    payload = build_tax_rules_payload(TODAY)
    assert payload["self_employed_min_eur"] == 620.20
    assert payload["next"]["effective_from"] == "2027-01-01"
    assert payload["next"]["self_employed_min_eur"] == 660.0
    assert build_tax_rules_payload(date(2027, 1, 1))["self_employed_min_eur"] == 660.0


# --- the gate ------------------------------------------------------------------


@pytest.mark.parametrize("as_of", [date(2026, 9, 1), TODAY, date(2027, 6, 1)])
def test_the_built_file_passes_its_gate(as_of: date) -> None:
    validate_tax_rules(_payload(as_of), _payroll(as_of))


def _year(payload: dict, n: int = 0) -> dict:
    return payload["child_relief"]["years"][n]


SPOILED = {
    # 3067,75 typed as 3076,75: nine euro, and it reads like any other sum.
    "a digit out of place in the year's sum": (
        lambda p: _year(p)["children_eur"].__setitem__(0, 3076.75),
        "are not the same relief",
    ),
    "a digit out of place in the monthly sum": (
        lambda p: _year(p, 1)["month_children_eur"].__setitem__(1, 883.33),
        "are not the same relief",
    ),
    "a quarter that is not a quarter of the tax": (
        lambda p: _year(p, 1).__setitem__("quarter_tax_disability_eur", 250.0),
        "is not four times",
    ),
    "two children worth less than one": (
        lambda p: _year(p)["children_eur"].reverse(),
        "for one, two and three or more",
    ),
    "a return filed in the year of the income": (
        lambda p: _year(p).__setitem__("return_until", "2026-04-30"),
        "claimed on",
    ),
    "a relief whose act was not opened": (
        lambda p: _year(p)["source"].pop("source_url"),
        "did not open the act",
    ),
    "a rule whose act was not opened": (
        lambda p: p["child_relief"]["rules"]["debts"].pop("source_url"),
        "did not open the act",
    ),
    "a digit out of place in the money paid for two children": (
        lambda p: _year(p, 1)["spending"]["children_eur"].__setitem__(1, 400.0),
        "not the same amount for each child",
    ),
    "the relief for money paid read off the one that needs no paper": (
        lambda p: _year(p, 1)["spending"].__setitem__("children_eur", [5000.0, 10000.0, 15000.0]),
        "are exchanged",
    ),
    "a rule on money paid whose act was not opened": (
        lambda p: _year(p, 1)["spending"]["rules"]["mixed"].pop("source_url"),
        "did not open the act",
    ),
    "a digit out of place in the relief for lost capacity": (
        lambda p: p["disability_relief"][1].__setitem__("month_eur", 404.0),
        "are not the same relief",
    ),
    "two years of that relief exchanged": (
        lambda p: (
            p["disability_relief"][1].update(year_eur=6660.0, month_eur=555.0)
            or p["disability_relief"][2].update(year_eur=5280.0, month_eur=440.0)
        ),
        "two years are exchanged",
    ),
    "a relief for lost capacity whose act was not opened": (
        lambda p: p["disability_relief"][0]["source"].pop("source_url"),
        "did not open the act",
    ),
    "a missing income year": (
        lambda p: _year(p, 1).__setitem__("income_year", 2028),
        "not one after another",
    ),
    "a tax rate the payslip does not use": (
        lambda p: p["child_relief"].__setitem__("income_tax_rate", 0.12),
        "payroll.json",
    ),
    "a minimum above the ceiling": (
        lambda p: p["next"].__setitem__("self_employed_min_eur", 6600.0),
        "are exchanged",
    ),
    "a share the salary's contributions do not add up to": (
        lambda p: p.__setitem__("civil_person_rate", 0.1378),
        "contributions add up to",
    ),
    "a year that starts on another day than payroll.json's": (
        lambda p: p["next"].__setitem__("effective_from", "2027-02-01"),
        "the payroll set the page",
    ),
    "next year's rules missing beside a payroll that has them": (
        lambda p: p.pop("next"),
        "disagree on whether next year",
    ),
}


@pytest.mark.parametrize("case", SPOILED)
def test_the_gate_refuses(case: str) -> None:
    spoil, says = SPOILED[case]
    payload = copy.deepcopy(_payload())
    spoil(payload)
    with pytest.raises(ValidationError, match=re.escape(says)):
        validate_tax_rules(payload, _payroll(TODAY))
