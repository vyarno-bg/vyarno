/**
 * Where a household's pay stands once it has been taxed.
 *
 * The arithmetic is `mirror.js`'s. What lives here is what those formulas get
 * fed, and the wrong number that looks right: itemise the NET a reader typed as
 * though it were the contract gross and every line comes out about 20% light,
 * with no band anywhere that would flag it. The rates and the insurance ceiling
 * are read out of the published payload rather than written down, each contract
 * is taxed against its own ceiling rather than the household total against one,
 * and a percentile is read from the bottom — «top 63%» for a below-median
 * income reads as an achievement and is false.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_payroll.mjs`; `docs/site.md` §"`src/lib/view/` — one
 * module per subject" says which one a new derived value goes in.
 */

import {
  bgGrossFromNet,
  bgHouseholdPayroll,
  bgMarginalRatePct,
  bgNetSalary,
  bgTaxWedge,
  householdNet,
  householdNetRaisePct,
  ladderPosition,
  payrollParams,
  standStillNet,
  wageGap,
} from "../mirror.js";
import { COPY, SECTOR_HINTS, t } from "../content.js";
import { dateLong } from "../format.js";

/**
 * The rendered percentile position, clamped to [1, 99].
 *
 * `mirror.js#percentile` returns a position FROM THE BOTTOM. This is the only
 * place the SPA is allowed to turn it into a display number, and it is
 * monotonic by construction: more money never produces a smaller output. The
 * inverted framing ("top N%") once rendered a €300/mo income as an
 * achievement; expressing that inversion now requires editing this function,
 * where the test lives.
 *
 * @param {number} rank  mirror.js#percentile output, 0 when unknown
 * @returns {number} 0 when unknown, else 1..99
 */
export function pctAhead(rank) {
  if (!(rank > 0)) return 0;
  return Math.max(1, Math.min(99, Math.round(rank)));
}

/**
 * The itemised payslip behind the one-line gross figure under the salary
 * input — every deduction, its statutory rate, and the totals it rolls into.
 *
 * **It takes the published payroll payload, not a params object**, for the
 * same reason `taxWedgePanel` does: the wrong wiring here is a breakdown
 * itemised at last year's rates, which is wrong by a few euro a line and
 * looks entirely plausible. A caller who cannot hand over rates cannot hand
 * over the wrong ones.
 *
 * **It takes the NET the user typed** and inverts it here, rather than
 * accepting a gross from the template. Composing
 * `bgNetSalary(bgGrossFromNet(salary))` inside a `$derived` puts arithmetic in
 * the render layer, which docs/site.md §"A correct formula fed the wrong
 * number" puts in this file instead — and a second
 * caller reading the breakdown straight off the typed net (rather than off
 * the recovered gross) would itemise someone's €2,100 as though €2,100 were
 * the contract amount: every line ~20% light, none of them obviously so.
 *
 * **It takes a LIST, and there is no scalar parameter to pass a total to.**
 * That is the §3.3 rule applied to the household: the insurance ceiling is per
 * contract, so a combined net inverted as one salary understates a two-earner
 * household's gross by hundreds of euro a month (`mirror.js#bgHouseholdPayroll`
 * carries the worked example). A caller holding only `householdNet` cannot
 * express that mistake here, because the argument this function accepts is not
 * the shape that figure has. One earner is a list of one.
 *
 * **The list arrives inside a `pay` object that also states its basis**, so an
 * amount cannot be passed without saying what it is. A gross typed into a
 * parameter named `nets` is a ~29% error on every figure below it, and it looks
 * entirely ordinary — the same class of mistake as the ceiling, one layer up.
 *
 * `null` for an empty field. There is no payslip for a salary nobody typed,
 * and rendering one at zero invites the reader to check a column of zeroes.
 *
 * @param {object} args
 * @param {object|null} args.payroll   data.payroll (payroll.json), unmodified
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} args.pay
 * @returns {null | (ReturnType<typeof bgHouseholdPayroll> & {
 *            maxInsurable:number, effectiveYear:number|null })}
 */
