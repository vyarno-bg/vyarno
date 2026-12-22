#!/usr/bin/env node
/**
 * Tell the search engines that take IndexNow which pages just changed.
 *
 *     node scripts/indexnow.mjs live                  # wait for main's head to be live
 *     node scripts/indexnow.mjs send BEFORE AFTER     # two built `dist/` directories
 *
 * `.github/workflows/indexnow.yml` runs both and says when. Bing, Yandex and
 * the others share what one of them is told; Google does not take part.
 *
 * **What changed is read off two builds**, of the commit last announced and of
 * the one now live, made on the same day. A page counts when its words moved, so
 * a refresh sends the pages that print it, new copy sends the pages it is on,
 * and a stylesheet sends nothing. The sitemap's `lastmod` knows only the first.
 *
 * Exit 1 is for a refusal somebody has to mend: a key or an address IndexNow
 * will not take. A slow deploy and a busy endpoint are a warning, because the
 * next run sends what this one could not.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

import { ORIGIN } from "./gen-sitemap.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const PUBLIC = join(HERE, "..", "public");
export const ENDPOINT = "https://api.indexnow.org/indexnow";

/** How often the site is asked for its commit, and for how long. */
const LOOK_EVERY = 20_000;
const LOOKS = 30;

/** One request, answered from no cache and given up on after ten seconds. */
const ask = (url, options = {}) =>
  fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000), ...options });

/**
 * The key IndexNow checks us by: the one file in `public/` named after its own
 * contents. It is public by design, since serving it is what proves the site is
 * ours, and it is written down nowhere else.
 *
 * @param {string} dir
 * @returns {string}
 */
export function keyIn(dir) {
  const keys = readdirSync(dir)
    .filter((name) => /^[A-Za-z0-9-]{8,128}\.txt$/.test(name))
    .map((name) => [name.slice(0, -4), readFileSync(join(dir, name), "utf8").trim()])
    .filter(([name, inside]) => name === inside);
  if (keys.length !== 1) throw new Error(`${dir} holds ${keys.length} IndexNow keys, not one`);
  return keys[0][0];
}

/**
 * What a page says: its title, its description and its text.
 *
 * Markup is left out, because a hashed bundle name moves on pages that read the
 * same, and so is structured data, which repeats the text. The footer's build
 * stamp is the one piece of text that every deploy changes on every page.
 *
 * @param {string} html
 * @returns {string}
 */
export function wordsOf(html) {
  const description = /<meta\s[^>]*name="description"[^>]*>/.exec(html)?.[0] ?? "";
  const text = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<span class="build\b[^>]*>[^<]*<\/span>/g, " ")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ");
  return `${description} ${text}`.replace(/\s+/g, " ").trim();
}

/**
 * The addresses in the newer build's own sitemap whose words are not the older
 * build's. One the older build has no page for is new, and counts.
 *
 * @param {string} before  a built `dist/`
 * @param {string} after   a built `dist/`
 * @returns {string[]}
 */
export function changedAddresses(before, after) {
  const page = (dist, route) => join(dist, route, "index.html");
  const map = readFileSync(join(after, "sitemap.xml"), "utf8");
  const routes = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .filter(([, address]) => address.startsWith(`${ORIGIN}/`))
    .map(([, address]) => address.slice(ORIGIN.length));
  if (!routes.length) throw new Error(`${after}/sitemap.xml lists no page of ${ORIGIN}`);
  return routes
    .filter((route) => {
      const old = page(before, route);
      const now = wordsOf(readFileSync(page(after, route), "utf8"));
      return !existsSync(old) || wordsOf(readFileSync(old, "utf8")) !== now;
    })
    .map((route) => ORIGIN + route);
}

/**
 * What IndexNow's answer means, by the statuses its documentation lists.
 *
 * @param {number} status
 * @returns {{told: boolean, broken: boolean, said: string}}
 */
