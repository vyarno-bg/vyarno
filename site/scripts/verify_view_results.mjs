#!/usr/bin/env node
/**
 * What the results card claims about a reader's own year.
 *
 * The headline is Eurostat's all-items figure verbatim and never Σ(w·r) over
 * the divisions — the two differ by the chain link, and a card that derives it
 * prints a rate no publisher stands behind. Savings are deflated by Eurostat's
 * own index rather than by the reader's basket, so «what your cash lost» stays
 * a fact about the currency. The ranked column has to add up to the sum above it,
 * folded tail included. And the answer in euro keeps
 * the sign out of the digits, where the words already carry it.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  averageRate,
  basketVerdict,
  headlineIsFlash,
  headlineRate,
  monthsSplit,
  savingsSince2020,
  rankedSplit,
  pocketVerdictState,
  costLine,
  ratesPrintApart,
  lineVerdict,
  rentVerdict,
  RANK_ROWS_SHOWN,
} from "../src/lib/view/results.js";
import {
  contributions,
  extraPerMonth,
  officialInflation,
  personalInflation,
} from "../src/lib/mirror.js";
import { anchorYears, EURO_BASE_YEAR } from "../src/lib/view/basket.js";
import { number } from "../src/lib/format.js";
import { published } from "./published-payload.mjs";
import { near } from "./near.mjs";

const read = published;

// ---------------------------------------------------------------------------
// The headline — verbatim, never derived
// ---------------------------------------------------------------------------

test("headlineRate returns Eurostat's all-items figure verbatim", () => {
  assert.equal(headlineRate({ headline_rate_pct: 5.2 }), 5.2);
  assert.equal(headlineRate({ headline_rate_pct: -0.3 }), -0.3);
  // Zero is a month of still prices, and it has a tile. No figure has none.
  assert.equal(headlineRate({ headline_rate_pct: 0 }), 0);
  assert.equal(headlineRate(null), null);
  assert.equal(headlineRate({}), null);
  assert.equal(headlineRate({ headline_rate_pct: null }), null);
});

test("the flash marker is read off the payload, not off its two months", () => {
  // The equivalence between the flag and the months is gated at publish time,
  // so the interesting cases here are the ones where a months-based inference
  // and the field disagree. Both directions matter to the reader: an unmarked
  // estimate reads as settled, and a marked settled figure hedges for nothing.
  assert.equal(headlineIsFlash({ is_flash: true }), true);
  assert.equal(headlineIsFlash({ is_flash: false }), false);
  // No months at all, and the answer is still the field's.
  assert.equal(
    headlineIsFlash({ is_flash: true, ref_period: "2026-07" }),
    true,
    "a payload whose index half never loaded still says which release it is"
  );
  // Absent means "an envelope written before the field existed", and the safe
  // reading of that is no marker rather than a hedge nobody can check.
  assert.equal(headlineIsFlash({}), false);
  assert.equal(headlineIsFlash(null), false);
  assert.equal(headlineIsFlash(undefined), false);
  // Truthy is not true: a string, a 1 or an object would all mark the banner
  // if this took anything JavaScript calls true.
  assert.equal(headlineIsFlash({ is_flash: "no" }), false);
});

test("the published headline says which Eurostat release it came from", () => {
  const head = read("hicp_headline");
  if (!head) return;
  assert.equal(
    typeof head.is_flash,
    "boolean",
    "hicp_headline.json carries no is_flash — the banner cannot say whether its " +
      "figure is Eurostat's estimate for the month or their settled reading"
  );
  // The gate that holds the flag to the payload's months lives in the
  // pipeline; this is the same property read off what actually shipped, so a
  // hand-edited payload cannot put a marker on the page that the figures
  // contradict.
  const split = head.latest_index?.time !== head.ref_period;
  assert.equal(
    head.is_flash,
    split,
    `hicp_headline.json is dated ${head.ref_period} with its index at ` +
      `${head.latest_index?.time} and is_flash=${head.is_flash} — the flag and ` +
      `the months disagree about which release this is`
  );
});

test("monthsSplit answers only when it has both months", () => {
  assert.equal(monthsSplit({ headlineMonth: "2026-07", basketMonth: "2026-06" }), true);
  assert.equal(monthsSplit({ headlineMonth: "2026-06", basketMonth: "2026-06" }), false);
  // A payload that did not load leaves one side empty, and "" !== "2026-06" is
  // true — which would put the split sentence, naming a month the page cannot
  // print, in front of a reader whose page is missing half its figures.
  assert.equal(monthsSplit({ headlineMonth: "", basketMonth: "2026-06" }), false);
  assert.equal(monthsSplit({ headlineMonth: "2026-07", basketMonth: "" }), false);
  assert.equal(monthsSplit({ headlineMonth: "", basketMonth: "" }), false);
});

test("the two surfaces that explain the gap agree about which months they have", () => {
  // The pages print the same pair of published months and draw the same
  // conclusion from them, so the comparison lives in one function. Two copies
  // of `a !== b` is how one of them ends up saying "both are for the same
  // latest month" during a flash while the other names two.
  const head = read("hicp_headline");
  const cats = read("hicp_categories");
  if (!head || !cats) return;
  const live = monthsSplit({
    headlineMonth: String(head.ref_period ?? ""),
    basketMonth: String(cats.categories?.[0]?.ref_period ?? ""),
  });
  assert.equal(
    live,
    head.ref_period !== cats.categories[0].ref_period,
    "monthsSplit disagrees with the published payloads about whether the " +
      "headline and the divisions describe one month"
  );
});

// ---------------------------------------------------------------------------
// Savings — always the official since-2020 cumulative
// ---------------------------------------------------------------------------

/**
 * Two groups that come to +50% since 2020 under an all-items index at +43%,
 * and a twelve-month rate that is neither. How far apart Eurostat's index and
 * our own sum of the groups stand is the weights' doing and changes every
 * January, so what tells the two apart is a pair that cannot meet.
 */
