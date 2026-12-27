/**
 * Whether the figures on the page are still current.
 *
 * Every payload is judged against ITS OWN cadence and the page's age is taken
 * from the OLDEST of them. Neither is arithmetic, so neither has a formula
 * behind it that a test of `mirror.js` could catch: sixty days is late for a
 * monthly release and exactly normal for a quarterly one, and an age measured
 * from the newest payload reports the panel fresh while the figure a reader is
 * looking at is two quarters behind. A payload that never loaded carries no
 * date at all, and `absent` is its own verdict rather than a silent pass.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_freshness.mjs`; `docs/site.md` §"`src/lib/view/` — one
 * module per subject" says which one a new derived value goes in.
 */

/**
 * Fallback cadence, in days, for a payload whose manifest row states no
 * `cadenceDays` — so a row added without one still gets a verdict, not a pass.
 *
 * The real rule is per payload, in `payloadStatus`. A single site-wide threshold
 * cannot serve three release rhythms: 45 days is a month and a half late for the
 * monthly HICP release and would condemn the quarterly НСИ wage series every
 * quarter.
 */
export const STALE_AFTER_DAYS = 45;

/**
 * How far past its cadence a payload must be before the page raises the banner.
 *
 * Inside the cadence it is fresh; past it merely "due" — the upstream has
 * probably published and we have not fetched — and past this multiple of it a
 * refresh was genuinely skipped. 1.5 puts a monthly payload's alarm at ~46 days,
 * late enough that an ordinary slip in a hand-run refresh is not an alarm.
 */
export const OVERDUE_MULTIPLE = 1.5;

/**
 * Days past its cadence a payload may run before the weekly alert names it.
 *
 * `as_of` is the day a refresh ran, so a healthy payload's age is the gap
 * between two upstream releases plus the time the watcher took to see the
 * second, and neither is the cadence. ЕЦБ and Eurostat released 29 to 33 days
 * apart in autumn 2026, and December's figures follow November's by 36 once
 * the holidays are in between. Held to the cadence itself the alert's one
 * failure in four months was `mortgage` at 32 days, hours after the ЕЦБ
 * published: the calendar's doing, reported as an arm that had stopped.
 *
 * A week is the slip those dates need, and the most the shortest cadence can
 * give: the weekly check names a monthly payload by day 45 at the latest and
 * the page raises its banner on day 47 (`OVERDUE_MULTIPLE` above).
 * What a reader is told is untouched. *Due* still starts at the cadence.
 */
export const RELEASE_SLIP_DAYS = 7;

/** The age, in days, past which `freshness-check.yml` reports a payload. */
export const alertAfterDays = (cadenceDays) => cadenceDays + RELEASE_SLIP_DAYS;

/**
 * Whole days between an ISO date and `now`, or null if there is no date.
 *
 * @param {string | undefined | null} asOf
 * @param {number} now  epoch ms
 * @returns {number | null}
 */
function daysSince(asOf, now) {
  if (!asOf) return null;
  const t = Date.parse(asOf);
  return Number.isFinite(t) ? Math.floor((now - t) / 86400000) : null;
}

/**
 * The calendar day in Bulgaria at `now`, as "YYYY-MM-DD".
 *
 * A statute comes into force at midnight in Sofia, not in the reader's zone
 * and not in UTC, so every "has that day come" question on the site is asked
 * of this. Injected wherever it is used: a function that read the clock itself
 * could not be tested on either side of a boundary.
 *
 * @param {number} [now]  epoch ms
 * @returns {string} "" when `now` is not a time
 */
export function sofiaDay(now = Date.now()) {
  if (!Number.isFinite(now)) return "";
  // en-CA is the locale whose short date IS the ISO one. Made once, for the
  // reason `format.js#formatter` gives: every payload row asks.
  SOFIA_DAY ??= new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Sofia",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return SOFIA_DAY.format(new Date(now));
}
let SOFIA_DAY = null;

