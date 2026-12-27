"""НСИ's housing workbooks — the parser, and the four traps that fail silently.

Against the real workbooks, committed. Every one of the traps below produces a
**plausible number for the wrong thing** rather than an error, which is why they
are tested individually rather than covered by "the payload came out non-empty":

- a year header carrying НСИ's footnote markers glued to the numeral drops the
  newest quarter and reports the one before it as the latest;
- a quarter numeral carrying them does the same to one column;
- a city label carrying one fails the join for that city alone;
- the workbook stores the float НСИ's own subtraction produced, so a cell
  printed as -19.2 reaches the page as -19.200000000000003.

The figures asserted are read from the fixture rather than written down, except
where a literal IS the point — the trap tests name the quarter and the city
because "the newest quarter parses" is the whole claim.
"""

from __future__ import annotations

import io
from datetime import date
from pathlib import Path

import httpx
import openpyxl
import pytest
import respx

from vyarno_pipeline.sources import nsi
from vyarno_pipeline.sources.nsi import (
    HOUSING_CITIES,
    HOUSING_WORKBOOKS,
    HOUSING_YOY_SHEET,
    _housing_quarter,
    _housing_year,
    _parse_housing_sheet,
    _strip_footnote,
    fetch_permits_workbook,
    parse_permits_sheet,
    year_on_year_sheet,
)
from vyarno_pipeline.transform import build_nsi_housing_payload
from vyarno_pipeline.validate import (
    ValidationError,
    validate_hpi_across_publishers,
    validate_nsi_housing,
    validate_permits_across_publishers,
    validate_sales_across_publishers,
)

FIXTURES = Path(__file__).parent / "fixtures"

WORKBOOKS = {
    stem: (f"nsi_{stem}.xlsx", spec["cities"], spec["role"])
    for stem, spec in HOUSING_WORKBOOKS.items()
}
PERMITS = "nsi_Construction_1_2.xlsx"


def _sheet(name: str):
    wb = openpyxl.load_workbook(io.BytesIO((FIXTURES / name).read_bytes()), data_only=True)
    return wb[wb.sheetnames[0]]


def _parsed(stem: str):
    name, has_geography, _ = WORKBOOKS[stem]
    return _parse_housing_sheet(_sheet(name), has_geography)


@pytest.fixture
def workbooks() -> dict:
    return {
        stem: {
            "stem": stem,
            "url": f"https://www.nsi.bg/sites/default/files/files/data/timeseries/{stem}.xlsx",
            "role": role,
            "sheet": "sheet",
            "data": _parsed(stem),
        }
        for stem, (_, _, role) in WORKBOOKS.items()
    }


@pytest.fixture
def permits() -> dict:
    return {
        "stem": "Construction_1_2",
        "url": "https://www.nsi.bg/sites/default/files/files/data/timeseries/Construction_1_2.xlsx",
        "role": "permits",
        "sheet": "2024-2026",
        "data": parse_permits_sheet(_permits_book()["2024-2026"]),
        "released": date(2026, 11, 3),
    }


def _permits_book():
    return openpyxl.load_workbook(io.BytesIO((FIXTURES / PERMITS).read_bytes()), data_only=True)


# --- the four traps --------------------------------------------------------


@pytest.mark.parametrize(
    ("cell", "expected"),
    [
        ("2015", 2015),
        # НСИ glue their footnote markers straight onto the year. Both forms are
        # in the committed workbooks: `20263,5` carries two markers with no
        # separator, `2026 3` one after a space, `2023 ` a trailing space alone.
        ("20263,5", 2026),
        ("2026 3", 2026),
        ("2023 ", 2023),
        (None, None),
        ("Градове", None),
    ],
)
def test_a_year_header_parses_through_its_footnote_markers(cell, expected):
    """`str(y).isdigit()` returns False for `20263,5`, and that is the whole bug.

    The column is skipped, the quarter before it becomes the latest, and every
    figure on the page is a real НСИ number for a period three months stale.
    Nothing downstream can tell.
    """
    assert _housing_year(cell) == expected


