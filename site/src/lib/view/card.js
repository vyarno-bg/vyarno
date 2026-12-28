/**
 * One published figure as a card: its number, the run or the ranking it is read
 * in, and the words for both. `/kalendar/` is made of them, and a page hands one
 * on where a reader sends the figure they are looking at (`SendFigure.svelte`).
 *
 * Nothing here knows which figure it is given: which one gets a card on
 * `/kalendar/` is `board.js`, and a page's own is beside the rest of its module,
 * so that no page carries another's words.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_card.mjs`.
 */
import { COPY, t } from "../content.js";
import { direction } from "../words.js";
import { forPeriod, unitText } from "./calendar.js";

export const both = (fill) => ({ bg: fill("bg"), en: fill("en") });

/** How a figure is written, on its card, on its axis and under a finger. */
export const UNITS = Object.freeze({
  /** A change over a year: it has a direction, so it carries its sign. */
  change: { kind: "change", digits: 1 },
  /** A level that is a percentage. */
  share: { kind: "share", digits: 1 },
  /** An interest rate, to the two decimals the ЕЦБ print. */
  rate: { kind: "share", digits: 2 },
  euro: { kind: "euro", digits: 0 },
  count: { kind: "count", digits: 0 },
});

/** The first year a picture starts in: five years back say what is usual. */
const SINCE = "2020";

/**
 * A `{period: value}` map as the points of a chart, oldest first.
 *
 * @param {Record<string, number|object>|undefined} series
 * @param {{read?: (cell: any) => number, since?: string}} [over]
 */
export function pointsOf(series, { read = (cell) => cell, since = SINCE } = {}) {
  return Object.keys(series ?? {})
    .filter((period) => period >= since && Number.isFinite(read(series[period])))
    .sort()
    .map((period) => ({ period, value: read(series[period]) }));
}

/** The month or the quarter before one, as the payloads key them. */
function periodBefore(period) {
  const [, year, quarter, part] = /^(\d{4})-(Q?)(\d+)$/.exec(period) ?? [];
  if (!year) return null;
  const one = quarter ? "1" : "01";
  if (part === one) return `${year - 1}-${quarter ? "Q4" : "12"}`;
  return `${year}-${quarter}${String(part - 1).padStart(one.length, "0")}`;
}

/** What a change over a year is called, by the way it goes. */
const MOVES = Object.freeze({
  prices: { up: COPY.newPricesRise, down: COPY.newPricesFall },
  sales: { up: COPY.newSalesRise, down: COPY.newSalesFall },
});

/** A change over a year beside the one before it: a rise that shrank is still a rise. */
function moveSays(now, then, names, digits) {
  const [way, was] = [now, then].map((value) => direction(value, digits));
  if (way !== was) return { copy: COPY.newMoveTurned };
  const copy = Math.abs(now) > Math.abs(then) ? COPY.newMoveMore : COPY.newMoveLess;
  return { copy, move: names[way] };
}

/**
 * The newest reading against the one before it, in words the figures choose as
 * they are PRINTED, or null: with a period missing between them, and across a
 * break, the one before is not the reading beside it. A rate comes out by the
 * month and a change over a year by the quarter.
 *
 * @param {{says?: "rate"|keyof typeof MOVES, unit: object, points: object[],
 *          breaks?: string[]}} card
 */
function told({ says, unit, points, breaks = [] }) {
  const [then, now] = points.slice(-2);
  if (!says || then.period !== periodBefore(now.period) || breaks.includes(now.period)) return null;
  const { copy, move = null } =
    says === "rate"
      ? { copy: COPY.newMonthAgo }
      : unitText(now.value, unit, "bg") === unitText(then.value, unit, "bg")
        ? { copy: COPY.newSame }
        : moveSays(now.value, then.value, MOVES[says], unit.digits);
  return both((lang) =>
    t(copy, lang, {
      before: t(COPY.newBeforeQuarter, lang),
      v: unitText(then.value, unit, lang),
      ...(move && { move: t(move, lang) }),
    })
  );
}

/**
 * A figure and the run of readings it ends. `told` sets it beside the reading
 * before, for the figures that have one: pay and permits have seasons, and a
 * spring beside a winter is news about the weather. `yearly` is a change over a
 * year already, so its card sets no second year beside it.
 */
export function series({ form = "line", unit, points, says, ...rest }) {
  const last = points.at(-1);
  if (points.length < 2) return null;
  return {
    ...rest,
    form,
    unit,
    points,
    // A scale from zero, so a rate that moved a tenth is drawn as one that did.
    min: Math.min(0, ...points.map((p) => p.value)),
    max: Math.max(0, ...points.map((p) => p.value)),
    when: both((lang) => forPeriod(last.period, lang)),
    value: both((lang) => unitText(last.value, unit, lang)),
    told: told({ says, unit, points, breaks: rest.breaks }),
  };
}

const RANKS = 5;

/**
 * The five that lead a ranking, each bar as a share of the longest. `own` is
 * the row the card is about, the first unless it says otherwise: it is drawn
 * whatever its place, so five countries dearer than ours never leave us out.
 * `average` is the row of them all, in its place among the ones drawn, where the
 * card's own figure is that average. `show` writes a value whose unit is no `unit`.
 *
 * With `overLast`, the words over the last five, an own row among those is drawn
 * in them: «втората най-ниска» over the four highest shows no reader that it is.
 */
export function ranks({
  unit,
  rows,
  own = rows[0],
  average = null,
  overLast = null,
  show = (value, lang) => unitText(value, unit, lang),
  ...rest
}) {
  if (!rows.length) return null;
  const top = rows.slice(0, RANKS);
  const end = rows.slice(-RANKS);
  const last = overLast && !top.includes(own) && end.includes(own);
  const shown = top.includes(own) ? top : last ? end : [...top.slice(0, RANKS - 1), own];
  if (average) {
    const under = shown.findIndex((row) => row.value < average.value);
    shown.splice(under < 0 ? shown.length : under, 0, average);
  }
  const longest = Math.max(...shown.map((row) => Math.abs(row.value))) || 1;
  return {
    ...rest,
    ...(last && { over: overLast }),
    form: "ranks",
    when: rest.when ?? both((lang) => forPeriod(rest.period, lang)),
    value: rest.value ?? both((lang) => show(top[0].value, lang)),
    rows: shown.map((row) => ({
      name: row.name,
      text: both((lang) => show(row.value, lang)),
      width: Math.round((1000 * Math.abs(row.value)) / longest) / 10,
      own: row === own,
      average: row === average,
    })),
  };
}
