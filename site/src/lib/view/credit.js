/**
 * Which published field feeds which figure on `/credit/`.
 *
 * The arithmetic is in `mirror.js` and the words are in the component; what
 * lives here is the wiring, so that "the floating share is БНБ's volume in the
 * up-to-one-year bucket over the total БНБ prints beside it" is a claim a test
 * can hold rather than an expression inside a `$derived`. What is left to get
 * wrong is a share read off the wrong bucket, a rate captioned with a period
 * none of its cells describes, or the ГПР presented where the AAR belongs —
 * each of them a number that is correct under a claim that is not.
 *
 * Every function takes payloads, and the reader's day where a БНБ decision
 * turns on it. None takes a figure the reader typed: the loan at the top of
 * the page is `view/loan.js`'s, which takes those and no payload, so a typed
 * rate cannot reach a published figure's caption and a published series cannot
 * be swapped in for the one the loan is computed at.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_credit.mjs`.
 */

import { direction } from "../words.js";
import { lendingLimitsAhead, lendingLimitsOn } from "./home.js";
import { rateBanks } from "./lending.js";

/**
 * A figure with everything the page has to print beside it.
 *
 * Same shape as `view/market.js`'s, and deliberately a second copy rather than
 * a shared import: the two pages read different payloads and the field names
 * they pull provenance out of are the payloads' own. A shared helper would tie
 * `/credit/`'s captions to a change made for `/market/`.
 *
 * @typedef {object} SourcedFigure
 * @property {number|null} value
 * @property {string|null} refPeriod
 * @property {string|null} sourceUrl
 * @property {string|null} dataset
 * @property {string|null} source  the publisher's key, "ecb" or "bnb"
 * @property {string|null} method
 */

/** @returns {SourcedFigure} */
function sourced(value, block, extra = {}) {
  return {
    value: Number.isFinite(value) ? value : null,
    refPeriod: extra.refPeriod ?? block?.ref_period ?? null,
    sourceUrl: extra.sourceUrl ?? block?.source_url ?? null,
    dataset: block?.dataset ?? null,
    source: extra.source ?? block?.source ?? null,
    method: extra.method ?? null,
  };
}

/**
 * The three rates, and they answer three different questions.
 *
 * They are returned together because the mistake this page exists to prevent is
 * reading one for another: amortising the ГПР overstates the payment, and
 * quoting the outstanding book to somebody about to sign understates it. A
 * caller that wanted only one would be free to caption it as "the" rate.
 *
 * @param {object|null} mortgage
 */
export function creditRates(mortgage) {
  const nb = mortgage?.new_business ?? null;
  const aprc = nb?.aprc ?? null;
  const stock = mortgage?.outstanding_stock ?? null;
  return {
    aar: sourced(nb?.value_pct, nb),
    aprc: sourced(aprc?.value_pct, aprc, { refPeriod: aprc?.ref_period }),
    outstanding: sourced(stock?.value_pct, stock),
    bookVolumeEurM: Number.isFinite(stock?.book_volume_eur_m) ? stock.book_volume_eur_m : null,
  };
}

/**
 * What the loan calculator at the top of the page starts from: the published
 * rate it offers before the reader types their own, and the БНБ limits of the
 * reader's day it measures their loan against.
 *
 * The rate is the charge-free rate on new home loans and nothing else. With
 * none published it is null and the calculator asks for one, rather than
 * falling back to the outstanding book the way `data.js#mortgageDefaultRate`
 * does for the home row: that figure answers what existing borrowers pay, and
 * offered in a box for a new loan it would pass for a quote. The APRC comes
 * along to be shown beside the box, never to be computed with
 * (`docs/math.md` §"Which rate goes into the annuity").
 *
 * `consumer` is said beside the box and never put in it: somebody borrowing for
 * a car meets a home loan's average there.
 *
 * @param {object|null} mortgage
 * @param {string} day  `view/freshness.js#sofiaDay`, "" at build
 * @param {object|null} [credit]
 */
