#!/usr/bin/env node
/**
 * Every payload's stem and the cadence it is expected to refresh on, as JSON.
 *
 * The two refresh workflows decide when a payload has gone quiet, and neither
 * can read `PAYLOADS` — one is a Python heredoc and the other is
 * `actions/github-script`. So this prints the one table for them rather than
 * letting either carry a number of its own.
 *
 * **A single threshold cannot serve these rhythms, and using one turns the
 * alert into noise.** HICP is monthly, the Eurostat property cubes and НСИ's
 * wage tables are quarterly, and the SES ladder behind `salary_dist` is
 * disseminated every four years. Held to a flat thirty days, a healthy
 * quarterly payload is reported stale for sixty-one days out of every
 * ninety-one and `salary_dist` for all but a month of four years — a weekly
 * alert that is wrong two weeks in three is one a maintainer stops opening,
 * and it is the only thing watching for an arm that has silently stopped
 * firing. `freshness-check.yml`'s own header makes that argument about its
 * import list; the threshold underneath it is the same failure.
 *
 * Prints `{"<stem>": <days>, …}` on stdout and nothing else, because a
 * workflow parses it. The days are the manifest's cadence, which is the line
 * `payloadStatus` calls *due* at; `--alert` prints the weekly alert's line
 * instead, and `alertAfterDays` is why the two differ.
 */
import { pathToFileURL } from "node:url";

import { PAYLOADS } from "../src/lib/payloads.js";

/**
 * Days past its cadence a payload may run before the weekly alert names it.
 *
 * `as_of` is the day a refresh ran, so a healthy payload's age is the gap
 * between two upstream releases plus the time the watcher took to see the
 * second, and neither is the cadence. ЕЦБ and Eurostat released 29 to 33 days
 * apart in autumn 2026, and December's figures follow November's by 36 once
 * the holidays are in between. Held to the cadence itself the alert's one
 * failure in four months was `mortgage` at 32 days, hours after the ЕЦБ
 * published: the calendar's doing, reported as an arm that had stopped.
 *
 * A week is the slip those dates need, and the most the shortest cadence can
 * give: the weekly check names a monthly payload by day 45 at the latest and
 * the page raises its banner on day 47 (`view/freshness.js#OVERDUE_MULTIPLE`).
 * What a reader is told is untouched. *Due* still starts at the cadence.
 */
export const RELEASE_SLIP_DAYS = 7;

/** The age, in days, past which `freshness-check.yml` reports a payload. */
export const alertAfterDays = (cadenceDays) => cadenceDays + RELEASE_SLIP_DAYS;

// `pathToFileURL` for the reason `gen-sitemap.mjs` gives beside its own guard.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const flags = process.argv.slice(2);
  // A misspelt flag would print the cadence, and the alert would be noise again in silence.
  if (flags.some((flag) => flag !== "--alert")) {
    console.error(`payload-cadence.mjs takes --alert or nothing, not: ${flags.join(" ")}`);
    process.exit(2);
  }
  const days = flags.length ? alertAfterDays : (cadenceDays) => cadenceDays;
  process.stdout.write(
    JSON.stringify(Object.fromEntries(PAYLOADS.map((p) => [p.file, days(p.cadenceDays)])))
  );
}