export function payslipPanel({ payroll, pay }) {
  const params = payrollParams(payroll);
  const household = bgHouseholdPayroll(pay?.amounts, params, pay?.basis);
  if (!household.earners.length) return null;

  // The ceiling and the rate year are carried through so the template can name
  // them without re-deriving either — a second derivation is a second chance to
  // take them off the wrong payload, and a breakdown captioned "2026 rates"
  // over last year's figures is wrong in a way nothing else would catch.
  //
  // They ride on EVERY earner as well as on the panel, so the row component
  // renders one earner's breakdown from one object and needs no second prop to
  // stay correct. Attaching them once at the top and letting the row reach for
  // `panel.maxInsurable` is the arrangement where a row can be handed the wrong
  // household's ceiling.
  const carried = {
    maxInsurable: params.maxInsurable,
    effectiveYear: payroll?.effective_year ?? null,
  };
  return {
    ...household,
    earners: household.earners.map((e) => ({ ...e, ordinal: e.index + 1, ...carried })),
    ...carried,
  };
}

/**
 * What standing still costs on the CONTRACT, which is where a raise is agreed.
 *
 * The pocket row states the shortfall in take-home, and take-home is not what
 * anybody asks their employer for. Contributions and tax are levied on the
 * raise like on the rest of the pay, so the gross that delivers €56 more in
 * hand is around €72 — and above the insurance ceiling it is nearer €62,
 * because contributions stop there while the pay does not. That spread is the
 * finding, and it is why this inverts through `bgHouseholdPayroll` per earner
 * rather than grossing the shortfall up by a rate.
 *
 * **It takes `pay` and the real change, never a gross and never π.** Handed a
 * gross it could not tell which basis it held; handed π it would answer for a
 * reader whose raise it never saw, which is the whole question. Today's figures
 * come from the same call `payslipPanel` makes, so the «€2,706 today» in this
 * sentence is the €2,706 the pay card prints rather than a second inversion of
 * it.
 *
 * @param {object} args
 * @param {object|null} args.payroll   data.payroll (payroll.json), unmodified
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} args.pay
 * @param {number} args.pocketPct      the real change from `mirror.js#pocketReal`
 * @returns {null | {grossNow:number, grossNeeded:number, grossGap:number,
 *                   netNow:number, netNeeded:number, netGap:number}}
 */
export function standStillPay({ payroll, pay, pocketPct }) {
  if (!Number.isFinite(pocketPct) || pocketPct <= -100) return null;
  const params = payrollParams(payroll);
  const now = bgHouseholdPayroll(pay?.amounts, params, pay?.basis);
  if (!now.earners.length) return null;

  // Each earner's own net is scaled and re-inverted separately, because the
  // ceiling is a property of one contract: a household needing €120 more takes
  // a different gross depending on which of the two contracts carries it.
  const needed = now.earners.map((e) => standStillNet(e.net, pocketPct));
  const target = bgHouseholdPayroll(needed, params, "net");
  return {
    grossNow: now.gross,
    grossNeeded: target.gross,
    grossGap: target.gross - now.gross,
    netNow: now.net,
    netNeeded: target.net,
    netGap: target.net - now.net,
  };
}

/**
 * Everything the "flat tax is not flat" row shows, from one call.
 *
 * **It takes the published payroll payload, not a params object**, and derives
 * the parameters itself with `payrollParams`. That is the §3.3 rule applied to
 * a new panel: the wrong wiring here would be passing hand-written rates, or
 * the previous year's cap, and a caller that cannot supply either cannot make
 * that mistake. It is also why `nextCap` is read out of the payload's own
 * `scheduled_changes` rather than accepted as an argument — a hardcoded €2300
 * would keep rendering a stale "coming change" long after it arrived.
 *
 * **Each earner's position is derived from their GROSS**, recovered from the
 * net they typed with `bgGrossFromNet`. Feeding the net straight in would place
 * someone earning €2,400 gross, €1,874.75 net, below a €2,300 cap they are over —
 * a wrong answer inside every plausible band, exactly the class of error
 * `docs/data-sources.md` §"A plausible number is not a verified number"
 * exists for.
 *
 * **Every earner gets their own point on the curve, and the curve is where the
 * household stops being a single reader.** The whole finding this row exists to
 * show — the effective rate peaks at the ceiling and falls above it — is a
 * statement about one contract. Two people on €1,200 and one on €2,400 sit at
 * three different places on it, and marking their combined pay would put a
 * marker where nobody in the household stands.
 *
 * @param {object} args
 * @param {object|null} args.payroll   data.payroll (payroll.json), unmodified
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} args.pay
 * @returns {{capGross:number, peakEffectivePct:number, marginalBelowPct:number,
 *            marginalAbovePct:number, capRisePerMonth:number|null,
 *            points:Array<{gross:number, effectivePct:number, marginalPct:number}>,
 *            earners:Array<{index:number, gross:number, effectivePct:number,
 *                           marginalPct:number, overCap:boolean}>,
 *            headlineEffectivePct:number|null}}
 */
