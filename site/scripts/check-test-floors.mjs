#!/usr/bin/env node
/**
 * No suite is allowed to get smaller.
 *
 * ## Why this exists rather than a number in a doc
 *
 * A count written into prose is a count nothing updates. Spread it across the
 * agent instructions, the pull-request template and whatever else greets a
 * contributor, and every copy drifts on its own schedule the moment anybody
 * adds a test — nothing makes them move together, so most of them end up
 * disagreeing with the run. A number that is stale more often than not is one a
 * reader learns to skip past, and that costs the check the only thing it was
 * for. So the counts live here, and what they are checked against is the report
 * each suite writes about itself.
 *
 * ## Floors, not exact counts — and a floor has to stay near the run
 *
 * The failure worth catching is a suite that SHRANK: an assertion deleted to
 * make something pass, a file dropped from the runner's argument list, a suite
 * that silently stopped running. A count going up is somebody doing their job.
 *
 * So these are minimums, and adding tests needs no bookkeeping — which is
 * exactly where `AGENTS.md` wants a person to stop and think rather than
 * quietly edit a number:
 *
 *   > never widen a validation tolerance, delete an assertion or skip a test to
 *   > make something pass
 *
 * That only holds while the minimum is near the count it is checking. A rule
 * for lowering a floor and no rule for raising one moves in one direction:
 * every commit that adds a test widens the gap and nothing ever narrows it. Far
 * enough below the run, a floor stops being a guard — a suite can lose half its
 * tests and still clear a number set when it was half the size, which is this
 * file's own failure passing.
 *
 * So there are two ways to fail here:
 *
 *   - **the count is below the floor** — a suite got smaller. Lower the floor
 *     only in the same commit as the deletion that made it necessary, and say
 *     in the commit message which tests went and why.
 *   - **the floor has fallen further than `DRIFT_ALLOWED` behind the count** —
 *     it is no longer guarding anything. Raise it to what the run reported.
 *
 * The band is what it is because of what the alternatives cost. Ratcheting to
 * the observed count on every green run means the run rewrites this file, so
 * CI writes to the tree it is checking and every commit that adds a test
 * carries an edit nobody made. Raising by hand on every addition is precisely
 * the bookkeeping floors exist to avoid, and bookkeeping nobody needs is
 * bookkeeping done wrong. A band asks for one edit per fifth of growth and buys
 * a bound on how far the guard can rot: no suite can quietly lose more than a
 * fifth of itself, whatever anybody forgets.
 *
 * ## Where the numbers come from
 *
 * The suites already write them. `verify:math` and `test:render` run a TAP
 * reporter alongside the live one, and pytest writes its junit-xml — so nothing
 * is run twice, and the count is the runner's own rather than something parsed
 * out of prose.
 *
 * A MISSING report is a failure in its own right, and not the same as a count
 * of zero: `test:render` exits 0 having asserted nothing when it finds no
 * browser, and that is precisely the run that must not pass. `make render`
 * gates on `find-chromium.mjs` first; this is the second lock on the same door,
 * and it is the one that also covers CI calling the suites directly.
 *
 * ## A count is what a suite ASSERTED, never what it started
 *
 * **A skipped test asserted nothing, so it may not hold a floor up.** Turning a
 * test into a skip is the same deletion as removing it — the assertion stops
 * running either way, and the one that leaves the count untouched is the one
 * nothing catches. Each suite's count therefore has to exclude its skips, and
 * the two report formats state that differently: TAP's `# pass` line already
 * counts only what passed, while junit-xml's `tests` attribute is the size of
 * the run and carries skips inside it.
 *
 * That is a third way to be short of a floor and it is not either of the two
 * above: the suite ran, it wrote its report, and part of what it reported
 * asserted nothing. The same failure `docs/testing-strategy.md` §"Running
 * everything" names for the render suite — a file of skips exits 0 and looks
 * exactly like a file of passes — reaches whichever suite is counted by its
 * run size.
 *
 * ## A file that passed nothing
 *
 * A floor is one total per runner, and it is deliberately loose. Four whole
 * suites can be emptied inside that slack, the `{@html}` scanner and the
 * contrast check among them, and the total still clears. So each report is
 * also read per file: a suite file the runner names, or a pytest module on
 * disk, that passed no test fails the run whatever the total says. That needs
 * no number here. One is the only count that cannot go stale.
 *
 * ## And one thing that is not a count
 *
 * A floor cannot see a suite that was never in the argument list, and neither
 * can the suite that checks the argument list see its own absence from it. That
 * last guard is checked here instead, for the reason `OUTERMOST_SUITE` gives.
 *
 * Usage — name the suites whose reports should be there:
 *
 *     node scripts/check-test-floors.mjs pytest node render
 *
 * or hand over what a run in parts counted: `render=205+190+198+189`.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = resolve(SITE, "..");

/**
 * What a TAP report asserted. `# pass` is the plan footer's passing count, and
 * it already excludes skips — `node:test` totals them on their own `# skipped`
 * line — so there is nothing to take off. A run in parts leaves one footer a
 * part (`render-parts.mjs`), and the count is all of them.
 *
 * @param {string} text
 * @returns {number|null}
 */