export function creditLoanBasis(mortgage, day, credit = null) {
  const { aar, aprc } = creditRates(mortgage);
  const consumer = creditProducts(credit).find((p) => p.key === "consumer")?.rate ?? null;
  return {
    rate: aar.value === null ? null : aar,
    aprc: aprc.value === null ? null : aprc,
    consumer: consumer?.value === null ? null : consumer,
    limits: lendingLimitsOn(mortgage, day),
    limitsAhead: lendingLimitsAhead(mortgage, day),
  };
}

/**
 * The outstanding-stock rate as a series, for the curve under the three cards.
 *
 * `plotLevels` floors the axis at zero, which a rate wants: this series has run
 * from 9% to under 3% and a chart cropped to that band would draw the fall as a
 * cliff. The peak is carried because the page names it, and naming it from the
 * series rather than from prose is what keeps it true next month.
 *
 * @param {object|null} mortgage
 */
export function creditStockHistory(mortgage) {
  const stock = mortgage?.outstanding_stock ?? null;
  const series = plotLevels(stock?.series_by_period);
  if (series.points.length < 2) return null;
  return {
    series,
    peak: series.peak,
    latest: series.latest,
    sourceUrl: stock.source_url ?? null,
  };
}

/** A month's lending, in millions of euro, under which a rate is one borrower's. */
const THIN_EUR_M = 1;

/**
 * How long the rate on new lending is fixed for.
 *
 * The bucket order is the payload's, not ours: БНБ print them shortest-first
 * and the page draws them that way, so a bucket appearing or moving upstream
 * arrives here rather than being silently dropped by a hardcoded list.
 *
 * A bucket under `THIN_EUR_M` prints no rate: five to ten years was
 * one loan's worth in October 2026, and its 1.21% read as fixing being cheap.
 *
 * `floating` is the first bucket and the page's headline. It is variable-rate
 * lending TOGETHER WITH one-year fixations — БНБ count them as one — which is
 * why nothing here is named `variable`.
 *
 * @param {object|null} mortgage
 */
export function creditFixation(mortgage) {
  const block = mortgage?.fixation ?? null;
  const buckets = Array.isArray(block?.buckets) ? block.buckets : [];
  const first = buckets[0] ?? null;
  return {
    period: block?.ref_period ?? null,
    totalEurM: Number.isFinite(block?.total_eur_m) ? block.total_eur_m : null,
    buckets: buckets.map((b) => {
      const thin = b.volume_eur_m > 0 && b.volume_eur_m < THIN_EUR_M;
      return {
        bucket: b.bucket,
        sharePct: Number.isFinite(b.share_pct) ? b.share_pct : null,
        volumeEurM: Number.isFinite(b.volume_eur_m) ? b.volume_eur_m : null,
        ratePct: Number.isFinite(b.rate_pct) && !thin ? b.rate_pct : null,
        thin,
        crossCheckUrl: b.cross_check_url ?? null,
      };
    }),
    floating: sourced(first?.share_pct, block, {
      method:
        "БНБ's own volume in the shortest fixation bucket over the total " +
        "they print beside it, in the same row of the same workbook.",
    }),
  };
}

/**
 * The floating share as a series, for the curve under the headline.
 *
 * **The axis has to be the whole 0–100%, which `plotLevels` gives it, and the
 * flat line that produces IS the finding.** The series has stayed near the top
 * of it since 2007, so cropping to its own band would draw the one dip as a
 * collapse in fixing and hide what the chart is for: on this scale a reader
 * sees that the dip never got far from the ceiling it returned to.
 *
 * `trough` is carried as well as `peak` because the dip is the event — the
 * peak of a series pinned near 100% names no month in particular.
 *
 * @param {object|null} mortgage
 */
export function creditFixationHistory(mortgage) {
  const block = mortgage?.fixation ?? null;
  // Oldest first, whatever order the JSON serialised in — `plotLevels` sorts.
  const series = plotLevels(block?.floating_share_by_period);
  if (series.points.length < 2) return null;
  return {
    series,
    peak: series.peak,
    trough: series.trough,
    latest: series.latest,
    sourceUrl: block.source_url ?? null,
  };
}

