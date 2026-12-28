/**
 * What homes cost, as cards: what НСИ may still correct, when a figure came
 * out, and Bulgaria's place in Eurostat's ranking as `/market/#eu` has it.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { COPY } from "../src/lib/content.js";
import { euPrices, homes, oldHomeLoans } from "../src/lib/view/housing.js";
import { EU_HORIZONS, marketEuComparison } from "../src/lib/view/market.js";
import { published } from "./published-payload.mjs";

const nsiHousing = published("nsi_housing");
const houseMarket = published("house_market");
const mortgage = published("mortgage");

test("what НСИ may still correct says so on its card, as it does on /market/", () => {
  const [prices, sales, permits] = homes({ nsiHousing, houseMarket });
  assert.deepEqual([prices.id, sales.id, permits.id], ["prices", "sales", "permits"]);
  assert.equal(sales.mark, COPY.srcPrelim);
  // Final from the start, and announced on a day of their own (docs/sources/nsi.md).
  assert.equal(permits.mark, undefined);
  assert.equal(permits.since, nsiHousing.building_permits.released_on);
  // A spring beside a winter is the weather: the line over these says a year before.
  assert.equal(permits.told, null);
});

test("the rate on the loans being repaid is sent over the whole of БНБ's record", () => {
  const { points, told, href } = oldHomeLoans({ mortgage });
  const months = Object.keys(mortgage.outstanding_stock.series_by_period).sort();
  assert.equal(points.length, months.length, "the picture starts later than the chart it is of");
  assert.ok(told.bg.includes(months[0].slice(0, 4)), told.bg);
  assert.equal(href, "/credit/#stock-history");
  assert.equal(oldHomeLoans({}), null);
});

test("a ranking is sent as its switches have it, and says when a member is worked out", () => {
  const eu = marketEuComparison(houseMarket);
  const cards = ["nominal", "real"].flatMap((side) =>
    EU_HORIZONS.map((span) => {
      const ranking = eu[side].rankings[span];
      const card = euPrices(eu, side, span);
      const { rank, value } = ranking.bg;
      assert.ok(card.value.en.replace("−", "-").includes(value.toFixed(1)), `${side} ${span}`);
      assert.match(card.what.bg, new RegExp(`${rank}-\\S+ .*${ranking.of}`), card.what.bg);
      assert.equal(card.what.bg.includes(COPY.mktKeyReal.bg), side === "real");
      assert.equal(card.ours, Boolean(ranking.method));
      return `${card.value.bg} ${card.what.bg}`;
    })
  );
  assert.equal(new Set(cards).size, cards.length, "two settings send the same words");
  const none = { nominal: { rankings: { yoy: { bg: null } } } };
  assert.equal(euPrices(none, "nominal", "yoy"), null);
});