const APART = {
  head: {
    headline_rate_pct: 6,
    index_by_year: { 2020: 100 },
    latest_index: { time: "2026-11", value: 143 },
  },
  cats: [
    { weight_pct: 60, index_by_year: { 2020: 100 }, latest_index: { value: 170 } },
    { weight_pct: 40, index_by_year: { 2020: 50 }, latest_index: { value: 60 } },
  ].map((c) => ({ ...c, annual_rate_pct: 4, ref_period: "2026-11" })),
};

test("savingsSince2020 deflates by EUROSTAT'S OWN all-items index", () => {
  // The card's copy names the end of 2020 in fixed words. Passing
  // the user's own basket rate would answer a different question in the same
  // sentence — so there is no argument to pass it through.
  //
  // And the cumulative is Eurostat's published all-items index, never our
  // reconstruction of one from the divisions: under the word "official" that
  // is a false label, on a number that has been two points out.
  const told = savingsSince2020(10000, APART.head, APART.cats);
  assert.equal(told.basis, "all_items");
  assert.ok(near(told.cumulativePct, 43, 1e-9), `${told.cumulativePct}`);
  assert.ok(near(told.valueToday, 10000 / 1.43, 1e-9));

  const head = read("hicp_headline");
  const cats = read("hicp_categories")?.categories;
  if (!head || !cats) return;
  const r = savingsSince2020(10000, head, cats);
  assert.equal(r.basis, "all_items", "did not use the published all-items index");

  const expected = 100 * (head.latest_index.value / head.index_by_year["2020"] - 1);
  assert.ok(near(r.cumulativePct, expected, 1e-9), `${r.cumulativePct} vs ${expected}`);
  assert.ok(near(r.valueToday, 10000 / (1 + r.cumulativePct / 100), 1e-9));
  assert.ok(near(r.eaten, 10000 - r.valueToday, 1e-9));
});

test("savingsSince2020 falls back to the divisions, and SAYS it did", () => {
  // The fallback is a legitimate number but a different one. If it inherited
  // the "Eurostat's own index" sentence, a degraded payload would reintroduce
  // exactly the mislabelling this function was changed to remove — so `basis`
  // has to change with it, and the drawer copy keys off `basis`.
  const live = read("hicp_categories")?.categories;
  // Each group's own index from 2020 to its latest month, at its weight.
  const sumOf = (cats) =>
    cats.reduce(
      (sum, c) => sum + c.weight_pct * (c.latest_index.value / c.index_by_year["2020"] - 1),
      0
    ) /
    (cats.reduce((sum, c) => sum + c.weight_pct, 0) / 100);
  assert.ok(near(sumOf(APART.cats), 50, 1e-9));
  for (const head of [
    null,
    undefined,
    {},
    { index_by_year: {} },
    { latest_index: {} },
    { index_by_year: { 2020: 0 }, latest_index: { value: 140 } },
  ]) {
    for (const cats of [APART.cats, ...(live ? [live] : [])]) {
      const r = savingsSince2020(10000, head, cats);
      assert.equal(r.basis, "average_basket", `bad basis for ${JSON.stringify(head)}`);
      assert.ok(near(r.cumulativePct, sumOf(cats), 1e-9), `${r.cumulativePct}`);
    }
  }
});

