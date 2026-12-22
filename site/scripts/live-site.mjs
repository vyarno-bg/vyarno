/**
 * What the three checks of the deployed origin decide, and how two of them ask.
 *
 * `check-live-version.mjs`, `check-live-headers.mjs` and `check-live-visits.mjs`
 * need a network and a deployed site, so none runs in `make check`. The verdicts
 * they print are here instead, as functions of what was fetched, where a test
 * can hand them a response and a clock.
 */
import { dayFrom } from "../src/lib/visit-words.js";

/** An address of the origin as parsed JSON, asked three times before the answer is "no". */
export async function servedJson(url, { fetch = globalThis.fetch, wait = 10_000 } = {}) {
  let last;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt) await new Promise((done) => setTimeout(done, wait));
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) return await res.json();
      // A challenge is the CDN refusing this asker, which is not an outage.
      const why = res.headers.get("cf-mitigated");
      last = new Error(`HTTP ${res.status}${why ? `, the CDN answering with a ${why}` : ""}`);
    } catch (err) {
      last = err;
    }
  }
  throw last;
}

/**
 * Minutes a push to `main` may take to reach a reader.
 *
 * The host builds in a few minutes; the rest is room for a queue, so a check
 * that lands just after a merge does not report the deploy it is watching.
 */
export const DEPLOY_GRACE_MINUTES = 60;

/**
 * Is the origin serving the commit `main` is at?
 *
 * A merge made by the workflow token starts no run here, and a build the host
 * failed after it is visible only in the host's dashboard: `main` carries the
 * new figures, readers keep the old ones, and every check in this repository
 * is green. `/version.json` is the one public fact that tells the two apart.
 *
 * @param {object} p
 * @param {{commit?: string, built_at?: string, data?: {payloads?: Record<string, string | null>}} | null} p.live
 *   `/version.json` as served, or null when it did not parse.
 * @param {string} p.head full SHA of `main`'s head.
 * @param {Date} p.headAt when that commit was made.
 * @param {Date} p.now
 * @param {Record<string, string | null>} p.published `as_of` per payload on `main`.
 * @returns {{ok: boolean, lines: string[]}}
 */
export function deployVerdict({ live, head, headAt, now, published }) {
  const commit = live?.commit;
  if (!commit || commit === "unknown") {
    return {
      ok: false,
      lines: [
        "/version.json names no commit, so nothing can say which build is live.",
        "The build reads it from CF_PAGES_COMMIT_SHA or git (site/scripts/gen-version.mjs).",
      ],
    };
  }
  const short = head.slice(0, 7);
  if (head.startsWith(commit)) {
    return { ok: true, lines: [`live is main's head ${short}, built ${live.built_at}`] };
  }
  const minutes = Math.floor((now.getTime() - headAt.getTime()) / 60000);
  if (minutes <= DEPLOY_GRACE_MINUTES) {
    return {
      ok: true,
      lines: [`live is ${commit} and main moved to ${short} ${minutes} min ago: deploy pending`],
    };
  }
  const served = live.data?.payloads ?? {};
  const behind = Object.entries(published)
    .filter(([stem, asOf]) => served[stem] !== asOf)
    .map(([stem, asOf]) => `  ${stem}: live ${served[stem] ?? "absent"}, main ${asOf}`);
  return {
    ok: false,
    lines: [
      `The live site is ${commit}, built ${live.built_at}; main has been at ${short} ` +
        `for ${Math.floor(minutes / 60)} h.`,
      ...(behind.length
        ? ["Payloads a reader is not getting:", ...behind]
        : ["Every payload matches, so what is not live is code or copy."]),
      "The host builds every push to main, so its build of that commit failed or",
      "its deployments are paused. Neither shows in this repository: open the Pages",
      "project's deployment list in the Cloudflare dashboard, and retry the build there.",
    ],
  };
}

/**
 * The day a missing database turns the check red. Making one is a person's to
 * do in the host's dashboard, and a red run a day until then teaches whoever
 * reads them to look past it.
 */
export const DATABASE_DUE = "2027-01-05";

/**
 * Is the visit counter counting people?
 *
 * Every way it can stop is silent by design: the browser ignores a count that
 * failed, the footer drops its line and no page looks broken. Yesterday is what
 * is asked about, because today is empty for an honest reason just after
 * midnight.
 *
 * @param {{counting: boolean, since?: string, today?: {day: string},
 *   days?: {day: string, people: number, opened: number, short: boolean}[]}} said
 *   what `/api/posetiteli` answered.
 * @param {string} today  the day it is asked on, `YYYY-MM-DD`
 * @returns {{ok: boolean, lines: string[]}}
 */
