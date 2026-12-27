/**
 * The three newest figures, for the line over the calculator.
 *
 * Built into the page as `virtual:newest` (`vite.config.js`), for the reason
 * `release-rows.mjs` gives, and read off its rows, so the line and `/kalendar/`
 * cannot name two different figures for one release.
 *
 * The filename carries no `verify_` prefix: nothing here is a test.
 */
import { newestOf } from "../src/lib/view/calendar.js";
import { INPUTS, buildReleaseRows } from "./release-rows.mjs";

export { INPUTS };

export const buildNewest = async () => newestOf(await buildReleaseRows());
