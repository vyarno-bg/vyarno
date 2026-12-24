"""What НОИ pay when somebody cannot work: the law's figures, dated.

Sick leave, maternity and unemployment, for a person on an employment contract.
Percentages, day counts and waiting periods are КСО's and stand until КСО is
amended; four amounts are set again every year by the ЗБДОО. No feed publishes
any of them, so this is a dated table like `payroll.py`'s, written to
`payroll_benefits.json` by the payroll arm, which already opens the same acts.

`docs/sources/benefits.md` holds every rule with its article and its words, the
official calculations the arithmetic reproduces, and what is left out and why.
The reader's own sum is worked in their browser (`site/src/lib/benefits.js`).

An entry is the FULL set for its year, КСО's figures included, so a budget act
that amends КСО in its closing provisions is one new entry and not an edit.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from vyarno_pipeline.payroll import BG_PAYROLL_TABLE, BGN_PER_EUR, _act_citation, _pair

NOI = "https://www.nssi.bg/fizicheski-lica/po-bg-zakonodatelstvo"
_NEVDPOV = "https://www.nssi.bg/wp-content/uploads/NEVDPOV.pdf"

# Which article each figure stands on, and НОИ's own page on that benefit. The
# consolidated КСО is not on ДВ, which prints amendments, so the link is the
# payer's page and the article is what a reader looks up.
_SOURCES = {
    "sick": (
        ("КСО чл. 40, ал. 1 и 5", f"{NOI}/vremenna-nerabotosposobnost/"),
        ("КСО чл. 41, ал. 1 и 4", f"{NOI}/vremenna-nerabotosposobnost/"),
        ("НЕВДПОВ чл. 3, ал. 1", _NEVDPOV),
    ),
    "maternity": (
        ("КСО чл. 48а, чл. 49, ал. 1 и чл. 50", f"{NOI}/bremennost-i-rajdane/"),
        ("КСО чл. 52а, чл. 53 и чл. 54", f"{NOI}/dete-do-2-godinshna-vyzrast/"),
    ),
    "unemployment": (("КСО чл. 54а, чл. 54б и чл. 54в", f"{NOI}/pri-bezrabotitsa/"),),
}

# Why no tax comes off the employer's days, where contributions do: КСО чл. 40,
# ал. 5 was ал. 4 until ДВ бр. 100 от 2010, whose § 54 renumbered it here too.
_EMPLOYER_DAYS_ACT = {
    "dv_material_id": 4611,
    "provision": "ЗДДФЛ чл. 24, ал. 2, т. 14",
    "gazette_issue": 113,
    "gazette_date": date(2007, 12, 28),
    "quote": (
        "4. В т. 14 накрая се добавя “включително изплатените на основание чл. 40, ал. 4 "
        "от същия кодекс”."
    ),
}

# КСО as amended up to ДВ бр. 68 от 28.07.2026, read in НОИ's edition.
_KSO_2026: dict[str, dict[str, Any]] = {
    "sick": {
        "insured_months": 6,  # чл. 40, ал. 1
        "employer_days": 2,  # чл. 40, ал. 5
        "employer_rate": 0.70,
        "rate": 0.80,  # чл. 41, ал. 1
        "average_months": 18,
    },
    "maternity": {
        "insured_months": 12,  # чл. 48а
        "rate": 0.90,  # чл. 49, ал. 1
        "average_months": 24,
        "days": 410,  # чл. 50, ал. 1, calendar days
        "days_before_birth": 45,
        "return_rate": 0.50,  # чл. 50а and чл. 54
        "father_days": 15,  # чл. 50, ал. 6
        "father_insured_months": 6,
    },
    "unemployment": {
        "insured_months": 12,  # чл. 54а, ал. 1
        "insured_within_months": 18,
        "register_working_days": 7,  # чл. 54а, ал. 4
        "apply_months": 3,
        "rate": 0.60,  # чл. 54б, ал. 1
        "average_months": 24,
        # чл. 54в, ал. 1: the years insured, to the end of each band.
        "duration": [
            {"up_to_years": 3, "months": 4},
            {"up_to_years": 7, "months": 6},
            {"up_to_years": 11, "months": 8},
            {"up_to_years": 15, "months": 10},
            {"up_to_years": None, "months": 12},
        ],
        "reduced_months": 4,  # чл. 54б, ал. 3 and 4
        "repeat_within_years": 3,
    },
}

# ЗБДОО 2027 § 5, т. 5 and 7: a mother who goes back to work keeps three
# quarters of the benefit instead of half. Of КСО чл. 40–54в it touches only
# those two and чл. 53г, the same change for an adoptive mother.
_KSO_2027 = {**_KSO_2026, "maternity": {**_KSO_2026["maternity"], "return_rate": 0.75}}

# **To add a year: one entry**, with the four amounts below out of the
# promulgated ЗБДОО, the act's `idMat` and issue, and its own words as `quote`.
# Read the act's closing provisions for amendments to КСО чл. 40–54в first: a
# rate or a day count that moved is a new rules block, never an edit of this one.
BG_BENEFITS_TABLE: list[dict[str, Any]] = [
    {
        "effective_from": date(2026, 1, 1),
        "effective_to": date(2026, 12, 31),
        "effective_year": 2026,
        "rules": _KSO_2026,
        "amounts": {
            "unemployment_day_min_eur": 9.21,
            "unemployment_day_max_eur": 54.78,
            "child_care_month_eur": 398.81,
        },
        "act": {
            "dv_material_id": 244982,
            "provision": "ЗБДОО 2026 чл. 11 и 12",
            "gazette_issue": 68,
            "gazette_date": date(2026, 7, 28),
            # One passage of the act that prints all three. `dv.fetch_provision`
            # has to find it before the link is published.
            "quote": (
                "1. дневен минимален размер на обезщетението за безработица – 9,21 евро; "
                "2. дневен максимален размер на обезщетението за безработица – 54,78 евро. "
                "Чл. 12. Определя се размер на паричното обезщетение за отглеждане на дете "
                "до 2-годишна възраст по чл. 53 от Кодекса за социално осигуряване и за "
                "отглеждане на дете до 8-годишна възраст от бащата (осиновителя) по чл. 53ж "
                "от същия кодекс за 2026 г. – 398,81 евро."
            ),
        },
    },
    {
        "effective_from": date(2027, 1, 1),
        "effective_to": date(2027, 12, 31),
        "effective_year": 2027,
        "rules": _KSO_2027,
        "amounts": {
            "unemployment_day_min_eur": 13.00,
            "unemployment_day_max_eur": 60.76,
            "child_care_month_eur": 450.0,
        },
        "act": {
            "dv_material_id": 248405,
            "provision": "ЗБДОО 2027 чл. 11, чл. 12 и § 5",
            "gazette_issue": 115,
            "gazette_date": date(2026, 12, 22),
            "quote": (
                "1. дневен минимален размер на обезщетението за безработица – 13,00 евро; "
                "2. дневен максимален размер на обезщетението за безработица – 60,76 евро. "
                "Чл. 12. Определя се размер на паричното обезщетение за отглеждане на дете "
                "до 2-годишна възраст по чл. 53 от Кодекса за социално осигуряване и за "
                "отглеждане на дете до 8-годишна възраст от бащата (осиновителя) по чл. 53ж "
                "от същия кодекс за 2027 г. – 450 евро."
            ),
        },
    },
]

# The ceiling on insurable income before `BG_PAYROLL_TABLE` begins. The averages
# reach 24 months back and НОИ cap each month at its own ceiling, so a start in
# 2026 still needs 2024's.
PAST_CEILINGS: list[dict[str, Any]] = [
    {
        "effective_from": date(2024, 1, 1),
        "max_insurable_income_bgn": 3750.0,
        "act": {
            "dv_material_id": 202043,
            "provision": "ЗБДОО 2024 чл. 9, т. 3",
            "gazette_issue": 106,
            "gazette_date": date(2023, 12, 22),
            "quote": "3. максимален месечен размер на осигурителния доход – 3750 лв.",
        },
    },
    {
        # From April: чл. 9, т. 1 of the same act keeps 3 750 lev to 31 March.
        "effective_from": date(2025, 4, 1),
        "max_insurable_income_bgn": 4130.0,
        "act": {
            "dv_material_id": 233617,
            "provision": "ЗБДОО 2025 чл. 9, т. 2, б. „в“",
            "gazette_issue": 25,
            "gazette_date": date(2025, 3, 25),
            "quote": (
                "б) минимален месечен размер на осигурителния доход за самоосигуряващите се "
                "лица – 1 077 лв.; в) максимален месечен размер на осигурителния доход – 4 130 лв."
            ),
        },
    },
]

# The personal share and the flat tax through the months above. КСО чл. 6 and
# ЗДДФЛ чл. 48, ал. 1 did not move them between 2024 and `BG_PAYROLL_TABLE`'s
# first entry (`docs/sources/benefits.md` §"The ceilings behind an average").
_PAST_EMPLOYEE_RATE = 0.1378
_PAST_INCOME_TAX_RATE = 0.10

# Days the Council of Ministers declared «неприсъствени» once, under КТ чл. 154,
# ал. 3: decision of 19.11.2025. КТ uses the same word for a holiday moved off a
# weekend (ал. 2), so both leave the calendar's working days the same way.
ONE_OFF_DAYS_OFF: dict[date, str] = {
    date(2025, 12, 31): "Решение на Министерския съвет от 19.11.2025 г.",
    date(2026, 1, 2): "Решение на Министерския съвет от 19.11.2025 г.",
}
_FIXED_HOLIDAYS = (
    ((1, 1), (3, 3), (5, 1), (5, 6), (5, 24), (9, 6), (9, 22)),
    ((12, 24), (12, 25), (12, 26)),
)


def orthodox_easter(year: int) -> date:
    """Easter Sunday in the Gregorian calendar, by Meeus's Julian algorithm."""
    d = (19 * (year % 19) + 15) % 30
    e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7
    month, day = divmod(d + e + 114, 31)
    return date(year, month, day + 1) + timedelta(days=13)