export function taxWedgePanel({ payroll, pay }) {
  const params = payrollParams(payroll);
  const wedge = bgTaxWedge({ params, nextCap: scheduledMaxInsurable(payroll) });

  const earners = [];
  (pay?.amounts ?? []).forEach((n, index) => {
    const amount = Number(n);
    if (!Number.isFinite(amount) || amount <= 0) return;
    // In gross mode the reader already typed the figure this curve is drawn
    // against, so there is nothing to recover.
    const gross = pay?.basis === "gross" ? amount : bgGrossFromNet(amount, params);
    earners.push({
      index,
      ordinal: index + 1,
      gross,
      effectivePct: bgNetSalary(gross, params).effectiveRatePct,
      marginalPct: bgMarginalRatePct(gross, params),
      overCap: gross >= params.maxInsurable,
    });
  });

  // The household aggregates come from `bgHouseholdPayroll` rather than being
  // re-added here, so the corner of this row and the payslip under the pay
  // field cannot disagree about either figure. A second implementation of the
  // weighted rate is also where the obvious wrong one lives — the plain average
  // of the per-earner rates, which is off by whole points the moment the
  // earners are unequal.
  const household = bgHouseholdPayroll(pay?.amounts, params, pay?.basis);

  return {
    ...wedge,
    earners,
    // What the row's corner states. One earner: their own rate at full
    // precision, which is the figure this row has always shown. Several: the
    // household's, total deductions over total gross.
    headlineEffectivePct: earners.length
      ? earners.length === 1
        ? earners[0].effectivePct
        : household.effectiveRatePct
      : null,
    // Stated in the household sentence. Summing `earners[].gross` in the
    // template would put arithmetic in the render layer, where no test reaches
    // it — docs/site.md §"A correct formula fed the wrong number".
    householdGross: household.gross,
  };
}

/**
 * One pay cut in three, for the sentence and the bar that say it in euro.
 *
 * `keepPer100` is what reaches the person out of the next €100 gross: the
 * marginal rate, which stops being the average one above the ceiling. Null for
 * a household, whose next €100 depends on whose contract it lands on.
 *
 * @param {object} args
 * @param {ReturnType<typeof payslipPanel>} args.payslip
 * @param {{capGross:number, marginalBelowPct:number, marginalAbovePct:number}} args.wedge
 */
export function paySplit({ payslip, wedge }) {
  if (!payslip) return null;
  const { gross, net, insurance, tax, totalDeductions: taken, earners } = payslip;
  // A raise that crosses the ceiling is insured up to it and only taxed above.
  const insured = Math.min(100, Math.max(0, wedge.capGross - gross));
  const taken100 =
    (insured * wedge.marginalBelowPct + (100 - insured) * wedge.marginalAbovePct) / 100;
  return {
    gross,
    net,
    insurance,
    tax,
    taken,
    keepPer100: earners.length === 1 ? 100 - taken100 : null,
  };
}

/**
 * Every earner's monthly NET take-home, whichever basis they were typed in.
 *
 * **The one place a gross becomes a net**, and therefore the only thing the
 * rest of the page has to trust. Rent as a share of pay, the basket, the 30%
 * mortgage line and the position on the earnings ladder are all statements
 * about take-home; fed a gross they are each wrong by around 29% while looking
 * completely ordinary — and the mortgage one is wrong in the direction that
 * says a home is affordable when it is not, which
 * `AGENTS.md` forbids in as many words.
 *
 * Blanks stay blank rather than becoming zero: a second income field nobody has
 * filled in yet is a person not yet described, and `householdNet` skips it.
 *
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} pay
 * @param {object|null} payroll  data.payroll (payroll.json), unmodified
 * @returns {Array<number|null>} one net per entry, in the same positions
 */
export function netsOf(pay, payroll) {
  const params = payrollParams(payroll);
  return (pay?.amounts ?? []).map((n) => {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return null;
    return pay?.basis === "gross" ? bgNetSalary(v, params).net : v;
  });
}

/**
 * What a kept record of pays comes to on hand, for a page that asks one figure
 * for all of them: the total the calculator's home row measures a loan by.
 *
 * @param {{basis:'net'|'gross', amounts:Array<number|null>}} kept  `stores.js#keptPay`
 * @param {object|null} payload  data.payroll (payroll.json), unmodified
 * @param {string} today  `view/freshness.js#sofiaDay`
 * @returns {number|null}  to the cent
 */
