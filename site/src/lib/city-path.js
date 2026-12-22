/**
 * Which addresses are a city's page. Apart from `view/city.js`, which works out
 * what is on one: the masthead asks this on every page of the site.
 */

/**
 * The shape a code must have to become a path segment. The payload's codes are
 * имот.bg's own slugs; one that is not a plain slug gets no page rather than a
 * URL built from whatever it carries.
 */
export const CITY_CODE = /^[a-z][a-z-]{1,30}$/;

/**
 * The code a served path names, or "". Both trees: `/market/varna/` and
 * `/en/market/varna/`.
 *
 * @param {string} pathname
 */
export function cityCodeFromPath(pathname) {
  const found = /^(?:\/en)?\/market\/([^/]+)\/(?:index\.html)?$/.exec(String(pathname ?? ""));
  return found && CITY_CODE.test(found[1]) ? found[1] : "";
}
