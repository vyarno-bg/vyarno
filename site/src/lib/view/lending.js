/**
 * A loan's rate at the newest month out, whichever bank printed it first.
 *
 * БНБ collect the rates on new loans and report them to the ЕЦБ, and their own
 * workbook has a month about nine days before the ЕЦБ's table does. The
 * pipeline publishes those days' figure beside the ЕЦБ's as `early`
 * (`mortgage.py#rate_ahead_of_ecb`), and this puts it in front of them, once,
 * where the payloads are read. So every page has the same newest month, and
 * none can miss it by reading the block itself.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_lending.mjs`.
 */
import { COPY } from "../content.js";

/** As the ЕЦБ print it, so the figure does not move when their month arrives. */
const twoDecimals = (value) => Math.round(value * 100) / 100;

/**
 * A rate block carried on by the months only БНБ have. `before` is the block's
 * own source, up to its own last month, for a line drawn over both; a figure
 * kept beside the rate is still that source's, and says so.
 *
 * @param {object|null|undefined} block
 */
export function newestRate(block) {
  const early = block?.early;
  if (!early || !(String(early.ref_period) > String(block.ref_period))) return block ?? null;
  const ahead = Object.fromEntries(
    Object.entries(early.series_by_period).map(([month, value]) => [month, twoDecimals(value)])
  );
  const { source, source_url, ref_period } = block;
  return {
    ...block,
    source: early.source,
    dataset: early.dataset,
    source_url: early.source_url,
    ref_period: early.ref_period,
    value_pct: ahead[early.ref_period],
    series_by_period: { ...block.series_by_period, ...ahead },
    before: { source, source_url, ref_period },
    ...(block.aprc ? { aprc: { ...block.aprc, source } } : { aprc_source: source }),
  };
}

/**
 * Whose a rate's months are, oldest first: where one bank's end, the other's
 * carry on.
 *
 * @param {object|null|undefined} block  a block `newestRate` gave
 * @returns {Array<{source: string, sourceUrl: string, from: string, to: string}>}
 */
export function rateBanks(block) {
  const months = Object.keys(block?.series_by_period ?? {}).sort();
  return [block?.before, block].filter(Boolean).map((bank, i, all) => ({
    source: bank.source,
    sourceUrl: bank.source_url,
    from: i ? months.find((month) => month > all[0].ref_period) : months[0],
    to: bank.ref_period,
  }));
}

const RATE_IN = Object.freeze({ mortgage: "new_business", credit: "consumer" });

/**
 * A payload as the pages read it.
 *
 * @param {string} key  one of `PAYLOADS[].key`
 * @param {object|null} payload
 */
export function atItsNewest(key, payload) {
  const at = RATE_IN[key];
  return at && payload?.[at] ? { ...payload, [at]: newestRate(payload[at]) } : payload;
}

/** The bank a rate is from, named alone: «ЕЦБ», "ECB". */
export const bankOf = (source) => (source === "bnb" ? COPY.crdWhoseBnb : COPY.crdWhoseEcb);

/** The bank a rate is from inside a sentence, where English wants an article. */
export const bankInText = (source) => (source === "bnb" ? COPY.crdWhoseBnb : COPY.crdTheEcb);
