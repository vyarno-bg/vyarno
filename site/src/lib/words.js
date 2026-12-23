/**
 * The words a figure chooses.
 *
 * A sentence with a direction in it is written whole, once for up, for down and
 * for flat, and which one is said is read off the figure AS PRINTED: «0,0%»
 * neither rose nor fell, whatever the third decimal says. `unsaid` is no figure,
 * and nothing is said of it.
 */
import { number } from "./format.js";

/** @typedef {"up" | "down" | "flat" | "unsaid"} Way */

/**
 * @param {number | null | undefined} value
 * @param {number} [digits]  the places it is printed to
 * @returns {Way}
 */
export function direction(value, digits = 1) {
  if (!Number.isFinite(value)) return "unsaid";
  if (!/[1-9]/.test(number(value, digits))) return "flat";
  return value > 0 ? "up" : "down";
}

/**
 * «София, Варна и Бургас», "Sofia, Varna and Burgas".
 *
 * @param {string[]} names
 * @param {"bg" | "en"} lang
 */
export const listed = (names, lang) =>
  new Intl.ListFormat(lang === "bg" ? "bg" : "en-GB", { type: "conjunction" }).format(names);

/**
 * One or many, off the count as it is printed whole: «1 тримесечие», «21
 * тримесечия».
 *
 * @template T
 * @param {number} n
 * @param {T} one
 * @param {T} many
 * @returns {T}
 */
export const counted = (n, one, many) => (Math.round(Math.abs(n)) === 1 ? one : many);
