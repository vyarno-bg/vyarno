"""The benefits table, its payload and the calendar behind an average.

The amounts are typed from an act by a person, so each is held to the act's own
words in a committed page. The working days are counted by us, so the count is
held to НОИ's: two court judgments print the periods НОИ paid for and how many
days each one had (`docs/sources/benefits.md` §"What НОИ worked out themselves").
"""

from __future__ import annotations

import re
from datetime import date, timedelta
from pathlib import Path

import pytest

from vyarno_pipeline.benefits import (
    BG_BENEFITS_TABLE,
    PAST_CEILINGS,
    build_benefits_payload,
    cited_acts,
    days_off,
    orthodox_easter,
    working_days,
)
from vyarno_pipeline.payroll import BG_PAYROLL_TABLE, build_payroll_payload
from vyarno_pipeline.refresh_report import has_real_change
from vyarno_pipeline.sources import dv
from vyarno_pipeline.validate import ValidationError, validate_benefits

FIXTURES = Path(__file__).parent / "fixtures"
PAGES = {
    "248405": "dv_zbdoo_2027_benefits.html",
    "244982": "dv_zbdoo_2026_tzpb.html",
    "233617": "dv_zbdoo_2025_ceiling.html",
    "202043": "dv_zbdoo_2024_ceiling.html",
    "4611": "dv_tax_4611.html",
}
TODAY = date(2026, 12, 22)


@pytest.fixture
def _pages(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        dv, "_get_page", lambda url: (FIXTURES / PAGES[url.split("=")[1]]).read_text("utf-8")
    )


def _opened(act: dict) -> dict:
    return dv.fetch_provision(
        act["dv_material_id"],
        expect_issue=act["gazette_issue"],
        expect_date=act["gazette_date"].isoformat(),
        quote=act["quote"],
    )


def _verified(as_of: date) -> dict[int, dict]:
    return {act["dv_material_id"]: _opened(act) for act in cited_acts(as_of)}


def _amounts_in(quote: str, currency: str) -> set[float]:
    found = re.findall(rf"(\d[\d ]*(?:,\d+)?) {currency}", quote)
    return {float(n.replace(" ", "").replace(",", ".")) for n in found}


# --- the table against the acts ----------------------------------------------


@pytest.mark.usefixtures("_pages")
@pytest.mark.parametrize("entry", BG_BENEFITS_TABLE, ids=lambda e: str(e["effective_year"]))
def test_every_amount_is_printed_in_the_act_it_cites(entry: dict) -> None:
    _opened(entry["act"])
    assert set(entry["amounts"].values()) == _amounts_in(entry["act"]["quote"], "евро")


@pytest.mark.usefixtures("_pages")
@pytest.mark.parametrize("entry", PAST_CEILINGS, ids=lambda e: str(e["effective_from"]))
def test_every_past_ceiling_is_printed_in_the_act_it_cites(entry: dict) -> None:
    _opened(entry["act"])
    assert entry["max_insurable_income_bgn"] in _amounts_in(entry["act"]["quote"], "лв")


def test_going_back_to_work_early_pays_three_quarters_from_2027() -> None:
    """The one rule of КСО's that ЗБДОО 2027 moved, in the act's own words."""
    page = dv._text((FIXTURES / PAGES["248405"]).read_text("utf-8"))
    for article in ("50а", "54"):
        assert (
            f"В чл. {article}, ал. 1 в текста преди т. 1 думите „50 на сто“ "
            f"се заменят със „75 на сто“." in page
        )
    rates = {e["effective_year"]: e["rules"]["maternity"]["return_rate"] for e in BG_BENEFITS_TABLE}
    assert (rates[2026], rates[2027]) == (0.5, 0.75)


