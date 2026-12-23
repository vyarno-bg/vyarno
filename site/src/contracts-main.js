/**
 * Entry point for `/honorar/`: one amount under three contracts.
 *
 * Its own Vite entry for the reason `/salary/` has one. `card.css` is here for
 * its field.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/desk.css";
import "./lib/print.js";
import Contracts from "./Contracts.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { showPage } from "./lib/swap.js";

startAnalytics();

showPage("contracts", Contracts);
