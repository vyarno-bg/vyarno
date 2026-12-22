/**
 * The site's tools, and the one list of them.
 *
 * The masthead, the phone's tab bar, the housing row, the questions beside the
 * calculator's answer, the two under every other answer, `/vsichko/` and the
 * footer all read this file, so a page is added to every one of them by adding
 * one entry here. A list on each surface is a chance for a page to be missing
 * from the one a reader uses, and for one page to go by three names.
 *
 * `verify_render_prerender.mjs` holds it from both ends: every page the build
 * writes is reached from an entry here or from `/vsichko/`, and every entry
 * reaches a page the build writes, or an id on one.
 *
 * Labels and questions are COPY keys, so the copy rules reach them.
 */
import { COPY } from "./content.js";
import { cityCodeFromPath } from "./city-path.js";

/** The three groups, in the order every surface draws them. */
export const GROUPS = Object.freeze([
  { id: "money", label: COPY.navGroupMoney },
  // A group the masthead draws as one entry has an address: the entry opens on
  // the group's pages, and with JavaScript off it is this link. Housing's is
  // the hub, whose row carries them all; the numbers' is their first page,
  // whose sections link on to the rest.
  { id: "housing", label: COPY.navHousing, href: "/market/", icon: "house" },
  { id: "numbers", label: COPY.navNumbers, href: "/how/", icon: "bars" },
]);

/**
 * The tools whose tile and menu entry carry a live figure, so that their line
 * is held while it loads. Which figure is `view/nav.js#toolFigures`, and a page
 * nobody opened a menu on does not download it.
 */
export const FIGURED = Object.freeze([
  "calc",
  "prices",
  "oldmoney",
  "salary",
  "benefits",
  "taxback",
  "market",
  "cities",
  "squares",
  "deal",
  "credit",
  "europe",
]);

/**
 * Every tool, in its group's order. `href` is the Bulgarian path; every
 * surface writes it through `stores.js#langHref`. `asks` is the question the
 * page answers, which is how it is offered to somebody who has not met it.
 * `next` is what a reader asks once this page has answered them, by id.
 *
 * «Градове» is an id on the hub rather than a page: the hub's list of cities
 * is where a reader picks one, and each city's page is a child of that list.
 */
export const TOOLS = Object.freeze(
  [
    {
      id: "calc",
      group: "money",
      href: "/",
      icon: "calc",
      label: COPY.navCalc,
      asks: COPY.navCalcAsks,
    },
    {
      id: "prices",
      group: "money",
      href: "/ceni/",
      icon: "tag",
      label: COPY.navPrices,
      asks: COPY.navPricesAsks,
      next: ["calc", "oldmoney"],
    },
    {
      id: "oldmoney",
      group: "money",
      href: "/inflacia/",
      icon: "past",
      label: COPY.navOldMoney,
      asks: COPY.navOldMoneyAsks,
      next: ["calc", "prices"],
      // For the reason «Обезщетения» gives below.
      under: "prices",
    },
    {
      id: "salary",
      group: "money",
      href: "/salary/",
      icon: "payslip",
      label: COPY.navSalary,
      asks: COPY.navSalaryAsks,
      next: ["calc", "benefits"],
    },
    {
      id: "benefits",
      group: "money",
      href: "/obezshteteniya/",
      icon: "umbrella",
      label: COPY.navBenefits,
      asks: COPY.navBenefitsAsks,
      next: ["salary", "taxback"],
      // Five tabs are the most a phone holds and five words the wide bar, so
      // it has no entry of its own: it sits under «Заплата» (`BAR`).
      under: "salary",
    },
    {
      id: "contracts",
      group: "money",
      href: "/honorar/",
      icon: "contract",
      label: COPY.navContracts,
      asks: COPY.navContractsAsks,
      next: ["salary", "benefits"],
      under: "salary",
    },
    {
      id: "taxback",
      group: "money",
      href: "/za-decata/",
      icon: "child",
      label: COPY.navTaxback,
      asks: COPY.navTaxbackAsks,
      next: ["salary", "benefits"],
      under: "salary",
    },
    {
      id: "market",
      group: "housing",
      href: "/market/",
      icon: "trend",
      label: COPY.navMarket,
      asks: COPY.navMarketAsks,
    },
    {
      id: "cities",
      group: "housing",
      href: "/market/#m2",
      icon: "pin",
      label: COPY.navCities,
      asks: COPY.navCitiesAsks,
    },
    {
      id: "squares",
      group: "housing",
      href: "/kvadrati/",
      icon: "square",
      label: COPY.navSquares,
      asks: COPY.navSquaresAsks,
      next: ["credit", "rentbuy"],
    },
    {
      id: "rentbuy",
      group: "housing",
      href: "/naem-ili-pokupka/",
      icon: "fork",
      label: COPY.navRent,
      asks: COPY.navRentAsks,
      next: ["credit", "deal"],
    },
    {
      id: "deal",
      group: "housing",
      href: "/sdelka/",
      icon: "key",
      label: COPY.navDeal,
      asks: COPY.navDealAsks,
      next: ["credit", "rentbuy"],
    },
    {
      id: "credit",
      group: "housing",
      href: "/credit/",
      icon: "percent",
      label: COPY.navCredit,
      asks: COPY.navCreditAsks,
      next: ["deal", "rentbuy"],
    },
    {
      id: "how",
      group: "numbers",
      href: "/how/",
      icon: "bars",
      label: COPY.navHow,
      asks: COPY.navNumbersAsks,
    },
    {
      id: "europe",
      group: "numbers",
      href: "/evropa/",
      icon: "eu",
      label: COPY.navEurope,
      asks: COPY.navEuropeAsks,
    },
    {
      id: "calendar",
      group: "numbers",
      href: "/kalendar/",
      icon: "calendar",
      label: COPY.navCalendar,
      asks: COPY.navCalendarAsks,
    },
  ].map(Object.freeze)
);

