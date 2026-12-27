/**
 * What `/kalendar/` does with its rows in the reader's tab: their order, the
 * cards and which are news, a card's figure and axis in words, the entries of
 * «Какво предстои», whether one is late or expected now, its days, and where
 * the feed lives.
 *
 * The rows themselves are `view/releases.js#releaseRows`, worked out at build
 * time. This module imports nothing but the copy, the formatter and the plot's
 * geometry, so the page does not ship the view modules each row's figure was
 * chosen through.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_calendar.mjs`.
 */
import { COPY, t } from "../content.js";
import {
  dateShort,
  euro,
  integer,
  number,
  percentShare,
  percentSigned,
  periodLong,
  periodMonths,
} from "../format.js";
import { niceTicks, tickAt } from "../plot.js";

/**
 * Where the newest figures are served as Atom, before `langHref` puts it in a
 * language: written by `scripts/gen-feed.mjs`, linked from this page and named
 * in every entry's head.
 */
export const FEED = "/feed.xml";

/**
 * Newest figure first, by the day it was first here and not the day its file
 * was last read (`publish.py#first_read`); the manifest's order within a day.
 */
export function latestFirst(rows) {
  return rows
    .map((row, i) => [row, i])
    .sort(([a, i], [b, j]) => String(b.since ?? "").localeCompare(String(a.since ?? "")) || i - j)
    .map(([row]) => row);
}

/**
 * The cards of «Нови данни», newest first, each with the day its figure came:
 * its own where the publisher announced it apart from the rest of its file.
 */
export const board = (rows) =>
  latestFirst(
    latestFirst(rows).flatMap((row) =>
      row.figures.map((figure) => ({ ...figure, since: figure.since ?? row.since, key: row.key }))
    )
  );

/**
 * The three the calculator's page names: the newest card of each of the three
 * newest releases, since one release can hold three figures about homes. The
 * headline's is left out, because that page prints it in the line below.
 */
export const newestOf = (rows) =>
  latestFirst(rows)
    .filter((row) => row.key !== "hicpHeadline" && row.figures.length)
    .slice(0, 3)
    .map(({ figures: [{ id, name, value, what, when, mark = null }] }) => ({
      id,
      name,
      value,
      what,
      when,
      mark,
    }));

/** The rows with no card: the law, the surveys, and what another file has newer. */
export const beside = (rows) => rows.filter((row) => !row.figures.length);

/** A figure is news for a week, on the reader's day; at build there is none. */
export const isNews = (since, today) =>
  Boolean(since && today) &&
  since <= today &&
  Date.parse(`${today}T00:00:00Z`) - Date.parse(`${since}T00:00:00Z`) <= 7 * 86400000;

/** A figure as its card, its axis and its readout write it (`view/board.js#UNITS`). */
export function unitText(value, { kind, digits }, lang) {
  if (kind === "change") return percentSigned(value, digits, lang);
  if (kind === "share") return percentShare(value, digits, lang);
  if (kind === "euro") return euro(value, lang, digits);
  return t(COPY.newThousands, lang, { n: number(value / 1000, digits, lang) });
}

/**
 * A card's value axis: rounded out to whole steps, with each tick in the
 * figure's own words. A tick takes a decimal only where the step has one, so
 * the axis of a rate reads «2%» and not «2,00%», and thousands are written out,
 * because five abbreviations down a gutter are five words to read.
 */
export function axisOf({ min, max, unit }, lang, want = 4) {
  const { values, ...scale } = niceTicks(min, max, want);
  const digits = values.every(Number.isInteger) ? 0 : 1;
  return {
    ...scale,
    ticks: values.map((value) => ({
      value,
      at: tickAt(value, scale),
      label:
        unit.kind === "thousands"
          ? integer(value, lang)
          : unitText(value, { ...unit, digits }, lang),
    })),
  };
}

/** `items` in runs that share what `by` says, in the order they come. */
function grouped(items, by) {
  const groups = [];
  for (const item of items) {
    const key = by(item);
    if (!groups.length || groups.at(-1).key !== key) groups.push({ key, items: [] });
    groups.at(-1).items.push(item);
  }
  return groups;
}

/** «Последно обновени» under the days the rows were read on, newest first. */
export const latestByDay = (rows) => grouped(latestFirst(rows), (row) => row.since);

/** Two ISO days in order, an undated one after every dated one. */
const byDay = (a, b) => (a && b ? (a < b ? -1 : a > b ? 1 : 0) : Boolean(b) - Boolean(a));

/**
 * «Какво предстои»: one entry per release still to come, soonest first.
 *
 * Rows whose entries would print the same period and days share one: two
 * files of one release for one month would otherwise be two identical lines.
 * The shared entry is late as soon as the earliest of its rows is. A row can
 * wait for two releases, and `apart` holds the second (`view/releases.js`).
 */
