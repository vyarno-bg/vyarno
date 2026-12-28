/**
 * Everything a page sends, as `Send.svelte` would be handed it, for a given
 * day's payloads. `verify_worlds.mjs` reads the sentences in every world
 * it has, and `verify_view_sheet.mjs` the addresses and the lengths.
 *
 * The filename carries no `verify_` prefix: nothing here is a test.
 */
import { readFileSync } from "node:fs";
import { contributions, officialInflation } from "../src/lib/mirror.js";
import { benefitsSent } from "../src/lib/sheets/benefits.js";
import { contractsSent } from "../src/lib/sheets/contracts.js";
import { loanSent } from "../src/lib/sheets/credit.js";
import { dealSent } from "../src/lib/sheets/deal.js";
import { figureSent } from "../src/lib/sheets/figure.js";
import { homeSent } from "../src/lib/sheets/home.js";
import { oldmoneySent } from "../src/lib/sheets/oldmoney.js";
import { rentbuySent } from "../src/lib/sheets/rentbuy.js";
import { salarySent } from "../src/lib/sheets/salary.js";
import { squaresSent } from "../src/lib/sheets/squares.js";
import { taxbackSent } from "../src/lib/sheets/taxback.js";
import { EURO_BASE_YEAR, euroWindow, officialBasketWeights } from "../src/lib/view/basket.js";
import { board } from "../src/lib/view/calendar.js";
import { cityCards, cityPage, cityRoster } from "../src/lib/view/city.js";
import { groupsUp, inflationSent, jobless } from "../src/lib/view/country.js";
import { creditLoanBasis } from "../src/lib/view/credit.js";
import { EU_FIGURES, euHundred, euPlace, europeView } from "../src/lib/view/europe.js";
import { euPrices, homeLoan, homes } from "../src/lib/view/housing.js";
import {
  EU_HORIZONS,
  marketAverageDeal,
  marketEuComparison,
  newestHousing,
} from "../src/lib/view/market.js";
import { oldMoneyYears, openingYear } from "../src/lib/view/oldmoney.js";
import { WINDOWS as SPANS, priceList, priceOf } from "../src/lib/view/prices.js";
import { releaseRows } from "../src/lib/view/releases.js";
import { rentBuyBasis } from "../src/lib/view/rentbuy.js";
import { sharePayload } from "../src/lib/view/share.js";
import { PRICE_NAMES } from "../src/lib/price-names.js";
import { WINDOWS } from "./release-rows.mjs";

const windows = JSON.parse(readFileSync(WINDOWS, "utf8"));

/**
 * What the home page can have on its hands: the country's basket, one over it,
 * one near it and one under it, at each kind of window, with its groups rising
 * and with every one of them falling.
 */
export function shares({ hicpCategories }) {
  const divisions = hicpCategories?.categories ?? [];
  if (!divisions.length) return [];
  const refPeriod = hicpCategories.ref_period;
  return ["y1", 2020, EURO_BASE_YEAR].flatMap((anchor) => {
    const official = officialInflation(divisions, anchor);
    const ranked = contributions({
      divisions,
      amounts: officialBasketWeights(divisions),
      splits: [],
      anchor,
      spendable: 1000,
      total: official,
    });
    const given = { official, anchor, euroWindow: euroWindow(divisions), ranked, refPeriod };
    const sunk = [{ ...ranked[0], contributionPp: -0.4 }];
    return [
      { pi: official, verdict: "close", activePreset: "official" },
      { pi: official + 1.3, verdict: "dearer" },
      { pi: official + 0.04, verdict: "close" },
      { pi: -1.2, verdict: "cheaper", ranked: sunk },
      { pi: official - 1, verdict: "cheaper", ranked: [] },
    ].map((over) => sharePayload({ ...given, ...over }));
  });
}

const told = (cards, lang) => cards.filter(Boolean).map((card) => figureSent(card, lang));

