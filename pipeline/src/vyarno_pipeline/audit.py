"""Is every number we publish still the number its publisher serves?

**The refresh cannot answer this**, and neither can `citations.py`, which
follows the URL the same connector wrote. `audit_book.py` says a second time
which cell each figure is; this asks the publishers for those cells, decodes
the answers with its own readers and compares.

**Every number is accounted for.** A numeric leaf of `data/published/` is held
to a publisher's cell, or worked out again from leaves that are, or named as
standing on a publisher no program can ask, with the count. One that is none
of the three is UNCLAIMED and fails.

    WRONG      the publisher's present figure was already up when we wrote ours,
               and ours is different. Exit 3.
    LATE       the publisher has restated the figure since, more than `GRACE`
               ago, and no refresh has carried it. Exit 3.
    GONE       the publisher serves no such cell. Exit 3.
    UNCLAIMED  nothing here says what this number is. Exit 3.
    UNREAD     the workbook is there and has no line headed so. Reported, as a
               renamed heading or a reader's mistake: neither is a wrong figure.
    MOVED      restated within `GRACE`: the refresh is due. Reported.
    BEHIND     a newer period is out. `freshness-check` is that alarm. Reported.

A publisher that refuses says nothing about our figure, and neither does an
answer this cannot read, so either is a count of figures not checked, with the
reason. The rest are held as always, and exit 4 is for a run that could hold
nothing at all.

`GRACE` counts from the publisher's own stamp on the file. Some cubes are
reloaded most weekday nights with nothing new in them, which restarts it, and
none on a weekend: a Monday run is past the grace for all of them.

    vyarno-pipeline audit                             # this checkout
    vyarno-pipeline audit --site https://vyarno.bg    # what readers are served
"""

from __future__ import annotations

import http.client
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import warnings
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable, Iterator
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from email.utils import parsedate_to_datetime
from functools import cached_property
from io import BytesIO
from pathlib import Path
from typing import Any, NamedTuple

from openpyxl import load_workbook

from .audit_book import AUDITS, BNB_FILES, Book, Cell, Run, Table, open_book

EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
ECB = "https://data-api.ecb.europa.eu/service/data/"
USER_AGENT = "vyarno.bg figure audit (+https://vyarno.bg)"
TIMEOUT = 60
ATTEMPTS = 3
GRACE = timedelta(days=2)
# НСИ and БНБ answer several files asked at once with 429 or 403.
HOST_GAP = 2.0
# A host that refused this many tables in a row is asked for no more, and past
# `BUDGET` seconds nobody is: a publisher that hangs costs three minutes a file,
# and a run killed at its fifteenth minute reports nothing about anybody.
HOST_REFUSALS = 2
BUDGET = 600.0
SHOWN = 20

WRONG, LATE, GONE, UNCLAIMED, UNREAD, MOVED, BEHIND = VERDICTS = (
    "WRONG",
    "LATE",
    "GONE",
    "UNCLAIMED",
    "UNREAD",
    "MOVED",
    "BEHIND",
)
FATAL = (WRONG, LATE, GONE, UNCLAIMED)


# --- reading a workbook --------------------------------------------------------


def _heading(cell: object) -> str:
    """A heading without the footnote marks БНБ and НСИ print against it."""
    said = " ".join(str(cell).split()) if cell is not None else ""
    return re.sub(r"\s*\d[\d,]*$", "", said).strip("`")


