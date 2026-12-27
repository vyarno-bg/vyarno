/**
 * The payloads this page depends on — the one list that answers "which data?".
 *
 * Everything derives from it: `data.js#loadAll`, the freshness verdict in
 * `view/freshness.js#dataAge`, the data panel, `/version.json`, the sitemap's `lastmod`,
 * and the contract tests that hold pipeline, payload and page together. A
 * payload absent from this list is not fetched, not dated and not shown, so
 * adding one means adding a row — which is also what gives it a name, a source
 * link and a stated cadence.
 *
 * `cadenceDays` lives here rather than in the published envelope. It describes
 * the upstream, so the connector is arguably its owner, but nothing in the
 * pipeline reads it and publishing it would put a second copy in every JSON
 * file that only a full refresh can correct. One table that cannot drift from
 * itself beats one copy per payload that can drift from each other. `docs/data-sources.md` is
 * the authority on each upstream's rhythm; every row below names the one it
 * follows.
 *
 * `pages` is what keeps that list from becoming a tax. The site has more than
 * one page that reads data, and a manifest with no route on it means every
 * reader fetches every payload — somebody opening the calculator pays for the
 * property market's quarterly series, and somebody reading the market page
 * pays for the payroll table. Neither renders a figure from what it downloaded.
 * So each row names the routes that need it, `payloadsFor` is the only way to
 * ask, and it **throws on a route no row names** rather than returning nothing:
 * a typo'd page key would otherwise fetch an empty list, render every fallback
 * sentinel, and look exactly like an upstream outage.
 */

/**
 * `d.m.yyyy` (imot.bg's own «обновена на» wording) as an ISO day, or null.
 *
 * Normalised here so every row's `refPeriod` is one of two known shapes — an ISO
 * day or a pipeline period label — and the renderer picks a formatter from
 * `refPeriodIsDayDate` rather than sniffing the string.
 *
 * @param {string | undefined | null} value
 * @returns {string | null}
 */
export function isoDay(value) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(value ?? "").trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

/**
 * The day имот.bg's prices are for: their oldest page's own date, not the day
 * we read it. The fetch day stands in only where no page printed one.
 *
 * @param {object | null | undefined} cityPrice  city_price.json
 * @returns {string | null}
 */
export function imotDay(cityPrice) {
  const days = (cityPrice?.cities ?? [])
    .map((c) => isoDay(c?.snapshot_date))
    .filter(Boolean)
    .sort();
  return days[0] ?? cityPrice?.as_of ?? null;
}

/**
 * `refPeriodsBeside` for a payload whose blocks each carry a `ref_period`:
 * every one that differs from the envelope's, once, labelled with every block
 * on it. Two blocks on one period get one entry, because the panel would
 * otherwise print the same vintage twice.
 *
 * @param {object | null | undefined} p
 * @param {Array<[object | null | undefined, {bg: string, en: string}]>} blocks
 */
function blocksBeside(p, blocks) {
  const beside = new Map();
  for (const [block, label] of blocks) {
    const period = block?.ref_period ? String(block.ref_period) : null;
    if (!period || period === String(p?.ref_period ?? "")) continue;
    const named = beside.get(period);
    beside.set(
      period,
      named ? { bg: `${named.bg} и ${label.bg}`, en: `${named.en} and ${label.en}` } : label
    );
  }
  return [...beside].map(([period, label]) => ({ period, label }));
}

/** The newest year a law's payload holds a set for, `next` included. */
function newestSetYear(p) {
  const years = [p?.effective_year, p?.next?.effective_year].filter(Number.isInteger);
  return years.length ? String(Math.max(...years)) : null;
}

