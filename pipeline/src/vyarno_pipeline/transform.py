"""Pure transforms between Eurostat cube rows and our observation models.

COICOP_META is the static contract — it pins the friendly Bulgarian/English
names for every ECOICOP ver.2 code we publish (13 divisions plus their
groups). Weights are NOT in this dict because they drift annually (Eurostat
rebalances the basket every year) and a wrong weight silently breaks the
reconciliation gate. Weights come from `prc_hicp_iw` at refresh time — see
`rows_to_category_observations`.

The friendly names are OURS (plain language, for a person who has never heard
of COICOP). Each observation also carries `eurostat_label`, the cube's own
official English name, so nothing is ever hidden behind our wording.

Provenance contract (single source of truth for headline math):
- `annual_rate_pct` is taken VERBATIM from `prc_hicp_minr` (unit=RCH_A,
  Eurostat's published annual rate of change) at the latest available month.
  NOT derived from the index.
- `index_by_year` and `latest_index` are Eurostat's own index values from the
  SAME `prc_hicp_minr` cube at `INDEX_UNIT`, published unscaled. The pipeline
  chooses which readings appear — December, and `INDEX_SINCE_YEAR` onwards —
  and changes none of them.
- `weight_pct` comes from `prc_hicp_iw` for the most recent year — refreshed
  every run, never hardcoded.
- All three cubes are ECOICOP **ver.2**, keyed by `coicop18`, so a code's
  weight, rate, index, label and verify link all describe the same bucket.
  `validate.validate_classification_agreement` fails the publish if they
  ever stop agreeing.

Two traps this module exists to keep shut:
1. Reading the rate from an archived cube pins the published headline to the
   month that cube was frozen while the index runs months ahead.
2. Reading weights from the ver.1 `prc_hicp_inw` while reading rates from the
   ver.2 `prc_hicp_minr` puts one bucket's weight beside another bucket's rate
   and drops CP13 entirely. See sources/eurostat.py.
"""

from __future__ import annotations

import math
from datetime import date
from statistics import NormalDist
from typing import Any

from pydantic import HttpUrl

from vyarno_pipeline.models import (
    CategoryObservation,
    GroupObservation,
    TimeSeriesObservation,
)
from vyarno_pipeline.regions import NUTS3_BY_REGION, REGIONS
from vyarno_pipeline.sources.eurostat import (
    CENSUS_DWELLINGS_DATASET,
    CONSTRUCTION_BASE_YEAR,
    CONSTRUCTION_INDEX_UNIT,
    CONSTRUCTION_RATE_UNIT,
    CP_DIVISIONS,
    EU_COMPARE,
    EU_COMPARE_AGGREGATE,
    EU_MEMBER_STATES,
    EVERYDAY_CODES,
    HEADLINE_SINCE_YEAR,
    HOUSE_EU_NOT_PUBLISHED,
    HOUSE_PRICE_INDEX_BASE_YEAR,
    HOUSE_PRICE_INDEX_UNIT,
    HOUSE_PRICE_RATE_UNIT,
    HOUSE_SALES_VALUE_UNIT,
    HOUSING_OVERBURDEN_DATASET,
    INDEX_BASE_YEAR,
    INDEX_SINCE_YEAR,
    INDEX_UNIT,
    IW_DATASET,
    MINR_DATASET,
    OVERCROWDING_SLICES,
    PAY_HISTORY,
    POPULATION_AGES,
    PRICE_TO_INCOME_BASE_YEAR,
    PRICE_TO_INCOME_INDEX_UNIT,
    PRICE_TO_INCOME_UNIT,
    RATE_SINCE_YEAR,
    TENURE_DATASET,
    TENURE_REQUIRED,
    WITH_PARENTS_SLICES,
    ConstructionCubes,
    CubeFetch,
    EuHousePrices,
    EuIndicator,
    HicpCube,
    HousingConditionsEu,
)
from vyarno_pipeline.sources.nsi import HOUSING_CITIES

# Friendly names for Bulgaria's HICP basket, ECOICOP ver.2.
#   code → (bg_name, en_name)
#
# Divisions (CP01..CP13) are the default view; groups (CPxxy) are the detailed
# drill-down. Names are deliberately everyday Bulgarian/English — "Гориво и
# поддръжка на колата", not "Operation of personal transport equipment". The
# official Eurostat wording travels alongside in `eurostat_label`.
#
# Every BG name is a complete noun phrase, however tight the column: shortening
# "канцеларски материали" to the bare adjective saves eleven characters and
# leaves a slider label that no Bulgarian sentence could end on. These strings
# are the basket rows a reader drags, not internal keys.
#
# A name leads with what fills the group in BG, off the weights one level down
# and the COICOP 2018 notes on what each class holds: four fifths of CP094 is
# games of chance, and CP096 holds no museum.
#
# A code present here but absent from BG's basket is simply skipped (Eurostat
# carries structurally-required groups at zero weight); a code present in the
# basket but missing here fails the publish, so this table cannot silently
# fall behind an upstream reclassification.
# fmt: off
# Column-aligned on purpose: BG and EN labels are read as a two-column table
# when checking a translation, and the formatter would collapse the columns.
COICOP_META: dict[str, tuple[str, str]] = {
    # -- divisions -----------------------------------------------------------
    "CP01": ("Храна и безалкохолни напитки", "Food & non-alcoholic drinks"),
    "CP02": ("Алкохол и цигари",            "Alcohol & tobacco"),
    "CP03": ("Облекло и обувки",            "Clothing & footwear"),
    "CP04": ("Ток, вода, парно, наеми",     "Utilities & rents"),
    "CP05": ("Дом и обзавеждане",           "Furnishings & upkeep"),
    "CP06": ("Здраве и лекарства",          "Health & medicines"),
    "CP07": ("Транспорт и гориво",          "Transport & fuel"),
    "CP08": ("Телефон, интернет и техника", "Phone, internet & devices"),
    "CP09": ("Свободно време и култура",    "Leisure, sport & culture"),
    "CP10": ("Образование",                 "Education"),
    "CP11": ("Заведения и хотели",          "Eating out & hotels"),
    "CP12": ("Застраховки и банки",         "Insurance & banking"),
    "CP13": ("Лична грижа и други услуги",  "Personal care & other services"),
    # -- CP01 groups ---------------------------------------------------------
    "CP011": ("Храна",                       "Food"),
    "CP012": ("Безалкохолни напитки",        "Non-alcoholic drinks"),
    "CP013": ("Услуги за преработка на храни", "Food processing services"),
    # -- CP02 groups ---------------------------------------------------------
    "CP021": ("Алкохол",                     "Alcohol"),
    "CP022": ("Варене на ракия и подобни услуги", "Distilling rakia & similar services"),
    "CP023": ("Цигари и тютюн",              "Tobacco"),
    # -- CP03 groups ---------------------------------------------------------
    "CP031": ("Облекло",                     "Clothing"),
    "CP032": ("Обувки",                      "Footwear"),
    # -- CP04 groups ---------------------------------------------------------
    "CP041": ("Наем",                        "Rent"),
    "CP043": ("Ремонт и поддръжка на жилището", "Home repairs & upkeep"),
    "CP044": ("Вода и такси за жилището",    "Water & dwelling charges"),
    "CP045": ("Ток, газ и отопление",        "Electricity, gas & heating"),
    # -- CP05 groups ---------------------------------------------------------
    "CP051": ("Мебели и килими",             "Furniture & carpets"),
    "CP052": ("Домашен текстил",             "Household textiles"),
    "CP053": ("Домакински уреди",            "Appliances"),
    "CP054": ("Съдове и прибори",            "Tableware & utensils"),
    "CP055": ("Инструменти за дома и градината", "Tools for house & garden"),
    "CP056": ("Препарати и услуги за домакинството", "Cleaning & household services"),
    # -- CP06 groups ---------------------------------------------------------
    "CP061": ("Лекарства и здравни продукти", "Medicines & health products"),
    "CP062": ("Прегледи и извънболнична помощ", "Outpatient care"),
    "CP063": ("Болнично лечение",            "Hospital care"),
    "CP064": ("Други здравни услуги",        "Other health services"),
    # -- CP07 groups ---------------------------------------------------------
    "CP071": ("Купуване на кола",            "Buying a vehicle"),
    "CP072": ("Гориво и поддръжка на колата", "Running your car"),
    "CP073": ("Билети и пътнически транспорт", "Tickets & passenger transport"),
    "CP074": ("Куриери, поща и доставки",    "Couriers, post & deliveries"),
    # -- CP08 groups ---------------------------------------------------------
    "CP081": ("Телефони и техника",          "Phones & devices"),
    "CP082": ("Софтуер (без игри)",          "Software (excl. games)"),
    "CP083": ("Телефон, интернет и ТВ",      "Phone, internet & TV"),
    # -- CP09 groups ---------------------------------------------------------
    "CP091": ("Техника за свободното време", "Recreational equipment"),
    "CP092": ("Стоки за свободното време",   "Other recreational goods"),
    "CP093": ("Градина и домашни любимци",   "Garden & pets"),
    "CP094": ("Спорт, развлечения и хазарт", "Sport, leisure & gambling"),
    "CP095": ("Културни стоки",              "Cultural goods"),
    "CP096": ("Кино, театър, концерти",      "Cinema, theatre & concerts"),
    "CP097": ("Книги, вестници, канцеларски материали", "Books, papers & stationery"),
    "CP098": ("Пакетни почивки",             "Package holidays"),
    # -- CP10 groups ---------------------------------------------------------
    "CP101": ("Детска градина и начално училище", "Early years & primary school"),
    "CP102": ("Средно образование",          "Secondary education"),
    "CP103": ("Следгимназиално обучение",    "Post-secondary (non-university)"),
    "CP104": ("Висше образование",           "University"),
    "CP105": ("Курсове и обучения",          "Courses & training"),
    # -- CP11 groups ---------------------------------------------------------
    "CP111": ("Заведения за хранене",        "Eating & drinking out"),
    "CP112": ("Хотели и нощувки",            "Hotels & stays"),
    # -- CP12 groups ---------------------------------------------------------
    "CP121": ("Застраховки",                 "Insurance"),
    "CP122": ("Банкови и финансови услуги",  "Banking & financial services"),
    # -- CP13 groups ---------------------------------------------------------
    "CP131": ("Лична хигиена и козметика",   "Personal care & cosmetics"),
    "CP132": ("Бижута, часовници, чанти",    "Jewellery, watches & bags"),
    "CP133": ("Социални грижи",              "Social care"),
    "CP139": ("Правни, погребални и други услуги", "Legal, funeral & other services"),
}
# fmt: on


