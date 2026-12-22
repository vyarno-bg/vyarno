/**
 * The site's tools, and the one list of them.
 *
 * The masthead, the phone's tab bar, the housing row, the calculator's tiles,
 * `/vsichko/` and the footer all read this file, so a page is added to every
 * one of them by adding one entry here. Six surfaces with a list each are six
 * chances for a page to be missing from the one a reader uses, and for one
 * page to go by three names.
 *
 * `verify_render_prerender.mjs` holds it from both ends: every page the build
 * writes is reached from an entry here or from `/vsichko/`, and every entry
 * reaches a page the build writes, or an id on one.
 *
 * Labels and promises are COPY keys, so the copy rules reach them.
 */
import { COPY } from "./content.js";
import { cityCodeFromPath } from "./view/city.js";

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
 * Every tool, in its group's order. `href` is the Bulgarian path; every
 * surface writes it through `stores.js#langHref`.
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
      says: COPY.navCalcSays,
    },
    {
      id: "prices",
      group: "money",
      href: "/ceni/",
      icon: "tag",
      label: COPY.navPrices,
      says: COPY.navPricesSays,
    },
    {
      id: "salary",
      group: "money",
      href: "/salary/",
      icon: "payslip",
      label: COPY.navSalary,
      says: COPY.navSalarySays,
    },
    {
      id: "benefits",
      group: "money",
      href: "/obezshteteniya/",
      icon: "umbrella",
      label: COPY.navBenefits,
      says: COPY.navBenefitsSays,
      // Five tabs are the most a phone holds and five words the wide bar, so
      // it has no entry of its own: it sits under «Заплата» (`BAR`).
      under: "salary",
    },
    {
      id: "market",
      group: "housing",
      href: "/market/",
      icon: "trend",
      label: COPY.navMarket,
      says: COPY.navMarketSays,
    },
    {
      id: "cities",
      group: "housing",
      href: "/market/#m2",
      icon: "pin",
      label: COPY.navCities,
      says: COPY.navCitiesSays,
    },
    {
      id: "rentbuy",
      group: "housing",
      href: "/naem-ili-pokupka/",
      icon: "fork",
      label: COPY.navRent,
      says: COPY.navRentSays,
    },
    {
      id: "deal",
      group: "housing",
      href: "/sdelka/",
      icon: "key",
      label: COPY.navDeal,
      says: COPY.navDealSays,
    },
    {
      id: "credit",
      group: "housing",
      href: "/credit/",
      icon: "percent",
      label: COPY.navCredit,
      says: COPY.navCreditSays,
    },
    {
      id: "how",
      group: "numbers",
      href: "/how/",
      icon: "bars",
      label: COPY.navHow,
      says: COPY.navNumbersSays,
    },
    {
      id: "europe",
      group: "numbers",
      href: "/evropa/",
      icon: "eu",
      label: COPY.navEurope,
      says: COPY.navEuropeSays,
    },
    {
      id: "calendar",
      group: "numbers",
      href: "/kalendar/",
      icon: "calendar",
      label: COPY.navCalendar,
      says: COPY.navCalendarSays,
    },
  ].map(Object.freeze)
);

/** `/vsichko/`: in no group, because it is the page that lists them. */
export const DIRECTORY = Object.freeze({
  id: "all",
  href: "/vsichko/",
  icon: "grid",
  label: COPY.navAll,
  says: COPY.navAllSays,
});

/** A group's tools, in order. */
export const toolsIn = (id) =>
  TOOLS.filter((tool) => tool.group === id || tool.id === id || tool.under === id);

/** The housing pages, which the housing row moves between. */
export const HOUSING = toolsIn("housing");

/**
 * The masthead's entries, which on a phone are the tab bar's five tabs.
 *
 * Each money tool is an entry of its own or sits `under` one, housing is one
 * entry for all its own,
 * and the fifth differs by width: «Числата» where a desktop bar has room, and
 * «Всичко» on a phone, where five tabs is the most a thumb can tell apart and
 * the directory is the way to everything a tab does not name. One list with a
 * width on each entry rather than two lists, so the order cannot fork.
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

/** Whether a page is one of those the housing row sits on. */
export const isHousing = (page) => toolAt(page)?.group === "housing";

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
