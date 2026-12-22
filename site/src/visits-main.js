/**
 * Entry point for `/posetiteli/`, how many people use the site.
 *
 * Mounted once the counter has answered or been given up on, so the page is
 * drawn a single time and nothing on it moves: until then the prerendered copy
 * stands, with the room the numbers take kept empty.
 */
import "./lib/tokens.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Visits from "./Visits.svelte";
import { readNumbers, startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

readNumbers().then((answer) => {
  target.replaceChildren();
  mount(Visits, { target, props: { answer } });
  target.dataset.live = "";
  landOnFragment();
});