def index_years_from_floor(
    index_by_year: dict[int, float], since_year: int = INDEX_SINCE_YEAR
) -> dict[int, float]:
    """Keep `since_year` onwards. Values pass through at whatever base
    they arrive on.

    This selects years; it scales nothing. Every figure the site builds out of
    the series is a ratio of two of its own members —
    `latest_index / index_by_year[anchor]` — and a ratio is unchanged by the
    base both members sit on. So dividing through to make an anchor year read
    100 would move no number a reader sees, and it would turn every published
    level into one Eurostat cannot be asked to stand behind. Their copyright
    notice makes that a disclosure obligation, not a matter of taste: adapted
    data has to be declared as adapted, with a disclaimer, at every figure.
    Publishing their values is how that obligation stops existing.

    Two years must be present and each has its own consumer, so each fails by
    name rather than through a short map somebody has to notice:

    - **`since_year`** is the oldest year the page reading the series offers:
      `INDEX_SINCE_YEAR` for a code of the basket, `HEADLINE_SINCE_YEAR` for the
      all-items index and the series beside it.
    - **2020** is what the savings card divides by
      (`allItemsCumulativeSince2020`), in fixed copy that names the year. Gate 5
      covers it for the divisions and their groups; the all-items headline is
      not in that gate's input, and it is the payload that card reads.

    Earlier years are dropped because no page can ask for them.
    """
    for year, who in ((since_year, "the oldest year offered"), (2020, "the savings card")):
        if year not in index_by_year:
            raise ValueError(f"{year} not in index_by_year — {who} has no base")
    return {y: v for y, v in index_by_year.items() if y >= since_year}


def rows_to_yearly_index(rows: list[dict]) -> dict[int, float]:
    """Collapse a flat list of {time: 'YYYY-MM', value: ...} rows to year-end index.

    A year is included in the output only if December is present in the
    upstream series for that year. Years without a December reading —
    i.e. the current, partial year (we have Jan..Jun 2026 but no Dec
    2026 yet) — are dropped entirely. Storing the latest available month
    under the calendar-year key would silently mean "June 2026" rather
    than "end of 2026" and contaminate every downstream consumer that
    assumes year-end semantics (rateFor's year-anchor comparisons,
    officialCumulativeSince2020, the basket chart, the dropdown labels).

    Historical years that legitimately have no December (an upstream
    data gap, a new division whose first observation lands mid-year)
    are also dropped — better to show "no data" than to show a wrong
    year-end figure.
    """
    out: dict[int, float] = {}
    for r in rows:
        year, month = r["time"].split("-")
        # Only December: an incomplete year (the current one, or an upstream
        # gap) has no year-end reading and is dropped rather than approximated.
        if month == "12":
            out.setdefault(int(year), r["value"])
    return out


def latest_monthly_index(rows: list[dict]) -> dict | None:
    """Return the most recent {time, value} row from a flat list,
    regardless of whether December is in the series.

    This is the freshest index level, used for the "since year Y"
    basket-increase math (`latest_index / index_by_year[Y] - 1`). It is
    a separate output from the year-end series (`rows_to_yearly_index`):
    the year-end series answers "what is the index at end-of-year?" and
    this answers "what is the most recent reading Eurostat has published?".
    Since the rate (RCH_A) and the index (I15) now come from the same
    `prc_hicp_minr` cube, this month equals the rate's `ref_period`.

    Returns None if the input is empty.
    """
    if not rows:
        return None
    # Sort by time string ("YYYY-MM" sorts lexicographically as
    # chronological, which is correct for any 4-digit year).
    latest = max(rows, key=lambda r: r["time"])
    return {"time": str(latest["time"]), "value": float(latest["value"])}


def api_url_rate(cp: str, geo: str = "BG") -> str:
    """The per-code RCH_A (annual rate) dissemination extract — the verify link."""
    return (
        f"https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"
        f"/{MINR_DATASET}?geo={geo}&coicop18={cp}&unit=RCH_A&lastTimePeriod=12"
    )


def index_api_url(cp: str, geo: str = "BG", since_year: int = INDEX_SINCE_YEAR) -> str:
    """The per-code index dissemination extract — the since-year link.

    It resolves to the same unit the payload's values came from, which is what
    makes it a check rather than a gesture: a reader who opens it reads the
    published number back, digit for digit, instead of a series they would have
    to rescale first.
    """
    return (
        f"https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"
        f"/{MINR_DATASET}?geo={geo}&coicop18={cp}&unit={INDEX_UNIT}"
        f"&sinceTimePeriod={since_year}-01"
    )


def headline_api_urls(geo: str = "BG") -> tuple[str, str]:
    """The all-items rate and index extracts `hicp_headline.json` cites.
    Upstream's code is `TOTAL`; `CP00` is our alias and Eurostat do not know it.
    The rate's reaches every month of `rate_by_period`, not the last twelve."""
    recent, since = "lastTimePeriod=12", f"sinceTimePeriod={RATE_SINCE_YEAR}-01"
    rate = api_url_rate("TOTAL", geo).replace(recent, since)
    return rate, index_api_url("TOTAL", geo, HEADLINE_SINCE_YEAR)


class MissingSeriesError(ValueError):
    """A code we intend to publish has no usable rate / weight / index.

    Raised instead of skipping the code: a silently dropped division is
    exactly how CP13 went missing for six months. If Eurostat genuinely stops
    publishing something, that is a decision for a human, not a `continue`.
    """


def index_fields(
    rows: list[dict],
    cp: str,
    since_year: int = INDEX_SINCE_YEAR,
) -> tuple[dict[int, float], dict[str, float | str], float]:
    """(index_by_year from `since_year`, latest_index, the latest year-end value).

    Both index fields are Eurostat's own values off one cube at one unit, so
    they share a base by construction rather than by an arithmetic step
    somebody has to keep matched. That is the whole safety argument: the SPA
    divides one by the other, and rescaling either alone is the one way that
    division goes wrong (docs/math.md invariant #1).

    `index_by_year` is year-end only (see `rows_to_yearly_index`);
    `latest_index` is the freshest monthly reading, December or not.
    """
    if not rows:
        raise MissingSeriesError(f"{cp}: no index rows")
    yearly = index_years_from_floor(rows_to_yearly_index(rows), since_year)
    if not yearly:
        raise MissingSeriesError(f"{cp}: no year-end index reading")
    latest = latest_monthly_index(rows)
    if latest is None:
        raise MissingSeriesError(f"{cp}: no monthly index reading")
    return yearly, latest, yearly[max(yearly)]


def build_everyday(index_cube: HicpCube) -> list[dict]:
    """The index of each `EVERYDAY_CODES` series, beside the all-items one.

    Out of the same cube and the same `index_fields`, so a page setting bread
    beside the whole basket divides two readings of one month by two of one
    December. An index and never a price: Eurostat publish no lev or euro
    amount for a code, so what a loaf cost is not a figure anybody holds here.
    """
    out = []
    for code in EVERYDAY_CODES:
        rows = [r for r in index_cube.rows if r["coicop"] == code]
        yearly, latest, _ = index_fields(rows, code, HEADLINE_SINCE_YEAR)
        out.append(
            {
                "cp_code": code,
                "eurostat_label": index_cube.labels[code],
                "index_by_year": {str(y): v for y, v in sorted(yearly.items())},
                "latest_index": latest,
                "api_url_index": index_api_url(code, since_year=HEADLINE_SINCE_YEAR),
            }
        )
    return out


def rows_to_category_observations(
    index_cube: HicpCube,
    rate_cube: HicpCube,
    weights: dict[str, float],
    as_of: date,
    group_codes: list[str] | None = None,
) -> dict[str, CategoryObservation]:
    """Build {cp_code: CategoryObservation} for the 13 ECOICOP ver.2 divisions.

    All three inputs are ver.2 (`coicop18`): `prc_hicp_minr` I15 for the index,
    `prc_hicp_minr` RCH_A for the rate, `prc_hicp_iw` for the weights. Because
    they share a classification, a code's weight, rate, index, label and verify
    link describe the same bucket — the invariant the whole basket rests on.

    Per code (division or group):

    - `annual_rate_pct` — VERBATIM from the RCH_A rows at the LATEST month.
      Eurostat's published figure, never derived from the index.
    - `ref_period` — that month (e.g. "2026-06").
    - `index_by_year` / `latest_index` — Eurostat's index values off the
      `INDEX_UNIT` rows, unscaled (see `index_fields`).
    - `weight_pct` — from `weights` (percent of the whole basket).
    - `eurostat_label` — the rates cube's own English name for the code.
    - `api_url` / `api_url_index` — the RCH_A and index dissemination extracts.

    `group_codes` (ECOICOP level 2, e.g. CP072) are nested under their parent
    division. A group carries only its share of the WHOLE basket: the SPA's
    within-division default split normalises the groups against each other, so
    a share-of-parent field would be the same number twice, one of them ours.
    Pass None to publish divisions only.

    Raises `MissingSeriesError` if any requested code lacks a rate, a weight or
    an index. Nothing is skipped silently.
    """
    by_cp_index: dict[str, list[dict]] = {}
    for r in index_cube.rows:
        by_cp_index.setdefault(r["coicop"], []).append(r)

    # Latest rate reading per CP (max-by-time over the RCH_A rows).
    latest_rate_per_cp: dict[str, dict] = {}
    for r in rate_cube.rows:
        cp = r["coicop"]
        prev = latest_rate_per_cp.get(cp)
        if prev is None or r["time"] > prev["time"]:
            latest_rate_per_cp[cp] = r

    def _require(cp: str) -> tuple[dict, float, str, str, str]:
        if cp not in COICOP_META:
            raise MissingSeriesError(
                f"{cp}: no friendly name in COICOP_META. Eurostat publishes it "
                f"for BG, so the basket would be incomplete without it — add "
                f"a Bulgarian/English name rather than dropping the code."
            )
        rate_row = latest_rate_per_cp.get(cp)
        if rate_row is None:
            raise MissingSeriesError(f"{cp}: no {rate_cube.dataset} RCH_A rate row")
        if cp not in weights:
            raise MissingSeriesError(f"{cp}: no basket weight (Σ would be wrong)")
        bg_name, en_name = COICOP_META[cp]
        return rate_row, weights[cp], bg_name, en_name, rate_cube.labels.get(cp, "")

    groups_by_parent: dict[str, list[GroupObservation]] = {}
    for cp in group_codes or []:
        rate_row, weight_pct, bg_name, en_name, label = _require(cp)
        yearly, latest, _ = index_fields(by_cp_index.get(cp, []), cp)
        parent = cp[:4]
        groups_by_parent.setdefault(parent, []).append(
            GroupObservation(
                cp_code=cp,
                parent_cp_code=parent,
                bg_name=bg_name,
                en_name=en_name,
                eurostat_label=label,
                weight_pct=weight_pct,
                annual_rate_pct=float(rate_row["value"]),
                ref_period=str(rate_row["time"]),
                index_base_year=INDEX_BASE_YEAR,
                index_by_year=yearly,
                latest_index=latest,
                api_url=HttpUrl(api_url_rate(cp)),
                api_url_index=HttpUrl(index_api_url(cp)),
            )
        )

    out: dict[str, CategoryObservation] = {}
    for cp in CP_DIVISIONS:
        rate_row, weight_pct, bg_name, en_name, label = _require(cp)
        yearly, latest, latest_year_value = index_fields(by_cp_index.get(cp, []), cp)
        out[cp] = CategoryObservation(
            dataset=f"{rate_cube.dataset}+{IW_DATASET}",
            source="eurostat",
            source_url=(
                f"https://ec.europa.eu/eurostat/databrowser/view/{MINR_DATASET}"
                f"/default/table?lang=en"
            ),
            cp_code=cp,
            bg_name=bg_name,
            en_name=en_name,
            eurostat_label=label,
            weight_pct=weight_pct,
            annual_rate_pct=float(rate_row["value"]),
            api_url=HttpUrl(api_url_rate(cp)),
            api_url_index=HttpUrl(index_api_url(cp)),
            index_base_year=INDEX_BASE_YEAR,
            index_by_year=yearly,
            latest_index=latest,
            ref_period=str(rate_row["time"]),
            published_at=as_of,
            unit=f"index_{INDEX_BASE_YEAR}=100",
            value=latest_year_value,
            groups=sorted(groups_by_parent.get(cp, []), key=lambda g: g.cp_code),
        )
    return out