def read_bnb(sheets: dict[str, list[list[Any]]]) -> dict[tuple[str, str], float]:
    """A БНБ workbook as `{(headings of the column, month): cell}`."""
    rows = next(iter(sheets.values()))
    dated = [i for i, row in enumerate(rows) if row and isinstance(row[0], datetime)]
    levels = [row for row in rows[1 : dated[0]] if any(_heading(c) for c in row)][:4]
    section, purpose, currency, term = levels
    lines: dict[int, str] = {}
    seen = ["", "", ""]
    for col in range(1, max(len(r) for r in levels)):
        for depth, row in enumerate((section, purpose, currency)):
            cell = row[col] if col < len(row) else None
            if cell is not None and str(cell).strip():
                seen[depth] = _heading(cell)
        what = "amount" if seen[0].startswith("Обеми") else "rate"
        last = _heading(term[col]) if col < len(term) else ""
        lines[col] = " · ".join((what, seen[1], seen[2], last))
    out: dict[tuple[str, str], float] = {}
    for i in dated:
        month = rows[i][0].strftime("%Y-%m")
        for col, line in lines.items():
            cell = rows[i][col] if col < len(rows[i]) else None
            if isinstance(cell, (int, float)):
                out[line, month] = float(cell)
    return out


# НСИ write І and ІІ with the Cyrillic letter and III and IV with the Latin one.
_ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4}


def _quarter(cell: object) -> int | None:
    return _ROMAN.get(_heading(cell).replace("\u0406", "I"))


def read_nsi(sheets: dict[str, list[list[Any]]]) -> dict[tuple[str, str], float]:
    """An НСИ workbook as `{(row labels, quarter): cell}`, wages and housing both.

    A housing sheet runs every year along one heading; a wage workbook has a
    sheet a year, whose monthly block is headed I to XII and is skipped. The
    permits put three years in one sheet, the country under «Тримесечия на …».
    """
    if permits := next(filter(None, map(_nsi_quarters_of_years, sheets.values())), None):
        return permits
    out: dict[tuple[str, str], float] = {}
    housing = [n for n in sheets if n.strip().startswith("съответно тримесечие")]
    yearly = [n for n in sheets if re.match(r"\s*\d{4}(?!\s*-)", n)]
    for name in housing or yearly:
        columns: dict[int, str] = {}
        above: list[Any] = []
        group = ""
        for row in sheets[name]:
            quarters = {i: q for i, c in enumerate(row) if (q := _quarter(c))}
            if len(quarters) >= 4 and not any(str(c).strip() == "V" for c in row):
                year, columns = name.strip()[:4], {}
                for i in range(len(row)):
                    if housing and i < len(above) and str(above[i] or "")[:4].isdigit():
                        year = str(above[i])[:4]
                    if i in quarters:
                        columns[i] = f"{year}-Q{quarters[i]}"
                group = ""
                continue
            above = row
            if not columns:
                continue
            first = min(columns)
            labels = [_heading(c) for c in row[:first]]
            if housing and len(labels) == 3:
                group = labels[0] or group
                labels[0] = group
            label = " · ".join(
                part.lstrip("-") for part in labels if part and not re.match(r"[A-Z]\.", part)
            )
            for i, quarter in columns.items():
                cell = row[i] if i < len(row) else None
                if label and isinstance(cell, (int, float)):
                    out.setdefault((label, quarter), float(cell))
    return out


def nsi_open_years(sheets: dict[str, list[list[Any]]]) -> set[str]:
    """The years a wage workbook calls preliminary: a star closes that sheet's title."""
    return {
        name.strip()[:4]
        for name, rows in sheets.items()
        if re.match(r"\s*\d{4}(?!\s*-)", name)
        and any(str(cell).rstrip().endswith("*") for row in rows[:4] for cell in row)
    }


def _nsi_quarters_of_years(rows: list[list[Any]]) -> dict[tuple[str, str], float]:
    """The block under one heading a year, or nothing: a wage sheet has a single year's.

    The regional wages carry every year in one more sheet, which is read here
    and hangs a dash on each област as the yearly ones do.
    """
    out: dict[tuple[str, str], float] = {}
    columns: dict[int, str] = {}
    years: list[str] = []
    for row in rows:
        named = re.findall(r"Тримесечия на (\d{4})", " ".join(str(c) for c in row))
        if len(named) > 1:
            years = named
        elif years and not columns:
            quarters = [(i, q) for i, c in enumerate(row) if (q := _quarter(c))]
            columns = {i: f"{years[at // 4]}-Q{q}" for at, (i, q) in enumerate(quarters)}
        else:
            for i, quarter in columns.items():
                if i < len(row) and isinstance(row[i], (int, float)):
                    out[(_heading(row[0]).lstrip("-"), quarter)] = float(row[i])
    return out


