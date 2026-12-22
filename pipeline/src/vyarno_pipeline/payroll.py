"""Bulgarian payroll parameters — the single source of truth.

Most of these are *legislative* constants (social-contribution rates, the flat
income-tax rate, the maximum insurable income, the statutory minimum
wage), not a scraped series: there is no machine-readable API that
publishes them. But the app's contract is "the SPA is a renderer; the
published JSON is the source of truth" — so instead of hardcoding these
in the SPA's `mirror.js`, we keep ONE dated table here and publish it to
`data/published/payroll.json`. To update after a legislative change:
edit the table below (add a new effective-dated entry — do NOT mutate an
old one) and run `vyarno-pipeline refresh --source payroll`.

The one exception is ТЗПБ, and the line between them is whether a figure
EXISTS as a published cell. The employer's 8,22% for фонд „Пенсии“ does not:
it is КСО чл. 6, ал. 3, т. 9's 7,1 plus чл. 6, ал. 1, т. 4's two 0,56 rises,
added up by a reader, so it is transcribed here with the arithmetic beside it.
The ТЗПБ rate for each of 87 economic activities does exist as a table, moves
every year, and is 87 chances to mistype — so it is fetched from Държавен
вестник by `sources/dv.py` and merged in at build time. `tzpb` on each entry
below is the address of the act, not the rates.

Why effective-dated entries rather than a single current set: Bulgarian
payroll parameters change on statutory boundaries (usually 1 January,
sometimes mid-year). Keeping the history makes each change auditable, lets
`build_payroll_payload(as_of)` pick whichever set was in force on the publish
date, and lets it surface the next scheduled change.

Every entry carries its own provenance (`source_url` + a human note) so
the published JSON is self-describing. The fixed eurozone conversion
rate is 1.95583 BGN/EUR (irrevocable since BG joined the euro area on
2026-01-01); EUR figures below are BGN ÷ 1.95583, rounded to the cent.
"""

from __future__ import annotations

from datetime import date
from typing import Any

# Irrevocable eurozone conversion rate (BG joined 2026-01-01).
BGN_PER_EUR: float = 1.95583


def _eur(bgn: float) -> float:
    """BGN → EUR at the fixed rate, rounded to the cent."""
    return round(bgn / BGN_PER_EUR, 2)


def _bgn(eur: float) -> float:
    """EUR → BGN at the fixed rate, rounded to the stotinka."""
    return round(eur * BGN_PER_EUR, 2)


def _pair(entry: dict[str, Any], field: str) -> tuple[float, float]:
    """The (EUR, BGN) pair for a legislative amount, from whichever side the
    statute actually sets.

    Pre-euro figures were legislated in BGN and the EUR side is a conversion
    (min wage 1213 BGN → €620.20). From 2026-01-01 Bulgaria legislates in
    euro, so the newer figures are EUR-native and the BGN side is the
    conversion: €2300 is the statutory ceiling, and deriving it from a
    rounded 4500 BGN would publish €2300.81 — a figure in no statute.

    An entry supplies exactly one side; the other is computed at the fixed
    rate, so the two can never drift apart in the output.
    """
    eur, bgn = entry.get(f"{field}_eur"), entry.get(f"{field}_bgn")
    if (eur is None) == (bgn is None):
        raise ValueError(
            f"payroll entry effective {entry['effective_from']} must set "
            f"exactly one of {field}_eur / {field}_bgn — got "
            f"eur={eur!r}, bgn={bgn!r}. Set the side the statute sets."
        )
    if eur is None:
        return _eur(float(bgn)), float(bgn)
    return float(eur), _bgn(float(eur))


def _gazette(entry: dict[str, Any]) -> tuple[int | None, str | None]:
    """The ДВ issue an entry's instrument was promulgated in, as (issue, ISO date).

    The entry's `source_url` is dv.parliament.bg's landing page, because it
    stands over a parameter set that several instruments produced and no one
    permalink answers for. P9 says a citation that cannot carry a link carries
    the source name AND the date, and «Държавен вестник · 2026» satisfies
    neither half: a year is not an issue, and four figures on the page hang off
    it. A figure whose own act IS known gets its own permalink instead —
    `_ceiling_citation` is the first of those.

    (None, None) is a legitimate answer and the reason is the January entry.
    Its parameter set is not one act — ЗБДОО for the ceiling and the five
    contribution lines, ЗДДФЛ чл. 48 ал. 1 for the flat rate, a ПМС for the
    minimum wage — so no single issue number is true of it, and inventing one
    that looks right is worse than a caption that names the year. An entry that
    IS one act carries its issue and the site prints it.

    Half a citation is refused rather than published: an issue with no date is
    unfindable in ДВ's own archive, which is indexed by both, and a date with no
    issue names a day on which several were promulgated.
    """
    issue, when = entry.get("gazette_issue"), entry.get("gazette_date")
    if issue is None and when is None:
        return None, None
    if (issue is None) != (when is None):
        raise ValueError(
            f"payroll entry effective {entry['effective_from']} carries half a "
            f"ДВ citation — issue={issue!r}, date={when!r}. Both or neither: "
            f"the gazette's own archive is indexed by the pair."
        )
    if not isinstance(issue, int) or issue <= 0:
        raise ValueError(
            f"payroll entry effective {entry['effective_from']} has gazette_issue"
            f"={issue!r}. ДВ numbers its issues from 1 within each year."
        )
    if when > entry["effective_from"]:
        raise ValueError(
            f"payroll entry effective {entry['effective_from']} says it was "
            f"promulgated on {when} — after it came into force. Promulgation is "
            f"what starts the clock, so the citation and the entry disagree "
            f"about which act this is."
        )
    return issue, when.isoformat()


