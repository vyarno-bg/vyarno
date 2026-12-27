#!/usr/bin/env node
/**
 * The published HICP divisions the basket is built from.
 *
 * Three wrong numbers live here, and each of them survives a correct formula.
 * Rounding the seeded weights to whole percents makes the default basket sum
 * to something other than 100, and the first figure a visitor reads then
 * matches neither Eurostat's rate nor the official-weight basket. A verify
 * link pinned to one category points every row at somebody else's extract, so
 * a reader checking the number is shown a different one. And a sign slip in
 * the fastest-rising card advertises the SLOWEST-rising division as the
 * fastest, which reads as plausible and is exactly backwards.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  officialBasketWeights,
  restoredBasket,
  moveShare,
  RAIL_MAX_PCT,
  verifyUrl,
  basketByRise,
  basketSumQuery,
  basketSharesQuery,
  fastestRisingDivision,
  heaviestDivision,
  divisionRateState,
  anchorYears,
  atMonth,
  FIRST_ANCHOR_YEAR,
  anchorKind,
  euroWindow,
  shortWindows,
  EURO_BASE_YEAR,
} from "../src/lib/view/basket.js";
import { officialInflation, rateFor } from "../src/lib/mirror.js";
import { published } from "./published-payload.mjs";
import { near } from "./near.mjs";

const read = published;

// ---------------------------------------------------------------------------
// The basket the sliders start from
// ---------------------------------------------------------------------------

test("officialBasketWeights seeds the sliders with the EXACT published weights", () => {
  // Rounding each division to a whole percent made the default basket sum to
  // 97, so the first number a visitor read (5.30%) matched neither Eurostat's
  // all-items rate (5.20%) nor the official-weight basket (5.36%) — a third
  // figure from nowhere. The seed must be exact.
  const cats = read("hicp_categories")?.categories;
  if (!cats) return;
  const w = officialBasketWeights(cats);
  assert.deepEqual(
    w,
    cats.map((c) => c.weight_pct)
  );
  assert.ok(
    Math.abs(w.reduce((s, x) => s + x, 0) - 100) < 0.05,
    `default basket sums to ${w.reduce((s, x) => s + x, 0)}, not ~100`
  );
  // Seeded this way, the default view IS the average basket: the big number
  // and the comparison bar must agree to the last decimal on first paint.
  const seeded =
    cats.reduce((s, c, i) => s + w[i] * c.annual_rate_pct, 0) / w.reduce((s, x) => s + x, 0);
  assert.ok(
    near(seeded, officialInflation(cats, "y1"), 1e-9),
    `default π ${seeded} !== official basket ${officialInflation(cats, "y1")}`
  );
});

test("officialBasketWeights degrades to an empty basket, not a crash", () => {
  assert.deepEqual(officialBasketWeights(null), []);
  assert.deepEqual(officialBasketWeights([]), []);
});

test("a remembered official basket comes back as today's published one", () => {
  // Saved verbatim, an «средно за България» chip over last year's weights
  // goes on after Eurostat's annual reweighting, and the headline calls a
  // basket nobody publishes any more the official one. A basket the reader
  // shaped stays theirs, to the cent.
  const cats = read("hicp_categories").categories;
  const live = officialBasketWeights(cats);
  const stale = live.map((_, i) => (i === 0 ? 40 : 60 / (live.length - 1)));
  const nulls = live.map(() => null);
  const saved = { weights: stale, splits: nulls, activePreset: "official", spendMode: "pct" };

  assert.deepEqual(restoredBasket(saved, cats), { weights: live, splits: nulls });

  // In € the reader's total is theirs and only the split follows the weights.
  const euros = live.map(() => 100);
  const back = restoredBasket({ ...saved, weights: euros, spendMode: "eur" }, cats).weights;
  const total = euros.length * 100;
  live.forEach((w, i) => assert.ok(Math.abs(back[i] - (total * w) / 100) <= 1, `${i}: ${back}`));
  const placed = back.reduce((s, x) => s + x, 0);
  assert.equal(placed, total, "a returning reader is told they left money out, or overspend");

  const split = cats[0].groups?.map(() => 1) ?? null;
  const own = { ...saved, activePreset: null, splits: [split, ...nulls.slice(1)] };
  assert.deepEqual(restoredBasket(own, cats), { weights: stale, splits: own.splits });
});

// ---------------------------------------------------------------------------
// Provenance links
// ---------------------------------------------------------------------------

const ROW = {
  cp_code: "CP07",
  api_url: "https://ec.europa.eu/…/prc_hicp_minr?geo=BG&coicop18=CP07&unit=RCH_A&lastTimePeriod=12",
  api_url_index:
    "https://ec.europa.eu/…/prc_hicp_minr?geo=BG&coicop18=CP07&unit=I15&sinceTimePeriod=2020-01",
};

test("verifyUrl points at the extract that CONTAINS the number beside it", () => {
  // At "last 12 months" the figure on screen is the published RCH_A rate; at a
  // year anchor it is derived from the I15 index. Linking to the index cube
  // while showing a rate means the number cannot be found.
  assert.match(verifyUrl(ROW, "y1"), /unit=RCH_A/);
  assert.match(verifyUrl(ROW, 2020), /unit=I15/);
  assert.match(verifyUrl(ROW, "2024"), /unit=I15/);
});

test("beside one figure the extract is asked for that month alone", () => {
  assert.equal(
    atMonth("https://x/?geo=BG&sinceTimePeriod=2020-01", "2026-11"),
    "https://x/?geo=BG&time=2026-11"
  );
  assert.equal(
    atMonth("https://x/?lastTimePeriod=12&geo=BG", "2026-11"),
    "https://x/?time=2026-11&geo=BG"
  );
  assert.equal(atMonth("https://x/?lastTimePeriod=12", null), "https://x/?lastTimePeriod=12");
});

test("verifyUrl describes the row it was handed, never a fixed category", () => {
  const cats = read("hicp_categories")?.categories;
  if (!cats) return;
  for (const c of cats) {
    assert.ok(
      verifyUrl(c, "y1").includes(`coicop18=${c.cp_code}`),
      `${c.cp_code}: rate link points elsewhere`
    );
    assert.ok(
      verifyUrl(c, 2020).includes(`coicop18=${c.cp_code}`),
      `${c.cp_code}: index link points elsewhere`
    );
    for (const g of c.groups) {
      assert.ok(verifyUrl(g, "y1").includes(`coicop18=${g.cp_code}`));
      assert.ok(verifyUrl(g, 2020).includes(`coicop18=${g.cp_code}`));
    }
  }
  // Counted off the payload: a group leaves it and returns with its January
  // weight, and no gate holds how many there are.
  const rows = cats.flatMap((c) => [c, ...c.groups]);
  const all = new Set(rows.flatMap((r) => [verifyUrl(r, "y1"), verifyUrl(r, 2020)]));
  assert.equal(all.size, 2 * rows.length, "every published row must have its own two links");
});

test("verifyUrl falls back to the dataset table rather than an empty href", () => {
  assert.match(verifyUrl({}, "y1"), /^https:\/\//);
  assert.match(verifyUrl(null, 2020), /^https:\/\//);
});

test("basketSumQuery asks for every division the sum was taken over", () => {
  // The figure this link sits under is Σ(w·r) across all of them, and `/how/`
  // prints it beside Eurostat's own all-items rate under a caption saying the
  // sum is ours. A disclosure that cannot be re-run is a licence discharged
  // and a sceptic ignored, and a query missing one division returns a set the
  // page's figure cannot be rebuilt from — which reads exactly like a link
  // that works.
  const cats = read("hicp_categories")?.categories;
  if (!cats) return;
  const url = basketSumQuery(cats);
  for (const c of cats) {
    assert.ok(url.includes(`coicop18=${c.cp_code}`), `${c.cp_code} is not in the sum's query`);
  }
  assert.equal(
    (url.match(/coicop18=/g) ?? []).length,
    cats.length,
    "the query names a different number of divisions than the sum was taken over"
  );
  // The rate cube at the rate unit, not the index one: the figure over it is a
  // twelve-month rate, and `unit=I15` returns the index instead — the same
  // wrong-extract failure `verifyUrl` carries its anchor for.
  assert.match(url, /prc_hicp_minr/);
  assert.match(url, /unit=RCH_A/);
  assert.match(url, /geo=BG/);
});

test("basketSumQuery takes the endpoint from the payload, never from this repo", () => {
  // Everything but the division list has to come off the row, so a pipeline
  // that retargets the cube, the geography, the unit or the window moves this
  // link with it. Built from a base written here, the link keeps returning
  // yesterday's shape while the page shows today's figure.
  const url = basketSumQuery([
    { cp_code: "CP01", api_url: "https://example.test/x?geo=XX&coicop18=CP01&unit=Q" },
    { cp_code: "CP02" },
  ]);
  assert.equal(url, "https://example.test/x?geo=XX&coicop18=CP01&unit=Q&coicop18=CP02");
});

test("basketSharesQuery asks the weights' cube for the year the shares are of", () => {
  const url = basketSharesQuery({
    classification: { weights_dataset: "w_cube", weights_ref_year: "2031" },
    categories: [
      {
        cp_code: "CP01",
        api_url: "https://example.test/data/x?geo=XX&coicop18=CP01&unit=Q&lastTimePeriod=12",
      },
      { cp_code: "CP02" },
    ],
  });
  assert.equal(
    url,
    "https://example.test/data/w_cube?geo=XX&coicop18=CP01&coicop18=CP02&time=2031"
  );
  // The rates' cube has no share in it, so half a request is no request.
  assert.equal(basketSharesQuery({ categories: [] }), "");
  assert.equal(basketSharesQuery(null), "");
});

test("basketSumQuery returns nothing rather than a link to nowhere", () => {
  // The caller renders no «провери» at all on an empty string. A fallback URL
  // here would be a link that does not reproduce the figure above it, which is
  // worse than the absence on the one page whose claim is that each one does.
  assert.equal(basketSumQuery([]), "");
  assert.equal(basketSumQuery(null), "");
  assert.equal(basketSumQuery([{ cp_code: "CP01" }]), "");
  assert.equal(basketSumQuery([{ cp_code: "CP01", api_url: "javascript:alert(1)" }]), "");
});

// ---------------------------------------------------------------------------
// Strip cards
// ---------------------------------------------------------------------------

test("fastestRisingDivision picks the HIGHEST rate", () => {
  // Sorting the wrong way advertises the slowest-rising division as the
  // fastest, which reads as entirely plausible and is exactly backwards.
  const cats = [
    { cp_code: "A", annual_rate_pct: 2.3 },
    { cp_code: "B", annual_rate_pct: 11.0 },
    { cp_code: "C", annual_rate_pct: 0.0 },
  ];
  assert.equal(fastestRisingDivision(cats).cp_code, "B");
  assert.equal(fastestRisingDivision([]), null);
  assert.equal(fastestRisingDivision(null), null);
});

test("fastestRisingDivision names the top of the shipped basket, whichever it is", () => {
  const cats = read("hicp_categories")?.categories;
  if (!cats) return;
  const f = fastestRisingDivision(cats);
  // No division is named here. Which one leads is upstream's to set and it
  // changes by tenths - CP13 at 9.5% over transport at 9.4% - so a code pinned
  // here turns a refresh that is only a refresh red, and teaches the next
  // reader that the fix is to edit the expectation until it matches.
  assert.ok(cats.includes(f), "the card must name a division out of the payload");
  assert.ok(
    cats.every((c) => c.annual_rate_pct <= f.annual_rate_pct),
    "no division may out-rise the one we call fastest"
  );
});

test("heaviestDivision picks the LARGEST share, and nothing where there is none", () => {
  const cats = [
    { cp_code: "A", weight_pct: 9.9 },
    { cp_code: "B", weight_pct: 22.3 },
    { cp_code: "C", weight_pct: 14.3 },
  ];
  assert.equal(heaviestDivision(cats).cp_code, "B");
  assert.equal(heaviestDivision([]), null);
  assert.equal(heaviestDivision(null), null);
  const shipped = read("hicp_categories")?.categories;
  if (!shipped) return;
  const top = heaviestDivision(shipped);
  assert.ok(shipped.every((c) => c.weight_pct <= top.weight_pct));
});

test("fastestRisingDivision does not mutate the caller's array", () => {
  const cats = [{ annual_rate_pct: 1 }, { annual_rate_pct: 9 }, { annual_rate_pct: 5 }];
  const before = cats.map((c) => c.annual_rate_pct);
  fastestRisingDivision(cats);
  assert.deepEqual(
    cats.map((c) => c.annual_rate_pct),
    before
  );
});

test("basketByRise puts the biggest rise first and draws a fall the other way", () => {
  const cats = [
    { cp_code: "A", annual_rate_pct: 3, weight_pct: 9.936 },
    { cp_code: "B", annual_rate_pct: -1, weight_pct: 22.323 },
    { cp_code: "C", annual_rate_pct: 9, weight_pct: 1.484 },
    { cp_code: "D", weight_pct: 5 },
  ];
  const { zero, rows } = basketByRise(cats);
  // A group with no rate is left out: at the end of the list it would read as
  // the one that rose least.
  assert.deepEqual(
    rows.map((r) => r.cp_code),
    ["C", "A", "B"]
  );
  assert.deepEqual(
    rows.map((r) => r.ofHundred),
    [1, 10, 22]
  );
  // One scale over the 10 points from -1 to 9, the fall ending where rises start.
  assert.equal(zero, 10);
  assert.deepEqual(
    rows.map((r) => [r.left, r.width]),
    [
      [10, 90],
      [10, 30],
      [0, 10],
    ]
  );
  assert.equal(cats[0].cp_code, "A", "the caller's own list was reordered");
  assert.deepEqual(basketByRise([]), { zero: 0, rows: [] });
  assert.deepEqual(basketByRise(null), { zero: 0, rows: [] });
  // Nothing moved at all: bars of no length, never NaN.
  assert.equal(basketByRise([{ annual_rate_pct: 0, weight_pct: 1 }]).rows[0].width, 0);
});

test("divisionRateState follows the sign, including where every division fell", () => {
  // The failure it exists for: `fastestRisingDivision` returns a MAXIMUM and
  // promises nothing about its sign, so in a broad price fall the card's own
  // comment says the rate is negative while the label calls it a rise.
  assert.equal(divisionRateState(9.4), "up");
  assert.equal(divisionRateState(-3.2), "down");
  assert.equal(divisionRateState(0), "flat");

  // Inverting the whole basket must invert every verdict. A rule over the pair
  // rather than two assertions: a state function that got the sign right in one
  // direction and not the other is the defect, not a typo.
  for (const r of [0.4, 2.5, 9.4, 41]) {
    assert.equal(divisionRateState(r), "up", `+${r} is not a rise`);
    assert.equal(divisionRateState(-r), "down", `-${r} is not a fall`);
  }
});

test("divisionRateState refuses a direction the printed figure does not show", () => {
  // The dead band is the printed precision. Rates draw at one decimal, so
  // ±0,04 renders as «0,0%» and a verb beside it names a direction the reader
  // cannot see — the rule `pocketVerdictState` keeps at ±1 pp.
  for (const r of [0.04, -0.04, 0.0001, -0.0001, 0]) {
    assert.equal(
      divisionRateState(r),
      "flat",
      `${r} pp is inside the band and must not get a verb`
    );
  }
  // And the edges of the band are outside it, so nothing falls between states.
  assert.equal(divisionRateState(0.05), "up");
  assert.equal(divisionRateState(-0.05), "down");
});

test("divisionRateState says nothing where there is no rate", () => {
  // A division with no published rate must not be handed the flat sentence:
  // «цената ѝ не се е променила» is a claim, and absence is not a measurement.
  for (const bad of [null, undefined, NaN, Infinity, -Infinity, "3.1"]) {
    assert.equal(divisionRateState(bad), "unsaid", `${bad} produced a verdict`);
  }
});

// ---------------------------------------------------------------------------
// The anchors the dropdown offers
// ---------------------------------------------------------------------------

/** One published row, at whatever years it is given. */
const withYears = (cp, years, latest = 200) => ({
  cp_code: cp,
  index_by_year: Object.fromEntries(years.map((y) => [String(y), 100 + y - 2000])),
  latest_index: { time: "2026-07", value: latest },
});