test("savingsSince2020 eats nothing with no payloads or no cash", () => {
  assert.equal(savingsSince2020(10000, null, []).eaten, 0);
  assert.equal(savingsSince2020(10000, null, []).basis, "none");
  assert.equal(savingsSince2020(10000, null, null).valueToday, 10000);
  assert.equal(savingsSince2020(0, null, []).eaten, 0);
});

// ---------------------------------------------------------------------------
// The average basket, and what a reader's is told against it
// ---------------------------------------------------------------------------

test("the average basket's figure is Eurostat's own, over every window on offer", () => {
  // The same months on `/inflacia/` and in the strip are Eurostat's all-items
  // index. The thirteen groups at this year's weights read two points higher
  // since 2020, and two answers to one question is a reader's reason to leave.
  const head = read("hicp_headline");
  const cats = read("hicp_categories")?.categories;
  if (!head || !cats) return;
  const flash = head.ref_period !== cats[0].ref_period;
  const y1 = averageRate({ headline: head, categories: cats, anchor: "y1" });
  assert.equal(y1.pct, flash ? officialInflation(cats, "y1") : head.headline_rate_pct);
  assert.equal(y1.url, flash ? "" : head.api_url);
  for (const anchor of [EURO_BASE_YEAR, ...anchorYears(cats)]) {
    const since = averageRate({ headline: head, categories: cats, anchor });
    const expected = 100 * (head.latest_index.value / head.index_by_year[anchor] - 1);
    assert.ok(near(since.pct, expected, 1e-9), `since ${anchor}: ${since.pct} vs ${expected}`);
    assert.equal(since.url, head.api_url_index);
  }
});

test("the average basket falls back to its groups where Eurostat's figure is another month's", () => {
  const cats = [
    {
      weight_pct: 100,
      annual_rate_pct: 4,
      ref_period: "2026-11",
      index_by_year: { 2020: 100 },
      latest_index: { time: "2026-11", value: 125 },
    },
  ];
  const head = (over = {}) => ({
    headline_rate_pct: 6,
    ref_period: "2026-11",
    api_url: "https://example.test/rate",
    api_url_index: "https://example.test/index",
    index_by_year: { 2020: 100 },
    latest_index: { time: "2026-11", value: 150 },
    ...over,
  });
  const at = (anchor, headline) => averageRate({ headline, categories: cats, anchor });

  assert.deepEqual(at("y1", head()), { pct: 6, url: "https://example.test/rate" });
  assert.deepEqual(at(2020, head()), { pct: 50, url: "https://example.test/index" });
  // The flash: a rate a month ahead, over an index that is not. A link that
  // returned another month's digits would be worse than none.
  assert.deepEqual(at("y1", head({ ref_period: "2026-12" })), { pct: 4, url: "" });
  assert.deepEqual(at(2020, head({ ref_period: "2026-12" })).pct, 50);
  for (const h of [
    null,
    head({ latest_index: { time: "2026-10", value: 149 } }),
    head({ index_by_year: {} }),
  ]) {
    assert.deepEqual(at(2020, h), { pct: 25, url: "" });
  }
  assert.deepEqual(averageRate({ headline: head(), categories: [], anchor: "y1" }), {
    pct: 0,
    url: "",
  });
});

test("the verdict judges the basket, and never against the two figures it stands over", () => {
  const say = (mine, average, alike = average) => basketVerdict({ mine, average, alike });
  assert.equal(say(7, 6, 5.8), "dearer");
  assert.equal(say(4.2, 6, 5.8), "cheaper");
  assert.equal(say(6.1, 6, 5.8), "close");
  assert.equal(say(5.4, 6, 5.8), "close", "0.4 points either way is nothing a reader can feel");
  // Since 2020 Eurostat's re-weighted index sits two points over the same
  // basket priced one way, and that is no reader's doing.
  assert.equal(say(41.3, 43, 41.2), "close");
  assert.equal(say(42.5, 43, 38), "close", "«повече» over a figure that is lower");
  assert.equal(say(6.01, 6.02, 5.2), "close", "«повече» over two equal figures");
  assert.equal(say(46, 43, 41.2), "dearer");
});