# ---------------------------------------------------------------------------
# How each employer rate in the table below is arrived at, in the statute's own
# pieces. `test_payroll.py` sums these and asserts they reproduce the entries,
# which is the only thing standing between a mistyped 8,22 and a published one.
#
# Only фонд „Пенсии“ needs the working. КСО чл. 6, ал. 3, т. 7 splits ОЗМ and
# „Безработица“ 60:40 and ЗЗО чл. 40, ал. 1, т. 1 splits health the same way,
# so those three are one multiplication. Пенсии is not 60:40 and never has
# been: чл. 6, ал. 3, т. 9 fixes it at 5,7/7,1 of the original 12,8, and the
# two 1-point rises in чл. 6, ал. 1, т. 4 are each split 0,56/0,44 on their own
# terms. Reading the fund at 60:40 gives 8,88 — a plausible number, 0,66 points
# out, and wrong in the same direction for every salary on the site.
# ---------------------------------------------------------------------------
EMPLOYER_RATE_DERIVATION: dict[str, dict[str, Any]] = {
    "pension": {
        # чл. 6, ал. 1, т. 2, б. „а“ — 12,8 на сто, lifted by т. 4's two rises.
        "employer_parts": (7.1, 0.56, 0.56),
        "employee_parts": (5.7, 0.44, 0.44),
        "statute": "КСО чл. 6, ал. 1, т. 2, б. „а“ и т. 4; разпределение чл. 6, ал. 3, т. 9",
    },
    "pension2": {
        # чл. 157, ал. 1, т. 1, б. „в“ — 5 на сто, split by ал. 3 as 2,8/2,2.
        "employer_parts": (2.8,),
        "employee_parts": (2.2,),
        "statute": "КСО чл. 157, ал. 1, т. 1, б. „в“; разпределение чл. 157, ал. 3",
    },
    "sickness_maternity": {
        # чл. 6, ал. 1, т. 5 — 3,5 на сто, 60:40.
        "employer_parts": (2.1,),
        "employee_parts": (1.4,),
        "statute": "КСО чл. 6, ал. 1, т. 5; разпределение чл. 6, ал. 3, т. 7",
    },
    "unemployment": {
        # чл. 6, ал. 1, т. 6 — едно на сто, 60:40.
        "employer_parts": (0.6,),
        "employee_parts": (0.4,),
        "statute": "КСО чл. 6, ал. 1, т. 6; разпределение чл. 6, ал. 3, т. 7",
    },
    "health": {
        # ЗБНЗОК чл. 2 of 2026 and of 2027 — 8 на сто, 60:40. The rate is the
        # NHIF budget act's and not ЗЗО's: ЗЗО чл. 29, ал. 3 delegates it a
        # year at a time.
        "employer_parts": (4.8,),
        "employee_parts": (3.2,),
        "statute": "ЗБНЗОК чл. 2 за годината; разпределение ЗЗО чл. 40, ал. 1, т. 1",
    },
}

# ---------------------------------------------------------------------------
# НСИ's economic-activity sections, in КИД-2025 divisions — the join that lets
# a reader's chosen sector say anything about ТЗПБ.
#
# **THE TWO SIDES ARE DIFFERENT CLASSIFICATIONS, AND THAT IS THE WHOLE
# CAVEAT.** НСИ publish average wages by NACE Rev. 2 (КИД-2008) SECTION —
# `sector_salary.json`'s twenty rows, keyed by their English name. ЗБДОО sets
# ТЗПБ by КИД-2025 DIVISION, which is NACE Rev. 2.1. So this map crosses a
# revision as well as a level, and it is ours rather than anybody's published
# correspondence.
#
# Two consequences the site has to state rather than smooth over:
#
#   1. A section spans several rates. Ten of the nineteen do — «Преработваща
#      промишленост» runs 0,5% to 1,1% — so a section resolves to a RANGE and
#      never to a representative rate. Picking the modal division would produce
#      one confident number that is wrong for most of the people reading it.
#   2. Rev. 2.1 moved work between divisions, and for the one case that matters
#      the act says so itself. Приложение № 2's Забележка: «Търговия на едро и
#      дребно с автомобили и мотоциклети… (код по КИД-2008 = 45) се премества в
#      икономическа дейност с код 46, 47 и 95 по КИД-2025». So 95 sits under two
#      sections here — G by that note, S by Rev. 2 — and that sentence is the
#      only published correspondence anywhere in this map.
#
# Keys are `sector_salary.json`'s `en_name` verbatim, including НСИ's own
# missing spaces after commas. A key that stops matching drops that section's
# range silently, so `test_payroll.py` checks every key against the published
# payload rather than trusting this list.
# ---------------------------------------------------------------------------
NSI_SECTION_DIVISIONS: dict[str, tuple[str, ...]] = {
    "Agriculture,forestry and fishing": ("01", "02", "03"),
    "Mining and quarrying": ("05", "06", "07", "08", "09"),
    "Manufacturing": tuple(f"{d:02d}" for d in range(10, 34)),
    "Electricity,gas,steam and air conditioning supply": ("35",),
    "Water supply,sewerage,waste management and remediation activities": (
        "36",
        "37",
        "38",
        "39",
    ),
    "Construction": ("41", "42", "43"),
    # 46, 47 and 95 are what the appendix's own Забележка splits 45 into.
    "Wholesale and retail trade;repair of motor vehicles and motorcycles": ("46", "47", "95"),
    "Transportation and storage": ("49", "50", "51", "52", "53"),
    "Accommodation and food service activities": ("55", "56"),
    "Information and communication": ("58", "59", "60", "61", "62", "63"),
    "Financial and insurance activities": ("64", "65", "66"),
    "Real estate activities": ("68",),
    "Professional,scientific and technical activities": (
        "69",
        "70",
        "71",
        "72",
        "73",
        "74",
        "75",
    ),
    "Administrative and support service activities": (
        "77",
        "78",
        "79",
        "80",
        "81",
        "82",
    ),
    "Public administration and defence;compulsory social security": ("84",),
    "Education": ("85",),
    "Human health and social work activities": ("86", "87", "88"),
    "Arts,entertainment and recreation": ("90", "91", "92", "93"),
    "Other service activities": ("94", "95", "96"),
}

