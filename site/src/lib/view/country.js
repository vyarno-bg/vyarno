/**
 * The figures `/how/` renders with nobody in them.
 *
 * Everything here answers a question about Bulgaria rather than about the
 * person reading. That is what lets the page render with no input on it at all
 * — and, because none of these can take a reader's own figure as an argument,
 * what keeps it on the right side of P1 and P2 by construction rather than by
 * review. The wrong numbers are anchoring the pay ladder on one област's
 * average instead of the country's, a wedge rung that misses the insurance
 * ceiling so the curve's peak falls off the table, a citation taken from a
 * publisher that does not own the figure, and a city's trend drawn from
 * another city's series.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_country.mjs`; `docs/site.md` §"`src/lib/view/` — one
 * module per subject" says which one a new derived value goes in.
 */

import { COPY, t } from "../content.js";
import { nsiPages } from "../data.js";
import { periodLong } from "../format.js";
import {
  SALARY_LADDER_CUTS,
  bgMarginalRatePct,
  bgNetSalary,
  bgTaxWedge,
  buildLadder,
  composeLadder,
  flooredCuts,
  homeYears,
  payrollParams,
  rateFor,
} from "../mirror.js";
import { EURO_BASE_YEAR, atMonth, euroWindow } from "./basket.js";
import { UNITS, both, pointsOf, ranks, series } from "./card.js";
import { SECTOR_TOTAL_KEY } from "./payroll.js";
import { breaksIn, yearBefore } from "./reading.js";
import { cityRow, payIsPreliminary, regionQuarter } from "./region.js";

/**
 * The COUNTRY's average gross wage: НСИ's all-activities «Общо» row, selected
 * out of `sector_salary.json` the same way `regionQuarter` selects an област's.
 *
 * WHY THIS EXISTS BESIDE `regionQuarter`
 *
 * Two figures on the page answer two different questions and only one of them
 * is about where the reader lives. The wage comparator asks "what does the
 * average person in YOUR област take home", and takes an област. The percentile
 * ladder asks "where does this pay sit among everyone earning one", and the
 * only earnings DISPERSION anybody publishes for Bulgaria is national — so the
 * level it is re-levelled onto has to be national too, or the two halves of one
 * multiplication describe two different populations.
 *
 * `mirror.js#composeLadder` divides this by `shape.ses_mean`, which is
 * Eurostat's mean over the whole country. НСИ's «Общо» is the mean over the
 * whole country. That is the like-for-like pair, and any one област in this
 * position asserts that its own dispersion matches the national one — which
 * nothing measures (`docs/sources/eurostat.md` §"Salary distribution").
 *
 * **The all-activities row is not a sector**, which is why `sectorOptions`
 * drops it from the picker and `sectorComparison` refuses it by name. It is the
 * one place in the app that row is what is wanted, and it is wanted precisely
 * because it is not one activity.
 *
 * Selected, never computed, for the reason `regionQuarter` carries: НСИ's
 * §2.1.1 forbids distributing производни произведения, so the level on screen
 * has to be a cell they printed (docs/legal.md §НСИ).
 *
 * @param {{ref_period?: string, is_preliminary?: boolean,
 *          sectors?: Array<{en_name?: string, value_eur?: number,
 *          series_by_period?: Record<string, number>}>} | null | undefined} payload
 * @returns {{value: number, refPeriod: string, isPreliminary: boolean}} zeroed
 *          when the row or the payload is not there
 */
export function nationalQuarter(payload) {
  const empty = { value: 0, refPeriod: "", isPreliminary: false };
  const rows = Array.isArray(payload?.sectors) ? payload.sectors : [];
  const row = rows.find((s) => s?.en_name === SECTOR_TOTAL_KEY);
  if (!row) return empty;

  const isPreliminary = Boolean(payload?.is_preliminary);
  const series = row.series_by_period ?? {};
  const quarters = Object.keys(series).filter(
    (k) => /^\d{4}-Q[1-4]$/.test(k) && typeof series[k] === "number"
  );

  if (typeof row.value_eur === "number" && /^\d{4}-Q[1-4]$/.test(payload?.ref_period ?? "")) {
    return { value: row.value_eur, refPeriod: payload.ref_period, isPreliminary };
  }
  if (!quarters.length) return empty;
  const refPeriod = quarters.sort()[quarters.length - 1];
  return { value: series[refPeriod], refPeriod, isPreliminary };
}

/**
 * The «Общо» row itself, for the surface that shows its quarterly cells.
 *
 * `/how/` prints НСИ's own series a year to a row, and it prints the country's
 * because the ladder above it is anchored on the country's. One selector, so
 * the table and the anchor cannot end up describing different rows.
 *
 * @param {{sectors?: Array<{en_name?: string}>} | null | undefined} payload
 * @returns {object|null}
 */
export function nationalRow(payload) {
  const rows = Array.isArray(payload?.sectors) ? payload.sectors : [];
  return rows.find((s) => s?.en_name === SECTOR_TOTAL_KEY) ?? null;
}

