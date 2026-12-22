#!/usr/bin/env node
/**
 * Bundle the visit counter into `dist/_worker.js`, one file with no imports.
 *
 * The host reads `_worker.js` from the build's output directory, beside the
 * `_headers` and `_routes.json` it already reads there. That is why this is a
 * build step and not a `functions/` directory: that one is looked for at the
 * project's root as the host's dashboard has it set, which nothing in this
 * repository can see or check (`docs/visits.md`).
 */
import { build } from "vite";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = resolve(SITE, "dist");

await build({
  root: SITE,
  configFile: false,
  logLevel: "warn",
  build: {
    target: "es2022",
    outDir: DIST,
    // The pages are already in it.
    emptyOutDir: false,
    copyPublicDir: false,
    minify: false,
    lib: {
      entry: resolve(SITE, "src/worker/index.js"),
      formats: ["es"],
      fileName: () => "_worker.js",
    },
  },
});

const bundled = await readFile(resolve(DIST, "_worker.js"), "utf8");
if (/^import\b/m.test(bundled) || !/^export { \w+ as default };$/m.test(bundled)) {
  throw new Error("dist/_worker.js must import nothing and export one default handler");
}
console.log(`dist/_worker.js: the visit counter, ${bundled.length} characters`);