/**
 * The day a dated rule is looked up for: the reader's own, or in a build, which
 * has no reader, the day it was built on (`scripts/read-payloads.mjs`, the one
 * place that sets `read_on`). The payload's own day alone would serve a limit
 * or a wage that has ended for as long as its publisher keeps a refresh out.
 *
 * @param {object|null} payload
 * @param {string} today  `sofiaDay` in a reader's tab, "" in a build
 * @returns {string} "" when there is nothing to tell the day by
 */
export function lawDay(payload, today) {
  const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (isDay(today)) return today;
  return [payload?.as_of, payload?.read_on].filter(isDay).sort().at(-1) ?? "";
}

/**
 * One payload's freshness against ITS OWN cadence: fresh, due, or overdue.
 *
 * `absent` is its own verdict rather than a silent pass. A payload that failed
 * to fetch is not fresh, and reporting it as fresh is how a page renders
 * fallback sentinels while claiming today's date.
 *
 * **`lapsesAfter` outranks the cadence.** A cadence measures how long ago we
 * fetched, and a statute is superseded by the calendar however recently it was
 * fetched: on a cadence alone the payroll table is fresh for 366 days from any
 * refresh, across the 1 January on which its own act stops applying. Past that
 * day the row is overdue and says which day, whatever `as_of` is.
 *
 * @param {{as_of?: string} | null} payload
 * @param {number} [cadenceDays]  from the manifest; STALE_AFTER_DAYS if absent
 * @param {number} [now]  epoch ms, injectable for tests
 * @param {string|null} [lapsesAfter]  ISO day, the last one the payload's own
 *   figures apply on; from the manifest row, null for a payload with no such day
 * @returns {{status: "fresh"|"due"|"overdue"|"absent", daysOld: number|null,
 *            cadenceDays: number, lapsedOn: string|null}}
 */
export function payloadStatus(
  payload,
  cadenceDays = STALE_AFTER_DAYS,
  now = Date.now(),
  lapsesAfter = null
) {
  const cadence = Number.isFinite(cadenceDays) && cadenceDays > 0 ? cadenceDays : STALE_AFTER_DAYS;
  const daysOld = daysSince(payload?.as_of, now);
  if (daysOld === null) {
    return { status: "absent", daysOld: null, cadenceDays: cadence, lapsedOn: null };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(lapsesAfter ?? "") && sofiaDay(now) > lapsesAfter) {
    return { status: "overdue", daysOld, cadenceDays: cadence, lapsedOn: lapsesAfter };
  }
  if (daysOld > cadence * OVERDUE_MULTIPLE) {
    return { status: "overdue", daysOld, cadenceDays: cadence, lapsedOn: null };
  }
  const status = daysOld > cadence ? "due" : "fresh";
  return { status, daysOld, cadenceDays: cadence, lapsedOn: null };
}

/**
 * Every payload's row for the data panel, plus the page-level verdict.
 *
 * The one place the site decides how fresh it is, and it decides per payload.
 * `stale` means "some payload is overdue against its own cadence", so a
 * quarterly series 60 days old does not raise it.
 *
 * Both aggregates come back, and they travel with the rows they were computed
 * from so neither can be mistaken for the other:
 *
 * - `oldestAsOf` / `daysOld` — the minimum, because the staleness question is
 *   "is ANYTHING here out of date". The maximum would let one
 *   freshly-republished file stand in for seven stale ones, and `payroll.json`
 *   is hand-maintained and the payload most likely to be refreshed alone.
 * - `newestAsOf` — the most recent refresh, for a sentence about the refresh
 *   rather than about the figures.
 *
 * @param {Record<string, {as_of?: string} | null>} parts  the loadAll() result
 * @param {ReadonlyArray<object>} manifest  PAYLOADS, injectable for tests
 * @param {number} [now]  epoch ms, injectable for tests
 * @returns {{rows: Array<object>, oldestAsOf: string, newestAsOf: string,
 *            daysOld: number, stale: boolean, overdue: Array<object>,
 *            missing: Array<object>}}
 */
