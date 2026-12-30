"""What every published number is, said a second time and by hand.

`audit.py` asks the publishers and compares; this file is what it asks for.
The tables below name the cube, unit, adjustment, geography and period behind
each figure of `data/published/`, and import nothing from `sources/`,
`transform.py` or `citations.py`: a connector that asks for the wrong cell
writes a figure every gate passes, and only a second statement disagrees.

**A new field is declared here or `test_audit.py` fails.** `hold` stands it on
publishers' cells, `ours` works it out again from numbers that are held, and
`beyond` names the publisher no program can ask.
"""

from __future__ import annotations

import itertools
import statistics
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date
from math import exp, log
from typing import Any, NamedTuple

# fmt: off
MEMBERS = (
    "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "ES", "FI", "FR", "HR", "HU",
    "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK",
)
# fmt: on
AREAS = ("EU27_2020", "EA21")
EURO_FROM = "2026-01"
BGN_PER_EUR = 1.95583


# --- what a figure is -------------------------------------------------------


@dataclass(frozen=True)
class Table:
    """One publisher's table and the cut of it we publish from.

    `pinned` names EVERY dimension the table has but time. A dimension held to
    one code is that code for every figure; one with several is named by each
    figure. A table that grows a dimension nobody named here is reported, rather than
    answering for a cut nobody chose.
    """

    dataset: str
    pinned: tuple[tuple[str, tuple[str, ...] | None], ...]
    since: str | None = None

    def at(self, period: str, **codes: str) -> Cell:
        coords = {d: c[0] for d, c in self.pinned if c and len(c) == 1}
        coords.update(codes)
        return Cell(self, tuple(sorted(coords.items())), period)


class Cell(NamedTuple):
    table: Table
    coords: tuple[tuple[str, str], ...]
    period: str


def eurostat(dataset: str, since: str | None = None, /, **dims: Any) -> Table:
    pinned = {k: (v,) if isinstance(v, str) else v for k, v in dims.items()}
    return Table(dataset, tuple(sorted(pinned.items())), since)


_HICP = {"freq": "M", "geo": "BG", "coicop18": None}
HICP_RATE = eurostat("prc_hicp_minr", "2025-01", unit="RCH_A", **_HICP)
HICP_ALL_ITEMS = eurostat("prc_hicp_minr", "2020-01", unit="RCH_A", **_HICP | {"coicop18": "TOTAL"})
HICP_INDEX = eurostat("prc_hicp_minr", "2000-12", unit="I15", **_HICP)
HICP_WEIGHT = eurostat("prc_hicp_iw", "2025", freq="A", geo="BG", coicop18=None, statinfo=("IW",))
JOBLESS = eurostat("une_rt_m", freq="M", geo="BG", s_adj="SA", age="TOTAL", sex="T", unit="PC_ACT")
_KINDS = {"total": "TOTAL", "new": "DW_NEW", "existing": "DW_EXST"}
_PURCHASE = tuple(_KINDS.values())
SALES = eurostat("prc_hpi_hsnq", freq="Q", geo="BG", unit="NR", purchase=_PURCHASE)
SALES_EUR = eurostat("prc_hpi_hsvq", freq="Q", geo="BG", unit="EUR", purchase=_PURCHASE)
HOUSE = eurostat("prc_hpi_q", freq="Q", geo="BG", unit=("I15_Q", "RCH_A"), purchase=_PURCHASE)
HOUSE_REAL = eurostat("tipsho30", freq="Q", geo="BG", unit="I15_Q")
HOUSE_EU = eurostat(
    "prc_hpi_q",
    "2015-Q1",
    freq="Q",
    geo=AREAS + MEMBERS,
    unit=("I15_Q", "RCH_A"),
    purchase="TOTAL",
)
HOUSE_REAL_EU = eurostat("tipsho30", "2015-Q1", freq="Q", geo=AREAS + MEMBERS, unit="I15_Q")
_HOMES = {"geo": "BG", "s_adj": "NSA", "cpa2_1": "CPA_F41001_X_410014"}
PERMITS = eurostat("sts_cobp_q", freq="Q", indic_bt="BPRM_DW", unit=("I21", "PCH_SM"), **_HOMES)
PERMITS_YEAR = eurostat("sts_cobp_a", freq="A", indic_bt="BPRM_DW", unit=("THS", "I21"), **_HOMES)
BUILD_COST = eurostat("sts_copi_q", freq="Q", indic_bt="COST", unit=("I21", "PCH_SM"), **_HOMES)
_TENURE = {
    "total_pct": "TOTAL",
    "owner_pct": "OWN",
    "owner_with_mortgage_pct": "OWN_L",
    "owner_no_mortgage_pct": "OWN_NL",
    "rent_pct": "RENT",
    "rent_market_price_pct": "RENT_MKT",
    "rent_reduced_or_free_pct": "RENT_FR",
}
TENURE = eurostat(
    "ilc_lvho02",
    freq="A",
    geo="BG",
    unit="PC",
    hhcomp="TOTAL",
    rskpovth="TOTAL",
    tenure=tuple(_TENURE.values()),
)
_STOCK = {"total": "DW", "occupied": "DW_OC", "unoccupied": "DW_NOC"}
CENSUS = eurostat(
    "cens_21dwob_r3",
    freq="A",
    geo="BG",
    unit="NR",
    building="TOTAL",
    housing=tuple(_STOCK.values()),
)
OVERBURDEN = eurostat(
    "ilc_lvho07a", freq="A", geo="BG", unit="PC", age="TOTAL", sex="T", rskpovth="TOTAL"
)
PRICE_INCOME = eurostat("tipsho60", freq="A", geo=AREAS + MEMBERS, unit=("PTIR_LT_AVG", "PTIR_I25"))
CROWDED = eurostat(
    "ilc_lvho05a",
    "2015",
    freq="A",
    geo=AREAS + MEMBERS,
    unit="PC",
    age="TOTAL",
    sex="T",
    rskpovth=("TOTAL", "A_60", "B_60"),
)
AT_PARENTS = eurostat(
    "ilc_lvps08",
    "2015",
    freq="A",
    geo=AREAS + MEMBERS,
    unit="PC",
    age="Y25-34",
    sex=("T", "M", "F"),
)
# Each област by the name Eurostat print for its code, so a code pointing at
# another region is caught by the name and not by the size of its population.
OBLASTI = {
    "vidin": ("BG311", "Vidin"),
    "montana": ("BG312", "Montana"),
    "vratsa": ("BG313", "Vratsa"),
    "pleven": ("BG314", "Pleven"),
    "lovech": ("BG315", "Lovech"),
    "veliko-tarnovo": ("BG321", "Veliko Tarnovo"),
    "gabrovo": ("BG322", "Gabrovo"),
    "ruse": ("BG323", "Ruse"),
    "razgrad": ("BG324", "Razgrad"),
    "silistra": ("BG325", "Silistra"),
    "varna": ("BG331", "Varna"),
    "dobrich": ("BG332", "Dobrich"),
    "shumen": ("BG333", "Shumen"),
    "targovishte": ("BG334", "Targovishte"),
    "burgas": ("BG341", "Burgas"),
    "sliven": ("BG342", "Sliven"),
    "yambol": ("BG343", "Yambol"),
    "stara-zagora": ("BG344", "Stara Zagora"),
    "sofiya": ("BG411", "Sofia (stolitsa)"),
    "sofia-oblast": ("BG412", "Sofia"),
    "blagoevgrad": ("BG413", "Blagoevgrad"),
    "pernik": ("BG414", "Pernik"),
    "kyustendil": ("BG415", "Kyustendil"),
    "plovdiv": ("BG421", "Plovdiv"),
    "haskovo": ("BG422", "Haskovo"),
    "pazardzhik": ("BG423", "Pazardzhik"),
    "smolyan": ("BG424", "Smolyan"),
    "kardzhali": ("BG425", "Kardzhali"),
}
PEOPLE = eurostat(
    "demo_r_pjanaggr3",
    "2000",
    freq="A",
    geo=("BG", *(code for code, _ in OBLASTI.values())),
    unit="NR",
    sex="T",
    age=("TOTAL", "Y_LT15", "Y15-64", "Y_GE65"),
)
PEOPLE_FIRST = eurostat("demo_gind", "2000", freq="A", geo="BG", indic_de="JAN")
EARNINGS = eurostat(
    "earn_ses_monthly",
    freq="A",
    geo="BG",
    nace_r2="B-S_X_O",
    isco08="TOTAL",
    worktime="FT",
    age="TOTAL",
    sex="T",
    indic_se=("D1_E_EUR", "MED_E_EUR", "MEAN_E_EUR", "D9_E_EUR"),
)
_ACROSS = {"geo": ("EU27_2020", *MEMBERS)}
ACROSS_EU = {
    "inflation": eurostat(
        "prc_hicp_minr", "2026-01", freq="M", unit="RCH_A", coicop18="TOTAL", **_ACROSS
    ),
    "price_level": eurostat(
        "tec00120", freq="A", indic_ppp="PLI_EU27_2020", ppp_cat18="E011", **_ACROSS
    ),
    "net_earnings": eurostat(
        "earn_nt_net",
        "2023",
        freq="A",
        currency="EUR",
        estruct="NET",
        ecase="P1_NCH_AW100",
        **_ACROSS,
    ),
    "minimum_wage": eurostat(
        "earn_mw_cur", "2025-S1", freq="S", currency=("EUR", "PPS"), **_ACROSS
    ),
    "unemployment": eurostat(
        "une_rt_m", "2026-01", freq="M", s_adj="SA", age="TOTAL", sex="T", unit="PC_ACT", **_ACROSS
    ),
    "gdp_per_head": eurostat(
        "tec00114", freq="A", indic_ppp="VI_PPS_EU27_2020_HAB", ppp_cat18="GDP", **_ACROSS
    ),
}