/**
 * The gross salaries the wedge table is evaluated at, EUR/month.
 *
 * Round numbers on either side of the insurance ceiling, chosen so the shape
 * of the curve is legible from four rows: flat below the cap, falling above
 * it. They are not defaults for anything a reader types (P7 is about those) —
 * nothing on `/how/` takes an input.
 */
export const WEDGE_LADDER_LEVELS = Object.freeze([1000, 2000, 3000, 5000]);

/**
 * The act that prints one payroll figure, or null where the payload names none.
 * Half a citation is none: ДВ's archive is searched by the issue and its date.
 *
 * @typedef {{issue:number, date:string, url:string|null}} Act
 * @param {object|undefined} source  one of payroll.json's `*_source` blocks
 * @returns {Act|null}
 */
function ownAct(source) {
  return Number.isInteger(source?.gazette_issue) && source.gazette_date
    ? { issue: source.gazette_issue, date: source.gazette_date, url: source.source_url || null }
    : null;
}

/**
 * What the tax wedge takes at a ladder of gross salaries — the SYSTEM's curve.
 *
 * A PERSONAL wedge rate is closed on any shareable surface
 * (docs/principles.md P2: below the ceiling the effective rate is a constant
 * and says nothing about the reader, and above it the rate falls with every
 * extra euro, so it names the salary). This function carries no personal
 * figure at all — published parameters evaluated at round numbers nobody typed
 * — which is the one version of it the closed list leaves open, in as many
 * words.
 *
 * **The ceiling is always a rung**, for the reason `mirror.js#bgTaxWedge`
 * forces it into its own sample: the curve's only kink is there, and a table
 * that steps over it describes a straight line.
 *
 * It takes the PUBLISHED payroll payload rather than a params object, under
 * the same constraint as `payslipPanel` — a caller who
 * cannot hand over rates cannot hand over last year's.
 *
 * **Each figure travels with the act that prints it.** ЗБДОО sets the ceiling
 * and neither the tax nor the minimum wage, so a set's one issue is wrong for
 * two of the four. `ceilingGazette`, `incomeTaxGazette` and `minWageGazette`
 * are each figure's own, with the link to the material itself, because ДВ's
 * permalinks cannot be built from an issue number. `gazetteIssue` stands in for
 * the ceiling's alone, and is null with its date where the set comes from
 * several acts; any other figure without an act is dated by its year.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {ReadonlyArray<number>} [args.grossLevels]  EUR/month
 * @returns {{effectiveYear:number|null, maxInsurable:number,
 *            contributionRatePct:number, incomeTaxRatePct:number,
 *            minWageGross:number, gazetteIssue:number|null,
 *            gazetteDate:string, ceilingGazette:Act|null,
 *            incomeTaxGazette:Act|null, minWageGazette:Act|null,
 *            rungs:Array<{gross:number, net:number, deductions:number,
 *                         effectivePct:number, marginalPct:number,
 *                         atCeiling:boolean, overCeiling:boolean}>}|null}
 *            null with no payroll set
 */
export function systemWedgeLadder({ payroll, grossLevels = WEDGE_LADDER_LEVELS }) {
  const params = payrollParams(payroll);
  if (!params) return null;
  const levels = [...new Set([...grossLevels, params.maxInsurable])].sort((a, b) => a - b);
  return {
    effectiveYear: payroll?.effective_year ?? null,
    // Both or neither, decided here rather than in the template: the pipeline
    // refuses to publish half a citation, and a caption reading «бр. 68 от —»
    // is the one shape that would survive a payload edited by hand.
    gazetteIssue:
      Number.isInteger(payroll?.gazette_issue) && payroll.gazette_date
        ? payroll.gazette_issue
        : null,
    gazetteDate: (Number.isInteger(payroll?.gazette_issue) && payroll?.gazette_date) || "",
    maxInsurable: params.maxInsurable,
    contributionRatePct: 100 * params.totalEmployeeRate,
    incomeTaxRatePct: 100 * params.incomeTaxRate,
    minWageGross: params.minWageGross,
    ceilingGazette: ownAct(payroll?.max_insurable_income_source),
    incomeTaxGazette: ownAct(payroll?.income_tax_rate_source),
    minWageGazette: ownAct(payroll?.min_wage_gross_source),
    rungs: levels.map((gross) => {
      const { net, effectiveRatePct } = bgNetSalary(gross, params);
      return {
        gross,
        net,
        deductions: gross - net,
        effectivePct: effectiveRatePct,
        marginalPct: bgMarginalRatePct(gross, params),
        atCeiling: gross === params.maxInsurable,
        overCeiling: gross > params.maxInsurable,
      };
    }),
  };
}

/**
 * The wedge curve with nobody standing on it.
 *
 * `systemWedgeLadder` above answers this section's question in figures a
 * reader can quote; this answers it in the one thing five rows cannot carry —
 * the SHAPE. The finding is that the share the state takes holds flat up to
 * the insurance ceiling and falls above it, and a reader made to hold five
 * effective rates in their head to see that is being asked to do the drawing.
 *
 * **It has no `pay` parameter, on purpose.** A PERSONAL effective rate inverts
 * to the salary above the ceiling and is closed on every shareable surface
 * (P2); the system's own curve is the version `docs/principles.md`'s closed
 * list leaves open by name.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @returns {{capGross:number, peakEffectivePct:number, marginalBelowPct:number,
 *            marginalAbovePct:number,
 *            points:Array<{gross:number, effectivePct:number,
 *                          marginalPct:number}>}|null}  null with no payroll set
 */