/**
 * One row per payload the page depends on, in the order the panel lists them:
 * prices first, then pay, then housing, then borrowing.
 *
 * - `key`         the property name in the `loadAll()` result. The rest of the
 *                 SPA reads `data.<key>`, so this is part of the contract.
 * - `file`        the published filename stem, `data/published/<file>.json`.
 * - `pages`       the routes that render a figure from it. Not "the routes it
 *                 may appear on": a row listing a page that shows nothing from
 *                 it is a request every visitor to that page pays for and
 *                 nobody sees. `/legal/` and `/support/` name no payload at all
 *                 and fetch nothing, which is why they are absent from every
 *                 row rather than present with an empty list. `directory` is
 *                 `/vsichko/`, and `menu` is the masthead's panels,
 *                 which fetch theirs on the first open: each carries a
 *                 tool's figure (`view/nav.js`).
 * - `essential`   optional: those of `pages` that are about this file, and keep
 *                 their served copy rather than be drawn without it
 *                 (`swap.js#showPage`). Not one it only fills a box or a side
 *                 table on, as `mortgage` does on `/sdelka/`. `home` is `/how/`
 *                 here: the calculator says by itself that no prices came.
 * - `cadenceDays` how long after a refresh a newer upstream figure is expected.
 *                 Past it the row is "due"; past 1.5× it is "overdue" and the
 *                 page raises the banner. See `view/freshness.js#payloadStatus`.
 * - `alertDays`   optional: the age past which the Monday check names the row,
 *                 where a person refreshes it. No page reads it.
 * - `lapsesAfter` optional: the last day the payload's own figures apply on,
 *                 dug out of the payload. For a statute, which the calendar
 *                 supersedes however recently it was fetched; past that day
 *                 the row is overdue whatever its age.
 * - `name`        the panel's row label.
 * - `feeds`       what this payload produces ON THE PAGE. Not decoration: it is
 *                 the reader-facing half of the rule `verify_wiring.mjs` holds
 *                 from the other side — we cite no source that feeds nothing,
 *                 and we show no figure whose source is unnamed.
 * - `refPeriod`   the period the figures DESCRIBE, dug out of the payload.
 *                 Distinct from `as_of`, the day we fetched them, and the one a
 *                 reader quoting the number needs: HICP figures fetched on 27
 *                 July describe June. Each payload keeps it under its own key,
 *                 so the row says where rather than the panel guessing.
 * - `refPeriodsBeside`
 *                 every OTHER vintage in the payload, each with its own label.
 *                 A list rather than one slot because a payload can carry more
 *                 than two: `credit` runs the ЕЦБ's rates, БНБ's savings pair
 *                 and a quarterly arrears figure on three releases, and a clock
 *                 with nowhere to be named is one the panel dates by another
 *                 block's. `salary_dist` is the one-entry case — a 2022
 *                 survey's dispersion re-levelled to a 2026 quarter's average,
 *                 where naming only the quarter dates the ladder four years
 *                 later than its shape.
 */
