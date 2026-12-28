#!/usr/bin/env node
/**
 * Post-build step on the live build only: carry recent builds' `/assets/` over.
 *
 * A file there is named by its contents and a deploy serves only its own, so a
 * page opened before a deploy asks for files that are gone: the menu of a tab
 * left open, or the script of a page a crawler fetched an hour earlier. The live
 * site lists its files in `/version.json`, each with the day it was last built,
 * and those this build lacks are fetched from there and served on.
 *
 * Nothing here fails a build. Without an old file the site is whole, so a live
 * site that does not answer costs the carrying and never the deploy.
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";

import { dayFrom } from "../src/lib/visit-words.js";
import { ORIGIN } from "./gen-sitemap.mjs";
import { servedJson } from "./live-site.mjs";

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist");

/** How long a file outlives the last build that made it. */
export const KEEP_DAYS = 14;
/** The host refuses a deploy over 20,000 files, and each is a request of a build. */
export const KEEP_MOST = 1000;
/** What Vite writes there. The list comes over the network, so no path gets in. */
const NAME = /^[\w-][\w.-]*\.(?:js|css)$/;
const AT_ONCE = 20;

/**
 * The files to carry, newest first, as `[name, day]`.
 *
 * @param {Record<string, string> | undefined} live  `/version.json`'s `assets`
 * @param {string[]} built  the names this build made
 * @param {string} today    an ISO day
 */
export function toCarry(live, built, today) {
  const oldest = dayFrom(today, -KEEP_DAYS);
  return Object.entries(live ?? {})
    .filter(([name, day]) => NAME.test(name) && !built.includes(name) && day >= oldest)
    .sort(([, a], [, b]) => (a < b ? 1 : a > b ? -1 : 0))
    .slice(0, KEEP_MOST);
}

/**
 * Carry the files over and list every one served in `dist/version.json`.
 *
 * @returns {Promise<{built: number, kept: number, lost: number}>}
 */
export async function keepAssets({ dist, origin, today, fetch = globalThis.fetch, wait }) {
  const built = (await readdir(join(dist, "assets"))).filter((name) => NAME.test(name));
  const live = await servedJson(new URL("/version.json", origin), { fetch, wait }).catch(
    () => null
  );
  const wanted = toCarry(live?.assets, built, today);
  const kept = [];
  const carry = async ([name, day]) => {
    const res = await fetch(new URL(`/assets/${name}`, origin), {
      signal: AbortSignal.timeout(10_000),
    });
    // A page answering in a script's place is worse than the 404 it stands for.
    if (!res.ok || !/javascript|css/.test(res.headers.get("content-type") ?? "")) return;
    await writeFile(join(dist, "assets", name), Buffer.from(await res.arrayBuffer()));
    kept.push([name, day]);
  };
  for (let i = 0; i < wanted.length; i += AT_ONCE) {
    await Promise.allSettled(wanted.slice(i, i + AT_ONCE).map(carry));
  }
  const file = join(dist, "version.json");
  const version = JSON.parse(await readFile(file, "utf8"));
  version.assets = Object.fromEntries([...built.map((name) => [name, today]), ...kept]);
  await writeFile(file, JSON.stringify(version) + "\n", "utf8");
  return { built: built.length, kept: kept.length, lost: wanted.length - kept.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // A preview or a build at a desk is nobody's open tab, and asks nobody.
  if (process.env.CF_PAGES_BRANCH === "main") {
    const today = new Date().toISOString().slice(0, 10);
    const { built, kept, lost } = await keepAssets({ dist: DIST, origin: ORIGIN, today });
    console.log(`[keep-assets] ${built} files built, ${kept} carried over, ${lost} not served`);
  } else {
    console.log("[keep-assets] not the live build, nothing carried over");
  }
}