def days_off(year: int) -> set[date]:
    """The year's official holidays and the days they move to, КТ чл. 154.

    A holiday on a weekend makes the next working day non-working (ал. 2), the
    four Easter days excepted.
    """
    easter = orthodox_easter(year)
    off = {easter + timedelta(days=n) for n in (-2, -1, 0, 1)}
    fixed = [date(year, m, d) for group in _FIXED_HOLIDAYS for m, d in group]
    off.update(fixed)
    for holiday in fixed:
        if holiday.weekday() < 5:
            continue
        moved = holiday
        while moved.weekday() >= 5 or moved in off:
            moved += timedelta(days=1)
        off.add(moved)
    return off | {d for d in ONE_OFF_DAYS_OFF if d.year == year}


def working_days(year: int, month: int) -> int:
    """The calendar's working days in one month, a five-day week."""
    off = days_off(year)
    day, count = date(year, month, 1), 0
    while day.month == month:
        count += day.weekday() < 5 and day not in off
        day += timedelta(days=1)
    return count


def in_force_entry(as_of: date) -> dict[str, Any]:
    """The newest entry that has begun, whether or not its year has ended.

    A finished year is published with its own `effective_to`, and the page says
    which year the amounts are for. Refusing it would blank a page whose sick
    leave and maternity sums need nothing from the new act.
    """
    begun = [e for e in BG_BENEFITS_TABLE if e["effective_from"] <= as_of]
    return begun[-1] if begun else BG_BENEFITS_TABLE[0]


