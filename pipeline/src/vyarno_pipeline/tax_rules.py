"""The tax rules a household files under: two reliefs and three contracts.

What a parent takes off the year's tax for their children, by the year the income
was earned in; what comes off a salary's taxable base for somebody with half or
more of their working capacity gone; and what the acts take out of a fee paid
under a civil contract or to somebody self-employed. No feed publishes any of it, so this is a dated table
like `payroll.py`'s, written to `payroll_tax_rules.json` by the payroll arm.

`docs/sources/tax-rules.md` holds every rule with its article and its words, and
what is left out and why. The reader's own sum is worked in their browser
(`site/src/lib/taxback.js` and `contracts.js`).

**A relief belongs to the year of the income and never to today's date.** The
parts of the file that follow the calendar are the contracts; `child_relief.years`
is a list, and the page picks from it by whose filing window is open.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from vyarno_pipeline.payroll import (
    BG_PAYROLL_TABLE,
    BGN_PER_EUR,
    _act_citation,
)

_NOI_FILES = "https://www.nssi.bg/wp-content/uploads"
KSO_URL = f"{_NOI_FILES}/KCO-7.pdf"
KT_URL = f"{_NOI_FILES}/KT-2.pdf"
SELF_INSURED_ORDINANCE_URL = f"{_NOI_FILES}/NOOSLBGIRCHML.pdf"
ZZO_URL = "https://www.nhif.bg/bg/regulatory/laws"

INCOME_TAX_RATE = 0.10

_ZDDFL_2026 = {"dv_material_id": 247995, "gazette_issue": 110, "gazette_date": date(2026, 12, 8)}

# **To add an income year: one entry**, with the sums out of the act that sets
# them, its `idMat`, issue and its own words. ЗДДФЛ carries the sums from 2027,
# so a later year is a new entry only where an act moves them; read the year's
# ЗДБРБ too, which set them on its own from 2021 to 2026. `month` is the act's
# own reduction of the monthly base and `quarter_tax` of the quarterly tax: the
# same relief said twice more, which is what `validate_tax_rules` checks by.
BG_CHILD_RELIEF_TABLE: list[dict[str, Any]] = [
    {
        "income_year": 2026,
        "children_eur": (3067.75, 6135.50, 9203.25),
        "disability_eur": 6135.50,
        "month_children_eur": (255.65, 511.29, 766.94),
        "month_disability_eur": 511.29,
        "quarter_tax_children_eur": (76.69, 153.39, 230.08),
        "quarter_tax_disability_eur": 153.39,
        "act": {
            "dv_material_id": 245041,
            "provision": "ЗДБРБ 2026, § 3 от преходните и заключителните разпоредби",
            "gazette_issue": 69,
            "gazette_date": date(2026, 7, 31),
            "quote": (
                "1. едно ненавършило пълнолетие дете – в размер на 3 067,75 евро; "
                "2. две ненавършили пълнолетие деца – в размер на 6 135,50 евро; "
                "3. три и повече ненавършили пълнолетие деца – в размер на 9 203,25 евро."
            ),
        },
    },
    {
        "income_year": 2027,
        "children_eur": (5000.0, 10000.0, 15000.0),
        "disability_eur": 12000.0,
        "month_children_eur": (416.66, 833.33, 1250.0),
        "month_disability_eur": 1000.0,
        "quarter_tax_children_eur": (125.0, 250.0, 375.0),
        "quarter_tax_disability_eur": 300.0,
        "act": {
            "dv_material_id": 247995,
            "provision": "ЗДДФЛ чл. 22в, ал. 1 и чл. 22г, ал. 1, изм. от 1.01.2027 г.",
            "gazette_issue": 110,
            "gazette_date": date(2026, 12, 8),
            "quote": (
                "1. В т. 1 думите „двеста лв.“ се заменят с „5000 евро“. "
                "2. В т. 2 думите „четиристотин лв.“ се заменят с „10 000 евро“. "
                "3. В т. 3 думите „шестстотин лв.“ се заменят с „15 000 евро“. "
                "§ 4. В чл. 22г, ал. 1 думите „2000 лв.“ се заменят с „12 000 евро“."
            ),
        },
        # A second relief, on top of the first, for what was paid for the child
        # that year: the most that comes off the base, and what it is asked for with.
        "spending": {
            "children_eur": (2000.0, 4000.0, 6000.0),
            "act": {
                **_ZDDFL_2026,
                "provision": "ЗДДФЛ чл. 22ж, ал. 1",
                "quote": (
                    "1. 2000 евро – при едно ненавършило пълнолетие дете; "
                    "2. 4000 евро – при две ненавършили пълнолетие деца; "
                    "3. 6000 евро – при три и повече ненавършили пълнолетие деца."
                ),
            },
            "rules": {
                "paper": {
                    **_ZDDFL_2026,
                    "provision": "ЗДДФЛ чл. 22ж, ал. 2, т. 6",
                    "quote": "В документа се посочва името на детето, ползвател на стоката или услугата",
                },
                "mixed": {
                    **_ZDDFL_2026,
                    "provision": "ЗДДФЛ чл. 22ж, ал. 11",
                    "quote": (
                        "Когато стойността на дейността по ал. 1 не е обособена, разходът не се "
                        "признава за целите на данъчното облекчение"
                    ),
                },
                "paid_by_others": {
                    **_ZDDFL_2026,
                    "provision": "ЗДДФЛ чл. 22ж, ал. 12",
                    "quote": (
                        "Алинея 1 не се прилага за разходи или част от тях, които са възстановени "
                        "или заплатени от трето лице"
                    ),
                },
                "employer": {
                    **_ZDDFL_2026,
                    "provision": "ЗДДФЛ чл. 49, ал. 4, т. 8",
                    "quote": "8. декларация по чл. 22ж, ал. 7, включително приложенията към нея",
                },
            },
        },
    },
]

# The rules around the sums, each opened in the issue that printed its wording.
# ЗДДФЛ in one text is not on ДВ, which prints amendments, and НАП's own copy
# refuses automated requests, so each link is the amendment that set the rule.
_ZDDFL = {"dv_material_id": 132294, "gazette_issue": 98, "gazette_date": date(2018, 11, 27)}
_ZDDFL_2016 = {"dv_material_id": 109620, "gazette_issue": 97, "gazette_date": date(2016, 12, 6)}
_ZDDFL_2006 = {"dv_material_id": 2858, "gazette_issue": 95, "gazette_date": date(2006, 11, 24)}
CHILD_RELIEF_RULES: dict[str, dict[str, Any]] = {
    # Up to the year's taxable base; the other parent may claim what is left.
    "limit": {
        **_ZDDFL,
        "provision": "ЗДДФЛ чл. 22в, ал. 4",
        "quote": (
            "Когато размерът на данъчното облекчение е по-висок от сумата на годишните "
            "данъчни основи по чл. 17, разликата може да се ползва от другия родител"
        ),
    },
    # Parents who are not married, and in ал. 6, т. 1 the same for the divorced.
    "apart": {
        "dv_material_id": 233694,
        "provision": "ЗДДФЛ чл. 22в, ал. 6",
        "gazette_issue": 26,
        "gazette_date": date(2025, 3, 27),
        "quote": (
            "в случаите, в които не е налице сключен брак между родителите, при условие "
            "че другият родител няма да ползва данъчното облекчение за съответната "
            "данъчна година"
        ),
    },
    "ages": {
        "dv_material_id": 169756,
        "provision": "ЗДДФЛ чл. 22в, ал. 7",
        "gazette_issue": 17,
        "gazette_date": date(2022, 3, 1),
        "quote": "Данъчното облекчение се ползва включително за годината, в която детето е родено",
    },
    "debts": {
        **_ZDDFL_2016,
        "provision": "ЗДДФЛ чл. 23, ал. 2",
        "quote": (
            "Данъчните облекчения се ползват, при условие че данъчно задълженото лице "
            "няма подлежащи на принудително изпълнение публични задължения към датата "
            "на подаване на годишната данъчна декларация"
        ),
    },
    "employer": {
        **_ZDDFL_2006,
        "provision": "ЗДДФЛ чл. 49, ал. 4",
        "quote": "в срок от 30 ноември до 31 декември на данъчната година следните документи",
    },
    "employer_pays": {
        **_ZDDFL_2006,
        "provision": "ЗДДФЛ чл. 49, ал. 6",
        "quote": (
            "работодателят до 31 януари на следващата година възстановява разликата на лицето"
        ),
    },
    "return": {
        **_ZDDFL,
        "provision": "ЗДДФЛ чл. 53, ал. 1",
        "quote": "в ал. 1 думите „до 30 април“ се заменят с „от 10 януари до 30 април“",
    },
}

# What comes off the taxable base of somebody who has lost 50% or more of their
# working capacity by a decision in force, from the year given until the next row's. The
# act prints a year and a month of it, and the month is what an employer takes off
# every payslip. **To add a year: one entry**, where an act amends чл. 18.
_ZDDFL_18 = {
    **_ZDDFL_2026,
    "provision": "ЗДДФЛ чл. 18, изм. от 1.01.2027 г.",
    "quote": (
        "„съответно с 5280 евро – за 2027 г., с 6660 евро – за 2028 г. и с 8100 евро – от "
        "2029 г.“. 2. В ал. 2 думите „с 660 лв.“ се заменят със „съответно с 440 евро – за "
        "2027 г., с 555 евро – за 2028 г. и с 675 евро – от 2029 г.“."
    ),
}
BG_DISABILITY_RELIEF_TABLE: list[dict[str, Any]] = [
    {
        "from_income_year": 2008,
        "year_bgn": 7920.0,
        "month_bgn": 660.0,
        "act": {
            "dv_material_id": 4611,
            "provision": "ЗДДФЛ чл. 18",
            "gazette_issue": 113,
            "gazette_date": date(2007, 12, 28),
            "quote": (
                "с 50 и с над 50 на сто намалена работоспособност, определена с влязло в сила "
                "решение на компетентен орган, се намалява със 7920 лв., включително за годината "
                "на настъпване на неработоспособността и за годината на изтичане срока на "
                "валидност на решението. (2) Месечната данъчна основа по чл. 42, ал. 2 за доходи "
                "от трудови правоотношения на лица с 50 и с над 50 на сто намалена "
                "работоспособност се намалява с 660 лв."
            ),
        },
    },
    {"from_income_year": 2027, "year_eur": 5280.0, "month_eur": 440.0, "act": _ZDDFL_18},
    {"from_income_year": 2028, "year_eur": 6660.0, "month_eur": 555.0, "act": _ZDDFL_18},
    {"from_income_year": 2029, "year_eur": 8100.0, "month_eur": 675.0, "act": _ZDDFL_18},
]

# **To add a year: one entry**, from чл. 9 of the promulgated ЗБДОО. Read its
# closing provisions for a change to КСО чл. 4, 6 or 157 first.
BG_CONTRACTS_TABLE: list[dict[str, Any]] = [
    {
        "effective_from": date(2026, 8, 1),
        "effective_to": date(2026, 12, 31),
        "effective_year": 2026,
        "self_employed_min_eur": 620.20,
        "act": {
            "dv_material_id": 244982,
            "provision": "ЗБДОО 2026 чл. 9, т. 2, б. „б“",
            "gazette_issue": 68,
            "gazette_date": date(2026, 7, 28),
            "quote": (
                "б) минимален месечен размер на осигурителния доход за самоосигуряващите се "
                "лица – 620,20 евро; в) максимален месечен размер на осигурителния доход – "
                "2 300 евро."
            ),
        },
    },
    {
        "effective_from": date(2027, 1, 1),
        "effective_to": date(2027, 12, 31),
        "effective_year": 2027,
        "self_employed_min_eur": 660.0,
        "act": {
            "dv_material_id": 248405,
            "provision": "ЗБДОО 2027 чл. 9, т. 2",
            "gazette_issue": 115,
            "gazette_date": date(2026, 12, 22),
            "quote": (
                "2. минимален месечен размер на осигурителния доход за самоосигуряващите се "
                "лица – 660 евро; 3. максимален месечен размер на осигурителния доход – "
                "2 400 евро."
            ),
        },
    },
]

# The recognised expenses of a fee: a quarter, with no paper to show for it.
_EXPENSES_ACT: dict[str, Any] = {
    "dv_material_id": 4611,
    "provision": "ЗДДФЛ чл. 29, ал. 1",
    "gazette_issue": 113,
    "gazette_date": date(2007, 12, 28),
    "quote": (
        "с 25 на сто за доходи от упражняване на свободна професия или възнаграждения "
        "по извънтрудови правоотношения"
    ),
}
EXPENSES_RATE = 0.25

# Which funds each contract pays into: КСО чл. 4, ал. 3, т. 5 and чл. 6 for a
# civil contract, чл. 4, ал. 3, т. 1 and ал. 4 for somebody self-employed, чл.
# 157 for the second pension, ЗЗО чл. 40 for health. No unemployment in either.
_FEE_FUNDS = ("pension", "pension2", "health")
_SICKNESS_FUND = "sickness_maternity"

# The two codes and the health act in their administrator's own edition.
_CONTRACT_PAGES: tuple[tuple[str, str], ...] = (
    ("КСО чл. 4, ал. 1, 3 и 4, чл. 6 и чл. 157", KSO_URL),
    ("ЗЗО чл. 40, ал. 1, т. 2 и 3", ZZO_URL),
    (
        "Наредба за обществено осигуряване на самоосигуряващите се лица, чл. 1",
        SELF_INSURED_ORDINANCE_URL,
    ),
    ("КТ чл. 155, ал. 1 и 4", KT_URL),
)


def child_relief_years(as_of: date) -> list[dict[str, Any]]:
    """Every printed income year whose return can still be filed, or the newest."""
    printed = [e for e in BG_CHILD_RELIEF_TABLE if e["act"]["gazette_date"] <= as_of]
    still_open = [e for e in printed if _windows(e["income_year"])[3] >= as_of]
    return still_open or printed[-1:]


def disability_relief_rows(as_of: date) -> list[dict[str, Any]]:
    """The row in force on `as_of` and every printed one after it."""
    printed = [e for e in BG_DISABILITY_RELIEF_TABLE if e["act"]["gazette_date"] <= as_of]
    begun = [e for e in printed if e["from_income_year"] <= as_of.year]
    return printed[len(begun) - 1 :]


def _windows(income_year: int) -> tuple[date, date, date, date, date]:
    """The act's days for one income year: чл. 49, ал. 4 and 6, and чл. 53, ал. 1."""
    after = income_year + 1
    return (
        date(income_year, 11, 30),
        date(income_year, 12, 31),
        date(after, 1, 10),
        date(after, 4, 30),
        date(after, 1, 31),
    )


