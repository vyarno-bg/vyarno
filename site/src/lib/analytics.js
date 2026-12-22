/**
 * Visit counting, the browser's half: which two words are sent, and when none.
 *
 * ## What it may not see, which is the part P1 turns on
 *
 * Every page runs this, and it is the only code on any of them that sends
 * something: the page's word and where the reader came from, each off a closed
 * list (`visit-words.js`). Salary, rent, savings and basket stay in `mirror.js`
 * in their own tab. **A third field here is the edit that would break that**,
 * and so is a second place that calls `fetch` with a body:
 * `verify_analytics.mjs` fails on either, and the counter refuses the first.
 *
 * ## When it sends nothing
 *
 * On any host but the live one, which is somebody working on the site; in an
 * automated browser; on a page the list does not have; and on a device whose
 * reader pressed «Не ме брой». It writes nothing and reads that one key.
 *
 * It waits for the page to finish loading and swallows every failure: a reader
 * whose network, blocker or free-plan day refuses it sees the page they would
 * have seen.
 */
import { writable } from "svelte/store";
import { NOCOUNT_KEY, readPreference } from "./stores.js";
import { API_PATH, arrivalWord, pageWord } from "./visit-words.js";

/**
 * The only hostname counted, matched exactly. A preview deploy, a LAN address
 * off `npm run dev` and the server the render suites open are all ourselves.
 */
export const MEASURED_HOST = "vyarno.bg";

/**
 * Yesterday, as the counter answers it to a count: `{day, people, short}`, or
 * null until then and wherever nothing is counted. The footer's line reads it,
 * so the line costs no request of its own.
 */
export const lastDay = writable(null);

/** The page's word where this visit is one to count, or null. */
function countedPage({ location, navigator }) {
  if (location.hostname !== MEASURED_HOST || navigator.webdriver) return null;
  return readPreference(NOCOUNT_KEY, Boolean) ? null : pageWord(location.pathname);
}

async function sendCount(win) {
  // Asked again now: the switch may have been pressed while the page loaded.
  const page = countedPage(win);
  if (!page) return;
  try {
    const answer = await win.fetch(API_PATH, {
      method: "POST",
      body: JSON.stringify({ page, from: arrivalWord(win.document.referrer, MEASURED_HOST) }),
      // The page's address can hold a query, and the Referer header would carry it.
      referrerPolicy: "origin",
      credentials: "omit",
      keepalive: true,
    });
    if (answer.ok) lastDay.set((await answer.json()).last ?? null);
  } catch {
    /* offline, blocked, or not JSON: nothing a reader needs to know */
  }
}

/**
 * What `/posetiteli/` prints, as the counter answers it, or null where it did
 * not answer in time. The page is mounted once this settles.
 *
 * @returns {Promise<object|null>}
 */
export async function readNumbers() {
  try {
    const answer = await fetch(API_PATH, {
      cache: "no-store",
      referrerPolicy: "origin",
      credentials: "omit",
      // Safari before 16 has none, and waits as long as the network does.
      signal: AbortSignal.timeout?.(8000),
    });
    return answer.ok ? await answer.json() : null;
  } catch {
    return null;
  }
}

/**
 * Count this visit once the page has loaded, unless it is not one to count.
 *
 * @param {Window} [win]
 * @returns {boolean} whether a count will be sent
 */
export function startAnalytics(win = window) {
  if (!countedPage(win)) return false;
  const { document: doc } = win;
  const idle = win.requestIdleCallback ?? ((send) => win.setTimeout(send, 200));
  const whenLoaded = () => {
    if (doc.readyState === "complete") idle(() => sendCount(win));
    else win.addEventListener("load", () => idle(() => sendCount(win)), { once: true });
  };
  // A page a browser prepared from the address bar has not been opened yet.
  if (doc.prerendering) doc.addEventListener("prerenderingchange", whenLoaded, { once: true });
  else whenLoaded();
  return true;
}