export function countingVerdict(said, today) {
  if (!said.counting) {
    return {
      ok: today < DATABASE_DUE,
      lines: [
        "The counter answers, and has no database to count in.",
        "In the Cloudflare dashboard open the Pages project, Settings > Bindings, and see",
        "that `VISITS` points at the D1 database `vyarno-visits`. Then Deployments > Retry",
        "deployment. docs/visits.md has every click, for a database not made yet too.",
      ],
    };
  }
  const day = dayFrom(said.today.day, -1);
  const yesterday = said.days.find((row) => row.day === day);
  if (!yesterday && said.since === said.today.day) {
    return { ok: true, lines: [`counting began today, ${said.since}`] };
  }
  if (!yesterday?.people) {
    return {
      ok: false,
      lines: [
        `Nobody was counted on ${day}.`,
        "Open a page of the site, then /api/posetiteli half an hour later. If `today` has",
        "nobody in it, the browser is not sending or the counter is refusing what it sends.",
      ],
    };
  }
  const { people, opened, short } = yesterday;
  const partly = short ? ", and the day was not counted in full" : "";
  return { ok: true, lines: [`${day}: people ${people}, pages opened ${opened}${partly}`] };
}

/**
 * The served HTML is the HTML the build wrote, with nothing the edge added.
 *
 * Every `<script>` the build emits is a hashed `/assets/` bundle or JSON-LD, and
 * no attribute points into `/cdn-cgi/`. An edge analytics beacon, a bot-challenge
 * snippet and email obfuscation each break that, and the last turns the ЗЕТ чл. 4
 * contact address into «[email protected]» for anyone without JavaScript.
 */
export function foreignMarkup(html) {
  const found = [];
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)(?:<\/script>|$)/gi)) {
    const type = attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1]?.toLowerCase();
    const src = attrs.match(/\bsrc\s*=\s*["']?([^"'\s>]+)/i)?.[1];
    if (type === "application/ld+json" || src?.startsWith("/assets/")) continue;
    // An inline script has no address, so the edge path it loads is what names it.
    const loads = body.match(/\/cdn-cgi\/[\w-]+\//)?.[0];
    if (src) found.push(`a script from ${src}`);
    else if (loads) found.push(`an inline script <script${attrs}> that loads ${loads}`);
    else found.push(`an inline script <script${attrs}>`);
  }
  // The fragment is the address, encoded per link, so it is dropped to report the rule once.
  const links = html.match(/\b(?:href|action)\s*=\s*["']?\/cdn-cgi\/[^"'\s>#]*/gi) ?? [];
  for (const attr of links) found.push(`a link rewritten into the CDN: ${attr}`);
  return [...new Set(found)];
}

/**
 * The dashboard switch behind each thing Cloudflare adds to the served HTML.
 *
 * The page is rewritten by a toggle and by no commit, so the finding alone
 * sends a maintainer through this repository after a script it never held.
 * Each row names the feature the markup identifies. Where its toggle sits has
 * moved between dashboard versions, so the feature's name is the thing to find.
 */
const EDGE_FEATURES = [
  [
    /static\.cloudflareinsights\.com\/beacon/,
    "Cloudflare Web Analytics is injecting its beacon. Switch it off for this site:\n" +
      "Analytics & Logs → Web Analytics → the site → Manage site → Disable.",
  ],
  [
    /\/cdn-cgi\/challenge-platform\//,
    "Cloudflare's JavaScript Detections, which Bot Fight Mode switches on. Switch\n" +
      "Bot Fight Mode off for the zone (Security → Bots, or Security → Settings),\n" +
      "or JavaScript Detections alone on a plan that lists it separately.",
  ],
  [
    /\/cdn-cgi\/l\/email-protection/,
    "Cloudflare Email Address Obfuscation. Switch it off for the zone\n" +
      "(Scrape Shield, or Security → Settings).",
  ],
];

/** What to switch off for one `foreignMarkup` finding, or null when no row knows it. */
export function edgeSwitch(finding) {
  return EDGE_FEATURES.find(([pattern]) => pattern.test(finding))?.[1] ?? null;
}
