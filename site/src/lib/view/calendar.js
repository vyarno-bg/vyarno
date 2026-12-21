/**
 * What `/kalendar/` does with its rows in the reader's tab: their order, the
 * entries of «Следващите числа», whether one is late, a window in words, and
 * where the feed of «Последно обновени» lives.
 *
 * The rows themselves are `view/releases.js#releaseRows`, worked out at build
 * time. This module imports nothing but the copy and the formatter, so the
 * page does not ship the view modules each row's figure was chosen through.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_calendar.mjs`.
 */
import { COPY, t } from "../content.js";
import { ordinalDay } from "../format.js";

/**
 * Where «Последно обновени» is served as Atom, before `langHref` puts it in a
 * language: written by `scripts/gen-feed.mjs`, linked from this page and named
 * in every entry's head.
 */
export const FEED = "/feed.xml";

/** Newest read first; the manifest's order between two read on one day. */
export function latestFirst(rows) {
  return rows
    .map((row, i) => [row, i])
    .sort(([a, i], [b, j]) => String(b.asOf ?? "").localeCompare(String(a.asOf ?? "")) || i - j)
    .map(([row]) => row);
}

/** Two ISO days in order, an undated one after every dated one. */
const byDay = (a, b) => (a && b ? (a < b ? -1 : a > b ? 1 : 0) : Boolean(b) - Boolean(a));

/**
 * «Следващите числа»: one entry per release still to come, soonest due first.
 *
 * Rows whose entries would print the same period, window and calendar share
 * one: the three HICP files are one Eurostat release for one month, and three
 * identical lines would read as a fault in the list rather than as three
 * files. The shared entry is as late and as due as the earliest of its rows.
 */
export function comingUp(rows) {
  const entries = new Map();
  const earliest = (a, b) => [a, b].filter(Boolean).sort()[0] ?? null;
  for (const row of rows) {
    const { period, window, unwatched, calendar } = row.next;
    const id = JSON.stringify([period, window, unwatched, calendar?.href ?? null]);
    const entry = entries.get(id);
    if (entry) {
      entry.names.push(row.name);
      entry.lateAfter = earliest(entry.lateAfter, row.lateAfter);
      entry.due = earliest(entry.due, row.due);
      continue;
    }
    entries.set(id, {
      ...row.next,
      names: [row.name],
      lateAfter: row.lateAfter,
      due: row.due,
      key: row.key,
    });
  }
  return [...entries.values()]
    .map((entry, i) => [entry, i])
    .sort(([a, i], [b, j]) => byDay(a.due, b.due) || i - j)
    .map(([entry]) => entry);
}

/**
 * Whether a row or an entry is past the line the weekly alert names a payload
 * at. `today` is the reader's day in Sofia; with none, at build, nothing is.
 */
export const releaseIsLate = (item, today) =>
  Boolean(today && item?.lateAfter && today > item.lateAfter);

/** Runs of consecutive days, the month's end joined to the next month's start. */
function dayRuns(days) {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const runs = [];
  for (const day of sorted) {
    const last = runs.at(-1);
    if (last && day === last.to + 1) last.to = day;
    else runs.push({ from: day, to: day });
  }
  if (runs.length > 1 && runs[0].from === 1 && runs.at(-1).to === 31) {
    const head = runs.shift();
    runs.at(-1).to = head.to;
    runs.at(-1).across = true;
  }
  return runs;
}

/** A month's name as a sentence carries it: «януари», "January". */
const monthName = (month, lang) =>
  new Date(Date.UTC(2026, month - 1, 1)).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", {
    month: "long",
    timeZone: "UTC",
  });

/** «A, B или C», "A, B or C". */
const anyOf = (items, lang) =>
  items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} ${t(COPY.calWinOr, lang)} ${items.at(-1)}`;

/**
 * A window in words: «обикновено през май или юни», "usually between the 1st
 * and the 20th of the month". The days are the table's and so are the
 * months; the words never add a year, because the table has none.
 *
 * @param {{months: number[], days: number[]}} window
 * @param {"bg"|"en"} lang
 */
export function windowWords(window, lang) {
  const months = [...new Set(window?.months ?? [])].sort((a, b) => a - b);
  const runs = dayRuns(window?.days ?? []);
  const everyDay = runs.length === 1 && runs[0].from === 1 && runs[0].to === 31;
  const span = (run) =>
    run.across
      ? t(COPY.calWinAcross, lang, { a: ordinalDay(run.from, lang), b: ordinalDay(run.to, lang) })
      : t(COPY.calWinBetween, lang, {
          a: lang === "bg" ? String(run.from) : ordinalDay(run.from, lang),
          b: ordinalDay(run.to, lang),
        });
  const days = everyDay ? "" : anyOf(runs.map(span), lang);
  const consecutive =
    months.length > 2 && months.every((m, i) => i === 0 || m === months[i - 1] + 1);
  const named = months.map((m) => monthName(m, lang));
  const when = !months.length
    ? ""
    : consecutive
      ? t(COPY.calWinFromTo, lang, { a: named[0], b: named.at(-1) })
      : t(COPY.calWinIn, lang, { m: anyOf(named, lang) });
  if (!when) {
    const ofMonth = runs.some((run) => run.across) ? "" : ` ${t(COPY.calWinOfMonth, lang)}`;
    return `${t(COPY.calWinUsually, lang)} ${days}${ofMonth}`;
  }
  return `${t(COPY.calWinUsually, lang)} ${when}${days ? `, ${days}` : ""}`;
}