export function keptIncome(kept, payload, today) {
  if (kept?.basis === "gross" && !payload) return null;
  const total = householdNet(netsOf(kept, payrollShown(payload, today)));
  return total > 0 ? Math.round(total * 100) / 100 : null;
}

/**
 * The pay the page is worked out for: what the reader typed, or until they do,
 * the country's average wage as a worked example.
 *
 * The example is НСИ's published gross, never a round number of ours: a box
 * left empty (docs/principles.md P7) and an answer that shows what the answer
 * looks like need the same figure on both sides of the toggle, so it goes out
 * in the basis it was published in. With no wage published there is no example
 * and the reader's own empty pay comes back.
 *
 * @param {object} args
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} args.pay
 * @param {boolean} args.answered     whether any pay box holds a figure
 * @param {number} args.anchorGross   `view/country.js#payLadder`'s average gross
 */
export function payOrExample({ pay, answered, anchorGross }) {
  if (answered || !(anchorGross > 0)) return pay;
  return { basis: "gross", amounts: [anchorGross] };
}

/**
 * The same amounts read in the other basis, for the moment the reader flips the
 * toggle.
 *
 * **Converting in place is what keeps the toggle a display choice.** The figure
 * in the box changes from €900 to €1,160 and not one number below it moves,
 * which is the contract the %/€ basket toggle already keeps
 * (`Calculator#setSpendMode`). The alternative — leaving 900 in the box and
 * re-reading it as a gross — silently rewrites every result on the page while
 * the reader believes they changed a label.
 *
 * Rounded to the cent, because it lands in a number input the reader will type
 * over. The round trip is protected by the caller stashing what was typed, not
 * by this rounding being lossless — it is not: €900 net → €1,159.82 gross →
 * €900.00 back is fine, but the general case drifts a cent per flip and a
 * salary that creeps while nobody edits it is its own kind of wrong.
 *
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} pay
 * @param {object|null} payroll
 * @returns {Array<number|null>}
 */
export function convertPay(pay, payroll) {
  const params = payrollParams(payroll);
  const to = pay?.basis === "gross" ? "net" : "gross";
  return (pay?.amounts ?? []).map((n) => {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return null;
    const out = to === "gross" ? bgGrossFromNet(v, params) : bgNetSalary(v, params).net;
    return Math.round(out * 100) / 100;
  });
}

/**
 * The household's nominal change in take-home, and which earners still owe an
 * answer for it.
 *
 * The two travel together because the row renders one or the other and must
 * never render both: a percentage computed over the earners who happen to have
 * filled the field in, beside a prompt asking the rest to fill it in, is a
 * figure about part of a household presented as the household's.
 * `mirror.js#householdNetRaisePct` returns NaN in that state; this says who to
 * name.
 *
 * @param {object} args
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} args.pay
 * @param {Array<number|null|undefined>} args.raises  percent, one per earner
 * @param {object|null} args.payroll
 * @returns {{pct:number, missing:Array<{index:number, ordinal:number}>}}
 */
export function householdRaise({ pay, raises, payroll }) {
  const missing = [];
  (pay?.amounts ?? []).forEach((n, index) => {
    const amount = Number(n);
    if (!Number.isFinite(amount) || amount <= 0) return;
    // Same guard as `householdNetRaisePct`, and for the same reason: 0 is an
    // answer and `null` is not, but both coerce to 0. The two must agree about
    // which earners are missing, or the row names nobody while the figure stays
    // NaN.
    const stated = (raises ?? [])[index];
    const r = Number(stated);
    const unanswered =
      stated === null || stated === undefined || stated === "" || !Number.isFinite(r) || r <= -100;
    if (unanswered) missing.push({ index, ordinal: index + 1 });
  });
  return {
    pct: householdNetRaisePct(
      { basis: pay?.basis ?? "net", amounts: pay?.amounts, raises },
      payrollParams(payroll)
    ),
    missing,
  };
}

/**
 * Where each earner sits on the published net-earnings ladder.
 *
 * **The ladder ranks people, not households.** Its rungs are individual
 * full-time earnings (Eurostat SES, re-levelled onto НСИ's national mean — see
 * `mirror.js#buildLadder`), so a household total read off it is a unit
 * mismatch of exactly the kind that once pushed every Sofia salary to the 99th
 * percentile: two people on €900 each would be reported as out-earning 78% of
 * Sofia, when what is true is that each of them out-earns 34%.
 *
 * So this ranks earner by earner and returns one row apiece. There is no
 * argument through which a total could be passed, which is the point.
 *
 * `bottom` marks a pay on the ladder's lowest rung, where `ahead` is a bound
 * ("in the bottom {ahead}%") rather than a position (`mirror.js#ladderPosition`).
 *
 * @param {object} args
 * @param {Array<number|null|undefined>} args.nets  monthly NET take-home per earner
 * @param {number[]} args.ladder  the 11 NET rungs from mirror.js#buildLadder
 * @returns {Array<{index:number, net:number, rank:number, ahead:number, bottom:boolean}>}
 */