export function wedgeCurve({ payroll }) {
  const params = payrollParams(payroll);
  return params && bgTaxWedge({ params });
}

/**
 * The earnings ladder as rows, with each rung saying whether it was surveyed.
 *
 * `mirror.js#composeLadder` re-levels Eurostat's SES dispersion onto НСИ's
 * latest national quarter and `buildLadder` converts each rung to net; this
 * pairs the two with the cut each belongs to, so a template never has to know
 * that index 5 is the median.
 *
 * **The anchor is the country's average, and it may not become an област's.**
 * The dispersion this re-levels is national — SES publish D1, the median and D9
 * for Bulgaria and nothing below that, at any vintage, from any publisher — so
 * a level from one област would multiply a national spread by a local mean and
 * call the result that област's ranking. Nothing on screen would reveal it: a
 * rescaled ladder is still a monotonic ladder, and every rung on it is still a
 * plausible Bulgarian wage. `docs/sources/eurostat.md` §"Salary distribution"
 * is where the pair is argued.
 *
 * **`surveyed` is the honest half.** SES publishes three points for Bulgaria —
 * D1, the median and D9 — and every other rung between them is interpolated
 * piecewise-lognormal. Rendered in one voice, an interpolation reads as a
 * measurement.
 *
 * **A rung the statutory floor replaced is neither, and it is one of the three
 * surveyed ones.** D1 re-levels under the minimum wage today, so what P10
 * publishes is the minimum wage; `mirror.js#flooredCuts` says which cuts that
 * happened to, and such a rung carries `atMinWage` and loses `surveyed`.
 * Leaving it surveyed credits Eurostat with a figure out of the ЗБДОО.
 *
 * The anchor's provenance comes from the НСИ payload and the shape's from the
 * Eurostat one, never the other way round: copying НСИ's url and period into a
 * Eurostat payload is what `no НСИ payload carries a second publisher's
 * figures` forbids, and reading them back out crosswise would undo it on the
 * page.
 *
 * @param {object} args
 * @param {object|null} args.salaryDist   data.salaryDist (salary_dist.json)
 * @param {object|null} args.sectorSalary data.sectorSalary (sector_salary.json),
 *                                        for its all-activities «Общо» row
 * @param {object|null} args.payroll      data.payroll (payroll.json)
 * @returns {{anchorGross:number, anchorPeriod:string, anchorUrl:{bg:string, en:string},
 *            anchorIsPreliminary:boolean, shapeYear:string, shapeUrl:string,
 *            rungs:Array<{cut:number, gross:number, net:number,
 *                         surveyed:boolean, atMinWage:boolean}>}}
 */
export function payLadder({ salaryDist, sectorSalary, payroll }) {
  const params = payrollParams(payroll);
  const anchor = nationalQuarter(sectorSalary);
  const gross = params ? composeLadder(salaryDist, anchor.value, params) : {};
  const net = params ? buildLadder(salaryDist, anchor.value, params) : [];
  const floored = params ? flooredCuts(salaryDist, anchor.value, params) : new Set();
  return {
    anchorGross: anchor.value,
    anchorPeriod: anchor.refPeriod,
    anchorIsPreliminary: anchor.isPreliminary,
    anchorUrl: nsiPages(sectorSalary),
    shapeYear: String(salaryDist?.shape?.ref_year ?? ""),
    // The query and not the table's page: that one opens on the mean pay for
    // every working time, a different figure under the same name.
    shapeUrl: salaryDist?.shape?.api_url ?? salaryDist?.shape?.source_url ?? "",
    rungs: SALARY_LADDER_CUTS.map((cut, i) => ({
      cut,
      gross: gross[`P${cut}`] ?? 0,
      net: net[i] ?? 0,
      surveyed: SES_SURVEYED_CUTS.includes(cut) && !floored.has(cut),
      atMinWage: floored.has(cut),
    })),
  };
}

/** The three cuts SES publishes for BG; every rung between them is modelled. */
const SES_SURVEYED_CUTS = Object.freeze([10, 50, 90]);

