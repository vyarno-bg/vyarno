#!/usr/bin/env node
/**
 * The live origin serves the commit this checkout is at — asked over HTTP.
 *
 *     npm run check:version                     # https://vyarno.bg
 *     npm run check:version -- https://staging  # anywhere else
 *
 * Run from a checkout of `main`: the comparison is with HEAD, so on a working
 * branch it reports the branch as not deployed, which is true and not news.
 * `live-site.mjs#deployVerdict` holds the rule and the reason for it; this file
 * only fetches, reads git and prints. Outside `make check` for the reason
 * `check-live-headers.mjs` is: it needs a network and a deployed site.
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

import { ORIGIN } from "./gen-sitemap.mjs";
import { deployVerdict } from "./live-site.mjs";
import { published } from "./published-payload.mjs";
import { PAYLOAD_FILES } from "../src/lib/payloads.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: HERE, encoding: "utf8" }).trim();

/** `/version.json` as parsed JSON, asked three times before the answer is "no". */
async function served(origin) {
  let last;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt) await new Promise((done) => setTimeout(done, 10_000));
    try {
      const res = await fetch(new URL("/version.json", origin), { cache: "no-store" });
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

const origin = process.argv[2] ?? ORIGIN;
let live;
try {
  live = await served(origin);
} catch (err) {
  // A check that could not look has not found the site current.
  console.error(`${origin}/version.json did not answer: ${err.message}`);
  process.exit(1);
}

const verdict = deployVerdict({
  live,
  head: git("rev-parse", "HEAD"),
  headAt: new Date(git("log", "-1", "--format=%cI", "HEAD")),
  now: new Date(),
  published: Object.fromEntries(
    PAYLOAD_FILES.map((stem) => [stem, published(stem)?.as_of ?? null])
  ),
});
for (const line of verdict.lines) (verdict.ok ? console.log : console.error)(line);
process.exit(verdict.ok ? 0 : 1);
