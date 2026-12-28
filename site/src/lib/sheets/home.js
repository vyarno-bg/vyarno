/**
 * `/` on one sheet: what the reader's own life costs a month more, and what the
 * page sends of it.
 *
 * What it sends is the one thing on the site that is the sender's own: a rate
 * over their basket, off the closed list of `view/share.js`. Every other page
 * sends an example.
 */
import { COPY, t } from "../content.js";
import { euro, percentSigned, periodLong, periodMonths } from "../format.js";
import { rankedSplit } from "../view/results.js";
import { linesOf, sendable, sheetOf } from "../view/sheet.js";

const PATH = "/";
const rate = (x, lang) => percentSigned(x, 1, lang);
const nameOf = (division, lang) => (lang === "bg" ? division.bg_name : division.en_name);
/** One that rounds to nothing says so, as the list on the page does. */
const about = (x, lang) => (x === 0 ? "≈ " : "") + euro(x, lang);
const prices = (share, lang) =>
  t(COPY.omCardSource, lang, { m: periodLong(share.refPeriod, lang) });

/**
 * The window a figure covers, in words. «От еврото насам» names an event and no
 * length, so both its months go with it: a stranger would take it for a year.
 *
 * @param {ReturnType<typeof import("../view/share.js").sharePayload>} share
 */
export function windowOf({ anchor, windowFrom, windowTo }, lang) {
  if (anchor === "y1") return t(COPY.shareWindowY1, lang);
  if (!windowFrom || !windowTo) return t(COPY.shareWindowSince, lang, { y: String(anchor) });
  return t(COPY.sinceEuroWindow, lang, {
    from: periodLong(windowFrom, lang),
    to: periodLong(windowTo, lang),
  });
}

/** The group that moved the figure most, by name and with no figure of its own. */
const topOf = (share, lang) =>
  share.topBgName &&
  t(share.topPp < 0 ? COPY.shareTopDown : COPY.shareTopUp, lang, {
    c: lang === "bg" ? share.topBgName : share.topEnName,
  });

const VERDICT = {
  dearer: COPY.shareDearer,
  cheaper: COPY.shareCheaper,
  close: COPY.shareClose,
};

/**
 * What `/` sends. Spoken by the reader to somebody else, so «при мен» where the
 * page says «при теб»; before a basket is described it is the country's figure
 * and says so, since the two rates are then one number.
 *
 * @param {ReturnType<typeof import("../view/share.js").sharePayload>} share
 * @param {"bg"|"en"} lang
 */
export function homeSent(share, lang) {
  if (!share) return null;
  const { ownBasket } = share;
  const w = windowOf(share, lang);
  const mine = { w, p: rate(share.piPct, lang), o: rate(share.officialPct, lang) };
  const line = t(ownBasket ? COPY.shareLineMine : COPY.shareLineNoBasket, lang, mine);
  return sendable({
    path: PATH,
    lang,
    says: `${line} ${t(COPY.shareCta, lang)}`,
    sheet: {
      title: t(ownBasket ? COPY.shareTitleMine : COPY.shareTitleNoBasket, lang, { w }),
      value: ownBasket ? mine.p : mine.o,
      says: t(ownBasket ? VERDICT[share.verdict] : COPY.averageBasket, lang),
      note: topOf(share, lang),
      sources: [prices(share, lang)],
    },
  });
}

/**
 * The reader's own answer: the euro a month where a pay is typed, and the rate
 * where only the basket is theirs. Before either it is the page's example.
 *
 * @param {object} a
 * @param {ReturnType<typeof import("../view/share.js").sharePayload>} a.share
 * @param {ReturnType<typeof import("../view/results.js").costLine>} a.cost
 * @param {number} a.net       take-home a month, the example's until one is typed
 * @param {boolean} a.paid     whether the reader typed it
 * @param {number} a.rent
 * @param {number} a.extra     the sum itself, signed, and the rent's part of it
 * @param {number} a.rentExtra
 * @param {Array<object>} a.ranked   `mirror.js#contributions`
 * @param {{bg: string, en: string}|null} a.preset  the ready-made basket, by name
 * @param {{from: string, to: string}} a.ends
 * @param {string} a.payPeriod  the average wage's own quarter
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null}
 */
export function homeSheet(a, lang) {
  const { share, cost, net, paid, rent, preset, ends, payPeriod } = a;
  if (!share) return null;
  const own = share.ownBasket;
  const byPay = cost && (paid || !own);
  const w = windowOf(share, lang);
  const average = [t(COPY.averageBasket, lang), rate(share.officialPct, lang)];
  const mine = [t(COPY.homeSheetRate, lang), rate(share.piPct, lang)];
  const { shown: groups, rentEur } = rankedSplit(a.ranked, Infinity, a);
  const COST = { up: COPY.costUp, down: COPY.costDown, flat: COPY.costFlat };

  return sheetOf({
    path: PATH,
    lang,
    title: t(COPY.homeSheetTitle, lang),
    example: !paid && !own,
    value: byPay ? `≈ ${euro(cost.eur, lang)}` : rate(own ? share.piPct : share.officialPct, lang),
    says: byPay
      ? t(COST[cost.dir], lang)
      : `${t(own ? COPY.yourBasket : COPY.averageBasket, lang)}, ${w}`,
    asked: linesOf(
      byPay && [t(COPY.homeSheetNet, lang), euro(net, lang)],
      byPay && rent > 0 && [t(COPY.rent, lang), euro(rent, lang)],
      [
        t(COPY.homeSheetBasket, lang),
        preset
          ? t(COPY.homeSheetPreset, lang, { p: t(preset, lang) })
          : t(own ? COPY.homeSheetOwn : COPY.averageBasket, lang),
      ],
      [t(COPY.homeSheetSpan, lang), `${periodLong(ends.from, lang)} – ${periodLong(ends.to, lang)}`]
    ),
    lines: byPay
      ? linesOf(
          ...groups.map((r) => [
            nameOf(r.division, lang),
            t(COPY.homeSheetOf, lang, {
              d: about(r.eur, lang),
              s: euro(r.spendEur, lang),
            }),
          ]),
          a.rentExtra !== 0 && [t(COPY.rankRent, lang), about(rentEur, lang)],
          own && mine,
          average
        )
      : linesOf(
          own && average,
          ...groups.map((r) => [nameOf(r.division, lang), percentSigned(r.rate, 1, lang)])
        ),
    note: t(byPay ? COPY.homeSheetNote : COPY.homeSheetRateNote, lang),
    sources: linesOf(
      prices(share, lang),
      byPay && !paid && t(COPY.salSheetAverage, lang, { p: periodMonths(payPeriod, lang) })
    ),
    label: byPay
      ? t(COPY.homeKept, lang, { s: euro(net, lang), w })
      : t(COPY.homeKeptRate, lang, { w }),
  });
}
