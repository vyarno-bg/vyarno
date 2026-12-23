/**
 * Entry point for `/how/` — Bulgaria's official figures, with their sources.
 *
 * Its own Vite entry for the same reason `/legal/` and `/support/` have one: it
 * resolves as a real URL on a static host with no rewrite rules, so it can be
 * linked to from outside — a search result, a citation, a message — and still
 * work.
 */
import "./lib/tokens.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/disclosure.css";
import "./lib/print.js";
import How from "./How.svelte";
import { fetchPayloads } from "./lib/calculator.svelte.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
fetchPayloads().then((payloads) => swapIn(How, { payloads }));
