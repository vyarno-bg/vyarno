#!/usr/bin/env node
/**
 * A command run over the loan rates in the state they are not in today.
 *
 *     node scripts/rehearse.mjs npm run verify:math
 *
 * For some days of every month БНБ have a new loan's rate and the ЕЦБ do not,
 * and `mortgage.json` and `credit.json` carry it as `early`
 * (`view/lending.js`). A page or a test written in one state first meets the
 * other in a release's own pull request, where a red suite holds the figure
 * back from readers. This writes both files in their other state
 * (`worlds.mjs#otherRates`), runs the command, and writes them back.
 *
 * **In place, and that is the point**: the build and every suite read
 * `data/published/` by their own paths, and a second directory would be read by
 * whichever of them was taught about it. A run that is killed leaves the two
 * files changed, and `git checkout data/published` puts them back.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PUBLISHED_DIR } from "./published-payload.mjs";
import { otherRates } from "./worlds.mjs";

const command = process.argv.slice(2).join(" ");
if (!command) {
  console.error("usage: node scripts/rehearse.mjs <command to run>");
  process.exit(2);
}

const files = ["mortgage", "credit"].map((key) => {
  const path = join(PUBLISHED_DIR, `${key}.json`);
  return { key, path, bytes: readFileSync(path) };
});

let status;
try {
  for (const { key, path, bytes } of files) {
    const other = otherRates(key, JSON.parse(bytes.toString("utf8")));
    writeFileSync(path, `${JSON.stringify(other, null, 2)}\n`);
    const first = Object.values(other).some((block) => block?.early);
    console.log(`[rehearse] ${key}.json: ${first ? "БНБ first" : "the ЕЦБ's month alone"}`);
  }
  status = spawnSync(command, { shell: true, stdio: "inherit" }).status;
} finally {
  for (const { path, bytes } of files) writeFileSync(path, bytes);
}
process.exit(status ?? 1);
