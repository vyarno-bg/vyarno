/**
 * The published payloads as a build reads them: what every script that writes a
 * page, a head or a feed is handed in place of `data.js#loadAll`'s result.
 *
 * On its own because `vite.config.js` reads them too, for the modules it fills
 * at build time, while `prerender.mjs` is still running and cannot be imported.
 */
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { PAYLOADS } from "../src/lib/payloads.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { atItsNewest } from "../src/lib/view/lending.js";

const DATA = resolve(import.meta.dirname, "..", "..", "data", "published");

/**
 * The payloads by `PAYLOADS[].key`, each with the day it was read on.
 *
 * `read_on` is what `view/freshness.js#lawDay` looks a dated rule up by where
 * there is no reader. The manifest, never a directory listing, so no component
 * is handed a payload the page has no row for.
 *
 * A payload that will not parse **fails the build**. They are committed files
 * and the pipeline's own CI job parses every one, so an unreadable one is a
 * broken checkout, and the alternative is a page with a figure quietly missing.
 *
 * @param {string} dir  where the published JSONs live
 * @returns {Promise<Record<string, object>>}
 */
export async function readPayloads(dir = DATA) {
  const read_on = sofiaDay();
  const entries = await Promise.all(
    PAYLOADS.map(async (entry) => {
      const file = join(dir, `${entry.file}.json`);
      try {
        const payload = JSON.parse(await readFile(file, "utf8"));
        return [entry.key, { ...atItsNewest(entry.key, payload), read_on }];
      } catch (cause) {
        throw new Error(
          `cannot read ${file}. The published payloads are committed and the pages ` +
            "are rendered from them at build time, so a missing one is a broken " +
            "checkout — not something to render around.",
          { cause }
        );
      }
    })
  );
  return Object.fromEntries(entries);
}