export function earnerRanks({ nets, ladder }) {
  if (!ladder?.length) return [];
  const out = [];
  (nets ?? []).forEach((n, index) => {
    const net = Number(n);
    if (!Number.isFinite(net) || net <= 0) return;
    const { rank, bottom } = ladderPosition(net, ladder);
    if (rank > 0) out.push({ index, ordinal: index + 1, net, rank, ahead: pctAhead(rank), bottom });
  });
  return out;
}

/**
 * The span a household's positions cover, for the surfaces that state one.
 *
 * `bottom` says the low end is a bound rather than a position. A bounded rank
 * is the lowest rung's top cut and every interpolated rank starts there, so the
 * earners on the bottom rung are always the ones at `low`.
 *
 * @param {Array<{ahead:number, bottom?:boolean}>} ranks  `earnerRanks` output
 * @returns {{low:number, high:number, bottom:boolean} | null}
 */
export function rankRange(ranks) {
  const rows = ranks ?? [];
  if (!rows.length) return null;
  const ahead = rows.map((r) => r.ahead);
  return { low: Math.min(...ahead), high: Math.max(...ahead), bottom: rows.some((r) => r.bottom) };
}

/**
 * Each earner against the Sofia average, as a percentage and a direction.
 *
 * **Per earner, because НСИ publish a wage and not a household income.** The
 * comparator asks "how does what you earn compare with what people here earn",
 * and answering it with a two-earner total says a household of two on €900 each
 * is 21% above the average worker. Both halves of that sentence are true
 * numbers; together they are a false claim.
 *
 * The percentage is **rounded before the direction is chosen**, so the word and
 * the figure can never disagree. Choosing «над» off the exact value and then
 * printing a rounded 1% leaves «1% над средната» sitting inside the dead zone
 * the direction words exist to keep quiet about.
 *
 * `direction` and not a word: this file picks numbers, and the component that
 * renders them picks the language. Returning «над» here would put Bulgarian in
 * the layer that has no `$lang` to switch it with.
 *
 * @param {object} args
 * @param {Array<number|null|undefined>} args.nets  monthly NET take-home per earner
 * @param {number} args.regionNet  the chosen област's average wage, net, EUR/month
 * @returns {Array<{index:number, net:number, diffPct:number, magnitudePct:number,
 *                  direction:'above'|'below'|'equal'}>}
 */
export function regionGap({ nets, regionNet }) {
  const ref = Number(regionNet);
  if (!Number.isFinite(ref) || ref <= 0) return [];
  const out = [];
  (nets ?? []).forEach((n, index) => {
    const net = Number(n);
    if (!Number.isFinite(net) || net <= 0) return;
    const gap = wageGap(net, ref);
    if (!gap) return;
    out.push({
      index,
      // Which income the sentence is about, as the reader counts them. Decided
      // here so no template does `index + 1` in the middle of a string —
      // arithmetic in the render layer is arithmetic no test can reach, and
      // `verify_template_safety` refuses to see it interpolated into markup.
      ordinal: index + 1,
      net,
      ...gap,
    });
  });
  return out;
}

/**
 * The chosen sector's published average, and how the reader sits against it.
 *
 * Selection, not arithmetic: the value and the period are НСИ's own published
 * cells, picked by `key` out of `sector_salary.json`. The one computation is
 * the gross-to-net conversion and the gap, both handed to `mirror.js`, both in
 * the reader's own tab.
 *
 * **This returns no rank, and there is none to return.** Nobody publishes a pay
 * distribution by economic activity for Bulgaria — Eurostat's `earn_ses_monthly`
 * carries no NACE section for BG at all, only broad groupings, of which just
 * the whole-economy one is populated at the vintage the site reads —
 * so `gap` is a distance from an average and the copy beside it has to say so.
 * `mirror.js#meanRungPosition` is what lets a reader correct for it, and it is
 * deliberately not reachable from here with a sector figure.
 *
 * @param {object} args
 * @param {object|null} args.sectorSalary  data.sectorSalary (sector_salary.json)
 * @param {string} args.key  the chosen sector's English name, as НСИ print it
 * @param {Array<number|null|undefined>} args.nets  monthly NET per earner
 * @param {object|null} args.payroll  data.payroll
 * @returns {{bgName:string, enName:string, gross:number, net:number,
 *            refPeriod:string, isPreliminary:boolean, sourceUrl:string,
 *            sourceUrlBg:string, gaps:Array<object>} | null} null when unselected
 */