@pytest.mark.parametrize(
    ("cell", "expected"),
    [
        # Cyrillic І (U+0406) for Q1 and Q2, Latin I/V for Q3 and Q4 — one
        # header row, two alphabets.
        ("І", 1),
        (" IІ", 2),
        (" IIІ", 3),
        (" IV", 4),
        # …and the same markers again, on the quarter this time.
        (" І6", 1),
        (" І 7", 1),
        (" І ", 1),
        (None, None),
    ],
)
def test_a_quarter_header_parses_through_alphabet_and_footnote(cell, expected):
    """The labour workbooks' `_roman_quarter` matches the numeral exactly.

    Reused as-is here it returns None for `І6` and the column is dropped without
    a word — which is the newest quarter, in the file whose newest quarter is
    the only one the page shows.
    """
    assert _housing_quarter(cell) == expected


def test_a_city_label_parses_through_its_footnote_digit():
    """«Варна 4» is Варна wearing НСИ's marker.

    One of the six carries it today and any of them may tomorrow, so the join
    strips rather than compares whole. Unstripped, the payload loses exactly one
    city and the other five look correct.
    """
    assert _strip_footnote("Варна 4") == "Варна"
    assert _strip_footnote("Стара Загора") == "Стара Загора"
    assert _strip_footnote(None) == ""
    # And the live workbook still needs it, or this guard is guarding a fixture.
    assert set(_parsed("HPI_2.6")) == set(HOUSING_CITIES)


def test_every_published_value_is_rounded_to_the_precision_nsi_print():
    """The workbook holds the float their own subtraction produced.

    `-19.200000000000003` for a cell printed `-19.2`. Publishing the artefact
    puts a figure on the page that appears on no НСИ table — which is both wrong
    and, under §2.1.1, a figure we produced rather than selected.
    """
    for stem in WORKBOOKS:
        for geography, fields in _parsed(stem).items():
            for field, series in fields.items():
                for period, value in series.items():
                    assert value == round(value, 1), (
                        f"{stem} {geography or 'national'} {field} {period} is "
                        f"{value!r}, which is not a figure НСИ print"
                    )
    # The docstring's own cell. Rounding to whole numbers passes the loop above.
    assert _parsed("HSI_2.4.5")["София"]["total"]["2026-Q1"] == -19.2


# --- the parse as a whole --------------------------------------------------


def test_the_newest_quarter_survives_the_parse():
    """The one assertion the four traps above all defeat, from the other side.

    Each of them drops a column or a row and leaves the rest correct, so the
    check that catches all four at once is that the last column carrying a
    number is the last column the parser produced.
    """
    for stem, (name, _has_geography, _) in WORKBOOKS.items():
        ws = _sheet(name)
        last_numeric_col = max(
            col
            for col in range(1, ws.max_column + 1)
            for row in range(6, ws.max_row + 1)
            if isinstance(ws.cell(row, col).value, (int, float))
        )
        year, quarter = None, _housing_quarter(ws.cell(5, last_numeric_col).value)
        for col in range(last_numeric_col, 0, -1):
            year = _housing_year(ws.cell(4, col).value)
            if year:
                break
        assert year and quarter, f"{stem}: the last populated column has no period"
        expected = f"{year}-Q{quarter}"
        parsed = _parsed(stem)
        for geography, fields in parsed.items():
            assert expected in fields["total"], (
                f"{stem} {geography or 'national'} is missing {expected}, the "
                f"last quarter the workbook actually carries"
            )


def test_the_six_cities_are_the_six_the_workbook_names():
    price, deals = _parsed("HPI_2.6"), _parsed("HSI_2.4.5")
    assert set(price) == set(HOUSING_CITIES)
    assert set(deals) == set(HOUSING_CITIES)


def test_a_sheet_with_no_recognisable_period_raises():
    """An empty parse must not become an empty payload.

    If НСИ move the header rows, every column falls out and the natural failure
    is a payload with no figures in it — which passes every gate over its
    CONTENTS, because there are none. Built rather than blanked out of a
    fixture: the real workbooks merge their header cells, and openpyxl refuses
    to write to a merged one.
    """
    blank = openpyxl.Workbook().active
    blank["A6"], blank["B6"] = "София", "H.1."
    blank["D6"] = 12.3
    with pytest.raises(ValueError, match="no quarter columns"):
        _parse_housing_sheet(blank, has_geography=True)