# Bulgaria's average gross pay before НСИ's own series starts, one cube to 2007
# and the average worker of the tax model after it.
PAY_THROUGH = {
    "earn_gr_nace": eurostat(
        "earn_gr_nace",
        "2000",
        freq="A",
        geo="BG",
        currency="EUR",
        worktime="TOT_FTE",
        sex="T",
        nace_r1="C-O",
    ),
    "earn_nt_net": eurostat(
        "earn_nt_net",
        "2008",
        freq="A",
        geo="BG",
        currency="EUR",
        estruct="GRS",
        ecase="P1_NCH_AW100",
    ),
}

# The ЕЦБ, one table per flow, each figure named by its whole series key. In
# MIR's: A2C home loans, A2B consumer, A2Z1 overdraft, A2Z3 card, A2A company
# term loans, A20 every loan, A22 home loans on the books, L21/L22 current and
# term deposits; R the rate, C the ГПР, B the amount; 2250 households, 2240
# companies; N new business, of which P new and R renegotiated; O outstanding.
RATES = Table("ecb:MIR", ())
SOUNDNESS = Table("ecb:CBD2", ())
BALANCES = Table("ecb:BSI", ())


def lev_then_euro(key: str) -> Callable[[str], Cell]:
    """The series in the currency of the day: the lev key to 2025-12, the euro key after."""
    return lambda period: RATES.at(period, key=key.format("BGN" if period < EURO_FROM else "EUR"))


def each_currency(key: str) -> Callable[[str], tuple[Cell, ...]]:
    """An amount as MIR count it: the lev loans and the euro ones apart to 2025-12."""
    return lambda period: tuple(
        RATES.at(period, key=key.format(currency))
        for currency in (("BGN", "EUR") if period < EURO_FROM else ("EUR",))
    )


# --- the book: every published number, and what stands behind it ------------


class Figure(NamedTuple):
    path: str
    value: float | None
    cells: tuple[Cell, ...]
    publish: Callable[..., float]


class Run(NamedTuple):
    """A published series, for the periods the publisher has and we skipped."""

    path: str
    periods: tuple[str, ...]
    cell: Callable[[str], Cell]


@dataclass
class Book:
    payload: str
    written: date
    figures: list[Figure] = field(default_factory=list)
    runs: list[Run] = field(default_factory=list)
    # A release is newer than ours only where every cell of the group carries it:
    # a euro-area flash has members and no EU figure, and we wait for the EU's.
    newest: dict[str, list[Cell]] = field(default_factory=lambda: defaultdict(list))
    flags: list[tuple[str, str | None, Cell]] = field(default_factory=list)
    names: list[tuple[str, str, Table, str, str]] = field(default_factory=list)
    worked: list[tuple[str, float, float]] = field(default_factory=list)
    away: list[tuple[str, str]] = field(default_factory=list)

    def hold(
        self,
        path: str,
        value: float | None,
        cells: Cell | tuple[Cell, ...],
        publish: Callable[..., float] = float,
        newest: str | None = None,
    ) -> None:
        held = (cells,) if isinstance(cells, Cell) else cells
        self.figures.append(Figure(path, value, held, publish))
        if newest:
            self.newest[newest].extend(held)

    def series(
        self,
        path: str,
        values: dict[str, float],
        cell: Callable[[str], Cell],
        publish: Callable[[float], float] = float,
        newest: str | None = None,
        flags: dict[str, str] | None = None,
        leaf: Callable[[str], str] | None = None,
    ) -> None:
        for period, value in values.items():
            at = leaf(period) if leaf else f"{path}.{period}"
            self.hold(at, value, cell(period), publish)
            if flags is not None:
                self.flags.append((at, flags.get(period), cell(period)))
        self.runs.append(Run(path, tuple(values), cell))
        if newest:
            self.newest[newest].append(cell(max(values)))

    def ours(self, path: str, value: float, again: float) -> None:
        self.worked.append((path, value, again))

    def beyond(self, prefix: str, why: str) -> None:
        self.away.append((prefix, why))