// ---------------------------------------------------------------------------
// THE RANKED LIST — the column has to add up to what the sentence claims
// ---------------------------------------------------------------------------

test("the ranked column reaches the sum over it for any pay and rent, folded or not", () => {
  // The heading says «€ на месец» under «≈ 63 € повече на месец», and somebody
  // will add the column up, in the whole euros it prints. The average basket's
  // rows are the harder case: their headline is Eurostat's and not their own sum.
  const cats = read("hicp_categories")?.categories;
  const head = read("hicp_headline");
  if (!cats || !head) return;
  const amounts = cats.map((c) => c.weight_pct);
  const mine = amounts.map((w, i) => (i % 2 ? w * 2 : w / 2));
  const households = [600, 1000, 1400, 1800, 2350, 5850].flatMap((pay) =>
    [0, 300, 450, 600].map((rent) => [pay, rent])
  );
  for (const anchor of ["y1", EURO_BASE_YEAR, ...anchorYears(cats)]) {
    for (const [basket, total] of [
      [amounts, averageRate({ headline: head, categories: cats, anchor }).pct],
      [mine, personalInflation(mine, cats, [], anchor)],
    ]) {
      for (const [pay, rent] of households) {
        const spendable = pay - rent;
        const ranked = contributions({
          divisions: cats,
          amounts: basket,
          anchor,
          spendable,
          total,
        });
        const extra = extraPerMonth(pay, total);
        const over = { extra, rentExtra: extraPerMonth(rent, total) };
        for (const limit of [undefined, cats.length]) {
          const { shown, count, rest, rentEur } = rankedSplit(ranked, limit, over);
          const column = shown.reduce((s, r) => s + r.eur, 0) + rest.eur + rentEur;
          const where = `${anchor}, ${pay} € and a rent of ${rent} €`;
          assert.equal(column, Math.round(extra), `${where}: the rows add up to ${column}`);
          assert.equal(shown.length, limit ?? RANK_ROWS_SHOWN);
          assert.equal(count, shown.length + rest.n);
          // Whole euros of the row's own figure, never a euro away from it.
          for (const r of shown) assert.ok(Math.abs(r.eur - r.eurPerMonth) < 1, where);
          for (const r of shown) assert.equal(r.now - r.was, r.eur, where);
          const eurs = shown.map((r) => r.eur);
          assert.deepEqual(
            eurs,
            eurs.toSorted((a, b) => b - a),
            `${where}: out of order`
          );
        }
      }
    }
  }
});

test("rankedSplit never folds one group alone, and draws no group nobody buys", () => {
  const rows = (n) => Array.from({ length: n }, (_, i) => ({ share: 0.1, eurPerMonth: n - i }));
  assert.equal(rankedSplit(rows(4), 3).shown.length, 4, "«останалите 1 групи»");
  assert.equal(rankedSplit(rows(4), 3).rest.n, 0);
  assert.equal(rankedSplit(rows(5), 3).shown.length, 3);
  assert.deepEqual(rankedSplit(rows(5), 3).rest, { n: 2, eur: 3 });
  assert.equal(rankedSplit(rows(2), 3).shown.length, 2);
  const unspent = [...rows(2), { share: 0, eurPerMonth: 0 }];
  assert.equal(rankedSplit(unspent, 5).count, 2);
  for (const input of [[], null, undefined]) {
    assert.deepEqual(rankedSplit(input), {
      ...{ shown: [], count: 0, rentEur: 0 },
      rest: { n: 0, eur: 0 },
    });
  }
});

// --- the 30% line ----------------------------------------------------------