# --- asking the publishers ---------------------------------------------------


@dataclass
class Answer:
    """What a publisher serves for one table, keyed as a `Cell` names it."""

    cells: dict[tuple[tuple[tuple[str, str], ...], str], float]
    stamp: datetime | None = None
    flags: dict[tuple[tuple[tuple[str, str], ...], str], str] = field(default_factory=dict)
    labels: dict[tuple[str, str], str] = field(default_factory=dict)

    @cached_property
    def periods(self) -> dict[tuple[tuple[str, str], ...], set[str]]:
        served = defaultdict(set)
        for coords, period in self.cells:
            served[coords].add(period)
        return served


class Refused(Exception):
    """The publisher gave no answer to read. It says nothing about our figure."""


class Unreadable(Refused):
    """The publisher answered, in a shape these decoders do not know."""


class Retired(Exception):
    """The publisher answered, and what we publish from is not there."""


_asked: dict[str, float] = {}


def _host(url: str) -> str:
    return urllib.parse.urlparse(url).netloc


def _pace(host: str) -> None:
    """Wait until `host` was last asked `HOST_GAP` ago."""
    time.sleep(max(0.0, _asked.get(host, float("-inf")) + HOST_GAP - time.monotonic()))
    _asked[host] = time.monotonic()


def _get(url: str) -> tuple[bytes, datetime | None]:
    host, said = _host(url), ""
    for attempt in range(ATTEMPTS):
        if attempt:
            time.sleep(5 * attempt)
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
                stamp = response.headers.get("Last-Modified")
                return response.read(), parsedate_to_datetime(stamp) if stamp else None
        except urllib.error.HTTPError as err:
            said = f"HTTP {err.code}"
            if err.code in (400, 404):
                raise Retired(f"{host}: {said}") from None
        except (OSError, http.client.HTTPException) as err:
            said = str(err) or type(err).__name__
    raise Refused(f"{host}: {said}")


def eurostat_url(table: Table) -> str:
    query = [("format", "JSON"), ("lang", "EN")]
    query += [(dim, code) for dim, codes in table.pinned for code in codes or ()]
    if table.since:
        query.append(("sinceTimePeriod", table.since))
    return f"{EUROSTAT}{table.dataset}?{urllib.parse.urlencode(query)}"


def decode_eurostat(cube: dict[str, Any], table: Table) -> Answer:
    """JSON-stat to cells, by the cube's own dimension order.

    A cell's key is its place counted along every dimension, the last fastest.
    """
    named = {dim for dim, _ in table.pinned} | {"time"}
    if set(cube["id"]) != named:
        raise Retired(
            f"{table.dataset} is cut by {sorted(cube['id'])}, and the figures here name "
            f"{sorted(named)}"
        )
    codes = []
    labels: dict[tuple[str, str], str] = {}
    for dim in cube["id"]:
        category = cube["dimension"][dim]["category"]
        codes.append(sorted(category["index"], key=category["index"].__getitem__))
        labels.update({(dim, c): text for c, text in category.get("label", {}).items()})
    answer = Answer({}, datetime.fromisoformat(cube["updated"]).astimezone(UTC), labels=labels)
    for source, target in ((cube["value"], answer.cells), (cube.get("status") or {}, answer.flags)):
        for place, said in source.items():
            rest, at = int(place), {}
            for dim, options in zip(reversed(cube["id"]), reversed(codes), strict=True):
                rest, position = divmod(rest, len(options))
                at[dim] = options[position]
            period = at.pop("time")
            if said is not None:
                target[tuple(sorted(at.items())), period] = said
    return answer


