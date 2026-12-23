/**
 * Entry point for `/salary/`: gross to net and back, and the payslip line by
 * line.
 *
 * Its own Vite entry for the reason `/credit/` has one. `card.css` is here for
 * its field.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/desk.css";
import "./lib/disclosure.css";
import "./lib/print.js";
import Salary from "./Salary.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
loadAll("salary").then((payloads) => swapIn(Salary, { payloads }));