def in_force_entry(as_of: date) -> dict[str, Any]:
    """The newest entry that has begun; a finished year keeps its own last day."""
    begun = [e for e in BG_CONTRACTS_TABLE if e["effective_from"] <= as_of]
    return begun[-1] if begun else BG_CONTRACTS_TABLE[0]


def next_entry(as_of: date) -> dict[str, Any] | None:
    """The first entry that begins after `as_of`, if its act was printed by then."""
    later = next((e for e in BG_CONTRACTS_TABLE if e["effective_from"] > as_of), None)
    return later if later and later["act"]["gazette_date"] <= as_of else None


def cited_acts(as_of: date) -> list[dict[str, Any]]:
    """Every provision the arm has to find printed before it publishes a figure."""
    contracts = [e["act"] for e in (in_force_entry(as_of), next_entry(as_of)) if e]
    years = child_relief_years(as_of)
    spending = [e["spending"] for e in years if "spending" in e]
    return [
        *(e["act"] for e in years),
        *(cite for s in spending for cite in (s["act"], *s["rules"].values())),
        *CHILD_RELIEF_RULES.values(),
        *(e["act"] for e in disability_relief_rows(as_of)),
        *contracts,
        _EXPENSES_ACT,
    ]


def _spending(row: dict[str, Any], verified: dict[int, dict[str, Any]] | None) -> dict[str, Any]:
    """The relief for money paid for the child, off the same base as the year's own."""
    return {
        "children_eur": list(row["children_eur"]),
        "source": _act_citation(row["act"], "the relief for money paid", verified),
        "rules": {
            key: _act_citation(cite, f"the rule «{key}» on money paid", verified)
            for key, cite in row["rules"].items()
        },
    }


