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
  bgNetSalary,
  householdNet,
  householdNetRaisePct,
  ladderPosition,
  payrollParams,
  standStillNet,
  wageGap,
} from "../mirror.js";
import { COPY, SECTOR_HINTS, t } from "../content.js";
import { dateLong } from "../format.js";
import { lawDay } from "./freshness.js";

/**
 * The rendered percentile position, clamped to [1, 99].
 *
 * `mirror.js#percentile` returns a position FROM THE BOTTOM. This is the only
 * place the SPA is allowed to turn it into a display number, and it is
 * monotonic by construction: more money never produces a smaller output. The
 * inverted framing ("top N%") renders a very low income as an achievement, and
 * expressing it takes editing this function, where the test lives.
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
 * **It takes the published payroll payload, not a params object**: the wrong
 * wiring here is a breakdown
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
  if (!params) return null;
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
 * come from the same call `payslipPanel` makes, so the gross named in this
 * sentence is the one the pay card prints rather than a second inversion of it.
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
  if (!params) return null;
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
 * filled in yet is a person not yet described, and `householdNet` skips it. So
 * does a gross with no law to work it out by; a net needs none.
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
    if (pay?.basis !== "gross") return v;
    return params ? bgNetSalary(v, params).net : null;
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
    if (!params || !Number.isFinite(v) || v <= 0) return null;
    const out = to === "gross" ? bgGrossFromNet(v, params) : bgNetSalary(v, params).net;
    return Math.round(out * 100) / 100;
  });
}

/**
 * Raises typed in euros, when the pay beside them is flipped to the other side
 * of the payslip: 40 € on a contract is about 31 € in hand, and left as typed
 * the flip would move the answer. The raise is the pay less what it was before.
 *
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} pay
 * @param {number[]} raises  euros a month, NaN where unsaid
 * @param {object|null} payroll
 */
export function convertRaises(pay, raises, payroll) {
  const now = convertPay(pay, payroll);
  const earlier = pay.amounts.map((n, i) => Number(n) - raises[i]);
  const before = convertPay({ basis: pay.basis, amounts: earlier }, payroll);
  return raises.map((r, i) =>
    now[i] === null || before[i] === null ? r : Math.round((now[i] - before[i]) * 100) / 100
  );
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
  const basis = pay?.basis ?? "net";
  const params = payrollParams(payroll);
  return {
    pct:
      basis === "gross" && !params
        ? NaN
        : householdNetRaisePct({ basis, amounts: pay?.amounts, raises }, params),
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
 * `more` is how many of 100 take home more, the question the card asks, and
 * `ahead` places the marker. The two hold on the lowest rung too, where `ahead`
 * is a bound (`mirror.js#ladderPosition`): everybody paid that same wage is
 * inside it, so nobody tied with the reader is counted as paid more.
 *
 * @param {object} args
 * @param {Array<number|null|undefined>} args.nets  monthly NET take-home per earner
 * @param {number[]} args.ladder  the 11 NET rungs from mirror.js#buildLadder
 * @returns {Array<{index:number, ordinal:number, net:number, ahead:number, more:number}>}
 */
export function earnerRanks({ nets, ladder }) {
  if (!ladder?.length) return [];
  const out = [];
  (nets ?? []).forEach((n, index) => {
    const net = Number(n);
    if (!Number.isFinite(net) || net <= 0) return;
    const ahead = pctAhead(ladderPosition(net, ladder).rank);
    if (ahead > 0) out.push({ index, ordinal: index + 1, net, ahead, more: 100 - ahead });
  });
  return out;
}

/**
 * How many of 100 take home more, across a household: one figure per earner,
 * so the span between the best and the worst paid of them.
 *
 * @param {Array<{more:number}>} ranks  `earnerRanks` output
 * @returns {{low:number, high:number} | null}
 */
export function rankRange(ranks) {
  const more = (ranks ?? []).map((r) => r.more);
  return more.length ? { low: Math.min(...more), high: Math.max(...more) } : null;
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
  if (!params) return null;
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
  "read_on",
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
 * early. This is for a question about a day, what a December payslip follows.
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
  const day = lawDay(payload, today);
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
 * carries the year. Said at build too, by the build's own day: a year that is
 * over is still over when the page is read.
 *
 * @param {object|null} payload  data.payroll (payroll.json), unmodified
 * @param {string} today  `view/freshness.js#sofiaDay`, "" at build
 * @returns {{lag: null|{year:number, currentYear:number, minWageCurrent:boolean},
 *   ahead: null|{from:string}}}
 */
export function payrollNotice(payload, today) {
  const now = payrollShown(payload, today);
  const day = lawDay(payload, today);
  const from = now?.effective_from;
  const ahead = isDay(day) && isDay(from) && from > day ? { from } : null;
  if (!payload || !day) return { lag: null, ahead };
  const currentYear = Number(day.slice(0, 4));
  // The one figure that can already be this year's while the set is not.
  const minWageCurrent = (payload.scheduled_changes ?? []).some(
    (row) =>
      row?.field === "min_wage_gross" &&
      isDay(row.effective_from) &&
      row.effective_from.slice(0, 4) === day.slice(0, 4) &&
      row.effective_from <= day
  );

  const lag =
    Number.isInteger(now.effective_year) && now.effective_year < currentYear
      ? { year: now.effective_year, currentYear, minWageCurrent }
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