# ---------------------------------------------------------------------------
# The dated table. Newest entries LAST. Each entry is the full parameter set
# in force from `effective_from` until the next entry's `effective_from`.
#
# Two ways the future gets in, and they are different facts. An entry dated
# ahead is a whole set already promulgated: `build_payroll_payload` publishes
# it as `next` and the site moves onto it by the reader's own date.
# `scheduled_changes` is ONE figure whose act is printed while the rest of its
# year is not — a minimum-wage decree in November, before the December ЗБДОО.
# ---------------------------------------------------------------------------
# The acts two figures are printed in, read at those materials on 2026-12-22.
# Neither is the ЗБДОО an entry is dated by, so without its own citation each
# would be captioned with a gazette issue that does not contain it. The quote
# is what `dv.fetch_provision` has to find there before the link is published.
_FLAT_TAX_ACT: dict[str, Any] = {
    "dv_material_id": 4611,
    "provision": "ЗДДФЛ чл. 48, ал. 1",
    "gazette_issue": 113,
    "gazette_date": date(2007, 12, 28),
    "quote": "общата годишна данъчна основа по чл. 17 се умножи по данъчна ставка 10 на сто",
}
_OWN_ACTS_2026: dict[str, dict[str, Any]] = {
    "min_wage_gross": {
        "dv_material_id": 238961,
        "provision": "ПМС № 243 от 13.11.2025 г., член единствен, ал. 1",
        "gazette_issue": 98,
        "gazette_date": date(2025, 11, 18),
        "quote": "минималната месечна работна заплата за страната 1213 лв.",
    },
    "income_tax_rate": _FLAT_TAX_ACT,
}