export function sectorComparison({ sectorSalary, key, nets, payroll }) {
  const rows = Array.isArray(sectorSalary?.sectors) ? sectorSalary.sectors : [];
  // The all-activities row resolves to nothing here, not just to nothing in the
  // picker. `sectorOptions` leaves it out because it is not an economic
  // activity; refusing it again at the lookup is what makes that structural
  // rather than a property of one list — a key reaching this function from
  // anywhere else still cannot produce «средната за „Общо“» under a sentence
  // about the reader's own sector.
  const row = rows.find((s) => s?.en_name === key && s?.en_name !== SECTOR_TOTAL_KEY);
  const gross = Number(row?.value_eur);
  if (!row || !Number.isFinite(gross) || gross <= 0) return null;

  const params = payrollParams(payroll);
  const net = bgNetSalary(gross, params).net;
  const gaps = [];
  (nets ?? []).forEach((n, index) => {
    const own = Number(n);
    if (!Number.isFinite(own) || own <= 0) return;
    const gap = wageGap(own, net);
    if (gap) gaps.push({ index, ordinal: index + 1, net: own, ...gap });
  });

  return {
    bgName: String(row.bg_name ?? ""),
    enName: String(row.en_name ?? ""),
    gross,
    net,
    refPeriod: String(sectorSalary?.ref_period ?? ""),
    isPreliminary: Boolean(sectorSalary?.is_preliminary),
    // One URL per language, because the labels differ between the two editions.
    // A Bulgarian reader sent to the English workbook cannot find the row they
    // just read — the verify link has to land on the file the label came from,
    // or it demonstrates nothing (P3, P9).
    sourceUrl: String(sectorSalary?.source_url ?? ""),
    sourceUrlBg: String(sectorSalary?.source_url_bg ?? sectorSalary?.source_url ?? ""),
    gaps,
  };
}

/**
 * The picker's options, in НСИ's own row order with their own labels.
 *
 * Their order is the classification's, not a ranking, and it is kept because
 * re-sorting by wage would turn a list of sections into a league table — a
 * different claim, made by the ordering rather than by any number on it.
 *
 * **The all-activities row is not one of them.** НСИ head the table with
 * `Total` / «Общо», which is the figure the sections are read against rather
 * than an economic activity anybody works in. In a picker labelled «Сектор»
 * it collects the reader who cannot find their own line, and answers
 * them with a distance from the whole economy under a caveat that calls it a
 * broad КИД-2008 section. It stays in the payload — the connector's regression
 * guard is that it sits inside the range of the sections — and is dropped
 * here, where its label would be a claim about somebody's industry.
 *
 * **Each option leads with the everyday words for the work and ends with НСИ's
 * name in full** (`content.js#SECTOR_HINTS`, which is where the reasoning
 * lives). The order is that way round because a phone shows the front of the
 * closed control and truncates the rest, and the front is the part a reader
 * uses to find their line — «Създаване и разпространение на информация и
 * творчески продукти; далекосъобщения» is 78 characters that do not contain
 * the word for anybody's job.
 *
 * **The hint can only ever be added to НСИ's label, never substituted for it.**
 * The template below composes in one direction and there is no branch that
 * returns a hint alone, so an option cannot end up naming a section something
 * НСИ did not call it. A section with no hint — or one they rename tomorrow —
 * falls back to their label by itself, which is the degraded state that is
 * still correct rather than the one that is still readable.
 *
 * @param {object|null} sectorSalary  data.sectorSalary
 * @param {Record<string, {bg:string, en:string}>} [hints]  injectable for tests
 * @returns {Array<{key:string, bg:string, en:string}>}
 */
export function sectorOptions(sectorSalary, hints = SECTOR_HINTS) {
  const rows = Array.isArray(sectorSalary?.sectors) ? sectorSalary.sectors : [];
  const lead = (hint, name) => (hint ? `${hint} · ${name}` : name);
  return rows
    .filter((s) => s?.en_name && s?.bg_name && String(s.en_name) !== SECTOR_TOTAL_KEY)
    .map((s) => {
      const hint = hints?.[String(s.en_name)];
      return {
        key: String(s.en_name),
        bg: lead(hint?.bg, String(s.bg_name)),
        en: lead(hint?.en, String(s.en_name)),
      };
    });
}