LAW = "set by an act in Държавен вестник (docs/sources/legislative.md)"
BENEFITS_LAW = "set by КСО, КТ or the year's ЗБДОО (docs/sources/benefits.md)"
TAX_LAW = "set by ЗДДФЛ, КСО, ЗЗО or a budget act (docs/sources/tax-rules.md)"
IMOT = "имот.bg refuses a hosted address"


def _index_by_year(book: Book, path: str, row: dict[str, Any], code: str) -> None:
    """A year's index is its December's, never its latest month's."""
    for year, level in row["index_by_year"].items():
        book.hold(f"{path}index_by_year.{year}", level, HICP_INDEX.at(f"{year}-12", coicop18=code))
    latest = row["latest_index"]
    book.hold(
        f"{path}latest_index.value",
        latest["value"],
        HICP_INDEX.at(latest["time"], coicop18=code),
        newest="index",
    )


def _basket_row(book: Book, path: str, row: dict[str, Any], code: str, weights: str) -> None:
    book.hold(
        f"{path}.annual_rate_pct",
        row["annual_rate_pct"],
        HICP_RATE.at(row["ref_period"], coicop18=code),
        newest="rate" if row["annual_rate_pct"] is not None else None,
    )
    # The cube states a weight per thousand of the basket and we print per hundred.
    book.hold(
        f"{path}.weight_pct",
        row["weight_pct"],
        HICP_WEIGHT.at(weights, coicop18=code),
        lambda per_mille: round(per_mille / 10, 4),
    )
    book.names.append(
        (f"{path}.eurostat_label", row["eurostat_label"], HICP_INDEX, "coicop18", code)
    )
    _index_by_year(book, f"{path}.", row, code)


def hicp_headline(p: dict[str, Any], book: Book) -> None:
    book.hold(
        "headline_rate_pct",
        p["headline_rate_pct"],
        HICP_RATE.at(p["ref_period"], coicop18="TOTAL"),
        newest="rate",
    )
    book.series("rate_by_period", p["rate_by_period"], HICP_ALL_ITEMS.at)
    book.ours("index_base_year", p["index_base_year"], 2015)
    # A flash carries the rate alone.
    if p.get("index_by_year"):
        _index_by_year(book, "", p, "TOTAL")
    for row in p["everyday"]:
        path, code = f"everyday.{row['cp_code']}", row["cp_code"]
        book.names.append(
            (f"{path}.eurostat_label", row["eurostat_label"], HICP_INDEX, "coicop18", code)
        )
        _index_by_year(book, f"{path}.", row, code)


def hicp_categories(p: dict[str, Any], book: Book) -> None:
    kind = p["classification"]
    weights = str(kind["weights_ref_year"])
    groups = [g for c in p["categories"] for g in c["groups"]]
    book.ours("classification.weights_ref_year", int(weights), int(p["ref_period"][:4]))
    book.ours("classification.division_count", kind["division_count"], 13)
    book.ours("classification.group_count", kind["group_count"], len(groups))
    rents = p["rents"]
    book.ours("rents.index_base_year", rents["index_base_year"], 2015)
    book.series(
        "rents.index_by_period",
        rents["index_by_period"],
        lambda month: HICP_INDEX.at(month, coicop18=rents["cp_code"]),
        newest="index",
    )
    for division in p["categories"]:
        path = f"categories.{division['cp_code']}"
        _basket_row(book, path, division, division["cp_code"], weights)
        years = division["index_by_year"]
        book.ours(f"{path}.value", division["value"], years[max(years)])
        book.ours(f"{path}.index_base_year", division["index_base_year"], 2015)
        for group in division["groups"]:
            inner = f"{path}.groups.{group['cp_code']}"
            _basket_row(book, inner, group, group["cp_code"], weights)
            book.ours(f"{inner}.index_base_year", group["index_base_year"], 2015)


def hicp_items(p: dict[str, Any], book: Book) -> None:
    kind = p["classification"]
    weights = str(kind["weights_ref_year"])
    book.ours("index_base_year", p["index_base_year"], 2015)
    book.ours("classification.weights_ref_year", int(weights), int(p["ref_period"][:4]))
    book.ours("classification.item_count", kind["item_count"], len(p["items"]))
    _basket_row(book, "total", p["total"], "TOTAL", weights)
    book.ours("total.level", p["total"]["level"], 0)
    for row in p["aggregates"]:
        _basket_row(book, f"aggregates.{row['cp_code']}", row, row["cp_code"], weights)
    for row in p["items"]:
        path, code = f"items.{row['cp_code']}", row["cp_code"]
        _basket_row(book, path, row, code, weights)
        # CP01 is a division, and each further digit of the code is a level down.
        book.ours(f"{path}.level", row["level"], len(code) - 3)


def unemployment(p: dict[str, Any], book: Book) -> None:
    book.series(
        "series_by_period",
        p["series_by_period"],
        JOBLESS.at,
        newest="rate",
        flags=p["status_by_period"],
    )
    book.hold("value", p["value"], JOBLESS.at(p["ref_period"]))


def _by_kind(book: Book, path: str, block: dict[str, Any], cell: Callable[..., Cell]) -> None:
    for kind, code in _KINDS.items():
        values = {when: row[kind] for when, row in block.items() if kind in row}
        book.series(
            f"{path}.*.{kind}",
            values,
            lambda t, c=code: cell(t, purchase=c),
            newest=path,
            leaf=lambda t, k=kind: f"{path}.{t}.{k}",
        )


def house_market(p: dict[str, Any], book: Book) -> None:
    _by_kind(book, "deals.series_by_period", p["deals"]["series_by_period"], SALES.at)
    _by_kind(book, "value.series_by_period", p["value"]["series_by_period"], SALES_EUR.at)
    index = p["price_index"]
    book.ours("price_index.base_year", index["base_year"], 2015)
    for name, unit in (("series_by_period", "I15_Q"), ("annual_rate_pct", "RCH_A")):
        _by_kind(
            book,
            f"price_index.{name}",
            index[name],
            lambda t, u=unit, **k: HOUSE.at(t, unit=u, **k),
        )
    for when, row in index["series_by_period"].items():
        for kind in row:
            book.flags.append(
                (
                    f"price_index.series_by_period.{when}.{kind}",
                    index["status_by_period"].get(when, {}).get(kind),
                    HOUSE.at(when, unit="I15_Q", purchase=_KINDS[kind]),
                )
            )
    real = p["price_index_real"]
    book.ours("price_index_real.base_year", real["base_year"], 2015)
    book.series(
        "price_index_real.series_by_period",
        real["series_by_period"],
        HOUSE_REAL.at,
        newest="real",
        flags=real["status_by_period"],
    )
    _across_time(book, "price_index_eu", p["price_index_eu"], HOUSE_EU, unit="I15_Q")
    eu = p["price_index_eu"]
    for geo, rate in eu["annual_rate_pct"].items():
        cell = HOUSE_EU.at(eu["rate_ref_period"], geo=geo, unit="RCH_A")
        book.hold(f"price_index_eu.annual_rate_pct.{geo}", rate, cell)
        book.flags.append(
            (f"price_index_eu.annual_rate_pct.{geo}", eu["rate_status"].get(geo), cell)
        )
    _across_time(book, "price_index_real_eu", p["price_index_real_eu"], HOUSE_REAL_EU)
    for name, table in (("building_permits", PERMITS), ("construction_cost", BUILD_COST)):
        block = p[name]
        book.ours(f"{name}.base_year", block["base_year"], 2021)
        for key, unit, flags in (
            ("series_by_period", "I21", "status_by_period"),
            ("annual_rate_pct", "PCH_SM", "rate_status_by_period"),
        ):
            book.series(
                f"{name}.{key}",
                block[key],
                lambda t, u=unit, table=table: table.at(t, unit=u),
                newest=name,
                flags=block[flags],
            )
    yearly = p["building_permits"]["annual"]
    for key, unit in (("dwellings_thousands_by_year", "THS"), ("index_by_year", "I21")):
        book.series(
            f"building_permits.annual.{key}",
            yearly[key],
            lambda t, u=unit: PERMITS_YEAR.at(t, unit=u),
            newest="permits a year",
        )
    average = p["avg_deal_eur"]
    for when, row in average["series_by_period"].items():
        for kind, eur in row.items():
            paid = p["value"]["series_by_period"][when][kind]
            sold = p["deals"]["series_by_period"][when][kind]
            book.ours(f"avg_deal_eur.series_by_period.{when}.{kind}", eur, round(paid / sold, 2))
    newest = average["series_by_period"][max(average["series_by_period"])]
    for kind, eur in average["latest"].items():
        book.ours(f"avg_deal_eur.latest.{kind}", eur, newest[kind])