/**
 * What a median Sofia flat costs, priced against the Sofia average wage.
 *
 * The reader's own version of this is the home block on `/`; this is the
 * country's, so both ends are published figures and there is no argument
 * through which a typed salary could reach it. That is deliberate: a page with
 * no inputs must not grow one by accident, and the same sentence built from
 * `householdNet` would be a claim about somebody.
 *
 * The wage goes through `regionQuarter` — НСИ's own published quarter, selected
 * rather than derived (docs/legal.md §НСИ) — and then through `bgNetSalary`,
 * because `homeYears` is a statement about take-home and a gross would flatter
 * it by about a fifth.
 *
 * `m2` is passed rather than assumed: the size is an assumption the page has to
 * state next to the number, and a function that picked its own would let the
 * page print a price without saying what it is a price of.
 *
 * @param {object} args
 * @param {object|null} args.cityPrice   data.cityPrice (city_price.json)
 * @param {string} args.cityCode          which град the €/m² is read from
 * @param {object|null} args.regionSalary  data.regionSalary (region_salary.json)
 * @param {string} args.regionCode        which област the wage is read from
 * @param {object|null} args.payroll      data.payroll (payroll.json)
 * @param {number} args.m2                floor area the price is quoted for
 * @returns {{eurPerM2:number, eurPerM2Min:number, eurPerM2Max:number,
 *            m2:number, price:number, grossMonthly:number,
 *            netMonthly:number, wagePeriod:string, years:number,
 *            sourceUrl:string,
 *            nDistricts:number, sinceBaselinePct:number, baselineYear:number,
 *            trendPublishable:boolean}}
 */
export function cityHomeAtAverageWage({
  cityPrice,
  cityCode,
  regionSalary,
  regionCode,
  payroll,
  m2,
}) {
  const city = cityRow(cityPrice, cityCode);
  const eurPerM2 = city?.eur_per_m2_median ?? 0;
  // The cheapest and dearest district of THIS city. They are fields on the
  // city's row, and a caller reaching for them on the envelope gets undefined
  // — which `integer()` renders as an em dash, so the card draws «— – — €»
  // and looks like a payload that has not loaded rather than a read that
  // missed. That is the shape the country page shipped with.
  const eurPerM2Min = city?.eur_per_m2_min ?? 0;
  const eurPerM2Max = city?.eur_per_m2_max ?? 0;
  const anchor = regionQuarter(regionSalary, regionCode);
  const params = payrollParams(payroll);
  const netMonthly = params ? bgNetSalary(anchor.value, params).net : 0;
  const price = eurPerM2 > 0 && m2 > 0 ? eurPerM2 * m2 : 0;
  return {
    eurPerM2,
    eurPerM2Min,
    eurPerM2Max,
    m2,
    price,
    grossMonthly: anchor.value,
    netMonthly,
    wagePeriod: anchor.refPeriod,
    // **THIS city's page at имот.bg**, which is where the district rows the
    // median was taken across actually are.
    //
    // Read off the row rather than held as a constant beside the cards, and
    // for София the two are the same string today: имот.bg's bare
    // `/sredni-ceni` IS that city's page and `prodazhbi-sofiya` 302s to it
    // (`sources/imot.py`). So this changes no link a reader follows now, and
    // that is the case worth naming — a constant that happens to be right for
    // the one city a page shows is a copy of somebody else's routing, and it
    // goes wrong silently, at whichever of the two moves first: имот.bg
    // giving София a path of its own, or this page taking its reference city
    // from anywhere but a hard-coded София. Both leave a link that still
    // resolves, to a page that does not carry the number above it.
    sourceUrl: city?.source_url ?? "",
    // Zero, not `homeYears`' own `Infinity`. That sentinel is right for the
    // home block, which is drawn against a salary field a reader may have
    // emptied; here a missing end means a payload did not load, and every
    // other field in this object reports that as 0. One sentinel per object,
    // so a template gates on the figure rather than on which kind of nothing
    // it got.
    years: price > 0 && netMonthly > 0 ? homeYears(price, netMonthly) : 0,
    // Through `cityTrend`, so this page and the calculator cannot read
    // different ends of the same array — or, as they did, the same end of two
    // different cities'.
    ...cityTrend(cityPrice, cityCode),
  };
}

/**
 * One city's trend line — which year it is measured from, how far it has moved
 * since, and whether the run behind that is long enough to say so.
 *
 * **One selection, because the two ENDS of the array are a one-character
 * difference.** `.at(-1)` against `[0]` is the rise since the baseline against
 * the baseline level itself, and `docs/site.md` §"A correct formula fed the
 * wrong number" is why that decision may not live in a `$derived`. It is here
 * so the housing card on `/` and the country example on `/how/` cannot read
 * different ends of the same city's history — and so neither can read a
 * different CITY's, which is the failure it was extracted after: the
 * calculator took these two off the country page's reference city and printed
 * them on the reader's card, so every city but София showed София's baseline
 * year and София's +232% beside its own €/m², under its own name, with the
 * chart's end labels correctly its own.
 *
 * Both figures come off the city's own row rather than off the array beside
 * it, and `validate_city_price` holds the two equal, so a surface showing the
 * headline and a surface showing the series cannot disagree.
 *
 * @param {object|null} cityPrice  data.cityPrice (city_price.json)
 * @param {string} code
 * @returns {{sinceBaselinePct:number, baselineYear:number,
 *            trendPublishable:boolean, nDistricts:number}}
 */
