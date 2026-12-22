/**
 * Entry point for `/salary/`: gross to net and back, and the payslip line by
 * line.
 *
 * Its own Vite entry for the reason `/credit/` has one, and the same
 * `replaceChildren()` before `mount()`: the prerendered rates and tables are
 * already inside `#app`, and `mount()` appends. `card.css` is here and on `/`
 * only, because this is the one other page with a field to type into.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/desk.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Salary from "./Salary.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
loadAll("salary").then((payloads) => {
  target.replaceChildren();
  mount(Salary, { target, props: { payloads } });
  target.dataset.live = "";
  landOnFragment();
});