/** `/vsichko/`: in no group, because it is the page that lists them. */
export const DIRECTORY = Object.freeze({
  id: "all",
  href: "/vsichko/",
  icon: "grid",
  label: COPY.navAll,
});

/** A group's tools, in order. */
export const toolsIn = (id) =>
  TOOLS.filter((tool) => tool.group === id || tool.id === id || tool.under === id);

/**
 * What the calculator offers beside its own answer: every page but itself and
 * the calendar, which answers a question about our figures rather than about
 * somebody's money and is linked from every line that dates one.
 */
export const OTHERS = TOOLS.filter((tool) => tool.id !== "calc" && tool.id !== "calendar");

/** What a tool's answer leads to: the tools its `next` names, in that order. */
export const nextFrom = (id) =>
  TOOLS.find((tool) => tool.id === id).next.map((to) => TOOLS.find((tool) => tool.id === to));

/**
 * The masthead's entries, which on a phone are the tab bar's five tabs.
 *
 * Each money tool is an entry of its own or sits `under` one, housing is one
 * entry for all its own, and the fifth differs by width: «Числата» where a
 * desktop bar has room, and «Всичко» on a phone, where five tabs is the most a
 * thumb can tell apart and the directory is the way to everything a tab does
 * not name. One list with a width on each entry rather than two lists, so the
 * order cannot fork.
 *
 * `on`: "both", "wide" (the desktop bar only) or "phone" (the tab bar only).
 * `menu`: a group, or a tool with another `under` it, drawn on a wide screen as
 * a button over `toolsIn(id)`, so a page joins the menu by its entry in TOOLS
 * and nothing else.
 */
export const BAR = Object.freeze(
  [
    ...toolsIn("money")
      .filter((tool) => !tool.under)
      .map((tool) => ({ ...tool, on: "both", menu: toolsIn(tool.id).length > 1 })),
    { ...GROUPS[1], on: "both", menu: true },
    // The group rather than its first page: five words is what a 960px bar
    // holds beside the controls, and a menu takes the group's next page
    // without a sixth.
    { ...GROUPS[2], on: "wide", menu: true },
    { ...DIRECTORY, on: "phone" },
  ].map(Object.freeze)
);

/**
 * The entry a Bulgarian path is, or null: a tool, the directory, or for a city
 * page «Градове». `/legal/`, `/support/` and `/404.html` are none of them.
 *
 * @param {string|null} page
 */
export function toolAt(page) {
  if (!page) return null;
  if (page === DIRECTORY.href) return DIRECTORY;
  const exact = TOOLS.find((tool) => tool.href === page);
  if (exact) return exact;
  return cityCodeFromPath(page) ? TOOLS.find((tool) => tool.id === "cities") : null;
}

/**
 * The entry a page shares with others, or null: the row under the masthead is
 * that entry's pages, `toolsIn(entry.id)`. Only an entry a phone has a tab for,
 * since a tab opens one page and says nothing of the others under it; the
 * numbers have none, and «Всичко» lists them.
 *
 * @param {string|null} page
 */
export function rowAt(page) {
  const at = toolAt(page);
  return (
    BAR.find((item) => item.menu && item.on === "both" && toolsIn(item.id).includes(at)) ?? null
  );
}

/**
 * How a link is current on a page: `"page"` when it goes to the page itself,
 * `"true"` when it names the section the page is in, null when neither. The
 * two values are `aria-current`'s own, and the difference is what a screen
 * reader says: «Жилище» on `/credit/` is the section, not the page.
 *
 * «Всичко» is the section of every page that no other tab names, which is
 * the numbers pages, `/legal/`, `/support/` and itself. The 404 is nobody's.
 *
 * @param {{id: string, href: string, menu?: boolean}} item  a BAR entry or a tool
 * @param {string|null} page
 * @returns {"page"|"true"|null}
 */
export function currentness(item, page) {
  if (!page) return null;
  if (item.href === page) return "page";
  const at = toolAt(page);
  if (item.menu) return at && toolsIn(item.id).includes(at) ? "true" : null;
  if (item.id === DIRECTORY.id) {
    const tabbed = BAR.some((tab) => tab.on !== "wide" && tab !== item && currentness(tab, page));
    return tabbed ? null : "true";
  }
  return at && at === TOOLS.find((tool) => tool.id === item.id) ? "true" : null;
}