export const PAYLOADS = Object.freeze(
  [
    {
      key: "hicpHeadline",
      file: "hicp_headline",
      // «Стоки»'s tile reads its yearly rate, the figure `/ceni/` opens on, rather
      // than fetch that page's payload for one row (`view/nav.js#pricesFigure`).
      // `/market/` sets its index since the euro beside what homes did.
      pages: ["home", "market", "directory", "menu", "oldmoney"],
      essential: ["home", "oldmoney"],
      // Eurostat's HICP release is monthly, mid-month, not pinned to a date.
      cadenceDays: 31,
      name: { bg: "Официална инфлация", en: "Official inflation" },
      // No year here. How far back the index reaches is the payload's to say —
      // `sources/eurostat.py#INDEX_SINCE_YEAR` decides it and a refresh can move
      // it — and this row is a fixed string nothing rewrites afterwards.
      feeds: {
        bg: "числото на Евростат за всички стоки и услуги, сега и за минали години",
        en: "Eurostat's figure for all goods and services, now and for past years",
      },
      refPeriod: (p) => p?.ref_period ?? null,
    },
    {
      key: "hicpCategories",
      file: "hicp_categories",
      // `/market/` reads one group of it — CP041, rent — beside the housing
      // figures. Cheaper than a second payload carrying the same Eurostat cell,
      // and it cannot disagree with the calculator about what rent did.
      // `/naem-ili-pokupka/` reads the same cell's years for what rents did.
      pages: ["home", "market", "rentbuy"],
      essential: ["home"],
      cadenceDays: 31,
      name: { bg: "Инфлация по групи", en: "Inflation by group" },
      feeds: {
        bg: "13-те групи: колко харчат хората за всяка и с колко се е променила цената ѝ",
        en: "the 13 groups: how much people spend on each and how much its price has changed",
      },
      // The envelope states the rate month; each category repeats it, so the
      // fallback holds for a payload published before the envelope carried it.
      refPeriod: (p) => p?.ref_period ?? p?.categories?.[0]?.ref_period ?? null,
    },
    {
      key: "hicpItems",
      file: "hicp_items",
      pages: ["prices"],
      essential: ["prices"],
      // The same Eurostat release as the two files above, off the same fetch.
      cadenceDays: 31,
      name: { bg: "Цените на стоките и услугите", en: "Prices of goods and services" },
      feeds: {
        bg: "с колко се е променила цената на всяка стока и услуга и каква част от разходите е",
        en: "how much the price of every good and service has changed and its share of the spending",
      },
      refPeriod: (p) => p?.ref_period ?? null,
    },
    {
      key: "payroll",
      file: "payroll",
      // `/market/` reads the table for the take-home figure in its
      // affordability rows, `/evropa/` for the law's minimum wage beside
      // Eurostat's. `pay` is no route: it is what `/credit/` and `/sdelka/` ask
      // for when the pay kept on the device is a gross (`KeptIncome.svelte`).
      pages: [
        "pay",
        "home",
        "market",
        "city",
        "salary",
        "directory",
        "menu",
        "europe",
        "benefits",
        "taxback",
        "contracts",
      ],
      essential: ["salary", "contracts"],
      // Legislative, not statistical: the table changes on 1 January and when
      // parliament amends it. A year plus a day, so a January refresh landing
      // late is not reported as a skipped one.
      cadenceDays: 366,
      // ЗБДОО is enacted a year at a time and its own text ends on 31 December
      // («от 1 август до 31 декември 2026 г.»), so the newest year the payload
      // carries a parameter set for is the last one it can speak about. `next`
      // counts: a set already published for January is not a lapse.
      lapsesAfter: (p) => {
        const year = newestSetYear(p);
        return year ? `${year}-12-31` : null;
      },
      name: { bg: "Данъци и осигуровки", en: "Tax and contributions" },
      feeds: {
        bg: "колко от заплатата отива за осигуровки и данък",
        en: "how much of a salary goes on contributions and tax",
      },
      refPeriod: newestSetYear,
    },
    {
      key: "benefits",
      file: "payroll_benefits",
      pages: ["benefits", "directory", "menu"],
      essential: ["benefits"],
      // Written by the payroll refresh and lapsing with the same act.
      cadenceDays: 366,
      lapsesAfter: (p) => p?.next?.effective_to ?? p?.effective_to ?? null,
      name: { bg: "Обезщетения от НОИ", en: "Social insurance benefits" },
      feeds: {
        bg: "колко се плаща при болничен, майчинство и безработица",
        en: "what sick leave, maternity and unemployment pay",
      },
      refPeriod: newestSetYear,
    },
    {
      key: "taxRules",
      file: "payroll_tax_rules",
      pages: ["salary", "taxback", "contracts", "directory", "menu"],
      essential: ["taxback", "contracts"],
      // Written by the payroll refresh and lapsing with the same budget act.
      cadenceDays: 366,
      lapsesAfter: (p) => p?.next?.effective_to ?? p?.effective_to ?? null,
      name: {
        bg: "Облекчение за деца и данък върху хонорари",
        en: "Child tax relief and tax on freelance fees",
      },
      feeds: {
        bg: "колко данък връщат за децата, колко остава от хонорар и облекчението за хора с ТЕЛК",
        en: "how much tax you get back for children, what is left of a fee and the relief with a TELK decision",
      },
      refPeriod: newestSetYear,
    },
    {
      key: "regionSalary",
      file: "region_salary",
      // `/market/` reads the quarterly series, which the calculator does not:
      // the cross-city table divides имот.bg's median by each област's wage at
      // one quarter of every year, and neither published file may carry the
      // other's number (docs/legal.md §НСИ). `/salary/` prints all 28 rows.
      pages: ["home", "market", "city", "salary", "squares"],
      // НСИ publishes the regional wage series quarterly.
      cadenceDays: 92,
      name: { bg: "Средна заплата по области", en: "Average wage by region" },
      feeds: {
        bg: "сравнението на заплатата ти със средната за твоята област и сравнението между градовете",
        en: "the comparison of your pay with the average for your region, and the comparison between cities",
      },
      refPeriod: (p) => p?.ref_period ?? null,
    },
    {
      key: "sectorSalary",
      file: "sector_salary",
      // `/market/` reads the all-activities row, and only that row: the average
      // dwelling transaction expressed in years of pay is Eurostat's figure over
      // НСИ's, joined in the browser because neither published file may carry
      // the other's number. `/salary/` prints every row.
      pages: ["home", "market", "salary", "oldmoney", "directory", "menu"],
      // The same НСИ quarterly release as `regionSalary` — one publisher, two
      // cuts of the same labour statistic, so they go stale together.
      cadenceDays: 92,
      name: { bg: "Средна заплата по дейности", en: "Average wage by activity" },
      feeds: {
        bg: "сравнението на заплатата ти със средната за твоя бранш",
        en: "the comparison of your pay with the average for your sector",
      },
      refPeriod: (p) => p?.ref_period ?? null,
    },
    {
      key: "salaryDist",
      file: "salary_dist",
      pages: ["home"],
      // The SES cycle, four years and a day, and nothing shorter is honest.
      //
      // This file is Eurostat's shape at Eurostat's own level — one publisher
      // per file, `docs/legal.md` §НСИ — so every figure in it moves on SES's
      // clock and no other. SES publishes every four years and the 2026 wave
      // is not disseminated until 2028, so a quarterly cadence here reports a
      // payload nobody can refresh as overdue and raises the site-wide
      // staleness banner over a figure that is not stale. **A banner that
      // fires when nothing is wrong is worse than no banner**, because the
      // next one is read as noise too.
      //
      // The level the reader sees is dated separately, by the НСИ payload's own
      // quarterly row: the ladder is composed in the browser, so the two
      // vintages are judged on the two clocks they actually follow.
      //
      // Four years plus a day for the same reason `payroll` carries 366: a
      // release landing slightly late is not a skipped release.
      cadenceDays: 1462,
      name: { bg: "Как са разпределени заплатите", en: "How pay is spread" },
      feeds: {
        bg: "сметката колко хора взимат повече и колко по-малко от теб",
        en: "how many people are paid more than you and how many less",
      },
      // The SES wave, which is the only vintage this file carries.
      refPeriod: (p) => p?.ref_period ?? null,
      // A payload built from two vintages names the second one, **and only
      // when the two differ**. SES runs on a four-year cycle — BG's waves are
      // 2002, 2006, 2010, 2014, 2018, 2022 — and Regulation (EU) 2025/941,
      // which replaced Reg (EC) 530/1999 on 2026-01-01, keeps the periodicity
      // at "Every 4 years" and names 2026 as the first reference period under
      // it, with a T+16-month transmission deadline. So the 2022 shape stands
      // until 2028, and a ladder re-levelled to a recent quarter would date
      // that dispersion as current unless the panel named both.
      //
      // While one file carries one vintage the label says nothing, and a row
      // printing "2022" above "shape: Eurostat SES 2022" reads as a defect
      // rather than as provenance. Hence the equality guard: the label is owed
      // when there are two vintages to tell apart and not otherwise.
      refPeriodsBeside: (p) => {
        const year = p?.shape?.ref_year;
        if (!year || String(year) === String(p?.ref_period ?? "")) return [];
        return [
          {
            period: String(year),
            label: { bg: "форма: Евростат SES", en: "shape: Eurostat SES" },
          },
        ];
      },
    },
    {
      key: "cityPrice",
      file: "city_price",
      // `/market/` reads the `historical` blocks the calculator never opens:
      // one median per year per city, which is the price half of the cross-city
      // years-of-pay table.
      pages: ["home", "market", "city", "directory", "menu", "oldmoney", "squares"],
      essential: ["city", "directory", "squares"],
      // imot.bg publishes no release calendar, so this is our own refresh
      // expectation rather than a schedule anyone promised us. A quarter,
      // because a €/m² average moves slowly enough that a month's lag is not a
      // wrong number, only a slightly old one.
      cadenceDays: 92,
      // Nothing fetches this file, so the owner is asked once it is a month
      // old: long before a reader is told, and with the page calling it late
      // no sooner.
      alertDays: 30,
      // «В обявите» in the name, because the calendar, the data panel and the
      // late notice quote it beside a figure that is an asking price.
      name: { bg: "Цени в обявите за жилища по градове", en: "Asking prices for homes by city" },
      feeds: {
        bg: "цената на квадратен метър в твоя град, колко струва жилище и сравнението между градовете",
        en: "the €/m² in your city, what a home costs, and the comparison between cities",
      },
      // имот.bg's own newest published snapshot, read from each page's own
      // `<select name="date">`, else the day we read it. A DAY rather than a
      // statistical period, and that is not a gap in the data: a listings
      // average has no reference month, it is the state of the page when it was
      // read.
      //
      // **The panel dates the whole file, so it takes the OLDEST city's
      // snapshot.** A refresh reads 27 pages over a couple of minutes and
      // имот.bg recompute them on their own schedule, so the newest of them
      // would date the file by whichever city happened to be freshest and hide
      // the one that was not.
      refPeriod: imotDay,
      refPeriodIsDayDate: true,
    },
    {
      key: "houseMarket",
      file: "house_market",
      // `/naem-ili-pokupka/` reads the price index and the average deal, and
      // НСИ's file beside it for the quarter they have announced since.
      pages: ["market", "rentbuy"],
      essential: ["market"],
      // Eurostat publish the quarter about three months after it closes, and
      // the value cube lands about a week behind the count cube. A quarter plus
      // a week, so a refresh that waits for the slower of the two is not
      // reported as a skipped one.
      cadenceDays: 99,
      name: { bg: "Брой и стойност на сделките с жилища", en: "Number and value of home sales" },
      feeds: {
        bg: "колко жилища се купуват, колко се плаща за тях, средната сделка, цените спрямо ЕС и колко се строи",
        en: "how many dwellings are bought, what is paid, the average deal, prices against the EU, and how much is being built",
      },
      refPeriod: (p) => p?.ref_period ?? null,
      // Permits and construction cost are short-term statistics on their own
      // clock: the refresh of 2026-12-20 dated the deals 2026-Q2 and both of
      // these 2026-Q3. Two blocks at one quarter get one label naming both.
      refPeriodsBeside: (p) =>
        blocksBeside(p, [
          [p?.building_permits, { bg: "разрешения за строеж", en: "building permits" }],
          [p?.construction_cost, { bg: "цена на строителството", en: "construction cost" }],
        ]),
    },
    {
      key: "houseMarketStructure",
      file: "house_market_structure",
      // A city's page reads one row, its област's people (`view/city.js#
      // cityPeople`), and pays 26 KB gzipped for it: the population has no file
      // of its own, and a second copy of one block would be a second refresh.
      pages: ["market", "city"],
      // The slowest clock on the site after `salary_dist`. Tenure and
      // overburden are annual EU-SILC and the dwelling counts are a census, so
      // a quarterly cadence here would mark the row due three months after
      // every refresh and raise the banner over figures no refresh can change.
      // A year plus a day, for the reason `payroll` carries 366.
      cadenceDays: 366,
      name: { bg: "Жилищата и хората в тях", en: "Homes and who lives in them" },
      feeds: {
        bg: "кой живее в собствено жилище и кой под наем, колко живеят пренаселено или при родителите си, цените спрямо дохода в ЕС, колко жилища не са ничий дом и колко хора живеят във всяка област",
        en: "who owns their home and who rents, how many live in an overcrowded home or with their parents, prices against income across the EU, how many dwellings are nobody's home, and how many people live in each oblast",
      },
      // The envelope's own period, which is EU-SILC's — tenure and overburden.
      refPeriod: (p) => p?.ref_period ?? null,
      // **And the census, which is the other clock the cadence note above
      // already names.** The dwelling counts are four years older than the two
      // figures beside them and no refresh can move them, so a row dating the
      // whole file by the envelope reported the empty-dwellings share at a year
      // nobody counted dwellings in. Same slot, same guard and the same reason
      // as `credit`'s quarterly block.
      //
      // The price-to-income ratio is a third clock, national accounts over
      // the house price index: level with EU-SILC when its edition is out,
      // and a year behind it from the survey's release until then. Overcrowding
      // and the parental household are EU-SILC too, but separate cubes that
      // take Bulgaria's new year days apart from tenure's each June. The
      // population is a fourth clock, each 1 January out the spring after, and
      // the country's alone the summer before that.
      refPeriodsBeside: (p) =>
        blocksBeside(p, [
          [p?.census_dwellings, { bg: "преброяване", en: "census" }],
          [p?.price_to_income, { bg: "цени спрямо доходите", en: "price to income" }],
          [p?.overcrowding, { bg: "пренаселеност", en: "overcrowding" }],
          [p?.with_parents, { bg: "млади при родителите", en: "young adults with parents" }],
          [
            p?.population?.first_estimate ?? p?.population,
            { bg: "население към 1 януари", en: "population on 1 January" },
          ],
        ]),
    },
    {
      key: "nsiHousing",
      file: "nsi_housing",
      pages: ["market", "city", "directory", "menu", "rentbuy"],
      // НСИ publish the quarter about three months after it closes and roughly
      // a week ahead of Eurostat's dissemination of the same figures, so this
      // moves on the same clock as `houseMarket` and slightly earlier.
      cadenceDays: 99,
      name: { bg: "Цени, продажби и разрешения", en: "Prices, sales and permits" },
      feeds: {
        bg: "как се движат цените на жилищата и продажбите в страната и в шестте най-големи града, и колко жилища получават разрешение за строеж",
        en: "how home prices and sales move nationally and in the six largest cities, and how many homes are given a building permit",
      },
      refPeriod: (p) => p?.ref_period ?? null,
      // A quarter's permits are out about two months before its sales.
      refPeriodsBeside: (p) =>
        blocksBeside(p, [
          [p?.building_permits, { bg: "разрешения за строеж", en: "building permits" }],
        ]),
    },
    {
      key: "mortgage",
      file: "mortgage",
      // `/market/` reads the lending VOLUMES rather than the rate: how much was
      // handed over on new home loans, less the part that is a household
      // repricing a loan it already had, against what was paid for dwellings.
      // `/sdelka/` prices a buyer's loan off the same rate and limits.
      // `/naem-ili-pokupka/` prices the buyer's loan off them too.
      pages: ["home", "credit", "market", "city", "deal", "directory", "menu", "rentbuy"],
      essential: ["credit"],
      // ECB MIR and БНБ both publish monthly.
      cadenceDays: 31,
      name: { bg: "Лихва по жилищни кредити", en: "Home loan rate" },
      feeds: {
        bg: "лихвата, с която смятаме вноската, докато не напишеш своя, и ограниченията на БНБ за кредитите",
        en: "the rate we use for the payment until you type your own, and the limits the central bank (BNB) sets on loans",
      },
      // Two tiers, each with its own reference month. `headline` names the one
      // the calculator defaults to, so the panel dates the figure it shows.
      refPeriod: (p) => p?.[p?.headline]?.ref_period ?? p?.new_business?.ref_period ?? null,
      // Two publishers, so two clocks: `new_business` (and `fixation`,
      // `new_business_split` on the same month) come off ECB MIR with
      // `outstanding_stock` a month behind on БНБ's workbook. The same guard
      // `credit` carries below — a ref_period nothing names is a red suite,
      // not a silently dropped column.
      refPeriodsBeside: (p) => {
        const rates = p?.new_business?.ref_period;
        return [
          {
            at: p?.outstanding_stock?.ref_period,
            label: { bg: "всички изплащани", en: "outstanding" },
          },
        ]
          .filter((r) => r.at && String(r.at) !== String(rates ?? ""))
          .map((r) => ({ period: String(r.at), label: r.label }));
      },
    },
    {
      key: "credit",
      file: "credit",
      // `/market/` reads one block of it — the housing loan book, December
      // against December, which is the net money the banks put into buying.
      // `/naem-ili-pokupka/` offers its term deposit rate for the money kept.
      pages: ["credit", "market", "rentbuy"],
      // ECB MIR, the same monthly release `mortgage` reads.
      cadenceDays: 31,
      name: { bg: "Лихви по кредити и депозити", en: "Credit and deposit rates" },
      feeds: {
        bg: "какво струват потребителският кредит, овърдрафтът, кредитната карта и кредитът за фирма, и какво плаща депозитът",
        en: "what a consumer loan, an overdraft, a credit card and a loan to a company cost, and what a deposit pays",
      },
      // **Nine blocks and THREE release clocks, so no single one dates the
      // file.** Six are ЕЦБ MIR, monthly; `savings` is ЕЦБ BSI, which is its
      // own release and reaches a month about four days earlier; and
      // `non_performing` is CBD2, quarterly and about five months behind the
      // quarter it names. Dated by `consumer` alone the row reported the whole
      // file at June while carrying a Q1 figure and, on 2026-08-28, a July one.
      //
      // The rates keep the primary slot because they are what the row is NAMED
      // for, and the others are named beside them rather than replacing them.
      refPeriod: (p) => p?.consumer?.ref_period ?? null,
      // Each labelled, and **only where it differs from the rates** — the same
      // equality guard `salary_dist` carries above, for the same reason: a row
      // printing one period twice reads as a defect rather than as provenance,
      // and BSI sits on the rates' own month for most of the month.
      //
      // `verify_view_freshness.mjs` holds this against the published file:
      // every distinct `ref_period` among a payload's blocks has to be named
      // here or in `refPeriod`, so a clock arriving with nowhere to go is a red
      // suite rather than a period quietly dropped.
      refPeriodsBeside: (p) => {
        const rates = p?.consumer?.ref_period;
        return [
          { at: p?.savings?.ref_period, label: { bg: "спестявания", en: "savings" } },
          {
            at: p?.non_performing?.ref_period,
            label: { bg: "необслужвани", en: "non-performing" },
          },
        ]
          .filter((r) => r.at && String(r.at) !== String(rates ?? ""))
          .map((r) => ({ period: String(r.at), label: r.label }));
      },
    },
    {
      key: "unemployment",
      file: "unemployment",
      pages: ["home"],
      // `une_rt_m` is monthly, seasonally adjusted.
      cadenceDays: 31,
      name: { bg: "Безработица", en: "Unemployment" },
      feeds: {
        bg: "безработицата в „България накратко“",
        en: "unemployment in “Bulgaria in brief”",
      },
      refPeriod: (p) => p?.ref_period ?? null,
    },
    {
      key: "euCompare",
      file: "eu_compare",
      // `/vsichko/`'s row and the masthead's «Цени» quote its price level
      // (`view/nav.js`).
      pages: ["europe", "directory", "menu", "oldmoney"],
      essential: ["europe"],
      // Six cubes on four clocks, and the inflation rate is monthly: a month
      // without a new figure in any of them is a refresh that did not run.
      cadenceDays: 31,
      name: { bg: "България в ЕС", en: "Bulgaria in the EU" },
      feeds: {
        bg: "мястото на България в ЕС по цени, заплати, безработица и БВП на човек",
        en: "where Bulgaria stands in the EU on prices, pay, unemployment and GDP per person",
      },
      refPeriod: (p) => p?.ref_period ?? null,
      refPeriodsBeside: (p) =>
        blocksBeside(p, [
          [p?.price_level, { bg: "ценово равнище", en: "price level" }],
          [p?.net_earnings, { bg: "заплата на ръка", en: "take-home pay" }],
          [p?.minimum_wage, { bg: "минимална заплата", en: "minimum wage" }],
          [p?.unemployment, { bg: "безработица", en: "unemployment" }],
          [p?.gdp_per_head, { bg: "БВП на човек", en: "GDP per person" }],
        ]),
    },
  ].map(Object.freeze)
);

