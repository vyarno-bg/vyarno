#!/usr/bin/env node
/**
 * The files of recent builds a deploy keeps serving (`keep-assets.mjs`): which
 * ones, for how long, and that a live site in trouble never stops a build.
 */
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { dayFrom } from "../src/lib/visit-words.js";
import { KEEP_DAYS, KEEP_MOST, keepAssets, toCarry } from "./keep-assets.mjs";

const TODAY = "2026-12-28";
const ORIGIN = "https://vyarno.bg";
const scratch = mkdtempSync(join(tmpdir(), "vyarno-assets-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

/** A `dist/` with these files built. */
function build(name, files) {
  const dist = join(scratch, name);
  mkdirSync(join(dist, "assets"), { recursive: true });
  for (const file of files) writeFileSync(join(dist, "assets", file), `new ${file}`);
  writeFileSync(join(dist, "version.json"), JSON.stringify({ commit: "abc1234" }));
  return dist;
}

/** The live site: what it lists, and what it answers for each file. */
const site =
  (assets, answers = {}) =>
  async (url) => {
    const { pathname } = new URL(url);
    if (pathname === "/version.json") return Response.json({ commit: "0ld", assets });
    const [status, type] = answers[pathname.slice("/assets/".length)] ?? [200, "text/javascript"];
    return new Response(`old ${pathname}`, { status, headers: { "Content-Type": type } });
  };
const version = (dist) => JSON.parse(readFileSync(join(dist, "version.json"), "utf8"));

test("a file the last builds made is served on, with the day it was last built", async () => {
  const dist = build("kept", ["index-new.js", "same.css"]);
  const live = { "index-old.js": "2026-12-20", "same.css": "2026-12-27" };
  const said = await keepAssets({ dist, origin: ORIGIN, today: TODAY, fetch: site(live) });
  assert.deepEqual(said, { built: 2, kept: 1, lost: 0 });
  assert.deepEqual(readdirSync(join(dist, "assets")).sort(), [
    "index-new.js",
    "index-old.js",
    "same.css",
  ]);
  // This build's own file is never written over by the one it replaces.
  assert.equal(readFileSync(join(dist, "assets", "same.css"), "utf8"), "new same.css");
  assert.deepEqual(version(dist), {
    commit: "abc1234",
    assets: { "index-new.js": TODAY, "same.css": TODAY, "index-old.js": "2026-12-20" },
  });
});

test("a file goes once no build has made it for the days it is kept", () => {
  const last = dayFrom(TODAY, -KEEP_DAYS);
  const live = { "in.js": last, "out.js": dayFrom(last, -1) };
  assert.deepEqual(toCarry(live, [], TODAY), [["in.js", last]]);
});

test("over the cap it is the oldest that go", () => {
  const live = Object.fromEntries(
    Array.from({ length: KEEP_MOST + 1 }, (_, i) => [`f${i}.js`, i ? TODAY : "2026-12-27"])
  );
  const names = toCarry(live, [], TODAY).map(([name]) => name);
  assert.equal(names.length, KEEP_MOST);
  assert.ok(!names.includes("f0.js"), "the oldest file was kept over a newer one");
});

test("a name that is a path, a map or a page is not asked for", () => {
  const live = { "../_worker.js": TODAY, "a/b.js": TODAY, "x.js.map": TODAY, "x.html": TODAY };
  assert.deepEqual(toCarry(live, [], TODAY), []);
});

test("a file the live site lost, or answers with a page, is left out of the list", async () => {
  const dist = build("lost", ["index-new.js"]);
  const live = { "gone.js": TODAY, "page.js": TODAY };
  const answers = { "gone.js": [404, "text/html"], "page.js": [200, "text/html"] };
  const said = await keepAssets({ dist, origin: ORIGIN, today: TODAY, fetch: site(live, answers) });
  assert.deepEqual(said, { built: 1, kept: 0, lost: 2 });
  assert.deepEqual(Object.keys(version(dist).assets), ["index-new.js"]);
});

test("a live site that does not answer costs no build", async () => {
  const dist = build("down", ["index-new.js"]);
  const fetch = async () => {
    throw new Error("no route");
  };
  const said = await keepAssets({ dist, origin: ORIGIN, today: TODAY, fetch, wait: 0 });
  assert.deepEqual(said, { built: 1, kept: 0, lost: 0 });
  assert.deepEqual(version(dist).assets, { "index-new.js": TODAY });
});