/**
 * Whether an extreme sits inside the record, so a caption may name it as one.
 *
 * «с връх 9,00% през ноември 2008 г.» tells a reader the rate climbed and came
 * back down. That holds while the maximum is strictly inside the series and
 * fails the moment it IS the latest reading, where the same sentence reports a
 * level the series is still standing at as one it has left. The date beside it
 * does not save the word: a reader who believed «връх» has the wrong shape.
 *
 * Both ends are checked, not only the last. A maximum that is also the FIRST
 * reading makes «връх» describe the start of the record rather than an event
 * in it, which is the same sentence wrong in the other direction.
 *
 * @param {{peak?:{value:number}, first?:{value:number}, latest?:{value:number}}|null} series
 * @returns {boolean}
 */
export function peakWorthNaming(series) {
  const peak = series?.peak?.value;
  const first = series?.first?.value;
  const latest = series?.latest?.value;
  if (![peak, first, latest].every(Number.isFinite)) return false;
  return peak > first && peak > latest;
}

/**
 * The same question for a dip: whether `/credit/`'s chart of the floating share
 * marks its lowest month and names the mark in the key. The newest point has a
 * mark of its own, and two on one point say nothing apart.
 *
 * @param {{trough?:{value:number}, first?:{value:number}, latest?:{value:number}}|null} series
 * @returns {boolean}
 */
export function troughWorthNaming(series) {
  const trough = series?.trough?.value;
  const first = series?.first?.value;
  const latest = series?.latest?.value;
  if (![trough, first, latest].every(Number.isFinite)) return false;
  return trough < first && trough < latest;
}

/**
 * How much of «new lending» is a household repricing a loan it already had.
 *
 * @param {object|null} mortgage
 */
export function creditRenegotiation(mortgage) {
  const block = mortgage?.new_business_split ?? null;
  return {
    share: sourced(block?.renegotiated_share_pct, block),
    pureNewEurM: Number.isFinite(block?.pure_new_eur_m) ? block.pure_new_eur_m : null,
    renegotiatedEurM: Number.isFinite(block?.renegotiated_eur_m) ? block.renegotiated_eur_m : null,
    pureNewRatePct: Number.isFinite(block?.pure_new_rate_pct) ? block.pure_new_rate_pct : null,
    renegotiatedRatePct: Number.isFinite(block?.renegotiated_rate_pct)
      ? block.renegotiated_rate_pct
      : null,
    sharesByPeriod: Object.entries(block?.renegotiated_share_by_period ?? {})
      .map(([period, share]) => ({ period, share }))
      .sort((a, b) => a.period.localeCompare(b.period)),
  };
}

/**
 * What a bank may lend, and the stricter line this site draws.
 *
 * `prudentDstiPct` is ours and the other three are БНБ's, so the page has to
 * caption them differently — which is why they arrive under separate names
 * rather than as four rows of one table.
 *
 * @param {object|null} mortgage
 */
export function creditLimits(mortgage) {
  const l = mortgage?.lending_limits ?? null;
  if (!l) return null;
  return {
    ltvMaxPct: l.ltv_max_pct ?? null,
    minDownPaymentPct: l.min_down_payment_pct ?? null,
    // The same limit as money, on a round price a reader can scale to theirs.
    minDownOn100k: Number.isFinite(l.min_down_payment_pct) ? 1000 * l.min_down_payment_pct : null,
    dstiMaxPct: l.dsti_max_pct ?? null,
    maturityMaxYears: l.maturity_max_years ?? null,
    prudentDstiPct: l.prudent_dsti_pct ?? null,
    // What each line leaves of 1000 €, which is why ours is the lower one.
    leftOn1000: {
      ceiling: Number.isFinite(l.dsti_max_pct) ? 1000 - 10 * l.dsti_max_pct : null,
      line: Number.isFinite(l.prudent_dsti_pct) ? 1000 - 10 * l.prudent_dsti_pct : null,
    },
    effectiveFrom: l.effective_from ?? null,
    sourceUrl: l.source_url ?? null,
  };
}