test("anchorYears offers only years EVERY published code can answer", () => {
  // Some of the basket starts years after the rest of it, and the detailed mode
  // divides by a GROUP's own index. An anchor offered above a group's first year
  // renders `undefined` as a percentage: no error, no blank, a figure that is
  // simply not a number.
  const years = anchorYears([
    {
      ...withYears("CP01", [2020, 2021, 2022, 2023]),
      groups: [withYears("CP011", [2020, 2021, 2022, 2023])],
    },
    { ...withYears("CP12", [2020, 2021, 2022, 2023]), groups: [withYears("CP122", [2022, 2023])] },
  ]);
  assert.deepEqual(years, [2022], "a year the short group cannot answer reached the dropdown");
});

test("anchorYears starts at the year a basket of today still says something about", () => {
  // Newest first. The newest December is the numerator's own year, and against
  // it the answer is the months since under a label naming a whole year. Before
  // 2020 the question is `/inflacia/`'s, on Eurostat's index and not on what
  // this household buys now.
  const years = anchorYears([{ ...withYears("CP01", [2003, 2019, 2020, 2021, 2022]), groups: [] }]);
  assert.deepEqual(years, [2021, FIRST_ANCHOR_YEAR]);
  assert.equal(FIRST_ANCHOR_YEAR, 2020);
});