export function cityTrend(cityPrice, code) {
  const city = cityRow(cityPrice, code);
  return {
    sinceBaselinePct: city?.since_baseline_median_pct ?? 0,
    baselineYear: city?.baseline_year ?? 0,
    // Whether the run behind that percentage is long enough to say «since
    // YEAR» in the voice of a trend. Decided in the pipeline, over the whole
    // series, rather than by each surface counting rows and reaching its own
    // conclusion — `sources/imot.py#MIN_TREND_YEARS` carries the threshold and
    // why «+4% от 2024» in that voice is the wrong claim rather than a small
    // one.
    trendPublishable: Boolean(city?.trend_publishable),
    nDistricts: city?.n_districts ?? 0,
  };
}

/**
 * A payload's `series_by_period` as an ordered list of cells.
 *
 * Selection and ordering, and deliberately nothing else. НСИ's payloads carry
 * these series, and their licence forbids distributing производни и сборни
 * произведения (docs/legal.md §НСИ, §2.1.1), so the quarterly series may be
 * shown cell by cell and may not be averaged, rebased or differenced on the
 * way to the screen — including the innocent-looking "and that is +X% since
 * 2020". There is no argument here that would let a caller ask for one.
 *
 * "YYYY-Qn" and "YYYY-MM" both sort lexicographically as chronologically for
 * any four-digit year, which is why one comparator serves every payload.
 *
 * @param {{series_by_period?: Record<string, number>}|null} payload
 * @returns {Array<{period: string, value: number}>} oldest first
 */
export function seriesCells(payload) {
  const series = payload?.series_by_period ?? {};
  return Object.keys(series)
    .filter((k) => typeof series[k] === "number")
    .sort()
    .map((period) => ({ period, value: series[period] }));
}

/** The four columns a quarterly grid has, in order. */
export const QUARTERS = Object.freeze(["Q1", "Q2", "Q3", "Q4"]);

/**
 * A quarterly series as one row per year, four cells wide.
 *
 * Layout, not arithmetic: the same cells `seriesCells` returns, placed in the
 * column their quarter names. A quarterly series long enough to be worth
 * showing is a column of twenty-five one-number rows, which is a scroll box or
 * a page nobody reaches the end of; seven rows of four is the whole of it at
 * once. **Nothing is combined on the way** — the НСИ licence forbids
 * distributing производни и сборни произведения (docs/legal.md §НСИ, §2.1.1),
 * so a year row is four published cells side by side and never their average,
 * however naturally a fifth column would sit there.
 *
 * A quarter with no cell is `null` rather than absent, so a year with a
 * publication still to come renders four columns with a gap in it instead of a
 * short row that reads as a different year's shape.
 *
 * @param {{series_by_period?: Record<string, number>}|null} payload
 * @returns {Array<{year: string, cells: Array<{period: string, value: number}|null>}>}
 *   oldest year first
 */
export function quarterGrid(payload) {
  const byYear = new Map();
  for (const cell of seriesCells(payload)) {
    const match = /^(\d{4})-(Q[1-4])$/.exec(cell.period);
    if (!match) continue;
    const [, year, quarter] = match;
    if (!byYear.has(year)) byYear.set(year, { year, cells: QUARTERS.map(() => null) });
    byYear.get(year).cells[QUARTERS.indexOf(quarter)] = cell;
  }
  // `seriesCells` sorts, and a Map keeps insertion order, so the years arrive
  // oldest first without a second comparator to keep in step with the first.
  return [...byYear.values()];
}

/**
 * The unemployment rate as a series, for the curve beside the figure.
 *
 * **The axis floors at zero and the whole point is that it can.** Cropped to
 * its own band, a fall reads as unemployment approaching nothing whatever the
 * numbers are; against zero it reads as the fraction of the old rate it
 * actually is. This is a rate, so zero means something — and the deeper the
 * window, the further apart those two pictures get.
 *
 * `trough` is carried beside `peak` because the two are the whole shape. Both
 * come off the points rather than out of the prose, so nothing recomputes a
 * sentence — and neither one is fixed at an end of the series: the peak can sit
 * in the first month and the trough in the last, which is what a caption
 * naming either by year would get wrong the moment the window moved.
 *
 * `breaks` are the months the publisher flagged `b`, a break in their own
 * series. A chart drawing one unbroken line across a declared break has made a
 * claim on their behalf that they declined to make. The first point is excluded
 * because a break at the start of a window is not a break within the line.
 *
 * Its own measurement of a `{period: value}` map rather than an import of
 * `view/market.js#plotSeries`, which is the same arithmetic: that module is 967
 * lines about the property market and `/how/` fetches none of its payloads, so
 * an import here is that whole module in this page's bundle for one reducer.
 *
 * @param {{series_by_period?: Record<string, number>,
 *          status_by_period?: Record<string, string>, source_url?: string}|null} payload
 * Each point carries the publisher's own flag, as published, for the table
 * and the file that print the series cell by cell.
 *
 * @returns {{points: Array<{period: string, value: number, flag: string}>,
 *            min: number, max: number, peak: object|null, trough: object|null,
 *            latest: object|null, from: string|null, to: string|null,
 *            breaks: Array<{period: string, i: number}>, sourceUrl: string|null,
 *            datasets: string}|null} null below two points, where there is no
 *            line to draw
 */