def build_region_salary_payload(
    scrape: dict,
    as_of: date,
    source_url: str,
    source_url_bg: str,
) -> dict:
    """Shape НСИ's regional wage scrape into the published payload.

    Beside `build_sector_salary_payload` because it is one publisher's two cuts
    of one quarterly release — `1.1.2.2` by област against `1.1.2.1` by economic
    activity — read the same way, for НСИ's own published quarter. Like that
    one it builds a plain dict rather than a `TimeSeriesObservation`, because
    that model carries one series and this payload carries twenty-eight.

    **Nothing here computes.** Every figure is a cell НСИ published; the gap a
    reader sees between their pay and their област's average is arithmetic in
    their own tab (`mirror.js`), which is where P8 puts it and what §2.1.1 of
    НСИ's licence needs, since it forbids distributing производни произведения
    (docs/legal.md §НСИ).

    **There is no national row and none is derived.** The workbook carries six
    statistical regions and twenty-eight области and no Bulgaria total, so
    averaging the области to make one would be exactly the производно
    произведение above — and it would be wrong arithmetic besides, an unweighted
    mean over regions of wildly different employment. The national figure the
    salary ladder is anchored on is НСИ's own «Общо» row, published in
    `sector_salary.json`.
    """
    regions = scrape["regions"]
    ref_period = str(scrape["ref_period"])
    is_preliminary = bool(scrape.get("is_preliminary", False))
    prelim_marker = " (preliminary)" if is_preliminary else ""
    top = max(regions, key=lambda r: r["value_eur"])
    low = min(regions, key=lambda r: r["value_eur"])

    return {
        "schema_version": "1.0",
        "as_of": as_of.isoformat(),
        "source": "nsi",
        "source_url": source_url,
        "notes": (
            f"Average GROSS monthly wage by област (BG districts), as published "
            f"by НСИ and unmodified. Each област's `value_eur` is НСИ's latest "
            f"published QUARTERLY average at {ref_period}{prelim_marker}; "
            f"`series_by_period` is their full quarterly series from the "
            f"`{{year}}trimes` sheets. {len(regions)} области, {top['en_name']} "
            f"highest at {top['value_eur']:.0f} EUR and {low['en_name']} lowest "
            f"at {low['value_eur']:.0f} EUR. Nothing in this file is computed by "
            f"us — no gap, no ratio, no national average. The quarter is НСИ's "
            f"own reporting period and avoids the March bonus spike that "
            f"dominates their single-month readings; the Q4 column taken is "
            f"`IV`, not `IV incl.annual bonuses`. Област names are НСИ's own in "
            f"each language, from the English and Bulgarian editions of the same "
            f"table. All values in EUR (fixed 1.95583 BGN/EUR)."
        ),
        "payload_name": "region_salary",
        "source_url_bg": source_url_bg,
        "dataset": (
            "Labour_1.1.2.2_EUR_EN.xlsx + Labour_1.1.2.2_EUR.xlsx:sheet={year}trimes:district rows"
        ),
        "ref_period": ref_period,
        "published_at": as_of.isoformat(),
        "unit": "eur_per_month",
        "is_preliminary": is_preliminary,
        "preliminary_years": scrape["preliminary_years"],
        "regions": [
            {
                "code": r["code"],
                "en_name": r["en_name"],
                "bg_name": r["bg_name"],
                "value_eur": r["value_eur"],
                "series_by_period": r["series_by_period"],
            }
            for r in regions
        ],
        # НСИ's Bulgarian edition titles the table «НАЕТИТЕ ЛИЦА ПО ТРУДОВО И
        # СЛУЖЕБНО ПРАВООТНОШЕНИЕ» and the English one shortens that to "under
        # labour contract", dropping the civil service. The shorter reading
        # understates what the figure averages over, and it does so most in the
        # област where the civil service concentrates.
        "disclaimer": (
            "An област is НСИ's district, not a city. The number is the average "
            "GROSS wage across all employees on a labour contract or in the "
            "civil service in the област (not net; not a median; not specific to "
            "any industry or occupation), reported for НСИ's own quarter. Only "
            "Sofia-city is both — it is its own statistical region, BG411, so "
            "there the област and the град are the same area. The Q4 figure "
            "excludes annual bonuses, which НСИ publish as a separate column. "
            "EUR figures from NSI use the fixed eurozone rate 1.95583 BGN/EUR — "
            "no FX adjustment over time. "
            "Landing page: https://www.nsi.bg/en/statistical-data/179/569"
        ),
    }


# ---------------------------------------------------------------------------
# P1 transforms — unemployment, mortgage rate
# ---------------------------------------------------------------------------


def _rows_to_period_map(rows: list[dict]) -> dict[str, float]:
    """Flat helper: collapse a list of {time: 'YYYY-Qx', value: N} rows into
    a dict {period: value}. Takes the LAST occurrence per period (in case
    the cube returns duplicates — defensive).
    """
    return {
        str(r["time"]): float(r["value"])
        for r in rows
        if r.get("time") is not None and r.get("value") is not None
    }


# ---------------------------------------------------------------------------
# Salary distribution — fresh, individual-earnings percentile ladder
# ---------------------------------------------------------------------------

# The 1st-percentile floor is not here. It goes on after the ladder is
# re-levelled to НСИ's national average, which happens in the reader's browser
# (`mirror.js#composeLadder`, minimum wage out of payroll.json): an unlevelled
# rung is not a wage, so there is nothing here to floor.

# Percentile cut points of the published ladder. MUST stay in lockstep with
# the frontend's `percentile()` cuts in site/src/lib/mirror.js.
SALARY_LADDER_CUTS: list[int] = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 99]


def build_ses_shape_ladder(ses: dict[str, Any]) -> dict[str, Any]:
    """The individual gross-earnings percentile ladder, at Eurostat SES's own level.

    **The ladder stays at SES's level and takes no second publisher's figure.**
    Everything here comes from three Eurostat aggregates — D1, the median and D9
    — so the file this produces carries one publisher's data and one
    publisher's terms. The re-levelling onto НСИ's national all-activities
    average, a quarter's, happens in the reader's browser
    (`site/src/lib/mirror.js#composeLadder`). Same numbers on screen, one
    publisher per file.

    **The re-levelling is exactly a scalar multiply, which is what makes the
    split lossless.** Every rung below is `exp(ln_at(z))`, and `ln_at` is built
    from `ln(d1)`, `ln(med)` and `ln(d9)`. Multiplying all three inputs by `f`
    adds `ln(f)` to every one of them, so it adds `ln(f)` to `ln_at(z)` for
    every z — and `sigma_bottom` and `sigma_top`, being differences of logs,
    do not move at all. Hence `rung(f) == f * rung(1)` for every cut, exactly.
    The browser multiplies; nothing is approximated.

    Method (documented in the published JSON's `shape.method`):
    1. Fill the intermediate deciles by piecewise-lognormal interpolation in
       the standard-normal quantile z (locally lognormal between the three
       anchors P10/P50/P90, matching them exactly).
    2. Extrapolate the P1/P99 tails along the nearest segment's log-slope.

    The statutory-minimum-wage floor on P1 is **not** applied here: it belongs
    after the re-levelling, because an unlevelled P1 is not a wage anyone earns.
    `mirror.js#composeLadder` applies it.

    Rungs are rounded to 4 decimal places, not 1. The browser multiplies them
    before rounding to the displayed 1 dp, and rounding twice at 1 dp moves
    three of the eleven rungs by €0.10.

    Returns:
        {"ladder_ses": {"P1": .., "P10": .., ..., "P99": ..},  # EUR/mo gross
         "ses_mean": float,                                    # the divisor
         "sigma_bottom": float, "sigma_top": float}   # local log-dispersion
    """
    d1, med, d9, mean = (
        float(ses["d1"]),
        float(ses["median"]),
        float(ses["d9"]),
        float(ses["mean"]),
    )
    if mean <= 0:
        raise ValueError("SES mean must be positive to serve as the re-level divisor")
    z = NormalDist()
    ln10, ln50, ln90 = math.log(d1), math.log(med), math.log(d9)
    z10, z90 = z.inv_cdf(0.10), z.inv_cdf(0.90)
    sigma_bottom = (ln50 - ln10) / (0 - z10)  # log-EUR per z, lower half
    sigma_top = (ln90 - ln50) / (z90 - 0)  # log-EUR per z, upper half

    def ln_at(zp: float) -> float:
        if zp <= z10:
            return ln10 + sigma_bottom * (zp - z10)
        if zp <= 0:
            return ln50 + sigma_bottom * (zp - 0)
        if zp <= z90:
            return ln50 + sigma_top * (zp - 0)
        return ln90 + sigma_top * (zp - z90)

    ladder = {f"P{p}": round(math.exp(ln_at(z.inv_cdf(p / 100))), 4) for p in SALARY_LADDER_CUTS}
    return {
        "ladder_ses": ladder,
        "ses_mean": mean,
        "sigma_bottom": round(sigma_bottom, 4),
        "sigma_top": round(sigma_top, 4),
    }


