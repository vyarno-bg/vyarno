/**
 * The menus, and the one list every one of them is drawn from.
 *
 * The masthead's bar and its panels, the phone's tab bar, the row under the
 * masthead, `/vsichko/`, the calculator's list, the two questions under every
 * other answer and the footer all read this file, so an answer joins them all
 * by one entry here. A list on each surface is a chance for an answer to be
 * missing from the one a reader uses, and to go by three names.
 *
 * An entry is an ANSWER and not a page: `/salary/` holds four that people come
 * for with four different words, so an entry's `href` may carry an anchor.
 * `verify_render_prerender.mjs` holds the list from both ends: every page the
 * build writes is reached from here or from `/vsichko/`, and every address
 * here is a page the build writes and an id that page serves.
 *
 * Labels and questions are COPY keys, so the copy rules reach them.
 */
import { COPY } from "./content.js";
import { cityCodeFromPath } from "./city-path.js";

/**
 * Every answer, in the order every surface draws them.
 *
 * `tab`     the word it is found under (`TABS`).
 * `href`    the Bulgarian path; every surface writes it through
 *           `stores.js#langHref`.
 * `asks`    the question it answers, which is how it is offered to somebody who
 *           has not met it.
 * `figure`  the live figure beside it, by its name in `view/nav.js#toolFigures`.
 * `next`    what a reader asks once this one is answered, by id. An answer
 *           inside a page leads where its page does unless it says otherwise.
 * `short`   what a phone's row says for a label that does not fit it whole: a
 *           shorter word, or the same words on two lines.
 * `wide`    left out of that row, which holds five.
 *
 * A page's own entry stands before the anchors on it, because a page opened
 * with no anchor is that entry.
 */