BG_PAYROLL_TABLE: list[dict[str, Any]] = [
    {
        "effective_from": date(2026, 1, 1),
        "effective_year": 2026,
        # Employee-side social-contribution rates, III категория труд,
        # born after 1959 (the default for a typical Sofia office worker).
        # The five lines sum to 13.78%.
        "employee_contrib_rates": {
            "pension": 0.0658,  # ДОО, фонд Пенсии (1st pillar)
            "pension2": 0.0220,  # ДЗПО, Универсален пенсионен фонд (2nd pillar)
            "sickness_maternity": 0.0140,  # ОЗМ
            "unemployment": 0.0040,  # Безработица
            "health": 0.0320,  # ЗОВ, НЗОК
        },
        # The осигурител's side of the SAME five funds, same insured person —
        # III категория труд, born after 1959. Each line is a statute plus its
        # split, and `EMPLOYER_RATE_DERIVATION` below carries the arithmetic
        # that turns the second into the first. They sum to 18,52%, and ТЗПБ
        # is deliberately not among them: it is per economic activity, so it
        # is a range rather than a rate and arrives from `tzpb` instead.
        "employer_contrib_rates": {
            "pension": 0.0822,
            "pension2": 0.0280,
            "sickness_maternity": 0.0210,
            "unemployment": 0.0060,
            "health": 0.0480,
        },
        # ЗБДОО 2026 legislates the WHOLE of 2026 and splits it at 1 August
        # (чл. 14), so both entries in this table read their ТЗПБ table out of
        # one act and differ only in which appendix. The citation rides here
        # rather than on the entry because this entry's own `gazette_issue` is
        # null — its parameters come from several instruments — while its ТЗПБ
        # table comes from exactly one, and `dv.py` refuses a material whose
        # header disagrees with the pair below.
        "tzpb": {
            "dv_material_id": 244982,
            "appendix": "Приложение № 2 към чл. 14, т. 1",
            "gazette_issue": 68,
            "gazette_date": date(2026, 7, 28),
        },
        "income_tax_rate": 0.10,  # flat PIT, no tax-free allowance
        "max_insurable_income_bgn": 4130.0,
        "min_wage_gross_bgn": 1213.0,
        "own_acts": _OWN_ACTS_2026,
        # The rise to €2300 is enacted, not forecast: the National Assembly
        # adopted ЗБДОО 2026 on 22.07.2026 and dated it 01.08.2026. It stays a
        # `scheduled_change` on THIS entry because within this entry's window
        # (01.01–31.07.2026) that is exactly what it is — a change that has
        # not happened yet. The entry below is where it becomes the law.
        "scheduled_changes": [
            {
                "field": "max_insurable_income",
                # Legislated in EUR (post-euro). 2300 × 1.95583 = 4498.41 BGN,
                # so no round BGN figure exists — see `max_insurable_income_eur`
                # on the 2026-08-01 entry for why the EUR side is authoritative.
                "value_eur": 2300.0,
                "effective_from": "2026-08-01",
                "note": (
                    "The maximum insurable income rises from €2111.64 (4130 BGN) "
                    "to €2300 on 2026-08-01, under the State Social Insurance "
                    "Budget Act 2026 adopted by the National Assembly on "
                    "2026-07-22. Until 2026-07-31 inclusive, €2111.64 is in "
                    "force; `in_force_entry` switches on the date."
                ),
            },
        ],
        # A landing page, not a permalink. The instruments are named in `note`
        # below — ЗБДОО for the five contribution rates and the insurance
        # ceiling, ЗДДФЛ чл. 48, ал. 1 for the flat rate, a ПМС for the minimum
        # wage — and ДВ is where each is promulgated. ЗАПСП чл. 4, т. 1 puts
        # «нормативни и индивидуални актове на държавни органи за управление»
        # outside copyright, so this table carries a provenance duty to the
        # reader and no licence condition to anyone. A per-issue permalink goes
        # per FIGURE and not here — see the entry below, where the ceiling has
        # one and this key still does not.
        "source_url": "https://dv.parliament.bg/",
        "note": (
            "Transcribed from Bulgarian legislation, not from a machine-readable "
            "feed: the five employee contribution rates and the maximum insurable "
            "income are ЗБДОО's, the 10% flat rate is ЗДДФЛ чл. 48, ал. 1, and the "
            "minimum wage is set by ПМС. 2026 rates preserve the 2025 schedule "
            "(NAP position circulated 14.01.2026). Minimum wage 1213 BGN and max "
            "insurable income 4130 BGN are the values in force from 2026-01-01. "
            "ЗАПСП чл. 4 puts official texts of a legislative nature outside "
            "copyright, so this table carries no licence condition — it still "
            "carries a provenance duty."
        ),
    },
    {
        # ЗБДОО 2026, обн. ДВ бр. 68 от 28.07.2026, in force 2026-08-01. Only
        # the insurance ceiling moves: the five employee contribution lines, the
        # flat tax and the minimum wage are unchanged, so they are restated
        # verbatim rather than referenced — an entry is the FULL parameter set
        # in force, and a partial one would silently inherit whatever a future
        # edit did to the row above it.
        #
        # These rates have to survive a re-derivation from press coverage,
        # because the coverage that ranks highest describes the DRAFT budget
        # rather than this act. The draft carried a €2352 ceiling and raised
        # фонд "Пенсии" from 14.8% to 16.8% for those born after 1959, which
        # would have lifted the 6.58% employee pension line and the 13.78% total
        # with it. The National Assembly enacted neither. So anyone reconciling
        # this table against an article dated before 2026-07-22 meets two
        # figures that look like corrections and are not — the enacted text
        # keeps every rate and moves only the ceiling.
        #
        # One change in ЗБДОО 2026 this table still does not carry: държавни
        # служители, съдии, прокурори и следователи start paying a personal
        # share at 80:20 until 2026-12-31 and 60:40 after. That is a different
        # insured category from the III категория труд employee modelled here,
        # and НОИ publish its split beside this one — so the figures that look
        # like corrections to the rates below (пенсии 11,8/3,0, ОЗМ 2,8/0,7)
        # are another category's, not a newer reading of this one. Carrying it
        # would mean a second parameter set and a question the calculator does
        # not ask.
        "effective_from": date(2026, 8, 1),
        "effective_year": 2026,
        "employee_contrib_rates": {
            "pension": 0.0658,
            "pension2": 0.0220,
            "sickness_maternity": 0.0140,
            "unemployment": 0.0040,
            "health": 0.0320,
        },
        "employer_contrib_rates": {
            "pension": 0.0822,
            "pension2": 0.0280,
            "sickness_maternity": 0.0210,
            "unemployment": 0.0060,
            "health": 0.0480,
        },
        # Приложение № 2А, not № 2: чл. 14, т. 2 is the table in force from
        # 1 August, and it moves seven activities. Reading the other one would
        # be right for eighty sectors and wrong for seven — «Производство на
        # хранителни продукти» at 0,7% instead of 0,9%, «Архитектурни и
        # инженерни дейности» at 0,7% instead of 0,5%.
        "tzpb": {
            "dv_material_id": 244982,
            "appendix": "Приложение № 2А към чл. 14, т. 2",
            "gazette_issue": 68,
            "gazette_date": date(2026, 7, 28),
        },
        "income_tax_rate": 0.10,
        # EUR-NATIVE, and this is the first entry that has to be. Bulgaria
        # adopted the euro on 2026-01-01, so the budget act sets this figure in
        # euro: €2300 exactly. Deriving it from a BGN value the way every
        # earlier figure is derived would publish €2300.81 (4500 ÷ 1.95583) —
        # a number no statute contains. `max_insurable_income_bgn` is therefore
        # the DERIVED side here, at the same fixed rate, and comes out
        # 4498.41 BGN rather than the round 4500 the press coverage rounds to.
        "max_insurable_income_eur": 2300.0,
        # Per figure rather than on the entry, because the entry's `source_url`
        # covers ten contribution rates, a flat tax and a minimum wage that
        # THIS ACT DOES NOT SET. Pointing one permalink at all of them would be
        # a link that looks checkable and is not, which is worse than the
        # landing page it replaced.
        #
        # Read out of the act at ДВ material 244982 on 2026-08-23: «Чл. 9.
        # Определят се следните размери на месечния осигурителен доход за 2026
        # г.: … 2. от 1 август до 31 декември: … в) максимален месечен размер
        # на осигурителния доход – 2 300 евро.»
        #
        # The id is not derivable from the issue number (`sources/dv.py`), so
        # it is recorded rather than built — and `_ceiling_citation` publishes
        # it only when THIS RUN fetched that material and its own header
        # matched the pair below. An unverified id refuses to publish.
        "max_insurable_income_gazette": {
            "dv_material_id": 244982,
            "provision": "ЗБДОО 2026 чл. 9, т. 2, б. „в“",
            "gazette_issue": 68,
            "gazette_date": date(2026, 7, 28),
        },
        "min_wage_gross_bgn": 1213.0,
        "own_acts": _OWN_ACTS_2026,
        # ПМС № 235 от 29.10.2026 г., обн. ДВ бр. 100 от 3.11.2026 г., read at
        # material 247238 on 2026-12-20. It is a scheduled change and not an
        # entry because an entry is the whole set, and the rest of 2027 came out
        # seven weeks later. The row stays beside the 2027 entry: a payload
        # rebuilt for a day between the two has to know this and not that.
        "scheduled_changes": [
            {
                "field": "min_wage_gross",
                "value_eur": 660.0,
                "effective_from": "2027-01-01",
                "gazette": {
                    "dv_material_id": 247238,
                    "provision": "ПМС № 235 от 29.10.2026 г., член единствен, ал. 1",
                    "gazette_issue": 100,
                    "gazette_date": date(2026, 11, 3),
                    # The act's own words, which `dv.fetch_provision` has to
                    # find in the material before the figure is published.
                    "quote": "минималната месечна работна заплата за страната 660 евро",
                },
                "note": (
                    "The statutory minimum monthly wage rises from €620.20 to "
                    "€660 on 2027-01-01 (hourly €3.98), under Council of "
                    "Ministers Decree No 235 of 2026-10-29 on the basis of "
                    "Labour Code art. 244, promulgated in ДВ бр. 100 of "
                    "2026-11-03."
                ),
            },
        ],
        # ДВ is where the act is promulgated, and now that it has been, it is
        # the citation rather than the National Assembly's bill page: бр. 68 of
        # 2026-07-28 is the text in force. The issue and its date travel as
        # fields, because this URL cannot reach the instrument and the caption
        # therefore has to name it (P9) — four figures on /how/ are captioned
        # off this entry.
        #
        # **Still the landing page, and now for a narrower reason than before.**
        # It is not that a permalink is unreachable: `max_insurable_income_source`
        # above carries one. It is that this key sits over the whole parameter
        # set, and ЗБДОО 2026 sets one figure in it. The minimum wage and the
        # flat tax carry theirs in `own_acts`. The five contribution rates have
        # none: КСО чл. 6 and чл. 157 reached their wording through several
        # issues, so no one of them prints the rate as it stands.
        "source_url": "https://dv.parliament.bg/",
        "gazette_issue": 68,
        "gazette_date": date(2026, 7, 28),
        "note": (
            "State Social Insurance Budget Act 2026 (ЗБДОО 2026), adopted by "
            "the National Assembly on 2026-07-22, promulgated in ДВ бр. 68 of "
            "2026-07-28 and in force 2026-08-01: the maximum insurable income "
            "rises to €2300 for all insured persons. The five employee "
            "contribution rates, the 10% flat tax and the €620.20 minimum wage "
            "are unchanged from 2026-01-01."
        ),
    },
    {
        # ЗБДОО 2027, обн. ДВ бр. 115 от 22.12.2026, read whole at material
        # 248405 that day. The ceiling and the minimum wage move; the ten rates
        # do not, and an act is silent about a rate it leaves alone, so that
        # silence was read too. Its § 5 touches КСО чл. 6 in ал. 5а only, which
        # is държавни служители and the military. ЗБДОО 2026 had dated their
        # split for 2027 at 8,22/6,58, this table's own pair, so no rise for
        # salaried workers was waiting in the code either.
        "effective_from": date(2027, 1, 1),
        "effective_year": 2027,
        "employee_contrib_rates": {
            "pension": 0.0658,
            "pension2": 0.0220,
            "sickness_maternity": 0.0140,
            "unemployment": 0.0040,
            "health": 0.0320,
        },
        "employer_contrib_rates": {
            "pension": 0.0822,
            "pension2": 0.0280,
            "sickness_maternity": 0.0210,
            "unemployment": 0.0060,
            "health": 0.0480,
        },
        # One table for the whole year this time, with no № 2А beside it.
        "tzpb": {
            "dv_material_id": 248405,
            "appendix": "Приложение № 2 към чл. 14",
            "gazette_issue": 115,
            "gazette_date": date(2026, 12, 22),
        },
        "income_tax_rate": 0.10,
        # «Чл. 9. Определят се следните размери на месечния осигурителен доход
        # за 2027 г.: … 3. максимален месечен размер на осигурителния доход –
        # 2 400 евро.»
        "max_insurable_income_eur": 2400.0,
        "max_insurable_income_gazette": {
            "dv_material_id": 248405,
            "provision": "ЗБДОО 2027 чл. 9, т. 3",
            "gazette_issue": 115,
            "gazette_date": date(2026, 12, 22),
        },
        "min_wage_gross_eur": 660.0,
        "own_acts": {
            "min_wage_gross": {
                "dv_material_id": 247238,
                "provision": "ПМС № 235 от 29.10.2026 г., член единствен, ал. 1",
                "gazette_issue": 100,
                "gazette_date": date(2026, 11, 3),
                "quote": "минималната месечна работна заплата за страната 660 евро",
            },
            "income_tax_rate": _FLAT_TAX_ACT,
        },
        "scheduled_changes": [],
        "source_url": "https://dv.parliament.bg/",
        "gazette_issue": 115,
        "gazette_date": date(2026, 12, 22),
        "note": (
            "State Social Insurance Budget Act 2027 (ЗБДОО 2027), adopted by "
            "the National Assembly on 2026-12-09, promulgated in ДВ бр. 115 of "
            "2026-12-22 and in force 2027-01-01: the maximum insurable income "
            "rises to €2400. The minimum wage rises to €660 under Council of "
            "Ministers Decree No 235 of 2026-10-29. The five employee "
            "contribution rates and the 10% flat tax are unchanged; the 8% "
            "health contribution is restated by ЗБНЗОК 2027, чл. 2, in the same "
            "issue."
        ),
    },
]