def rows_to_unemployment_observation(
    rows: list[dict],
    as_of: date,
) -> TimeSeriesObservation:
    """Build a TimeSeriesObservation for `une_rt_m` MONTHLY unemployment.

    Filters to seasonally adjusted × total (= 15-74) × both sexes × PC_ACT
    — Eurostat's own headline monthly rate, and the one BG media quote.

    Every part of that selection is load-bearing, and there is **no fallback
    branch**: each dimension has a neighbour that is a different statistic
    rather than a rougher version of the same one, so a missing cell must
    raise rather than quietly publish the neighbour.

    - `s_adj=SA`: `NSA` is unadjusted and swings seasonally; publishing it
      under a month label invites a month-on-month read that is mostly
      calendar. `TC` is a smoothed trend, not an observation.
    - `age=TOTAL`: in `une_rt_m` this IS 15-74. There is no `Y15-74` code
      here — that spelling belongs to the annual cube.
    - `unit=PC_ACT`: `THS_PER` is thousands of people.

    There is no fallback to `PC_POP` where a row is missing: a percentage of
    the whole population, everyone outside the labour force included, is a
    materially lower number under the same label.
    """
    filtered = [
        r
        for r in rows
        if r.get("s_adj") == "SA"
        and r.get("sex") == "T"
        and r.get("age") == "TOTAL"
        and r.get("unit") == "PC_ACT"
    ]
    series = _rows_to_period_map(filtered)
    if not series:
        raise ValueError(
            "No une_rt_m rows for s_adj=SA × sex=T × age=TOTAL × unit=PC_ACT. "
            "Eurostat has recoded a dimension; re-enumerate the cube rather "
            "than relaxing the filter — every neighbouring cell is a "
            "different statistic, not a coarser one."
        )
    # Eurostat's own letters on their own cells, sparse (`_flags_by_period` has
    # the vocabulary). The one that reaches a reader is `b`: BG's series is
    # flagged at 2009-01, and the chart draws a rule there rather than joining
    # two stretches the publisher declined to call one measurement.
    status = {
        str(r["time"]): str(r["status"])
        for r in filtered
        if r.get("status") and r.get("time") is not None
    }
    latest_period = max(series.keys())
    return TimeSeriesObservation(
        dataset="une_rt_m:s_adj=SA:sex=T:age=TOTAL:unit=PC_ACT",
        source="eurostat",
        source_url=HttpUrl(
            "https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table?lang=en"
        ),
        ref_period=latest_period,
        published_at=as_of,
        unit="percent",
        value=series[latest_period],
        series_by_period=series,
        status_by_period=status,
        # The pins are the easy half and were all this said. The hard half is
        # that «unemployed» is the ILO test, not "has no job": `une_rt_m_esms`
        # §3.4 — "Unemployed persons are all persons 15 to 74 years of age who
        # were not employed during the reference week, had actively sought work
        # during the past four weeks and were ready to begin working immediately
        # or within two weeks", against an "employed" that is satisfied by one
        # hour of paid work in the week. Somebody who stopped looking is in
        # neither the numerator nor the denominator, so a low reading is not the
        # same claim as "almost everyone has work".
        notes=(
            "Monthly unemployment rate, seasonally adjusted, total × both "
            "sexes × 15-74, PC_ACT (percentage of the labour force). ILO "
            "definition: not employed in the reference week, actively looking "
            "for the past four weeks, and available to start within two — so "
            "somebody who has given up looking counts as neither unemployed "
            "nor in the labour force, and one paid hour in the week counts as "
            "employed. The LFS behind it covers the usually-resident "
            "population outside collective and institutional households."
        ),
    )


# NOTE: the mortgage panel deliberately does NOT use TimeSeriesObservation.
# Its payload carries two tiers plus a nested APRC series, monthly volumes and
# the BNB lending limits, which the flat single-value model cannot express.
# See `mortgage.py` for the gates and `publish.write_mortgage_payload` for the
# shape.


def build_sector_salary_payload(
    scrape: dict,
    as_of: date,
    source_url: str,
    source_url_bg: str,
) -> dict:
    """Shape НСИ's by-sector wage scrape into the published payload.

    Beside `build_region_salary_payload` because it is the same publisher's
    sibling table — `Labour_1.1.2.1` by economic activity against `1.1.2.2` by
    region — read the same way, for НСИ's own published quarter. It builds a
    plain dict rather than a `TimeSeriesObservation` because that model carries
    one series and this payload carries twenty.

    **Nothing here computes, and that is the design rather than an economy.**
    Every figure a reader will find interesting — the gap to their own pay, the
    ratio between two sectors, the distance from the all-activities average — is
    arithmetic over these cells, and §2.1.1 of НСИ's licence forbids
    distributing производни произведения. So the file carries the cells НСИ
    published and the browser does the comparing (`mirror.js`), which is where
    P8 puts a consumer's own figures in any case.

    **There is no rank in this payload and there cannot be one.** Nobody
    publishes a pay distribution by sector for Bulgaria: Eurostat's
    `earn_ses_monthly` carries no NACE section for BG at all — its five
    `nace_r2` categories are broad groupings, the finest of which lumps section
    J with seven others, and only the whole-economy one is populated at the
    2022 vintage. An average is the finest thing that exists, so
    a contributor looking for a sector median to add here will not find one
    upstream — `docs/sources/nsi.md` §"gross wage by economic activity" has the
    probe and the date.

    Both URLs are НСИ's: one table, two language editions, read together
    because the section NAMES are half of what this payload is for.
    """
    sectors = scrape["sectors"]
    ref_period = str(scrape["ref_period"])
    is_preliminary = bool(scrape.get("is_preliminary", False))
    prelim_marker = " (preliminary)" if is_preliminary else ""
    total = next((s for s in sectors if s["en_name"] == "Total"), None)
    total_note = f"All activities at {ref_period}: {total['value_eur']:.0f} EUR. " if total else ""

    return {
        "schema_version": "1.0",
        "as_of": as_of.isoformat(),
        "source": "nsi",
        "source_url": source_url,
        "notes": (
            f"Average GROSS monthly wage by economic activity (NACE Rev 2 "
            f"sections), as published by НСИ and unmodified. Each activity's "
            f"`value_eur` is НСИ's latest published QUARTERLY average at "
            f"{ref_period}{prelim_marker}; `series_by_period` is their full "
            f"quarterly series. {total_note}Nothing in this file is computed by "
            f"us — no gap, no ratio, no rank. The quarter is НСИ's own reporting "
            f"period and avoids the March bonus spike that dominates their "
            f"single-month readings; the Q4 column taken is `IV`, not `IV "
            f"incl.annual bonuses`. Section names are НСИ's own in each language, "
            f"from the English and Bulgarian editions of the same table. Covers "
            f"people on a labour contract AND in the civil service. NO pay DISTRIBUTION by "
            f"sector is published for Bulgaria by anyone, so these are averages "
            f"and support no percentile. All values in EUR (fixed 1.95583 "
            f"BGN/EUR)."
        ),
        "payload_name": "sector_salary",
        "source_url_bg": source_url_bg,
        "dataset": (
            "Labour_1.1.2.1_EUR_EN.xlsx + Labour_1.1.2.1_EUR.xlsx:"
            "sheet={year}NaceRev2|{year}КИД2008:quarterly by-activity block"
        ),
        "ref_period": ref_period,
        "published_at": as_of.isoformat(),
        "unit": "eur_per_month",
        "is_preliminary": is_preliminary,
        "preliminary_years": scrape["preliminary_years"],
        "sectors": [
            {
                "en_name": s["en_name"],
                "bg_name": s["bg_name"],
                "value_eur": s["value_eur"],
                "series_by_period": s["series_by_period"],
            }
            for s in sectors
        ],
        # НСИ's Bulgarian edition titles the table «НАЕТИТЕ ЛИЦА ПО ТРУДОВО И
        # СЛУЖЕБНО ПРАВООТНОШЕНИЕ» and the English one shortens that to "under
        # labour contract", dropping the civil service. The shorter reading tells
        # anyone who picks «Държавно управление» — one of the nineteen sections
        # here — that their own section is outside the figure they are compared
        # against, so the payload states what the Bulgarian title states.
        "disclaimer": (
            "Average GROSS wage across all employees on a labour contract or in "
            "the civil service in the activity (not net; not a median and not a "
            "rank). НСИ publish no "
            "distribution by activity, and neither does anyone else, so there is "
            "no percentile to read off this. Self-employed people and those "
            "working through their own company are outside the series by "
            "construction. NACE Rev 2 sections are broad: 'Information and "
            "communication' is publishing, film, broadcasting and "
            "telecommunications alongside software. The Q4 figure excludes "
            "annual bonuses, which НСИ publish as a separate column."
        ),
    }


# ---------------------------------------------------------------------------
# The property market
# ---------------------------------------------------------------------------

# Eurostat's own purchase codes → the field names the payload uses. Publishing
# `new` and `existing` rather than `DW_NEW` and `DW_EXST` keeps the two
# spellings that differ by one letter out of the site entirely, where a typo
# reads as a missing figure rather than as an error. It is `DW_EXST` and not
# `DW_EXIST`: a code the cube lacks matches no row and raises nothing by itself.
PURCHASE_FIELDS: dict[str, str] = {
    "TOTAL": "total",
    "DW_NEW": "new",
    "DW_EXST": "existing",
}


def _rows_by_period_and_purchase(
    rows: list[dict], unit: str | None = None
) -> dict[str, dict[str, float]]:
    """Collapse cube rows to {period: {total|new|existing: value}}.

    Rows whose purchase code is not one of the three are dropped rather than
    carried under their upstream name — a fourth code appearing upstream is a
    reshaped cube, and the coverage check in `build_house_market_payload` is
    what notices it.
    """
    out: dict[str, dict[str, float]] = {}
    for r in rows:
        if unit is not None and r.get("unit") != unit:
            continue
        field = PURCHASE_FIELDS.get(str(r.get("purchase")))
        if field is None or r.get("value") is None or r.get("time") is None:
            continue
        out.setdefault(str(r["time"]), {})[field] = float(r["value"])
    return out


def _flags_by_period(rows: list[dict], unit: str | None = None) -> dict[str, dict[str, str]]:
    """Eurostat's own flags on their own cells, {period: {field: letter}}.

    Sparse on purpose: a quarter Eurostat did not flag carries no entry, so the
    published map is a few dozen bytes and its presence at a period MEANS
    something rather than being a default the reader has to filter.

    `e` estimated, `b` break in series, `p` provisional, `d` definition differs,
    and combinations. **They are the publisher's statement about their own
    number**, and a chart that draws an unbroken line across a flagged break has
    made a claim on their behalf that they declined to make.
    """
    out: dict[str, dict[str, str]] = {}
    for r in rows:
        if unit is not None and r.get("unit") != unit:
            continue
        field = PURCHASE_FIELDS.get(str(r.get("purchase")))
        flag = r.get("status")
        if field is None or not flag or r.get("time") is None:
            continue
        out.setdefault(str(r["time"]), {})[field] = str(flag)
    return out


def _series_by_geo(rows: list[dict]) -> tuple[dict[str, dict[str, float]], dict[str, dict]]:
    """{geo: {period: value}} and Eurostat's flags beside it, {geo: {period: letter}}."""
    series: dict[str, dict[str, float]] = {}
    flags: dict[str, dict[str, str]] = {}
    for r in rows:
        if r.get("value") is None or r.get("time") is None:
            continue
        geo, period = str(r["geo"]), str(r["time"])
        series.setdefault(geo, {})[period] = float(r["value"])
        if r.get("status"):
            flags.setdefault(geo, {})[period] = str(r["status"])
    return (
        {g: dict(sorted(series[g].items())) for g in sorted(series)},
        {g: dict(sorted(flags[g].items())) for g in sorted(flags)},
    )


def _not_published(series: dict[str, dict[str, float]]) -> dict[str, str]:
    """The members with no index, less any whose figures came: they are asked for
    each time, and the page says of the rest that Eurostat publish none."""
    return {geo: why for geo, why in HOUSE_EU_NOT_PUBLISHED.items() if geo not in series}