def test_a_year_header_that_does_not_parse_is_refused():
    """Its quarters would be filed under the year before, over that year's own."""
    ws = _sheet("nsi_HPI_2.6.xlsx")
    newest = max(c for c in range(1, ws.max_column + 1) if _housing_year(ws.cell(4, c).value))
    ws.cell(4, newest).value = f"г. {ws.cell(4, newest).value}"

    with pytest.raises(ValueError, match="year header"):
        _parse_housing_sheet(ws, has_geography=True)


def test_a_sheet_whose_row_codes_moved_raises():
    """The other half of the same failure: periods parse, no row matches.

    НСИ key each row by their own code — `H.1.` for the total price index,
    `N.1.` for the sales count — and a layout change that shifts the code column
    leaves a sheet full of numbers none of which the parser claims.
    """
    moved = openpyxl.Workbook().active
    moved["D4"], moved["D5"] = "2026", " І"
    moved["A6"], moved["B6"] = "София", "NOT.A.CODE"
    moved["D6"] = 12.3
    with pytest.raises(ValueError, match="row codes"):
        _parse_housing_sheet(moved, has_geography=True)


def _workbook_bytes(sheets: list[str], source: str = "nsi_HPI_2.6.xlsx") -> bytes:
    """The fixture's one sheet, copied under each name in `sheets`, in order.

    Every copy but the y/y one has its cells doubled, so a read of the wrong
    sheet shows up as wrong numbers rather than as the same ones.
    """
    wb = openpyxl.load_workbook(io.BytesIO((FIXTURES / source).read_bytes()))
    original = wb[wb.sheetnames[0]]
    original.title = "fixture"  # out of the way, or openpyxl renames the copy
    for name in sheets:
        copy = wb.copy_worksheet(original)
        copy.title = name
        if name.strip() != HOUSING_YOY_SHEET:
            for row in copy.iter_rows(min_row=6):
                for cell in row:
                    if isinstance(cell.value, (int, float)):
                        cell.value = cell.value * 2
    wb.remove(original)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


@respx.mock
def test_the_year_on_year_sheet_is_read_wherever_it_sits(monkeypatch):
    # A q/q sheet in front of the y/y one: read by index, its doubled figures
    # would be published as each city's change on a year earlier.
    url = "https://www.nsi.bg/sites/default/files/files/data/timeseries/HPI_2.6.xlsx"
    monkeypatch.setattr(nsi, "discover_housing_workbook", lambda *a, **k: url)
    body = _workbook_bytes(["предходно тримесечие=100", HOUSING_YOY_SHEET + " "])
    respx.get(url).mock(return_value=httpx.Response(200, content=body))
    got = nsi.fetch_housing_workbook("HPI_2.6")
    assert got["sheet"].strip() == HOUSING_YOY_SHEET
    assert got["data"] == _parsed("HPI_2.6")


@respx.mock
def test_a_workbook_without_the_year_on_year_sheet_is_refused(monkeypatch):
    # What a renumbered stem looks like: HPI_2.5's q/q sheet under HPI_2.6's name.
    url = "https://www.nsi.bg/sites/default/files/files/data/timeseries/HPI_2.6.xlsx"
    monkeypatch.setattr(nsi, "discover_housing_workbook", lambda *a, **k: url)
    respx.get(url).mock(
        return_value=httpx.Response(200, content=_workbook_bytes(["предходно тримесечие=100"]))
    )
    with pytest.raises(ValueError, match="expected exactly one named"):
        nsi.fetch_housing_workbook("HPI_2.6")


def test_every_committed_workbook_names_the_measure_it_carries():
    for stem, (name, _, _) in WORKBOOKS.items():
        wb = openpyxl.load_workbook(io.BytesIO((FIXTURES / name).read_bytes()), read_only=True)
        assert year_on_year_sheet(wb.sheetnames, stem).strip() == HOUSING_YOY_SHEET


