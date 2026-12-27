/**
 * What the line over a chart says at one of its points: the period, each line's
 * figure there, and what the figure was a year before. `lib/Plot.svelte` draws it.
 *
 * **Matched on the period and never on the place**, so a line that starts later
 * than the one it is drawn beside is not read a quarter out, and a gap in a
 * series is a year with no reading rather than its neighbour's.
 *
 * The year before is a second reading and not a change worked out from the two.
 * The publisher's own change can differ from the division by a tenth, and НСИ's
 * terms keep a figure worked out from theirs off a served page
 * (docs/legal.md §НСИ), so a chart whose publisher prints the change passes it.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_reading.mjs`.
 */
import { COPY, t } from "../content.js";
import { percentSigned } from "../format.js";
import { tickAt } from "../plot.js";
import { forPeriod } from "./calendar.js";

/**
 * The same month, quarter or year a year before `period`, as the payloads key it.
 *
 * @param {string|null|undefined} period  "YYYY", "YYYY-MM" or "YYYY-Qn"
 * @returns {string|null}
 */
export function yearBefore(period) {
  const [, year, part] = /^(\d{4})(-(?:\d{2}|Q[1-4]))?$/.exec(period ?? "") ?? [];
  return year ? `${Number(year) - 1}${part ?? ""}` : null;
}

/** A series' point at one period, or null where it has no figure for it. */
const pointAt = (points, period) =>
  points.find((p) => p.period === period && Number.isFinite(p.value)) ?? null;

/**
 * What `points` read a year before `period`, or null: at the start of a series,
 * and where the publisher declared a break in between, since the two sides of
 * one are not the same measurement.
 *
 * @param {{period: string, value: number}[]} points
 * @param {string} period
 * @param {string[]} [breaks]  as `breaksIn` finds them
 * @returns {number|null}
 */
export function yearAgo(points, period, breaks = []) {
  const before = yearBefore(period);
  if (!before || breaks.some((b) => b > before && b <= period)) return null;
  return pointAt(points, before)?.value ?? null;
}

/** The periods a publisher flagged `b`: the first on the new side of each break. */
export const breaksIn = (flags) =>
  Object.keys(flags ?? {}).filter((period) => String(flags[period]).includes("b"));

/** A publisher's own change over the year, as the line says it, or null without one. */
export const yearMove = (pct, lang) =>
  Number.isFinite(pct) ? t(COPY.readYearMove, lang, { p: percentSigned(pct, 1, lang) }) : null;

/**
 * Where the line over a chart rests: the newest point every line has a figure
 * for, since two publishers' last months can lie a quarter apart and a line at
 * rest names them all.
 *
 * @param {{points: {period: string, value: number}[]}[]} lines
 * @param {{period: string}[]} [over]  the points a pointer moves through
 */
export function restsAt(lines, over = lines[0].points) {
  const i = over.findLastIndex(({ period }) =>
    lines.every(({ points }) => pointAt(points, period))
  );
  return i < 0 ? over.length - 1 : i;
}

/**
 * The reading at point `i`, in the shape `Plot.svelte` takes.
 *
 * With one line it says what the figure was a year before, unless `aside` says
 * something else there, or is null where a year before is no comparison. Several
 * lines are read against each other, so each is named and none has a second figure.
 *
 * @param {number} i
 * @param {object} chart
 * @param {{points: {period: string, value: number, drawn?: number|null}[],
 *          name?: string, cls?: string, breaks?: string[],
 *          hollow?: (period: string) => boolean}[]} chart.lines
 *   `drawn` is where the line passes a point it carries no reading of its own for
 * @param {{period: string}[]} [chart.over]  the points read, the first line's by default
 * @param {{min: number, max: number}} chart.axis  the scale the marks are placed on
 * @param {(v: number) => string} chart.show  a value in its own unit
 * @param {"bg"|"en"} chart.lang
 * @param {((period: string) => string|null)|null} [chart.aside]
 */
export function readingAt(i, { lines, over = lines[0].points, axis, show, lang, aside }) {
  const { period } = over[i];
  const before = () => {
    const [{ points, breaks }] = lines;
    const value = lines.length > 1 ? null : yearAgo(points, period, breaks);
    return value === null ? null : t(COPY.readYearAgo, lang, { v: show(value) });
  };
  return {
    when: forPeriod(period, lang),
    values: lines.map(({ points, name = "", cls = "", hollow }) => {
      const point = pointAt(points, period);
      const drawn = point?.drawn === undefined ? point?.value : point.drawn;
      return {
        name,
        cls,
        hollow: hollow?.(period) ?? false,
        text: point ? show(point.value) : "—",
        y: Number.isFinite(drawn) ? tickAt(drawn, axis) : null,
      };
    }),
    aside: aside === undefined ? before() : (aside?.(period) ?? null),
  };
}
