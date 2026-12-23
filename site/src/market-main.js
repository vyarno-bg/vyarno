/**
 * Entry point for `/market/` — the Bulgarian property market, in the
 * institutions' own figures.
 *
 * Its own Vite entry for the reason `/how/`, `/legal/` and `/support/` have
 * one: it resolves as a real URL on a static host with no rewrite rules, so it
 * can be linked to from outside — a search result, a citation, a message — and
 * still work.
 */
import "./lib/tokens.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/fold.css";
import "./lib/disclosure.css";
import "./lib/print.js";
import Market from "./Market.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
// `"market"` is the route `Market.svelte` dates its payloads against.
loadAll("market").then((payloads) => swapIn(Market, { payloads }));