def _ceiling_citation(entry: dict[str, Any], tzpb: dict[str, Any] | None) -> dict[str, Any] | None:
    """The maximum-insurable-income permalink, or nothing.

    **A permalink is published only for a material this run actually opened.**
    `dv.py` refuses a document whose own «брой: N, от дата D» header disagrees
    with the pair the entry cites, so a verified fetch is the evidence that the
    id addresses the act the entry names. Emitting the URL without that would
    publish a link this pipeline has never followed, and a citation nobody
    checked is the thing this whole field exists against.

    Today the ceiling and the ТЗПБ table come from one act, so the ТЗПБ fetch
    IS that evidence and nothing extra is requested. A year where they part
    raises rather than degrades: the fix is to fetch and verify the second
    material, not to publish its id on trust.

    Two ways to get nothing, and only one of them is a fault:

    - **No fetch ran.** The offline build, which several tests take and which
      cannot reach `data/published/` anyway — `validate.py` refuses a payroll
      payload with no `work_accident` block. Nothing was claimed, so nothing is
      published and nothing is wrong.
    - **A fetch ran and disagrees** with what the entry cites. Now there IS
      evidence and it contradicts the table, so the run stops.

    (None) is also the answer for the entry whose parameters come from several
    instruments and which therefore cites no single one.
    """
    cite = entry.get("max_insurable_income_gazette")
    if cite is None or tzpb is None:
        return None
    want = (cite["dv_material_id"], cite["gazette_issue"], cite["gazette_date"].isoformat())
    got = (
        (tzpb or {}).get("material_id"),
        (tzpb or {}).get("gazette_issue"),
        (tzpb or {}).get("gazette_date"),
    )
    if got != want:
        raise ValueError(
            f"payroll entry effective {entry['effective_from']} cites ДВ material "
            f"{want[0]} (бр. {want[1]} от {want[2]}) for the insurable-income "
            f"ceiling, and this run verified {got}. The permalink would be one "
            f"nothing here has opened. Fetch that material and check its header "
            f"the way `dv.py` does for the ТЗПБ table, or drop the citation."
        )
    return {
        # The URL that was fetched, not one rebuilt from the id beside it. A
        # second construction of the same address is a second thing to keep
        # true, and the one published would be the one nothing opened.
        "source_url": tzpb["source_url"],
        "provision": cite["provision"],
        "gazette_issue": cite["gazette_issue"],
        "gazette_date": cite["gazette_date"].isoformat(),
    }


