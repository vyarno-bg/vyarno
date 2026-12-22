/**
 * Entry point for `/kalendar/`, when each figure was refreshed and is next due.
 *
 * Fetches nothing: the rows are in the bundle (`virtual:release-rows`), so the
 * page is ready on its mount, and the mark is set in the same task. Emptied
 * before the mount, as on every entry, because `mount()` appends.
 */
import "./lib/tokens.css";
import "./lib/desk.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Calendar from "./Calendar.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

target.replaceChildren();
mount(Calendar, { target });
target.dataset.live = "";
landOnFragment();