export const TOOLS = Object.freeze(
  [
    {
      id: "calc",
      tab: "prices",
      href: "/",
      icon: "calc",
      label: COPY.navMine,
      short: COPY.navMineShort,
      asks: COPY.navMineAsks,
    },
    {
      id: "calendar",
      tab: "prices",
      href: "/kalendar/",
      icon: "calendar",
      label: COPY.navCalendar,
      short: COPY.navCalendarShort,
      asks: COPY.navCalendarAsks,
      next: ["how", "averages"],
    },
    {
      id: "prices",
      tab: "prices",
      href: "/ceni/",
      icon: "basket",
      label: COPY.navGoods,
      asks: COPY.navGoodsAsks,
      figure: "prices",
      next: ["calc", "oldmoney"],
    },
    {
      id: "how",
      tab: "prices",
      href: "/how/",
      icon: "trend",
      label: COPY.navInflation,
      asks: COPY.navInflationAsks,
      figure: "inflation",
      next: ["calc", "market"],
    },
    {
      id: "oldmoney",
      tab: "prices",
      href: "/inflacia/",
      icon: "past",
      label: COPY.navBefore,
      asks: COPY.navBeforeAsks,
      figure: "oldmoney",
      next: ["calc", "prices"],
    },
    {
      id: "europe",
      tab: "prices",
      href: "/evropa/",
      icon: "globe",
      label: COPY.navEurope,
      asks: COPY.navEuropeAsks,
      figure: "europe",
      wide: true,
      next: ["averages", "how"],
    },
    {
      id: "salary",
      tab: "salary",
      href: "/salary/",
      icon: "payslip",
      label: COPY.navNet,
      asks: COPY.navNetAsks,
      next: ["raise", "taxback"],
    },
    {
      id: "minwage",
      tab: "salary",
      href: "/salary/#min-wage",
      icon: "coin",
      label: COPY.navMinWage,
      asks: COPY.navMinWageAsks,
      figure: "salary",
      wide: true,
    },
    {
      id: "raise",
      tab: "salary",
      href: "/#q-raise-h",
      icon: "steps",
      label: COPY.navRaise,
      asks: COPY.navRaiseAsks,
    },
    {
      id: "averages",
      tab: "salary",
      href: "/salary/#averages",
      icon: "people",
      label: COPY.navAverage,
      asks: COPY.navAverageAsks,
      figure: "averages",
      next: ["europe", "raise"],
    },
    {
      id: "contracts",
      tab: "salary",
      href: "/honorar/",
      icon: "contract",
      label: COPY.navContract,
      asks: COPY.navContractAsks,
      next: ["salary", "benefits"],
    },
    {
      id: "jobless",
      tab: "salary",
      href: "/obezshteteniya/#unemployment",
      icon: "briefcase",
      label: COPY.navJobless,
      asks: COPY.navJoblessAsks,
      figure: "jobless",
    },
    {
      id: "benefits",
      tab: "family",
      href: "/obezshteteniya/",
      icon: "cross",
      label: COPY.navSick,
      asks: COPY.navSickAsks,
      figure: "benefits",
      next: ["salary", "taxback"],
    },
    {
      id: "maternity",
      tab: "family",
      href: "/obezshteteniya/#maternity",
      icon: "pram",
      label: COPY.navMaternity,
      asks: COPY.navMaternityAsks,
      figure: "maternity",
    },
    {
      id: "taxback",
      tab: "family",
      href: "/za-decata/",
      icon: "child",
      label: COPY.navTaxback,
      asks: COPY.navTaxbackAsks,
      figure: "taxback",
      next: ["maternity", "salary"],
    },
    {
      id: "telk",
      tab: "family",
      href: "/salary/#telk",
      icon: "wheelchair",
      label: COPY.navTelk,
      asks: COPY.navTelkAsks,
    },
    {
      id: "market",
      tab: "homes",
      href: "/market/",
      icon: "pin",
      label: COPY.navHomePrices,
      asks: COPY.navHomePricesAsks,
      figure: "market",
      next: ["squares", "budget"],
    },
    {
      id: "squares",
      tab: "homes",
      href: "/kvadrati/",
      icon: "square",
      label: COPY.navSpace,
      asks: COPY.navSpaceAsks,
      figure: "squares",
      next: ["budget", "credit"],
    },
    {
      id: "budget",
      tab: "homes",
      href: "/#q-home-h",
      icon: "wallet",
      label: COPY.navBudget,
      asks: COPY.navBudgetAsks,
    },
    {
      id: "rent",
      tab: "homes",
      href: "/#q-rent-h",
      icon: "door",
      label: COPY.navRent,
      asks: COPY.navRentAsks,
    },
    {
      id: "deal",
      tab: "homes",
      href: "/sdelka/",
      icon: "key",
      label: COPY.navDeal,
      short: COPY.navDealShort,
      asks: COPY.navDealAsks,
      figure: "deal",
      next: ["market", "credit"],
    },
    {
      id: "selling",
      tab: "homes",
      href: "/sdelka/#sell",
      icon: "sign",
      label: COPY.navSelling,
      asks: COPY.navSellingAsks,
      wide: true,
    },
    {
      id: "credit",
      tab: "loans",
      href: "/credit/",
      icon: "note",
      label: COPY.navPayment,
      asks: COPY.navPaymentAsks,
      next: ["budget", "rentbuy"],
    },
    {
      id: "borrow",
      tab: "loans",
      href: "/credit/#capacity",
      icon: "bank",
      label: COPY.navBorrow,
      asks: COPY.navBorrowAsks,
    },
    {
      id: "rentbuy",
      tab: "loans",
      href: "/naem-ili-pokupka/",
      icon: "fork",
      label: COPY.navRentOrBuy,
      asks: COPY.navRentOrBuyAsks,
      next: ["rent", "credit"],
    },
    {
      id: "rates",
      tab: "loans",
      href: "/credit/#glance",
      icon: "percent",
      label: COPY.navRates,
      asks: COPY.navRatesAsks,
      figure: "credit",
      next: ["oldmoney", "credit"],
    },
  ].map(Object.freeze)
);

const tool = (id) => TOOLS.find((each) => each.id === id);

/** A tab's answers, in order. */
export const toolsIn = (id) => TOOLS.filter((each) => each.tab === id);

/**
 * The five words, in the order every surface draws them: the phone's tab bar
 * and the wide screen's bar are this one list, so nobody learns two menus. Five
 * is the most a thumb tells apart and the most a 960px bar holds. `href` is
 * where a tab goes, which is its first answer.
 */