def in_force_entry(as_of: date) -> dict[str, Any]:
    """The parameter set in force on `as_of` (the latest entry whose
    `effective_from` is on or before that date). Falls back to the
    earliest entry if `as_of` predates the whole table."""
    applicable = [e for e in BG_PAYROLL_TABLE if e["effective_from"] <= as_of]
    return applicable[-1] if applicable else BG_PAYROLL_TABLE[0]


def next_entry(as_of: date) -> dict[str, Any] | None:
    """The first parameter set that comes into force AFTER `as_of`, if its act
    was printed by then: a payload rebuilt for an earlier day must not know it."""
    later = [e for e in BG_PAYROLL_TABLE if e["effective_from"] > as_of]
    return later[0] if later and later[0].get("gazette_date", as_of) <= as_of else None


# The day in December from which a table with no entry for the coming year is
# reported. ЗБДОО is promulgated in the second half of the month in an ordinary
# year, so an earlier date would be a weekly alert about an act that does not
# exist yet, and a later one leaves no working week before 1 January.
NEXT_YEAR_DUE = (12, 15)


def newest_entry_in_words() -> str:
    """What the table holds, to read beside the clauses that may replace it."""
    entry = BG_PAYROLL_TABLE[-1]
    ceiling, _ = _pair(entry, "max_insurable_income")
    wage, _ = _pair(entry, "min_wage_gross")
    rates = ", ".join(
        f"{fund} {entry['employee_contrib_rates'][fund] * 100:.2f}% + {rate * 100:.2f}%"
        for fund, rate in entry["employer_contrib_rates"].items()
    )
    return (
        f"payroll.py's newest entry, effective {entry['effective_from']}: ceiling "
        f"€{ceiling:.2f}, minimum wage €{wage:.2f}, employee + employer {rates}"
    )


def calendar_gap(today: date) -> str | None:
    """What the table owes the calendar on `today`, or None when it owes nothing.

    Two states, one message each, and both name the same job. BEHIND: the
    newest entry is for an earlier year, so every net pay is being computed
    under a ЗБДОО whose own text ends on 31 December. DUE: it is past
    `NEXT_YEAR_DUE` and no entry for next year exists, which is the same
    failure with two weeks' notice. `freshness-check.yml` fails on both every
    Monday, and CI's `calendar` job on the first, on every pull request.
    """
    newest = BG_PAYROLL_TABLE[-1]["effective_year"]
    how = (
        "Add an entry to BG_PAYROLL_TABLE in pipeline/src/vyarno_pipeline/"
        "payroll.py effective 1 January, transcribed from the promulgated acts "
        "only (ЗБДОО and ЗБНЗОК for the ceiling, the rates and the ТЗПБ "
        "appendix, the ПМС for the minimum wage; `vyarno-pipeline read-act` "
        "quotes what they say and refuses one not yet printed), with its own "
        "`tzpb.dv_material_id` and gazette pair. If no budget act is printed, "
        "the entry cites the act that extends the old one. Then `make "
        "refresh-local SOURCE=payroll`. docs/sources/legislative.md "
        '§"The January entry" is the procedure.'
    )
    if newest < today.year:
        return (
            f"the newest BG_PAYROLL_TABLE entry is for {newest} and it is now "
            f"{today.isoformat()}. ЗБДОО is re-enacted every year, so "
            f"`in_force_entry` is still resolving to {newest}'s ceiling, employer "
            f"split and ТЗПБ appendix, and the site says so under every payroll "
            f"figure. {how}"
        )
    if (today.month, today.day) >= NEXT_YEAR_DUE and newest < today.year + 1:
        return (
            f"it is {today.isoformat()} and BG_PAYROLL_TABLE has no entry for "
            f"{today.year + 1}. From 1 January the site marks every net pay it "
            f"prints as out of date, and it stays that way until one exists. {how}"
        )
    return None


