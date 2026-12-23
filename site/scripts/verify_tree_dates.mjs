/**
 * Is everything committed here inside its own dates?
 *
 * `npm run verify:dates`, in CI's `calendar` job and in no required one. No
 * change under review can answer this: it goes red when a publisher is down, an
 * act has lapsed or a file nobody touched is about to expire, on the pull
 * request that refreshes another payload, and as a required check it would hold
 * that refresh back too. `freshness-check.yml` runs it every Monday, and that
 * run is what tells a person.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { PAYLOADS } from "../src/lib/payloads.js";
import { dataAge } from "../src/lib/view/freshness.js";
import { published } from "./published-payload.mjs";

test("the shipped payloads are all fresh against their own cadences as committed", () => {
  const parts = Object.fromEntries(PAYLOADS.map((p) => [p.key, published(p.file)]));
  if (!parts.hicpHeadline) return;
  // Measured against the newest as_of in the repo rather than wall-clock: a
  // checkout is reviewed at an unknown time, so this asserts the payloads were
  // refreshed TOGETHER, not that they are current today. Judging each row on its
  // own cadence is what makes a committed partial refresh visible here.
  const newest = Date.parse(dataAge(parts, PAYLOADS).newestAsOf);
  const { overdue, rows } = dataAge(parts, PAYLOADS, newest);
  assert.deepEqual(
    overdue.map((r) => `${r.file} (${r.daysOld}d, cadence ${r.cadenceDays}d)`),
    [],
    "a partial refresh is committed — these payloads lag the newest one by more " +
      "than their own cadence allows"
  );
  assert.equal(rows.length, PAYLOADS.length, "every manifest payload must have a row");
});

test("security.txt has more than a month before it expires", () => {
  const file = new URL("../public/.well-known/security.txt", import.meta.url);
  const [, expires] = /^Expires: (.+)$/m.exec(readFileSync(file, "utf8"));
  const daysLeft = Math.floor((Date.parse(expires) - Date.now()) / 86400000);
  assert.ok(
    daysLeft > 30,
    `security.txt expires in ${daysLeft} days. Past its Expires a consumer ` +
      "must treat the file as stale (RFC 9116 §2.5.5), so it stops working " +
      "while still serving 200. Push the date out a year and re-check the " +
      "address still reaches someone."
  );
});