def build_house_price_eu_blocks(eu: EuHousePrices) -> dict[str, dict]:
    """The nominal and the deflated index for every country Eurostat publish.

    Published per country rather than as a ranking, because the ranks a page
    wants (a year, five, since the base) are ratios of two cells of one series
    and the series is what a reader checks them against. Nothing is computed
    here; the one selection is the window, from the first quarter of the base
    year, which every country's series covers.
    """
    nominal, nominal_flags = _series_by_geo(eu.nominal.rows)
    real, real_flags = _series_by_geo(eu.real.rows)
    rates = {str(r["geo"]): float(r["value"]) for r in eu.rate.rows if r.get("value") is not None}
    rate_flags = {str(r["geo"]): str(r["status"]) for r in eu.rate.rows if r.get("status")}
    rate_periods = {str(r["time"]) for r in eu.rate.rows}
    if not nominal or not real or not rates or len(rate_periods) != 1:
        raise ValueError(
            "house market: the EU comparison came back empty or the rate cross-"
            f"section spans {sorted(rate_periods)} rather than one quarter."
        )
    shared = {
        "source_url": eu.nominal.page_url,
        "unit": f"index_{HOUSE_PRICE_INDEX_BASE_YEAR}=100",
        "base_year": HOUSE_PRICE_INDEX_BASE_YEAR,
    }
    return {
        "price_index_eu": {
            "_role": "INDEX + RATE: every EU member's house price index and the aggregates, as published",
            "dataset": eu.nominal.dataset,
            "api_url": eu.nominal.api_url,
            "api_url_rate": eu.rate.api_url,
            **shared,
            "not_published": _not_published(nominal),
            "series_by_geo": nominal,
            "status_by_geo": nominal_flags,
            # Eurostat's own annual rate at one quarter, the one a 1-year rank
            # is read off: computed from the index it misses theirs by up to
            # 0.05 pp, which is enough to swap two neighbours in a ranking.
            "annual_rate_pct": dict(sorted(rates.items())),
            "rate_status": dict(sorted(rate_flags.items())),
            "rate_ref_period": rate_periods.pop(),
        },
        "price_index_real_eu": {
            "_role": "INDEX: the same comparison deflated, as published",
            "dataset": eu.real.dataset,
            "api_url": eu.real.api_url,
            **shared,
            "source_url": eu.real.page_url,
            "unit": f"index_{HOUSE_PRICE_INDEX_BASE_YEAR}=100_deflated",
            "not_published": _not_published(real),
            "series_by_geo": real,
            "status_by_geo": real_flags,
        },
    }


def _unit_series(rows: list[dict], unit: str) -> tuple[dict[str, float], dict[str, str]]:
    """One unit's {period: value} out of a single-series cube, and its flags."""
    series: dict[str, float] = {}
    flags: dict[str, str] = {}
    for r in rows:
        if r.get("unit") != unit or r.get("value") is None or r.get("time") is None:
            continue
        series[str(r["time"])] = float(r["value"])
        if r.get("status"):
            flags[str(r["time"])] = str(r["status"])
    return dict(sorted(series.items())), dict(sorted(flags.items()))


def build_construction_blocks(construction: ConstructionCubes) -> dict[str, dict]:
    """Permits for new dwellings and the cost of building them, as published.

    Both are indices on Eurostat's 2021 base, with Eurostat's own change on the
    same quarter a year earlier beside them, because the raw series is
    seasonal and a quarter against the one before it would measure the
    calendar. The annual count in thousands of dwellings rides along with the
    index it is the level of, so the two can be held together.
    """
    permits, permit_flags = _unit_series(construction.permits.rows, CONSTRUCTION_INDEX_UNIT)
    permit_rates, permit_rate_flags = _unit_series(
        construction.permits.rows, CONSTRUCTION_RATE_UNIT
    )
    yearly, yearly_flags = _unit_series(construction.permits_annual.rows, "THS")
    yearly_index, _ = _unit_series(construction.permits_annual.rows, CONSTRUCTION_INDEX_UNIT)
    cost, cost_flags = _unit_series(construction.cost.rows, CONSTRUCTION_INDEX_UNIT)
    cost_rates, cost_rate_flags = _unit_series(construction.cost.rows, CONSTRUCTION_RATE_UNIT)
    if not permits or not yearly or not cost:
        raise ValueError("house market: a construction cube came back without its series")
    index_unit = f"index_{CONSTRUCTION_BASE_YEAR}=100"
    return {
        "building_permits": {
            "_role": "SUPPLY: dwellings in new residential buildings given a building permit, as published",
            "dataset": construction.permits.dataset,
            "source_url": construction.permits.page_url,
            "api_url": construction.permits.api_url,
            "unit": index_unit,
            "base_year": CONSTRUCTION_BASE_YEAR,
            "ref_period": max(permits),
            "series_by_period": permits,
            "annual_rate_pct": permit_rates,
            "status_by_period": permit_flags,
            "rate_status_by_period": permit_rate_flags,
            "annual": {
                "dataset": construction.permits_annual.dataset,
                "source_url": construction.permits_annual.page_url,
                "api_url": construction.permits_annual.api_url,
                "unit": "thousand_dwellings",
                "ref_period": max(yearly),
                "dwellings_thousands_by_year": yearly,
                "status_by_year": yearly_flags,
                "index_by_year": yearly_index,
            },
            "note": (
                "A permit is a plan, not a home: Eurostat count the dwellings in "
                "residential buildings, other than residences for communities, "
                "that were given a building permit. Not seasonally adjusted; "
                "annual_rate_pct is Eurostat's change on the same quarter a year "
                "earlier."
            ),
        },
        "construction_cost": {
            "_role": "COST: the construction cost of new residential buildings, as published",
            "dataset": construction.cost.dataset,
            "source_url": construction.cost.page_url,
            "api_url": construction.cost.api_url,
            "unit": index_unit,
            "base_year": CONSTRUCTION_BASE_YEAR,
            "ref_period": max(cost),
            "series_by_period": cost,
            "annual_rate_pct": cost_rates,
            "status_by_period": cost_flags,
            "rate_status_by_period": cost_rate_flags,
            "note": (
                "What it costs a builder to put up a new residential building, "
                "materials and labour, as Bulgaria reports it to Eurostat. Not "
                "the price a buyer pays, which is the house price index above."
            ),
        },
    }


def build_house_market_payload(
    count: CubeFetch,
    value: CubeFetch,
    index: CubeFetch,
    real_index: CubeFetch,
    as_of: date,
    *,
    eu: EuHousePrices,
    construction: ConstructionCubes,
) -> dict:
    """Shape the three Eurostat property cubes into `house_market.json`.

    One publisher, one file. Everything here is Eurostat's — the deal counts,
    what was paid, the index level and the annual rate — which is what lets the
    one derived figure in it be disclosed as a derivation of Eurostat data
    rather than as a composite of two publishers'.

    **`avg_deal_eur` is ours, and it is the reason this payload carries a
    modification notice.** Eurostat permit derivation on condition it is stated
    clearly to the end user and carries their non-responsibility clause, so the
    envelope says so in the same words `INDEX_DERIVATION_NOTE` uses for the
    HICP selection. Nobody publishes an average Bulgarian dwelling transaction;
    the two cubes that make one are both here, at the same vintage, from the
    same publisher.

    **A quarter is published only where both cubes have it.** The value series
    starts two years before the count series, so eight quarters carry a value
    and no count — and `value ÷ nothing` is not a small error, it is a number
    with no denominator. Pairing on the intersection is what keeps a partial
    quarter out rather than a zero in.

    Purchase splits ride along on all three because the split is the story: new
    builds and existing dwellings move differently in price and in volume, and
    an average deal that mixes them hides which one moved.
    """
    counts = _rows_by_period_and_purchase(count.rows)
    values = _rows_by_period_and_purchase(value.rows)
    levels = _rows_by_period_and_purchase(index.rows, unit=HOUSE_PRICE_INDEX_UNIT)
    rates = _rows_by_period_and_purchase(index.rows, unit=HOUSE_PRICE_RATE_UNIT)
    level_flags = _flags_by_period(index.rows, unit=HOUSE_PRICE_INDEX_UNIT)
    # `tipsho30` has no `purchase` dimension — Eurostat deflate the total only —
    # so it is read straight rather than through the purchase collapser, and the
    # page may not imply a split it does not have.
    real_levels = {
        str(r["time"]): float(r["value"])
        for r in real_index.rows
        if r.get("value") is not None and r.get("time") is not None
    }
    real_flags = {
        str(r["time"]): str(r["status"])
        for r in real_index.rows
        if r.get("status") and r.get("time") is not None
    }

    if not counts or not values or not levels or not rates or not real_levels:
        raise ValueError(
            "house market: one of the five series came back empty "
            f"(counts {len(counts)}, values {len(values)}, index {len(levels)}, "
            f"rates {len(rates)}, deflated {len(real_levels)}). A cube that "
            f"filtered to nothing answers 200."
        )

    # The intersection, and only where BOTH sides carry a total to divide.
    paired = sorted(
        p
        for p in set(counts) & set(values)
        if counts[p].get("total") and values[p].get("total") is not None
    )
    if not paired:
        raise ValueError(
            "house market: the count and value cubes share no quarter carrying "
            "both a deal count and a value. They are published on different "
            "windows, so an empty intersection means one of them was filtered "
            "to nothing rather than that the market stopped."
        )

    avg_deal: dict[str, dict[str, float]] = {}
    for period in paired:
        row: dict[str, float] = {}
        for field in ("total", "new", "existing"):
            n = counts[period].get(field)
            v = values[period].get(field)
            if n and v is not None:
                # Two decimals rather than whole euro: this is an average, and
                # rounding it to the euro invites reading it as a price
                # somebody paid.
                row[field] = round(v / n, 2)
        if row:
            avg_deal[period] = row

    latest = paired[-1]
    latest_rate_period = max(rates)

    return {
        "schema_version": "1.2",
        "as_of": as_of.isoformat(),
        "source": "eurostat",
        "source_url": count.page_url,
        "notes": (
            "Bulgaria's residential property market as Eurostat publish it, "
            "quarterly: how many dwellings households bought, what they paid, "
            "and the official house price index with Eurostat's own annual rate "
            "of change, in the money of the day AND deflated. Scope is "
            "dwellings bought by households AT MARKET PRICES — flats and "
            "houses, VAT included on new builds, notary and agency fees "
            "excluded, the land component of the dwelling included. Standalone "
            "land, garages, shops and offices are outside it, as are gifts, "
            "inheritances, court-executor sales, sales to a sitting tenant at a "
            "discount, sales between family members and self-build. НСИ also "
            "remove «сделки на държавата и общините» without saying which side "
            "of the deal that is, and Eurostat scope the universe regardless of "
            "the sector a dwelling was bought FROM, so what that line excludes "
            "is not settled here. "
            "MODIFICATION NOTICE, per Eurostat's reuse conditions: every figure "
            "under deals, value, price_index, annual_rate_pct, "
            "price_index_real, price_index_eu, price_index_real_eu, "
            "building_permits and construction_cost is Eurostat's own, "
            "unmodified, at the unit each block names; the two EU blocks are "
            "selected from the first quarter of the base year on. "
            "`avg_deal_eur` is "
            "OURS — the value cube divided by the count cube, quarter by "
            "quarter and purchase type by purchase type, published only for the "
            "quarters both cubes carry. Eurostat is not responsible for that "
            "division or for any conclusion drawn from it."
        ),
        "payload_name": "house_market",
        "ref_period": latest,
        "deals": {
            "_role": "COUNT: dwellings sold, as published",
            "dataset": count.dataset,
            "source_url": count.page_url,
            "api_url": count.api_url,
            "unit": "count",
            "series_by_period": {p: counts[p] for p in sorted(counts)},
        },
        "value": {
            "_role": "VALUE: what households paid for them, as published",
            "dataset": value.dataset,
            "source_url": value.page_url,
            "api_url": value.api_url,
            "unit": HOUSE_SALES_VALUE_UNIT.lower(),
            "series_by_period": {p: values[p] for p in sorted(values)},
        },
        "price_index": {
            "_role": "INDEX + RATE: the official house price index, as published",
            "dataset": index.dataset,
            "source_url": index.page_url,
            "api_url": index.api_url,
            "unit": f"index_{HOUSE_PRICE_INDEX_BASE_YEAR}=100",
            "base_year": HOUSE_PRICE_INDEX_BASE_YEAR,
            "series_by_period": {p: levels[p] for p in sorted(levels)},
            # Eurostat's published rate, never computed from the index above.
            # НСИ rebased to 2025=100 from the start of 2026 and warn that a
            # rate recomputed across the two bases can differ in the last
            # decimal — which is the decimal the cross-publisher gate compares.
            "annual_rate_pct": {p: rates[p] for p in sorted(rates)},
            "rate_ref_period": latest_rate_period,
            # Eurostat's own flags, on the level series a chart draws.
            "status_by_period": {p: level_flags[p] for p in sorted(level_flags)},
        },
        "price_index_real": {
            "_role": "INDEX: the SAME index deflated, as published",
            "dataset": real_index.dataset,
            "source_url": real_index.page_url,
            "api_url": real_index.api_url,
            "unit": f"index_{HOUSE_PRICE_INDEX_BASE_YEAR}=100_deflated",
            "base_year": HOUSE_PRICE_INDEX_BASE_YEAR,
            # No purchase split, because Eurostat publish none: `tipsho30` has
            # no `purchase` dimension and a page implying one would be inventing
            # a series.
            "series_by_period": {p: real_levels[p] for p in sorted(real_levels)},
            "status_by_period": {p: real_flags[p] for p in sorted(real_flags)},
            "note": (
                "The house price index divided by the national accounts "
                "deflator for private final consumption, as Eurostat publish "
                f"it. Same {HOUSE_PRICE_INDEX_BASE_YEAR} base and same quarters "
                "as the nominal index above, so the two are read on one axis. Nothing here is "
                "computed by us: this is their deflated series, not their "
                "nominal one with our arithmetic on it."
            ),
        },
        **build_house_price_eu_blocks(eu),
        **build_construction_blocks(construction),
        "avg_deal_eur": {
            "_role": "DERIVED BY US: value ÷ count, per quarter and purchase type",
            "derived_from": [value.dataset, count.dataset],
            # The two queries a sceptic runs to reproduce every figure here.
            # Naming the datasets alone would leave them to guess the filters,
            # and a different filter is how two people get two answers from one
            # dataset and both believe the other is lying.
            "derived_from_api_urls": [value.api_url, count.api_url],
            "unit": "eur",
            "series_by_period": avg_deal,
            "latest": avg_deal.get(latest, {}),
            "method": (
                "Eurostat's published quarterly transaction value divided by "
                "Eurostat's published quarterly transaction count, for the "
                "quarters both cubes carry. Not a price per square metre and "
                "not a median: it is the mean amount paid for a dwelling, and a "
                "quarter's mix of flats and houses moves it. Eurostat publish "
                "neither this figure nor any per-city equivalent."
            ),
        },
        # «At the price paid» is the wording this scope was written from and it
        # is wider than either publisher. The test is a MARKET price:
        # `prc_hpi_inx_esms` §3.4 rules out «non-marketed dwelling prices …
        # self-build dwellings, dwellings purchased by sitting tenants at
        # discount prices, or dwellings transacted between family members», each
        # of which has a price that was actually paid.
        "disclaimer": (
            "Dwellings bought by HOUSEHOLDS, at market prices. This is not a "
            "count of all property sales: the property register records every "
            "sale deed, land, garages, shops and offices among them, so its "
            "count for the same quarter is higher. The two measure different "
            "things and neither is wrong."
        ),
    }