/** НСИ's own label for the all-activities row, which is not a sector. */
export const SECTOR_TOTAL_KEY = "Total";

/** What `payroll.json` says about itself; every other key is a parameter. */
const ENVELOPE_KEYS = [
  "schema_version",
  "as_of",
  "source",
  "source_url",
  "payload_name",
  "bgn_per_eur",
  "scheduled_changes",
  "notes",
];

/** The figures a single act can move ahead of its year, by `scheduled_changes` field. */
const SCHEDULED_FIELDS = Object.freeze({
  min_wage_gross: "min_wage_gross",
  max_insurable_income: "max_insurable_income",
});

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * The payroll payload as the law stands on `today`, in the payload's own shape.
 *
 * **By the calendar, to the day.** `payroll.json` is stamped the day the
 * pipeline ran and the site is static, so on its own it answers "what was the
 * law when we last published" — and the statutory boundary is midnight on
 * 1 January, when no refresh has run, merged and deployed. Two things in the
 * payload are dated ahead, and each is applied from its day by the reader's
 * calendar in Sofia:
 *
 * - `next`, the whole following set, replaces every parameter. Only the
 *   envelope survives, so a citation or an accident range the new set does not
 *   carry cannot be inherited from the old one.
 * - a `scheduled_changes` row replaces the one figure it names, where its act
 *   is in the gazette and the rest of its year is not. Its lev twin goes and
 *   its citation becomes the row's: left behind, they describe another number.
 *
 * The pages draw `payrollShown` below, which reaches a printed set two weeks
 * early. This is for a question about a day: what a December payslip follows,
 * and which minimum wage a dated Eurostat row is about (`view/europe.js`).
 *
 * @param {object|null} payload  data.payroll (payroll.json), unmodified
 * @param {string} today  `view/freshness.js#sofiaDay`, "" when there is no reader
 * @returns {object|null}
 */
export function payrollInForce(payload, today) {
  if (!payload || !isDay(today)) return payload ?? null;
  const rows = Array.isArray(payload.scheduled_changes) ? payload.scheduled_changes : [];
  const next = payload.next;
  const promoted = next && isDay(next.effective_from) && next.effective_from <= today;

  let out = payload;
  if (promoted) {
    out = Object.fromEntries(ENVELOPE_KEYS.filter((k) => k in payload).map((k) => [k, payload[k]]));
    Object.assign(out, next);
  }
  const arrived = rows.filter(
    (r) =>
      r?.field in SCHEDULED_FIELDS &&
      isDay(r.effective_from) &&
      r.effective_from <= today &&
      Number.isFinite(r.value_eur) &&
      // A set that came into force on or after the change's own day already
      // carries it; applying the row again would let it outlive a later act.
      !(isDay(out.effective_from) && out.effective_from >= r.effective_from)
  );
  if (!promoted && !arrived.length) return payload;

  out = { ...out, scheduled_changes: rows.filter((r) => !arrived.includes(r)) };
  for (const r of arrived) {
    const field = SCHEDULED_FIELDS[r.field];
    out[`${field}_eur`] = r.value_eur;
    delete out[`${field}_bgn`];
    // The figure's citation is now the row's own act, or none: the set's
    // gazette issue never printed this number.
    out[`${field}_source`] = {
      source_url: r.source_url ?? "",
      provision: r.provision ?? "",
      gazette_issue: r.gazette_issue ?? null,
      gazette_date: r.gazette_date ?? null,
    };
  }
  return out;
}

/**
 * How many days before its own a printed set is the one the pages use. The
 * year's budget act comes out in the last weeks of December, and from then on
 * the pay somebody is asking about is January's. Further off than two weeks the
 * next payslip is still one under the old set, so the calendar decides.
 */
export const SHOWN_AHEAD_DAYS = 14;

/** The reader's day, or at build, which has no reader, the payload's own. */
const dayFor = (payload, today) => (isDay(today) ? today : payload?.as_of);

/**
 * The set the pages compute with: the one in force, and once the next one is
 * printed and at most `SHOWN_AHEAD_DAYS` away, that one.
 *
 * `payrollNow` in the calculator and every view that takes the whole payload go
 * through here, so no two pages can be on two years. Whatever prints a figure
 * of it says from which day while that day has not come (`payrollNotice`).
 *
 * @param {object|null} payload  data.payroll (payroll.json), unmodified
 * @param {string} today  `view/freshness.js#sofiaDay`, "" at build
 * @returns {object|null}
 */
