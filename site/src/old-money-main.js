/**
 * Entry point for `/inflacia/`: a sum from an earlier year in today's money.
 * Its own Vite entry for the reason `credit-main.js` gives.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/print.js";
import OldMoney from "./OldMoney.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
loadAll("oldmoney").then((payloads) => swapIn(OldMoney, { payloads }));