export function unemploymentHistory(payload) {
  const points = seriesCells(payload);
  if (points.length < 2) return null;
  const values = points.map((p) => p.value);
  const flags = payload?.status_by_period ?? {};
  return {
    points: points.map((p) => ({ ...p, flag: String(flags[p.period] ?? "") })),
    min: Math.min(0, ...values),
    max: Math.max(0, ...values),
    peak: points.reduce((best, p) => (best.value >= p.value ? best : p)),
    trough: points.reduce((worst, p) => (worst.value <= p.value ? worst : p)),
    latest: points[points.length - 1],
    from: points[0].period,
    to: points[points.length - 1].period,
    breaks: points
      .map((p, i) => ({ period: p.period, i }))
      .filter(({ period, i }) => i > 0 && String(flags[period] ?? "").includes("b")),
    sourceUrl: payload?.source_url ?? null,
    datasets: datasetIds(payload?.dataset),
  };
}

/**
 * The Eurostat datasets a payload names, as a downloaded file's head lists
 * them: the id alone, without the dimension filters or the `+` the pipeline
 * keys a joined read by, each once.
 *
 * @param {...(string|null|undefined)} names  `dataset` fields as published
 * @returns {string}  ids separated by a space; empty where none is named
 */
export function datasetIds(...names) {
  const ids = names
    .flatMap((name) => String(name ?? "").split(/[+\s]+/))
    .map((name) => name.split(":")[0])
    .filter((id) => /^[a-z0-9_]+$/.test(id));
  return [...new Set(ids)].join(" ");
}

/**
 * The year the newest inflation figure is for, which `/how/` names in its title.
 *
 * @param {{ref_period?: string}|null} payload  data.hicpHeadline
 * @returns {string|null}
 */
export const inflationYear = (payload) => /^\d{4}/.exec(payload?.ref_period ?? "")?.[0] ?? null;

/**
 * Inflation for each calendar year, December on December, for the columns in
 * §инфлацията.
 *
 * **Ours, and said so under the chart.** `index_by_year` is Eurostat's own
 * December reading of each year, unmodified; a year's rate is one of those
 * divided by the one before, which is derivation, and their terms permit it
 * where it is disclosed (docs/legal.md §Eurostat). A year whose previous
 * December is missing gets no column rather than a rate over two years.
 *
 * The year still running has no December, so `open` is Eurostat's own rate for
 * its newest month: twelve months like every other column, and the figure in the
 * news, with the same month's a year before in `yearAgo`. `drawn` is the chart,
 * that column on the end of the years.
 *
 * @param {{index_by_year?: Record<string, number>, api_url_index?: string,
 *          source_url?: string}|null} payload  data.hicpHeadline
 * Each point carries its own December reading beside the rate, so the table
 * under the chart puts the published cell next to the figure made from it.
 *
 * @returns {{points: Array<{period: string, value: number, december: number}>,
 *            min: number, max: number, peak: object, trough: object,
 *            latest: object, from: string, to: string,
 *            index: Array<{period: string, value: number}>, apiUrl: string|null,
 *            open: {period: string, value: number, month: string, from: string,
 *                   yearAgo: number|null, apiUrl: string|null}|null,
 *            drawn: {points: Array<object>, min: number, max: number},
 *            sourceUrl: string|null, datasets: string, base: number|null}|null}
 *            null below two years; `base` is the year the index is 100 in
 */
export function inflationByYear(payload) {
  const byYear = payload?.index_by_year ?? {};
  const years = Object.keys(byYear)
    .filter((y) => /^\d{4}$/.test(y) && byYear[y] > 0)
    .sort();
  const points = years.flatMap((y) => {
    const before = byYear[String(Number(y) - 1)];
    return before > 0
      ? [{ period: y, value: 100 * (byYear[y] / before - 1), december: byYear[y] }]
      : [];
  });
  if (points.length < 2) return null;
  const values = points.map((p) => p.value);
  const month = String(payload?.ref_period ?? "");
  const rate = payload?.headline_rate_pct;
  const open =
    month.slice(0, 4) > points[points.length - 1].period && Number.isFinite(rate)
      ? {
          period: month.slice(0, 4),
          value: rate,
          month,
          from: yearBefore(month),
          yearAgo: payload?.rate_by_period?.[yearBefore(month) ?? ""] ?? null,
          apiUrl: payload?.api_url ?? null,
        }
      : null;
  return {
    points,
    open,
    drawn: {
      points: open ? [...points, open] : points,
      min: Math.min(0, ...values, open?.value ?? 0),
      max: Math.max(0, ...values, open?.value ?? 0),
    },
    min: Math.min(0, ...values),
    max: Math.max(0, ...values),
    peak: points.reduce((best, p) => (best.value >= p.value ? best : p)),
    trough: points.reduce((worst, p) => (worst.value <= p.value ? worst : p)),
    latest: points[points.length - 1],
    from: points[0].period,
    to: points[points.length - 1].period,
    index: years.map((period) => ({ period, value: byYear[period] })),
    apiUrl: payload?.api_url_index ?? null,
    sourceUrl: payload?.source_url ?? null,
    datasets: datasetIds(payload?.dataset),
    base: payload?.index_base_year ?? null,
  };
}