export function comingUp(rows) {
  const entries = new Map();
  for (const row of rows.flatMap((row) => [row, ...(row.apart ?? [])])) {
    const { period, days, unwatched } = row.next;
    const id = JSON.stringify([period, days, unwatched]);
    const entry = entries.get(id);
    if (entry) {
      entry.names.push(row.next.name ?? row.name);
      entry.lateAfter = [entry.lateAfter, row.lateAfter].filter(Boolean).sort()[0] ?? null;
      continue;
    }
    const names = [row.next.name ?? row.name];
    entries.set(id, { ...row.next, names, lateAfter: row.lateAfter, key: row.key });
  }
  return [...entries.values()]
    .map((entry, i) => [entry, i])
    .sort(
      ([a, i], [b, j]) =>
        byDay(a.days[0]?.from, b.days[0]?.from) || byDay(a.days[0]?.to, b.days[0]?.to) || i - j
    )
    .map(([entry]) => entry);
}

/** Each publisher's own calendar once, by address: the rows arrive as JSON. */
export const officialCalendars = (rows) => [
  ...new Map(
    rows.flatMap(({ next: { calendar } }) => (calendar ? [[calendar.href.bg, calendar]] : []))
  ).values(),
];

/** «Какво предстои» under the month each entry's days open in, undated ones last. */
export const aheadByMonth = (entries) =>
  grouped(entries, (entry) => entry.days[0]?.from.slice(0, 7) ?? null);

/**
 * Whether a row or an entry is past the last day it is on time
 * (`view/releases.js#onTimeThrough`). `today` is the reader's day in Sofia;
 * with none, at build, nothing is.
 */
export const releaseIsLate = (item, today) =>
  Boolean(today && item?.lateAfter && today > item.lateAfter);

/** Whether `today` is one of an entry's days, or past all of them and not late. */
export const releaseIsNear = (entry, today) =>
  Boolean(today && entry.days.length) &&
  !releaseIsLate(entry, today) &&
  (entry.days.some(({ from, to }) => from <= today && today <= to) || today > entry.days.at(-1).to);

/**
 * The entry the page's first sentence names: the first still to come on
 * `today`, by the days it has left, with a late one left to its own row. The
 * build has no day, and names the first.
 */
export const soonest = (entries, today) =>
  entries
    .filter((entry) => !releaseIsLate(entry, today))
    .map((entry) => ({ ...entry, days: entry.days.filter(({ to }) => to >= today) }))
    .filter((entry) => entry.days.length)
    .sort((a, b) => byDay(a.days[0].from, b.days[0].from))[0] ?? null;

/** An ISO day as its day and month, with the year only where asked for. */
export const dayWords = (iso, lang, year = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", {
    day: "numeric",
    month: "long",
    ...(year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });

/** The month `iso` is in, as a sentence carries it: «март», "March". */
const monthWords = (iso, lang) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", {
    month: "long",
    timeZone: "UTC",
  });

const isLastOfMonth = (iso) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + 86400000).getUTCDate() === 1;

/** One stretch of days: «18–28 декември», «26 декември – 3 януари», «май или юни». */
function spanWords({ from, to }, lang) {
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  if (from === to) return dayWords(from, lang);
  if (from.endsWith("-01") && isLastOfMonth(to)) {
    const months = [from, ...(sameMonth ? [] : [to])].map((day) => monthWords(day, lang));
    return months.join(` ${t(COPY.calOr, lang)} `);
  }
  return sameMonth
    ? `${Number(from.slice(8))}–${dayWords(to, lang)}`
    : // No line may open on the dash.
      `${dayWords(from, lang)}\u00a0– ${dayWords(to, lang)}`;
}

/**
 * An entry's days in words: «26 декември – 3 януари и 15–20 януари», or
 * «6 и 19 януари» where both are known to the day. Two of them are two
 * releases, a first count and the full one, and both come.
 */
export function daysWords(days, lang) {
  const month = days.at(-1)?.to.slice(0, 7);
  const oneMonth = days.every(({ from, to }) => from === to && to.slice(0, 7) === month);
  return days
    .map((span, i) =>
      oneMonth && i < days.length - 1 ? String(Number(span.to.slice(8))) : spanWords(span, lang)
    )
    .join(` ${t(COPY.calAnd, lang)} `);
}

/** A period as a neighbour says it: a quarter by its months, a year with «г.». */
export const forPeriod = (value, lang) =>
  /^\d{4}$/.test(String(value)) && lang === "bg"
    ? `${periodLong(value, lang)}\u00a0г.`
    : periodMonths(value, lang);

/**
 * The period a row's figure is for: its own where it carries one, or the row's.
 * «от 1 януари 2027 г.» is news until that day, and the row was built before
 * it, so from then on the reader's day drops it.
 */
export const figurePeriod = ({ figure, period, periodIsDay }, lang, today) => {
  const begun = Boolean(today && figure?.from && today >= figure.from);
  if (figure?.period && !begun) return figure.period[lang];
  return periodIsDay ? dateShort(period, lang) : forPeriod(period, lang);
};
