#!/usr/bin/env node
/**
 * Post-build step: fill `dist/llms.txt`'s figures block from the published
 * payloads. A figure typed into that file is stale from the next refresh and
 * carries no period, which is what the file's own last line asks a quoter to
 * keep; so the template holds a slot and this writes each figure with its
 * period, its publisher's table and the day it was fetched (docs/seo.md).
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve, join } from "node:path";

import { integer, number, percentSigned, periodLong } from "../src/lib/format.js";
import { ORIGIN } from "./gen-sitemap.mjs";
import { readPayloads } from "./read-payloads.mjs";
import { CITY_CODE } from "../src/lib/city-path.js";
import { cityHref } from "../src/lib/view/city.js";
import { payrollShown } from "../src/lib/view/payroll.js";
import { minimumWageNet } from "../src/lib/view/salary.js";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The token in `public/llms.txt` this step replaces. */
export const SLOT = "__LATEST_FIGURES__";

const day = (value) => {
  const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(value ?? ""));
  if (dotted) return `${dotted[3]}-${dotted[2].padStart(2, "0")}-${dotted[1].padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}/.test(String(value ?? "")) ? String(value).slice(0, 10) : null;
};
const pct = (digits) => (v) => `${number(v, digits, "en")}%`;
const change = (v) => percentSigned(v, 1, "en");

/**
 * Every figure the block states, as `{label, text, period, url, asOf, page}`.
 *
 * A figure missing its value, its period or its source link is left out rather
 * than printed bare (P3). `payloads` is keyed like `loadAll()`'s result.
 *
 * @param {Record<string, any>} payloads
 */
export function latestFigures(payloads) {
  const { hicpHeadline, unemployment, sectorSalary, mortgage, credit, nsiHousing, euCompare } =
    payloads;
  // The set the pages open on, each of its figures under its own act and with
  // the day it starts: an agent quoting it has no page round the number.
  const payroll = payrollShown(payloads.payroll, "");
  const since = (act) =>
    [act?.provision, payroll?.effective_from && `in force from ${payroll.effective_from}`]
      .filter(Boolean)
      .join(", ") || null;
  const out = [];
  const add = (label, value, show, { period, url, asOf, page, note = null }) => {
    if (!Number.isFinite(value) || !period || !/^https:\/\//.test(String(url ?? ""))) return;
    out.push({ label, text: show(value), period, url, asOf: day(asOf), page, note });
  };

  add(
    "Inflation, all items, change on a year earlier (HICP)",
    hicpHeadline?.headline_rate_pct,
    change,
    {
      period: hicpHeadline?.ref_period,
      url: hicpHeadline?.source_url,
      asOf: hicpHeadline?.as_of,
      page: "/how/#inflation",
      note: hicpHeadline?.is_flash ? "flash estimate" : null,
    }
  );
  add("Unemployment rate, ages 15-74, seasonally adjusted", unemployment?.value, pct(1), {
    period: unemployment?.ref_period,
    url: unemployment?.source_url,
    asOf: unemployment?.as_of,
    page: "/how/#work",
  });
  const total = sectorSalary?.sectors?.find((s) => s?.en_name === "Total");
  add(
    "Average gross monthly wage, all activities",
    total?.value_eur,
    (v) => `€${integer(v, "en")}`,
    {
      period: sectorSalary?.ref_period,
      url: sectorSalary?.source_url,
      asOf: sectorSalary?.as_of,
      page: "/how/#ladder",
      note: sectorSalary?.is_preliminary ? "preliminary" : null,
    }
  );
  const decree = payroll?.min_wage_gross_source;
  add("Minimum monthly gross wage", payroll?.min_wage_gross_eur, (v) => `€${number(v, 2, "en")}`, {
    period: payroll?.effective_year ? String(payroll.effective_year) : null,
    url: decree?.source_url || payroll?.source_url,
    asOf: payroll?.as_of,
    page: "/how/#pay",
    note: since(decree),
  });
  // Ours, and the one `/salary/` prints on its button: worked out here without
  // the payslip's own rounding it came out a cent away from the page it names.
  add(
    "Net monthly pay on the minimum wage",
    minimumWageNet({ payroll })?.net,
    (v) => `€${number(v, 2, "en")}`,
    {
      period: payroll?.effective_year ? String(payroll.effective_year) : null,
      // The decree that sets the gross, not the gazette's front page.
      url: decree?.source_url || payroll?.source_url,
      asOf: payroll?.as_of,
      page: "/salary/#min-wage",
      note: ["our arithmetic: the gross less the worker's contributions and income tax", since()]
        .filter(Boolean)
        .join(", "),
    }
  );
  const ceiling = payroll?.max_insurable_income_source;
  add(
    "Insurance ceiling, the most a month's pay is charged contributions on",
    payroll?.max_insurable_income_eur,
    (v) => `€${integer(v, "en")}`,
    {
      period: payroll?.effective_year ? String(payroll.effective_year) : null,
      url: ceiling?.source_url ?? payroll?.source_url,
      asOf: payroll?.as_of,
      page: "/salary/#payslip",
      note: since(ceiling),
    }
  );

  const nb = mortgage?.new_business;
  const rate = (label, block, value, page, extra = {}) =>
    add(label, value, pct(2), {
      period: block?.ref_period,
      url: block?.source_url,
      asOf: mortgage?.as_of ?? credit?.as_of,
      page,
      ...extra,
    });
  rate("New home loans, average interest rate (AAR)", nb, nb?.value_pct, "/credit/#rates");
  rate("New home loans, APRC (fees included)", nb?.aprc, nb?.aprc?.value_pct, "/credit/#rates");
  const stock = mortgage?.outstanding_stock;
  rate(
    "Housing loans already being repaid, average rate",
    stock,
    stock?.value_pct,
    "/credit/#rates"
  );
  const fix = mortgage?.fixation;
  add(
    "Share of new home lending whose rate the bank may change within a year",
    fix?.floating_share_by_period?.[fix?.ref_period ?? ""],
    pct(1),
    {
      period: fix?.ref_period,
      url: fix?.source_url,
      asOf: mortgage?.as_of,
      page: "/credit/#fixation",
      note: "our arithmetic from БНБ's amounts",
    }
  );
  for (const [key, label] of [
    ["consumer", "New consumer loans, average interest rate"],
    ["overdraft", "Overdrafts and revolving credit, average interest rate"],
    ["card", "Credit-card balance carried past the interest-free period, interest rate"],
    ["deposit_term", "New term deposits, average interest rate"],
  ]) {
    const block = credit?.[key];
    add(label, block?.value_pct, pct(2), {
      period: block?.ref_period,
      url: block?.source_url,
      asOf: credit?.as_of,
      page: `/credit/#${key === "deposit_term" ? "deposits" : "other"}`,
    });
    if (key === "consumer") {
      add("New consumer loans, APRC (fees included)", block?.aprc_pct, pct(2), {
        period: block?.aprc_ref_period,
        url: block?.aprc_source_url,
        asOf: credit?.as_of,
        page: "/credit/#glance",
      });
    }
  }
  // НСИ's own cells and not Eurostat's: the same statistics, out sooner.
  for (const [key, label, anchor] of [
    ["national_price_index_yoy", "House price index, change on a year earlier", "prices"],
    ["national_deals_yoy", "Homes sold in the quarter, change on a year earlier", "volume"],
  ]) {
    const block = nsiHousing?.[key];
    add(label, block?.value_pct?.total, change, {
      period: block?.ref_period,
      url: block?.source_url,
      asOf: nsiHousing?.as_of,
      page: `/market/#${anchor}`,
    });
  }
  // Eurostat's own index against the EU's 100, so no arithmetic of ours.
  for (const [key, label, anchor] of [
    ["price_level", "Price level of household consumption, EU27 = 100", "prices"],
    ["gdp_per_head", "GDP per person in purchasing power standards, EU27 = 100", "gdp"],
  ]) {
    const block = euCompare?.[key];
    add(label, block?.values?.BG, (v) => number(v, key === "price_level" ? 1 : 0, "en"), {
      period: block?.ref_period,
      url: block?.source_url,
      asOf: euCompare?.as_of,
      page: `/evropa/#${anchor}`,
    });
  }
  return out;
}