test("anchorYears says nothing rather than guessing where there is no payload", () => {
  for (const empty of [null, undefined, [], [{ groups: [] }]]) {
    assert.deepEqual(anchorYears(empty), [], `${JSON.stringify(empty)} produced anchors`);
  }
});

test("the oldest anchor on offer answers for every division AND every group", () => {
  // docs/how-it-works.md §4's failure mode, at the depth it bites hardest: the
  // 12-month view stays correct while a since-a-year number is nonsense, so a
  // green basket page proves nothing about the oldest option in its own
  // dropdown. Gate 5 refuses to PUBLISH a payload with a hole; this reads the
  // artefact the browser actually fetches, through the same `rateFor` the
  // screen does rather than re-deriving the division here.
  const cats = read("hicp_categories")?.categories;
  if (!cats) return;
  const years = anchorYears(cats);
  assert.ok(years.length > 0, "the shipped payload offers no year anchor at all");

  const oldest = years[years.length - 1];
  const rows = cats.flatMap((c) => [c, ...(c.groups ?? [])]);
  assert.ok(rows.length > cats.length, "no groups in the payload — the detailed mode has no rows");

  for (const row of rows) {
    const base = row.index_by_year?.[String(oldest)];
    assert.ok(
      Number.isFinite(base) && base > 0,
      `${row.cp_code} has no usable ${oldest} reading, and ${oldest} is on offer`
    );
    const pct = rateFor(row, oldest);
    assert.ok(Number.isFinite(pct), `${row.cp_code} since ${oldest} is ${pct}`);
    // An index is a positive level, so −100% is the arithmetic floor: prices
    // reaching zero. Anything at or below it means the two readings are not one
    // series. There is deliberately no ceiling — measured on BG's shipped
    // payload the groups run from a fall of four fifths to a rise past double, and a
    // band loose enough to hold them would not catch a rescaled series.
    // What catches that is the base pair in `verify_data_contracts.mjs`.
    assert.ok(pct > -100, `${row.cp_code} since ${oldest} is ${pct}%, at or below a zero price`);
  }
});