def test_a_payroll_year_has_its_benefits_year() -> None:
    """Both tables are the same ЗБДОО, so a year entered in one is owed in the other."""
    owed = {e["effective_year"] for e in BG_PAYROLL_TABLE} - {
        e["effective_year"] for e in BG_BENEFITS_TABLE
    }
    assert not owed, (
        f"BG_PAYROLL_TABLE has {sorted(owed)} and BG_BENEFITS_TABLE does not. Add the "
        f"entry in benefits.py from the same act: unemployment_day_min_eur and "
        f"unemployment_day_max_eur (ЗБДОО чл. 11), child_care_month_eur (чл. 12), "
        f"`effective_to`, and the act's own passage as `quote`. Read its closing "
        f"provisions for amendments to КСО чл. 40–54в first."
    )


# --- the calendar --------------------------------------------------------------


def _between(first: tuple[int, int, int], last: tuple[int, int, int]) -> int:
    day, end = date(*first), date(*last)
    count = 0
    while day <= end:
        count += day.weekday() < 5 and day not in days_off(day.year)
        day += timedelta(days=1)
    return count


def test_the_months_are_counted_the_way_noi_counted_them() -> None:
    """АС София-град, решение 37462 of 2025: 499 days for 24 months and one more.

    НОИ divide by the calendar months from February 2022 to January 2024 and by
    2.02.2024, the insured day in the month it ended.
    """
    months = [(2022, m) for m in range(2, 13)] + [(2023, m) for m in range(1, 13)] + [(2024, 1)]
    assert sum(working_days(y, m) for y, m in months) + 1 == 499


@pytest.mark.parametrize(
    ("first", "last", "paid"),
    [
        ((2019, 7, 24), (2019, 7, 31), 6),
        ((2019, 8, 7), (2019, 8, 31), 18),
        ((2019, 9, 1), (2019, 9, 11), 7),
        ((2019, 10, 1), (2019, 10, 31), 23),
        ((2019, 12, 19), (2019, 12, 31), 6),
        ((2020, 1, 1), (2020, 1, 31), 22),
    ],
)
def test_a_paid_period_has_the_days_noi_paid(first, last, paid) -> None:
    """АС Пловдив, дело 855 of 2021: the days behind each sum НОИ transferred."""
    assert _between(first, last) == paid


def test_easter_is_never_moved_and_a_weekend_holiday_is() -> None:
    assert orthodox_easter(2026) == date(2026, 4, 12)
    # 24 May 2026 is a Sunday; Easter Sunday the same year moves nothing.
    assert date(2026, 5, 25) in days_off(2026)
    assert date(2026, 4, 14) not in days_off(2026)
    # Christmas 2027 falls on Saturday and Sunday, so two days move.
    assert {date(2027, 12, 27), date(2027, 12, 28)} <= days_off(2027)


def test_a_day_the_cabinet_declared_off_is_not_a_working_day() -> None:
    assert (working_days(2025, 12), working_days(2026, 1)) == (19, 20)


# --- the payload ---------------------------------------------------------------


@pytest.mark.usefixtures("_pages")
def test_the_following_year_is_published_beside_the_one_in_force() -> None:
    """The page moves onto `next` on the reader's own 1 January."""
    payload = build_benefits_payload(TODAY, verified=_verified(TODAY))
    assert payload["effective_year"] == 2026
    assert payload["maternity"]["child_care_month_eur"] == 398.81
    assert payload["next"]["effective_from"] == "2027-01-01"
    assert payload["next"]["maternity"]["child_care_month_eur"] == 450.0
    assert set(payload["next"]) <= set(payload)

    arrived = build_benefits_payload(date(2027, 1, 1))
    assert arrived["effective_year"] == 2027 and "next" not in arrived


def test_a_run_on_another_day_of_the_year_has_nothing_to_publish() -> None:
    """The arm runs every month and the law moves once a year."""
    day = TODAY.replace(day=1)
    later = build_benefits_payload(TODAY)
    assert not has_real_change(later, build_benefits_payload(day))
    assert has_real_change(build_benefits_payload(date(2027, 1, 1)), later)