def _across_time(book: Book, path: str, block: dict[str, Any], table: Table, **codes: str) -> None:
    """Every member's series, newest where Bulgaria and the EU both are."""
    if "base_year" in block:
        book.ours(f"{path}.base_year", block["base_year"], 2015)
    for geo, values in block["series_by_geo"].items():
        book.series(
            f"{path}.series_by_geo.{geo}",
            values,
            lambda t, g=geo: table.at(t, geo=g, **codes),
            newest=path if geo in ("BG", "EU27_2020") else None,
            flags=block["status_by_geo"].get(geo, {}),
        )


def house_market_structure(p: dict[str, Any], book: Book) -> None:
    tenure = p["tenure"]
    for name, code in _TENURE.items():
        book.hold(
            f"tenure.{name}",
            tenure[name],
            TENURE.at(tenure["ref_period"], tenure=code),
            newest="tenure",
        )
    census = p["census_dwellings"]
    for name, code in _STOCK.items():
        book.hold(
            f"census_dwellings.{name}", census[name], CENSUS.at(census["ref_period"], housing=code)
        )
    burden = p["housing_cost_overburden"]
    book.series(
        "housing_cost_overburden.series_by_period",
        burden["series_by_period"],
        OVERBURDEN.at,
        newest="overburden",
    )
    book.hold(
        "housing_cost_overburden.value_pct",
        burden["value_pct"],
        OVERBURDEN.at(burden["ref_period"]),
    )
    ratio = p["price_to_income"]
    _across_time(book, "price_to_income", ratio, PRICE_INCOME, unit="PTIR_LT_AVG")
    own = ratio["index_bg"]
    book.ours("price_to_income.index_bg.base_year", own["base_year"], 2025)
    book.series(
        "price_to_income.index_bg.series_by_period",
        own["series_by_period"],
        lambda t: PRICE_INCOME.at(t, geo="BG", unit="PTIR_I25"),
        flags=own["status_by_period"],
    )
    for name, table, dim, whole in (
        ("overcrowding", CROWDED, "rskpovth", "TOTAL"),
        ("with_parents", AT_PARENTS, "sex", "T"),
    ):
        block = p[name]
        _across_time(book, name, block, table, **{dim: whole})
        for half, values in block["bg_halves"].items():
            book.series(
                f"{name}.bg_halves.{half}",
                values,
                lambda t, h=half, d=dim, table=table: table.at(t, geo="BG", **{d: h}),
                flags=block["bg_halves_status"].get(half, {}),
            )
    people = p["population"]
    for age, values in people["national"].items():
        book.series(
            f"population.national.{age}",
            values,
            lambda t, a=age: PEOPLE.at(t, geo="BG", age=a),
            newest="population",
        )
    if ahead := people["first_estimate"]:
        book.series(
            "population.first_estimate.series_by_period",
            ahead["series_by_period"],
            lambda t: PEOPLE_FIRST.at(t),
            newest="population first estimate",
            flags=ahead["status_by_period"],
        )
    for region, ages in people["series_by_region"].items():
        code, name = OBLASTI[region]
        for age, values in ages.items():
            book.series(
                f"population.series_by_region.{region}.{age}",
                values,
                lambda t, c=code, a=age: PEOPLE.at(t, geo=c, age=a),
                newest="population",
            )
        book.names.append((f"population.series_by_region.{region}", name, PEOPLE, "geo", code))


def salary_dist(p: dict[str, Any], book: Book) -> None:
    shape = p["shape"]
    year = str(shape["ref_year"])
    book.ours("shape.ref_year", int(shape["ref_year"]), int(p["ref_period"]))
    cells = shape["ses_gross_eur"]
    for name, code in (("d1", "D1"), ("median", "MED"), ("mean", "MEAN"), ("d9", "D9")):
        book.hold(
            f"shape.ses_gross_eur.{name}",
            cells[name],
            EARNINGS.at(year, indic_se=f"{code}_E_EUR"),
            newest="earnings",
        )
    book.ours("shape.ses_mean", shape["ses_mean"], cells["mean"])
    # A lognormal through D1 and the median below it, and through the median and
    # D9 above it: a decile sits its normal quantile times the spread away.
    normal = statistics.NormalDist()
    z90 = normal.inv_cdf(0.9)
    down, up = log(cells["median"] / cells["d1"]) / z90, log(cells["d9"] / cells["median"]) / z90
    book.ours("shape.sigma_bottom", shape["sigma_bottom"], round(down, 4))
    book.ours("shape.sigma_top", shape["sigma_top"], round(up, 4))
    for rung, eur in shape["ladder_ses"].items():
        z = normal.inv_cdf(int(rung[1:]) / 100)
        again = cells["median"] * exp(z * (down if z < 0 else up))
        book.ours(f"shape.ladder_ses.{rung}", eur, round(again, 4))