export const TABS = Object.freeze(
  [
    { id: "prices", label: COPY.navPrices, icon: "tag" },
    { id: "salary", label: COPY.navSalary, icon: "payslip" },
    { id: "family", label: COPY.navFamily, icon: "umbrella" },
    { id: "homes", label: COPY.navHomes, icon: "house" },
    { id: "loans", label: COPY.navLoans, icon: "percent" },
  ].map((tab) => Object.freeze({ ...tab, href: toolsIn(tab.id)[0].href }))
);

/** `/vsichko/`: under no tab, because it is the page that lists them. */
export const DIRECTORY = Object.freeze({
  id: "all",
  href: "/vsichko/",
  icon: "grid",
  label: COPY.navAll,
});

/**
 * Answers with no entry of their own, which `/vsichko/` names in a line under
 * their tab. `as` is the entry marked for a reader who arrives at one that the
 * page's own entry does not answer.
 */
export const ALSO = Object.freeze({
  prices: [
    { href: "/#q-cash-h", label: COPY.navAlsoSavings },
    { href: "/how/#work", label: COPY.navAlsoUnemployment },
  ],
  salary: [
    { href: "/#q-place-h", label: COPY.navAlsoPlace, as: "averages" },
    { href: "/salary/#employer", label: COPY.navAlsoEmployer },
  ],
  family: [],
  homes: [],
  loans: [
    { href: "/credit/#deposits", label: COPY.navAlsoDeposits, as: "rates" },
    { href: "/credit/#other", label: COPY.navAlsoCards, as: "rates" },
  ],
});

/**
 * What the calculator's page offers besides itself, under the five words. The
 * answers on that page are above the list, so it leaves them out.
 */
export const OTHERS = Object.freeze(
  TABS.map((tab) => ({
    ...tab,
    tools: toolsIn(tab.id).filter((each) => each.href.split("#")[0] !== "/"),
  }))
);

/** What the page's answer leads to; `hash` where the reader is on one inside it. */
export function nextFrom(id, hash = "") {
  const page = tool(id);
  return (toolAt(page.href, hash)?.next ?? page.next).map(tool);
}

/**
 * The entry an address is, or null: the one with its anchor, else the page's
 * own, and for a city's page the homes' prices. `/legal/`, `/support/`,
 * `/posetiteli/` and `/404.html` are none of them.
 *
 * @param {string|null} page  the Bulgarian path
 * @param {string} [hash]     `location.hash`, "#" included
 * @param {boolean} [wide]    whether a `wide` entry is drawn; where it is not,
 *                            its page's own entry stands for it
 */
export function toolAt(page, hash = "", wide = true) {
  if (!page) return null;
  if (page === DIRECTORY.href) return DIRECTORY;
  if (hash) {
    const also = Object.values(ALSO)
      .flat()
      .find((each) => each.as && each.href === page + hash);
    const named = TOOLS.find((each) => each.href === page + hash) ?? tool(also?.as);
    if (named && (wide || !named.wide)) return named;
  }
  return (
    TOOLS.find((each) => each.href === page) ?? (cityCodeFromPath(page) ? tool("market") : null)
  );
}

/** The tab an address is under, or null. The row under the masthead is its answers. */
export function tabAt(page, hash = "") {
  const at = toolAt(page, hash);
  return TABS.find((tab) => tab.id === at?.tab) ?? null;
}

/**
 * How a link is current at an address: `"page"` when it goes to the page
 * itself, `"true"` when it names what the page is under, null when neither. The
 * two values are `aria-current`'s own, and the difference is what a screen
 * reader says: «Имоти» on `/sdelka/` is the section, not the page.
 *
 * @param {{id: string, href: string, tab?: string}} item  a tab, an entry or the directory
 * @returns {"page"|"true"|null}
 */
export function currentness(item, page, hash = "", wide = true) {
  const at = toolAt(page, hash, wide);
  if (!at) return null;
  const mine = item === at || (!item.tab && item.id === at.tab);
  if (!mine) return null;
  return item.href.split("#")[0] === page ? "page" : "true";
}