export const tapPassed = (text) => {
  const found = [...text.matchAll(/^# pass (\d+)$/gm)];
  return found.length ? found.reduce((sum, [, n]) => sum + Number(n), 0) : null;
};

/**
 * What a junit-xml report asserted. `tests` is the size of the run and counts
 * skips among it, so the skips come back off: a skipped test asserted nothing
 * and may not hold a floor up.
 *
 * Both attributes are required rather than defaulting `skipped` to zero. A
 * report naming one and not the other is a format this does not understand,
 * and reading a run size as an assertion count is the one thing the
 * subtraction exists to prevent — guessing at the half that is missing is how
 * it would happen anyway.
 *
 * `errors` stays out of the arithmetic. An errored test already fails the run
 * on its own, and subtracting it here would report the same failure twice, the
 * second time as a suite that shrank.
 *
 * @param {string} text
 * @returns {number|null}
 */
const junitAsserted = (text) => {
  const ran = /tests="(\d+)"/.exec(text);
  const skipped = /skipped="(\d+)"/.exec(text);
  return ran && skipped ? Number(ran[1]) - Number(skipped[1]) : null;
};

/** The suite files an npm script hands to `node --test`, as it spells them. */
function namedBy(runner) {
  const scripts = JSON.parse(readFileSync(join(SITE, "package.json"), "utf8")).scripts ?? {};
  return (scripts[runner] ?? "").match(/scripts\/verify_[A-Za-z0-9_]+\.mjs/g) ?? [];
}

/**
 * Every test in this module is marked `live` and the default run deselects
 * them, so it is the one file whose absence from the report is the design.
 */
const DESELECTED_BY_DEFAULT = ["test_live_upstreams.py"];

/** The pytest modules on disk that a default run is expected to report. */
function pytestModules() {
  return readdirSync(join(ROOT, "pipeline", "tests"))
    .filter((f) => /^test_.*\.py$/.test(f) && !DESELECTED_BY_DEFAULT.includes(f))
    .sort();
}

/**
 * Which of `files` passed nothing, from the `# file` lines `tap-by-suite.mjs`
 * writes under the report. A report with none of those lines names every
 * file, which is what a runner switched back to the built-in reporter gives.
 *
 * @param {string} text
 * @param {string[]} files
 * @returns {string[]}
 */
export function tapHollow(text, files) {
  const passed = new Map(
    [...text.matchAll(/^# file (\S+) pass (\d+)$/gm)].map(([, file, n]) => [file, Number(n)])
  );
  return files.filter((file) => !passed.get(file));
}

/**
 * Which of `modules` passed nothing. junit-xml names the module on every
 * case, and a case that skipped, failed or errored carries a child saying so.
 *
 * @param {string} text
 * @param {string[]} modules
 * @returns {string[]}
 */
export function junitHollow(text, modules) {
  const asserted = new Set();
  for (const [, cls, body] of text.matchAll(
    /<testcase classname="([^"]*)"[^>]*?(?:\/>|>([\s\S]*?)<\/testcase>)/g
  )) {
    const module = cls.split(".").find((part) => part.startsWith("test_"));
    if (module && !/<(skipped|failure|error)\b/.test(body ?? "")) asserted.add(`${module}.py`);
  }
  return modules.filter((f) => !asserted.has(f));
}

/** THE ONLY TEST COUNTS IN THE REPOSITORY. Read the header before changing one. */
export const FLOORS = {
  // Raised with the gates that hold НСИ's quarter to Eurostat's, to under what
  // Windows runs: it skips the ones that need bash.
  pytest: {
    floor: 1322,
    report: join(ROOT, ".report-pytest.xml"),
    count: junitAsserted,
    hollow: (text) => junitHollow(text, pytestModules()),
  },
  // Raised with the quarter drawn ahead of Eurostat, in `verify_view_market.mjs`.
  node: {
    floor: 1280,
    report: join(SITE, ".report-node.tap"),
    count: tapPassed,
    hollow: (text) => tapHollow(text, namedBy("verify:math")),
  },
  // Raised with the pages opened without a file of theirs, in
  // `verify_render_swap.mjs`, and with the first answer on every one of them.
  render: {
    floor: 775,
    report: join(SITE, ".report-render.tap"),
    count: tapPassed,
    hollow: (text) => tapHollow(text, namedBy("test:render")),
  },
};

/**
 * How far a floor may fall behind the count before it is not a floor any more.
 *
 * A fifth, because the number has to be loose enough that ordinary work does
 * not trip it and tight enough that the guard still means something. At this
 * band a suite cannot quietly lose more than a fifth of itself, and a
 * contributor is asked to raise a floor roughly once per fifth the suite grows
 * — one line, in the commit that grew it.
 */
export const DRIFT_ALLOWED = 0.2;

/** The lowest a floor may sit while still guarding a suite of `actual` tests. */
export const floorFor = (actual) => Math.ceil(actual * (1 - DRIFT_ALLOWED));

/**
 * What a suite asserted, or null when it left no usable report.
 *
 * `null` rather than 0, because "did not run" and "ran and passed nothing" are
 * different failures and only one of them is reachable by deleting tests.
 *
 * @param {keyof typeof FLOORS} key
 * @returns {number|null}
 */
export function counted(key) {
  const { report, count } = FLOORS[key];
  if (!existsSync(report)) return null;
  return count(readFileSync(report, "utf8"));
}

/**
 * `205+190+198`, what parts of one run on separate machines each asserted
 * (`render-parts.mjs`), as one count. Null when a part gave no number: the sum
 * of the others is not what ran. Each part has already refused its own hollow
 * files, which is the half of the check that needs the report.
 *
 * @param {string} sum
 * @returns {number|null}
 */
export function addedUp(sum) {
  const parts = sum.split("+");
  if (!parts.every((n) => /^\d+$/.test(n))) return null;
  return parts.reduce((total, n) => total + Number(n), 0);
}

/**
 * The files in a suite's run that passed no test. Empty when there is no
 * report, because that is `counted`'s failure to name and not a second one.
 *
 * @param {keyof typeof FLOORS} key
 * @returns {string[]}
 */
export function emptied(key) {
  const { report, hollow } = FLOORS[key];
  return existsSync(report) ? hollow(readFileSync(report, "utf8")) : [];
}

/**
 * The suite that reconciles the runner list against the directory.
 *
 * `verify_suites.mjs` is what notices a suite left out of `package.json`, and
 * it is the one suite it cannot notice about itself: dropped from the argument
 * list it stops running, and the four tests it takes with it fit inside the
 * slack a floor deliberately leaves. Its own header calls that the shape of the
 * problem — something has to be the outermost list — and it is right that
 * something does. What it does not have to be is a suite, and while it was one,
 * removing the guard over every suite was a one-line edit nothing reported.
 *
 * So the outermost list is checked from outside the suites. Here, because both
 * routes to a green run reach this file and neither reaches it through the
 * runner being checked: `check-all.mjs` imports it, and CI invokes it directly
 * in the `pipeline` and `site` jobs.
 */
const OUTERMOST_SUITE = "verify_suites.mjs";

/** The npm scripts that hand suite files to `node --test`. */
const RUNNERS = ["verify:math", "test:render"];

/**
 * Whether a runner still names the suite that watches the runners.
 *
 * @returns {string|null} the problem, or null when it is wired in
 */
function outermostSuiteProblem() {
  const path = join(SITE, "package.json");
  let scripts;
  try {
    scripts = JSON.parse(readFileSync(path, "utf8")).scripts ?? {};
  } catch (e) {
    return `site/package.json could not be read (${e.message}) — cannot tell which suites run`;
  }
  const named = RUNNERS.some((runner) => (scripts[runner] ?? "").includes(OUTERMOST_SUITE));
  if (named) return null;
  return (
    `no runner names ${OUTERMOST_SUITE} — it is the suite that checks every OTHER ` +
    `suite is in the argument list, so with it out nothing reports a suite that ` +
    `stopped running. Put it back in "${RUNNERS.join('" or "')}"`
  );
}

/**
 * Check the named suites.
 *
 * @param {Array<keyof typeof FLOORS>} keys
 * @param {Record<string, number|null>} [given]  counts taken elsewhere, in place of a report
 * @returns {{summary: string, problems: string[]}}
 */
export function checkFloors(keys, given = {}) {
  const summary = [];
  const problems = [];
  // Asked on every run rather than alongside a particular floor: it is not a
  // count, and the run it has to survive is the one where a suite is missing.
  const outermost = outermostSuiteProblem();
  if (outermost) problems.push(outermost);
  for (const key of keys) {
    if (!FLOORS[key]) {
      problems.push(`${key}: not a suite this knows about`);
      continue;
    }
    const { floor } = FLOORS[key];
    const actual = key in given ? given[key] : counted(key);
    if (actual === null) {
      problems.push(`${key}: no count — the suite wrote no report, so it did not run`);
      continue;
    }
    summary.push(`${key} ${actual} (floor ${floor})`);
    const hollow = key in given ? [] : emptied(key);
    if (hollow.length) {
      problems.push(
        `${key}: ${hollow.join(", ")} passed no test — a file that asserts nothing ` +
          `keeps its place in the run while the total's slack hides what it stopped checking`
      );
    }
    if (actual < floor) {
      problems.push(
        `${key}: ${actual} tests against a floor of ${floor} — ${floor - actual} went missing`
      );
    } else if (floor < floorFor(actual)) {
      problems.push(
        `${key}: floor ${floor} is stale against ${actual} tests — raise it to ${actual}, ` +
          `it currently permits losing ${actual - floor} of them`
      );
    }
  }
  return { summary: summary.join(" · "), problems };
}

/** The message a failing check gets. Exported so `check-all.mjs` prints the same one. */
export function floorsMessage(problems) {
  return (
    `\nFAILED: a guard is not doing its job.\n\n  ${problems.join("\n  ")}\n\n` +
    `A count BELOW its floor means a suite is smaller than it was. Tests move with\n` +
    `the code they protect, in the same commit — if the deletion is deliberate, lower\n` +
    `the floor in site/scripts/check-test-floors.mjs alongside it and say in the commit\n` +
    `message which tests went and why.\n\n` +
    `A STALE floor means the suite outgrew it and it now guards nothing. Raise it to\n` +
    `the count the run reported, in the commit that grew the suite.\n\n` +
    `A FILE THAT PASSED NO TEST was emptied, skipped whole, or never reported. Put its\n` +
    `tests back, or delete the file in a commit that says what still checks the same thing.\n`
  );
}

// Only when run directly. `check-all.mjs` imports the functions above so the
// whole run reports its counts once, at the end, rather than twice.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const given = {};
  const keys = process.argv.slice(2).map((arg) => {
    const [key, sum] = arg.split("=");
    if (sum !== undefined) given[key] = addedUp(sum);
    return key;
  });
  if (!keys.length) {
    console.error(`Name the suites to check: ${Object.keys(FLOORS).join(" ")}`);
    process.exit(2);
  }
  const { summary, problems } = checkFloors(keys, given);
  if (summary) console.log(summary);
  if (problems.length) {
    console.error(floorsMessage(problems));
    process.exit(1);
  }
}