def eu_compare(p: dict[str, Any], book: Book) -> None:
    for name, table in ACROSS_EU.items():
        block = p[name]
        codes = {"currency": "EUR"} if name == "minimum_wage" else {}
        period = block["ref_period"]
        if block["eu"] is not None:
            cell = table.at(period, geo="EU27_2020", **codes)
            book.hold(f"{name}.eu", block["eu"], cell, newest=name)
            book.flags.append((f"{name}.eu", block["eu_status"], cell))
        for suffix, code in (("", "EUR"), ("_pps", "PPS")):
            for geo, value in block.get(f"values{suffix}", {}).items():
                if codes:
                    codes = {"currency": code}
                cell = table.at(period, geo=geo, **codes)
                book.hold(
                    f"{name}.values{suffix}.{geo}",
                    value,
                    cell,
                    newest=name if geo == "BG" else None,
                )
                book.flags.append(
                    (f"{name}.values{suffix}.{geo}", block[f"status{suffix}"].get(geo), cell)
                )
        # A member we print as having no figure must have none: a null is a claim.
        for geo in block["missing"]:
            book.hold(f"{name}.missing.{geo}", None, table.at(period, geo=geo, **codes))
    for i, span in enumerate(p["pay_history"]["spans"]):
        for year, value in span["by_year"].items():
            book.hold(
                f"pay_history.spans.{i}.by_year.{year}",
                value,
                PAY_THROUGH[span["dataset"]].at(year),
            )


def _splice(book: Book, path: str, block: dict[str, Any], digits: int) -> None:
    """How far the series steps where the lev ends, among its own monthly moves."""
    series, said = block["series_by_period"], block["splice"]
    months = sorted(series)
    moves = [round(series[b] - series[a], 4) for a, b in itertools.pairwise(months)]
    step = round(series["2026-01"] - series["2025-12"], 4)
    again = {
        "value_before": series["2025-12"],
        "value_after": series["2026-01"],
        "step": round(step, digits),
        "median_monthly_move": round(statistics.median(abs(m) for m in moves), digits),
        "monthly_moves": len(moves),
        "monthly_moves_larger": sum(abs(m) > abs(step) for m in moves),
    }
    for name, value in again.items():
        book.ours(f"{path}.splice.{name}", said[name], value)


def _rate(book: Book, path: str, block: dict[str, Any], key: str) -> None:
    """A spliced monthly rate, its headline, and the join between the currencies."""
    book.series(
        f"{path}.series_by_period", block["series_by_period"], lev_then_euro(key), newest=path
    )
    book.hold(f"{path}.value_pct", block["value_pct"], lev_then_euro(key)(block["ref_period"]))
    _splice(book, path, block, 2)


def mortgage(p: dict[str, Any], book: Book) -> None:
    new = p["new_business"]
    _rate(book, "new_business", new, "M.BG.B.A2C.A.R.A.2250.{}.N")
    _early(book, "new_business", new, "housing")
    _rate(book, "new_business.aprc", new["aprc"], "M.BG.B.A2C.A.C.A.2250.{}.N")
    lent, key = new["monthly_volume"], "M.BG.B.A2C.A.B.A.2250.{}.N"
    path, months = "new_business.monthly_volume", lent["series_by_period"]
    book.ours(f"{path}.bgn_per_eur", lent["bgn_per_eur"], BGN_PER_EUR)
    for month, amount in months.items():
        book.hold(f"{path}.series_by_period.{month}", amount, each_currency(key)(month), _all_loans)
    book.runs.append(Run(f"{path}.series_by_period", tuple(months), lev_then_euro(key)))
    book.hold(f"{path}.value", lent["value"], each_currency(key)(lent["ref_period"]), newest="lent")
    _splice(book, path, lent, 2)

    split, when = p["new_business_split"], p["new_business_split"]["ref_period"]
    for part, code in (("pure_new", "P"), ("renegotiated", "R")):
        for name, kind in ((f"{part}_eur_m", "B"), (f"{part}_rate_pct", "R")):
            cell = RATES.at(when, key=f"M.BG.B.A2C.A.{kind}.A.2250.EUR.{code}")
            book.hold(f"new_business_split.{name}", split[name], cell, newest="split")
    # Over N as printed. Each part is rounded on its own, so P and R add up to a
    # hundredth away from it in some months, and the share is not of their sum.
    amounts = ("M.BG.B.A2C.A.B.A.2250.{}.R", "M.BG.B.A2C.A.B.A.2250.{}.N")
    shares = {when: split["renegotiated_share_pct"], **split["renegotiated_share_by_period"]}
    for month, share in shares.items():
        cells = tuple(cell for key in amounts for cell in each_currency(key)(month))
        book.hold(f"new_business_split.renegotiated_share_by_period.{month}", share, cells, _share)
    book.ours(
        "new_business_split.renegotiated_share_pct",
        split["renegotiated_share_pct"],
        split["renegotiated_share_by_period"][when],
    )

    stock = p["outstanding_stock"]
    book.series(
        "outstanding_stock.series_by_period",
        stock["series_by_period"],
        lambda t: LOANS.at(t, line=_line("rate", "housing")),
        _four,
        newest="stock",
    )
    when = stock["ref_period"]
    book.ours("outstanding_stock.value_pct", stock["value_pct"], stock["series_by_period"][when])
    book.hold(
        "outstanding_stock.book_volume_eur_m",
        stock["book_volume_eur_m"],
        LOANS.at(when, line=_line("amount", "housing")),
        _three,
    )
    cross = p["cross_check"]
    book.ours("cross_check.bnb_outstanding_pct", cross["bnb_outstanding_pct"], stock["value_pct"])
    book.hold(
        "cross_check.ecb_mir_outstanding_pct",
        cross["ecb_mir_outstanding_pct"],
        RATES.at(when, key="M.BG.B.A22.A.R.A.2250.EUR.O"),
    )
    _difference(book, "cross_check", cross, "bnb_outstanding_pct", "ecb_mir_outstanding_pct")
    book.beyond("cross_check.tolerance_pp", "the width of our own gate")

    limits = p["lending_limits"]
    book.ours(
        "lending_limits.min_down_payment_pct",
        limits["min_down_payment_pct"],
        100 - limits["ltv_max_pct"],
    )
    book.beyond("lending_limits", "a БНБ press release and its overview PDF")

    fixed, when = p["fixation"], p["fixation"]["ref_period"]
    for bucket in fixed["buckets"]:
        path, term = f"fixation.buckets.{bucket['bucket']}", TERMS[bucket["bucket"]]
        for name, what, publish in (
            ("volume_eur_m", "amount", _three),
            ("rate_pct", "rate", _four),
        ):
            cell = NEW_LOANS.at(when, line=_line(what, "housing", term))
            book.hold(f"{path}.{name}", bucket[name], cell, publish, newest="fixation")
        book.ours(
            f"{path}.share_pct",
            bucket["share_pct"],
            round(100 * bucket["volume_eur_m"] / fixed["total_eur_m"], 2),
        )
    whole = NEW_LOANS.at(when, line=_line("amount", "housing"))
    book.hold("fixation.total_eur_m", fixed["total_eur_m"], whole, _three)
    for month, share in fixed["floating_share_by_period"].items():
        lines = _line("amount", "housing", TERMS["up_to_1y"]), _line("amount", "housing")
        cells = tuple(NEW_LOANS.at(month, line=line) for line in lines)
        book.hold(f"fixation.floating_share_by_period.{month}", share, cells, _percent)


def _early(book: Book, path: str, block: dict[str, Any], purpose: str) -> None:
    """БНБ's months after the ЕЦБ's last; what is newest is `_rate`'s to say."""
    if early := block["early"]:
        line, months = _line("rate", purpose), early["series_by_period"]
        book.series(f"{path}.early.series_by_period", months, lambda t: NEW_LOANS.at(t, line=line))
        book.ours(f"{path}.early.value_pct", early["value_pct"], months[early["ref_period"]])