// ---------------------------------------------------------------------------
// Since the euro
// ---------------------------------------------------------------------------

// A row at the December before the changeover and one month after it. The
// year is a literal: 1 January 2026 is the fact these tests hold the constant to.
const sinceEuro = (cp, to = "2026-11", extra = {}) => ({
  cp_code: cp,
  index_by_year: { 2024: 100, 2025: 125, ...extra },
  latest_index: { time: to, value: 150 },
});

test("the since-the-euro figure divides by the December before the changeover", () => {
  // The whole feature is one choice of denominator. Read off the neighbouring
  // year it answers +50% for a window the label says began with the euro, and
  // nothing downstream can tell: both are finite, both are a since-year figure.
  assert.equal(anchorKind(EURO_BASE_YEAR), "euro");
  assert.equal(anchorKind(String(EURO_BASE_YEAR)), "euro", "a restored anchor can be a string");
  assert.equal(anchorKind("y1"), "y1");
  assert.equal(anchorKind(2024), "year");
  assert.ok(near(rateFor(sinceEuro("CP01"), EURO_BASE_YEAR), 20, 1e-9));
  assert.equal(euroWindow([{ ...sinceEuro("CP01"), groups: [] }]).from, "2025-12");
});

test("the since-the-euro window ends at the month the payload carries", () => {
  // The end is not written anywhere on this side: eleven months today, twelve
  // after the December release, thirteen the month after. A literal month here
  // keeps its label and goes false in silence on the next refresh.
  for (const to of ["2026-01", "2026-11", "2026-12", "2027-01"]) {
    const cats = [{ ...sinceEuro("CP01", to), groups: [sinceEuro("CP011", to)] }];
    assert.deepEqual(euroWindow(cats), { from: "2025-12", to });
  }
});