/** The `loadAll()` result keys, in panel order. */
export const PAYLOAD_KEYS = Object.freeze(PAYLOADS.map((p) => p.key));

/** The published filename stems, in panel order. */
export const PAYLOAD_FILES = Object.freeze(PAYLOADS.map((p) => p.file));

/**
 * Every route named by a row, derived from the rows rather than declared beside
 * them — a second list of page names is one more thing that can disagree with
 * the manifest, and the disagreement would be silent.
 */
export const PAYLOAD_PAGES = Object.freeze([...new Set(PAYLOADS.flatMap((p) => p.pages))].sort());

/**
 * The rows one route needs — the only way to ask, so `loadAll` and the panel
 * cannot answer it differently.
 *
 * That pairing is the point. `view/freshness.js#dataAge` reports a row it was given no
 * payload for as `absent`, and `absent` is what the page renders its "some data
 * is missing" state from. Hand the panel the whole manifest while fetching one
 * route's share of it and every unfetched payload reads as an upstream that
 * failed — a permanent warning about data the page was never going to show.
 *
 * @param {string} page  a route key; every one in use appears in `PAYLOAD_PAGES`
 * @returns {ReadonlyArray<object>} the matching rows, in panel order
 */
export function payloadsFor(page) {
  const rows = PAYLOADS.filter((entry) => entry.pages.includes(page));
  if (!rows.length) {
    throw new Error(
      `payloadsFor: no payload names the route "${page}". Routes in use are ` +
        `${PAYLOAD_PAGES.join(", ")}. A route that genuinely needs no data does not ` +
        "call this — /legal/ and /support/ fetch nothing at all."
    );
  }
  return Object.freeze(rows);
}
