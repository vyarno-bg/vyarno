/**
 * Entry point for `/evropa/`: Bulgaria among the 27 on six of Eurostat's
 * figures. Its own Vite entry for the reason `credit-main.js` gives.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/panel.css";
import "./lib/print.js";
import Europe from "./Europe.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { showPage } from "./lib/swap.js";

startAnalytics();

showPage("europe", Europe);