/**
 * What Bulgarian households owe, block by block, and the nineteen-year picture.
 *
 * **Amounts and rates are both БНБ's, and `ratePct` is their weighted mean**, the
 * one the pipeline works out to hold the ЕЦБ's own figure against. The ЕЦБ's is
 * another number, and beside a table it does not follow from it reads as our
 * error.
 *
 * The blocks come out in the payload's order, which the pipeline sorts largest
 * first. A list here would re-sort them in the browser and re-sort them
 * differently the month two blocks cross.
 *
 * @param {object|null} credit
 */
export function creditOutstanding(credit) {
  const block = credit?.outstanding ?? null;
  if (!block) return null;
  const byPeriod = block.volume_by_period ?? {};
  return {
    totalEurM: Number.isFinite(block.total_eur_m) ? block.total_eur_m : null,
    refPeriod: block.ref_period ?? null,
    sourceUrl: block.source_url ?? null,
    overdraftSourceUrl: block.overdraft_source_url ?? null,
    ratePct: Number.isFinite(block.cross_check?.bnb_pct) ? block.cross_check.bnb_pct : null,
    blocks: (Array.isArray(block.blocks) ? block.blocks : []).map((b) => ({
      block: b.block,
      volumeEurM: Number.isFinite(b.volume_eur_m) ? b.volume_eur_m : null,
      ratePct: Number.isFinite(b.rate_pct) ? b.rate_pct : null,
      // Each block's share of what is owed, which is the only thing on this
      // page a reader cannot read straight off a published cell — and the
      // reason the total ships beside its addends.
      sharePct:
        Number.isFinite(b.volume_eur_m) && block.total_eur_m
          ? (100 * b.volume_eur_m) / block.total_eur_m
          : null,
    })),
    // One series per block plus the total, oldest first. The keys are the
    // payload's own, so a block appearing upstream arrives here rather than
    // being dropped by a list.
    series: Object.fromEntries(
      Object.keys(byPeriod).map((key) => [key, plotLevels(byPeriod[key])])
    ),
    startsAt: block.series_starts ?? null,
    methodologyChange: block.methodology_change ?? null,
  };
}

/**
 * A published `{period: value}` map, ordered and measured for a plot.
 *
 * **`min` is clamped at or below zero and there is no way to raise it**, the
 * same contract `view/market.js#plotSeries` holds and for the same reason: an
 * axis cropped to a debt series' own range turns two decades of ordinary
 * growth into a cliff. These are euro amounts, so zero is the floor that means
 * something — «nobody owes anything» — and a chart of what a country owes that
 * does not start there is drawing a slope rather than a level.
 *
 * A second copy rather than an import from `view/market.js`, deliberately: that
 * module's version takes a `reference` an index needs and this page has no
 * index, and tying `/credit/`'s axis to a change made for `/market/`'s is the
 * coupling the two-copies rule in this file's header is about.
 *
 * @param {Record<string, number>|null|undefined} entries
 */
function plotLevels(entries) {
  const points = Object.keys(entries ?? {})
    .sort()
    .map((period) => ({ period, value: entries[period] }))
    .filter((p) => Number.isFinite(p.value));
  const values = points.map((p) => p.value);
  return {
    points,
    min: Math.min(0, ...values),
    max: Math.max(0, ...values),
    peak: points.reduce((best, p) => (best && best.value >= p.value ? best : p), null),
    trough: points.reduce((worst, p) => (worst && worst.value <= p.value ? worst : p), null),
    first: points[0] ?? null,
    latest: points[points.length - 1] ?? null,
    from: points[0]?.period ?? null,
    to: points[points.length - 1]?.period ?? null,
  };
}