def build_work_accident_block(fetched: dict[str, Any]) -> dict[str, Any]:
    """The ТЗПБ block: the statutory span, and the range each НСИ section spans.

    **The per-division table is not published and the per-section ranges are.**
    The site's only question is "what does the reader's sector cost", and it
    asks it with an НСИ section key; 87 division rows would be a payload field
    nothing reads, which is a number nobody checks. What a reader can verify is
    the link, and that reaches the appendix itself.

    A section resolving to ONE rate still publishes `min == max` rather than a
    scalar, so the template renders a range or a figure by comparing them and
    never by asking whether a field is present. The alternative — a scalar for
    the unambiguous nine and a range for the other ten — is two shapes for one
    fact, and the branch that forgets the second one prints «0,5%» over a
    sector that runs to 1,1%.

    Raises ValueError when a section names a division the act does not carry:
    that is the join going stale, and the failure it would otherwise produce is
    a narrower range than the law sets.
    """
    activities = fetched["activities"]

    # ДВ set these as percentages and the payload carries fractions, and the
    # division is not exact: 1.1 / 100 is 0.011000000000000001, which is
    # outside the 0,4–1,1 span КСО sets and would fail its own gate. Rounded
    # once, here, so every consumer of a rate compares the same value.
    def frac(pct: float) -> float:
        return round(pct / 100, 6)

    by_section: dict[str, dict[str, Any]] = {}
    for section, divisions in NSI_SECTION_DIVISIONS.items():
        missing = [d for d in divisions if d not in activities]
        if missing:
            raise ValueError(
                f"{fetched['appendix']} carries no rate for КИД division(s) "
                f"{missing} — mapped to «{section}» by NSI_SECTION_DIVISIONS. "
                f"КИД-2025 has been renumbered, and dropping them silently "
                f"would narrow that section's published range."
            )
        rates = sorted({frac(activities[d]["rate_pct"]) for d in divisions})
        by_section[section] = {"min": rates[0], "max": rates[-1]}

    all_rates = sorted({frac(row["rate_pct"]) for row in activities.values()})
    return {
        "min": all_rates[0],
        "max": all_rates[-1],
        "classification": "КИД-2025",
        "appendix": fetched["appendix"],
        "source_url": fetched["source_url"],
        "gazette_issue": fetched["gazette_issue"],
        "gazette_date": fetched["gazette_date"],
        # Which section the ranges are keyed by, so the SPA never has to guess
        # that these are НСИ's own labels rather than ЗБДОО's activity names.
        "section_classification": "КИД-2008",
        "by_nsi_section": by_section,
    }


def _act_citation(
    cite: dict[str, Any], what: str, verified: dict[int, dict[str, Any]] | None
) -> dict[str, Any]:
    """One figure's act as published: the provision, the issue and, once opened, the link.

    **The permalink follows `_ceiling_citation`'s rule**: only for a material
    this run opened, whose header and wording `dv.fetch_provision` matched. An
    offline build still carries the issue and its date, which is a citation; a
    run that verified a different material stops.
    """
    want = (cite["dv_material_id"], cite["gazette_issue"], cite["gazette_date"].isoformat())
    out = {"provision": cite["provision"], "gazette_issue": want[1], "gazette_date": want[2]}
    if verified is None:
        return out
    seen = verified.get(want[0]) or {}
    got = (seen.get("material_id"), seen.get("gazette_issue"), seen.get("gazette_date"))
    if got != want:
        raise ValueError(
            f"{what} cites ДВ material {want[0]} (бр. {want[1]} от {want[2]}), "
            f"and this run verified {got}. Open that material with "
            f"`dv.fetch_provision` or drop the citation."
        )
    return {**out, "source_url": seen["source_url"]}


def cited_provisions(entry: dict[str, Any], as_of: date) -> list[dict[str, Any]]:
    """Every act the arm has to open for one entry, beside its ТЗПБ appendix."""
    ahead = [sc["gazette"] for sc in entry.get("scheduled_changes", []) if "gazette" in sc]
    return [
        *entry.get("own_acts", {}).values(),
        *(cite for cite in ahead if cite["gazette_date"] <= as_of),
    ]


def _scheduled_changes(
    entry: dict[str, Any], as_of: date, verified: dict[int, dict[str, Any]] | None
) -> list[dict[str, Any]]:
    """An entry's scheduled changes as published rows.

    **A change is published from the day its act was promulgated, never
    before.** A row cites the ДВ issue that printed it, and a payload rebuilt
    for a date before that issue would otherwise announce a decree nobody had
    signed — the table rewriting what it knew on a past day.
    """
    rows = []
    for sc in entry.get("scheduled_changes", []):
        cite = sc.get("gazette")
        if cite is not None and cite["gazette_date"] > as_of:
            continue
        # The side the act sets is the one the entry carries; the euro figure
        # is published either way, because that is the one the site reads.
        eur, _ = _pair({**sc, "effective_from": entry["effective_from"]}, "value")
        row: dict[str, Any] = {k: v for k, v in sc.items() if k != "gazette"} | {"value_eur": eur}
        if cite is not None:
            row |= _act_citation(cite, f"the scheduled {sc['field']} change", verified)
        rows.append(row)
    return rows


