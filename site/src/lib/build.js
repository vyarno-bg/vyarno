/**
 * The build stamp: the short git SHA and the build date (`a1b2c3d · 2026-08-01`),
 * small in the footer, so a bug report starts with which build it is about.
 *
 * The browser reads it off `<html data-build>` and the prerender is handed it
 * (`vite.config.js#buildStamp` says why no script carries it). Plain node, where
 * `verify_legal.mjs` imports this, has neither and must not throw.
 */
export const BUILD_ID =
  typeof __BUILD_ID__ !== "undefined"
    ? __BUILD_ID__
    : (globalThis.document?.documentElement.dataset.build ?? "dev");
