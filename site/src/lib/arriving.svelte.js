import { loadSoon } from "./data.js";

/**
 * One route's payloads to draw a page from. A file that comes after the page is
 * up lands in the same object, and as that is `$state` the page draws it then.
 *
 * @param {string} page  the route `loadSoon` takes
 * @returns {Promise<Record<string, any>>}
 */
export function arriving(page) {
  const payloads = $state({});
  return loadSoon(page, payloads);
}