/**
 * What households have put in the bank, against what they owe it.
 *
 * **Both levels come out of one payload block, and that is the wiring this
 * function exists to hold.** `outstanding` above carries a household loan total
 * too, from БНБ, and it is the better figure for the table it feeds — but it
 * leaves out the loans in default. Savings over it would be savings over part
 * of the debt, and the ratio is the whole point of drawing the two together. So
 * there is no signature here a caller could feed `outstanding.total_eur_m` into.
 *
 * `scaleMax` is returned rather than left to the component for the same class
 * of reason: two lines on one axis need ONE scale, and a component reaching for
 * `deposits.max` would be right only while deposits are the larger of the two.
 *
 * @param {object|null} credit
 */
export function creditSavings(credit) {
  const block = credit?.savings ?? null;
  if (!block) return null;
  const deposits = plotLevels(block.deposits_by_period);
  const loans = plotLevels(block.loans_by_period);
  // Euro held per euro owed at each end of the window. Ours, from two published
  // levels of the same month (P3) — arithmetic over measurements, nothing
  // carried forward, so it is not a projection (P5).
  const ratioAt = (point, other) =>
    point && other && other.value ? point.value / other.value : null;
  return {
    refPeriod: block.ref_period ?? null,
    depositsEurM: Number.isFinite(block.deposits_eur_m) ? block.deposits_eur_m : null,
    loansEurM: Number.isFinite(block.loans_eur_m) ? block.loans_eur_m : null,
    ratio: Number.isFinite(block.ratio) ? block.ratio : null,
    depositsSourceUrl: block.deposits_source_url ?? null,
    loansSourceUrl: block.loans_source_url ?? null,
    dataset: block.dataset ?? null,
    scope: block.scope ?? null,
    ratioBasis: block.ratio_basis ?? null,
    series: { deposits, loans },
    scaleMax: Math.max(deposits.max, loans.max),
    // How far this loan level sits ABOVE БНБ's total in the table above. The
    // page explains it by the loans БНБ leave out, which is a reason for more
    // and for nothing else, so under it or level with it there is nothing to say.
    crossCheckPct:
      direction(block.cross_check?.delta_pct) === "up" ? block.cross_check.delta_pct : null,
    ratioFirst: ratioAt(deposits.first, loans.first),
    ratioLatest: ratioAt(deposits.latest, loans.latest),
    from: deposits.from,
    to: deposits.to,
    // БНБ took КТБ out of the statistics when it lost its licence, and the line
    // drops for that month alone. Named only where the month is drawn.
    ktb: deposits.points.find((p) => p.period === "2014-11")?.period ?? null,
  };
}

/**
 * What a company is charged on a new loan, against what a homebuyer is.
 *
 * **The two series are cut to the months BOTH are published on, and that is
 * the wiring this function exists to hold.** `business_lending` publishes from
 * 2017-08, where its own lev leg starts; the mortgage rate is published from
 * 2020-01. Drawn at their own lengths the corporate line would run alone
 * across a third of the picture, which is the objection `savings` already
 * makes to two lines over two windows — and every difference on that stretch
 * would be a difference from nothing. The intersection is computed rather than
 * pinned to a month, so a payload that later reaches further back extends the
 * chart instead of needing this line edited.
 *
 * **The difference is ours** (P3): two published rates of the same month,
 * subtracted, with both operands' links carried through so a reader can check
 * either. Nothing is carried forward, so it is a measurement rather than a
 * projection (P5).
 *
 * **`widest` and `narrowest` come back rather than a verdict**, and the reason
 * is that a verdict would be this page's one claim that stops being true
 * without anything going red. Which of the two costs more is a fact about
 * today's payload; a heading or a sentence asserting it would survive the
 * month it inverts. So this returns the extremes with their periods and the
 * component prints what they say.
 *
 * @param {object|null} credit
 * @param {object|null} mortgage
 */
