# Data sources

**The index over every external dataset the pipeline reads.** A commit that
adds, removes or retargets a connector updates the matching doc under
[`sources/`](./sources/) in the same commit, and a new connector also ships its
licence terms read and quoted verbatim in [`legal.md`](./legal.md) §"Upstream
licensing". `verify_docs_map.mjs` holds the connector-to-doc mapping both ways.

Every entry carries a provenance tag:

| Tag | Means |
|---|---|
| `VERIFIED` | probed by us: 200 + parseable BG data. Use freely. |
| `PLANNED-UNVERIFIED` | cited as a plan; **not** confirmed for BG. Touch only with the live probe that flips it. |
| `WRONG` | probed, and the endpoint 404s / returns a JS shell with no machine API. |
| `BLOCKED` | the endpoint exists but returns 401/403/JS-rendered — needs a different mechanism. |

## One file per publisher

The endpoints, the dimension traps and the dated scope reads live beside the
connector that fetches them. **A source's licence read is in
[`legal.md`](./legal.md), not here** — this is what the pipeline asks for and
what comes back.

| Connector | Doc | What it feeds |
|---|---|---|
| `sources/eurostat.py` | [eurostat.md](./sources/eurostat.md) | HICP, unemployment, the property cubes, the SES salary ladder, Bulgaria among the 27 |
| `sources/nsi.py` | [nsi.md](./sources/nsi.md) | wage by област and by activity, the housing workbooks |
| `sources/ecb.py` | [ecb.md](./sources/ecb.md) | mortgage and consumer rates, deposits, the NPL ratio |
| `sources/bnb.py` | [bnb.md](./sources/bnb.md) | the outstanding mortgage stock, revolving balances |
| `sources/imot.py` | [imot.md](./sources/imot.md) | €/m² per city |
| `sources/dv.py`, `payroll.py`, `mortgage.py` | [legislative.md](./sources/legislative.md) | the payroll table, the ТЗПБ appendix, the БНБ lending limits |
| `sources/dv.py`, `benefits.py` | [benefits.md](./sources/benefits.md) | sick leave, maternity and unemployment benefit |
| `sources/dv.py`, `tax_rules.py` | [tax-rules.md](./sources/tax-rules.md) | child relief, the relief for lost working capacity, and what a fee is taxed under |

## What the pipeline pulls