test("the since-the-euro window is offered only where every code can answer it", () => {
  // Each row divides its OWN newest index by its OWN December, so one group
  // short of either renders `undefined` as a percentage under a label that
  // names both months. Withheld rather than offered with a hole in it.
  const whole = { ...sinceEuro("CP01"), groups: [sinceEuro("CP011")] };
  assert.ok(euroWindow([whole]), "the fixture every case below breaks is not itself offered");

  const noDecember = { cp_code: "CP122", index_by_year: {}, latest_index: whole.latest_index };
  const cases = {
    "a group with no December reading": [{ ...whole, groups: [noDecember] }],
    "nothing published after that December": [{ ...sinceEuro("CP01", "2025-12"), groups: [] }],
    "a group one month behind its division": [
      { ...whole, groups: [sinceEuro("CP011", "2026-10")] },
    ],
    "a month that is not a month": [{ ...sinceEuro("CP01", "2026"), groups: [] }],
    "no payload": [],
  };
  for (const [what, cats] of Object.entries(cases)) {
    assert.equal(euroWindow(cats), null, `${what} still produced a window`);
  }
  assert.equal(euroWindow(null), null);
});

test("the euro's December is one option, never a year in the list as well", () => {
  // After the December release `2025` stops being the newest year-end, and the
  // year list would start offering it: the same division a second time, under
  // a label calling it a year, two rows below the option that names it.
  const cats = [{ ...sinceEuro("CP01", "2026-12", { 2023: 90, 2026: 150 }), groups: [] }];
  assert.deepEqual(anchorYears(cats), [2024, 2023]);
  assert.ok(euroWindow(cats), "and the window it was left to is not on offer either");
});

