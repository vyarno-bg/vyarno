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
import "./lib/panel.css";
import "./lib/print.js";
import Market from "./Market.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { showPage } from "./lib/swap.js";

startAnalytics();

// `"market"` is the route `Market.svelte` dates its payloads against.
showPage("market", Market);
