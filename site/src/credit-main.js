/**
 * Entry point for `/credit/` — what borrowing costs in Bulgaria.
 *
 * Its own Vite entry for the reason `/how/`, `/legal/` and `/support/` have
 * one: it resolves as a real URL on a static host with no rewrite rules, so it
 * can be linked to from outside — a search result, a citation, a message — and
 * still work.
 *
 * `card.css` for the reason `deal-main.js` gives: the loan calculator at the top
 * is a calculator's anatomy.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/fold.css";
import "./lib/print.js";
import Credit from "./Credit.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
// `"credit"` is the route `Credit.svelte` dates its payloads against.
loadAll("credit").then((payloads) => swapIn(Credit, { payloads }));
