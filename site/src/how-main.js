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
import "./lib/panel.css";
import "./lib/print.js";
import How from "./How.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { showPage } from "./lib/swap.js";

startAnalytics();

// The calculator's route: the two pages read the same files.
showPage("home", How);
