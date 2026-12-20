#!/usr/bin/env node
/**
 * The calculator's tiles in a browser: each quotes the figure `view/nav.js`
 * chose for its tool, and a tile whose payload never arrived quotes none.
 *
 * `verify_render_prerender.mjs` holds that `nav.js` reaches every page the
 * build writes.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { shipped } from "./render-dist.mjs";
import { DIRECTORY, TOOLS } from "../src/lib/nav.js";
import { payloadsFor } from "../src/lib/payloads.js";
import { langHref } from "../src/lib/stores.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { toolFigures } from "../src/lib/view/nav.js";

test.after(shutdown);

const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };

test(
  "the calculator's tiles quote each tool's figure, and drop one that failed",
  { skip },
  async () => {
    const today = sofiaDay(Date.now());
    const payloads = {};
    for (const { key, file } of payloadsFor("home")) payloads[key] = await shipped(file);
    const figures = toolFigures(payloads, today);
    const tiles = [...TOOLS.filter((tool) => tool.id !== "calc"), DIRECTORY];

    const read = (page) =>
      page.evaluate(() =>
        [...document.querySelectorAll("section.more a.tile")]
          .filter((a) => a.getClientRects().length)
          .map((a) => [a.getAttribute("href"), a.querySelector(".fig b")?.innerText ?? null])
      );

    await withApp(
      async (page, errors) => {
        assert.deepEqual(
          await read(page),
          tiles.map((tool) => [langHref(tool.href, "en"), figures[tool.id]?.value.en ?? null])
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/en/",
      PHONE
    );

    // nsi_housing.json is the market tile's alone, so refusing it costs that one.
    const refused = payloadsFor("home").find((row) => row.key === "nsiHousing").file;
    await withApp(
      async (page, errors) => {
        const shown = Object.fromEntries(await read(page));
        assert.equal(shown["/market/"], null, "a payload that never arrived still has a figure");
        assert.equal(shown["/market/#m2"], figures.cities.value.bg, "the other tiles lost theirs");
        assert.deepEqual(
          errors.filter((e) => !e.includes(refused) && !e.includes("404")),
          [],
          errors.join(" | ")
        );
      },
      "/",
      PHONE,
      (page) => page.route(`**/${refused}.json`, (route) => route.fulfill({ status: 404 }))
    );
  }
);
