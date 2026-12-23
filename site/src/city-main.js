/**
 * Entry point for a city's page, `/market/<code>/`, in either tree.
 *
 * One bundle for every city: the page names its city by its own address, so
 * the code comes from `location` and never from a parameter a link could set
 * to anything else.
 */
import "./lib/tokens.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/disclosure.css";
import "./lib/print.js";
import City from "./City.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { cityCodeFromPath } from "./lib/city-path.js";
import { swapIn } from "./lib/swap.js";

const code = cityCodeFromPath(location.pathname);

startAnalytics();

loadAll("city").then((payloads) => {
  // The served page has this city's figures and says of what day they are;
  // without the file ours could only say there is no such city.
  if (!payloads.cityPrice) return;
  swapIn(City, { payloads, code });
});