def next_entry(as_of: date) -> dict[str, Any] | None:
    """The first entry that begins after `as_of`, if the table holds one."""
    return next((e for e in BG_BENEFITS_TABLE if e["effective_from"] > as_of), None)


def cited_acts(as_of: date) -> list[dict[str, Any]]:
    """The acts the arm has to open for what it is about to publish."""
    amounts = [e["act"] for e in (in_force_entry(as_of), next_entry(as_of)) if e]
    return [*amounts, _EMPLOYER_DAYS_ACT]


def _block(entry: dict[str, Any], verified: dict[int, dict[str, Any]] | None) -> dict[str, Any]:
    """One year's rules and amounts in published shape, the same for `next`."""
    rules, amounts = entry["rules"], entry["amounts"]
    return {
        "effective_year": entry["effective_year"],
        "effective_from": entry["effective_from"].isoformat(),
        "effective_to": entry["effective_to"].isoformat(),
        "sick": dict(rules["sick"]),
        "maternity": {
            **rules["maternity"],
            "child_care_month_eur": amounts["child_care_month_eur"],
        },
        "unemployment": {
            **rules["unemployment"],
            "duration": [dict(band) for band in rules["unemployment"]["duration"]],
            "day_min_eur": amounts["unemployment_day_min_eur"],
            "day_max_eur": amounts["unemployment_day_max_eur"],
        },
        "amounts_source": _act_citation(entry["act"], "the year's benefit amounts", verified),
    }