export function dataAge(parts, manifest = [], now = Date.now()) {
  const rows = manifest.map((entry) => {
    const payload = parts?.[entry.key] ?? null;
    const { status, daysOld, cadenceDays, lapsedOn } = payloadStatus(
      payload,
      entry.cadenceDays,
      now,
      entry.lapsesAfter?.(payload) ?? null
    );
    return {
      key: entry.key,
      file: entry.file,
      name: entry.name,
      feeds: entry.feeds,
      status,
      daysOld,
      cadenceDays,
      lapsedOn,
      asOf: payload?.as_of ?? null,
      refPeriod: entry.refPeriod?.(payload) ?? null,
      refPeriodIsDayDate: entry.refPeriodIsDayDate === true,
      refPeriodsBeside: entry.refPeriodsBeside?.(payload) ?? [],
      source: payload?.source ?? null,
      // The extract where the file names one: the table behind `source_url`
      // opens on another unit for every country, whatever its address asks.
      sourceUrl: entry.sourceUrl?.(payload) ?? payload?.api_url ?? payload?.source_url ?? null,
      sourceUrlBg: payload?.source_url_bg ?? null,
    };
  });

  const dates = rows
    .map((r) => r.asOf)
    .filter(Boolean)
    .sort();
  const today = new Date(now).toISOString().slice(0, 10);
  const oldestAsOf = dates[0] ?? today;
  const newestAsOf = dates[dates.length - 1] ?? today;

  return {
    rows,
    oldestAsOf,
    newestAsOf,
    daysOld: daysSince(oldestAsOf, now) ?? 0,
    stale: rows.some((r) => r.status === "overdue"),
    overdue: rows.filter((r) => r.status === "overdue"),
    missing: rows.filter((r) => r.status === "absent"),
  };
}

/**
 * What a page owes a reader about its own data — BOTH ways a figure can be
 * unreliable, decided once.
 *
 * `dataAge` has returned `overdue` and `missing` side by side all along, and
 * four surfaces each reached for `.overdue` and none for `.missing`. So a
 * payload that failed to fetch raised nothing anywhere: the calculator's banner
 * counted the late ones, `/how/`, `/market/` and `/credit/` named them, and a
 * 404 on `house_market.json` took nine of `/market/`'s eighteen tables off the
 * page under a heading promising them, with no line anywhere saying so.
 *
 * The two are one question — "is anything here not what it should be" — and
 * splitting it across the call sites is what let three of four answer half of
 * it. This returns both lists together and `DataLate` takes the whole object,
 * so a surface cannot render one state and drop the other.
 *
 * **`ready` is a parameter and not a default.** Before `loadAll` resolves every
 * payload is `absent`, which is this function's own alarm condition — so a
 * caller that does not say whether the fetch has finished would flash "13
 * datasets did not load" on every first paint, on every page. Naming it is what
 * makes forgetting it visible here rather than in a reader's tab.
 *
 * @param {object} args
 * @param {ReturnType<typeof dataAge>|null} args.age
 * @param {boolean} args.ready  whether `loadAll` has resolved
 * @returns {{late: Array<object>, lateSince: string, gone: Array<object>, count: number,
 *            show: boolean}} `lateSince` is the oldest fetch among the late ones: a
 *            yearly payload fetched before them and on time dates none of this
 */
export function dataNotice({ age, ready }) {
  if (!ready) return { late: [], lateSince: "", gone: [], count: 0, show: false };
  const late = age?.overdue ?? [];
  const lateSince =
    late
      .map((r) => r.asOf)
      .filter(Boolean)
      .sort()[0] ?? "";
  const gone = age?.missing ?? [];
  const count = late.length + gone.length;
  return { late, lateSince, gone, count, show: count > 0 };
}