# The cube's own definition, from the `extension.description` of the response
# read 2026-12-20. It is the one place the denominator and the moving 100 are
# stated, and the page needs both before the number means anything.
PRICE_TO_INCOME_DEFINITION = (
    "The standardised house price-to-income ratio is defined as the ratio of "
    "the current price to income ratio relative to the long-term average "
    "price-to-income ratio, calculated over the period 2000 to the most recent "
    "data available. If the ratio equals 100, it means the current "
    "price-to-income ratio is equal to its long term average. House prices are "
    "provided by Eurostat, and income is calculated as adjusted household gross "
    "disposable income (B7G) per head of population based on Eurostat data."
)


def build_price_to_income_block(cube: CubeFetch) -> dict:
    """`tipsho60` for every member, and Bulgaria's own series on the fixed base.

    Each country is measured against its own history, so the cross-section
    says how far each is from its own average and never which is cheaper. The
    2025-based index rides along for Bulgaria only: it is the same series
    without the 100 that moves each edition.
    """
    ratio, ratio_flags = _series_by_geo(
        [r for r in cube.rows if r.get("unit") == PRICE_TO_INCOME_UNIT]
    )
    index, index_flags = _series_by_geo(
        [r for r in cube.rows if r.get("unit") == PRICE_TO_INCOME_INDEX_UNIT]
    )
    if "BG" not in ratio or "BG" not in index:
        raise ValueError("price to income: tipsho60 came back without Bulgaria")
    return {
        "_role": (
            "AFFORDABILITY: house prices over income per head, each country "
            "against its own average since 2000"
        ),
        "dataset": cube.dataset,
        "source_url": cube.page_url,
        "api_url": cube.api_url,
        "unit": "ratio_to_long_term_average=100",
        "ref_period": max(ratio["BG"]),
        "series_by_geo": ratio,
        "status_by_geo": ratio_flags,
        "index_bg": {
            "unit": f"index_{PRICE_TO_INCOME_BASE_YEAR}=100",
            "base_year": PRICE_TO_INCOME_BASE_YEAR,
            "series_by_period": index["BG"],
            "status_by_period": index_flags.get("BG", {}),
        },
        "note": PRICE_TO_INCOME_DEFINITION,
    }


# Eurostat's own words for both, read 2026-12-20: the overcrowding rate from
# the Statistics Explained glossary (oldid 523317), and who counts as living in
# the parental household from «Young people - housing conditions» (oldid
# 720188). The second is why the share is not "lives under the same roof".
OVERCROWDING_DEFINITION = (
    "The overcrowding rate is defined as the percentage of the population "
    "living in an overcrowded household. A person is considered as living in "
    "an overcrowded household if the household does not have at its disposal "
    "a minimum number of rooms equal to: one room for the household; one room "
    "per couple in the household; one room for each single person aged 18 or "
    "more; one room per pair of single people of the same gender between 12 "
    "and 17 years of age; one room for each single person between 12 and 17 "
    "years of age and not included in the previous category; one room per "
    "pair of children under 12 years of age."
)
WITH_PARENTS_DEFINITION = (
    "In the survey, a person is counted as part of the parental household if "
    "they are living with their parents; working away from the family home "
    "during the week but usually returning at weekends; a primary or secondary "
    "school pupil living away from the family home during the school term; "
    "living away from the family home for an extended period for work reasons, "
    "but significantly contributing to the household income and not usually "
    "residents in another private household; a higher education student "
    "living away from the family home while at college or university, but "
    "benefiting from the household income and not usually resident in another "
    "private household."
)


def _eu_share_block(cube: CubeFetch, dim: str, slices: tuple[str, ...]) -> dict:
    """A share for every member at the headline slice, and Bulgaria's two halves.

    The halves ride along for Bulgaria only, so the gate can hold the headline
    between them; the other countries came out of the same request.
    """
    headline, *halves = slices
    series, flags = _series_by_geo([r for r in cube.rows if r.get(dim) == headline])
    if "BG" not in series:
        raise ValueError(f"{cube.dataset}: no Bulgarian series at {dim}={headline}")
    bg_rows = [r for r in cube.rows if r.get("geo") == "BG"]
    read = {code: _series_by_geo([r for r in bg_rows if r.get(dim) == code]) for code in halves}
    return {
        "dataset": cube.dataset,
        "source_url": cube.page_url,
        "api_url": cube.api_url,
        "unit": "percent_of_population",
        "ref_period": max(series["BG"]),
        "series_by_geo": series,
        "status_by_geo": flags,
        "halves_dimension": dim,
        "bg_halves": {code: points.get("BG", {}) for code, (points, _) in read.items()},
        "bg_halves_status": {code: marks.get("BG", {}) for code, (_, marks) in read.items()},
    }


def build_housing_conditions_blocks(conditions: HousingConditionsEu) -> dict[str, dict]:
    """Overcrowding and young adults in the parental household, every member."""
    return {
        "overcrowding": {
            "_role": "CROWDING: share of people in a dwelling with fewer rooms than Eurostat's minimum",
            **_eu_share_block(conditions.overcrowding, "rskpovth", OVERCROWDING_SLICES),
            "note": OVERCROWDING_DEFINITION,
        },
        "with_parents": {
            "_role": "LEAVING HOME: share of 25-34-year-olds counted in their parents' household",
            **_eu_share_block(conditions.with_parents, "sex", WITH_PARENTS_SLICES),
            "note": WITH_PARENTS_DEFINITION,
        },
    }


# The age groups published; `UNK` is the fourth piece of `TOTAL` and is
# refused unless empty, so these three always add up to it.
POPULATION_PUBLISHED_AGES = tuple(a for a in POPULATION_AGES if a != "UNK")


