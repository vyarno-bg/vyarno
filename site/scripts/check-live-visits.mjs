#!/usr/bin/env node
/**
 * The visit counter counted somebody yesterday, asked over HTTP.
 *
 *     npm run check:visits                     # https://vyarno.bg
 *     npm run check:visits -- https://staging  # anywhere else
 *
 * `live-site.mjs#countingVerdict` holds the rule; this file fetches and prints.
 * The asking has a use of its own: the counter closes a day and deletes who was
 * in it on its next request, so a day nobody follows ends here.
 */
import { ORIGIN } from "./gen-sitemap.mjs";
import { countingVerdict, servedJson } from "./live-site.mjs";
import { API_PATH } from "../src/lib/visit-words.js";
import { sofiaDay } from "../src/lib/view/freshness.js";

const url = new URL(API_PATH, process.argv[2] ?? ORIGIN);
let said;
try {
  said = await servedJson(url);
} catch (err) {
  // The counter answers 503 when its database does not answer it.
  console.error(`${url} did not answer: ${err.message}`);
  console.error("The pages are served without it. docs/visits.md says where to look.");
  process.exit(1);
}

const verdict = countingVerdict(said, sofiaDay(Date.now()));
for (const line of verdict.lines) (verdict.ok ? console.log : console.error)(line);
process.exit(verdict.ok ? 0 : 1);
