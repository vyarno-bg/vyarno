/**
 * The only words a visit can be told in: which page, and where it came from.
 *
 * The browser turns its address and its referrer into one word from each list
 * and sends the two words; the counter (`src/worker/visits.js`) refuses
 * anything else. So a query, a fragment, a typed figure or the name of a site a
 * reader came from has no way to be sent, and none to be stored.
 *
 * It imports nothing, because the counter is bundled from it too. The window
 * both halves speak of is at the end.
 */

/** Where the counter answers: `public/_routes.json` names the same one. */
export const API_PATH = "/api/posetiteli";

/**
 * The pages counted, by their Bulgarian path; the English address is the same
 * page. An id is `nav.js`'s where the page has one there.
 *
 * **Add at the end.** A page's place in this list is the bit a person's row
 * keeps for the day, so a reordering mis-names the pages already counted today.
 */
export const COUNTED_PAGES = Object.freeze(
  [
    { id: "calc", path: "/" },
    { id: "prices", path: "/ceni/" },
    { id: "salary", path: "/salary/" },
    { id: "market", path: "/market/" },
    { id: "cities", path: null },
    { id: "deal", path: "/sdelka/" },
    { id: "credit", path: "/credit/" },
    { id: "how", path: "/how/" },
    { id: "europe", path: "/evropa/" },
    { id: "calendar", path: "/kalendar/" },
    { id: "all", path: "/vsichko/" },
    { id: "legal", path: "/legal/" },
    { id: "support", path: "/support/" },
    { id: "visits", path: "/posetiteli/" },
    { id: "taxback", path: "/za-decata/" },
    { id: "contracts", path: "/honorar/" },
    { id: "benefits", path: "/obezshteteniya/" },
    { id: "oldmoney", path: "/inflacia/" },
    { id: "squares", path: "/kvadrati/" },
    { id: "rentbuy", path: "/naem-ili-pokupka/" },
  ].map(Object.freeze)
);

/**
 * Where a visit came from. `inside` is a page opened from another page of the
 * site: it is an opened page and says nothing about how the person got here.
 */
export const ARRIVALS = Object.freeze(["facebook", "google", "other", "direct"]);
export const INSIDE = "inside";

const BY_PATH = new Map(COUNTED_PAGES.map((page) => [page.path, page.id]));
const CITY = /^\/market\/[a-z][a-z-]*\/$/;

/**
 * The page an address is, or null for one that is not on the list, which is
 * every address `/404.html` answers.
 *
 * The 27 city pages are one word: which city a person opens is closer to where
 * they live than this has any use for.
 *
 * @param {string} pathname
 * @returns {string|null}
 */
export function pageWord(pathname) {
  const path = pathname.replace(/index\.html$/, "").replace(/^\/en\//, "/");
  return BY_PATH.get(path) ?? (CITY.test(path) ? "cities" : null);
}

const FACEBOOK = /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com|com\.facebook\.\w+)$/;
const GOOGLE =
  /(^|\.)(google\.(com|[a-z]{2}|com?\.[a-z]{2})|com\.google\.\w+\.googlequicksearchbox)$/;

/**
 * Where a visit came from, as one word. The host is read here, in the reader's
 * browser, and does not leave it.
 *
 * @param {string} referrer  `document.referrer`: an address, or empty
 * @param {string} own       the site's own host
 * @returns {string}
 */
export function arrivalWord(referrer, own) {
  let host;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return "direct";
  }
  if (host === own) return INSIDE;
  if (FACEBOOK.test(host)) return "facebook";
  return GOOGLE.test(host) ? "google" : "other";
}

/** The finished days the counter answers with and `/posetiteli/` draws. */
export const DAYS_SHOWN = 30;

/** The ISO day `n` days from `day`. */
export const dayFrom = (day, n) =>
  new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