test("the side of the line is the side the printed share is on, and never the lenient one", () => {
  // A row prints the share to the whole percent and states a side beside it.
  // Judged on the unrounded share, 30.04% prints «30%» next to «над границата»
  // and 29.6% prints «30%» next to «под». Every share from 0 to 120% in
  // hundredths: the figure as the row formats it has to sit on the stated side,
  // and no share over the line may read as under it.
  for (let c = 0; c <= 12000; c++) {
    const pct = c / 100;
    const v = rentVerdict(pct);
    assert.equal(number(v.shown, 0, "bg"), number(pct, 0, "bg"), `${pct}% is shown as ${v.shown}`);
    const printed = Number(number(pct, 0, "en").replace(/,/g, ""));
    const side = printed > 30 ? "over" : printed < 30 ? "under" : "at";
    assert.equal(v.side, side, `${pct}% prints «${printed}%» and reads «${v.side}»`);
    if (pct > 30) assert.notEqual(v.side, "under", `${pct}% is over the line and reads under it`);
  }
  // Ties go to the strict side: a share printed as the line is `at`, which no
  // row reads as within.
  assert.deepEqual(rentVerdict(30.04), { shown: 30, side: "at" });
  assert.deepEqual(rentVerdict(29.6), { shown: 30, side: "at" });
  assert.equal(rentVerdict(29.49).side, "under");
  assert.equal(rentVerdict(30.5).side, "over");
  assert.equal(lineVerdict(50.2, 50).side, "at", "the line is the caller's, not a constant");
  assert.deepEqual(lineVerdict(NaN, 30), { shown: 0, side: "under" });
});

// --- the plain answer ------------------------------------------------------

test("pocketVerdictState keeps «точно» to a figure printed as 0,0%", () => {
  // The ±1 pp dead zone has three insides, and one verdict over all three
  // prints «точно на нула» beside a figure reading «−0,3%». Two surfaces read
  // these states now — the pocket row and the answer block — so a threshold
  // that moves here moves in both, which is the whole reason it is one
  // function.
  assert.equal(pocketVerdictState(6, 2), "ahead");
  assert.equal(pocketVerdictState(2, -2), "behind");
  assert.equal(pocketVerdictState(5, 0), "level");
  // The page asks for «поне 6,0%», and somebody who then types 6,0 has met it.
  assert.equal(pocketVerdictState(6, -0.02), "level");
  assert.equal(pocketVerdictState(6, 0.04), "level");
  assert.equal(pocketVerdictState(6, -0.06), "nearDn");
  assert.equal(pocketVerdictState(5, 0.4), "nearUp");
  assert.equal(pocketVerdictState(5, -0.4), "nearDn");
  // The boundaries belong to the decided verdicts, not to the dead zone.
  assert.equal(pocketVerdictState(6, 1), "ahead");
  assert.equal(pocketVerdictState(4, -1), "behind");
});

test("pocketVerdictState reads a pay cut and a frozen wage as their own states", () => {
  // «Увеличението е изядено» is the wrong sentence for someone who never got
  // one, and for someone whose pay fell there was no raise to eat. Both are
  // reachable: the field takes any number.
  assert.equal(pocketVerdictState(0, -5), "none");
  assert.equal(pocketVerdictState(-3, -8), "cut");
  // …and a cut is a cut even where prices fell faster than the pay did.
  assert.equal(pocketVerdictState(-3, 2), "cut");
  for (const [raise, pocket] of [
    [NaN, NaN],
    [NaN, 3],
    [3, NaN],
  ]) {
    assert.equal(pocketVerdictState(raise, pocket), "unsaid");
  }
});

test("costLine gives falling prices their own direction, and the words the sign", () => {
  // A basket weighted onto falling groups makes `extra` negative, and a rise
  // sentence over it printed «≈ −12 € повече всеки месец». The amount leaves
  // unsigned, so no sentence can print a minus beside a direction word.
  assert.deepEqual(costLine({ ratePct: 4.2, extraEur: 71.4 }), { dir: "up", eur: 71.4 });
  assert.deepEqual(costLine({ ratePct: -0.8, extraEur: -12.3 }), { dir: "down", eur: 12.3 });
  // Flat where the rate prints as 0,0% and where the euro rounds to nothing:
  // «≈ 0 € повече» names a direction the page shows no figure for.
  assert.equal(costLine({ ratePct: 0.04, extraEur: 0.7 }).dir, "flat");
  assert.equal(costLine({ ratePct: 0.2, extraEur: 0.4 }).dir, "flat");
  assert.equal(costLine({ ratePct: -0.2, extraEur: -0.49 }).dir, "flat");
  assert.equal(costLine({ ratePct: NaN, extraEur: 10 }), null);
  assert.equal(costLine({ ratePct: 3, extraEur: NaN }), null);
});

test("the gap to the official rate is explained only where two digits differ", () => {
  // The link «защо не е колкото официалната» sits under two printed figures.
  // Over 6,0% and 6,0% it promises an answer to a question nobody can ask.
  assert.equal(ratesPrintApart(5.97, 6.04), false);
  assert.equal(ratesPrintApart(5.94, 5.96), true);
  assert.equal(ratesPrintApart(6, 6.1), true);
});
