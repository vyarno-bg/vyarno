/**
 * Entry point for a city's page, `/market/<code>/`, in either tree.
 *
 * One bundle for every city: the page names its city by its own address, so
 * the code comes from `location` and never from a parameter a link could set
 * to anything else. The rest is `market-main.js`'s, `replaceChildren()` before
 * `mount()` included, for the reason that file gives.
 */
import "./lib/tokens.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import City from "./City.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";
import { cityCodeFromPath } from "./lib/view/city.js";

const target = document.getElementById("app");
const code = cityCodeFromPath(location.pathname);

startAnalytics();

loadAll("city").then((payloads) => {
  // The served page has this city's figures and says of what day they are;
  // without the file ours could only say there is no such city.
  if (!payloads.cityPrice) return;
  target.replaceChildren();
  mount(City, { target, props: { payloads, code } });
  target.dataset.live = "";
  landOnFragment();
});