/** Page by page, what it may send: `scripts/page-text.mjs`'s names. */
const SENT = {
  app: (data, day, lang) => shares(data).map((share) => homeSent(share, lang)),
  salary: ({ payroll, sectorSalary }, day, lang) => [salarySent(payroll, sectorSalary, day, lang)],
  credit({ mortgage, credit, houseMarket, nsiHousing }, day, lang) {
    const deal = marketAverageDeal(newestHousing(houseMarket, nsiHousing));
    const home = { price: deal.avg?.value ?? null, period: deal.period };
    return [loanSent(home, creditLoanBasis(mortgage, day, credit), lang)];
  },
  deal: (data, day, lang) => ["buy", "sell"].map((side) => dealSent(side, day, lang)),
  squares: (data, day, lang) => [squaresSent(data, lang)],
  rentbuy({ mortgage, credit, houseMarket, nsiHousing }, day, lang) {
    const housing = newestHousing(houseMarket, nsiHousing);
    return [rentbuySent(housing, rentBuyBasis(mortgage, credit, day), day, lang)];
  },
  oldmoney({ hicpHeadline }, day, lang) {
    const years = oldMoneyYears(hicpHeadline);
    // The one it opens on, and the newest, whose change is the least.
    return [openingYear(years), years.at(-1)].map((year) => oldmoneySent(hicpHeadline, year, lang));
  },
  benefits: ({ benefits, payroll }, day, lang) =>
    ["sick", "maternity", "unemployment"].map((tab) =>
      benefitsSent(benefits, payroll, tab, day, lang)
    ),
  taxback: ({ taxRules }, day, lang) => [taxbackSent(taxRules, day, lang)],
  contracts: ({ taxRules, payroll }, day, lang) => [contractsSent(taxRules, payroll, day, lang)],
  calendar: (data, day, lang) =>
    data.hicpHeadline
      ? board(releaseRows(data, windows)).map((card) => figureSent(card, lang))
      : [],
  market(data, day, lang) {
    const eu = marketEuComparison(data.houseMarket);
    const ranked = ["nominal", "real"].flatMap((side) =>
      EU_HORIZONS.map((span) => euPrices(eu, side, span))
    );
    return told([homes(data)[0], ...homeLoan(data), ...ranked], lang);
  },
  how(data, day, lang) {
    const { categories = [], ref_period } = data.hicpCategories ?? {};
    return told(
      [inflationSent(data), groupsUp(categories, ref_period), ...jobless(data, "2000")],
      lang
    );
  },
  europe(data, day, lang) {
    // Both units of the minimum wage, the one figure that has a switch.
    return ["eur", "pps"].flatMap((minimum_wage) => {
      const { first, rankings, minimumWage } = europeView(data, { minimum_wage }, day);
      const placed = EU_FIGURES.map(({ key }) => rankings[key]).filter(Boolean);
      const newer = (r) => (r.key === "minimum_wage" ? minimumWage : null);
      return told([euHundred(first), ...placed.map((r) => euPlace(r, newer(r)))], lang);
    });
  },
  prices(data, day, lang) {
    const { rows, windows } = priceList(data, PRICE_NAMES);
    return told(
      rows.flatMap((row) => SPANS.map((win) => priceOf(row, windows, win))),
      lang
    );
  },
  city: (data, day, lang) =>
    cityRoster(data.cityPrice ?? null).rows.flatMap(({ code }) =>
      told(Object.values(cityCards(cityPage(data, code, day), code)), lang)
    ),
};

export const SENDING = Object.keys(SENT);

/**
 * @param {string} name  a page, by its name in `scripts/page-text.mjs`
 * @param {object} payloads
 * @param {string} day
 * @param {"bg"|"en"} lang
 * @returns {ReturnType<typeof import("../src/lib/view/sheet.js").sendable>[]}
 *   nothing where the page has no figure to send
 */
export const sentFrom = (name, payloads, day, lang) =>
  (SENT[name]?.(payloads, day, lang) ?? []).filter(Boolean);

/** Every line of it a stranger reads: the message's, then the picture's. */
export const linesOn = ({ says, sheet }) =>
  [
    says,
    ...(sheet
      ? [
          sheet.title,
          `${sheet.value} ${sheet.says}`,
          ...[...(sheet.asked ?? []), ...(sheet.lines ?? [])].map(([k, v]) => `${k}: ${v}`),
          sheet.note,
          ...sheet.sources,
        ]
      : []),
  ]
    .filter(Boolean)
    .map((line) => line.replace(/\s+/g, " "));