| Source | Tag | Feeds |
|---|---|---|
| **HICP rate per code** — `prc_hicp_minr` (unit=RCH_A) | VERIFIED | Every `annual_rate_pct` and the headline. ECOICOP ver.2, dim `coicop18`. One unfiltered call for the whole BG slice. |
| **HICP index per code** — `prc_hicp_minr` (unit=I15) | VERIFIED | `index_by_year` and `latest_index`. Same cube, `sinceTimePeriod` at `HEADLINE_SINCE_YEAR`; the basket's rows are kept from `INDEX_SINCE_YEAR`. The whole BG slice in one response. |
| **HICP basket weights** — `prc_hicp_iw` | VERIFIED | `weight_pct`. ECOICOP ver.2 item weights, dim `coicop18` — the same dimension the rate cube uses. Per-thousand ÷ 10. |
| **ЕЦБ MIR new-business rate** — `M.BG.B.A2C.A.R.A.2250.{BGN,EUR}.N` | VERIFIED | `mortgage.json → new_business.value_pct`. **The mortgage headline** — the rate excluding charges; `R` is AAR-or-NDER and which one BG reports is unsettled. |
| **ЕЦБ MIR new-business APRC** — `M.BG.B.A2C.A.C.A.2250.{BGN,EUR}.N` | VERIFIED | `new_business.aprc.value_pct` — the same loans' all-in cost with fees (ГПР). |
| **БНБ housing-loan rate** — `s_ir_loan_oa_hh_bg.xlsx` | VERIFIED | `outstanding_stock.value_pct`, with `book_volume_eur_m` beside it. Monthly back to 2007-01. |
| **БНБ new business by rate fixation** — `s_ir_loan_nbf_hh_bg.xlsx` | VERIFIED | `mortgage.json → fixation`. Rates AND volumes for four initial-fixation buckets, monthly 2007-01 →, in euro. **The only source of the fixed/floating split after euro adoption** — ЕЦБ MIR's euro leg publishes no volume by fixation. Same 4-row header grammar as the workbook above, so one locator reads both. **And a new loan's rate about nine days before MIR**: `mortgage.json → new_business.early` and `credit.json → consumer.early` ([`sources/bnb.md`](sources/bnb.md)). |
| **БНБ outstanding balances by purpose** — `s_ir_loan_oa_hh_bg.xlsx`, volume half | VERIFIED | `credit.json → outstanding`. The same sheet's other two purposes plus the volume column for all three, monthly 2007-01 →. **The only published size of the household loan book** — every ЕЦБ MIR outstanding-amount volume key for BG is a 404. |
| **БНБ overdraft and credit-card balances** — `s_ir_ovdr_cc_oa_hh_bg.xlsx` | VERIFIED | `credit.json → card.stock_*`, `overdraft.stock_*`. The card balance carried past the interest-free period, which is the quantity the card rate is charged on. ЕЦБ MIR publishes no volume for either item. |
| **ЕЦБ CBD2 non-performing loans** — `I3632` | VERIFIED | `credit.json → non_performing`. Quarterly, split by counterparty, so the household ratio is separable from the portfolio-wide one that reaches the news. |
| **ЕЦБ MIR rate by fixation** — `M.BG.B.A2C.{F,I,O,P}.R.A.2250.{BGN,EUR}.N` | VERIFIED | The cross-check on `fixation`'s rates. `MATURITY_NOT_IRATE` on new business is the INITIAL RATE-FIXATION PERIOD, not maturity — the ЕЦБ's own title for `F` says «with a variable rate and an interest rate fixation period of up to one year». |
| **ЕЦБ MIR consumer credit** — `M.BG.B.A2B.A.{R,C,B}.A.2250.{BGN,EUR}.N` | VERIFIED | `credit.json → consumer`. Rate, ГПР and monthly volume, 2007-01 →. |
| **ЕЦБ MIR overdrafts and card credit** — `A2Z1` / `A2Z3` | VERIFIED | `credit.json → overdraft, card`. `A2Z3` is «extended credit card credit» — the balance carried past the interest-free period, 21.15% at 2026-06. **Rate only**: BG reports no volume and no ГПР for either item. |
| **ЕЦБ MIR household deposits** — `L21` / `L22` | VERIFIED | `credit.json → deposit_overnight, deposit_term`. The comparator. **From 2026-01 only**: `M.BG.B.L22.A.R.A.2250.BGN.N` is a 404 — BG reported term deposits by maturity bucket and never at this total before the euro — and drawing the overnight leg further back than its pair would compare two products over two periods. |
| **ЕЦБ BSI household deposits and loans** — `M.BG.N.A.{L20,A20}.A.1.U6.2250.Z01.E` | VERIFIED | `credit.json → savings`. The two LEVELS under every rate on `/credit/`: what households have placed with BG banks and what those banks have lent them, monthly. **`U6` domestic and not `U2`** — `U2` counts €452 m held by households resident elsewhere in the euro area (2026-06), and the page's claim is about households in Bulgaria. **Both lines come from here rather than one of them from БНБ**: БНБ's consumer and housing blocks are sector Домакинства alone, BSI is S.14+S.15, and a ratio across that seam divides two populations. **2022-01 → and no earlier**, which is the window the chart stops at. |
| **ЕЦБ MIR pure new / renegotiated** — `…A2C.A.{R,B}.A.2250.{BGN,EUR}.{P,R}` | VERIFIED | `mortgage.json → new_business_split`. `IR_BUS_COV` carries four values for BG, not two: `P` and `R` partition `N`, each rounded on its own, monthly from 2020-01. |
| **БНБ lending limits** — dated table in `mortgage.py` | VERIFIED | `mortgage.json → lending_limits`. Borrower-based measures, not scraped. |
| **BG payroll parameters** — dated table in `payroll.py` | VERIFIED | `payroll.json`. Contribution rates BOTH sides, the flat tax, the insurance ceiling and the minimum wage. Legislative constants, not scraped. |
| **Benefits law** — dated table in `benefits.py` | VERIFIED | `payroll_benefits.json`. КСО's rules on sick leave, maternity and unemployment, ЗБДОО's four amounts a year, and the working days of КТ чл. 154. Transcribed; the arm opens ЗБДОО and finds the amounts in it. |
| **ТЗПБ by economic activity** — ДВ `showMaterialDV.jsp?idMat=…` | VERIFIED | `payroll.json → work_accident`. ЗБДОО's Приложение № 2/2А — the accident contribution the employer pays alone, 87 КИД-2025 divisions, published as a range per НСИ section. The only payroll figure that is a table rather than a reading. |
| **Child relief, the relief for lost working capacity and fees** — dated tables in `tax_rules.py` | VERIFIED | `payroll_tax_rules.json`. ЗДБРБ's and ЗДДФЛ's relief by income year with the days it is claimed on, ЗДДФЛ чл. 18 by the year each sum starts from, and ЗДДФЛ, КСО and ЗЗО on a civil contract and on the self-employed. Transcribed; the arm opens every act cited and finds the sum in it. |
| **Individual earnings distribution** — `earn_ses_monthly` | VERIFIED | The percentile ladder's **shape** (D1 / median / mean / D9 gross, 4-yearly). |
| **Average gross wage by област** — НСИ `Labour_1.1.2.2_EUR_EN.xlsx` + `_EUR.xlsx` | VERIFIED | `region_salary.json`. All 28 области, both language editions, НСИ's published quarters from 2020-Q1. |
| **€/m² by city** — `imot.bg/sredni-ceni` | VERIFIED | `city_price.json`. 27 cities, each with its own district count and its own year window. |
| **Unemployment rate** — `une_rt_m` | VERIFIED | `unemployment.json → value_pct`. **Monthly**, seasonally adjusted, from the cube's first month. |
| **НСИ house price index, national** — `HPI_1.3.xlsx` | VERIFIED | `nsi_housing.json`. Change on the same quarter a year earlier. **The cross-publisher reconciliation reads this** against Eurostat's `RCH_A`. |
| **НСИ sales, national** — `HSI_2.3.2.xlsx`, `HSI_2.1.2.xlsx` | VERIFIED | `nsi_housing.json → national_deals_yoy`, `national_value_yoy`. The change in how many homes were sold and in what was paid for them, y/y, nine or ten days before Eurostat's levels. |
| **НСИ building permits** — `Construction_1_2.xlsx` | VERIFIED | `nsi_housing.json → building_permits`. Dwellings given a permit, by quarter, the last three years. |
| **НСИ house price index, six cities** — `HPI_2.6.xlsx` | VERIFIED | `nsi_housing.json`. The cities НСИ publish one for, y/y. A percentage, never a level. |
| **НСИ sales count, six cities** — `HSI_2.4.5.xlsx` | VERIFIED | `nsi_housing.json`. The change in the NUMBER of sales in those cities, y/y. |
| **Dwellings sold** — `prc_hpi_hsnq` (unit=NR) | VERIFIED | `house_market.json → deals`. Quarterly, split `TOTAL` / `DW_NEW` / `DW_EXST`. Purchases by households at **market** prices — gifts, inheritances, discounted family sales and self-build are outside it. |
| **Value of those sales** — `prc_hpi_hsvq` (unit=EUR) | VERIFIED | `house_market.json → value`, and the numerator of `avg_deal_eur`. The consideration for the population the count counts — land in, VAT in on new builds, notary and agency out. Reaches further back than the count cube, so the two are paired on the quarters they share. |
| **House price index** — `prc_hpi_q` (units I15_Q + RCH_A) | VERIFIED | `house_market.json → price_index`. The level and **Eurostat's own annual rate**, never a rate we computed from the level. Carries Eurostat's own flags per quarter in `status_by_period` — `b` break, `e` estimate, `p` provisional — because a line drawn unbroken across a break they declared is a claim they did not make. |
| **House price index, deflated** — `tipsho30` (unit I15_Q) | VERIFIED | `house_market.json → price_index_real`. The same index divided by the national accounts deflator for private final consumption, on the **same base year and the same quarters**, so the two are drawn on one axis with nothing rescaled. Neither is the HICP: the page says which deflator this is, because on this site "inflation" already names a different published series. No `purchase` dimension: Eurostat deflate the total only, so no new-build/existing split exists and the page may not imply one. Nominally the index sits far above its 2008 peak; deflated it does not, and a site whose subject is the gap between a number and what it buys cannot publish only the first. |
| **Both indices for every EU member** — `prc_hpi_q` (I15_Q, RCH_A) and `tipsho30` (I15_Q) | VERIFIED | `house_market.json → price_index_eu`, `price_index_real_eu`. The 26 members Eurostat publish (no Greece in either cube), `EU27_2020` and `EA21`, from the base year's first quarter; the rate at one named quarter, the one the index ends at. One request per cube, by repeating `geo=`. Bulgaria's row is the page's own series, cell for cell. |
| **Building permits** — `sts_cobp_q` (I21, PCH_SM) and `sts_cobp_a` (THS, I21) | VERIFIED | `house_market.json → building_permits`. Dwellings in new residential buildings given a permit, not seasonally adjusted, with Eurostat's own rate on a year earlier and the annual count in thousands. A permit is a plan, not a completion. |
| **Construction cost** — `sts_copi_q` (I21, PCH_SM) | VERIFIED | `house_market.json → construction_cost`. What building a new residential building costs, materials and labour; not the price a buyer pays. Provisional (`p`) from 2024-Q1. |
| **Bulgaria among the 27** — `prc_hicp_minr`, `tec00120`, `earn_nt_net`, `earn_mw_cur`, `une_rt_m`, `tec00114` | VERIFIED | `eu_compare.json`. Six cross-sections, every member and Eurostat's own `EU27_2020` at the newest period that carries Bulgaria and the EU: inflation, the price level of household consumption, the net earnings of a single worker on the average wage (euro only), the minimum wage in euro and PPS (no EU figure, five members without one), unemployment, GDP per head in PPS. Ranks are the browser's. |
| **Average gross pay before 2020** — `earn_gr_nace` (2000–2007), `earn_nt_net` (2008–2019) | VERIFIED | `eu_compare.json → pay_history`. Bulgaria alone, euro a year, for the years НСИ's workbooks do not reach. |
| **Tenure** — `ilc_lvho02` | VERIFIED | `house_market_structure.json → tenure`. Own / own-with-loan / rent, at `hhcomp=TOTAL` × `rskpovth=TOTAL`. A share of the population **in private households** — EU-SILC reaches no institution. |
| **Census dwelling stock** — `cens_21dwob_r3` | VERIFIED | `house_market_structure.json → census_dwellings`. Total, occupied and unoccupied at `building=TOTAL`. «Occupied» means somebody's usual residence, never who slept there. |
| **Housing-cost overburden** — `ilc_lvho07a` | VERIFIED | `house_market_structure.json → housing_cost_overburden`. Share of people in households spending over 40% of **disposable** income on housing, at `age`/`sex`/`rskpovth` = TOTAL. An owner's mortgage **interest** counts, never the capital. |
| **Price-to-income ratio** — `tipsho60` (PTIR_LT_AVG, PTIR_I25) | VERIFIED | `house_market_structure.json → price_to_income`. The house price index over adjusted gross disposable income per head, for every member and both aggregates, each against **its own** average since 2000, which the cube recomputes every edition; Bulgaria's series also on the fixed 2025 base. A cross-section ranks distance from each country's own norm, never which is cheaper. |
| **Overcrowding** — `ilc_lvho05a` (PC) | VERIFIED | `house_market_structure.json → overcrowding`. Share of people in a dwelling with fewer rooms than Eurostat's standard for its household, at `age`/`sex` = TOTAL, every member and both aggregates from 2015. Bulgaria's series also above and below the poverty line, which the gate holds the headline between. |
| **Young adults in the parental household** — `ilc_lvps08` (PC) | VERIFIED | `house_market_structure.json → with_parents`. Share of 25-34-year-olds counted in their parents' household, every member and both aggregates from 2015; Bulgaria's also for men and women. "Counted in" includes students away at university and people working away during the week. |
| **Population by област** — `demo_r_pjanaggr3` (NR) | VERIFIED | `house_market_structure.json → population`. Residents on 1 January for Bulgaria and its 28 NUTS 3 regions, total and three broad age groups, from 2000, keyed by `regions.py`'s codes. Each code's Eurostat label is checked on every fetch; the age groups add to the total and the regions to the country, exactly. |
| **Population, first estimate** — `demo_gind` (JAN) | VERIFIED | `house_market_structure.json → population.first_estimate`. Bulgaria's total on the 1 January the regions' cube has not reached, out in July; null once it has. |