def _all_loans(*amounts: float) -> float:
    """A month's lending in euro: the lev loans at the fixed rate and the euro ones."""
    if len(amounts) == 1:
        return amounts[0]
    lev, euro = amounts
    return round(lev / BGN_PER_EUR + euro, 2)


def _share(*amounts: float) -> float:
    """The first half of the cells over the second, each one currency or two."""
    middle = len(amounts) // 2
    return _percent(_all_loans(*amounts[:middle]), _all_loans(*amounts[middle:]))


def _percent(part: float, whole: float) -> float:
    return round(100 * part / whole, 2)


def _three(value: float) -> float:
    return round(value, 3)


def _four(value: float) -> float:
    return round(value, 4)


def _difference(book: Book, path: str, block: dict[str, Any], one: str, two: str) -> None:
    again = round(abs(block[one] - block[two]), 4)
    book.ours(f"{path}.delta_pp", block["delta_pp"], again)


def credit(p: dict[str, Any], book: Book) -> None:
    _rate(book, "consumer", p["consumer"], "M.BG.B.A2B.A.R.A.2250.{}.N")
    _early(book, "consumer", p["consumer"], "consumer")
    _rate(book, "overdraft", p["overdraft"], "M.BG.B.A2Z1.A.R.A.2250.{}.N")
    _rate(book, "card", p["card"], "M.BG.B.A2Z3.A.R.A.2250.{}.N")
    _rate(book, "business_lending", p["business_lending"], "M.BG.B.A2A.A.R.A.2240.{}.N")
    for name, code in (("deposit_overnight", "L21"), ("deposit_term", "L22")):
        block = p[name]
        key = f"M.BG.B.{code}.A.R.A.2250.EUR.N"
        book.series(
            f"{name}.series_by_period",
            block["series_by_period"],
            lambda t, key=key: RATES.at(t, key=key),
            newest=name,
        )
        book.hold(f"{name}.value_pct", block["value_pct"], RATES.at(block["ref_period"], key=key))
    consumer, term = p["consumer"], p["deposit_term"]
    for path, value, when, key in (
        (
            "consumer.aprc_pct",
            consumer["aprc_pct"],
            consumer["aprc_ref_period"],
            "A2B.A.C.A.2250.EUR.N",
        ),
        (
            "consumer.monthly_volume_eur_m",
            consumer["monthly_volume_eur_m"],
            consumer["ref_period"],
            "A2B.A.B.A.2250.EUR.N",
        ),
        (
            "deposit_term.monthly_volume_eur_m",
            term["monthly_volume_eur_m"],
            term["ref_period"],
            "L22.A.B.A.2250.EUR.N",
        ),
        (
            "deposit_term.stock_rate_pct",
            term["stock_rate_pct"],
            term["stock_ref_period"],
            "L22.A.R.A.2250.EUR.O",
        ),
        (
            "outstanding.rate_pct",
            p["outstanding"]["rate_pct"],
            p["outstanding"]["rate_ref_period"],
            "A20.A.R.A.2250.EUR.O",
        ),
    ):
        book.hold(path, value, RATES.at(when, key=f"M.BG.B.{key}"), newest=path)

    _owed(p, book)

    npl = p["non_performing"]
    for scope, sector, series in (
        ("households", "S1M", "households_by_period"),
        ("corporations", "S11", "corporations_by_period"),
        ("all_counterparties", "_Z", None),
    ):
        key = f"Q.BG.W0.67.{sector}._Z.A.F.I3632._Z._Z._Z._Z._Z._Z.PC"
        cell = lambda t, key=key: SOUNDNESS.at(t, key=key)  # noqa: E731
        book.hold(
            f"non_performing.{scope}_pct",
            npl[f"{scope}_pct"],
            cell(npl["ref_period"]),
            _two,
            newest="non-performing",
        )
        if series:
            book.series(f"non_performing.{series}", npl[series], cell, _two)

    savings, when = p["savings"], p["savings"]["ref_period"]
    for name, item in (("deposits", "L20"), ("loans", "A20")):
        key = f"M.BG.N.A.{item}.A.1.U6.2250.Z01.E"
        book.series(
            f"savings.{name}_by_period",
            savings[f"{name}_by_period"],
            lambda t, key=key: BALANCES.at(t, key=key),
            newest="savings",
        )
        book.hold(f"savings.{name}_eur_m", savings[f"{name}_eur_m"], BALANCES.at(when, key=key))
    book.ours(
        "savings.ratio",
        savings["ratio"],
        round(savings["deposits_eur_m"] / savings["loans_eur_m"], 4),
    )
    cross = savings["cross_check"]
    book.ours("savings.cross_check.ecb_bsi_eur_m", cross["ecb_bsi_eur_m"], savings["loans_eur_m"])
    # From БНБ's own cells and not `outstanding`'s total: BSI has a month some
    # days before MIR, and `outstanding` stops where MIR's rate on it does.
    book.hold(
        "savings.cross_check.bnb_eur_m",
        cross["bnb_eur_m"],
        tuple(table.at(when, line=line) for table, line in _owed_in().values()),
        lambda *blocks: round(sum(blocks), 3),
    )
    book.ours(
        "savings.cross_check.delta_pct",
        cross["delta_pct"],
        round(100 * (cross["ecb_bsi_eur_m"] / cross["bnb_eur_m"] - 1), 3),
    )


def _two(value: float) -> float:
    return round(value, 2)


def _owed_in() -> dict[str, tuple[Table, str]]:
    """The four blocks every household loan is in, each by its workbook and its column."""
    tables = {name: (LOANS, _line("amount", name)) for name in ("housing", "consumer", "other")}
    return {**tables, "overdraft": (REVOLVING, _line("amount", "overdraft"))}


