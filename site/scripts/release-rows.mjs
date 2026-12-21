/**
 * The rows of `/kalendar/`, read off the committed data.
 *
 * Built once per build and handed to the page as the module
 * `virtual:release-rows` (`vite.config.js`), so the page states the date and
 * the figure of every payload without fetching one: together they weigh about
 * 150 KB gzipped, for a page that shows a single number from each. A build is
 * already what a refresh deploys, so rows read here are never older than the
 * payloads served beside them. `gen-feed.mjs` writes the feed from the same
 * call, so the page and the feed cannot disagree.
 *
 * The filename carries no `verify_` prefix: nothing here is a test.
 */
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PAYLOADS } from "../src/lib/payloads.js";
import { releaseRows } from "../src/lib/view/releases.js";

const DATA = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "data");

/** `release_calendar.py`'s table, as `vyarno-pipeline export-calendar` wrote it. */
export const WINDOWS = join(DATA, "release_calendar.json");

/** What the rows are read from, windows first, and what a dev server watches. */
export const INPUTS = Object.freeze([
  WINDOWS,
  ...PAYLOADS.map((entry) => join(DATA, "published", `${entry.file}.json`)),
]);

/**
 * The rows, in the manifest's order (`view/releases.js#releaseRows`).
 *
 * Reads the payloads itself rather than through `prerender.mjs#readPayloads`:
 * the prerender's compile is what calls this, and importing a module whose
 * top-level await is still running waits for that await, which is this call.
 * A file that cannot be read throws, as the prerender's reader does.
 */
export async function buildReleaseRows() {
  const read = async (file) => JSON.parse(await readFile(file, "utf8"));
  const [windows, ...payloads] = await Promise.all(INPUTS.map(read));
  const byKey = Object.fromEntries(PAYLOADS.map((entry, i) => [entry.key, payloads[i]]));
  return releaseRows(byKey, windows);
}