def test_a_year_nobody_entered_keeps_the_old_one_and_its_end() -> None:
    """The page needs the end date to say the amounts are last year's."""
    last = BG_BENEFITS_TABLE[-1]
    payload = build_benefits_payload(last["effective_to"] + timedelta(days=4))
    assert payload["effective_year"] == last["effective_year"]
    assert payload["effective_to"] == last["effective_to"].isoformat()


def test_the_january_file_still_answers_for_the_december_before() -> None:
    """A browser suite held before New Year by a late file averages back from there."""
    for year in (2027, 2028, 2031):
        payload = build_benefits_payload(date(year, 1, 1))
        longest = max(payload[c]["average_months"] for c in ("sick", "maternity", "unemployment"))
        first = (year - 1) * 12 + 11 - longest
        for index in range(first, year * 12):
            month = f"{index // 12}-{index % 12 + 1:02d}"
            assert month in payload["working_days_by_month"], f"{year}: {month}"
            assert month >= payload["pay_steps"][0]["from"]


def _payload() -> dict:
    return build_benefits_payload(TODAY, verified=_verified(TODAY))


@pytest.mark.usefixtures("_pages")
def test_what_the_arm_builds_passes_its_gate() -> None:
    validate_benefits(_payload(), build_payroll_payload(TODAY))


def _swap_limits(p: dict) -> None:
    u = p["unemployment"]
    u["day_min_eur"], u["day_max_eur"] = u["day_max_eur"], u["day_min_eur"]


def _swap_articles(p: dict) -> None:
    u, m = p["unemployment"], p["maternity"]
    u["day_max_eur"], m["child_care_month_eur"] = m["child_care_month_eur"], u["day_max_eur"]


SPOILS = {
    "no link to the act": (lambda p: p["amounts_source"].pop("source_url"), "carry no link"),
    "a rule whose act was not opened": (
        lambda p: p["sources"]["sick"][-1].pop("source_url"),
        "did not open the act",
    ),
    "limits exchanged": (_swap_limits, "exchanged"),
    "чл. 11 and чл. 12 exchanged": (_swap_articles, "each other's place"),
    "a percentage left as 80": (lambda p: p["sick"].update(rate=80), "not a share"),
    "a band out of order": (
        lambda p: p["unemployment"]["duration"][1].update(up_to_years=2),
        "чл. 54в end at",
    ),
    "a band that pays less": (
        lambda p: p["unemployment"]["duration"][4].update(months=9),
        "longer for longer service",
    ),
    "a month with no days": (
        lambda p: p["working_days_by_month"].pop("2024-12"),
        "2024-12 has None working days",
    ),
    "next January with no days": (
        lambda p: p["working_days_by_month"].pop("2027-01"),
        "2027-01 has None working days",
    ),
    "no ceiling for the first month": (
        lambda p: p["pay_steps"].pop(0),
        "no ceiling on insurable income for 2024-12",
    ),
    "a ceiling payroll.json does not have": (
        lambda p: next(s for s in reversed(p["pay_steps"]) if s["from"] <= p["as_of"][:7]).update(
            max_insurable_income_eur=2111.64
        ),
        "One table feeds both",
    ),
    "an end before the start": (lambda p: p.update(effective_to="2025-12-31"), "in force from"),
    "a next year already begun": (
        lambda p: p.update(next={k: p[k] for k in p if k not in ("as_of", "next")}),
        "not after this payload's own as_of",
    ),
}


@pytest.mark.usefixtures("_pages")
@pytest.mark.parametrize("name", SPOILS)
def test_the_gate_refuses(name: str) -> None:
    spoil, said = SPOILS[name]
    payload = _payload()
    spoil(payload)
    with pytest.raises(ValidationError, match=re.escape(said)):
        validate_benefits(payload, build_payroll_payload(TODAY))


@pytest.mark.live
@pytest.mark.parametrize("entry", PAST_CEILINGS, ids=lambda e: str(e["effective_from"]))
def test_the_past_acts_are_still_at_the_addresses_recorded(entry: dict) -> None:
    """The arm does not open these two: a finished year cannot change."""
    _opened(entry["act"])