/**
 * The asking price per m² for every city in `city_price.json`, dearest first.
 * Ours, not имот.bg's: a median we take over their per-district averages.
 *
 * @param {any} cityPrice
 */
export function cityFigures(cityPrice) {
  return (cityPrice?.cities ?? [])
    .filter((c) => Number.isFinite(c?.eur_per_m2_median) && /^https:\/\//.test(c?.source_url ?? ""))
    .map((c) => ({
      code: c.code,
      name: c.en_name,
      eur: c.eur_per_m2_median,
      url: c.source_url,
      dated: day(c.snapshot_date),
    }))
    .sort((a, b) => b.eur - a.eur);
}

/**
 * The block that replaces `SLOT`: one line per figure, then the cities.
 *
 * @param {Record<string, any>} payloads  keyed like `loadAll()`'s result
 * @returns {string}
 */
export function figuresBlock(payloads) {
  const lines = latestFigures(payloads).map(
    (f) =>
      // Nothing glued to a URL: a full stop after one is read as part of it.
      `- ${f.label}: ${f.text}, ${periodLong(f.period, "en")}` +
      `${f.note ? ` (${f.note})` : ""}${f.asOf ? `, fetched ${f.asOf}` : ""}. ` +
      `Source: ${f.url} On the site: ${ORIGIN}${f.page}`
  );
  const cities = cityFigures(payloads.cityPrice);
  if (cities.length) {
    lines.push(
      "",
      `Asking price per m² by city: our median of imot.bg's per-district averages, ` +
        `fetched ${day(payloads.cityPrice.as_of)}, each with the date imot.bg put on its own ` +
        `page. On the site: ${ORIGIN}/market/#m2`,
      ...cities.map(
        (c) =>
          `- ${c.name}: €${integer(c.eur, "en")}/m²${c.dated ? `, page of ${c.dated}` : ""}. ` +
          `Source: ${c.url}` +
          (CITY_CODE.test(c.code ?? "") ? ` On the site: ${ORIGIN}/en${cityHref(c.code)}` : "")
      )
    );
  }
  return lines.join("\n");
}

/**
 * `text` with the slot replaced. Throws on a missing slot or an empty block,
 * for the reason every post-build step here throws: a step that quietly did
 * nothing looks exactly like one that worked.
 *
 * @param {string} text
 * @param {string} block
 */
export function fillFigures(text, block) {
  if (!text.includes(SLOT)) throw new Error(`gen-llms: no ${SLOT} in llms.txt`);
  if (!block.trim()) throw new Error("gen-llms: no payload yielded a sourced figure");
  return text.replace(SLOT, () => block);
}

// The build step itself; `pathToFileURL` for the reason `gen-sitemap.mjs` gives.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = join(SITE, "dist", "llms.txt");
  const block = figuresBlock(await readPayloads());
  await writeFile(file, fillFigures(await readFile(file, "utf8"), block), "utf8");
  console.log(
    `[gen-llms] dist/llms.txt — ${block.split("\n").filter((l) => l.startsWith("- ")).length} figures`
  );
}