## Not available (do not cite as a working source)

| Source | Tag | What the probe found |
|---|---|---|
| НСИ SDMX-RI (`nsi.bg/ddb2.1/rest/*`) | WRONG | Every path 404s. `infostat.nsi.bg` redirects to marketing; `datacatalog.nsi.bg` is CMS-only. |
| `data.egov.bg` | WRONG, and unprobeable from a cloud host | Not CKAN, no JSON API surface. Good for pointing users at datasets, useless programmatically. Re-probed 2026-08-12 from a datacenter IP: **403 with a 199-byte `iso-8859-1` Apache body on every path including `/robots.txt`** — the same datacenter-block signature имот.bg answers with, so it can be ruled neither in nor out from a hosted runner. Anything it might carry needs a probe from an ordinary Bulgarian connection. |
| БНБ real-estate section | WRONG | A Site Studio shell returning identical bytes for every URL. **БНБ does not publish residential property prices machine-readably** — which is why the €/m² level comes from имот.bg. |
| НСИ city-level housing €/m² | WRONG | PDF press releases only; not structurally machine-readable. |
| A **city**-level average wage, for anywhere but София | WRONG | НСИ publish the wage by **област** and by statistical region, and nothing below. София-city is the exception by accident of geography: it is its own statistical region, BG411, so there the област and the град are the same area. Everywhere else the €/m² is a city's and the wage beside it is its област's, which is why the two cards name their own geographies rather than sharing a heading. |
| **имот.bg rentals** — `/sredni-ceni/naemi-{slug}` | VERIFIED, deliberately unused | Exists for every city and serves the **same** `raioniAvgPrice` identifier, in float €/m² per **month** — fractional, and under the sales sanity floor. Out of scope, and `sources/imot.py` refuses the URL and the fractional value rather than merely not asking for it. |
| `earn_ses_pub1e` / `earn_ses_pub1t` for BG | WRONG | The SES *publication* tables 404 for BG. The main cubes `earn_ses_monthly` / `_hourly` do carry BG — use those. |
| `prc_hicp_ctr` / `prc_hicp_ctrb` as a BG cross-check | WRONG | Euro-area aggregate cubes: `geo=BG` and `geo=DE` both return an empty `value` map with HTTP 200, while `geo=EA` returns tens of thousands of observations. They cannot cross-check a Bulgarian figure. |
| A pay **distribution** by sector for BG (any publisher) | WRONG | Probed 2026-08-06. `earn_ses_monthly` with `nace_r2=J&geo=BG` returns HTTP 200, `"value": {}`, `nace_r2` size **0** — section J is not a category in the cube. Its five `nace_r2` categories for BG are all broad groupings and none is a NACE section: `B-S_X_O` (whole economy), `B-N`, `B-F`, `G-N`, `P-S`. At the 2022 vintage `salary_dist.json` reads, only `B-S_X_O` carries any values; the other four stop at 2018. **So no section-level median, decile or spread exists at any vintage.** НСИ's `Labour_1.1.2.1` publishes a sector **average** and nothing else, which is why the sector card compares against an average and says so. |
| Per-decile HBS weights | WRONG | Eurostat publishes BG household budget structure by **quintile** (`hbs_str_t223`), not decile, in ECOICOP ver.1, latest vintage 2020. |
| **ЕЦБ MIR new-business VOLUME by fixation, euro leg** — `…A2C.{F,I,O,P}.B.A.2250.EUR.N` | WRONG | Probed 2026-08-17: **404 at every bucket**, at every date. BG reported volume by fixation on the BGN leg alone, which stopped at euro adoption, so the share of new lending that floats comes from БНБ's workbook or from nobody. The RATES by fixation are published on both legs and do continue. |
| **ЕЦБ MIR ГПР by fixation** | WRONG | Probed 2026-08-17. `DATA_TYPE_MIR=C` exists for BG on four series only, all at `MATURITY_NOT_IRATE=A`. БНБ's `s_ir_aprc_bg.xlsx` does carry the breakdown, so the answer is "not from the ЕЦБ" rather than "nobody". |
| **ЕЦБ MIR outstanding-amount VOLUMES, any item** — `…{A20,A22,A2B,L21,L22}.…B.….O` | WRONG | Probed 2026-08-17: **404 at every item and every date.** MIR publishes what the outstanding stock COSTS and never how big it is, so every euro amount in `credit.json → outstanding` comes from БНБ's workbooks. The stock RATES do exist (`.R.….O`) and start at 2022-01 rather than 2020-01. |
| **ЕЦБ MIR volumes for cards and overdrafts** — `A2Z3`/`A2Z1` with `.B.` | WRONG | Probed 2026-08-17, 404 on both, as is `DATA_TYPE_MIR=C` for them. БНБ's `s_ir_ovdr_cc_oa_hh_bg.xlsx` publishes both balances, so this is "not from the ЕЦБ" rather than "nobody" — and it is the only reason the card figure now carries a quantity. |
| **ЕЦБ MIR total household lending** — `A2A` | WRONG | Probed 2026-08-17, 404. `A20` is the code that carries all household loans on the outstanding leg. |
| **ЕЦБ BSI deposit breakdown on the domestic counterparty** — `M.BG.N.A.{L21,L22,L23}.A.1.U6.…` | WRONG | Probed 2026-08-17: **404 on all three.** Overnight, agreed-maturity and at-notice deposits are published for BG on the whole-euro-area counterparty (`U2`) alone. A split of one population charted against a total of another is not a split, so `savings` carries the two totals and no breakdown. `A21` and `A23` do not exist for BG on any counterpart area. |
| **ЕЦБ BSI history before 2022-01** | WRONG | Enumerating the whole `BS_ITEM` dimension with a bare `.` and `firstNObservations=1` returns fourteen BG household series, thirteen of them starting 2022-01 (probed 2026-08-17). There is no deeper ЕЦБ history for this counterparty, which is why the savings chart starts there and not in 2007. |
| **A БНБ deposits workbook under `s_ir_dep*`** | WRONG | Every guessed spelling 404s. The real files are `s_ir_time_*` (срочни депозити) and `s_ir_ddm_*` (депозити с договорен матуритет), found via `sitenavigation.js`. Neither is used: they do not resolve unambiguously to ЕЦБ `L22` — the term-deposit stock rate blended from `s_ir_time_oa` lands 0.005 pp from the ЕЦБ's own figure and from `s_ir_ddm_oa` 0.005 pp the other side — and the ЕЦБ publish both the term-deposit volume and the stock rate directly, so the deposit card stays single-publisher. |
| A **borrower** count, for banks or non-banks | WRONG | БНБ publish the number of household LOANS quarterly by size bracket and by product (`loan_dyn_qcat_eur_bg.xlsx`, `2026_cred_type_eur_bg.xlsx` — 2,884,325 loans worth €31.5 bn at 2026-Q2). Nothing divides that by people: one household holds a card, an overdraft and a mortgage as three loans. So loans per capita is computable and borrowers per capita is not, and the two must never be printed under one word. |
| `lex.bg` as a statute source | BLOCKED | Cloudflare managed challenge on every path including `/robots.txt`, from a hosted runner. Statute text comes from ДВ by `idMat` (`sources/dv.py`), which works. |
| An offered-rate ("best offer") mortgage tier | WRONG | Rate-comparison sites and per-bank pages publish advertised promotional "from" rates: conditional on terms they do not state, editorially curated, with no methodology and no revision policy. Nothing in that class can carry the five properties in [`README.md`](./README.md) §"Who this is for", so the class is excluded rather than any particular site being judged. ЕЦБ MIR **APRC** answers the same question officially — and comes out higher. `test_mortgage.py` asserts the `indicative_offer` key is absent from the published JSON. |
| `prc_hpi_q` **as a €/m² level** | VERIFIED, unusable for a level | A transaction-based **index** and an annual rate, with no absolute €/m² at any geography. Both are published — `house_market.json` carries them — and neither can price a square metre, which is why the home block's level still comes from имот.bg. |
| A **transaction** price per m² for any Bulgarian city, from anyone | WRONG | Probed 2026-08-12. Every НСИ city series is an index or a percentage (`HPI_2.4` 2025=100, `HPI_2.6` y/y, `HSI_2.4.5` y/y), and their own лв./кв.м survey «Пазарни цени на жилища» ran «I тримесечие 1993 - II тримесечие 2014» and was discontinued. So `/market/` compares **change against change** — имот.bg's asking-price movement beside НСИ's transaction-price movement, each labelled as the different measurement it is — and never a € level against a € level. The page says so out loud (P11). |
| Average city rents — `prc_colc_rents` | WRONG | Probed 2026-08-12. `geo` dimension size **0** for Bulgaria: it is the EU-staff correction-coefficient survey and covers no Bulgarian city. |

