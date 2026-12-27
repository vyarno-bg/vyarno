#!/usr/bin/env node
/**
 * Whether the figures on the page are still current.
 *
 * Every payload is judged against its OWN cadence and the aggregate age is
 * taken from the OLDEST of them. Neither has arithmetic behind it to catch a
 * slip: sixty days is late for a monthly release and exactly normal for a
 * quarterly one, so one site-wide threshold has to call one of them wrong; an
 * age measured from the newest payload reports the panel fresh while the
 * figure a reader is looking at is two quarters behind; and a payload that
 * never loaded carries no date at all, which reads as fresh to anything that
 * only subtracts.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  dataAge,
  dataNotice,
  payloadStatus,
  sofiaDay,
  STALE_AFTER_DAYS,
} from "../src/lib/view/freshness.js";
import { PAYLOADS } from "../src/lib/payloads.js";
import { benefitsLag, caseDay } from "../src/lib/view/benefits.js";
import { lendingLimitsAhead, lendingLimitsOn } from "../src/lib/view/home.js";
import { payrollNotice, payrollShown } from "../src/lib/view/payroll.js";
import { reliefShown } from "../src/lib/view/taxback.js";
import { alertAfterDays } from "./payload-cadence.mjs";
import { published } from "./published-payload.mjs";
import { readPayloads } from "./read-payloads.mjs";
import { suiteInstant } from "./render-clock.mjs";
import { firstAtBnb } from "./worlds.mjs";

const read = published;

/** Each row with its file as committed, and on the days БНБ alone have a rate. */
const AS_READ = [
  Object.fromEntries(PAYLOADS.map((p) => [p.key, read(p.file)])),
  firstAtBnb(await readPayloads()),
].flatMap((all) => PAYLOADS.filter((p) => all[p.key]).map((p) => [p, all[p.key]]));

// ---------------------------------------------------------------------------
// Freshness — measured from the OLDEST payload
// ---------------------------------------------------------------------------

const DAY = 86400000;
const NOW = Date.parse("2026-07-25");

/** A manifest row, defaulted, so each test states only what it is about. */
const entry = (key, cadenceDays = 31, extra = {}) => ({
  key,
  file: key,
  cadenceDays,
  name: { bg: key, en: key },
  feeds: { bg: key, en: key },
  refPeriod: (p) => p?.ref_period ?? null,
  ...extra,
});

test("sofiaDay builds its formatter once, however many rows ask", () => {
  // Every payload row asks it on every page, at the mount (`format.js#formatter`).
  const own = Intl.DateTimeFormat;
  let built = 0;
  Intl.DateTimeFormat = function (...args) {
    built++;
    return new own(...args);
  };
  try {
    for (let day = 0; day < 500; day++) sofiaDay(Date.UTC(2026, 0, 1) + day * 86400000);
  } finally {
    Intl.DateTimeFormat = own;
  }
  assert.ok(built <= 1, `${built} formatters built for 500 days`);
});

test("payloadStatus judges a payload against its OWN cadence, not one threshold", () => {
  // 60 days is late for a monthly release and exactly normal for a quarterly
  // one. A single site-wide threshold has to call both the same, and whichever
  // it picks is wrong for one of them.
  const sixtyDaysOld = { as_of: "2026-05-28" };
  assert.equal(payloadStatus(sixtyDaysOld, 31, NOW).status, "overdue", "monthly, 60d → overdue");
  assert.equal(payloadStatus(sixtyDaysOld, 92, NOW).status, "fresh", "quarterly, 60d → fresh");
  assert.equal(payloadStatus(sixtyDaysOld, 366, NOW).status, "fresh", "annual, 60d → fresh");
});

test("payloadStatus reports due before overdue, and absent for a payload that did not load", () => {
  const at = (days, cadence) =>
    payloadStatus({ as_of: "2026-01-01" }, cadence, Date.parse("2026-01-01") + days * DAY).status;
  // Inside the cadence: fresh. Past it the upstream has probably published and
  // we have not fetched — worth a dot, not a banner. Past 1.5× it is a skipped
  // refresh and the banner fires.
  assert.equal(at(31, 31), "fresh");
  assert.equal(at(32, 31), "due");
  assert.equal(at(46, 31), "due");
  assert.equal(at(47, 31), "overdue", "1.5 × 31 = 46.5, so 47 days is over it");
  // A missing payload is not fresh: reporting it so is how a page renders
  // offline sentinels while claiming today's date.
  assert.equal(payloadStatus(null, 31, NOW).status, "absent");
  assert.equal(payloadStatus({}, 31, NOW).status, "absent");
  // No declared cadence falls back to the old flat rule rather than passing.
  assert.equal(
    payloadStatus({ as_of: "2026-01-01" }, undefined, NOW).cadenceDays,
    STALE_AFTER_DAYS
  );
});