# --- the payload and its gates ---------------------------------------------


def test_the_payload_publishes_only_cells_nsi_published(workbooks, permits):
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 12, 27))
    validate_nsi_housing(payload)
    for key in ("city_price_index_yoy", "city_deals_yoy"):
        for city in payload[key]["cities"]:
            assert city["value_pct"] == city["series_by_period"][city["ref_period"]]


def test_a_headline_that_is_not_the_published_cell_is_refused(workbooks, permits):
    """§2.1.1 forbids distributing производни произведения.

    A headline this pipeline calculated rather than selected is a licence breach
    that looks exactly like a correct number, and the identity is the only thing
    in the payload that can tell them apart.
    """
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 12, 27))
    payload["city_price_index_yoy"]["cities"][0]["value_pct"] += 0.1
    with pytest.raises(ValidationError, match="headlines"):
        validate_nsi_housing(payload)


def test_the_two_publishers_house_price_index_must_agree(workbooks, permits):
    """The same statistic by two routes, so equality rather than a band.

    Both mutations below produce a figure that looks entirely reasonable: the
    first reads the wrong purchase type, the second the wrong quarter.
    """
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 8, 12))
    nsi = payload["national_price_index_yoy"]["series_by_period"]
    agreeing = {"price_index": {"annual_rate_pct": {p: dict(v) for p, v in nsi.items()}}}
    validate_hpi_across_publishers(payload, agreeing)

    swapped = {
        "price_index": {
            "annual_rate_pct": {
                p: {**v, "new": v.get("existing"), "existing": v.get("new")} for p, v in nsi.items()
            }
        }
    }
    with pytest.raises(ValidationError, match="same statistic"):
        validate_hpi_across_publishers(payload, swapped)

    periods = sorted(nsi)
    shifted = {"price_index": {"annual_rate_pct": {p: dict(nsi[p]) for p in periods}}}
    shifted["price_index"]["annual_rate_pct"][periods[-1]] = dict(nsi[periods[-2]])
    with pytest.raises(ValidationError, match="same statistic"):
        validate_hpi_across_publishers(payload, shifted)


@pytest.mark.parametrize("ahead", ["nsi", "eurostat"])
def test_a_quarter_corrected_by_the_next_release_holds_neither_publisher_back(
    workbooks, permits, ahead: str
):
    """НСИ add a quarter and correct the one before it. Whichever file arrives
    first meets the other without either, and refusing it refuses both."""
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 8, 12))
    released = payload["national_price_index_yoy"]["series_by_period"]
    *_, corrected, newest = sorted(released)
    stale = {p: dict(v) for p, v in released.items() if p != newest}
    stale[corrected]["total"] += 0.2

    def check(older: dict) -> None:
        nsi, estat = (released, older) if ahead == "nsi" else (older, released)
        validate_hpi_across_publishers(
            {"national_price_index_yoy": {"series_by_period": nsi}},
            {"price_index": {"annual_rate_pct": estat}},
        )

    check(stale)
    # With the release in both files the same difference is a misread.
    with pytest.raises(ValidationError, match=f"at {corrected}"):
        check({**stale, newest: released[newest]})
    # And whatever moved an older quarter was no correction to the newest one.
    first = min(released)
    with pytest.raises(ValidationError, match=f"at {first}"):
        check({**stale, first: {**released[first], "new": 99.0}})
    # A column or a quarter read wrong moves the older quarters too.
    swapped = {p: {**v, "new": v["existing"], "existing": v["new"]} for p, v in stale.items()}
    with pytest.raises(ValidationError, match="same statistic"):
        check(swapped)