export function creditBusinessSpread(credit, mortgage) {
  const block = credit?.business_lending ?? null;
  const homeBlock = mortgage?.new_business ?? null;
  const businessBy = block?.series_by_period ?? null;
  const homeBy = homeBlock?.series_by_period ?? null;
  const shared = Object.keys(businessBy ?? {})
    .filter((period) => Number.isFinite(businessBy[period]) && Number.isFinite(homeBy?.[period]))
    .sort();
  if (shared.length < 2) return null;
  const only = (entries) => Object.fromEntries(shared.map((period) => [period, entries[period]]));
  const business = plotLevels(only(businessBy));
  const home = plotLevels(only(homeBy));
  const points = shared.map((period) => {
    const value = businessBy[period] - homeBy[period];
    // Off the figure as printed: «с 0,00 € повече» is not more.
    return { period, value, same: direction(value, 2) === "flat" };
  });
  const latest = points[points.length - 1];
  const widest = points.reduce((best, p) => (best.value > p.value ? best : p));
  const narrowest = points.reduce((worst, p) => (worst.value < p.value ? worst : p));
  // Each at the month the gap is for: a home loan's may be out a month further.
  const level = (of, entries) =>
    sourced(entries[latest.period], {
      ...of,
      ...(latest.period <= of.before?.ref_period ? of.before : null),
      ref_period: latest.period,
    });
  return {
    business: level(block, businessBy),
    home: level(homeBlock, homeBy),
    series: { business, home },
    // One axis for two rates from one table, so the taller of them sets it —
    // a component reaching for `business.max` would be right only while the
    // company rate is the higher one.
    scaleMax: Math.max(business.max, home.max),
    gap: {
      points,
      latest,
      widest,
      narrowest,
      // Which of three sentences the section says, since one naming the newest
      // month as the record would print its figure twice. Neither, and no
      // sentence, where the gap never moved.
      moved: widest.value > narrowest.value,
      latestIsWidest: latest.period === widest.period,
      latestIsNarrowest: latest.period === narrowest.period,
    },
    from: business.from,
    to: business.to,
  };
}

/**
 * How much household lending is not being repaid, and whose.
 *
 * **The two scopes come back together because separately the first one misleads.**
 * A portfolio-wide arrears ratio is read as the household one, and the reason it
 * is not is that corporate lending sits above it — so the page prints both or it
 * prints a number a reader will take for something else. `_role` and
 * `denominator` in the payload say whose loans over what portfolio, and this
 * carries them through rather than leaving the component to reword them.
 *
 * @param {object|null} credit
 */
export function creditArrears(credit) {
  const block = credit?.non_performing ?? null;
  if (!block) return null;
  return {
    households: Number.isFinite(block.households_pct) ? block.households_pct : null,
    corporations: Number.isFinite(block.corporations_pct) ? block.corporations_pct : null,
    allCounterparties: Number.isFinite(block.all_counterparties_pct)
      ? block.all_counterparties_pct
      : null,
    refPeriod: block.ref_period ?? null,
    sourceUrl: block.source_url ?? null,
    scopeSourceUrls: block.scope_source_urls ?? {},
    denominator: block.denominator ?? null,
    reportingPopulation: block.reporting_population ?? null,
    // Households against companies over time, oldest first. Two series and not
    // three: the whole-portfolio ratio is on the page as this quarter's contrast
    // and drawing it as a third line would invite the reading the gate refuses
    // to assert — households have run both above and below it.
    series: {
      households: plotLevels(block.households_by_period),
      corporations: plotLevels(block.corporations_by_period),
    },
  };
}

/**
 * What the same household pays on everything that is not a home — and what it
 * is paid on the money it did not borrow.
 *
 * They arrive together because separately none of them means anything. 21% on a
 * carried card balance is a number; 21% against 2.4% on a mortgage and 1.6% on
 * a deposit is a comparison, which is the strongest form this site is allowed
 * (P6). The order is the order the page draws them: the loans dearest first,
 * because that is the one a reader is most likely not to know, and then what
 * is paid on savings. Off the rates themselves: an overdraft has been dearer
 * than a consumer loan and cheaper, and will be again.
 *
 * @param {object|null} credit
 */
