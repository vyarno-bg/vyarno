/**
 * What the host runs. It takes every export of a worker for a handler and
 * refuses to start one that exports a number, so this passes on the one.
 */
export { default } from "./visits.js";