def test_an_older_quarter_counts_as_much_as_the_newest(workbooks, permits):
    """Both files draw the whole series, so a cell misread in its middle reaches
    a reader with the newest quarter right."""
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 8, 12))
    released = payload["national_price_index_yoy"]["series_by_period"]
    middle = sorted(released)[len(released) // 2]
    misread = {**released, middle: {**released[middle], "total": 99.0}}
    with pytest.raises(ValidationError, match=f"at {middle}"):
        validate_hpi_across_publishers(payload, {"price_index": {"annual_rate_pct": misread}})


def test_two_series_that_share_no_quarter_are_refused(workbooks, permits):
    """Not a tolerance question — non-overlapping windows on one series.

    The gate compares the quarters both carry, so a refresh landing between the
    two publishers' releases is held to the ones before it. That leniency has a
    floor: no overlap at all means one of the two is not the series it is taken
    for.
    """
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 8, 12))
    with pytest.raises(ValidationError, match="share no quarter"):
        validate_hpi_across_publishers(
            payload, {"price_index": {"annual_rate_pct": {"1999-Q1": {"total": 1.0}}}}
        )


# --- the country's sales and its permits -----------------------------------


def _levels(changes: dict, base: float = 1000.0) -> dict:
    """Counts whose change on a year earlier is `changes`, a flat year before them."""
    out: dict[str, dict[str, float]] = {}
    for period in sorted(changes):
        year, quarter = period.split("-")
        before = out.setdefault(
            f"{int(year) - 1}-{quarter}", dict.fromkeys(("total", "new", "existing"), base)
        )
        out[period] = {k: before[k] * (1 + v / 100) for k, v in changes[period].items()}
    return out


def _eurostat(payload: dict) -> dict:
    return {
        "deals": {"series_by_period": _levels(payload["national_deals_yoy"]["series_by_period"])},
        "value": {"series_by_period": _levels(payload["national_value_yoy"]["series_by_period"])},
    }


def test_a_change_that_is_not_eurostats_own_is_refused(workbooks, permits):
    """The page multiplies Eurostat's quarter a year ago by НСИ's change, so a
    change of another measure would become a count nobody published."""
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 12, 27))
    estat = _eurostat(payload)
    validate_sales_across_publishers(payload, estat)

    crossed = {"deals": estat["value"], "value": estat["deals"]}
    with pytest.raises(ValidationError, match="sales count cross-check"):
        validate_sales_across_publishers(payload, crossed)

    series = estat["deals"]["series_by_period"]
    swapped = {
        **estat,
        "deals": {
            "series_by_period": {
                p: {**v, "new": v["existing"], "existing": v["new"]} for p, v in series.items()
            }
        },
    }
    with pytest.raises(ValidationError, match="sales count cross-check"):
        validate_sales_across_publishers(payload, swapped)
    with pytest.raises(ValidationError, match="share no quarter"):
        validate_sales_across_publishers(payload, {**estat, "deals": {"series_by_period": {}}})


def test_a_quarter_only_nsi_have_does_not_hold_the_sales_back(workbooks, permits):
    """It is the case the block exists for, and the quarter before it may have
    been corrected by the same release."""
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 12, 27))
    estat = _eurostat(payload)
    *_, corrected, newest = sorted(payload["national_deals_yoy"]["series_by_period"])
    counts = estat["deals"]["series_by_period"]
    del counts[newest]
    counts[corrected] = {k: v * 1.02 for k, v in counts[corrected].items()}
    validate_sales_across_publishers(payload, estat)
    first = min(payload["national_deals_yoy"]["series_by_period"])
    counts[first] = {k: v * 1.02 for k, v in counts[first].items()}
    with pytest.raises(ValidationError, match=f"at {first}"):
        validate_sales_across_publishers(payload, estat)


def test_the_permits_are_the_countrys_dwellings_by_quarter():
    """The sheet has thirty rows of области above the block, and a row of
    buildings and one of floor area on either side of the dwellings."""
    quarters = parse_permits_sheet(_permits_book()["2024-2026"])
    assert quarters["2024-Q1"] == 10487
    assert quarters["2025-Q4"] == 15642
    assert max(quarters) == "2026-Q3" and quarters["2026-Q3"] == 8624
    assert len(quarters) == 11, "the quarter НСИ left empty is not a quarter of none"