/**
 * How far prices have moved since the last December before the euro: the
 * all-items index, read the way the calculator reads its since-the-euro window
 * (`view/basket.js#euroWindow`), so the two cannot name different months.
 *
 * @param {object|null} payload  data.hicpHeadline
 * @returns {{value: number, from: string, to: string, apiUrl: string|null,
 *            sourceUrl: string|null}|null} null where either reading is missing
 */
export function pricesSinceEuro(payload) {
  const window = euroWindow(payload ? [payload] : []);
  if (!window) return null;
  return {
    value: rateFor(payload, EURO_BASE_YEAR),
    ...window,
    apiUrl: payload.api_url_index ?? null,
    sourceUrl: payload.source_url ?? null,
  };
}

/**
 * What `/how/` answers with: which published field feeds its opening sentence
 * and the answer over each section.
 *
 * **Every comparison is a second selected cell, never a computed change.** The
 * wage is НСИ's and their §2.1.1 forbids distributing a figure derived from
 * theirs (docs/legal.md §НСИ), so «a year earlier» is the cell they printed for
 * that quarter, and unemployment follows it. A year-ago month on the far side
 * of a break Eurostat declared in their own series is no comparison, and is
 * left out.
 *
 * @param {{hicpHeadline?: object|null, sectorSalary?: object|null,
 *          unemployment?: object|null}} payloads
 */
export function countryFirstScreen({
  hicpHeadline = null,
  sectorSalary = null,
  unemployment = null,
} = {}) {
  const rate = hicpHeadline?.headline_rate_pct;

  const wage = nationalQuarter(sectorSalary);
  const wageBefore = nationalRow(sectorSalary)?.series_by_period?.[yearBefore(wage.refPeriod)];

  const jobless = unemploymentHistory(unemployment);
  const joblessAgo = yearBefore(unemployment?.ref_period);
  const joblessBefore = unemployment?.series_by_period?.[joblessAgo ?? ""];
  const broken = (jobless?.breaks ?? []).some(
    (b) => b.period > joblessAgo && b.period <= unemployment.ref_period
  );

  return {
    inflation: Number.isFinite(rate)
      ? {
          value: rate,
          refPeriod: String(hicpHeadline.ref_period ?? ""),
          isFlash: Boolean(hicpHeadline.is_flash),
          sourceUrl: hicpHeadline.source_url ?? null,
          apiUrl: hicpHeadline.api_url ?? null,
        }
      : null,
    sinceEuro: pricesSinceEuro(hicpHeadline),
    wage:
      wage.value > 0
        ? {
            ...wage,
            yearAgo: Number.isFinite(wageBefore)
              ? {
                  value: wageBefore,
                  refPeriod: yearBefore(wage.refPeriod),
                  isPreliminary: payIsPreliminary(sectorSalary, yearBefore(wage.refPeriod)),
                }
              : null,
          }
        : null,
    unemployment:
      jobless && Number.isFinite(unemployment?.value)
        ? {
            value: unemployment.value,
            refPeriod: String(unemployment.ref_period ?? ""),
            yearAgo:
              Number.isFinite(joblessBefore) && !broken
                ? { value: joblessBefore, refPeriod: joblessAgo }
                : null,
          }
        : null,
  };
}

/**
 * What 100 € bought a year ago costs now: the headline rate as an amount, for a
 * reader to whom a percentage of a price level says nothing.
 *
 * @param {object|null} hicpHeadline  data.hicpHeadline (hicp_headline.json)
 * @returns {{now:number, from:string, to:string}|null}
 */
export function hundredAYearOn(hicpHeadline) {
  const rate = hicpHeadline?.headline_rate_pct;
  const from = yearBefore(hicpHeadline?.ref_period);
  return Number.isFinite(rate) && from
    ? { now: cents(100 + rate), from, to: hicpHeadline.ref_period }
    : null;
}

const cents = (x) => Math.round(x * 100) / 100;

/** The row of ten is drawn this much taller than the last pay it can name. */
const HEADROOM = 1.12;

/**
 * Ten people standing in a row from the lowest pay to the highest, one for each
 * tenth of everyone in work.
 *
 * Each of the first nine is said by the pay their tenth ends at, a rung of
 * `payLadder`. **The last tenth ends nowhere**, so that person has no pay of
 * their own, only the one they are over, and is drawn to the top of the plot.
 *
 * Heights are percent of the plot.
 *
 * **`underAverage` counts only the people the rungs put wholly under the
 * average**, so it is an «at least»: the average falls somewhere inside the next
 * tenth and nothing published says where. It compares gross with gross, the
 * basis НСИ print the average in.
 *
 * @param {object} args
 * @param {object} args.ladder    `payLadder`'s result
 * @param {object|null} args.payroll  data.payroll (payroll.json)
 * @returns {{people:Array<{nth:number, net:number, open:boolean, lower:boolean,
 *            height:number}>, middleNet:number, underAverage:number,
 *            average:{gross:number, net:number, height:number}}|null}
 */