---

## Cross-cutting rules

### A plausible number is not a verified number

Every one of these has produced a wrong number in this codebase that no test
caught, because the number looked reasonable.

1. **Probe the URL the code actually builds**, not the one the docs describe,
   and never cite a series for BG without having probed it — curl the live
   endpoint, parse the JSON, count the valid values. "It works for some EU
   countries" is not enough. Assert the response *count*: a filtered query
   returning megabytes is a failed filter, not a big dataset.
2. **Make the response prove its own identity.** Where upstream returns
   dimension metadata, decode it and assert it matches what you asked for. Where
   it returns a spreadsheet, locate cells by reading headers, never by a
   hardcoded index.
3. **Never document a field you have not seen in the source.** An invented
   column description is worse than none — it stops the next person checking.
4. **Cross-check across independent sources whenever two exist**, and make the
   agreement a gate.
5. **Sanity-check the magnitude against the real world** before believing a
   number.

### A shared code is not a shared meaning

Making every *single* series prove its identity is not enough: a join between
two individually-correct series can still be wrong.

1. **When you join two upstream series, gate the JOIN, not just the parts.**
   Compare the identity metadata both sides carry — the cubes' own labels, code
   by code, plus the dimension name and the code set.
2. **An aggregate check cannot see a per-category swap.** If a gate reduces N
   categories to one number, it is blind to anything that nets out. Add a
   per-item check, or accept that the gate does not cover this.
3. **A tolerance that fails on correct data is a wrong FORMULA, not a tight
   number.** Before retuning a tolerance, check whether you are measuring the
   identity the data actually satisfies. HICP's real identity (chain-linked at
   December) holds to hundredths of a pp; Σ(w·r) is not an identity at all and
   sits up to a few tenths of a point out on correct data. Both are measurements
   rather than constants — [`math.md`](./math.md) §"Two reconciliations" carries
   the current figures and how they were taken.
4. **When an upstream dataset disappears, list the catalogue — never guess the
   new code.** One `curl` of `/api/dissemination/catalogue/toc/txt` answers it
   definitively; the guessable name does not exist.
5. **Never let a missing code be a silent skip.** A transform that `continue`s
   past a category with no weight makes a whole division invisible. Raise.

### Multi-value filters return nothing — fan out, repeat the parameter, or do not filter

**Multi-value dimension filters on the 5D cubes (`coicop18=A+B+C`,
`quantile=D1+D2`) return 200 OK with `value: {}`.** Single-value filters work.
This is the most expensive Eurostat quirk in the project because it fails
*successfully*: a naive batched query publishes an empty basket with no error.

Three valid responses:

1. **No filter at all** — for HICP, where we want nearly every code. Only safe
   with a presence assertion (`_require_codes`).
2. **Fan out one call per value** — where only a few of a dimension's values
   are wanted from a cube too large to pull whole. No connector fans out:
   SES leaves `indic_se` unfiltered and picks its four indicators out of the
   response.
3. **Repeat the parameter** — `geo=AT&geo=BE`, which is what httpx sends for a
   list value. Probed 2026-12-20 on `prc_hpi_q` and `tipsho30`: every named
   country comes back, and a code the cube does not carry is **dropped without
   an error**, so this too is only safe with a presence assertion
   (`_require_geos`). The EU comparisons use it over `geo`, the population cube
   over `geo` and `age`, and the construction cubes over `unit`, where
   `_require_periods` runs once per unit asked for.

Diagnosing an empty cube: try a single-value filter. If single works and multi
does not, this is the quirk — drop the filter, fan out or repeat the parameter.
Do not try cleverer filter syntax; `A,B+C` and `A B C` return empty too.

### Body-checked link validation

Eurostat returns 200 with an error payload (`INVALID_QUERY_DIMENSION` and
friends) on a bad query, so the link gate inspects the body, not just the status
code.

### Provenance on every published series

The fields sit beside the figures they describe; no payload nests them under a
`provenance` key. Every envelope carries `source`, `source_url` and `as_of`.
Below it each series or block names its `dataset`, the cube, series key or
workbook it was read from, and most Eurostat series an `api_url` that returns
exactly its figures; `payroll.json` cites the ДВ issue instead, and `city_price.json` the
имот.bg page. `methodology_change` and `disclaimer` appear where a series needs
them.

Grepping a dataset ID in `data/published/` then finds every observation that
came from it.

### Who is asking, and how often

Every request the Eurostat, ЕЦБ, НСИ and БНБ connectors make carries
`sources.USER_AGENT`, and the release watcher's carries `watch.py#USER_AGENT`:
a name and an address, so an operator can tell who is polling them and say so.
имот.bg's connector sends the string [`legal.md`](./legal.md) quotes, and
`sources/dv.py` sends none of its own.

The watcher asks one host at most every two seconds, waits what a `Retry-After`
asks for up to thirty, and stops asking a host that refused two files running
until the next tick. НСИ sit behind a rate limiter that answered a third of
December 2026's sweeps with 429, 403 or a 5xx, so **a probe refused while its
release's window has been open starts the arm anyway**, six hours apart at
most: the run reads with the connector's own client, and one that finds nothing
new opens no pull request.

Retries inside the connectors are uneven on purpose: the ЕЦБ and ДВ ones ask
once more on a timeout or a 5xx, БНБ's on its firewall page, the others not at
all. What evens them out is one level up. `refresh.yml` passes
`--retry-network`, so an arm that exits 4 is run twice more, 60 and then 180
seconds later (`cli.py#NETWORK_RETRY_WAITS`), and a gate or a parse failure is
never run again. An arm whose publisher answered none of the three ends as exit
5, which is an outage and not a failure
([`architecture.md`](./architecture.md) §"What starts a refresh").

### The 2026-01-01 eurozone boundary

Bulgaria adopted the euro on 2026-01-01, and the ЕЦБ's and БНБ's series for
BG change at it. Each MIR series the pipeline splices there names both keys in
its `dataset` and states the join in `splice`
([`sources/ecb.md`](sources/ecb.md)); the renegotiated share in
`new_business_split` names its legs but carries no `splice`. The four blocks
whose meaning changed in a way a join cannot show also carry
`methodology_change`: `mortgage.json`'s `new_business` and `outstanding_stock`,
and `credit.json`'s `outstanding` and `business_lending`. No page renders it; it
is written for whoever reads the file.