@pytest.mark.parametrize(
    ("cell", "becomes"),
    [
        ("Тримесечия на 2025 година", "Тримесечия, 2025"),
        ("Жилищни сгради - брой жилища", "Жилищни сгради - жилища"),
    ],
)
def test_a_permits_sheet_whose_headings_moved_is_refused(cell, becomes):
    """A year whose heading is not read leaves its quarters under the year before."""
    ws = _permits_book()["2024-2026"]
    [hit] = [c for row in ws.iter_rows() for c in row if str(c.value).strip() == cell]
    hit.value = becomes
    with pytest.raises(ValueError, match="layout has moved"):
        parse_permits_sheet(ws)


@respx.mock
def test_the_permits_are_read_off_the_sheet_that_spans_the_years(monkeypatch):
    url = "https://www.nsi.bg/sites/default/files/files/data/timeseries/Construction_1_2.xlsx"
    monkeypatch.setattr(nsi, "discover_housing_workbook", lambda *a, **k: url)
    respx.get(url).respond(content=(FIXTURES / PERMITS).read_bytes())
    topic = respx.get("https://www.nsi.bg/statistical-data/414")
    topic.respond(text=_releases("III", 2026, "3.11.2026"))
    got = fetch_permits_workbook()
    assert got["sheet"] == "2024-2026" and got["data"]["2026-Q3"] == 8624
    assert got["released"] == date(2026, 11, 3)
    # A page naming other quarters alone dates nothing, and says so.
    topic.respond(text=_releases("II", 2026, "3.08.2026"))
    with pytest.raises(ValueError, match="names no release of the permits for 2026-Q3"):
        fetch_permits_workbook()


def _releases(quarter: str, year: int, day: str) -> str:
    """A row of topic 414's «Прессъобщения», and one of «Предстоящи», which has no link."""
    said = "Издадени разрешителни за строеж и започнато строителство - "
    return (
        f"<tr>\n <td>{day}</td>\n <td><a href=/press-release/x-9202>{said}{quarter} "
        f"тримесечие {year}&nbsp;година</a></td>\n <td width=14%></td></tr>"
        f"<tr><td>5.05.2027</td>\n\t<td>{said}\u0406 тримесечие на 2027\xa0година</td></tr>"
    )


def test_the_permits_carry_the_day_nsi_announced_them(workbooks, permits):
    assert nsi.parse_permits_releases(_releases("IV", 2025, "3.02.2026")) == {
        "2025-Q4": date(2026, 2, 3),
        "2027-Q1": date(2027, 5, 5),
    }
    built = lambda day: build_nsi_housing_payload(workbooks, permits, day)  # noqa: E731
    assert built(date(2026, 12, 27))["building_permits"]["released_on"] == "2026-11-03"
    # The file is up days before the announcement, and nothing was out after we read it.
    assert built(date(2026, 10, 30))["building_permits"]["released_on"] == "2026-10-30"


@pytest.mark.parametrize("day", ["2026-09-30", "2026-12-28", ""])
def test_a_release_day_of_another_quarter_is_refused(workbooks, permits, day: str):
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 12, 27))
    payload["building_permits"]["released_on"] = day
    with pytest.raises(ValidationError, match="quarter's end"):
        validate_nsi_housing(payload)


def test_the_permits_add_up_to_the_years_eurostat_print(workbooks, permits):
    payload = build_nsi_housing_payload(workbooks, permits, date(2026, 12, 27))

    def held_to(years: dict) -> None:
        annual = {"annual": {"dwellings_thousands_by_year": years}}
        validate_permits_across_publishers(payload, {"building_permits": annual})

    held_to({"2023": 41.0, "2024": 39.8, "2025": 49.8})
    # 2024's residential buildings, where its dwellings belong.
    with pytest.raises(ValidationError, match="four quarters of 2024"):
        held_to({"2024": 7.8, "2025": 49.8})
    # НСИ are into 2026, so a correction to 2025 waits for Eurostat's next print
    # and holds up nothing; the only year they share is held to it all the same.
    held_to({"2024": 39.8, "2025": 49.6})
    with pytest.raises(ValidationError, match="four quarters of 2025"):
        held_to({"2025": 49.6})
    with pytest.raises(ValidationError, match="cover no year"):
        held_to({"2023": 41.0})
