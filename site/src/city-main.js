/**
 * Entry point for a city's page, `/market/<code>/`, in either tree.
 *
 * One bundle for every city: the page names its city by its own address, so
 * the code comes from `location` and never from a parameter a link could set
 * to anything else.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/panel.css";
import "./lib/print.js";
import City from "./City.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { cityCodeFromPath } from "./lib/city-path.js";
import { showPage } from "./lib/swap.js";

startAnalytics();

showPage("city", City, () => ({ props: { code: cityCodeFromPath(location.pathname) } }));