def build_population_block(cube: CubeFetch, first: CubeFetch) -> dict:
    """Residents on 1 January for Bulgaria and each област, by broad age group.

    Keyed by `regions.py`'s own code, the one `region_salary.json` and
    `city_price.json` use, so a page joins the three without a table of its
    own. People of unknown age would be a fourth group nobody draws; Bulgaria
    has reported none in any year, and a year that has some stops the run.

    `first_estimate` is the country's total for the years `first` has and
    `cube` does not yet, and null while there is none. Only those years: the
    two cubes are re-loaded on different nights, so a year in both would be two
    answers to one question for as long as one of them is behind.
    """
    unknown = [r for r in cube.rows if r.get("age") == "UNK" and r.get("value")]
    if unknown:
        where = ", ".join(sorted({f"{r['geo']} {r['time']}" for r in unknown}))
        raise ValueError(f"{cube.dataset}: people of unknown age in {where}")
    region_of = {nuts: code for code, (nuts, _) in NUTS3_BY_REGION.items()}
    series: dict[str, dict[str, dict[str, int]]] = {}
    status: dict[str, dict[str, dict[str, str]]] = {}
    for r in cube.rows:
        if r.get("age") not in POPULATION_PUBLISHED_AGES or r.get("value") is None:
            continue
        key = "BG" if r["geo"] == "BG" else region_of[r["geo"]]
        series.setdefault(key, {}).setdefault(r["age"], {})[str(r["time"])] = int(r["value"])
        if r.get("status"):
            status.setdefault(key, {}).setdefault(r["age"], {})[str(r["time"])] = r["status"]

    def ordered(by_age: dict[str, dict]) -> dict[str, dict]:
        return {
            a: dict(sorted(by_age[a].items())) for a in POPULATION_PUBLISHED_AGES if a in by_age
        }

    national = series.pop("BG", {})
    ref_period = max(national.get("TOTAL", {}), default="")
    ahead = sorted(
        (r for r in first.rows if str(r["time"]) > ref_period and r.get("value") is not None),
        key=lambda r: str(r["time"]),
    )
    return {
        "_role": "PEOPLE: residents of Bulgaria and of each област on 1 January, by broad age",
        "dataset": cube.dataset,
        "source_url": cube.page_url,
        "api_url": cube.api_url,
        "unit": "persons",
        "ref_period": ref_period or None,
        "ages": list(POPULATION_PUBLISHED_AGES),
        "national": ordered(national),
        "national_status": status.pop("BG", {}),
        "series_by_region": {
            code: ordered(series[code]) for code in NUTS3_BY_REGION if code in series
        },
        "status_by_region": status,
        "nuts3_by_region": {code: nuts for code, (nuts, _) in NUTS3_BY_REGION.items()},
        "first_estimate": {
            "dataset": first.dataset,
            "source_url": first.page_url,
            "api_url": first.api_url,
            "ref_period": str(ahead[-1]["time"]),
            "series_by_period": {str(r["time"]): int(r["value"]) for r in ahead},
            "status_by_period": {str(r["time"]): r["status"] for r in ahead if r.get("status")},
        }
        if ahead
        else None,
        "note": (
            "Usually resident population on 1 January of the year each figure is "
            "keyed by, as Eurostat publish it for Bulgaria and its 28 NUTS 3 "
            "regions, which are the области. The three age groups add up to the "
            "total, and the regions to the country."
        ),
    }


def build_house_market_structure_payload(
    structure: dict[str, CubeFetch],
    as_of: date,
    *,
    price_to_income: CubeFetch,
    conditions: HousingConditionsEu,
    population: CubeFetch,
    first_population: CubeFetch,
) -> dict:
    """Shape the eight Eurostat structure cubes into `house_market_structure.json`.

    Who owns, who owes, how many homes stood empty at the census, how crowded
    they are, who has not left home, how many people each област has, and
    whether any of it is expensive against what people earn. None of these is
    quarterly and none is a transaction, which is why they are a second file
    rather than more keys on the first: they move on four different clocks, and a payload
    whose freshness row has to describe an annual survey and a 2021 census at
    once can date neither honestly.

    Nothing here is derived. The unoccupied SHARE a reader sees is computed in
    their browser from the two counts published below, for the same reason
    every other cross-figure comparison is: this file stays a set of cells
    Eurostat published.
    """
    tenure_cube = structure[TENURE_DATASET]
    census_cube = structure[CENSUS_DWELLINGS_DATASET]
    burden_cube = structure[HOUSING_OVERBURDEN_DATASET]
    tenure_rows, census_rows = tenure_cube.rows, census_cube.rows
    burden_rows = burden_cube.rows

    def latest_of(rows: list[dict]) -> str:
        periods = [str(r["time"]) for r in rows if r.get("time") is not None]
        if not periods:
            raise ValueError("housing structure: a cube came back with no period")
        return max(periods)

    tenure_period = latest_of(tenure_rows)
    tenure = {
        str(r["tenure"]): float(r["value"])
        for r in tenure_rows
        if str(r.get("time")) == tenure_period and r.get("value") is not None
    }
    for code in TENURE_REQUIRED:
        if code not in tenure:
            raise ValueError(
                f"housing structure: tenure cube is missing {code!r} at "
                f"{tenure_period}. The seven codes are one split of one "
                f"population and a missing one means the slice moved."
            )

    census_period = latest_of(census_rows)
    census = {
        str(r["housing"]): float(r["value"])
        for r in census_rows
        if str(r.get("time")) == census_period and r.get("value") is not None
    }
    for code in ("DW", "DW_OC", "DW_NOC"):
        if code not in census:
            raise ValueError(f"housing structure: census cube is missing {code!r}")

    burden = _rows_to_period_map(burden_rows)
    burden_period = max(burden)

    return {
        "schema_version": "1.3",
        "as_of": as_of.isoformat(),
        "source": "eurostat",
        "source_url": tenure_cube.page_url,
        "notes": (
            "The structure of Bulgarian housing, from eight Eurostat cubes on "
            "four different clocks: tenure, housing-cost overburden, "
            "overcrowding and young adults in the parental household are "
            "annual EU-SILC, the dwelling counts are a census snapshot, the "
            "price-to-income ratio is annual national accounts against the "
            "house price index, and the population of each област is counted "
            "on 1 January, the country's a year further where Eurostat have a "
            "first estimate. Overcrowding, the parental household and the "
            "price-to-income ratio are for every EU member, the first two from "
            "2015. Every figure is Eurostat's own, unmodified. Nothing here is "
            "derived — the unoccupied share and any comparison between these "
            "figures is computed in the reader's browser from the counts below."
        ),
        "payload_name": "house_market_structure",
        "ref_period": tenure_period,
        "tenure": {
            "_role": "TENURE: how the population lives, % of people",
            "dataset": tenure_cube.dataset,
            "source_url": tenure_cube.page_url,
            "api_url": tenure_cube.api_url,
            "unit": "percent_of_population",
            "ref_period": tenure_period,
            "total_pct": tenure["TOTAL"],
            "owner_pct": tenure["OWN"],
            # The figure that explains the rest of the page. An owner-occupied
            # country where almost nobody is leveraged is one where price is set
            # at the margin by a very small number of borrowers.
            "owner_with_mortgage_pct": tenure["OWN_L"],
            "owner_no_mortgage_pct": tenure.get("OWN_NL"),
            "rent_pct": tenure["RENT"],
            "rent_market_price_pct": tenure["RENT_MKT"],
            "rent_reduced_or_free_pct": tenure.get("RENT_FR"),
        },
        "census_dwellings": {
            "_role": "STOCK: conventional dwellings by occupancy, at the census",
            "dataset": census_cube.dataset,
            "source_url": census_cube.page_url,
            "api_url": census_cube.api_url,
            "unit": "count",
            "ref_period": census_period,
            "total": census["DW"],
            "occupied": census["DW_OC"],
            "unoccupied": census["DW_NOC"],
        },
        "housing_cost_overburden": {
            # Both halves of that sentence are the indicator's, and both were
            # loose here. The 40% is of DISPOSABLE income net of housing
            # allowances, and an owner's mortgage INTEREST is what counts
            # towards it — never the capital they are repaying, which is what
            # a reader of this file would otherwise assume from "spending on
            # housing" (`docs/sources/eurostat.md` §"The structure cubes").
            "_role": (
                "BURDEN: share of people in households paying over 40% of "
                "disposable income for housing, an owner's mortgage interest "
                "counting but never the capital"
            ),
            "dataset": burden_cube.dataset,
            "source_url": burden_cube.page_url,
            "api_url": burden_cube.api_url,
            "unit": "percent_of_population",
            "ref_period": burden_period,
            "value_pct": burden[burden_period],
            "series_by_period": burden,
        },
        "price_to_income": build_price_to_income_block(price_to_income),
        **build_housing_conditions_blocks(conditions),
        "population": build_population_block(population, first_population),
        # **'Unoccupied' is a usual-residence test, not a presence test**, and
        # writing it as census night states the one reading Eurostat's census
        # metadata names to rule out: «conventional dwellings with persons
        # present but not included in the census» are unoccupied too. So a flat
        # with somebody asleep in it can sit in this count, and «genuinely
        # empty» is not a share of it anybody has measured.
        "disclaimer": (
            "EU-SILC is a sample survey of private households, so tenure and "
            "overburden carry sampling error and exclude people not living in "
            "private households. The dwelling counts are a census snapshot — the "
            "census block names its own year and no newer count exists; "
            "'unoccupied' there means the dwelling was nobody's usual residence "
            "at the census rather than that nobody was in it, so second homes, "
            "holiday properties and the homes of people counted elsewhere are "
            "all inside the figure."
        ),
    }


