/**
 * The results a reader asked this device to keep, to open again or to compare.
 *
 * Its own record beside `vyarno_inputs`, and as much an opt-in: nothing is
 * written until «Дръж я на това устройство» is pressed under a result, and then
 * that one result is. What is kept of it is the page's own snapshot, the one it
 * hands to a language switch, with the answer it had that day; opened again it
 * is worked out by the law and the rates of the day it is opened.
 *
 * **One press deletes all of it.** «Изтрий запазеното от това устройство» is the
 * sentence a reader trusts, so `forgetEverything` clears this record with the
 * other, wherever the button stands.
 */
import { writable } from "svelte/store";
import { forgetInputs, removeLocalStorage, writeLocalStorage } from "./stores.js";

export const SAVED_KEY = "vyarno_saved";

/** As many as a reader compares in a list; past it the page asks which to delete. */
export const SAVED_MAX = 8;

const SAVED_VERSION = 1;

/**
 * @typedef {{bg: string, en: string}} Both
 * @typedef {{page: string, day: string, title: Both, label: Both, value: Both,
 *            state: Record<string, unknown>}} Saved
 */

const isLine = (x) => typeof x === "string" && x.length <= 200;
const isBoth = (x) => isLine(x?.bg) && isLine(x?.en);
const isSaved = (x) =>
  isLine(x?.page) &&
  /^\d{4}-\d\d-\d\d$/.test(x.day) &&
  isBoth(x.title) &&
  isBoth(x.label) &&
  isBoth(x.value) &&
  !!x.state &&
  typeof x.state === "object";

/**
 * What is on the device, newest first. A record this build cannot read is
 * deleted, for the reason `stores.js#readInputs` gives: it holds the reader's
 * figures whether or not anything here can show them.
 *
 * @returns {Saved[]}
 */
export function readSaved() {
  let raw;
  try {
    raw = localStorage.getItem(SAVED_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  try {
    const { v, kept } = JSON.parse(raw);
    if (v === SAVED_VERSION && kept.length <= SAVED_MAX && kept.every(isSaved)) return kept;
  } catch {
    /* not ours, or not whole */
  }
  removeLocalStorage(SAVED_KEY);
  return [];
}

/** @type {import("svelte/store").Writable<Saved[]>} */
export const saved = writable(readSaved());

function write(kept) {
  if (kept.length) writeLocalStorage(SAVED_KEY, JSON.stringify({ v: SAVED_VERSION, kept }));
  else removeLocalStorage(SAVED_KEY);
  saved.set(readSaved());
}

/** Whether a kept result was worked out with these figures. */
export const isOf = (one, page, state) =>
  one.page === page && JSON.stringify(one.state) === JSON.stringify(state);

/**
 * Keep one result. The same figures a second time take the place of the first.
 *
 * @param {Saved} result
 * @returns {"kept" | "full" | "refused"}  `refused` is a browser that stores nothing
 */
export function saveResult(result) {
  const others = readSaved().filter((one) => !isOf(one, result.page, result.state));
  if (others.length >= SAVED_MAX) return "full";
  write([result, ...others]);
  return readSaved().some((one) => isOf(one, result.page, result.state)) ? "kept" : "refused";
}

/** @param {Saved} result */
export const dropResult = (result) =>
  write(readSaved().filter((one) => !isOf(one, result.page, result.state)));

/** Everything a reader ever asked this device to keep of theirs, in one press. */
export function forgetEverything() {
  forgetInputs();
  write([]);
}

/**
 * Follow the record while another tab, or the page the reader came Back from,
 * changes it. @returns {() => void}  stops following
 */
export function followSaved() {
  const look = (e) =>
    (e.type === "storage" ? e.key === SAVED_KEY || !e.key : e.persisted) && saved.set(readSaved());
  addEventListener("storage", look);
  addEventListener("pageshow", look);
  return () => {
    removeEventListener("storage", look);
    removeEventListener("pageshow", look);
  };
}