test("dataAge measures the aggregate from the OLDEST payload, never the newest", () => {
  // The maximum would let one freshly-republished file stand in for the site's
  // freshness while every other payload stayed where it was. `payroll.json` is
  // hand-maintained and the one most likely to be refreshed alone, so this is
  // the realistic failure rather than a corner case.
  const age = dataAge(
    { hicpHeadline: { as_of: "2026-02-20" }, payroll: { as_of: "2026-07-25" } },
    [entry("hicpHeadline", 31), entry("payroll", 366)],
    NOW
  );
  assert.equal(age.oldestAsOf, "2026-02-20");
  assert.equal(age.daysOld, 155);
  assert.equal(age.newestAsOf, "2026-07-25");
  // …and the verdict names WHICH payload is late: the 5-month-old HICP is
  // overdue on a monthly cadence, the payroll table is not on an annual one.
  assert.equal(age.stale, true, "a 5-month-stale HICP must raise the banner");
  assert.deepEqual(
    age.overdue.map((r) => r.key),
    ["hicpHeadline"]
  );
});

test("dataAge reports a payload that failed to load instead of skipping it", () => {
  const age = dataAge({ a: { as_of: "2026-07-20" }, b: null }, [entry("a"), entry("b")], NOW);
  assert.equal(age.oldestAsOf, "2026-07-20");
  assert.equal(age.stale, false, "a missing payload is not an overdue refresh");
  assert.deepEqual(
    age.missing.map((r) => r.key),
    ["b"],
    "…but it must be visible in the panel rather than silently absent"
  );
});

test("a payload that never arrived reaches the notice, not only the panel", () => {
  // `dataAge` has returned `overdue` and `missing` side by side all along, and
  // every surface reached for `.overdue` alone — so a 404 raised nothing. On
  // `/market/` that took nine of eighteen tables off the page under headings
  // that still promised them, with no line anywhere saying so.
  const age = dataAge(
    { a: { as_of: "2026-07-20" }, b: null, c: { as_of: "2026-01-01" } },
    [entry("a"), entry("b"), entry("c")],
    NOW
  );
  const notice = dataNotice({ age, ready: true });

  assert.deepEqual(
    notice.gone.map((r) => r.key),
    ["b"],
    "the payload that failed to fetch is not in the notice, so nothing warns about it"
  );
  assert.deepEqual(
    notice.late.map((r) => r.key),
    ["c"],
    "the overdue payload dropped out while the missing one was added"
  );
  assert.equal(notice.lateSince, "2026-01-01");
  // The count is both, because the banner announces one number and a reader
  // who is told "1 of the figures" over two broken payloads has been undercounted.
  assert.equal(notice.count, 2);
  assert.equal(notice.show, true);

  // Each row still carries the manifest's own name pair, in both languages —
  // `DataLate` names them and a missing half renders as a blank line.
  for (const row of [...notice.gone, ...notice.late]) {
    assert.equal(typeof row.name.bg, "string");
    assert.equal(typeof row.name.en, "string");
    assert.ok(row.name.bg && row.name.en, `${row.key} carries no name in one language`);
  }
});

test("the notice about the late is dated by the late", () => {
  // A year's payload fetched in March is the oldest on the page and on time in
  // December, and «обновено на 3 март» under a monthly one is another file's date.
  const age = dataAge(
    { yearly: { as_of: "2026-03-01" }, monthly: { as_of: "2026-05-20" } },
    [entry("yearly", 400), entry("monthly")],
    NOW
  );
  const notice = dataNotice({ age, ready: true });
  assert.deepEqual(
    notice.late.map((r) => r.key),
    ["monthly"]
  );
  assert.equal(notice.lateSince, "2026-05-20");
});