def decode_ecb(message: dict[str, Any], stamp: datetime | None) -> Answer:
    dims = message["structure"]["dimensions"]
    parts = [[v["id"] for v in d["values"]] for d in dims["series"]]
    periods = [v["id"] for v in dims["observation"][0]["values"]]
    answer = Answer({}, stamp)
    for place, series in message["dataSets"][0]["series"].items():
        key = ".".join(part[int(i)] for part, i in zip(parts, place.split(":"), strict=True))
        for at, observation in series["observations"].items():
            if observation[0] is not None:
                answer.cells[(("key", key),), periods[int(at)]] = observation[0]
    return answer


def _file(table: Table) -> str:
    return table.dataset.rsplit("/", 1)[-1]


def _is_book(table: Table) -> bool:
    return table.dataset.endswith(".xlsx")


def _publisher(table: Table) -> str:
    if _is_book(table):
        return _host(table.dataset)
    return _host(ECB if table.dataset.startswith("ecb:") else EUROSTAT)


def ask(table: Table, wanted: Iterable[Cell]) -> Answer:
    """One publisher, one table, in one request.

    A workbook that lost a row, a cube that lost a key and a page served as JSON
    each break a decoder their own way, so whatever it trips on is `Unreadable`:
    one publisher's new layout must not take the other payloads down with it.
    """
    try:
        return _ask(table, wanted)
    except (Refused, Retired):
        raise
    except Exception as err:
        said = f"{type(err).__name__}: {err}"
        raise Unreadable(f"{_file(table)}: a layout this cannot read ({said})") from err


def _ask(table: Table, wanted: Iterable[Cell]) -> Answer:
    if table.dataset.startswith("ecb:"):
        keys = {dict(c.coords)["key"] for c in wanted}
        # Every key at once: a `+` between codes is SDMX's «or», at each position.
        path = ".".join(
            "+".join(sorted(set(codes)))
            for codes in zip(*(k.split(".") for k in keys), strict=True)
        )
        since = min(c.period for c in wanted)
        url = f"{ECB}{table.dataset[4:]}/{path}?format=jsondata&startPeriod={since}"
        body, stamp = _get(url)
        return decode_ecb(json.loads(body), stamp)
    if _is_book(table):
        _pace(_host(table.dataset))
        body, stamp = _get(table.dataset)
        sheets = sheets_of(body, _publisher(table))
        read = read_bnb if table.dataset.startswith(BNB_FILES) else read_nsi
        lines = {((("line", line),), when): v for (line, when), v in read(sheets).items()}
        if not lines:
            raise Unreadable(f"{_file(table)}: no line in it this can read")
        still_open = nsi_open_years(sheets)
        return Answer(lines, stamp, {at: "p" for at in lines if at[1][:4] in still_open})
    return decode_eurostat(json.loads(_get(eurostat_url(table))[0]), table)


def sheets_of(body: bytes, sender: str = "the file") -> dict[str, list[list[Any]]]:
    if not body.startswith(b"PK"):
        raise Refused(f"{sender}: {len(body)} bytes that are not a workbook")
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # openpyxl on БНБ's page headers, which nobody reads
        book = load_workbook(BytesIO(body), read_only=True, data_only=True)
        return {s.title: [list(r) for r in s.iter_rows(values_only=True)] for s in book.worksheets}


# --- the comparison -----------------------------------------------------------


class Finding(NamedTuple):
    verdict: str
    payload: str
    path: str
    said: str


@dataclass
class Tally:
    payload: str
    numbers: int = 0
    held: int = 0
    ours: int = 0
    # Nobody a program can ask, every week, and what this run did not get.
    away: Counter[str] = field(default_factory=Counter)
    missed: Counter[str] = field(default_factory=Counter)