---

## When each upstream publishes

**Four of the five publishers name their days ahead, and we enter them by
hand.** Their own calendars gave every day and hour of 2027 when a person read
them on 27 December 2026, and `release_calendar.py` holds the ones for what we
watch, by the period each brings:

| Publisher | Their calendar | What it names, and their hour |
|---|---|---|
| Eurostat | [release calendar](https://ec.europa.eu/eurostat/news/release-calendar) | inflation twice a month, unemployment, house prices, house sales, minimum wages, net earnings, PPPs; 11:00 Brussels |
| ЕЦБ | [statistical calendar](https://www.ecb.europa.eu/press/calendars/statscal/html/index.en.html) | MIR, BSI and, marked tentative, CBD2; 10:00 Frankfurt |
| НСИ | [календар](https://www.nsi.bg/calendar) | wages, house prices and sales, permits; 11:00 Sofia, but 15:00 for the wages of 12 August 2027 |
| БНБ | [календар](https://www.bnb.bg/AboutUs/PressOffice/POCalendar/index.htm), «Лихвена статистика» | the interest rate files; 14:00 Sofia |

`/kalendar/` prints a named day as that day, and a stretch of days where none is
named. The watcher waits on the named day and not through the week before it, and
calls an outage late when that day ends. **Nothing fetches the four pages**: each
would be one more source with its own ways to break, for a list that changes once
a year. `HAND_READ` asks a person for the next year's in December, before any
publisher's last named day.

**A named day is not a promise, so no cron is set on one.** A run on the hour can
read a file minutes before it is served and publish nothing for a whole period,
and the surveys, the re-loads and the corrections are on no calendar at all.

So `watch.yml` polls a cheap marker — one HTTP request per cube or file, a
timestamp rather than data — inside a window recorded per upstream in
`pipeline/src/vyarno_pipeline/release_calendar.py`, and dispatches the arm when
that marker is not the one the arm's last run read
([`architecture.md`](./architecture.md) §"What starts a refresh"). **That table is the schedule**; the
crons in `refresh-<source>.yml` are backstops for the watcher being broken, and
`test_release_calendar.py` holds every workflow to it.

**A window is judged over the time since the last tick, not at the instant a
tick runs**, because GitHub deliver a scheduled tick hours late
([`architecture.md`](./architecture.md) §"What starts a refresh"). A tick that
lands inside a daytime window or shortly before one waits in it for the
release. Off its window an upstream is still asked every four hours: a correction lands on no
calendar, and five releases in autumn 2026 landed outside the days recorded
here.

| Publisher | Marker the probe reads | Release instants observed |
|---|---|---|
| Eurostat | `updated` in the ND-cube response | 11:00 Brussels for a news release, 23:00 for the nightly batch, 09:0x for the morning one. Of 1,225 updates in `statistics-update.rss` on 2026-08-19: 758 at 11:00, 288 at 23:00 |
| ЕЦБ | `Last-Modified` on the SDMX series | 10:00 Frankfurt, to the second — MIR, BSI and CBD2 alike |
| НСИ | `Last-Modified` on the workbook, which is when it was saved | none to the minute: out at 11:00 Sofia by their calendar, saved a day or two before (12 November 2026 at 11:44 for the 13th, 22 December at 15:42 for the 23rd) |
| БНБ | `Last-Modified` on the workbook, which is when it was saved | none to the minute: out at 14:00 Sofia by their calendar, saved the afternoon before or that morning (26 October 2026 at 16:07 for the 27th, 26 November at 09:37 for the same day) |
| имот.bg | none | Not watched and not schedulable: a datacenter IP gets a 403 on every path |

**A stamp is not always news of Bulgaria.** `sts_cobp_q`, `sts_cobp_a` and
`sts_copi_q` hold every member in one cube and are re-loaded as each reports, so
those rows name the period we already publish (`Release.ours`) and count only
once Bulgaria's own cell is past it (`watch.py#brings_a_period`).

What follows from the table, before touching either file:

- **The window is a publisher's local time, not UTC.** A band written in UTC
  drifts an hour against the release twice a year. `utc_hours()` computes the
  hours the poll cron asks for a tick in; the test fails if a window falls
  outside them.
- **A refused probe is a warning, a wrong one is a red tick.** A timeout, 5xx,
  403 or 429 only warns where freshness-check reports the arm's outage within
  a quarter, which is every arm but `salary-dist`, or where the host has just
  refused two others; a 404 or a missing marker always fails
  (`watch.py#backed`). Refused inside its own window, the arm is started unseen
  (§"Who is asking, and how often").
- **A widened window costs one request; a narrowed one costs a period.**
  `observed` in that table is evidence somebody gathered on a date, not a
  commitment the publisher made.
- **БНБ reach a month about four days before the ЕЦБ do**, and BSI about four
  days before MIR, so an arm reading both routinely runs while one of them is a
  month ahead. Every cross-publisher gate therefore compares the newest month
  BOTH carry (`validation-gates.md` §"The month a cross-publisher gate runs
  at"), and the run that finds only one of them moved publishes what it can
  check.

## Update watch-list

Dated or conditional changes we already know are coming.

| What | Trigger | Action |
|---|---|---|
| **Annual weights release** | Eurostat publishes the new `prc_hicp_iw` vintage, with January's full release: 25 February 2026, and 24 February 2027 by [their calendar](https://ec.europa.eu/eurostat/news/release-calendar) | Nothing to do — but a refresh run that finds January's rates and not the weights **will fail** the chain gate with "weights are the {y−1} vintage but the rates are {y}-01". That is correct: wait, do not publish a mixed vintage. |
| **A new ECOICOP version** | Eurostat announces one (ver.2 landed with three months' notice) | The classification gate fails the publish the moment the two cubes disagree. Enumerate the catalogue (`/api/dissemination/catalogue/toc/txt?lang=en`) to find the new dataset codes — **do not guess them**; the ver.2 weights cube is `prc_hicp_iw`, not the `prc_hicp_inw2` the pattern suggests. Then update `MINR_DATASET` / `IW_DATASET` / `COICOP_DIM` / `CP_DIVISIONS` in `sources/eurostat.py`, add friendly names to `COICOP_META`, and regenerate the fixtures (`pipeline/tests/fixtures/make_hicp_fixtures.py`). |
| **BG's group set changes** | Bulgaria starts or stops spending in a group (a group can carry weight 0) | Nothing to do — the set is discovered at refresh time. But a group with no name in `COICOP_META` **fails the publish** by design; add a BG/EN name and re-run. |
| **Eurostat retires the I15 base** | ver.2's official base is 2025=100 (`I25`); `I15` is a recalculated back-series | Set `INDEX_UNIT = "I25"` and `INDEX_BASE_YEAR = 2025` in `sources/eurostat.py` — together, or the payload names a base its values are not on and `api_url_index` stops returning the published digits. Every index level in `data/published/` moves; no percentage the site renders does. |
| **Any max-insurable-income change** | A ЗБДОО, or an amendment to it. The last is ЗБДОО 2027: €2300 → €2400, promulgated **ДВ бр. 115 от 22.12.2026**, in force **2027-01-01** | Add the dated entry to `BG_PAYROLL_TABLE`; `in_force_entry` switches on the publish date, so a payload baked before the boundary correctly still carries the old ceiling, and it carries the new entry beside it as `next`, which the site moves onto by the reader's date. **Land the entry and refresh before the effective date**, with `make refresh-local SOURCE=payroll` when ДВ refuses the runner: an entry added afterwards is a site that served the superseded ceiling in between, under a note saying so. No page and no test holds a copy of the figure: the worked examples in `verify_net_salary.mjs` are on the one dated set in `payroll-2027.mjs`, which stands whatever is enacted after it. |
| **The euro-native ceiling** | Structural, from 2026-01-01 | BG now legislates these amounts in EUR. A table entry sets **exactly one** of `<field>_eur` / `<field>_bgn` and `_pair()` derives the other; setting both raises. €2300 is the statute — deriving it from the "≈4500 лв" the press rounds to would publish €2300.81. |
| **Minimum wage uprating** | A new ПМС under КТ чл. 244, usually promulgated in the autumn for 1 January. For 2027: ПМС № 235, ДВ бр. 100 от 3.11.2026, €620.20 → €660 | While the rest of the year's set is unprinted, a cited row in the current entry's `scheduled_changes`; once it is, the January entry's own `min_wage_gross_eur`. Either way the ladder's P1 is re-floored from the effective date. |
| **The year turns** | Every 1 January: ЗБДОО and ЗБНЗОК are annual acts | The January entry, [`legislative.md`](./sources/legislative.md) §"The January entry". `freshness-check.yml` reports it owed from 15 December; from 1 January the site marks `payroll.json` as lapsed and CI's `calendar` job is red until it exists, and neither stops a data refresh. The payroll arm's other two files each owe the same year an entry of their own ([`benefits.md`](./sources/benefits.md) and [`tax-rules.md`](./sources/tax-rules.md), §"The year turns"). |
| **Contribution or flat-tax rate change** | Legislation | New dated entry, then [`legislative.md`](./sources/legislative.md) §"The January entry" for the prose that states a rate. |
| **SES 2026 wave** (2028) | Eurostat releases `earn_ses_monthly` 2026 — reference period 2026, transmission due T+16 months (April 2028) under Reg (EU) 2025/941 | Re-probe for BG and update `salary_dist.json`'s `shape.ref_year`. |
| **БНБ revises the borrower-based measures** | A Governing Council decision; БНБ reviews RRE risk quarterly, so `release_calendar.py#HAND_READ` asks a person to look each quarter | New dated entry in `BNB_LENDING_LIMITS` as soon as the decision is announced, and its row in `content.js#HOME.lendingLimits`, which `test_mortgage.py` fails without. The next `--source mortgage` run publishes it under `lending_limits.next`; the site announces it and moves onto it on its day by the reader's date. The decision of 2026-12-07 (LTV-O 85 → 80%, DSTI-O 50 → 45%, in force 2027-02-01) is entered. |
| **The BGN legs stop being needed** | Structural | The BGN legs are frozen history and will never gain months. Around 2031, when the EUR leg alone covers 5+ years, the splice can retire — **not before**, or the chart loses its pre-euro history. |
| **ЕЦБ MIR revisions** | MIR is revised; the latest month or two can move | Nothing to do — each refresh re-pulls the whole series. Do not hand-edit `mortgage.json`. |
| **A BG MIR series is recoded** | ЕЦБ recoding | `parse_mir_series` raises rather than guessing, and the CLI exits 2. Re-enumerate BG's available series; never loosen a key to a wildcard. |
| **The HICP–CPI gap widens** | Structural | The two share a basket and prices and differ in weights (`math.md` §"HICP vs the national CPI"), so the gap moves with what visitors buy. Nothing to do: the explainer states the reason and no size, and the app stays on HICP either way. |
| **SES shape is national** | Structural | The ladder's dispersion is Bulgaria's, and it is levelled onto НСИ's national all-activities average, so the rank it reports is a national one. No sub-national distribution exists at any vintage from any publisher, so the shape cannot follow the reader's област — applying the national spread to Ruse would assert Ruse's dispersion, which nothing measures. Disclosed in the payload and the SPA. |
| **имот.bg's per-city coverage changes** | Any refresh | Two things move independently and both are data rather than constants. A district count drifting a few per cent is normal and is absorbed by the 60% floor; a count below it fails that city's read and the dated `regions.py#imot_districts` is updated in the same commit as the finding. A city gaining or losing archive years moves its own `baseline_year`, which is recomputed every run. A city added or retired upstream fails the live dropdown test, which is the only witness there is. |

## What breaks and how we detect it

| Upstream change | Detection | Recovery |
|---|---|---|
| A new `unit` appears | Tests fail because we filter to specific units | Add the unit; update the transform if the base year changed |
| A dimension is added or removed | `_cube_to_rows` decodes the wrong arity, or `KeyError` | Adjust the decoder |
| A dataset is deprecated | 404 | List the catalogue, find the replacement, patch the connector |
| Weight vintage lags the rate vintage | The chain gate fails, naming both vintages | **Do not fall back to last year's weights.** Wait for the release; the previously published JSON stays live |
| A BG-specific 404 | The connector returns 0 valid values on a clean probe | Tag `WRONG` here, switch to the verified alternative, surface it in the payload's `disclaimer` |
| A БНБ methodology change | A new column or sheet in the workbook | Say so in the block's `methodology_change` |

## `mortgage.json` schema (v4.2)

Two tiers answering two plainly different questions, two breakdowns of the new
lending, and the regulatory limits.
`headline` names the default tier **in the data**, so the SPA never infers it
from key order.

| Key | Carries |
|---|---|
| `schema_version`, `as_of`, `source`, `source_url`, `notes`, `headline` | Envelope. `headline: "new_business"`. |
| `new_business` | ЕЦБ. `_role`, `dataset` (the BGN key to 2025-12 spliced with the EUR key from 2026-01), `source_url`, `ref_period`, `value_pct`, `rate_basis` (the charge-free rate), `series_by_period` (monthly since the ЕЦБ series starts), `splice` (the step at that join, [`sources/ecb.md`](sources/ecb.md)), `currency`, `currency_history`, `methodology_change`. |
| `new_business.early` | БНБ's rate for the months the ЕЦБ have yet to publish: `source`, `dataset`, `source_url`, `ref_period`, `value_pct`, `series_by_period`. Null when the two are level. The site reads it as the block's newest month (`view/lending.js`). |
| `new_business.aprc` | The same loans' all-in cost with fees (ГПР): `value_pct` + `series_by_period` + its own `splice`. |
| `new_business.monthly_volume` | How much was lent, in millions of euro throughout: `unit`, `currency`, and every housing loan of the month: before `converted_before` ЕЦБ's lev figures at `bgn_per_eur` plus their figures for the loans in euro, as `conversion` says, then `splice`. |
| `outstanding_stock` | БНБ. `_role`, the XLSX + sheet + cell in `dataset`, `value_pct`, `book_volume_eur_m`, `series_by_period` monthly back to 2007-01, `methodology_change`. |
| `cross_check` | `bnb_outstanding_pct`, `ecb_mir_outstanding_pct`, `delta_pp`, `tolerance_pp`, `status`, and `why` the two should agree. |
| `fixation` | БНБ. The same new lending by how long its rate is fixed at signing: `total_eur_m`, four `buckets` (each `bucket`, `volume_eur_m`, `share_pct`, `rate_pct`, `cross_check_url`), `floating_share_by_period` monthly back to 2007-01, and `cross_check`, which says the rates are gated against ЕЦБ MIR and the volumes have no second publisher. |
| `new_business_split` | ЕЦБ. How much of `new_business` reprices a loan the household already had: `pure_new_eur_m`, `renegotiated_eur_m`, `renegotiated_share_pct`, each half's rate, `renegotiated_share_by_period` from 2020-01, and `basis`, the `IR_BUS_COV` partition the split gate holds. |
| `lending_limits` | For the entry in force on `as_of`: `effective_from`, `ltv_max_pct`, `dsti_max_pct`, `maturity_max_years`, `deviation_allowance_pct_of_prior_quarter`, `min_down_payment_pct` (100 − LTV), `prudent_dsti_pct` 30, `observed_weighted_avg_dsti_pct`, `dsti_income_basis`; and `next`, the same block for the entry that replaces it, while the table holds one dated ahead. The figures are in [`legislative.md`](./sources/legislative.md). The deviation allowance is БНБ's fourth cap and no site surface reads it: a reader auditing the other three against the decision meets a fourth there, so the enumeration carries it rather than the payload dropping a correct field for tidiness. |

Every `_role` string is in the payload on purpose: the three rates answer three
different questions, and the file has to say which is which to someone reading
it without this document.

**The three numbers must never blur in the UI:**

| Shown as | From | Label the user reads |
|---|---|---|
| The default rate in the input | `new_business.value_pct` (charge-free), or `early`'s when it is newer | "ЕЦБ · new home loans", or "БНБ · …" |
| Sub-caption under it | `new_business.aprc.value_pct` | "with the loan's charges (APRC/ГПР)" |
| Learn-more only | `outstanding_stock.value_pct` | "БНБ · loans already being repaid" |

The three sit within a point or so of each other, which is why the labels carry
the work: a reader who reads one as another is out by the fees or by a decade of
older lending, and nothing on screen would look wrong.

The default is the **charge-free rate, not the APRC**: the annuity formula needs an interest
rate. The fallback chain in `data.js#mortgageDefaultRate` is
`new_business → outstanding_stock → no rate`. Tier 2 answers a different
question, so the returned `label` re-captions the UI rather than letting it pass
for "the rate"; with neither, the page asks for the rate the reader was offered.

---

## Query examples (curl debugging)

The actual URLs the connectors send. Each carries a trap; the rest are
mechanical variations.

```bash
BASE=https://ec.europa.eu/eurostat/api/dissemination

# HICP rate and index — ONE unfiltered call each for the whole BG slice.
# Adding coicop18=A+B would return an EMPTY cube with HTTP 200.
curl -sS "$BASE/statistics/1.0/data/prc_hicp_minr?format=JSON&lang=EN&geo=BG&unit=RCH_A&lastTimePeriod=12"
curl -sS "$BASE/statistics/1.0/data/prc_hicp_minr?format=JSON&lang=EN&geo=BG&unit=I15&sinceTimePeriod=2003-01"

# Item weights — prc_hicp_iw (ver.2, dim coicop18). NOT prc_hicp_inw: that is
# the archived ver.1 cube, 12 divisions, no CP13.
curl -sS "$BASE/statistics/1.0/data/prc_hicp_iw?format=JSON&lang=EN&geo=BG&lastTimePeriod=1"

# When a Eurostat dataset 404s: LIST THE CATALOGUE, never guess the new code.
curl -sS "$BASE/catalogue/toc/txt?lang=en" | grep -i prc_hicp

# ECB MIR — the key goes in the PATH. Sanity check: ONE series, ~14 KB. Megabytes
# means the filters went in the query string and this is the entire MIR flow.
curl -sS 'https://data-api.ecb.europa.eu/service/data/MIR/M.BG.B.A2C.A.R.A.2250.EUR.N?format=jsondata&startPeriod=2020-01' \
  | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["dataSets"][0]["series"]), "series")'

# Enumerate every series BG actually has, when a key stops resolving.
curl -sS 'https://data-api.ecb.europa.eu/service/data/MIR?format=jsondata' > mir.json
python3 - <<'EOF'
import json
d = json.load(open("mir.json"))
dims = d["structure"]["dimensions"]["series"]
for k in d["dataSets"][0]["series"]:
    key = [dims[i]["values"][int(x)]["id"] for i, x in enumerate(k.split(":"))]
    if key[1] == "BG" and key[3] in ("A2C", "A22"):
        print(".".join(key))
EOF

# BNB housing-loan XLSX (needs the TLS fix above)
curl -sS -O https://www.bnb.bg/bnbweb/groups/public/documents/bnb_download/s_ir_loan_oa_hh_bg.xlsx
```

Other datasets take the same Eurostat shape with their own dimensions:
`earn_ses_monthly`
(`nace_r2=B-S_X_O&isco08=TOTAL&worktime=FT&age=TOTAL&sex=T&lastTimePeriod=1`),
`une_rt_m` (`sinceTimePeriod=2000-01`).

> **Probe protocol, especially for BG.** Before assuming any Eurostat series
> works for Bulgaria, `curl` it with `geo=BG` and check `len(payload.value) > 0`.
> A 200 with `value: {}` is a *failure*, not a pass.

## Working with a new upstream

**Everything below is how, not whether.** Whether a source is worth adding is a
product question; this section is the method for the ones that are, learned from
the connectors that ship.

### How to probe

Learned by getting it wrong; follow it.

- **Use `curl`, not a headless fetcher.** Bulgarian sites that answer plain curl
  with 200 return 403 to some library user-agents. `kolkostruva.bg` is the
  proven example.
- **Always send** `-A "Mozilla/5.0 (Vyarno.bg data pipeline)"`.
- **Probe sequentially.** Parallel output interleaves and becomes unreadable.
- **Cheap existence checks:** `curl -r 0-0 -o /dev/null -w "%{http_code}"` —
  a range request confirms a 20 MB file exists without downloading it (`206`).
  Add `-D -` and the `Content-Range: bytes 0-0/TOTAL` header gives the full size
  for one byte of transfer.
- **Read `robots.txt` first, always.** Record it verbatim with the date.
- **A 200 with an empty or challenge body is a failure, not a pass**
  (§"Body-checked link validation"). `mi.government.bg` returns 200 with 364
  bytes: a stub, not
  a dataset.
- **Never guess filenames.** НСИ's directory listing 403s and invented names
  404. The catalogue must be *found* — for НСИ it is
  `nsi.bg/bg/content/2222/статистически-данни` → topic pages → the XLSX names.
- **A portal's self-description is evidence of what it was set up under, not of
  what governs it now.** `kolkostruva.bg/about` cites the superseded ЗВЕРБ
  чл. 55б and says nothing about ЗЗП чл. 68п replacing it. Check legal basis
  against Държавен вестник.

### Tell the three failure modes apart

They mean different things and misfiling one writes off a reachable source.

| Symptom | Meaning |
|---|---|
| `403` + a tiny `iso-8859-1` Apache body | site-level datacenter-IP block |
| Redirect to `/__superjs/challenge` or similar | JS bot challenge → **stays blocked**, by policy |
| `curl: (56) CONNECT tunnel failed, 502` | **our** network, not the site → re-probe from elsewhere |

### Where you fetch from is part of the connector's design

A large share of Bulgarian infrastructure serves datacenter IPs differently from
ordinary ones — `имот.bg` is not a special case; `data.egov.bg`, the national
open data portal, behaves the same way. A source that answers from a laptop in
Sofia and times out from a cloud runner is not broken, and recording which is
which saves the next person re-probing it.

So a new connector records the kind of connection it needs, the same way it
records its endpoint. `city-price` needs an ordinary Bulgarian one, which is
why it is refreshed from a person's machine rather than on a timer, as
`make refresh-local` (`local-development.md`). `payroll` has a runner's
schedule, on the last four days of a month and the first three of the next,
and the same command for when ДВ refuses that runner.

### The seven fetch plans

Every probed source classifies into exactly one. A new connector should look
like the others in its class rather than inventing a shape.

| Plan | Shape | Example |
|---|---|---|
| `dated_url` | URL contains a date; iterate the calendar | КЗП daily prices |
| `direct_file` | One stable URL, contents replaced in place | EU Oil Bulletin weekly |
| `index_then_files` | Fetch an index, discover filenames, fetch those | НСИ timeseries |
| `paged_table` | Paginated listing, N pages | КЕВР decisions |
| `session_form` | Needs a cookie / ViewState handshake first | НСЦРЛП medicines |
| `tokened_api` | Parameterised API, credential required | ENTSO-E |
| `remote_collector` | Only reachable from Bulgarian egress | `data.egov.bg` |

### Checklist for adding a connector

**In one commit, or it does not ship.** Traced end to end against `nsi-housing`;
every row is a place that arm appears. The right column is what goes red if you
skip it — **"nobody"** means the step is on you and on review, and those are the
rows a connector-shaped change actually forgets.

| # | Step | Caught by |
|---|---|---|
| 1 | `pipeline/src/vyarno_pipeline/sources/<name>.py`, following its fetch plan above | nobody |
| 2 | A builder in `transform.py` — reshape only, no network and no gates | nobody |
| 3 | A gate in `validate.py`. **A payload with no gate is a number nobody checks** | nobody |
| 4 | `<NAME>_FILE` and its writer in `publish.py`, with `source_url`, `as_of` and `notes` | `test_published_contracts.py` on the envelope |
| 5 | `_refresh_<name>` in `cli.py`, the `click.Choice` entry, **and the `--source all` branch** | `test_cli_dispatch.py#test_source_all_runs_every_one_of_them` |
| 6 | A line in `ARMS`, one in `ARM_PAYLOADS` and the arm's gates in `ARM_GATES` (`pipeline/tests/test_cli_dispatch.py`) | nobody for `ARMS`, and an unlisted arm is worse than untested: the fixture patches what it names, so the arm RUNS against its live upstream inside an offline suite. Once it is in `ARMS`, `test_every_arm_calls_the_gates_the_table_gives_it` fails until `ARM_GATES` matches the gates its body calls |
| 7 | `release_calendar.py` — a `Release` per upstream cube or file in `WATCHED`, or an entry in `NOT_WATCHED` saying why polling it says nothing. Then `vyarno-pipeline export-calendar --out ../data/release_calendar.json`, the copy `/kalendar/` reads | `test_release_calendar.py#test_every_arm_is_watched_or_says_why_it_cannot_be`, and `#test_the_page_reads_the_windows_this_table_declares` for the copy |
| 8 | A `BACKSTOP` cron, firing **after** that arm's window has closed | `test_every_arm_has_a_backstop`, `test_a_backstop_fires_after_its_arm_s_window_has_closed` |
| 9 | `.github/workflows/refresh-<source>.yml`, its `schedule` equal to `BACKSTOP[source]` | `test_each_arm_carries_the_backstop_the_calendar_gives_it`, and the workflow↔`click.Choice` reconciliation in `test_cli_dispatch.py` |
| 10 | Run the arm; commit the payload in `data/published/` | the `data` job in `ci.yml` |
| 10a | The payload in `audit_book.py#AUDITS`: the cell behind every number, written from the publisher's own table and not copied from the connector | `test_audit.py#test_every_published_number_has_a_publisher_or_a_sum_behind_it` for a number left out. A cell copied wrong is `make audit`'s to find |
| 11 | A row in `site/src/lib/payloads.js` — `key`, `file`, `pages`, `cadenceDays`, `name`, `feeds`, `refPeriod`, and `essential` for a page that is about this file and would have nothing to say without it | `verify_data_contracts.mjs` §"every payload the SPA loads exists in data/published" and §"every payload's refresh fires at least as often as the cadence it is judged by" |
| 12 | A fallback chain in `data.js` — **only if** the payload needs one. `loadAll` derives from the manifest, so an ordinary payload needs no edit here | nobody |
| 13 | The `view/` module that reads it, plus `site/scripts/verify_view_<stem>.mjs` named in `package.json` | `verify_suites.mjs` |
| 14 | The component that renders a figure from it | `verify_data_contracts.mjs` §"every manifest payload feeds a figure, not just a row in the freshness panel" |
| 15 | Copy in **both** languages — `content.js`, or the inline `.l-bg` / `.l-en` spans on `/market/` and `/credit/`. A missing string renders as a blank line, not a fallback | `verify_copy.mjs` |
| 16 | The licence quoted **verbatim, in the original language, and dated** in [`legal.md`](./legal.md), plus an entry in `site/src/lib/legal.js#UPSTREAMS` | `verify_legal.mjs`, which fails when the sources page and the footer disagree |
| 17 | The footer attribution, if the publisher is new — a licence condition of several of them, not decoration | `verify_legal.mjs` §"the footer credits every upstream the pipeline pulls from" |
| 18 | A row in the index above, and a section in that publisher's `docs/sources/` doc | `verify_docs_map.mjs` §"every connector has a doc under docs/sources, and every doc is indexed", both directions |
| 19 | Raise a floor in `site/scripts/check-test-floors.mjs` if a suite grew past a fifth | `check-test-floors.mjs` itself |

Steps 11 onward are where this crosses out of `pipeline/`, and they are the ones
that get forgotten: everything up to 10 can be run and reviewed without the site
being opened once, and it leaves a payload that is committed, gated, attributed
and read by nothing.

### The other recurring moves

Each is the same shape — the owner first, then its suite. The long form is the
doc named in the middle column.

| The move | Touch, in order | Never |
|---|---|---|
| Change a formula | [`math.md`](./math.md) → `site/src/lib/mirror.js` → `verify_mirror_math.mjs` | put arithmetic in a component or a `$derived` |
| Change the gross↔net payroll math | [`math.md`](./math.md) §"Gross ↔ net (BG payroll)" → `mirror.js` → `verify_net_salary.mjs` | land it in `verify_mirror_math.mjs`: only the round-trip property there catches the piecewise inverse |
| Change which number feeds a formula | [`site.md`](./site.md) §"The five-layer split" → the `view/` module for that subject → `verify_view_<stem>.mjs` | wire it inside a `$derived`, or in `calculator.svelte.js` |
| Write a sentence with a figure in it | the payload's figure through a `view/` module → `lib/words.js` for which way it went, a list or a count → `verify_worlds.mjs`, which draws it from figures that are not today's and says what to do when it stops one | type the figure, the direction, the year or who is first; print a sentence whose figure is null |
| Add a page | `<path>/index.html` and `en/<path>/index.html` under `site/`, both in `vite.config.js` → `src/<Page>.svelte` and a bootstrap ending in `swap.js#showPage` → `prerender.mjs#PRERENDERED` → `payloads.js`, `pages` and `essential` → `nav.js`, `visit-words.js`, `gen-sitemap.mjs`, `gen-jsonld.mjs`, `make-cards.mjs`, `public/_headers` and `public/llms.txt` → a row in `verify_static_assets.mjs#ENTRIES`, which its rules for a head, a card, a cache line and a twin loop over. On you: that row, the predicate in `render-harness.mjs`, the route in `check-live-headers.mjs`, and what a reader types there in `verify_worlds.mjs#typedOn` | give it a list of pages of its own, or leave `typedOn` out where it has fields: the page is then read under other figures and its answers are not |
| Change the chrome every page carries | `site/src/lib/nav.js` for which answers it names, `SiteHeader.svelte` or `SiteFooter.svelte` for how → `verify_render_nav.mjs` / `verify_render_layout.mjs` / `verify_render_shell.mjs` | let a page write its own masthead or footer, or a list of pages of its own |
| Retarget an existing upstream | the connector → its gate → this file's section for it → [`legal.md`](./legal.md) if the terms differ → `release_calendar.py` if the release moves | leave the old dataset id in a citation: a dataset that sounds right puts no figure on the page |
| Enter a publisher's days for the next year | Open the four pages under `release_calendar.py#CALENDARS`, extend the tables below it and move each `read` → `HAND_READ`'s row a year on → `vyarno-pipeline export-calendar --out ../data/release_calendar.json` | fetch a calendar, or drop a wide window because its days are named: they run out |
| Change a release window | `release_calendar.py` — widen `days`/`bands`, restate `observed` as the instant somebody watched → `vyarno-pipeline export-calendar --out ../data/release_calendar.json`, which `/kalendar/` reads. A release that carries the period before last, or is out before its own is over, says so in `site/src/lib/view/releases.js#LANDS` | trim a window to the one release that was seen; a probe costs one request and a closed window costs a period |

## Cross-references

- [`architecture.md`](./architecture.md) — how these sources feed the bake
- [`math.md`](./math.md) — the provenance contract
- [`validation-gates.md`](./validation-gates.md) — how drift is caught
- [`legal.md`](./legal.md) — what each publisher permits
- [`local-development.md`](./local-development.md) — running the pipeline against live upstreams
- [`site.md`](./site.md) §"`src/lib/payloads.js` — the manifest" — what a payload has to declare before a page can read it
