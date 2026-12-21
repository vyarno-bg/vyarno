#!/usr/bin/env node
/**
 * Post-build step: write `dist/feed.xml` and `dist/en/feed.xml`, «Последно
 * обновени» from `/kalendar/` as Atom (`view/feed.js#atomFeed`), from the rows
 * the page was built with (`release-rows.mjs`).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { langHref } from "../src/lib/stores.js";
import { FEED } from "../src/lib/view/calendar.js";
import { atomFeed } from "../src/lib/view/feed.js";
import { buildReleaseRows } from "./release-rows.mjs";

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist");

const rows = await buildReleaseRows();
for (const lang of ["bg", "en"]) {
  const path = langHref(FEED, lang);
  const file = join(DIST, ...path.split("/"));
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, atomFeed(rows, lang), "utf8");
  console.log(`[gen-feed] dist${path}: ${rows.filter((row) => row.asOf).length} entries`);
}