export function creditProducts(credit) {
  const rateOf = (key) => credit?.[key]?.value_pct ?? -Infinity;
  const lending = ["card", "consumer", "overdraft"];
  return [...lending.sort((a, b) => rateOf(b) - rateOf(a)), "deposit_term", "deposit_overnight"]
    .map((key) => {
      const block = credit?.[key] ?? null;
      if (!block) return null;
      return {
        key,
        isDeposit: key.startsWith("deposit"),
        rate: sourced(block.value_pct, block),
        // What a thousand euro owed for a whole year costs. An effective rate
        // is that figure as a percentage, so this is ours only in the unit. A
        // deposit gets none: the reader keeps it less the tax on interest.
        yearOn1000Eur:
          Number.isFinite(block.value_pct) && !key.startsWith("deposit")
            ? 10 * block.value_pct
            : null,
        aprcPct: Number.isFinite(block.aprc_pct) ? block.aprc_pct : null,
        aprcSourceUrl: block.aprc_source_url ?? null,
        monthlyVolumeEurM: Number.isFinite(block.monthly_volume_eur_m)
          ? block.monthly_volume_eur_m
          : null,
        monthlyVolumeSourceUrl: block.monthly_volume_source_url ?? null,
        // **How much is owed at that price, and it is a SECOND publisher's
        // figure wherever it exists.** MIR carries no outstanding volume for BG,
        // so every amount here is БНБ's while the rate above it is the ЕЦБ's —
        // which is why the quantity brings its own URL instead of borrowing
        // `rate.sourceUrl`. A page that credited one publisher with the other's
        // number would be wrong in the one way this page cannot afford.
        stockEurM: Number.isFinite(block.stock_eur_m) ? block.stock_eur_m : null,
        stockRatePct: Number.isFinite(block.stock_rate_pct) ? block.stock_rate_pct : null,
        stockRefPeriod: block.stock_ref_period ?? null,
        stockSourceUrl: block.stock_source_url ?? null,
        stockSource: block.stock_source ?? null,
        // On the overdraft block alone: its amount is БНБ's block LESS the card
        // sub-block, because the ЕЦБ's item draws that boundary and БНБ's does
        // not. A derived figure has to say so on the face of it.
        stockBasis: block.stock_basis ?? null,
        // Present on the card block alone. BG reports no APRC for card credit,
        // so the rate has no fees-included companion — which is a different
        // absence from the volume, and the volume is no longer one.
        noAprc: block.no_aprc ?? null,
      };
    })
    .filter(Boolean);
}

/**
 * Every rate on the page in one table, for the reader who came for a number.
 *
 * Built from the same blocks the cards read, so the table and the card below it
 * cannot disagree. Each row names its own publisher because the book rate is
 * БНБ's and every other row the ЕЦБ's. A row with no value, period or link is
 * dropped rather than printed bare (P3). `fetched` lists each payload's `as_of`
 * once, so two refreshes on different days both show.
 *
 * @param {object|null} mortgage
 * @param {object|null} credit
 * @returns {{rows: Array<{key: string, value: number, refPeriod: string,
 *            sourceUrl: string, publisher: string|null}>, fetched: string[]}}
 */