export function tenPeople({ ladder, payroll }) {
  const ends = [10, 20, 30, 40, 50, 60, 70, 80, 90].map((cut) =>
    (ladder?.rungs ?? []).find((r) => r.cut === cut)
  );
  const params = payrollParams(payroll);
  if (!params || !(ladder?.anchorGross > 0) || ends.some((r) => !(r?.net > 0))) return null;
  const tall = ends[8].net * HEADROOM;
  const net = bgNetSalary(ladder.anchorGross, params).net;
  return {
    people: [...ends, ends[8]].map((r, i) => ({
      nth: i + 1,
      net: r.net,
      open: i === 9,
      lower: i < 5,
      height: i === 9 ? 100 : (100 * r.net) / tall,
    })),
    middleNet: ends[4].net,
    underAverage: ends.filter((r) => r.gross <= ladder.anchorGross).length,
    average: { gross: ladder.anchorGross, net, height: (100 * net) / tall },
  };
}

/**
 * Where 100 € of gross pay goes, in whole cents that add up to 100 €: what is
 * left takes the rounding.
 *
 * True of every 100 € up to `upTo` and of none above it, where contributions
 * stop. `employer` is what the job costs on top of those 100 €, a range because
 * the work-accident rate is one, and `employerAbout` its middle in whole euros.
 *
 * @param {object|null} payroll  data.payroll (payroll.json)
 * @returns {{net:number, contributions:number, tax:number, upTo:number,
 *            employer:{min:number, max:number}, employerAbout:number}|null}
 */
export function hundredOfPay(payroll) {
  const params = payrollParams(payroll);
  if (!params) return null;
  const { insurance, tax } = bgNetSalary(100, params);
  const contributions = cents(insurance);
  const taken = cents(tax);
  const employer = {
    min: cents(100 * (params.totalEmployerRate + params.workAccident.min)),
    max: cents(100 * (params.totalEmployerRate + params.workAccident.max)),
  };
  return {
    net: cents(100 - contributions - taken),
    contributions,
    tax: taken,
    upTo: params.maxInsurable,
    employer,
    employerAbout: Math.round((employer.min + employer.max) / 2),
  };
}

/** The rate everybody asks for, as a card of `/kalendar/`. */
export const inflation = ({ hicpHeadline = null }) => [
  series({
    id: "inflation",
    here: true,
    name: COPY.navInflation,
    what: COPY.calFigYear,
    draws: COPY.newInflationDraws,
    of: "prices",
    says: "rate",
    yearly: true,
    href: "/how/#inflation",
    mark: hicpHeadline?.is_flash ? COPY.srcFlash : null,
    unit: UNITS.change,
    points: pointsOf(hicpHeadline?.rate_by_period),
    from: {
      who: COPY.navWhoEurostat,
      href: atMonth(hicpHeadline?.api_url, hicpHeadline?.ref_period),
    },
  }),
];

/**
 * The same rate as `/how/` sends it: over the columns of the page's own chart.
 * Whole years are our division of Eurostat's index, so the picture says so.
 */
export function inflationSent({ hicpHeadline = null }) {
  const [card] = inflation({ hicpHeadline });
  const years = inflationByYear(hicpHeadline);
  if (!card || !years) return card;
  const { open, drawn } = years;
  const note = open ? COPY.howSentColumnsOpen : COPY.howSentColumns;
  return {
    ...card,
    ...drawn,
    form: "columns",
    draws: COPY.howSentYears,
    told: null,
    note: both((lang) => t(note, lang, { to: open && periodLong(open.month, lang) })),
    ours: true,
  };
}

/**
 * The share of people out of work, the same way.
 *
 * @param {{unemployment?: object|null}} payloads
 * @param {string} [since]  the first year drawn, where it is not a card's
 */
export const jobless = ({ unemployment = null }, since) => [
  series({
    id: "jobless",
    here: true,
    name: COPY.newJobless,
    what: COPY.howKUnempShare,
    draws: COPY.newJoblessDraws,
    says: "rate",
    href: "/how/#work",
    unit: UNITS.share,
    points: pointsOf(unemployment?.series_by_period, { since }),
    breaks: breaksIn(unemployment?.status_by_period),
    breaksKey: COPY.mktKeyBreak,
    from: { who: COPY.navWhoEurostat, href: unemployment?.source_url },
  }),
];

/** The group of spending that rose most, over the four behind it. */
export function groupsUp(categories, period) {
  const rows = categories
    .filter((c) => c.annual_rate_pct > 0)
    .map((c) => ({ name: { bg: c.bg_name, en: c.en_name }, value: c.annual_rate_pct }))
    .sort((a, b) => b.value - a.value);
  return ranks({
    here: true,
    name: COPY.howSentGroups,
    of: "prices",
    what: both((lang) => t(COPY.howSentGroupsWhat, lang, { name: rows[0]?.name[lang] })),
    href: "/how/#basket",
    period,
    unit: UNITS.change,
    rows,
    from: { who: COPY.srcEurostat },
  });
}