_NAMED_BY = ("cp_code", "code", "bucket", "block", "year", "en_name")


def numbers(node: Any, path: str = "") -> Iterator[str]:
    """The path of every number in a payload, a list's rows named by their own key."""
    if isinstance(node, dict):
        for key, value in node.items():
            yield from numbers(value, f"{path}.{key}" if path else str(key))
    elif isinstance(node, list):
        for i, value in enumerate(node):
            name = next((value[k] for k in _NAMED_BY if isinstance(value, dict) and k in value), i)
            yield from numbers(value, f"{path}.{name}")
    elif isinstance(node, (int, float)) and not isinstance(node, bool):
        yield path


def unclaimed(book: Book, payload: dict[str, Any]) -> tuple[list[str], Counter[str]]:
    """The numbers nothing speaks for, and those standing on somebody we cannot ask."""
    spoken = {f.path for f in book.figures} | {path for path, _, _ in book.worked}
    beyond: Counter[str] = Counter()
    left = []
    for path in numbers(payload):
        if path in spoken:
            continue
        why = next((w for prefix, w in book.away if path.startswith(prefix)), None)
        if why:
            beyond[why] += 1
        else:
            left.append(path)
    return left, beyond


def _late(stamp: datetime | None, written: date, now: datetime) -> str:
    """Whose move a difference is, from when the publisher last loaded the table."""
    if stamp is None or written > stamp.date():
        return WRONG
    return MOVED if now - stamp <= GRACE else LATE


def reconcile(
    book: Book, payload: dict[str, Any], answers: dict[Table, Answer | str], now: datetime
) -> tuple[list[Finding], Tally]:
    findings: list[Finding] = []
    left, beyond = unclaimed(book, payload)
    tally = Tally(book.payload, sum(1 for _ in numbers(payload)), away=beyond)

    def say(verdict: str, path: str, said: str) -> None:
        findings.append(Finding(verdict, book.payload, path, said))

    for path in left:
        say(UNCLAIMED, path, "no publisher's cell and no sum of ours is declared for it")
    for path, value, again in book.worked:
        tally.ours += 1
        if abs(value - again) > 1e-9:
            say(WRONG, path, f"published {value}, worked out again {again}")

    unheaded: set[str] = set()
    for figure in book.figures:
        # A sum over two workbooks waits for both of them, and has moved at its
        # publisher's if either was loaded since we wrote it.
        tables = {cell.table: answers[cell.table] for cell in figure.cells}
        if refused := next((a for a in tables.values() if isinstance(a, str)), None):
            tally.missed[refused] += figure.value is not None
            continue
        unread = (
            (table, _unfound((c for c in figure.cells if c.table == table), answer))
            for table, answer in tables.items()
            if _is_book(table) and answer.cells
        )
        if found := next(((table, lost) for table, lost in unread if lost), None):
            table, lost = found
            why = f"{_file(table)}: under a heading this does not find"
            tally.missed[why] += figure.value is not None
            if lost not in unheaded:
                unheaded.add(lost)
                say(UNREAD, figure.path, f"{_file(table)} has no line headed {lost!r}")
            continue
        live = [tables[c.table].cells.get((c.coords, c.period)) for c in figure.cells]
        asked = " and ".join(_name(c) for c in figure.cells)
        if None in live:
            if figure.value is not None:
                say(GONE, figure.path, f"published {figure.value}, and nobody serves {asked}")
            continue
        again = figure.publish(*live)
        if figure.value is not None and abs(again - figure.value) <= 1e-9:
            tally.held += 1
            continue
        stamps = [answer.stamp for answer in tables.values()]
        stamp = None if None in stamps else max(stamps)
        say(
            _late(stamp, book.written, now),
            figure.path,
            f"published {figure.value}, {asked} gives {again} since {stamp}",
        )

    # A cell that is not served has been said to be GONE, and has no flag or name.
    for path, flag, cell in book.flags:
        answer, at = answers[cell.table], (cell.coords, cell.period)
        if isinstance(answer, str) or at not in answer.cells or answer.flags.get(at) == flag:
            continue
        theirs = answer.flags.get(at)
        verdict = _late(answer.stamp, book.written, now)
        say(verdict, path, f"marked {flag!r} here and {theirs!r} by the publisher")
    for path, name, table, dim, code in book.names:
        answer = answers[table]
        theirs = name if isinstance(answer, str) else answer.labels.get((dim, code), name)
        if theirs != name:
            say(WRONG, path, f"named {name!r}, and the publisher calls {code} {theirs!r}")
    for run in book.runs:
        _skipped(run, answers, say)
    for group, cells in book.newest.items():
        _overtaken(group, cells, answers, say)
    return findings, tally


