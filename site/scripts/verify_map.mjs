#!/usr/bin/env node
/**
 * The map's geometry: outlines a script drew, and the towns and labels a person
 * placed over them.
 *
 * Each failure here renders as a plausible map. A town typed with its latitude
 * and longitude the wrong way round, or off by a digit, is a dot in somebody
 * else's област; an outline keyed by the wrong code paints Перник's price on
 * Плевен. Nothing on the screen says so.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { MAP_BOX, OUTLINES } from "../src/lib/bulgaria.js";
import { LABEL_AT, TOWN_AT, percentAt, stepFrom } from "../src/lib/map.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REGIONS = JSON.parse(
  readFileSync(join(HERE, "..", "..", "data", "published", "region_salary.json"), "utf8")
).regions;
const CODES = REGIONS.map((r) => r.code).sort();

/** The corners of one outline, from its relative steps. */
const corners = (d) =>
  d
    .split("z")
    .filter(Boolean)
    .map((ring) => {
      const [head, steps] = ring.slice(1).split("l");
      let [x, y] = head.split(" ").map(Number);
      const out = [[x, y]];
      const n = steps.match(/-?\d+/g).map(Number);
      for (let i = 0; i < n.length; i += 2) out.push([(x += n[i]), (y += n[i + 1])]);
      return out;
    });

/** Whether a point is inside an outline, by the even-odd rule. */
const inside = ({ x, y }, d) => {
  let odd = false;
  for (const ring of corners(d)) {
    ring.forEach(([x1, y1], i) => {
      const [x2, y2] = ring.at(i - 1);
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) odd = !odd;
    });
  }
  return odd;
};

const holding = (point) => CODES.filter((code) => inside(point, OUTLINES[code]));

test("every област the payloads name has an outline, a label, and nothing else does", () => {
  assert.equal(CODES.length, 28);
  assert.deepEqual(Object.keys(OUTLINES).sort(), CODES);
  assert.deepEqual(Object.keys(LABEL_AT).sort(), CODES);
  for (const [code, d] of Object.entries(OUTLINES)) {
    assert.match(d, /^(M\d+ \d+l[-\d ]+z)+$/, `${code} is not a path of whole steps`);
    for (const [x, y] of corners(d).flat()) {
      assert.ok(x >= 0 && x <= MAP_BOX.w && y >= 0 && y <= MAP_BOX.h, `${code} leaves the box`);
    }
  }
});

test("each town lies inside its own област, and each label inside the one it names", () => {
  // Every област has a town of its own but one, which the capital governs.
  assert.deepEqual(
    CODES.filter((code) => !TOWN_AT[code]),
    ["sofia-oblast"]
  );
  for (const [code, point] of Object.entries(TOWN_AT)) {
    assert.deepEqual(holding(point), [code], `${code}'s town`);
  }
  for (const [code, point] of Object.entries(LABEL_AT)) {
    assert.deepEqual(holding(point), [code], `${code}'s label`);
  }
});

test("the outlines sit where the country does", () => {
  // Four facts a reader knows without a key, each of which a flipped axis or a
  // swapped pair of codes turns round.
  const { vidin, varna, smolyan, burgas, sofiya, ruse } = LABEL_AT;
  assert.ok(vidin.x < sofiya.x && vidin.y < sofiya.y, "Видин is the north-west");
  assert.ok(varna.x > ruse.x && varna.y < burgas.y, "Варна is north of Бургас, by the sea");
  assert.ok(smolyan.y > sofiya.y && smolyan.x < burgas.x, "Смолян is in the south");
  // Two outlines share their border's own points, so nothing shows between them.
  const points = (code) => new Set(corners(OUTLINES[code]).flat().map(String));
  const shared = [...points("sofiya")].filter((p) => points("sofia-oblast").has(p));
  assert.ok(shared.length > 20, `София and Софийска област share ${shared.length} points`);
});

test("the arrow keys reach every област from every other, and stop at the edge", () => {
  // With and without Софийска област, which the price map gives no link.
  const keys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  for (const among of [CODES, Object.keys(TOWN_AT)]) {
    for (const from of among) {
      const seen = new Set([from]);
      for (const code of seen) for (const key of keys) seen.add(stepFrom(code, key, among));
      assert.equal(seen.size, among.length, `${from} reaches ${seen.size}`);
    }
  }
  assert.equal(stepFrom("vidin", "ArrowLeft"), "vidin");
  assert.equal(stepFrom("varna", "ArrowDown"), "burgas");
  assert.equal(stepFrom("varna", "Enter"), null);
  assert.equal(stepFrom("atlantis", "ArrowUp"), null);
});

test("a point of the box reads back as a share of it", () => {
  assert.deepEqual(percentAt({ x: 0, y: MAP_BOX.h }), { left: 0, top: 100 });
  assert.deepEqual(percentAt({ x: MAP_BOX.w / 4, y: 0 }), { left: 25, top: 0 });
});
