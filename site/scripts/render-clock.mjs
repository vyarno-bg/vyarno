/**
 * The instant the browser suites run at.
 *
 * Now, while every committed payload is on time. Past that, midday on the last
 * day all of them were. A payload that goes late, or an act that lapses on
 * 1 January, puts a warning on the pages and moves what is under it, so a suite
 * on the wall clock fails every pull request until one publisher or one person
 * moves: the refresh that would have carried the other figures included.
 *
 * Whether the tree IS late is asked elsewhere, weekly by `freshness-check.yml`
 * and on every push by CI's `calendar` job, and a suite about lateness sets its
 * own page's clock.
 */
import { PAYLOADS } from "../src/lib/payloads.js";
import { alertAfterDays, sofiaDay } from "../src/lib/view/freshness.js";

const DAY_MS = 86400000;

/**
 * @param {Record<string, object>} payloads  by the manifest's `file`
 * @param {number} now  epoch ms
 * @returns {number} epoch ms; `now` itself while nothing is late
 */
export function suiteInstant(payloads, now, manifest = PAYLOADS) {
  const [last] = manifest
    .flatMap(({ file, cadenceDays, lapsesAfter }) => {
      const payload = payloads[file];
      const alertFrom = Date.parse(payload.as_of) + alertAfterDays(cadenceDays) * DAY_MS;
      return [sofiaDay(alertFrom), lapsesAfter?.(payload)];
    })
    .filter(Boolean)
    .sort();
  return last < sofiaDay(now) ? Date.parse(`${last}T10:00:00Z`) : now;
}

/**
 * Move this process's `Date` to `instant`, still running.
 *
 * The suites work out what a page should say from `Date.now()` themselves, so
 * a page held at one day and an expectation built on another disagree about
 * which minimum wage is in force.
 */
export function moveClock(instant) {
  const RealDate = Date;
  const behind = instant - RealDate.now();
  globalThis.Date = class extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [RealDate.now() + behind]));
    }
    static now() {
      return RealDate.now() + behind;
    }
  };
}
