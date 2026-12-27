/**
 * What `view/lending.js` must get right: which bank's month a page prints, and
 * whose name stands beside it.
 *
 * The committed payloads are in the state it exists for about nine days in a
 * month, so both states are built here rather than waited for.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bankInText, bankOf, atItsNewest, newestRate, rateBanks } from "../src/lib/view/lending.js";
import { published } from "./published-payload.mjs";

const ECB = Object.freeze({
  source: "ecb",
  dataset: "MIR",
  source_url: "https://data-api.ecb.europa.eu/x",
  ref_period: "2026-10",
  value_pct: 2.43,
  series_by_period: { "2026-09": 2.41, "2026-10": 2.43 },
  aprc: { value_pct: 2.8, ref_period: "2026-10" },
});
const EARLY = Object.freeze({
  source: "bnb",
  dataset: "s_ir_loan_nbf_hh_bg.xlsx",
  source_url: "https://www.bnb.bg/x.xlsx",
  ref_period: "2026-11",
  value_pct: 2.4071,
  series_by_period: { "2026-11": 2.4071 },
});

test("a month only БНБ have is the block's newest, at two decimals, and БНБ's", () => {
  const rate = newestRate({ ...ECB, early: EARLY });
  assert.deepEqual(
    [rate.source, rate.source_url, rate.dataset, rate.ref_period, rate.value_pct],
    ["bnb", EARLY.source_url, EARLY.dataset, "2026-11", 2.41]
  );
  assert.deepEqual(rate.series_by_period, { ...ECB.series_by_period, "2026-11": 2.41 });
  assert.deepEqual(rateBanks(rate), [
    { source: "ecb", sourceUrl: ECB.source_url, from: "2026-09", to: "2026-10" },
    { source: "bnb", sourceUrl: EARLY.source_url, from: "2026-11", to: "2026-11" },
  ]);
  // БНБ publish no APRC in that workbook, so this one is still the ЕЦБ's.
  assert.deepEqual(rate.aprc, { ...ECB.aprc, source: "ecb" });
});

test("a month both have is the ЕЦБ's own", () => {
  for (const early of [null, undefined, EARLY, { ...EARLY, ref_period: "2026-09" }]) {
    const block = { ...ECB, early, ref_period: early === EARLY ? "2026-11" : "2026-10" };
    assert.equal(newestRate(block), block);
    assert.equal(rateBanks(newestRate(block)).length, 1);
  }
  assert.equal(newestRate(undefined), null);
});

test("each loan file is read at its newest, and no other file is touched", () => {
  const mortgage = atItsNewest("mortgage", { as_of: "x", new_business: { ...ECB, early: EARLY } });
  assert.equal(mortgage.new_business.ref_period, "2026-11");
  assert.equal(mortgage.as_of, "x");
  const credit = atItsNewest("credit", { consumer: { ...ECB, early: EARLY }, card: ECB });
  assert.equal(credit.consumer.ref_period, "2026-11");
  assert.equal(credit.card, ECB);
  const other = { new_business: { ...ECB, early: EARLY } };
  assert.equal(atItsNewest("unemployment", other), other);
  assert.equal(atItsNewest("mortgage", null), null);
});

test("the committed blocks are ones it can carry on", () => {
  for (const [file, at] of [
    ["mortgage", "new_business"],
    ["credit", "consumer"],
  ]) {
    const { early: _, before, ...block } = published(file)[at];
    if (before) continue;
    assert.equal(block.source, "ecb", file);
    assert.equal(
      newestRate({ ...block, early: { ...EARLY, ref_period: "2999-01" } }).source,
      "bnb"
    );
    assert.equal(Object.keys(block.series_by_period).sort().at(-1), block.ref_period, file);
  }
});

test("a bank is named as its language names it", () => {
  assert.deepEqual([bankOf("ecb").en, bankOf("bnb").en], ["ECB", "BNB"]);
  assert.deepEqual([bankInText("ecb").en, bankInText("bnb").en], ["the ECB", "BNB"]);
  assert.equal(bankInText("bnb").bg, "БНБ");
});