def _relief(entry: dict[str, Any], verified: dict[int, dict[str, Any]] | None) -> dict[str, Any]:
    """One income year's relief, off the base, and the days it is claimed on."""
    opens, closes, files_from, files_to, paid_by = _windows(entry["income_year"])
    return {
        "income_year": entry["income_year"],
        "children_eur": list(entry["children_eur"]),
        "disability_eur": entry["disability_eur"],
        "month_children_eur": list(entry["month_children_eur"]),
        "month_disability_eur": entry["month_disability_eur"],
        "quarter_tax_children_eur": list(entry["quarter_tax_children_eur"]),
        "quarter_tax_disability_eur": entry["quarter_tax_disability_eur"],
        "employer_from": opens.isoformat(),
        "employer_until": closes.isoformat(),
        "employer_pays_by": paid_by.isoformat(),
        "return_from": files_from.isoformat(),
        "return_until": files_to.isoformat(),
        "source": _act_citation(entry["act"], "the year's child relief", verified),
        **({"spending": _spending(entry["spending"], verified)} if "spending" in entry else {}),
    }


def _disability(
    entry: dict[str, Any], verified: dict[int, dict[str, Any]] | None
) -> dict[str, Any]:
    """What comes off the base from one income year on, in euro, as the act rounds it."""

    def eur(period: str) -> float:
        lev = entry.get(f"{period}_bgn")
        return entry[f"{period}_eur"] if lev is None else round(lev / BGN_PER_EUR, 2)

    return {
        "from_income_year": entry["from_income_year"],
        "year_eur": eur("year"),
        "month_eur": eur("month"),
        "source": _act_citation(entry["act"], "the relief for lost working capacity", verified),
    }