export function answered(status) {
  if (status === 200) return { told: true, broken: false, said: "IndexNow took them" };
  if (status === 202)
    return { told: true, broken: false, said: "IndexNow took them and has yet to check our key" };
  const refused = {
    400: "IndexNow could not read the request",
    403: "IndexNow does not accept our key: it could not find it on the site",
    422: "IndexNow says the addresses are not this site's, or the key is malformed",
  }[status];
  if (refused) return { told: false, broken: true, said: refused };
  return {
    told: false,
    broken: false,
    said: `IndexNow did not take them now (HTTP ${status}); the next run sends them again`,
  };
}

/**
 * Send the addresses, once the site is seen to serve the key that proves them.
 *
 * @param {string[]} addresses
 * @param {{key: string, endpoint?: string, origin?: string}} options
 */
export async function announce(addresses, { key, endpoint = ENDPOINT, origin = ORIGIN }) {
  const served = await ask(`${origin}/${key}.txt`);
  if (!served.ok || (await served.text()).trim() !== key) {
    const said = `the site does not serve its key at /${key}.txt (HTTP ${served.status})`;
    return { told: false, broken: true, said };
  }
  const response = await ask(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(ORIGIN).host, key, urlList: addresses }),
  });
  return answered(response.status);
}

/**
 * `main`'s head once the site serves it, or null when it never does.
 *
 * `main` is read again on every look, so a second push while this waits is
 * waited for as well and the two go out as one announcement.
 *
 * @param {object} p
 * @param {() => string} p.head   the full SHA `main` is at.
 * @param {string} [p.origin]
 * @param {number} [p.looks]
 * @param {number} [p.every]      milliseconds between looks.
 * @returns {Promise<string | null>}
 */
export async function liveHead({ head, origin = ORIGIN, looks = LOOKS, every = LOOK_EVERY }) {
  for (let look = 0; look < looks; look += 1) {
    if (look) await new Promise((done) => setTimeout(done, every));
    const sha = head();
    try {
      const { commit } = await (await ask(`${origin}/version.json`)).json();
      if (commit && sha.startsWith(commit)) return sha;
      console.log(`the site serves ${commit}, main is at ${sha.slice(0, 7)}`);
    } catch (err) {
      console.log(`the site did not say what it serves: ${err.message}`);
    }
  }
  return null;
}

/** Where `main` is now, asked of GitHub rather than of the checkout. */
function mainNow() {
  const git = (...args) => execFileSync("git", args, { cwd: HERE, encoding: "utf8" }).trim();
  git("fetch", "--quiet", "origin", "main");
  return git("rev-parse", "FETCH_HEAD");
}

const output = (line) =>
  process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`);

/**
 * Compare, send, and say in one line what came of it.
 *
 * @param {string} before
 * @param {string} after
 * @param {{key?: string, endpoint?: string, origin?: string}} [options]
 * @returns {Promise<number>} the exit code
 */
export async function send(before, after, { key = keyIn(PUBLIC), ...where } = {}) {
  const addresses = changedAddresses(before, after);
  if (!addresses.length) {
    console.log("::notice::No page's words changed, so there is nothing to send.");
    output("told=yes");
    return 0;
  }
  console.log(addresses.join("\n"));
  const result = await announce(addresses, { key, ...where }).catch((err) => ({
    told: false,
    broken: false,
    said: `nobody answered (${err.cause?.code ?? err.message}); the next run sends them again`,
  }));
  if (result.told) output("told=yes");
  const level = result.told ? "notice" : result.broken ? "error" : "warning";
  console.log(`::${level}::${addresses.length} changed: ${result.said}.`);
  return result.broken ? 1 : 0;
}

async function main([command, before, after]) {
  if (command === "live") {
    const head = await liveHead({ head: mainNow });
    // Green: `freshness-check.yml` fails, once a day, on a deploy that never came.
    if (head) output(`commit=${head}`);
    else console.log("::warning::The site does not serve main's newest commit. Nothing was sent.");
    return 0;
  }
  if (command === "send" && before && after) return send(before, after);
  console.error("usage: indexnow.mjs live | send BEFORE AFTER");
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await main(process.argv.slice(2)));
}