def _owed(p: dict[str, Any], book: Book) -> None:
    """What households owe, from БНБ's two workbooks, block by block."""
    owed, when = p["outstanding"], p["outstanding"]["ref_period"]
    tables = _owed_in()
    for name, (table, line) in tables.items():
        book.series(
            f"outstanding.volume_by_period.{name}",
            owed["volume_by_period"][name],
            lambda t, table=table, line=line: table.at(t, line=line),
            _three,
            newest="owed",
        )
    for month, total in owed["volume_by_period"]["total"].items():
        parts = [owed["volume_by_period"][name][month] for name in tables]
        book.ours(f"outstanding.volume_by_period.total.{month}", total, round(sum(parts), 3))
    book.ours(
        "outstanding.total_eur_m", owed["total_eur_m"], owed["volume_by_period"]["total"][when]
    )
    for block in owed["blocks"]:
        name = block["block"]
        path, table = f"outstanding.blocks.{name}", tables[name][0]
        book.ours(
            f"{path}.volume_eur_m", block["volume_eur_m"], owed["volume_by_period"][name][when]
        )
        book.hold(
            f"{path}.rate_pct", block["rate_pct"], table.at(when, line=_line("rate", name)), _four
        )
    cross = owed["cross_check"]
    blended = sum(b["volume_eur_m"] * b["rate_pct"] for b in owed["blocks"]) / owed["total_eur_m"]
    book.ours("outstanding.cross_check.bnb_pct", cross["bnb_pct"], round(blended, 4))
    book.ours("outstanding.cross_check.ecb_mir_pct", cross["ecb_mir_pct"], owed["rate_pct"])
    _difference(book, "outstanding.cross_check", cross, "bnb_pct", "ecb_mir_pct")

    # БНБ's overdraft holds the cards; the ЕЦБ's does not. So the amount printed
    # beside the ЕЦБ rate is the block less its cards, and its rate what is left.
    def cells(what: str) -> tuple[Cell, ...]:
        return tuple(
            REVOLVING.at(when, line=_line(what, name)) for name in ("overdraft", "all cards")
        )

    revolving, card = p["overdraft"], p["card"]
    book.hold(
        "overdraft.stock_eur_m",
        revolving["stock_eur_m"],
        cells("amount"),
        lambda block, cards: round(block - cards, 3),
    )
    book.hold(
        "overdraft.stock_rate_pct",
        revolving["stock_rate_pct"],
        cells("amount") + cells("rate"),
        lambda block, cards, at, cards_at: round(
            (block * at - cards * cards_at) / (block - cards), 4
        ),
    )
    for name, what, publish in (
        ("stock_eur_m", "amount", _three),
        ("stock_rate_pct", "rate", _four),
    ):
        cell = REVOLVING.at(when, line=_line(what, "card past its free period"))
        book.hold(f"card.{name}", card[name], cell, publish)
    for name, block in (("overdraft", revolving), ("card", card)):
        cross = block["stock_cross_check"]
        book.ours(f"{name}.stock_cross_check.bnb_pct", cross["bnb_pct"], block["stock_rate_pct"])
        book.ours(
            f"{name}.stock_cross_check.ecb_mir_pct",
            cross["ecb_mir_pct"],
            block["series_by_period"][when],
        )
        _difference(book, f"{name}.stock_cross_check", cross, "bnb_pct", "ecb_mir_pct")


def region_salary(p: dict[str, Any], book: Book) -> None:
    _wages(p["regions"], "regions", lambda row: row["code"], REGION_WAGES, p, book)


def sector_salary(p: dict[str, Any], book: Book) -> None:
    _wages(p["sectors"], "sectors", lambda row: row["en_name"], SECTOR_WAGES, p, book)


def _wages(
    rows: list[dict[str, Any]],
    path: str,
    named: Callable[[dict[str, Any]], str],
    table: Table,
    p: dict[str, Any],
    book: Book,
) -> None:
    for row in rows:
        book.series(
            f"{path}.{named(row)}.series_by_period",
            row["series_by_period"],
            lambda t, line=row["bg_name"]: table.at(t, line=line),
            newest="wages",
            flags={t: "p" for t in row["series_by_period"] if t[:4] in p["preliminary_years"]},
        )
        book.ours(
            f"{path}.{named(row)}.value_eur",
            row["value_eur"],
            row["series_by_period"][p["ref_period"]],
        )


def nsi_housing(p: dict[str, Any], book: Book) -> None:
    for block, table, newest, lines in (
        (
            "national_price_index_yoy",
            HOMES,
            "homes",
            ("Общ ИЦЖ", "Нови жилища", "Съществуващи жилища"),
        ),
        (
            "national_deals_yoy",
            HOMES_SOLD,
            "sales",
            ("Общ ППЖ", "Нови жилища", "Съществуващи жилища"),
        ),
        (
            "national_value_yoy",
            HOMES_PAID,
            "paid",
            ("Общ ППЖ", "Нови жилища", "Съществуващи жилища"),
        ),
    ):
        national = p[block]
        for kind, line in zip(("total", "new", "existing"), lines, strict=True):
            path = f"{block}.series_by_period"
            values = {t: r[kind] for t, r in national["series_by_period"].items() if kind in r}
            book.series(
                f"{path}.*.{kind}",
                values,
                lambda t, table=table, line=line: table.at(t, line=line),
                _one,
                newest=newest,
                leaf=lambda t, kind=kind, path=path: f"{path}.{t}.{kind}",
            )
            book.ours(
                f"{block}.value_pct.{kind}",
                national["value_pct"][kind],
                values[national["ref_period"]],
            )
    permits = p["building_permits"]
    book.series(
        "building_permits.series_by_period",
        permits["series_by_period"],
        lambda t: QUARTER_PERMITS.at(t, line="Жилищни сгради - брой жилища"),
        int,
        newest="permits",
    )
    book.ours(
        "building_permits.value",
        permits["value"],
        permits["series_by_period"][permits["ref_period"]],
    )
    for name, table, line in (
        ("city_price_index_yoy", CITY_HOMES, "Общ ИЦЖ"),
        ("city_deals_yoy", CITY_SALES, "Общ ППЖ"),
    ):
        for city in p[name]["cities"]:
            path = f"{name}.cities.{city['code']}"
            whole = f"{city['name_bg']} · {line}"
            book.series(
                f"{path}.series_by_period",
                city["series_by_period"],
                lambda t, table=table, line=whole: table.at(t, line=line),
                _one,
                newest=name,
            )
            book.ours(
                f"{path}.value_pct", city["value_pct"], city["series_by_period"][city["ref_period"]]
            )


def _one(value: float) -> float:
    return round(value, 1)


def city_price(p: dict[str, Any], book: Book) -> None:
    for city in p["cities"]:
        path = f"cities.{city['code']}"
        years = {row["year"]: row for row in city["historical"]}
        now = years[max(years)]
        for name in ("eur_per_m2_median", "eur_per_m2_mean", "n_districts"):
            book.ours(f"{path}.{name}", city[name], now[name])
        if not city["trend_publishable"]:
            continue
        base = years[city["baseline_year"]]["eur_per_m2_median"]
        for year, row in years.items():
            if row.get("since_baseline_median_pct") is not None:
                book.ours(
                    f"{path}.historical.{year}.since_baseline_median_pct",
                    row["since_baseline_median_pct"],
                    round(100 * (row["eur_per_m2_median"] / base - 1), 1),
                )
        book.ours(
            f"{path}.since_baseline_median_pct",
            city["since_baseline_median_pct"],
            now["since_baseline_median_pct"],
        )
    book.beyond("", IMOT)


def payroll(p: dict[str, Any], book: Book) -> None:
    for side in ("employee_contrib_rates", "employer_contrib_rates"):
        parts = [v for k, v in p[side].items() if k != "total"]
        book.ours(f"{side}.total", p[side]["total"], round(sum(parts), 4))
    book.ours("bgn_per_eur", p["bgn_per_eur"], BGN_PER_EUR)
    # The ceiling was set in euro and the wage of 1213 lev in lev, so each is
    # converted the way its own act was.
    book.ours(
        "max_insurable_income_bgn",
        p["max_insurable_income_bgn"],
        round(p["max_insurable_income_eur"] * BGN_PER_EUR, 2),
    )
    book.ours(
        "min_wage_gross_eur",
        p["min_wage_gross_eur"],
        round(p["min_wage_gross_bgn"] / BGN_PER_EUR, 2),
    )
    book.beyond("", LAW)