def _unfound(cells: Iterable[Cell], answer: Answer) -> str | None:
    """The heading of the first of these cells whose whole line the workbook lacks."""
    return next((dict(c.coords)["line"] for c in cells if not answer.periods.get(c.coords)), None)


def _name(cell: Cell) -> str:
    codes = ".".join(code for _, code in cell.coords)
    return f"{_file(cell.table)} {codes} {cell.period}"


def _skipped(run: Run, answers: dict[Table, Answer | str], say: Callable[..., None]) -> None:
    """A period inside our own series that the publisher has and we do not print."""
    first, last = min(run.periods), max(run.periods)
    cell = run.cell(first)
    answer = answers[cell.table]
    if isinstance(answer, str):
        return
    inside = {p for p in answer.periods[cell.coords] if first <= p <= last}
    if missing := sorted(p for p in inside - set(run.periods) if run.cell(p).coords == cell.coords):
        say(WRONG, run.path, f"skips {', '.join(missing[:5])}, which the publisher serves")


def _overtaken(
    group: str,
    cells: list[Cell],
    answers: dict[Table, Answer | str],
    say: Callable[..., None],
) -> None:
    """A newer period than ours, once every cell of the group has it."""
    later: list[set[str]] = []
    for cell in cells:
        answer = answers[cell.table]
        if isinstance(answer, str):
            return
        later.append({p for p in answer.periods[cell.coords] if p > cell.period})
    if out := set.intersection(*later):
        say(BEHIND, group, f"we stop at {cells[0].period} and {max(out)} is out")


def payloads(where: str) -> dict[str, dict[str, Any]]:
    """What is published: a directory of files, or the site as it is served."""
    if where.startswith("http"):
        base = f"{where.rstrip('/')}/data/published/"
        served = {}
        for name in AUDITS:
            try:
                served[name] = json.loads(_get(f"{base}{name}.json")[0])
            except ValueError as err:
                raise Retired(f"{_host(where)}: {name}.json is not a payload ({err})") from err
        return served
    files = sorted(Path(where).glob("*.json"))
    return {f.stem: json.loads(f.read_text(encoding="utf-8")) for f in files}


def audit(
    published: dict[str, dict[str, Any]],
    asking: Callable[[Table, list[Cell]], Answer] = ask,
    now: datetime | None = None,
    log: Callable[[str], None] = lambda _: None,
) -> tuple[list[Finding], list[Tally]]:
    now = now or datetime.now(UTC)
    findings = [
        Finding(UNCLAIMED, name, "*", "a payload `AUDITS` has no entry for")
        for name in published
        if name not in AUDITS
    ]
    books = {n: open_book(n, p) for n, p in published.items() if n in AUDITS}
    wanted: dict[Table, list[Cell]] = defaultdict(list)
    for book in books.values():
        for figure in book.figures:
            for cell in figure.cells:
                wanted[cell.table].append(cell)
    answers: dict[Table, Answer | str] = {}
    refusals: Counter[str] = Counter()
    began = time.monotonic()
    # The workbooks last: theirs are the hosts that hang.
    for table in sorted(wanted, key=_is_book):
        host = _publisher(table)
        try:
            if refusals[host] >= HOST_REFUSALS:
                raise Unreadable(f"{host}: not asked, after refusing {HOST_REFUSALS} tables")
            if time.monotonic() - began > BUDGET:
                raise Unreadable(f"{host}: not asked, the run was out of time")
            answers[table] = answer = asking(table, wanted[table])
            refusals[host] = 0
            log(f"  {_file(table)}: {len(answer.cells)} cells since {answer.stamp}")
        except Refused as err:
            answers[table] = str(err)
            refusals[host] += not isinstance(err, Unreadable)
            log(f"  {_file(table)}: {err}")
        except Retired as err:
            answers[table] = Answer({})
            log(f"  {_file(table)}: {err}")
    tallies = []
    for name, book in books.items():
        found, tally = reconcile(book, published[name], answers, now)
        findings += found
        tallies.append(tally)
    return findings, tallies