def _contracts(entry: dict[str, Any], verified: dict[int, dict[str, Any]] | None) -> dict[str, Any]:
    """One year's rules for a fee, the same shape for `next`.

    The rates are `BG_PAYROLL_TABLE`'s for the same day, added over the funds a
    fee pays into: they are the same five contributions, and a second copy here
    could move without the first.
    """
    rates = [e for e in BG_PAYROLL_TABLE if e["effective_from"] <= entry["effective_from"]][-1]
    person, payer = rates["employee_contrib_rates"], rates["employer_contrib_rates"]
    basic = sum(person[f] + payer[f] for f in _FEE_FUNDS)
    sickness = person[_SICKNESS_FUND] + payer[_SICKNESS_FUND]
    return {
        "effective_year": entry["effective_year"],
        "effective_from": entry["effective_from"].isoformat(),
        "effective_to": entry["effective_to"].isoformat(),
        "expenses_rate": EXPENSES_RATE,
        "civil_person_rate": round(sum(person[f] for f in _FEE_FUNDS), 4),
        "civil_payer_rate": round(sum(payer[f] for f in _FEE_FUNDS), 4),
        "self_employed_rate": round(basic, 4),
        "self_employed_sickness_rate": round(sickness, 4),
        "self_employed_min_eur": entry["self_employed_min_eur"],
        "amounts_source": _act_citation(entry["act"], "the self-employed minimum", verified),
    }


