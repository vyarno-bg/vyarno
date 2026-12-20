/**
 * The site's tools, and the one list of them.
 *
 * `/vsichko/` and the calculator's tiles draw every tool from this file, so a
 * page is added to both by adding one entry here.
 *
 * `verify_render_prerender.mjs` holds it from both ends: every page the build
 * writes is reached from an entry here or from `/vsichko/`, and every entry
 * reaches a page the build writes, or an id on one.
 *
 * Labels and promises are COPY keys, so the copy rules reach them.
 */
import { COPY } from "./content.js";

/** The three groups, in the order every surface draws them. */
export const GROUPS = Object.freeze([
  { id: "money", label: COPY.navGroupMoney },
  { id: "housing", label: COPY.navHousing },
  { id: "numbers", label: COPY.navGroupNumbers },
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
      label: COPY.navNumbers,
      says: COPY.navNumbersSays,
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
export const toolsIn = (group) => TOOLS.filter((tool) => tool.group === group);
