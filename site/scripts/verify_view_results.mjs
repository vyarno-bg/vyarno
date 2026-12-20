#!/usr/bin/env node
/**
 * What the results card claims about a reader's own year.
 *
 * The headline is Eurostat's all-items figure verbatim and never Σ(w·r) over
 * the divisions — the two differ by the chain link, and a card that derives it
 * prints a rate no publisher stands behind. Savings are deflated by Eurostat's
 * own index rather than by the reader's basket, so «what your cash lost» stays
 * a fact about the currency. The ranked column has to add up to what the
 * sentence above it claims, folded tail included. And the plain answer's
 * verdict has to be the same verdict the row beside it took: one state over a
 * ±1pp dead zone prints «точно на нула» beside a figure reading «−0,3%».
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  averageBasketSince,
  headlineIsFlash,
  headlineRate,
  monthsSplit,
  savingsSince2020,
  rankedSplit,
  pocketVerdictState,
  costLine,
  answerLine,
  lineVerdict,
  rentVerdict,
  RANK_ROWS_SHOWN,
} from "../src/lib/view/results.js";
import { contributions, officialInflation, personalInflationDetailed } from "../src/lib/mirror.js";
import { allItemsIndexQuery, EURO_BASE_YEAR } from "../src/lib/view/basket.js";
import { number } from "../src/lib/format.js";
import { published } from "./published-payload.mjs";
import { near } from "./near.mjs";

const read = published;

// ---------------------------------------------------------------------------
// The headline — verbatim, never derived
// ---------------------------------------------------------------------------

test("headlineRate returns Eurostat's all-items figure verbatim", () => {
  assert.equal(headlineRate({ headline_rate_pct: 5.2 }), 5.2);
  assert.equal(headlineRate(null), 0);
  assert.equal(headlineRate({}), 0);
  assert.equal(headlineRate({ headline_rate_pct: null }), 0);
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

test("savingsSince2020 deflates by EUROSTAT'S OWN all-items index", () => {
  // The card's copy says "от 2020 г." / "since 2020" in fixed words. Passing
  // the user's own basket rate would answer a different question in the same
  // sentence — so there is no argument to pass it through.
  //
  // And the cumulative is Eurostat's published all-items index, never our
  // reconstruction of one from the divisions. The two sit ~1.9 pp apart over
  // this span, so showing the reconstruction under the word "official" is a
  // false label on a number that is nearly two points out.
  const head = read("hicp_headline");
  const cats = read("hicp_categories")?.categories;
  if (!head || !cats) return;
  const r = savingsSince2020(10000, head, cats);
  assert.equal(r.basis, "all_items", "did not use the published all-items index");

  const expected = 100 * (head.latest_index.value / head.index_by_year["2020"] - 1);
  assert.ok(near(r.cumulativePct, expected, 1e-9), `${r.cumulativePct} vs ${expected}`);
  assert.ok(near(r.valueToday, 10000 / (1 + r.cumulativePct / 100), 1e-9));
  assert.ok(near(r.eaten, 10000 - r.valueToday, 1e-9));

  // A user's own basket rate is single-digit; the since-2020 cumulative is
  // ~40%. If the two were ever swapped, `eaten` would be off by ~7x.
  assert.ok(r.eaten > 2500, `eaten ${r.eaten} looks like a 12-month rate, not since-2020`);

  // And it must be MEASURABLY the official figure, not the reconstruction.
  // Both are in the 30-60% band, so a band check cannot tell them apart —
  // this is the assertion that can.
  const reconstruction = savingsSince2020(10000, null, cats).cumulativePct;
  assert.ok(
    Math.abs(reconstruction - r.cumulativePct) > 1,
    `the all-items index (${r.cumulativePct}) and the divisions reconstruction ` +
      `(${reconstruction}) are within 1 pp — this test can no longer tell which ` +
      `one the card is showing`
  );
});

test("savingsSince2020 falls back to the divisions, and SAYS it did", () => {
  // The fallback is a legitimate number but a different one. If it inherited
  // the "Eurostat's own index" sentence, a degraded payload would reintroduce
  // exactly the mislabelling this function was changed to remove — so `basis`
  // has to change with it, and the drawer copy keys off `basis`.
  const cats = read("hicp_categories")?.categories;
  if (!cats) return;
  for (const head of [
    null,
    undefined,
    {},
    { index_by_year: {} },
    { latest_index: {} },
    { index_by_year: { 2020: 0 }, latest_index: { value: 140 } },
  ]) {
    const r = savingsSince2020(10000, head, cats);
    assert.equal(r.basis, "average_basket", `bad basis for ${JSON.stringify(head)}`);
    assert.ok(r.cumulativePct > 30 && r.cumulativePct < 60, r.cumulativePct);
  }
});

test("savingsSince2020 eats nothing with no payloads or no cash", () => {
  assert.equal(savingsSince2020(10000, null, []).eaten, 0);
  assert.equal(savingsSince2020(10000, null, []).basis, "none");
  assert.equal(savingsSince2020(10000, null, null).valueToday, 10000);
  assert.equal(savingsSince2020(0, null, []).eaten, 0);
});

// ---------------------------------------------------------------------------
// The average basket at a since-anchor, and Eurostat's figure for its window
// ---------------------------------------------------------------------------

test("a since-anchor's average basket is named by its weights, beside Eurostat's own", () => {
  // Σ(w·r) carries this year's weights back over every year of the window, so
  // since 2020 it prints 45% where Eurostat's index prints 43%, under a label
  // a reader takes for the country's figure. Two facts fix that: which basket
  // it is, and the all-items change over the same months, off the headline.
  const head = read("hicp_headline");
  const cats = read("hicp_categories")?.categories;
  if (!head || !cats) return;
  const latestYear = Number(cats[0].latest_index.time.slice(0, 4));

  const since2020 = averageBasketSince({ headline: head, categories: cats, anchor: 2020 });
  assert.equal(since2020.reweighted, true, "a window across five Januaries reads as one weighting");
  const expected = 100 * (head.latest_index.value / head.index_by_year["2020"] - 1);
  assert.ok(
    near(since2020.allItems.pct, expected, 1e-9),
    `${since2020.allItems.pct} vs ${expected}`
  );
  assert.equal(since2020.allItems.url, allItemsIndexQuery(cats));
  assert.ok(
    Math.abs(officialInflation(cats, 2020) - since2020.allItems.pct) > 1,
    "the all-items figure is within a point of the basket sum: this cannot tell which it printed"
  );

  // From the December this year's weights are chained to, the chain identity
  // makes the two one calculation, which is what the copy there says.
  const euro = averageBasketSince({ headline: head, categories: cats, anchor: EURO_BASE_YEAR });
  assert.equal(euro.reweighted, EURO_BASE_YEAR < latestYear - 1);
  if (!euro.reweighted) {
    const gap = officialInflation(cats, EURO_BASE_YEAR) - euro.allItems.pct;
    assert.ok(Math.abs(gap) < 0.05, `one weighting, yet the two are ${gap} pp apart`);
  }
  assert.equal(averageBasketSince({ headline: head, categories: cats, anchor: "y1" }), null);
});

test("Eurostat's figure for the window is left out where its link would not return it", () => {
  const row = (over = {}) => ({
    index_base_year: 2015,
    latest_index: { time: "2026-11", value: 150 },
    api_url_index: "https://example.test/x?geo=BG&coicop18=CP01&unit=I15",
    ...over,
  });
  const head = (over = {}) => ({
    index_base_year: 2015,
    index_by_year: { 2020: 100, 2024: 140, 2025: 145 },
    latest_index: { time: "2026-11", value: 150 },
    ...over,
  });
  const at = (anchor, h = head(), cats = [row()]) =>
    averageBasketSince({ headline: h, categories: cats, anchor });

  assert.deepEqual(at(2020).allItems, {
    pct: 50,
    url: "https://example.test/x?geo=BG&coicop18=TOTAL&unit=I15",
  });
  assert.equal(at(2024).reweighted, true, "a window across January 2025 reads as one weighting");
  assert.equal(at(2025).reweighted, false, "the window from the weights' own December");
  for (const [why, h, cats] of [
    ["the headline is a month behind", head({ latest_index: { time: "2026-10", value: 149 } })],
    ["the headline is on another base", head({ index_base_year: 2025 })],
    ["the headline has no such December", head({ index_by_year: {} })],
    ["no headline at all", null],
    ["no row carries an index extract", head(), [row({ api_url_index: undefined })]],
  ]) {
    const r = at(2020, h, cats);
    assert.equal(r.allItems, null, why);
    assert.equal(r.reweighted, true, `${why}: the basket's name does not depend on the headline`);
  }
});

// ---------------------------------------------------------------------------
// THE RANKED LIST — the column has to add up to what the sentence claims
// ---------------------------------------------------------------------------

test("rankedSplit keeps Σ(shown) + rest === π exactly", () => {
  // `contributions` is an exact decomposition of the user's inflation, and
  // COPY.rankLead tells the reader so. The list is capped at eight rows, so
  // without the remainder the visible column stops short — which is what it
  // did: 5.1 points on screen under a sentence promising 5.4.
  const cats = read("hicp_categories")?.categories;
  if (!cats) return;
  const amounts = cats.map((c) => c.weight_pct);
  const ranked = contributions({
    divisions: cats,
    amounts,
    splits: [],
    anchor: "y1",
    spendable: 900,
  });
  const pi = personalInflationDetailed(amounts, cats, [], "y1", 0);
  const { shown, restN, restPp } = rankedSplit(ranked);

  const drawn = shown.reduce((s, r) => s + r.contributionPp, 0);
  assert.ok(
    near(drawn + restPp, pi, 1e-9),
    `shown ${drawn} + rest ${restPp} = ${drawn + restPp}, but the sentence says ${pi}`
  );
  // The bug this replaces: enough divisions score that rows really are folded.
  assert.ok(restN > 0, "the default BG basket must exercise the remainder path");
  assert.ok(shown.length <= RANK_ROWS_SHOWN);
});

test("rankedSplit folds sub-threshold rows into the remainder, never off the page", () => {
  // A row too small to draw still carries points. Computing the remainder
  // from the *drawable* rows instead of all of them re-opens the same hole
  // one decimal further down.
  const rows = [
    { contributionPp: 3 },
    { contributionPp: 2 },
    { contributionPp: 1 },
    { contributionPp: 0.001 },
    { contributionPp: 0.002 },
  ];
  const { shown, restN, restPp } = rankedSplit(rows, 3);
  assert.equal(shown.length, 3);
  assert.equal(restN, 2);
  assert.ok(near(restPp, 0.003, 1e-12), `sub-threshold points vanished: ${restPp}`);
});

test("rankedSplit is a no-op tail when everything fits", () => {
  const rows = [{ contributionPp: 2 }, { contributionPp: 1 }];
  const { shown, restN, restPp } = rankedSplit(rows, 8);
  assert.equal(shown.length, 2);
  assert.equal(restN, 0);
  assert.ok(near(restPp, 0, 1e-12));
});

test("rankedSplit survives an empty or missing list", () => {
  for (const input of [[], null, undefined]) {
    const { shown, restN, restPp } = rankedSplit(input);
    assert.deepEqual(shown, []);
    assert.equal(restN, 0);
    assert.equal(restPp, 0);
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

test("pocketVerdictState keeps «точно» to the one case that cancels exactly", () => {
  // The ±1 pp dead zone has three insides, and one verdict over all three
  // prints «точно на нула» beside a figure reading «−0,3%». Two surfaces read
  // these states now — the pocket row and the answer block — so a threshold
  // that moves here moves in both, which is the whole reason it is one
  // function.
  assert.equal(pocketVerdictState(6, 2), "ahead");
  assert.equal(pocketVerdictState(2, -2), "behind");
  assert.equal(pocketVerdictState(5, 0), "level");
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

test("costLine gives falling prices their own sentence, and the words the sign", () => {
  // A basket weighted onto falling groups makes `extra` negative, and a rise
  // sentence over it printed «≈ −12 € повече всеки месец». The amount leaves
  // unsigned, so no sentence can print a minus beside a direction word.
  assert.deepEqual(costLine({ anchor: "y1", ratePct: 4.2, extraEur: 71.4 }), {
    key: "y1Up",
    eur: 71.4,
  });
  assert.deepEqual(costLine({ anchor: "y1", ratePct: -0.8, extraEur: -12.3 }), {
    key: "y1Down",
    eur: 12.3,
  });
  // Each window keeps its own name: «от 2025 насам» calls the months since the
  // changeover a year (`anchorKind`).
  assert.equal(costLine({ anchor: 2020, ratePct: 38, extraEur: 520 }).key, "yearUp");
  assert.equal(costLine({ anchor: 2025, ratePct: -0.3, extraEur: -4 }).key, "euroDown");
  // Flat where the rate prints as 0,0% and where the euro rounds to nothing:
  // «≈ 0 € повече» names a direction the page shows no figure for.
  assert.equal(costLine({ anchor: "y1", ratePct: 0.04, extraEur: 0.7 }).key, "y1Flat");
  assert.equal(costLine({ anchor: 2020, ratePct: 0.2, extraEur: 0.4 }).key, "yearFlat");
  assert.equal(costLine({ anchor: 2025, ratePct: -0.2, extraEur: -0.49 }).key, "euroFlat");
  assert.equal(costLine({ anchor: "y1", ratePct: NaN, extraEur: 10 }), null);
  assert.equal(costLine({ anchor: "y1", ratePct: 3, extraEur: NaN }), null);
});

test("the plain answer ranks nobody who has not typed a salary", () => {
  // The ladder is a claim about the READER, in the second person. A visitor on
  // €2,400 told on arrival that they out-earn a third of Sofia has been told
  // something false about themselves before typing a character, and no caveat
  // rescues it — the rule `PercentileRow` keeps in its corner. The answer block
  // sits a screen ABOVE that row, so it has to keep the same rule or the defect
  // simply moves up the page.
  const ranks = [{ ahead: 34 }];
  const untouched = answerLine({ salaryAnswered: false, ranks, ranked: [] });
  assert.equal(untouched.stand.state, "unsaid");
  assert.equal(untouched.stand.low, 0);

  const answered = answerLine({ salaryAnswered: true, ranks, ranked: [] });
  assert.equal(answered.stand.state, "one");
  assert.equal(answered.stand.low, 34);
});

test("the plain answer has no standing to state without a ladder", () => {
  // No ladder means no ranks, which is also what an untyped salary looks like.
  // Told apart here, because the two want opposite things from the reader:
  // one is answered by typing a salary and the other by nothing they can do.
  const gone = answerLine({ salaryAnswered: true, ranks: [], ladderLoaded: false, ranked: [] });
  assert.equal(gone.stand.state, "absent");
  const idle = answerLine({ salaryAnswered: false, ranks: [], ladderLoaded: false, ranked: [] });
  assert.equal(idle.stand.state, "absent");
  const unanswered = answerLine({ salaryAnswered: true, ranks: [], ranked: [] });
  assert.equal(unanswered.stand.state, "unsaid");
});

test("the plain answer states a household's position as a range", () => {
  // The rungs are individual full-time earnings, so there is no single
  // position for a household to occupy and no non-arbitrary way to pick one
  // earner to speak for it. «Пред 34-62%» is true about where these people
  // sit; any single figure in that sentence is not.
  const many = answerLine({
    salaryAnswered: true,
    ranks: [{ ahead: 62 }, { ahead: 34 }, { ahead: 51 }],
    ranked: [],
  });
  assert.equal(many.stand.state, "many");
  assert.equal(many.stand.low, 34);
  assert.equal(many.stand.high, 62);
});

test("the plain answer says «in the bottom» for a pay on the lowest rung", () => {
  // A pay on the floored rung has a bound, not a position
  // (`mirror.js#ladderPosition`), and «пред 10%» over it claims a lead over
  // the people paid the same. Each sentence has its own state.
  const floor = { ahead: 10, bottom: true };
  const state = (ranks) => answerLine({ salaryAnswered: true, ranks, ranked: [] }).stand;
  assert.equal(state([floor]).state, "oneBottom");
  assert.equal(state([floor, floor]).state, "manyBottom");
  const from = state([{ ahead: 41, bottom: false }, floor]);
  assert.deepEqual([from.state, from.low, from.high], ["manyFromBottom", 10, 41]);
  assert.equal(state([{ ahead: 41, bottom: false }]).state, "one");
});

test("the plain answer names movers out of the reader's own basket", () => {
  // A division the reader spends nothing on contributes nothing to their
  // number, so naming it as what is rising fastest describes somebody else's
  // life — and the whole card is about theirs.
  const div = (name) => ({ bg_name: name, en_name: name });
  const ranked = [
    { division: div("not mine"), rate: 40, share: 0 },
    { division: div("transport"), rate: 11, share: 0.2 },
    { division: div("food"), rate: 4, share: 0.3 },
    { division: div("phones"), rate: -5, share: 0.1 },
  ];
  const answer = answerLine({ salaryAnswered: true, ranked });
  assert.equal(answer.mover.up.division.bg_name, "transport");
  assert.equal(answer.mover.up.ratePct, 11);
  assert.equal(answer.mover.down.division.bg_name, "phones");
});

test("the plain answer invents no mover where the basket has none", () => {
  // Both directions are sign-gated. A basket where nothing fell must not be
  // handed its least-bad row as a saving, and one where nothing rose must not
  // be told what rose fastest — «поевтинява: транспорт (+4,0%)» is a false
  // sentence built out of correct arithmetic.
  const div = (name) => ({ bg_name: name, en_name: name });
  const allUp = answerLine({
    ranked: [
      { division: div("food"), rate: 4, share: 0.5 },
      { division: div("rent"), rate: 2, share: 0.5 },
    ],
  });
  assert.ok(allUp.mover.up);
  assert.equal(allUp.mover.down, null);

  const allDown = answerLine({
    ranked: [
      { division: div("phones"), rate: -5, share: 0.5 },
      { division: div("tech"), rate: -7, share: 0.5 },
    ],
  });
  assert.equal(allDown.mover.up, null);
  assert.equal(allDown.mover.down.division.bg_name, "tech");

  const empty = answerLine({});
  assert.equal(empty.mover.up, null);
  assert.equal(empty.mover.down, null);
  assert.equal(empty.stand.state, "unsaid");
  assert.equal(empty.pay.state, "unsaid");
});

test("the plain answer takes its pay verdict from the same states as the row", () => {
  // Two ladders of thresholds a screen apart drift silently: the summary
  // calling a raise ahead while the row below calls it level, over a number
  // neither of them moved. This asserts they are one function rather than two
  // that happen to agree today.
  for (const [raise, pocket] of [
    [6, 2],
    [2, -2],
    [5, 0.4],
    [0, -5],
    [-3, 1],
    [NaN, NaN],
  ]) {
    assert.equal(
      answerLine({ raise, pocket }).pay.state,
      pocketVerdictState(raise, pocket),
      `the answer block decided ${raise}/${pocket} for itself`
    );
  }
});
