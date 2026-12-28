#!/usr/bin/env node
/**
 * `test:render` in parts: side by side on one machine, or one part a machine.
 *
 *     node scripts/render-parts.mjs            every part, as many at once as this machine takes
 *     node scripts/render-parts.mjs --part 2/4 one part, one suite after another (CI)
 *
 * **A data refresh waits for these suites before readers get it**, so what they
 * cost in minutes is how late a new figure goes live. CI gives each part a
 * runner of its own: the suites inside a part still run one at a time, which is
 * the cap `render-harness.mjs` argues for, and no two parts share a socket pool.
 *
 * The list of suites stays in `package.json`, where `verify_suites.mjs` holds it
 * to the directory. This reads it from there and only deals it out.
 */
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FLOORS, tapHollow, tapPassed } from "./check-test-floors.mjs";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Seconds a suite took when it was last timed, for the ones that decide how the
 * parts come out. A stale number makes one part longer than another and never
 * leaves a suite out; a suite with no number here counts as `ORDINARY`.
 */
const SECONDS = {
  layout: 367,
  shell: 311,
  nav: 274,
  sheet: 110,
  market: 97,
  results: 80,
  basket: 61,
  prices: 59,
  contrast: 54,
  country: 45,
  print: 40,
  calendar: 33,
};
const ORDINARY = 15;

/** The suite files `test:render` names, as it spells them. */
export function renderSuites(scripts) {
  return scripts["test:render"].match(/scripts\/verify_render_\w+\.mjs/g) ?? [];
}

/**
 * The suites dealt into `n` parts, the longest first and each to the part with
 * least in it. The same list and the same `n` always come out the same way,
 * which is what lets separate machines take a part each without talking.
 *
 * @param {string[]} suites
 * @param {number} n
 * @returns {string[][]}
 */
export function deal(suites, n) {
  const cost = (file) => SECONDS[/verify_render_(\w+)\.mjs$/.exec(file)?.[1]] ?? ORDINARY;
  const parts = Array.from({ length: n }, () => ({ files: [], total: 0 }));
  for (const file of [...suites].sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))) {
    const lightest = parts.reduce((a, b) => (b.total < a.total ? b : a));
    lightest.files.push(file);
    lightest.total += cost(file);
  }
  return parts.map((part) => part.files);
}

/** One part's suites, one at a time, and what they printed. */
function run(files, report) {
  rmSync(report, { force: true });
  const args = [
    "--test",
    "--test-concurrency=1",
    "--test-reporter=spec",
    "--test-reporter-destination=stdout",
    "--test-reporter=./scripts/tap-by-suite.mjs",
    `--test-reporter-destination=${report}`,
    ...files,
  ];
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { cwd: SITE, stdio: ["ignore", "pipe", "pipe"] });
    let said = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8").on("data", (text) => (said += text));
    }
    child.on("error", (e) => done({ said: `${said}\n${e.message}`, status: 1 }));
    // Null after a signal, and a run that never finished has not passed.
    child.on("close", (status) => done({ said, status: status ?? 1 }));
  });
}

async function main(argv) {
  const scripts = JSON.parse(readFileSync(join(SITE, "package.json"), "utf8")).scripts;
  const suites = renderSuites(scripts);
  const asked = argv[0] === "--part" ? /^(\d+)\/(\d+)$/.exec(argv[1] ?? "") : null;
  if (argv.length && !asked) {
    console.error("Usage: node scripts/render-parts.mjs [--part 2/4]");
    return 2;
  }

  if (asked) {
    const [part, of] = [Number(asked[1]), Number(asked[2])];
    const files = deal(suites, of)[part - 1];
    if (!files?.length) {
      console.error(`There is no part ${part} of ${of}`);
      return 2;
    }
    const { said, status } = await run(files, FLOORS.render.report);
    console.log(said);
    const report = existsSync(FLOORS.render.report)
      ? readFileSync(FLOORS.render.report, "utf8")
      : "";
    // With no browser every suite skips and exits 0. The total is added up on
    // another machine, so this one says here that its own files asserted nothing.
    const hollow = tapHollow(report, files);
    if (hollow.length) console.error(`\nPassed no test: ${hollow.join(", ")}`);
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `part_${part}=${tapPassed(report) ?? 0}\n`);
    }
    return status || (hollow.length ? 1 : 0);
  }

  // Windows runs out of sockets with two browsers at once (`render-harness.mjs`),
  // and a machine with fewer than four cores makes the timed suites late.
  const atOnce = process.platform === "win32" || availableParallelism() < 4 ? 1 : 3;
  const parts = deal(suites, atOnce);
  const reports = parts.map((_, i) => join(SITE, `.report-render-${i + 1}.tap`));
  const ends = await Promise.all(
    parts.map(async (files, i) => {
      const end = await run(files, reports[i]);
      console.log(end.said);
      return end.status;
    })
  );
  writeFileSync(
    FLOORS.render.report,
    reports.map((r) => (existsSync(r) ? readFileSync(r, "utf8") : "")).join("\n")
  );
  for (const report of reports) rmSync(report, { force: true });
  return ends.find((status) => status !== 0) ?? 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)));
}