test("a year after the euro's December the select lists that window once", () => {
  // Twelve months and since the euro are then the same two months, for the one
  // release. A reader whose device remembers the euro's keeps it, by its name.
  const at = (to, anchor) =>
    shortWindows(euroWindow([{ ...sinceEuro("CP01", to), groups: [] }]), anchor);
  for (const to of ["2026-11", "2027-01"]) {
    for (const anchor of ["y1", EURO_BASE_YEAR]) assert.deepEqual(at(to, anchor), ["y1", "euro"]);
  }
  for (const anchor of ["y1", 2020]) assert.deepEqual(at("2026-12", anchor), ["y1"]);
  assert.deepEqual(at("2026-12", EURO_BASE_YEAR), ["euro"]);
  assert.deepEqual(at("2025-12", "y1"), ["y1"], "a window nothing has been published for");
});

test("the shipped payload answers since the euro for every division and group", () => {
  // The same read `the oldest anchor on offer` makes, at the anchor a reader is
  // likeliest to pick this year: through `rateFor`, over the artefact the
  // browser fetches, so a row without its December is a red test, not a NaN.
  const cats = read("hicp_categories")?.categories;
  if (!cats) return;
  const window = euroWindow(cats);
  assert.ok(window, "the shipped payload cannot answer the since-the-euro window");
  assert.equal(window.to, cats[0].latest_index.time, "the window ends at another month");
  for (const row of cats.flatMap((c) => [c, ...(c.groups ?? [])])) {
    const pct = rateFor(row, EURO_BASE_YEAR);
    assert.ok(Number.isFinite(pct) && pct > -100, `${row.cp_code} since the euro is ${pct}`);
  }
});

// ---------------------------------------------------------------------------
// A share under the thumb
// ---------------------------------------------------------------------------

test("a moved share is the figure beside it, and the thirteen stay a hundred", () => {
  // Thirteen independent rails normalised on the way out print another number
  // than the one dragged to: food at the end of its rail read 37%.
  const cats = read("hicp_categories")?.categories;
  if (!cats) return;
  const official = officialBasketWeights(cats);
  const splits = cats.map(() => null);
  splits[1] = [1, 3];
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  for (const to of [0, 1, 37, RAIL_MAX_PCT]) {
    const next = moveShare({ weights: official, splits, index: 0, to, official });
    assert.equal(next.weights[0], to);
    assert.ok(near(sum(next.weights), 100, 1e-9), `${to}: ${sum(next.weights)}`);
    // The others keep their proportions, and so does the split inside one.
    assert.ok(near(next.weights[2] / next.weights[3], official[2] / official[3], 1e-9));
    assert.ok(near(sum(next.splits[1]), next.weights[1], 1e-9));
    assert.ok(near(next.splits[1][1] / next.splits[1][0], 3, 1e-9));
  }
});

test("a basket that is all one thing can still be shared out again", () => {
  // At 100% the other twelve hold nothing to keep the proportions of, and
  // scaling nothing leaves a rail that jumps back under the thumb.
  const args = { splits: [null, null, null], index: 0, official: [50, 30, 20] };
  assert.deepEqual(moveShare({ ...args, weights: [100, 0, 0], to: 50 }).weights, [50, 30, 20]);
  assert.deepEqual(moveShare({ ...args, weights: [0, 0, 0], to: 0 }).weights, [0, 60, 40]);
  assert.deepEqual(moveShare({ ...args, weights: [50, 30, 20], to: NaN }).weights, [0, 60, 40]);
});