def payroll_benefits(p: dict[str, Any], book: Book) -> None:
    book.ours("bgn_per_eur", p["bgn_per_eur"], BGN_PER_EUR)
    # Three ceilings were enacted in lev, from the month given.
    lev = {"2024-01": 3750, "2025-04": 4130, "2026-01": 4130}
    for i, step in enumerate(p["pay_steps"]):
        if step["from"] in lev:
            book.ours(
                f"pay_steps.{i}.max_insurable_income_eur",
                step["max_insurable_income_eur"],
                round(lev[step["from"]] / BGN_PER_EUR, 2),
            )
    book.beyond("", BENEFITS_LAW)


def payroll_tax_rules(p: dict[str, Any], book: Book) -> None:
    book.ours("bgn_per_eur", p["bgn_per_eur"], BGN_PER_EUR)
    for i, year in enumerate(p["child_relief"]["years"]):
        at = f"child_relief.years.{i}"
        if year["income_year"] == 2026:
            # ЗДБРБ 2025, § 3 printed the same relief in lev.
            for n, lev in enumerate((6000, 12000, 18000)):
                euro = round(lev / BGN_PER_EUR, 2)
                book.ours(f"{at}.children_eur.{n}", year["children_eur"][n], euro)
            book.ours(f"{at}.disability_eur", year["disability_eur"], round(12000 / BGN_PER_EUR, 2))
        # The act prints the relief again as tax saved a quarter, for the
        # self-employed, and four of those are a year of it.
        for n, base in enumerate(year["children_eur"]):
            book.ours(
                f"{at}.quarter_tax_children_eur.{n}",
                year["quarter_tax_children_eur"][n],
                round(base * p["child_relief"]["income_tax_rate"] / 4, 2),
            )
        # The government's bill № 52-602-01-63 of 5.11.2026 says these in the words
        # of its own reasons: «до 2000 евро при едно дете, до 4000 … и до 6000 …».
        if year["income_year"] == 2027:
            for n, euro in enumerate((2000, 4000, 6000)):
                at_n = f"{at}.spending.children_eur.{n}"
                book.ours(at_n, year["spending"]["children_eur"][n], euro)
    # чл. 18 the other way round: the lev sums of 2007 at the fixed rate, and from
    # 2027 twelve of the month beside each year.
    for i, row in enumerate(p["disability_relief"]):
        at = f"disability_relief.{i}"
        lev = {2008: (7920, 660)}.get(row["from_income_year"])
        if lev:
            book.ours(f"{at}.year_eur", row["year_eur"], round(lev[0] / BGN_PER_EUR, 2))
            book.ours(f"{at}.month_eur", row["month_eur"], round(lev[1] / BGN_PER_EUR, 2))
        else:
            book.ours(f"{at}.year_eur", row["year_eur"], 12 * row["month_eur"])
    # НОИ's table for the self-employed: 14,8 + 5 percent, and 18,3 + 5 with
    # sickness and maternity chosen. ЗБНЗОК чл. 2 adds 8 for health.
    for at, block in {"": p, "next.": p.get("next", {})}.items():
        if block:
            basic, sickness = block["self_employed_rate"], block["self_employed_sickness_rate"]
            book.ours(f"{at}self_employed_rate", basic, round((14.8 + 5 + 8) / 100, 4))
            book.ours(f"{at}self_employed_sickness_rate", sickness, round((18.3 - 14.8) / 100, 4))
    book.beyond("", TAX_LAW)


# --- the two banks of workbooks ----------------------------------------------

BNB_FILES = "https://www.bnb.bg/bnbweb/groups/public/documents/bnb_download/"
_NSI_FILES = "https://www.nsi.bg/sites/default/files/files/data/timeseries/"
LOANS = Table(f"{BNB_FILES}s_ir_loan_oa_hh_bg.xlsx", ())
REVOLVING = Table(f"{BNB_FILES}s_ir_ovdr_cc_oa_hh_bg.xlsx", ())
NEW_LOANS = Table(f"{BNB_FILES}s_ir_loan_nbf_hh_bg.xlsx", ())
REGION_WAGES = Table(f"{_NSI_FILES}Labour_1.1.2.2_EUR.xlsx", ())
SECTOR_WAGES = Table(f"{_NSI_FILES}Labour_1.1.2.1_EUR.xlsx", ())
HOMES = Table(f"{_NSI_FILES}HPI_1.3.xlsx", ())
HOMES_SOLD = Table(f"{_NSI_FILES}HSI_2.3.2.xlsx", ())
HOMES_PAID = Table(f"{_NSI_FILES}HSI_2.1.2.xlsx", ())
QUARTER_PERMITS = Table(f"{_NSI_FILES}Construction_1_2.xlsx", ())
CITY_HOMES = Table(f"{_NSI_FILES}HPI_2.6.xlsx", ())
CITY_SALES = Table(f"{_NSI_FILES}HSI_2.4.5.xlsx", ())

BLOCKS = {
    "housing": ("Жилищни кредити", ""),
    "consumer": ("Кредити за потребление", ""),
    "other": ("Други кредити", ""),
    "overdraft": ("Овърдрафт", ""),
    "all cards": ("в т.ч. кредитни карти", ""),
    "card past its free period": (
        "в т.ч. кредитни карти",
        "в т.ч. извън безлихвен гратисен период",
    ),
}
TERMS = {
    "up_to_1y": "до 1 година",
    "1y_to_5y": "над 1 до 5 години",
    "5y_to_10y": "над 5 до 10 години",
    "over_10y": "над 10 години",
}


def _line(what: str, block: str, term: str = "") -> str:
    """A БНБ column by its own headings: rate or amount, whose, in euro, how long."""
    purpose, own_term = BLOCKS[block]
    return " · ".join((what, purpose, "в евро", term or own_term))


AUDITS: dict[str, Callable[[dict[str, Any], Book], None]] = {
    "city_price": city_price,
    "credit": credit,
    "eu_compare": eu_compare,
    "hicp_categories": hicp_categories,
    "hicp_headline": hicp_headline,
    "hicp_items": hicp_items,
    "house_market": house_market,
    "house_market_structure": house_market_structure,
    "mortgage": mortgage,
    "nsi_housing": nsi_housing,
    "payroll": payroll,
    "payroll_benefits": payroll_benefits,
    "payroll_tax_rules": payroll_tax_rules,
    "region_salary": region_salary,
    "salary_dist": salary_dist,
    "sector_salary": sector_salary,
    "unemployment": unemployment,
}


def open_book(name: str, payload: dict[str, Any]) -> Book:
    book = Book(name, date.fromisoformat(payload["as_of"]))
    AUDITS[name](payload, book)
    return book