def build_tax_rules_payload(
    as_of: date, *, verified: dict[int, dict[str, Any]] | None = None
) -> dict[str, Any]:
    """Assemble `payroll_tax_rules.json` for the rules in force on `as_of`.

    `next` is the following contracts entry in the same shape, once the table
    holds one, so the page changes over on the reader's own date. The two reliefs
    are outside both: see the module docstring.
    """
    following = next_entry(as_of)
    return {
        "schema_version": "1.0",
        "as_of": as_of.isoformat(),
        "source": "legislation",
        "source_url": "https://dv.parliament.bg/",
        "payload_name": "payroll_tax_rules",
        "bgn_per_eur": BGN_PER_EUR,
        **_contracts(in_force_entry(as_of), verified),
        **({"next": _contracts(following, verified)} if following else {}),
        "child_relief": {
            "income_tax_rate": INCOME_TAX_RATE,
            "years": [_relief(e, verified) for e in child_relief_years(as_of)],
            "rules": {
                key: _act_citation(cite, f"the rule «{key}»", verified)
                for key, cite in CHILD_RELIEF_RULES.items()
            },
        },
        "disability_relief": [_disability(e, verified) for e in disability_relief_rows(as_of)],
        "sources": [
            _act_citation(_EXPENSES_ACT, "the recognised expenses", verified),
            *({"provision": p, "source_url": url} for p, url in _CONTRACT_PAGES),
        ],
        "notes": (
            "Child relief under ЗДДФЛ чл. 22в and 22г, taken off the year's taxable "
            "base and worth 10% of it, by the year the income was earned in, with "
            "the days it is claimed on, and under чл. 22ж the most that comes off "
            "for money paid for the child; what comes off the base under чл. 18 for "
            "somebody with 50% or more of their working capacity gone, by the year it "
            "starts from; and what a fee pays under a civil contract "
            "or to somebody self-employed: recognised expenses of 25%, each side's "
            "contributions and the self-employed minimum. The ceiling, the minimum "
            "wage and the tax are payroll.json's. Transcribed from the acts in "
            "pipeline/src/vyarno_pipeline/tax_rules.py; there is no "
            "machine-readable feed."
        ),
    }