def _pay_steps() -> list[dict[str, Any]]:
    """The ceiling, the personal share and the tax a month's pay went through.

    Each row holds from its first month until the next row's. Every entry of the
    payroll table is here, later ones included: a page read in February averages
    January, and an act already in the gazette may not wait for a refresh.
    """
    past = [
        (e, _PAST_EMPLOYEE_RATE, _PAST_INCOME_TAX_RATE, _act_citation(e["act"], "a ceiling", None))
        for e in PAST_CEILINGS
    ]
    table = [
        (e, round(sum(e["employee_contrib_rates"].values()), 6), e["income_tax_rate"], None)
        for e in BG_PAYROLL_TABLE
    ]
    return [
        {
            "from": entry["effective_from"].isoformat()[:7],
            "max_insurable_income_eur": _pair(entry, "max_insurable_income")[0],
            "employee_rate": employee,
            "income_tax_rate": tax,
            **({"max_insurable_income_source": cite} if cite else {}),
        }
        for entry, employee, tax, cite in past + table
    ]


def build_benefits_payload(
    as_of: date, *, verified: dict[int, dict[str, Any]] | None = None
) -> dict[str, Any]:
    """Assemble `payroll_benefits.json` for the year in force on `as_of`.

    `next` is the following entry in the same shape, once the table holds one,
    so the page changes over on the reader's own date without a refresh.
    """
    entry = in_force_entry(as_of)
    following = next_entry(as_of)
    # A year more than an average needs today: on 1 January a page is still opened
    # as of the December before (`site/scripts/render-clock.mjs`), and that
    # month's average reaches the December two years behind it.
    first = max(as_of.year - 3, int(_pay_steps()[0]["from"][:4]))
    months = [(y, m) for y in range(first, as_of.year + 2) for m in range(1, 13)]
    sources: dict[str, list[dict[str, Any]]] = {
        case: [{"provision": p, "source_url": url} for p, url in rows]
        for case, rows in _SOURCES.items()
    }
    sources["sick"].append(_act_citation(_EMPLOYER_DAYS_ACT, "the employer's days", verified))
    return {
        "schema_version": "1.0",
        "as_of": as_of.isoformat(),
        "source": "legislation",
        "source_url": "https://dv.parliament.bg/",
        "payload_name": "payroll_benefits",
        "bgn_per_eur": BGN_PER_EUR,
        **_block(entry, verified),
        **({"next": _block(following, verified)} if following else {}),
        "sources": sources,
        "pay_steps": _pay_steps(),
        "working_days_by_month": {f"{y}-{m:02d}": working_days(y, m) for y, m in months},
        "notes": (
            "What НОИ pay for sick leave, maternity and unemployment, for an "
            "employee on an employment contract. Percentages, day counts and "
            "waiting periods are КСО's; the daily limits on unemployment benefit "
            "and the monthly amount for a child up to two are set each year by "
            "ЗБДОО. `pay_steps` carries the monthly ceiling on insurable income, "
            "the personal contributions and the tax each month of an average is "
            "read under, and `working_days_by_month` the calendar's working days "
            "under КТ чл. 154. Transcribed from the acts in "
            "pipeline/src/vyarno_pipeline/benefits.py; there is no "
            "machine-readable feed."
        ),
    }