def _parameter_block(
    e: dict[str, Any],
    tzpb: dict[str, Any] | None,
    verified: dict[int, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """One entry's parameters in published shape.

    A function of the entry alone so the set in force and the set that follows
    it are built by the same lines: `next` is this, called on the next entry,
    and the site can move onto it without learning a second shape.

    Each amount is published as a EUR/BGN pair, and `_pair` derives whichever
    side the statute does not set, so the two cannot drift apart in the output
    whichever direction the conversion ran.
    """
    rates = dict(e["employee_contrib_rates"])
    rates_out = {**rates, "total": round(sum(rates.values()), 6)}

    employer = dict(e["employer_contrib_rates"])
    # The employer total EXCLUDES ТЗПБ, and the field name cannot say so — so
    # the constraint is stated here and in the payload's `notes`. ТЗПБ is per
    # economic activity, so there is no one number to add; a `total` quietly
    # carrying the 0,4% floor would understate every construction employer by
    # 0,7% of gross and read like the whole figure.
    employer_out = {**employer, "total": round(sum(employer.values()), 6)}

    max_ins_eur, max_ins_bgn = _pair(e, "max_insurable_income")
    min_wage_eur, min_wage_bgn = _pair(e, "min_wage_gross")
    gazette_issue, gazette_date = _gazette(e)
    ceiling = _ceiling_citation(e, tzpb)

    return {
        # Both keys always, `null` where the entry's parameters come from more
        # than one act. An absent key would leave the site unable to tell "this
        # set has no single instrument" from "an envelope written before the
        # citation was published", and those want different captions.
        "gazette_issue": gazette_issue,
        "gazette_date": gazette_date,
        "effective_year": e["effective_year"],
        "effective_from": e["effective_from"].isoformat(),
        "employee_contrib_rates": rates_out,
        "employer_contrib_rates": employer_out,
        # Absent when the build did not fetch it, and `validate.py` refuses to
        # publish a payroll payload in that state. It may not default to the
        # 0,4% floor or to an empty map: both render as a labour cost that is
        # complete and too low, and the reader has no way to tell.
        **({"work_accident": build_work_accident_block(tzpb)} if tzpb else {}),
        "income_tax_rate": e["income_tax_rate"],
        "max_insurable_income_eur": max_ins_eur,
        "max_insurable_income_bgn": max_ins_bgn,
        # Present only where the entry cites one act for this figure AND the
        # run verified it. Absent is not a gap to fill with the envelope's own
        # `source_url`: that is ДВ's landing page, and the whole reason this
        # key exists is that the landing page cannot say which instrument any
        # one figure comes from.
        **({"max_insurable_income_source": ceiling} if ceiling else {}),
        "min_wage_gross_eur": min_wage_eur,
        "min_wage_gross_bgn": min_wage_bgn,
        # `min_wage_gross_source` and `income_tax_rate_source`, in the shape the
        # site already reads once a scheduled decree has moved a figure.
        **{
            f"{field}_source": _act_citation(cite, f"the {field} in force", verified)
            for field, cite in e.get("own_acts", {}).items()
        },
        # NB: no `min_hourly_wage_bgn`. The statutory hourly minimum is a
        # real figure and worth publishing WHEN something renders it — add it
        # with its consumer and its test in the same commit, not ahead of
        # them. A payload field nothing reads is a number nobody checks.
    }


def build_payroll_payload(
    as_of: date,
    *,
    tzpb: dict[str, Any] | None = None,
    next_tzpb: dict[str, Any] | None = None,
    verified: dict[int, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Assemble the `payroll.json` payload for the set in force on `as_of`.

    **And the set that follows it, when the table already holds one.** The site
    is static and a statutory boundary falls at midnight, so a payload that
    carried only today's law would need a refresh to run, merge and deploy
    before the first reader of 1 January — and ДВ refuse the runner often
    enough that it has not. `next` is that entry in the same shape, and
    `site/src/lib/view/payroll.js#payrollInForce` picks between the two by the
    reader's own date in Sofia.

    `tzpb` and `next_tzpb` are each entry's own appendix, fetched; `verified`
    is every other ДВ material this run opened, by `idMat`.
    """
    e = in_force_entry(as_of)
    block = _parameter_block(e, tzpb, verified)
    following = next_entry(as_of)

    return {
        "schema_version": "1.0",
        "as_of": as_of.isoformat(),
        "source": "legislation",
        "source_url": e.get("source_url", ""),
        "gazette_issue": block.pop("gazette_issue"),
        "gazette_date": block.pop("gazette_date"),
        "payload_name": "payroll",
        "effective_year": block.pop("effective_year"),
        "effective_from": block.pop("effective_from"),
        "bgn_per_eur": BGN_PER_EUR,
        **block,
        "scheduled_changes": _scheduled_changes(e, as_of, verified),
        **({"next": _parameter_block(following, next_tzpb, verified)} if following else {}),
        "notes": (
            "Bulgarian payroll parameters for employee net-pay math "
            f"(effective {e['effective_year']}). Employee social contributions "
            f"total {block['employee_contrib_rates']['total'] * 100:.2f}% (III "
            "категория труд, born after 1959) "
            f"plus a {e['income_tax_rate'] * 100:.0f}% flat income tax; social "
            "contributions are capped at the maximum insurable income (the "
            "income-tax base is NOT capped). The employer pays a further "
            f"{block['employer_contrib_rates']['total'] * 100:.2f}% on the same "
            "capped base, and "
            "that total EXCLUDES ТЗПБ, which is set per economic activity and "
            "published under `work_accident` as a range. Legislative constants "
            "— there is no machine-readable feed; maintained as a dated table "
            "in pipeline/src/vyarno_pipeline/payroll.py, except the ТЗПБ table, "
            "which is read from Държавен вестник. " + e.get("note", "")
        ),
    }