def build_nsi_housing_payload(workbooks: dict[str, dict], permits: dict, as_of: date) -> dict:
    """Shape НСИ's housing workbooks into `nsi_housing.json`.

    **Every figure here is a cell НСИ published, selected and never computed.**
    §2.1.1 of their licence forbids distributing производни и сборни
    произведения, so a percentage this pipeline calculated rather than read
    would be a licence breach that looks exactly like a correct number — the
    same reason `sector_salary.json` carries no gap, ratio or rank
    (`docs/legal.md` §НСИ). The one arithmetic step is rounding the workbook's
    stored float to the one decimal НСИ print, which is reading the cell as
    published rather than deriving from it.

    It is its own payload rather than more keys on `house_market.json` for the
    same licence reason: one publisher per published artefact, so a file mixing
    НСИ's cells with Eurostat's would be a сборно произведение however carefully
    it were captioned. The two meet in the reader's browser, never on disk.

    The city rows carry a percentage and no level, and that is the upstream
    rather than a choice: every НСИ city series is an index or a change, and
    their own лв./кв.м survey ended in 2014. So `/market/` compares change
    against change and says out loud that no publisher gives a transaction price
    per square metre for a Bulgarian city.

    **The country's sales carry a percentage and no level either**, and Eurostat
    have the level of every quarter but the newest. The page puts the two
    together in the reader's tab (`mirror.js#carriedForward`), never here.
    """
    by_code = {r.code: r for r in REGIONS}

    def block(stem: str, geography_keyed: bool) -> dict:
        wb = workbooks[stem]
        data = wb["data"]
        out: dict[str, Any] = {
            "dataset": f"{stem}.xlsx",
            "source_url": wb["url"],
            "sheet": wb["sheet"],
            "unit": "percent_change_on_same_quarter_a_year_earlier",
            "note": (
                "НСИ's own published change on the same quarter of the previous "
                "year, selected from the workbook named above and not computed "
                "here. The workbook stores the float their subtraction produced, "
                "so a cell printed as -19.2 is held as -19.200000000000003; the "
                "published value is theirs at the precision they print it."
            ),
        }
        if not geography_keyed:
            series = data[""]
            latest = max(series["total"])
            out["ref_period"] = latest
            out["series_by_period"] = {
                p: {f: series[f][p] for f in ("total", "new", "existing") if p in series.get(f, {})}
                for p in sorted(series["total"])
            }
            out["value_pct"] = out["series_by_period"][latest]
            return out

        cities = []
        for bg_name, code in HOUSING_CITIES.items():
            series = data.get(bg_name)
            if series is None:
                raise ValueError(
                    f"{stem}: НСИ's workbook carries no rows for {bg_name!r}. The "
                    f"cities are named in the file's own footnote and a "
                    f"missing one means the label changed or a footnote marker "
                    f"is no longer being stripped."
                )
            region = by_code[code]
            latest = max(series["total"])
            cities.append(
                {
                    "code": code,
                    "name_bg": region.city_bg,
                    "name_en": region.city_en,
                    "ref_period": latest,
                    "value_pct": series["total"],
                    "series_by_period": {p: series["total"][p] for p in sorted(series["total"])},
                }
            )
        out["cities"] = cities
        out["ref_period"] = max(c["ref_period"] for c in cities)
        # Each city's headline is its own latest cell, so a city НСИ has not yet
        # published for this quarter is dated by the quarter it HAS, rather than
        # being shown under a heading naming a quarter it is missing from.
        for city in cities:
            city["value_pct"] = city["series_by_period"][city["ref_period"]]
        return out

    national = block("HPI_1.3", geography_keyed=False)
    permitted = permits["data"]
    newest = max(permitted)
    return {
        "schema_version": "1.0",
        "as_of": as_of.isoformat(),
        "source": "nsi",
        "source_url": workbooks["HPI_1.3"]["url"],
        "notes": (
            "НСИ's housing price and sales statistics, as published. For the "
            "country, the change on the same quarter a year earlier in the house "
            "price index, in the number of sales and in what was paid for them; "
            "for each city НСИ name, listed below, the change in prices and in "
            "the NUMBER of sales; and the dwellings given a building permit each "
            "quarter, a count dated by its own ref_period. "
            "Nothing in this file is computed by us — no gap, no ratio, no rank, "
            "and no level: every НСИ city series is an index or a percentage, "
            "and their лв./кв.м survey ran to 2014-Q2 and was discontinued, so "
            "no transaction price per square metre exists for any Bulgarian "
            "city from any publisher."
        ),
        "payload_name": "nsi_housing",
        "ref_period": national["ref_period"],
        "national_price_index_yoy": national,
        "national_deals_yoy": block("HSI_2.3.2", geography_keyed=False),
        "national_value_yoy": block("HSI_2.1.2", geography_keyed=False),
        "city_price_index_yoy": block("HPI_2.6", geography_keyed=True),
        "city_deals_yoy": block("HSI_2.4.5", geography_keyed=True),
        "building_permits": {
            "dataset": f"{permits['stem']}.xlsx",
            "source_url": permits["url"],
            "sheet": permits["sheet"],
            "unit": "dwellings",
            "note": (
                "Dwellings in new residential buildings given a building permit in "
                "the quarter, for the whole country, as НСИ print them. НСИ "
                "count every permit and call the figures final. No year's sum is "
                "here: that would be a figure НСИ did not publish."
            ),
            "ref_period": newest,
            # НСИ put the file up a few days before they announce it.
            "released_on": min(permits["released"], as_of).isoformat(),
            "value": permitted[newest],
            "series_by_period": dict(sorted(permitted.items())),
        },
        "disclaimer": (
            "Transaction prices for dwellings bought by households, and the "
            "number of those transactions. A percentage change, never a level: "
            "these say how much prices and volumes moved, not what anything "
            "costs. The one count here is of building permits, which are plans "
            "and not homes built. The asking prices per square metre elsewhere on this site "
            "are имот.bg's listings and a different measurement."
        ),
    }


# ---------------------------------------------------------------------------
# Bulgaria among the 27
# ---------------------------------------------------------------------------

# What each figure is, in Eurostat's own words where they give them: the
# dataflow descriptions of prc_hicp_minr, tec00120, earn_nt_net and tec00114,
# `earn_minw_esms` §3.1, §3.4 and §3.7, and `une_rt_m_esms` §3.4, read
# 2026-12-20. The unit is ours, so a reader of the file knows what a value is
# without opening the cube.
EU_COMPARE_SHAPE: dict[str, dict[str, str]] = {
    "inflation": {
        "unit": "percent_annual_rate",
        "frequency": "monthly",
        "note": (
            "All-items HICP, the annual rate of change: the percentage change in "
            "a reference month compared to the same month of the previous year "
            "(also called annual inflation)."
        ),
    },
    "price_level": {
        "unit": "index_EU27_2020=100",
        "frequency": "annual",
        "note": (
            "The price levels for household final consumption expenditure based "
            "on purchasing power parities (PPPs), expressed as an index where the "
            "EU-27 average is set at 100. If the index for a country is higher/ "
            "lower than 100, the country concerned is relatively expensive/cheap "
            "as compared with the EU average."
        ),
    },
    "net_earnings": {
        "unit": "EUR_per_year",
        "frequency": "annual",
        "note": (
            "Annual net earnings of a single person without children earning "
            "100% of the average earning: gross pay less income tax and the "
            "worker's social security contributions, plus family allowances when "
            "relevant. A model worker on the average wage as Eurostat define it "
            "for comparing countries, not a national average of what people take home."
        ),
    },
    "minimum_wage": {
        "unit": "EUR_per_month",
        "frequency": "half-yearly",
        "note": (
            "National monthly minimum wages, at 1 January (S1) and 1 July (S2), in "
            "euro and in purchasing power standards. Where a minimum wage is paid "
            "for more than 12 months a year it is adjusted to twelve (monthly rate x "
            "14 / 12). There is no national minimum wage in Denmark, Italy, Austria, "
            "Finland and Sweden, where minimum wages are set by sectoral collective "
            "agreements, and Eurostat calculate no EU aggregate."
        ),
    },
    "unemployment": {
        "unit": "percent_of_labour_force",
        "frequency": "monthly",
        "note": (
            "Monthly unemployment rate, seasonally adjusted, 15-74, both sexes, "
            "percentage of the labour force. ILO definition: not employed in the "
            "reference week, actively looking for the past four weeks, and "
            "available to start within two."
        ),
    },
    "gdp_per_head": {
        "unit": "index_EU27_2020=100",
        "frequency": "annual",
        "note": (
            "The volume index of GDP per capita in purchasing power standards "
            "(PPS), expressed in relation to the European Union average set to "
            "equal 100. GDP includes certain components and transactions that are "
            "arguably less relevant to measuring a household's current material "
            "well-being. Data are primarily intended for cross-country comparisons "
            "rather than for comparisons over time."
        ),
    },
}


def _eu_compare_block(indicator: EuIndicator, fetch: CubeFetch) -> dict:
    """One figure for every member at one period, the EU's beside it, as published.

    A member with no figure at the period is listed in `missing` and has no
    entry in `values`, never a zero. The minimum wage also carries its PPS
    column, and the members without one are named apart from the missing.
    """
    periods = {str(r["time"]) for r in fetch.rows}
    if len(periods) != 1:
        raise ValueError(f"{fetch.dataset}: one period expected, got {sorted(periods)}")
    period = periods.pop()
    second = "currency" if indicator.key == "minimum_wage" else None

    def column(code: str | None) -> tuple[dict[str, float], dict[str, str]]:
        rows = [r for r in fetch.rows if second is None or r.get(second) == code]
        values = {str(r["geo"]): float(r["value"]) for r in rows if r.get("value") is not None}
        flags = {str(r["geo"]): str(r["status"]) for r in rows if r.get("status")}
        return values, flags

    values, flags = column("EUR" if second else None)
    members = {g: values[g] for g in EU_MEMBER_STATES if g in values}
    excused = dict(indicator.not_applicable)
    block: dict[str, Any] = {
        "_role": f"EU COMPARISON: {indicator.key.replace('_', ' ')}, every member at one period",
        "dataset": fetch.dataset,
        "source_url": fetch.page_url,
        "api_url": fetch.api_url,
        "unit": EU_COMPARE_SHAPE[indicator.key]["unit"],
        "frequency": EU_COMPARE_SHAPE[indicator.key]["frequency"],
        "ref_period": period,
        "eu": values.get(EU_COMPARE_AGGREGATE) if indicator.aggregate else None,
        "eu_status": flags.get(EU_COMPARE_AGGREGATE) if indicator.aggregate else None,
        "values": dict(sorted(members.items())),
        "status": {g: flags[g] for g in sorted(flags) if g in members},
        "missing": [g for g in EU_MEMBER_STATES if g not in members and g not in excused],
    }
    if second:
        pps, pps_flags = column("PPS")
        block["values_pps"] = {g: pps[g] for g in sorted(pps) if g in EU_MEMBER_STATES}
        block["status_pps"] = {g: pps_flags[g] for g in sorted(pps_flags) if g in pps}
        block["unit_pps"] = "PPS_per_month"
    if excused:
        block["not_applicable"] = dict(sorted(excused.items()))
    block["note"] = EU_COMPARE_SHAPE[indicator.key]["note"]
    return block


def _pay_history_block(history: list[CubeFetch]) -> dict:
    """Bulgaria's average gross pay by year, each span under the cube it is from.

    A span keeps its own link and its own words for whose pay it averages, so
    the two are never printed as one series Eurostat publish.
    """
    return {
        "_role": "BULGARIA THROUGH THE YEARS: average gross pay, euro a year",
        "unit": "EUR_per_year",
        "spans": [
            {
                "dataset": fetch.dataset,
                "source_url": fetch.page_url,
                "api_url": fetch.api_url,
                "who": span.who,
                "by_year": {
                    str(r["time"]): float(r["value"])
                    for r in sorted(fetch.rows, key=lambda r: str(r["time"]))
                    if r.get("value") is not None
                },
            }
            for span, fetch in zip(PAY_HISTORY, history, strict=True)
        ],
    }


def build_eu_compare_payload(
    fetches: dict[str, CubeFetch], history: list[CubeFetch], as_of: date
) -> dict:
    """Shape the six cross-sections into `eu_compare.json`.

    Nothing is computed. Every value is the cell Eurostat published at the
    block's own period, and a rank, a gap or a share of the EU's figure is the
    reader's browser's arithmetic. The envelope is dated by the newest block,
    which is the monthly inflation rate; the others name their own periods.

    `pay_history` is the one block that is Bulgaria alone, through the years
    `sector_salary.json` does not reach.
    """
    blocks = {ind.key: _eu_compare_block(ind, fetches[ind.key]) for ind in EU_COMPARE}
    first = blocks[EU_COMPARE[0].key]
    return {
        "schema_version": "1.1",
        "as_of": as_of.isoformat(),
        "source": "eurostat",
        "source_url": first["source_url"],
        "notes": (
            "Bulgaria against every EU member on six figures, each read from its "
            "own Eurostat cube at the newest period that carries both Bulgaria and "
            "the EU aggregate (Bulgaria alone for the minimum wage, which has no "
            "EU figure). The EU figure is Eurostat's own EU27_2020 aggregate, "
            "never an average of the members. Every value is the published cell, "
            "unmodified; a member with no figure at its block's period is listed "
            "under `missing`. Ranks and any comparison between figures are "
            "computed in the reader's browser. `pay_history` is Bulgaria's average "
            "gross pay by year from two more cubes, each span as published."
        ),
        "payload_name": "eu_compare",
        "ref_period": first["ref_period"],
        "aggregate": EU_COMPARE_AGGREGATE,
        "members": list(EU_MEMBER_STATES),
        **blocks,
        "pay_history": _pay_history_block(history),
    }