export function payrollShown(payload, today) {
  const day = dayFor(payload, today);
  const from = payload?.next?.effective_from;
  const away = isDay(day) && isDay(from) ? (Date.parse(from) - Date.parse(day)) / 86400000 : 0;
  return payrollInForce(payload, away > 0 && away <= SHOWN_AHEAD_DAYS ? from : day);
}

/**
 * What a reader is owed about the payroll year: that the sums are a year
 * behind, or that they are under rules which have not started.
 *
 * `ahead` is the shown set's first day while it has not come. It is said at
 * build too: «от 1 януари 2027 г.» is as true of those rules on 5 January, to a
 * reader whose page never ran a script, as it was on the day it was served.
 *
 * `lag` is P4 for a statute. From 1 January every net pay, payslip line, wedge
 * and rank here is computed under last year's ЗБДОО until somebody transcribes
 * the new one, and each figure looks ordinary. It says which year the sums use
 * and nothing about why: whether the act is unprinted or merely unentered is
 * not something the payload knows. It clears itself when a refreshed payload
 * carries the year.
 *
 * @param {object|null} payload  data.payroll (payroll.json), unmodified
 * @param {string} today  `view/freshness.js#sofiaDay`, "" at build
 * @returns {{lag: null|{year:number, currentYear:number, minWageCurrent:boolean},
 *   ahead: null|{from:string}}}
 */
export function payrollNotice(payload, today) {
  const now = payrollShown(payload, today);
  const day = dayFor(payload, today);
  const from = now?.effective_from;
  const ahead = isDay(day) && isDay(from) && from > day ? { from } : null;
  if (!payload || !isDay(today)) return { lag: null, ahead };
  const currentYear = Number(today.slice(0, 4));

  const lag =
    Number.isInteger(now.effective_year) && now.effective_year < currentYear
      ? {
          year: now.effective_year,
          currentYear,
          // The one figure that can already be this year's while the set is not.
          minWageCurrent: now.min_wage_gross_eur !== payload.min_wage_gross_eur,
        }
      : null;
  return { lag, ahead };
}

/**
 * A figure's label, saying from which day it counts while that day has not
 * come: «Минимална заплата, от 1 януари 2027 г.», and the bare label after.
 *
 * @param {{bg:string, en:string}} label
 * @param {{ahead: null|{from:string}}} note  from `payrollNotice`
 * @returns {{bg:string, en:string}}
 */
export function labelFrom(label, { ahead }) {
  if (!ahead) return label;
  const said = (lang) =>
    `${label[lang]}, ${t(COPY.payrollFrom, lang, { from: dateLong(ahead.from, lang) })}`;
  return { bg: said("bg"), en: said("en") };
}

/**
 * The `scheduled_changes` row describing the insurance ceiling, or undefined.
 *
 * `scheduled_changes` is a published, dated, sourced list. Both readers below
 * pick the row by field name rather than by position, so an entry for a
 * different field cannot supply the ceiling's value or its date.
 *
 * @param {object|null} payload  data.payroll
 */
function maxInsurableChange(payload) {
  const rows = payload?.scheduled_changes;
  return Array.isArray(rows) ? rows.find((r) => r?.field === "max_insurable_income") : undefined;
}

/**
 * The legislated next maximum insurable income, if `payroll.json` carries one.
 *
 * Read defensively: a row whose value is not a number must produce `null`
 * rather than a figure the panel would render as a euro amount.
 *
 * @param {object|null} payload  data.payroll
 * @returns {number|null} EUR/month
 */
export function scheduledMaxInsurable(payload) {
  const v = maxInsurableChange(payload)?.value_eur;
  return Number.isFinite(v) ? v : null;
}

/**
 * The date that scheduled change takes effect, as an ISO string, or `null`.
 *
 * **`effective_from` is an ISO date and never prose**, held by
 * `test_a_scheduled_change_carries_a_real_date_not_a_condition`. Prose like
 * "2026 (pending the regular state budget)" leaves the panel able to say only
 * "when it does", and it rots twice over the moment the budget passes: undated,
 * and wrong about the change still being conditional. This returns the value
 * only when it parses, so prose arriving anyway degrades to the dateless
 * wording rather than rendering "pending the regular state budget" as a date.
 *
 * @param {object|null} payload  data.payroll
 * @returns {string|null} "YYYY-MM-DD"
 */
export function scheduledMaxInsurableFrom(payload) {
  const from = maxInsurableChange(payload)?.effective_from;
  if (typeof from !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(from)) return null;
  return Number.isNaN(Date.parse(from)) ? null : from;
}
