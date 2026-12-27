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
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/print.js";
import Salary from "./Salary.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { showPage } from "./lib/swap.js";

startAnalytics();

showPage("salary", Salary);