export function creditGlance(mortgage, credit) {
  const nb = mortgage?.new_business ?? null;
  const book = mortgage?.outstanding_stock ?? null;
  const consumer = credit?.consumer ?? null;
  const row = (key, value, refPeriod, sourceUrl, publisher) => ({
    key,
    value: Number.isFinite(value) ? value : null,
    refPeriod: refPeriod ?? null,
    sourceUrl: sourceUrl ?? null,
    publisher: publisher ?? null,
  });
  const rows = [
    row("aar", nb?.value_pct, nb?.ref_period, nb?.source_url, nb?.source),
    row(
      "aprc",
      nb?.aprc?.value_pct,
      nb?.aprc?.ref_period,
      nb?.aprc?.source_url,
      nb?.aprc?.source ?? nb?.source
    ),
    row("outstanding", book?.value_pct, book?.ref_period, book?.source_url, book?.source),
    row(
      "consumer",
      consumer?.value_pct,
      consumer?.ref_period,
      consumer?.source_url,
      consumer?.source
    ),
    row(
      "consumer_aprc",
      consumer?.aprc_pct,
      consumer?.aprc_ref_period,
      consumer?.aprc_source_url,
      consumer?.aprc_source ?? consumer?.source
    ),
    ...["overdraft", "card", "deposit_term", "deposit_overnight"].map((key) => {
      const b = credit?.[key] ?? null;
      return row(key, b?.value_pct, b?.ref_period, b?.source_url, b?.source);
    }),
  ].filter((r) => r.value !== null && r.refPeriod && /^https:\/\//.test(r.sourceUrl ?? ""));
  const fetched = [...new Set([mortgage?.as_of, credit?.as_of].filter(Boolean))].sort();
  return { rows, fetched };
}

/**
 * Three of those prices over the same six years, on one scale.
 *
 * **Three series and not five, and the two left off are left off for opposite
 * reasons.** The overdraft's shape is the mortgage's — a steady fall — so a
 * fourth line adds a repetition rather than a contrast; the deposit series
 * start in 2026-01 and six points is not a curve. What is left is the card
 * against the consumer loan against the mortgage, which is the comparison §8
 * makes in words.
 *
 * **The reason the flat lines earn their place is the one they are drawn
 * beside.** Singly the card moves 1,6 pp and the mortgage 0,56 pp across the
 * window, which is a card with decoration on it. Together they say that the
 * ЕЦБ's own rate went from below zero to 4% and back over these months and only
 * the consumer loan followed — a reading three separate charts would not carry
 * and three headline figures cannot.
 *
 * `scaleMax` is returned rather than left to the component for the reason
 * `creditSavings` states: three lines on one axis need ONE scale, and a
 * component reaching for the card's own max is right only while the card is
 * dearest.
 *
 * **The mortgage rate comes off `mortgage.json` and the other two off
 * `credit.json`**, so this takes both payloads. They are one table, the ЕЦБ's
 * MIR, which is what lets them share an axis at all.
 *
 * **They start together and each ends on its own newest month.** The two files
 * are read on different days, and БНБ print the two loans' month before the ЕЦБ
 * have any of the three. `longest` is the line that got furthest: it is the
 * axis, so the others stop short of the edge and are not stretched to it.
 *
 * @param {object|null} credit
 * @param {object|null} mortgage
 */
export function creditProductHistory(credit, mortgage) {
  const blocks = Object.entries({
    card: credit?.card,
    consumer: credit?.consumer,
    mortgage: mortgage?.new_business,
  });
  const lines = blocks.map(([, block]) => block?.series_by_period ?? {});
  const months = [...new Set(lines.flatMap(Object.keys))].sort();
  const shared = months.filter((month) => lines.every((line) => month in line));
  if (shared.length < 2) return null;
  const later = months.filter((month) => month > shared.at(-1));
  const drawn = lines.map((line) => {
    const missing = later.findIndex((month) => !(month in line));
    const own = [...shared, ...later.slice(0, missing < 0 ? later.length : missing)];
    return plotLevels(Object.fromEntries(own.map((month) => [month, line[month]])));
  });
  const longest = drawn.reduce((a, b) => (b.points.length > a.points.length ? b : a));
  const table = blocks.map(([, block], i) => block.before?.ref_period ?? drawn[i].to);
  return {
    series: Object.fromEntries(blocks.map(([key], i) => [key, drawn[i]])),
    longest,
    scaleMax: Math.max(...drawn.map((series) => series.max)),
    sourceUrl: credit.card.source_url ?? null,
    from: longest.from,
    // The ЕЦБ's own newest, and whose month carries a loan's line past it.
    to: table.sort().at(-1),
    ahead: blocks
      .filter(([, block]) => block.before)
      .map(([key, block]) => ({ key, ...rateBanks(block).at(-1) })),
  };
}