def report(findings: list[Finding], tallies: list[Tally]) -> tuple[list[str], int]:
    """The lines to print and the exit code: 3 a wrong figure, 4 nobody answered."""
    lines = []
    together: dict[tuple[str, str], list[Finding]] = defaultdict(list)
    for finding in findings:
        together[finding.verdict, finding.payload].append(finding)
    for verdict, name in sorted(together, key=lambda key: VERDICTS.index(key[0])):
        said = together[verdict, name]
        lines += [f"{verdict:<10}{name}.json {f.path}: {f.said}" for f in said[:SHOWN]]
        if len(said) > SHOWN:
            lines.append(f"{verdict:<10}{name}.json and {len(said) - SHOWN} more")
    in_all = Tally("in all")
    row = "{:<26}{:>8}{:>8}{:>7}{:>8}{:>13}"
    lines += ["", row.format("payload", "numbers", "held", "ours", "away", "not checked")]
    for tally in (*tallies, in_all):
        counts = (tally.numbers, tally.held, tally.ours)
        away, missed = sum(tally.away.values()), sum(tally.missed.values())
        lines.append(row.format(tally.payload, *counts, away, missed))
        if tally is not in_all:
            in_all.numbers += tally.numbers
            in_all.held += tally.held
            in_all.ours += tally.ours
            in_all.away.update(tally.away)
            in_all.missed.update(tally.missed)
    lines += [f"  away: {n}, {why}" for why, n in in_all.away.most_common()]
    lines += [f"  not checked: {n}, {why}" for why, n in in_all.missed.most_common()]
    if any(f.verdict in FATAL for f in findings):
        return lines, 3
    return lines, 0 if in_all.held else 4


def summary(findings: list[Finding], tallies: list[Tally], code: int) -> str:
    """The run's own page: what is wrong, and apart from it what was not checked.

    The two are different news. A figure that differs is ours to mend today; a
    publisher that did not answer has told us nothing, and no figure is doubted.
    """
    held, missed = sum(t.held for t in tallies), sum((t.missed for t in tallies), Counter())
    if code == 3:
        wrong = [f for f in findings if f.verdict in FATAL]
        lines = [f"### Published figures that differ from their publisher: {len(wrong):,}", ""]
        lines += [f"- `{f.payload}.json {f.path}` {f.verdict}: {f.said}" for f in wrong[:SHOWN]]
        lines += ["", f"{held:,} agree."]
    elif code == 4:
        lines = ["### Nobody answered, so nothing was checked", "", "No figure is in doubt."]
    else:
        lines = [f"### {held:,} published figures agree with their publisher"]
    if moved := sum(f.verdict == MOVED for f in findings):
        lines += ["", f"{moved:,} were restated in the last two days: a refresh is due."]
    if missed:
        lines += ["", "Not checked this time, which says nothing about the figures:", ""]
        lines += [f"- {n:,}: {why}" for why, n in missed.most_common()]
    return "\n".join(lines) + "\n"