test("the notice says nothing until the fetch has resolved", () => {
  // Before `loadAll` resolves, every payload is `absent` — which is this
  // function's own alarm condition. Ungated, the band would announce that every
  // dataset on the site had failed, on every first paint, and then vanish.
  const age = dataAge({}, [entry("a"), entry("b")], NOW);
  assert.equal(age.missing.length, 2, "premise: an unfetched manifest reads as wholly absent");

  const loading = dataNotice({ age, ready: false });
  assert.deepEqual(loading.gone, []);
  assert.deepEqual(loading.late, []);
  assert.equal(loading.show, false, "the band would flash on every page load");

  // And it is not merely quiet — once the fetch resolves on the same verdict it
  // speaks, so the gate delays the warning rather than swallowing it.
  assert.equal(dataNotice({ age, ready: true }).show, true);

  // A caller with no verdict at all gets silence rather than a crash: `/market/`
  // holds `null` until `onMount` runs.
  assert.equal(dataNotice({ age: null, ready: true }).show, false);
});

test("dataAge falls back to today when nothing loaded", () => {
  const age = dataAge({}, [], NOW);
  assert.match(age.oldestAsOf, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(age.daysOld, 0);
  assert.equal(age.stale, false);
  assert.deepEqual(age.rows, []);
});

test("dataAge rows carry what the panel renders, including the period", () => {
  // The period a figure DESCRIBES and the day we FETCHED it are different facts,
  // a month apart on the HICP payloads. The row carries both, separately.
  const [row] = dataAge(
    { hicpHeadline: { as_of: "2026-07-27", ref_period: "2026-06", source: "eurostat" } },
    [entry("hicpHeadline", 31)],
    NOW
  ).rows;
  assert.equal(row.asOf, "2026-07-27");
  assert.equal(row.refPeriod, "2026-06");
  assert.equal(row.source, "eurostat");
  assert.equal(row.status, "fresh");
  // The dataset's table opens on another unit, so the extract is what holds
  // the figure the row is about.
  const at = (file) => dataAge({ hicpHeadline: file }, [entry("hicpHeadline", 31)], NOW).rows[0];
  assert.equal(at({ source_url: "table", api_url: "extract" }).sourceUrl, "extract");
  assert.equal(at({ source_url: "table" }).sourceUrl, "table");
  assert.equal(at({ source_url: "en", source_url_bg: "bg" }).sourceUrlBg, "bg");
  // The payroll file is dated by its newest set of rates, so its row opens the
  // act that set is in and not the gazette's front page.
  const payroll = PAYLOADS.find((p) => p.key === "payroll");
  const act = (url) => ({ max_insurable_income_source: { source_url: url } });
  const law = (file) => dataAge({ payroll: { ...file, source_url: "front" } }, [payroll], NOW);
  assert.equal(law({ ...act("now"), next: act("next") }).rows[0].sourceUrl, "next");
  assert.equal(law({ ...act("now"), next: null }).rows[0].sourceUrl, "now");
  assert.equal(law({}).rows[0].sourceUrl, "front");
});

test("every manifest payload resolves a reference period from what it publishes", () => {
  // The panel's period column is only honest if every row can find its own
  // period, and they keep it in different places: `mortgage` per rate tier,
  // `payroll` as an effective year, `city_price` as имот.bg's own snapshot day,
  // `salary_dist` as the SES wave. An accessor that silently returns null
  // renders "—" for ever and nobody notices.
  const missing = [];
  for (const p of PAYLOADS) {
    const payload = read(p.file);
    if (!payload) continue;
    if (p.refPeriod(payload) === null) missing.push(p.file);
  }
  assert.deepEqual(
    missing,
    [],
    `manifest rows that cannot date their own figures: ${missing.join(", ")}`
  );
});

test("a payload on several clocks names every one of them, not whichever block was asked", () => {
  // A row's period slot is a claim about EVERY figure in the file, and a
  // payload whose blocks run on different releases cannot honour it with one of
  // them picked by name. `credit.json` is the case, on three: six ECB MIR
  // blocks at a month, `savings` on BSI's own release about four days ahead of
  // them, and `non_performing` at a quarter five months behind — so dated by
  // `consumer` alone the row reported June over a Q1 figure and a July one.
  //
  // The rule is over the WHOLE manifest rather than over that row: a block
  // added to any payload with a period nothing names fails here, rather than
  // being dropped silently into a period that is wrong for it.
  //
  // Only top-level blocks carry a `ref_period` of their own; a nested one (a
  // rate tier inside `mortgage`) is that block's business and is dated where it
  // is rendered.
  const unnamed = [];
  for (const [p, payload] of AS_READ) {
    const inFile = new Set(
      Object.values(payload)
        .filter((v) => v && typeof v === "object" && !Array.isArray(v))
        .map((v) => v.ref_period)
        .filter((v) => typeof v === "string" && v)
    );
    if (inFile.size < 2) continue; // one clock, and the row above holds it

    const named = new Set(
      [p.refPeriod(payload), ...(p.refPeriodsBeside?.(payload) ?? []).map((r) => r.period)].filter(
        Boolean
      )
    );
    for (const period of inFile) {
      if (!named.has(period)) unnamed.push(`${p.file}: ${period}`);
    }
  }
  assert.deepEqual(
    unnamed,
    [],
    "a block's reference period that no manifest slot names, so the panel dates " +
      `it by another block's clock: ${unnamed.join(", ")}`
  );

  // And the case that prompted it, asserted by name so the row cannot quietly
  // lose a slot while the sweep above still passes on one clock.
  const credit = read("credit");
  if (credit) {
    const row = PAYLOADS.find((p) => p.key === "credit");
    assert.equal(row.refPeriod(credit), credit.consumer.ref_period);
    assert.notEqual(
      credit.consumer.ref_period,
      credit.non_performing.ref_period,
      "premise: credit.json still runs on more than one clock"
    );
    assert.ok(
      row.refPeriodsBeside(credit).some((r) => r.period === credit.non_performing.ref_period),
      "the quarterly arrears block lost the slot that names it"
    );
    // BSI sits on the rates' own month most of the month, so this only asserts
    // that the slot fires WHEN it diverges — the sweep above covers the rest.
    assert.deepEqual(
      row
        .refPeriodsBeside({
          consumer: { ref_period: "2026-06" },
          savings: { ref_period: "2026-07" },
          non_performing: { ref_period: "2026-Q1" },
        })
        .map((r) => r.period),
      ["2026-07", "2026-Q1"]
    );
  }

  // The house market's two construction blocks usually share a quarter, so
  // the sweep sees one period and cannot tell whose label it carries.
  const market = PAYLOADS.find((p) => p.key === "houseMarket");
  const beside = (permits, cost) =>
    market.refPeriodsBeside({
      ref_period: "2026-Q2",
      building_permits: { ref_period: permits },
      construction_cost: { ref_period: cost },
    });
  assert.deepEqual(
    beside("2026-Q3", "2026-Q3").map((r) => r.label.en),
    ["building permits and construction cost"]
  );
  assert.deepEqual(
    beside("2026-Q3", "2026-Q2").map((r) => [r.period, r.label.en]),
    [["2026-Q3", "building permits"]]
  );
  assert.deepEqual(
    beside("2026-Q2", "2026-Q3").map((r) => [r.period, r.label.en]),
    [["2026-Q3", "construction cost"]]
  );

  // The structure file's third clock, which sits on EU-SILC's year when the
  // file is written in December and a year behind it from June to November,
  // and an EU-SILC cube that has not yet taken the year tenure has.
  const structure = PAYLOADS.find((p) => p.key === "houseMarketStructure");
  assert.deepEqual(
    structure
      .refPeriodsBeside({
        ref_period: "2026",
        census_dwellings: { ref_period: "2021" },
        price_to_income: { ref_period: "2025" },
        overcrowding: { ref_period: "2026" },
        with_parents: { ref_period: "2025" },
      })
      .map((r) => [r.period, r.label.en]),
    [
      ["2021", "census"],
      ["2025", "price to income and young adults with parents"],
    ]
  );
  assert.deepEqual(
    structure
      .refPeriodsBeside({
        ref_period: "2026",
        overcrowding: { ref_period: "2025" },
        population: { ref_period: "2025" },
      })
      .map((r) => [r.period, r.label.bg]),
    [["2025", "пренаселеност и население към 1 януари"]]
  );
});

test("a second reference period is shown only where there is a second vintage", () => {
  // The label exists so one vintage cannot date another — `salary_dist` is the
  // case it was written for. When the ladder was re-levelled to an НСИ quarter
  // the file held two vintages and the panel owed both; the НСИ split left one,
  // and the row printed "2022" followed by "shape: Eurostat SES 2022". A
  // duplicate reads as a defect on the one panel the whole freshness argument
  // points at.
  for (const [p, payload] of AS_READ) {
    if (!p.refPeriodsBeside) continue;
    const beside = p.refPeriodsBeside(payload);
    const seen = new Set();
    for (const other of beside) {
      assert.notEqual(
        String(other.period),
        String(p.refPeriod(payload)),
        `${p.file} names a period equal to its first — the panel would ` +
          "print the same vintage twice, once bare and once labelled."
      );
      assert.ok(!seen.has(other.period), `${p.file} names ${other.period} twice`);
      seen.add(other.period);
      // **The label is what says which vintage the period belongs to**, and the
      // panel renders `.l-bg` and `.l-en` from it. A missing half is a blank line
      // rather than a fallback, so the row would print a bare year under a
      // heading that no longer says what it is a year of.
      for (const lang of ["bg", "en"]) {
        assert.equal(
          typeof other.label?.[lang],
          "string",
          `${p.file}'s ${other.period} carries no ${lang} label`
        );
        assert.ok(
          other.label[lang].trim(),
          `${p.file}'s ${lang} label for ${other.period} is empty — it renders as a blank line`
        );
      }
    }
  }

  // And the accessor still fires when the vintages genuinely differ, so this is
  // not satisfied by an accessor that has quietly stopped returning anything.
  const dist = PAYLOADS.find((p) => p.key === "salaryDist");
  assert.deepEqual(
    dist.refPeriodsBeside({ ref_period: "2026-Q1", shape: { ref_year: 2022 } }),
    [
      {
        period: "2022",
        label: { bg: "форма: Евростат SES", en: "shape: Eurostat SES" },
      },
    ],
    "a re-levelled ladder must name the SES wave its dispersion came from"
  );
});

test("salary_dist runs on the SES cycle, not on a quarterly clock", () => {
  // It carried 92 days from when the ladder was re-levelled to the latest НСИ
  // quarter. After the split there is nothing quarterly in the file — Eurostat
  // publishes SES every four years — so the row would have gone overdue, and
  // raised the site-wide staleness banner, over a figure that could not be
  // refreshed until the 2026 wave lands in 2028.
  const dist = PAYLOADS.find((p) => p.key === "salaryDist");
  assert.ok(
    dist.cadenceDays > 1400,
    `salary_dist is on a ${dist.cadenceDays}-day cadence. SES is quadrennial; ` +
      "anything shorter reports a payload nobody can refresh as overdue."
  );

  // The property that matters is the banner, so assert on the banner: three
  // years after the committed refresh, with everything else current, the site
  // must still be calling itself fresh.
  const parts = Object.fromEntries(PAYLOADS.map((p) => [p.key, read(p.file)]));
  if (!parts.salaryDist) return;
  const threeYearsOn = Date.parse(parts.salaryDist.as_of) + 1095 * 86_400_000;
  const { status } = payloadStatus(parts.salaryDist, dist.cadenceDays, threeYearsOn);
  assert.equal(status, "fresh", "salary_dist goes stale before the next SES wave exists");
});

test("city_price is refreshed by hand, and the banner is what says it is due", () => {
  // The only payload no job can refresh and no check can verify: имот.bg answer
  // a datacenter IP with 403, so there is no refresh-city-price.yml and the 28
  // citations report UNCHECKED every week. `docs/sources/imot.md` §"How this
  // payload gets refreshed" decides the process, by hand and once a month, and
  // this is what a reader is told by when nobody runs it, so it is asserted
  // rather than assumed. Nothing else here would go red if the row lost its cadence: the
  // fallback is 45 days and a shipped payload that young looks fine.
  const city = PAYLOADS.find((p) => p.key === "cityPrice");
  assert.equal(city.cadenceDays, 31, "the documented cadence is a month");
  // `freshness-check.yml` asks on Mondays: early enough for one inside the month.
  assert.ok(
    city.alertDays + 7 <= alertAfterDays(city.cadenceDays),
    "asked with the month long over"
  );

  const parts = Object.fromEntries(PAYLOADS.map((p) => [p.key, read(p.file)]));
  if (!parts.cityPrice) return;
  const at = (days) => Date.parse(parts.cityPrice.as_of) + days * DAY;
  // Only this row is asked about: advancing the clock ages every payload, and
  // the monthly ones going overdue alongside it is not what is under test.
  const named = (days) =>
    dataNotice({ age: dataAge(parts, PAYLOADS, at(days)), ready: true }).late.some(
      (r) => r.file === "city_price"
    );

  // A month is `due`, not an alarm: a hand-run refresh gets the fortnight
  // OVERDUE_MULTIPLE allows before a reader is told anything.
  assert.equal(payloadStatus(parts.cityPrice, city.cadenceDays, at(31)).status, "fresh");
  assert.equal(payloadStatus(parts.cityPrice, city.cadenceDays, at(40)).status, "due");
  assert.equal(named(46), false, "the banner names it inside the slack a hand refresh gets");

  // Past that the refresh was skipped rather than late, and the banner names
  // the file to the reader and to whoever opens the site next.
  assert.equal(named(47), true, "47 days on, the banner does not name city_price");
});

test("the day is Bulgaria's, on both sides of midnight and of the clock change", () => {
  // A statute starts at midnight in Sofia. UTC is two hours behind it in
  // winter and three in summer, so a date taken from `toISOString` applies
  // 1 January's law two hours late — and a reader's own zone, anything.
  assert.equal(sofiaDay(Date.parse("2026-12-31T21:59:59Z")), "2026-12-31");
  assert.equal(sofiaDay(Date.parse("2026-12-31T22:00:00Z")), "2027-01-01");
  assert.equal(sofiaDay(Date.parse("2027-07-31T20:59:59Z")), "2027-07-31");
  assert.equal(sofiaDay(Date.parse("2027-07-31T21:00:00Z")), "2027-08-01");
  assert.equal(sofiaDay(NaN), "");
});

test("a build looks a dated rule up on its own day, as a reader's tab does", async () => {
  // A refresh that is late leaves yesterday's payload in place, with the rule
  // that has started since inside it. A build reading it by the payload's own
  // day serves the ended one, to a search engine and to whoever runs no script.
  const as_of = "2030-06-01";
  const year = (n) => ({
    effective_year: n,
    effective_from: `${n}-01-01`,
    effective_to: `${n}-12-31`,
  });
  const law = (file) => ({ ...read(file), as_of, ...year(2030), next: null });
  const dated = (file) => ({ ...law(file), next: { ...law(file), ...year(2031) } });
  const { lending_limits: limits } = read("mortgage");
  const relief = read("payroll_tax_rules").child_relief.years.at(-1);
  const years = [2030, 2031].map((n) => ({
    ...relief,
    income_year: n,
    return_until: `${n + 1}-04-30`,
  }));
  const next = { ...limits, min_down_payment_pct: 99, effective_from: "2031-01-01" };
  const mortgage = { as_of, lending_limits: { ...limits, next } };

  const rules = [
    [(p, day) => lendingLimitsOn(p, day).minDownPaymentPct, mortgage],
    [lendingLimitsAhead, mortgage],
    [(p, day) => payrollShown(p, day).effective_from, dated("payroll")],
    [payrollNotice, dated("payroll")],
    [(benefits, today) => caseDay({ benefits, today }).ahead, dated("payroll_benefits")],
    [benefitsLag, dated("payroll_benefits")],
    [(p, day) => reliefShown(p, day).year.income_year, { as_of, child_relief: { years } }],
  ];
  const days = [as_of, "2030-12-28", "2031-01-01", "2032-02-01"];
  for (const [find, payload] of rules) {
    const reader = days.map((day) => find(payload, day));
    assert.deepEqual(
      days.map((read_on) => find({ ...payload, read_on }, "")),
      reader
    );
    assert.ok(new Set(reader.map((v) => JSON.stringify(v))).size > 1, "no day moves this rule");
    // A reader's day is the later one, and it decides.
    assert.deepEqual(find({ ...payload, read_on: as_of }, days[2]), reader[2]);
  }
  for (const payload of Object.values(await readPayloads())) {
    assert.equal(payload.read_on, sofiaDay());
  }
});

test("a statute past its own last day is overdue however recently it was fetched", () => {
  // The blind spot a cadence has: payroll is judged on 366 days from `as_of`,
  // and every refresh stamps today. A payload fetched on 20 December reads
  // fresh until the following December, across the 1 January on which the act
  // it carries stops applying.
  const fetched = { as_of: "2026-12-20" };
  const eve = Date.parse("2026-12-31T21:59:59Z");
  const newYear = Date.parse("2026-12-31T22:00:00Z");
  assert.equal(payloadStatus(fetched, 366, eve, "2026-12-31").status, "fresh");
  const lapsed = payloadStatus(fetched, 366, newYear, "2026-12-31");
  assert.equal(lapsed.status, "overdue");
  assert.equal(lapsed.lapsedOn, "2026-12-31");
  // No such day, no such rule: every other payload is judged as before, and a
  // value that is not a day cannot condemn a row.
  for (const none of [null, undefined, "", "2026", 20261231]) {
    assert.equal(payloadStatus(fetched, 366, newYear, none).status, "fresh");
    assert.equal(payloadStatus(fetched, 366, newYear, none).lapsedOn, null);
  }
  // Absent stays absent: there is nothing to have lapsed.
  assert.equal(payloadStatus(null, 366, newYear, "2026-12-31").status, "absent");
});

test("the payroll row lapses with its year unless the next year's set is already in it", () => {
  const { next: _next, ...payroll } = read("payroll") ?? {};
  if (!payroll.effective_year) return;
  const rows = PAYLOADS.filter((p) => p.key === "payroll");
  const year = payroll.effective_year;
  const at = (parts, iso) => dataAge(parts, rows, Date.parse(iso));
  // 23:59 in Sofia on 31 December, then midnight.
  const eve = at({ payroll }, `${year}-12-31T21:59:00Z`);
  assert.equal(eve.stale, false);
  const newYear = at({ payroll }, `${year}-12-31T22:00:00Z`);
  assert.equal(newYear.stale, true, "the banner stays down over last year's payroll law");
  assert.equal(newYear.overdue[0].lapsedOn, `${year}-12-31`);
  assert.equal(dataNotice({ age: newYear, ready: true }).late[0].key, "payroll");
  // `next` for the coming year is that year's law already published; the page
  // moves onto it by date (view/payroll.js#payrollShown), so nothing lapsed.
  const staged = {
    ...payroll,
    next: { effective_year: year + 1, effective_from: `${year + 1}-01-01` },
  };
  assert.equal(at({ payroll: staged }, `${year}-12-31T22:00:00Z`).stale, false);
  assert.equal(at({ payroll: staged }, `${year + 1}-12-31T22:00:00Z`).stale, true);
  // And the period column names the newest year the file holds a set for.
  assert.equal(rows[0].refPeriod(payroll), String(year));
  assert.equal(rows[0].refPeriod(staged), String(year + 1));
  // Only the statutes carry the rule, and all lapse with the same act.
  assert.deepEqual(
    PAYLOADS.filter((p) => p.lapsesAfter).map((p) => p.key),
    ["payroll", "benefits", "taxRules"]
  );
});

test("the benefits law lapses after its own last day, unless the next one is in it", () => {
  const { next: _, ...benefits } = read("payroll_benefits");
  const benefitsRow = PAYLOADS.filter((p) => p.key === "benefits");
  const lapsed = (law, iso) => dataAge({ benefits: law }, benefitsRow, Date.parse(iso)).stale;
  const end = Number(benefits.effective_to.slice(0, 4));
  const following = { ...benefits, next: { effective_to: `${end + 1}-12-31` } };
  assert.equal(lapsed(benefits, `${end}-12-31T21:59:00Z`), false);
  assert.equal(lapsed(benefits, `${end}-12-31T22:00:00Z`), true);
  assert.equal(lapsed(following, `${end}-12-31T22:00:00Z`), false);
});

test("the rules for a fee lapse on the day the payroll set does", () => {
  const [rules, payroll] = [read("payroll_tax_rules"), read("payroll")];
  if (!rules || !payroll) return;
  const after = (key, p) => PAYLOADS.find((row) => row.key === key).lapsesAfter(p);
  assert.equal(after("taxRules", rules), after("payroll", payroll));
  const { next: _next, ...thisYear } = rules;
  assert.equal(after("taxRules", thisYear), `${rules.effective_year}-12-31`);
});

test("the weekly alert waits out a release that slipped, and still beats the banner", () => {
  // 2026-11-02: `mortgage` was 32 days old on a 31-day cadence, hours after the
  // ЕЦБ published. And December's release follows November's by 36 days.
  assert.equal(32 > alertAfterDays(31), false, "a release two days late is not an outage");
  assert.equal(36 + 2 > alertAfterDays(31), false, "nor is the one after the holidays");
  assert.equal(39 > alertAfterDays(31), true, "a monthly payload at 39 days is");

  // The check is weekly, so a payload one day short of its line is named seven
  // days later. The reader must still be on *due* that day, with no banner up.
  const WEEKLY = 7;
  for (const { file, cadenceDays } of PAYLOADS) {
    const named = alertAfterDays(cadenceDays) + WEEKLY;
    const then = Date.parse("2026-01-01") + named * DAY;
    assert.ok(alertAfterDays(cadenceDays) > cadenceDays, file);
    assert.equal(
      payloadStatus({ as_of: "2026-01-01" }, cadenceDays, then).status,
      "due",
      `${file}: the alert can arrive on day ${named}, after the page has called it overdue`
    );
  }
});

test("the browser suites run on a day no committed payload is late", () => {
  // `npm run test:render` is a required check. On the wall clock it went red
  // for every pull request the day one payload lapsed, inflation's refresh and
  // the fix for the lapsed one among them.
  const readOn = (asOf) => Object.fromEntries(PAYLOADS.map(({ file }) => [file, { as_of: asOf }]));
  const at = (iso) => Date.parse(iso);

  // Nothing late: the wall clock, to the millisecond.
  const now = at("2026-12-22T21:59:30Z");
  assert.equal(suiteInstant(readOn("2026-12-20"), now), now);

  // The act lapses at midnight in Sofia, 22:00 UTC in winter.
  const year = { ...readOn("2026-12-20"), payroll: { as_of: "2026-12-20", effective_year: 2026 } };
  const eve = at("2026-12-31T21:59:00Z");
  assert.equal(suiteInstant(year, eve), eve);
  assert.equal(suiteInstant(year, at("2026-12-31T22:01:00Z")), at("2026-12-31T10:00:00Z"));
  year.payroll.next = { effective_year: 2027 };
  assert.equal(suiteInstant(year, at("2027-01-10T09:00:00Z")), at("2027-01-10T09:00:00Z"));

  // A publisher that is down: the last day the calendar page called it on time.
  const { file, cadenceDays } = PAYLOADS.find((entry) => entry.key === "nsiHousing");
  const down = { ...readOn("2027-01-05"), [file]: { as_of: "2026-09-23" } };
  const held = suiteInstant(down, at("2027-01-20T09:00:00Z"));
  assert.equal(held, at("2026-09-23T10:00:00Z") + alertAfterDays(cadenceDays) * DAY);

  // The committed files themselves, on any day of the next two years.
  const tree = Object.fromEntries(PAYLOADS.map((entry) => [entry.file, read(entry.file)]));
  for (let day = 0; day < 730; day += 5) {
    const instant = suiteInstant(tree, now + day * DAY);
    for (const entry of PAYLOADS) {
      const lapse = entry.lapsesAfter?.(tree[entry.file]) ?? null;
      const { status } = payloadStatus(tree[entry.file], entry.cadenceDays, instant, lapse);
      assert.notEqual(status, "overdue", `${entry.file} on ${new Date(instant).toISOString()}`);
    }
  }
});

test("payload-cadence.mjs prints the cadence, and the alert's line only when asked", () => {
  const script = fileURLToPath(new URL("./payload-cadence.mjs", import.meta.url));
  const run = (...flags) => spawnSync(process.execPath, [script, ...flags], { encoding: "utf8" });
  const table = (days) => Object.fromEntries(PAYLOADS.map((p) => [p.file, days(p.cadenceDays)]));

  // The watcher and the refresh report read the plain table, and both mean the cadence.
  assert.deepEqual(
    JSON.parse(run().stdout),
    table((d) => d)
  );
  // имот.bg is read by hand, and the owner is asked for it on a line of its own.
  const alert = { ...table(alertAfterDays), city_price: 28 };
  assert.deepEqual(JSON.parse(run("--alert").stdout), alert);
  // A misspelt flag printing the cadence would bring the false alarm back unseen.
  const typo = run("--alerts");
  assert.notEqual(typo.status, 0);
  assert.equal(typo.stdout, "");
});
