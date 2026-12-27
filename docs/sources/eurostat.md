# Eurostat — `sources/eurostat.py`

Prices, wages, jobs and the property market. Every HICP claim traces to a cube
named here, and the scope reads are quoted verbatim and dated because none of
them is in the machine-readable response.

[`data-sources.md`](../data-sources.md) is the index, the cross-cutting rules and
the checklist for adding a connector. **Never join a multi-value filter with
`+`** — the rule, what it costs and the two forms that work are §"Multi-value
filters return nothing" there.
Every request carries `sources.USER_AGENT`
([`data-sources.md`](../data-sources.md) §"Who is asking, and how often"), and
every answer leaves the cube's own `updated` with `stamps.note`: it is the same
whatever the query filters on, so the watcher can compare it with its probe's.

## `prc_hicp_minr` — the rate and the index, one cube

| Connector | Query | Notes |
|---|---|---|
| `fetch_hicp_rates_bg` | `geo=BG&unit=RCH_A&lastTimePeriod=12` | `RCH_A` is the published annual rate of change. The cube also carries `RCH_M`, `RCH_MV12MAVR`, `I15`, `I25` — ignored. |
| `fetch_hicp_rate_history` | `geo=BG&coicop18=TOTAL&unit=RCH_A&sinceTimePeriod=2020-01` | The all-items rate for every month since `RATE_SINCE_YEAR`, for `hicp_headline.json#rate_by_period`. A call of its own because `fetch_hicp_rates_bg` reads each code's newest month, and a longer window would hand it the last reading of a code Eurostat has dropped. |
| `fetch_hicp_index_bg` | `geo=BG&unit=INDEX_UNIT&sinceTimePeriod=HEADLINE_SINCE_YEAR-01` | `INDEX_UNIT` is `I15` (2015=100). Values are unscaled and every site figure is a ratio of two of them, so the unit moves no rendered number — but `INDEX_BASE_YEAR` and `api_url_index` must move with it. |

- **`coicop18`** is the ver.2 dimension name; the connector normalises
  `TOTAL ↔ CP00`.
- **The index reaches 1996-12, and the basket's rows are kept from
  `INDEX_SINCE_YEAR`, which one group sets.** Probed per code 2026-08-21: TOTAL, all 13 divisions and 43
  of the 46 groups carry BG from 1996-12; `CP12`, `CP121` and `CP133` start
  1999-12, `CP063` and `CP098` 2000-12, and **`CP122` (banking and financial
  services) 2003-12**. Gate 5 demands every offered year of every code because
  the SPA's detailed mode divides by a group's own index, so the shallowest one
  is the floor. The constant carries the second reason it may not go much
  deeper: Bulgaria's 1996-97 hyperinflation is in this series, and December 1996
  reads 7,28 against 2026-07's 149,73.
- **`hicp_headline.json` goes back to `HEADLINE_SINCE_YEAR`, 2000, and no
  further.** It answers what a sum of that year is worth, so what limits it is
  the money and not the cube. The lev was redenominated on 1999-07-05, a
  thousand old for one new: a sum remembered from 1999 can be in either, and
  the wrong guess is wrong by a thousand. 2000 is the first whole year in one
  lev, the one 1,95583 converts, and it leaves out the hyperinflation, which took
  the index from 7,28 to 47,15 between the Decembers of 1996 and 1997.
- **`everyday` is two more rows of the same cube** (`EVERYDAY_CODES`), for the
  same years: `CP0111` cereals and cereal products, `CP0722` fuels and
  lubricants for the car. Read per code 2026-12-22: both carry BG from 1996-12.
  Bread on its own (`CP01113`) starts 2012-12, so the row is the class bread is
  in and the page names it as that. Both are indices. No Eurostat cube gives a
  price in money for either, so none may be printed.
- **`rents` is `CP041` for every month since `RENTS_SINCE_YEAR`**, 2010, off the
  index call above. `/market/` draws it beside the home price index, and
  `/naem-ili-pokupka/` compares its newest month with the same month 5, 10 and
  15 years back, which is what sets the year. Read 2026-12-27: no month missing.
- Rate and index come from the same cube at the same publication, so
  `annual_rate_pct`, `latest_index` and the headline share the latest month.
  `hicp_headline.json` cites its two extracts as `api_url` and `api_url_index`,
  at `coicop18=TOTAL`: `CP00` is our alias and Eurostat return nothing for it,
  so `transform.py#headline_api_urls` is the one place the code is written.
- **The flash release breaks that, on purpose.** Eurostat publish BG's all-items
  rate about two weeks ahead of the rest of the cube: at `unit=RCH_A` the flash
  month carries TOTAL and nine aggregates and no `CPnn` at all, and at
  `unit=I15` nothing. So the freshest CP00 rate can be a month ahead of every
  other figure. `cli.py#_refresh_hicp` detects it from the cube, publishes
  `hicp_headline.json` alone with `is_flash: true`, and leaves
  `hicp_categories.json` and `hicp_items.json` untouched until the full release. Gate 7 refuses a
  headline whose flag and whose two months disagree.
- **`_require_codes` is what makes the unfiltered fetch safe**: every code we
  intend to publish must be present or the fetch raises, so a truncated or
  reshaped response fails loudly rather than publishing a partial basket.

## The newest period is the cube's, not Bulgaria's

`lastTimePeriod=1` asks for the newest period of the whole cube, and Eurostat
load the members one by one: on 2026-12-23 `ilc_lvho02` answered 200 with an
empty `value` for Switzerland, whose 2024 was whole, because others had a 2025.
So the three cubes read at one annual period (tenure, the pay survey, the basket
weights) are asked for five and read at the newest that carries every code the
payload needs (`_newest_filled`), and a published `api_url` names that period.
Asked the other way, one country's early survey stops every quarterly price in
the house-market arm.

## `prc_hicp_iw` — basket weights (ECOICOP ver.2)

`geo=BG&lastTimePeriod=5`, read at the newest whole vintage (§"The newest
period is the cube's, not Bulgaria's"). 5D cube `freq × coicop18 × statinfo ×
geo × time`, one `statinfo` member (`IW`). Values are **per-thousand** (CP01..CP13
≈ 1000, TOTAL = 1000); the CLI divides by 10. The dimension is `coicop18`, the
same one `prc_hicp_minr` uses, and that is what lets a weight and a rate for one
code be about the same bucket.

**A weight is a share of what all households spend, not of what one of them
does.** `prc_hicp_esms`, read 2026-08-13: «The main data source for the HFMCE
used for the compilation of the weights are National Accounts data (from y-2 or
y-1) further complemented with data from the Household Budget Survey», where
HFMCE is «household final monetary consumption expenditure» for the country. The
aggregate is spending-weighted, so a household spending twice as much moves a
weight twice as far — «каква част от парите на средния човек» describes a survey
nobody ran, and the difference between that and the reader's own answer is the
calculator's whole subject. HFMCE «is adjusted to exclude … imputed rentals for
housing», so CP04 is what people pay out and not what an owner-occupier would
notionally pay themselves.

**Who makes the Bulgarian index**, and every surface has to describe the chain
the same way. `prc_hicp_esms` §3.1, read **2026-08-13**: «National HICPs are
produced by National Statistical Institutes (NSIs), while European aggregates
(EU, EA and EEA) are produced by Eurostat.» Eurostat's part is the method and the
audit of it: §6.1 names Regulation (EU) 2016/792 as «the legal basis for
establishing a harmonised methodology», and §11.1 has «Eurostat is checking that
the statistical practices used to compile the national HICP are compliant». So
НСИ collect the Bulgarian prices AND build the Bulgarian index; Eurostat set the
rules, check they were followed, aggregate Europe and disseminate. Copy saying
Eurostat «сглобява» the Bulgarian index credits them with НСИ's work —
`verify_copy.mjs` §"no surface says Eurostat build Bulgaria's index" bans the
construction in both languages.

The connector returns the weight year beside the rows. HICP re-weights every
January, and the new weights come with January's full release: 25 February 2026,
24 February 2027. Until that day the divisions published are December's, on
December's weights. Should the rates load before the weights on it, the chain
gate fails the publish rather than mixing vintages, and the arm runs again.
History runs 1996→ on ver.2, back-recalculated, so the whole index history
reconciles on one classification.

**Do not use `prc_hicp_inw`** — the archived ver.1 cube: 12 divisions, no CP13,
CP12 means "Miscellaneous goods and services", keyed by `coicop`, HTTP 400 for
`coicop18`. Joining it to the ver.2 rate cube puts one bucket's weight beside
another bucket's rate.

## ECOICOP level 2 (groups)

Both cubes carry a division plus one digit (`CP011` Food, `CP072` Operation of
personal transport equipment). The SPA's detailed mode renders these, so the
pipeline publishes them under `categories[].groups[]` with the same fields a
division gets. The set is **discovered from the weights cube at refresh time**
(`group_codes_in_basket`), never hardcoded — it is country- and
vintage-specific. Not every BG group carries a non-zero weight, and the ones that
do not have no published rate either. Group weights must sum to their parent
division's weight (gate 4).

The calculator's basket stops here. Level 3 and below are below the resolution of
anyone's memory of their own budget, so a slider per class would turn a guess
into data and make the result less accurate rather than more. They are published
for reading, in `hicp_items.json` below, and never as basket rows.

## Every item — `hicp_items.json`

`hicp_items.py#build_items`, inside the `hicp` arm and off the same three
fetches. **An item is every `CPnn…` code `prc_hicp_iw` weights above zero for
BG this year**, at every depth: 374 at the 2026 vintage, 13 divisions, 46
groups, 110 classes, 197 subclasses and 8 HICP-only six-digit splits (bread
apart from other bakery products, the meats by animal, olive oil, potatoes).
Probed 2026-12-20: every weighted code has an index at the release month and
no unweighted code has one, so the weights cube is the list. Beside them,
`total` (CP00) and three of Eurostat's special aggregates in the pairs that
split the basket: `GD`/`SERV`, `NRG`/`TOT_X_NRG`, `AP`/`TOT_X_AP`.

- **`index_by_year` is every December from `ITEMS_INDEX_SINCE_YEAR` (2020)
  the series reaches, and nothing is filled.** 370 of the 374 reach 2020;
  `CP01169` starts 2024-12, `CP13303` 2022-12, `CP0947`/`CP09470` (games of
  chance, new in ver.2) 2025-12.
- **`index_reference_period` is the month a row's index reads 100, where
  the envelope's `index_base_year` is not true of it.** Eurostat label every
  `I15` reading "2015=100", and a series they open after 2015 reads 100.00 in
  its first month under that label (fetched 2026-12-20: `CP0947` 2025-12,
  `CP13303` 2022-12, both 100.0 on `I15`, and `CP13303` 91.57 on `I25`). So
  `build_items` writes the field where a series opens after the cube's first
  month and after the base year's December at exactly 100, and only there:
  `CP07412` couriers 2016-12, `CP01142` skimmed milk 2017-12, `CP13303`
  2022-12, `CP0947`/`CP09470` 2025-12. `CP01169` opens at 134.39, linked to the
  base, and carries none. The recorded fixture starts at 2020-12, so it shows
  the last three. Ratios inside one row are the same either way; the field is
  for the page and the file that print a level beside its base.
- **`annual_rate_pct` is null where the series is younger than a year**, and
  the row then carries no `api_url`: Eurostat publish no `RCH_A` for games of
  chance yet, and a link to an empty extract is not a citation.
- **A single-child family often repeats its parent.** 84 codes have one child
  of the same weight. In 72 the two series are identical reading for reading
  (`CP0947` and `CP09470`), and the page shows that bucket once; in the other 12
  their histories differ (`CP095` reads 122.26 at 2026-11, `CP0951` 123.40), so
  both rows stay. Both codes are Eurostat's and both are published.
- **Not every split covers its parent.** `CP011513` olive oil is 1.1‰ of the
  basket under vegetable oils' 3.51‰; the HICP publishes the one oil and not the
  rest, so the weights gate holds splits to "no more than the parent".
- **What `AP` means**, from `prc_hicp_esms`, read 2026-12-20: administered
  prices are those «set or affected by decisions of government bodies» in each
  country. It is Eurostat's classification of Bulgarian items, not ours.
- **The flash leaves it alone.** It carries no item, so the arm writes the list
  on a full release only, at the headline's month.

## ECOICOP ver.2 in Bulgarian — `ecoicop_bg.py`

**The Bulgarian names are the regulation's.** ECOICOP ver.2 is Annex I to
Commission Delegated Regulation (EU) 2024/3159, and the Bulgarian Official
Journal prints a name for each of its 509 codes. Eurostat's API has no Bulgarian
(`lang=BG` is a 400 and the `COICOP18` codelist carries de/en/fr), so
`ecoicop_bg.py#ECOICOP2_BG` is that annex verbatim, less the durability tag
(«(НДТ)», «(У)»…) and the final row's full stop. It is fetched from the
Publications Office's Cellar (`REGULATION_BG_XHTML`), because EUR-Lex answers a
script with a 202 and an empty body; `test_ecoicop_bg.py` holds the table to the
recorded annex and the `-m live` probe to the live one.

**Ours, and marked so**: the eight six-digit splits the regulation does not
reach (`HICP_SPLITS_BG`, translated from Eurostat's label in the annex's own
wording for the parent) and the aggregates' names. Each row says which with
`names_ours`, because Eurostat's reuse terms require a translation to be stated
to the reader ([`legal.md`](../legal.md) §"The ECOICOP names").

**What a class holds is in the UN's notes to COICOP 2018**, the parent of
ver.2 with the same codes: the
[pre-edited white cover](https://unstats.un.org/unsd/classifications/unsdclassifications/COICOP_2018_-_pre-edited_white_cover_version_-_2018-12-26.pdf),
read 2026-12-23. The annex names an «other» class and stops, so a plain name for
one is written from those notes: 01.1.6.5 is grapes, melons and kiwis, 05.6.2.9
carpet cleaning and pest control, 13.9.0.9 lawyers, certificates and funerals,
and 08.3.9.2 cable and satellite TV before streaming. Sockets are 04.3.1.1 and
not 05.5.2.2. НСИ publish no list of the goods they price inside each class.

## `earn_ses_monthly` — the ladder's shape

`geo=BG&nace_r2=B-S_X_O&isco08=TOTAL&worktime=FT&age=TOTAL&sex=T&lastTimePeriod=5`.
Multi-dimension **single-value** filters work together. `indic_se` carries the
four points we use — `D1_E_EUR`, `MED_E_EUR`, `MEAN_E_EUR`, `D9_E_EUR`, gross
EUR per month. That is the correct unit, individual employee gross earnings, but
SES is 4-yearly, so it is stale in level and used only for the shape.
`fetch_ses_earnings_bg` reads the newest wave carrying all four and raises where
none does. The payload publishes that request with the wave named in place of
the window as `shape.api_url`, so the link goes on returning the
four figures after the next wave, and the population below as
`shape.population`.

**That slice is narrower than "what people earn in Bulgaria", and the caveat has
to name all of it.** `earn_ses_main_esms` §3.5–3.6, read 2026-08-13: the survey
«provides information on employees in enterprises with **10 or more employees**»
and «refer to enterprises with at least 10 employees operating in economic
activities defined by **NACE Rev. 2 sections B to S excluding O**». So three cuts
sit between this ladder and the country: full-time only (ours — part-time dilutes
a monthly figure), firms of ten or more, and no public administration, defence or
compulsory social security, plus agriculture which is section A and outside B–S.
`COPY.pctMethod` names the three that are the survey's, one tap down from the
rank; what stays beside the figure is `COPY.pctCaveat`, which is the part a
reader misreads the number without.

**The cadence is legislated, and the legal basis changed on 2026-01-01.**
Regulation (EU) 2025/941 repealed Council Reg (EC) 530/1999 from that date and
carried the survey over unchanged in the respects that matter: its Annex sets
Structure of Earnings at periodicity **"Every 4 years"**, transmission deadline
**T+16 months**, and **first reference period 2026**. So 2026 is a named
requirement rather than an extrapolation from the 2018→2022 gap, and the wave
lands in 2028. BG's waves: 2002, 2006, 2010, 2014, 2018, 2022.

## `une_rt_m` — unemployment, monthly

`geo=BG&sinceTimePeriod=UNEMPLOYMENT_SINCE_PERIOD`, no further filters — the BG
slice is small. The transform pins `s_adj=SA` × `sex=T` × `age=TOTAL` ×
`unit=PC_ACT` and **raises** if that cell is absent.

**The window is the cube's own.** BG runs 2000-01 onward at that cell, 318
months to 2026-06 with no gap, which is what `UNEMPLOYMENT_SINCE_PERIOD` asks
for. It stays pinned rather than dropped so a backfill cannot redraw `/how/`'s
chart with nobody deciding to, and so the verify link beside the figure resolves
to the window the chart was drawn from.

**Eurostat flag 2009-01 `b` — a break in their own series** — and
`status_by_period` carries it to the payload, where `/how/` draws a rule rather
than joining two stretches they declined to call one measurement. The letters
are theirs and gate 9 refuses one outside their vocabulary.

**Why monthly and not `une_rt_a`.** The annual cube publishes one figure a year,
so mid-year its freshest reading is an average of the year before last — over a
year stale, and far enough from the monthly series to change what the page
claims.

**Each pinned dimension has a neighbour that is a different statistic, not a
coarser version of the same one — hence no fallback branch:**

| Dim | Values | Why this one |
|---|---|---|
| `s_adj` | `SA` · `NSA` · `TC` | **`SA`** is Eurostat's headline. `NSA` swings with the season, so a month-on-month read of it measures the calendar; `TC` is a smoothed trend, not an observation. |
| `age` | `TOTAL` · `Y_LT25` · `Y25-74` | **`TOTAL` here IS 15-74**, and that is the metadata's word rather than the label's. `une_rt_m_esms` §3.4, read **2026-08-13**: «For the unemployment rate, only persons from 15 to 74 years of age are used.» There is no `Y15-74` code in this cube — that spelling belongs to `une_rt_a`, and a transform ported across without checking filters to nothing. |
| `unit` | `PC_ACT` · `THS_PER` | **`PC_ACT`** is the percentage of the labour force. `THS_PER` is thousands of people. |

**«Unemployed» is the ILO test, not «has no job».** Same page, §3.4:

> Unemployed persons are all persons 15 to 74 years of age who were not employed
> during the reference week, had actively sought work during the past four weeks
> and were ready to begin working immediately or within two weeks. … Employed
> persons are all persons who worked at least one hour for pay or profit during
> the reference week or were temporarily absent from such work.

Both ends are surprising: somebody who stopped looking is in neither the
numerator nor the denominator, so discouragement LOWERS the rate, and one paid
hour in the week is employment. §3.6 draws the population as EU-SILC does —
«except for persons living in collective or institutional households».
`unemployment.json`'s `notes` carries the definition, because that field's job is
to say what the upstream measures.

**Never fall back to `PC_POP`**, a percentage of the whole population including
everyone outside the labour force: a materially lower number wearing the same
label, which is what makes it tempting when a filter returns nothing. `une_rt_m`
does not carry it, so a fallback reaching for it fails the fetch rather than
mislabelling one.

## The property cubes — `prc_hpi_hsnq`, `prc_hpi_hsvq`, `prc_hpi_q`

Three quarterly cubes fed by НСИ, describing one market from three angles: how
many dwellings households bought, what they paid, and how the price per dwelling
moved. `house_market.json` carries all three.

**What is in them is narrower than "House sales" suggests, and the page's wording
depends on it.** Eurostat,
[`prc_hpi_inx_esms`](https://ec.europa.eu/eurostat/cache/metadata/en/prc_hpi_inx_esms.htm)
§3.4–3.6, read **2026-08-13**:

> The number and value of house sales cover dwellings transacted at national
> level where the purchaser is a household. Transactions between households are
> included. Transfers in dwellings due to donations and inheritances are
> excluded.
>
> The house sales value reflects the prices paid by household buyers and include
> both the price of land and the price of the structure of the dwelling. The
> prices for new dwellings include VAT. Other costs related to the acquisition of
> the dwelling (e.g. notary fees, registration fees, real estate agency
> commission, bank fees) are excluded.
>
> The target universe is all transacted dwellings purchased **at market prices**
> by households regardless of which institutional sector they were bought from
> and of the purchase purpose.

and §3.4 on what "non-market" covers, which is wider than gifts:

> The HPI is based on market prices of dwellings. Non-marketed dwelling prices
> are ruled out from the scope of this indicator. Examples of the later include
> **self-build dwellings, dwellings purchased by sitting tenants at discount
> prices, or dwellings transacted between family members.**

НСИ's own ППЖ metadata (`nsi.bg/metadata/pokazateli-za-prodajbite-na-jilishta-ppj-364`),
read **2026-08-13**, on what is removed before either series is counted:

> Изключени са следните записи: - сделки на държавата и общините; - „непазарни”
> сделки, като наследства и дарения, социални схеми, продажби от съдия-изпълнител
> и др.; - сделки с нежилищни имоти; - продажби от физически лица (домакинства)
> към други сектори.

**"At the price actually paid" is wider than either publisher, and that is the
correction this read produced.** The test is a *market* price: a discounted sale
between relatives has a price actually paid and is excluded, as are social
schemes and court-executor sales. The page therefore says «на пазарна цена» and
names the four exclusions. §3.1 also settles a claim the payload made more
narrowly than the publisher: «The land component of the dwelling is included» —
the whole land component, which is the reading a flat has no room for.

**Three things this read could not settle**, and none may be written up as though
it had been:

- **One deed or one dwelling.** Eurostat's unit is «Number of transacted
  dwellings»; НСИ describe compiling «броя на всички жилищни продажби» over
  transactions that may carry more than one property. Nothing published says
  which a two-flat deed counts as. It does not move `avg_deal_eur` — numerator
  and denominator are over the same set either way — but it is why no sentence
  promises the count and the number of homes that changed hands are the same
  integer.
- **Whether НСИ's price-band trimming reaches the sales series.** Their accuracy
  section states it about the index; whether it applies to the ППЖ count and
  value is not said.
- **Who «сделки на държавата и общините» excludes.** Eurostat scope the universe
  «regardless of which institutional sector they were bought from», so a
  household buying a municipal flat is inside theirs; НСИ list state and
  municipal transactions among the removed records without saying on which side
  of the deal.

**The property register may never be quoted beside these**, and the two are the
same source read differently, which is what makes the comparison tempting: НСИ's
national metadata for the index says «The HPI uses the real transaction prices
registered in Property Register of Registry Agency». The register's «Продажби»
column counts every sale deed — land, garages, shops, offices — and runs far
above Eurostat's dwelling count for the same quarter.

Four traps sit beside the constants that encode them, in `eurostat.py` under its
property-market heading and in `transform.py#PURCHASE_FIELDS`: the purchase code
is `DW_EXST` and a misspelling matches no row behind a 200; the two sales cubes
are published over different windows and the transform pairs them on the
quarters they share; no `sinceTimePeriod` is pinned; and `EUR` is pinned even
though `NAC` currently returns the same figures.

**The rate is read, never computed from the index.** НСИ rebased to 2025=100 from
the start of 2026 under Regulation (EU) 2025/1182 and warn that rates recomputed
across the two bases can differ by rounding. So `annual_rate_pct` is Eurostat's
`RCH_A`, which is also what the cross-publisher gate compares against НСИ's
`HPI_1.3`.

**`price_index.status_by_period` is the INDEX's flags, and the rate carries
none.** Eurostat flag `prc_hpi_q` per unit, and the two do not agree: probed
2026-08-23, `I15_Q` carries `e` at 2005-Q1 through 2009-Q1 while `RCH_A` carries
it at 2006-Q1 through 2010-Q1 — the same seventeen quarters shifted a year,
which is what a year-on-year change does to an estimate flag. The payload
publishes one map and it is `I15_Q`'s.

Nothing is lost that marks a break: `b` at 2015-Q1 and 2022-Q1 and `p` at
2026-Q1 are identical in both units, so every quarter where the publisher
declared a discontinuity carries the same letter in both. What the payload
lacks is the rate's own estimate marker on 2009-Q2..2010-Q1. A second map would be a
schema change, a republish and its own gates for four quarters of a seventeen-
year-old `e`, so this is written down instead, and the page holds the
constraint by drawing the rate only as the newest quarter's cells, never as a
line the index's letters could be hung on.

**The index covers every household purchase, not owner-occupation.** BG's
national metadata, read 2026-08-13: «All transactions are included (both cash and
mortgage) acquired by households regardless of its final use … Luxury properties
are not excluded from the HPI/HSI.» So «цените на сделките» is the right label
and any wording narrowing it to homes people live in is not.

### Why there is no gate on any of this

The obvious guard is a connector-level assertion that a cube's metadata still
says what we relied on. **It cannot be built where the risk is, and the cubes say
so themselves.** Probed 2026-08-13, the two series the average deal divides carry
these labels and nothing else:

| Cube | Dataset label | Unit label |
|---|---|---|
| `prc_hpi_hsnq` | House sales - number and index, quarterly data | `NR` → **Number** |
| `prc_hpi_hsvq` | House sales - value and index, quarterly data | `EUR` → **Euro** |

Every claim above — the purchaser is a household, the price is a market price,
VAT is in and the notary is out, the two series cover one population — is absent
from that. «Number» and «Euro» are compatible with any two cubes in the
catalogue, so a guard over the machine-readable metadata would pass unchanged
through the exact failure this section exists to catch, and would put a green
check beside "definitions verified". A hash over the ESMS page fails the other
way: Eurostat revise that prose without versioning it, so the guard goes red on a
typo fix and the next person raises the tolerance until it is off.

`ilc_lvho02` and `cens_21dwob_r3` **do** carry their meaning in their own labels
and could be gated. It is still not worth doing: they are the two where the wrong
reading is already refused by a pinned dimension, and a guard whose coverage is
the easy fifth certifies the whole while watching none of the part that moved.

**So this stays a dated read, the pattern [`legal.md`](../legal.md) uses for
licence terms.** Re-read it when a connector is retargeted, when a payload's
shape changes, or when a claim on a page is being written from a cube's title —
which is how the wrong ones got written. The cost is that nothing fails when an
upstream re-scopes a series between reads; that is stated here rather than
papered over, and no cheaper guard removes it.

### Bulgaria against the EU — the same two indices for every member

`house_market.json` reads `prc_hpi_q` and `tipsho30` a second time, for every
member state and for `EU27_2020` and `EA21`, so a page can rank Bulgaria on a
year, five years and since the base year. Probed **2026-12-20**:

- **26 of the 27 members.** Neither cube carries Greece, so `EL` is requested
  and comes back absent; `HOUSE_EU_NOT_PUBLISHED` names it with that reason and
  is the only exemption the presence check allows. The day its index arrives the
  block carries it and `not_published` stops naming it. Every other member and both
  aggregates carry every quarter from 2015-Q1 to 2026-Q2.
- **The fixed aggregates, not `EU` and `EA`.** Those two codes follow the
  membership of the day, so a comparison drawn under them changes country set
  at an enlargement without changing label. `EA21` is the euro area with
  Bulgaria in it.
- **One request per cube, by repeating `geo=`**
  ([`data-sources.md`](../data-sources.md) §"Multi-value filters"), from the
  base year's first quarter. The window is a selection the modification notice
  names; every change a page ranks on starts inside it.
- **The rate is `RCH_A` at one named quarter**, the one Bulgaria's series in
  the same response ends at, so the published query keeps returning the
  figures after the next release. Computed from the index instead, the 1-year
  change missed Eurostat's rate by up to 0.048 pp across the 28 at 2026-Q2,
  which is enough to swap two neighbours in a ranking.
- **The deflated index can trail the nominal one by a month.** The 2026-Q1
  pair landed together on 2026-07-02; for 2026-Q2 `prc_hpi_q` moved on
  2026-10-01 and `tipsho30` on 2026-11-03. The two blocks carry their own
  quarters and a page reads each at its own newest.
- **Flags are per country**, in `status_by_geo`: at 2026-Q2 fifteen members
  carry `p`, and Bulgaria carries its own `b` at 2015-Q1 and 2022-Q1.

### Supply — `sts_cobp_q`, `sts_cobp_a`, `sts_copi_q`

`house_market.json → building_permits, construction_cost`: how many new
dwellings were given a building permit, and what building them costs. Both are
short-term business statistics on a 2021 base. `fetch_construction_bg` makes
three requests, each repeating `unit=`. Probed **2026-12-20**:

| Cube | Slice | Bulgaria carries |
|---|---|---|
| `sts_cobp_q` | `indic_bt=BPRM_DW`, units `I21` + `PCH_SM` | 2000-Q1 to 2026-Q3; the rate from 2001-Q1 |
| `sts_cobp_a` | `indic_bt=BPRM_DW`, units `THS` + `I21` | the count 2005–2025, the index 2000–2025 |
| `sts_copi_q` | `indic_bt=COST`, units `I21` + `PCH_SM` | 2003-Q1 to 2026-Q3; the rate from 2004-Q1; `p` on every quarter from 2024-Q1 |

All three at `cpa2_1=CPA_F41001_X_410014` and `s_adj=NSA`.

- **Dwellings, not buildings or floor area.** `BPRM_DW` counts dwellings;
  `BPRM_SQM` is useful floor area. A permit is a plan: the dwelling may be
  built years later or never, so the page may call it a pipeline and not a
  completion.
- **`CPA_F41001_X_410014`, residential buildings except residences for
  communities.** Bulgaria publishes three residential codes: this one, and its
  split into one-dwelling and two-and-more-dwelling buildings. `CPA_F41001`
  would add dormitories and care homes back in; Bulgaria does not publish it.
  The cost cube carries this one code and no other.
- **Not seasonally adjusted.** For Bulgaria the `SCA` series carries `I15`,
  `I21` and `PCH_PRE`, and no `PCH_SM`, so a query that drifted to it fails
  `_require_periods` on the missing unit. The raw quarters also add up to the
  annual count, which is what lets the gate hold the two cubes together.
- **`COST`, not `PRC_PRR`.** The cube's output-price cells for Bulgaria equal
  `COST` to the decimal at every one of the 95 quarters, flagged `i` up to
  2023-Q4: Eurostat's imputation, not a second measurement.
- **The thousands are what a reader can picture.** The annual cube is the only
  one with a count: 49.8 thousand dwellings permitted in 2025, the most since
  2007's 64.2 thousand and nearly five times 2012's 10.6. The quarterly index
  is what dates the turn: 2026-Q3 is 36.3% below 2025-Q3.
- **Watched by Bulgaria's own period.** Each cube is one table for every country
  and is re-loaded as any of them reports; its `updated` moved on 15, 16, 17, 18
  and 23 December 2026. So the stamp starts the arm only once Bulgaria's cell
  carries a period we do not publish (`release_calendar.py#Release.ours`).
- **НСИ have the permits first**, a month after the quarter, and the page reads
  the newest quarters off theirs (`docs/sources/nsi.md` §"Building permits").
- **No monthly series for Bulgaria.** The monthly STS cubes carry none, so
  quarterly is the finest grain there is.

## The structure cubes — `ilc_lvho02`, `cens_21dwob_r3`, `ilc_lvho07a`, `tipsho60`, `ilc_lvho05a`, `ilc_lvps08`, `demo_r_pjanaggr3`, `demo_gind`

Seven cubes on four clocks, which is why they are a second payload rather than
more keys on the first: a freshness row cannot honestly date an annual EU-SILC
survey and a census snapshot at once, the 2026 edition of the price-to-income
ratio landed five months after the survey's, and each 1 January's population
lands the spring after.

The first three each cross several dimensions and each has a wrong `TOTAL` that
returns 200. Tenure is a seven-way split crossed with household composition and
poverty status, so `hhcomp=TOTAL` and `rskpovth=TOTAL` are the whole population;
the census splits by occupancy **and** building type, so `building=TOTAL` is what
"all dwellings" means; overburden is crossed with age, sex and poverty status,
and the below-poverty slice runs several times higher than the headline.

**What the first three measure**, quoted, because three of the four sentences on
`/market/` describing them were written from a cube title and two were wrong. All
read **2026-08-13**.

- **Every EU-SILC cube here is a share of the population in PRIVATE households**,
  not of everybody in the country.
  [`ilc_sieusilc`](https://ec.europa.eu/eurostat/cache/metadata/en/ilc_sieusilc.htm)
  §3.6: «The reference population of EU-SILC is private households … **Persons
  living in collective households and in institutions are generally excluded from
  the target population.**» That is the same boundary the census draws in the
  other direction — its «колективни жилища» are what EU-SILC leaves out — so the
  two sections have to say it in the same words or the page contradicts itself.
- **Tenure exhausts its base.** `ilc_lvho02`'s label is «Distribution of
  **population** by tenure status, type of household and income group» and its
  `tenure` dimension carries `OWN` (with `OWN_L` / `OWN_NL`) and `RENT` (with
  `RENT_MKT` / `RENT_FR`) and no third status. So «собствениците и наемателите
  правят сто» is the cube's structure, not an arithmetic coincidence of one
  vintage.
- **Overburden's numerator is not a mortgage payment.** Eurostat's glossary: «the
  percentage of the population living in households where the total housing costs
  … represent more than 40 % of **disposable** income … For homeowners, the
  housing cost calculation includes **mortgage interest payments net of any tax
  relief**». The Bulgarian «вноска» means the whole instalment, so copy using it
  overstates the numerator for exactly the households the indicator is about. It
  is «лихвата, не главницата», in as many words.
- **The census's «unoccupied» is a usual-residence test.**
  [`cens_21_esms`](https://ec.europa.eu/eurostat/cache/metadata/en/cens_21_esms.htm):
  «'Unoccupied conventional dwellings' are conventional dwellings which are not
  the usual residence of any person at the time of the census. Dwellings reserved
  for seasonal or secondary use, vacant dwellings, as well as conventional
  dwellings **with persons present but not included in the census** are
  classified under the category.» A dwelling with somebody asleep in it can be
  unoccupied, so census-night presence is the case the regulation names to rule
  out.

### `tipsho60` — house prices against income, every member

`house_market_structure.json → price_to_income`, read again from the 2026
edition. The cube's own definition, from the response's `extension.description`
read **2026-12-20**: «The standardised house price-to-income ratio is defined as
the ratio of the current price to income ratio relative to the long-term average
price-to-income ratio, calculated over the period 2000 to the most recent data
available. If the ratio equals 100, it means the current price-to-income ratio
is equal to its long term average. House prices are provided by Eurostat, and
income is calculated as adjusted household gross disposable income (B7G) per
head of population based on Eurostat data.»

It was dropped once, for three reasons a reader needed before any reading of it.
Each now has an answer:

- **"Two years behind everything else."** The edition of 2026-11-03 carries
  2025 for all 29 geos, the same year as tenure and overburden in the same file.
  `refPeriodsBeside` names its year whenever it falls behind EU-SILC's.
- **"Its 100 is recomputed every edition."** It is, by the definition above, so
  every earlier point moves when a year is added. The cube also publishes
  `PTIR_I25`, the same series on a 2025 base that stays put, and the payload
  carries it for Bulgaria; a fall from a peak is read off that one. The gate
  holds the two units to each other year by year.
- **"Per head, over a falling population."** It is: Bulgaria's population fell
  from 8.19 million in 2000 to 6.44 million in 2025 (`demo_r_pjanaggr3`), so
  income per head rose by more than any household's did. That is the cube's
  definition and no per-household version is published; the page says it in
  the disclosure under the ranking, and the sentence that reads the figure says
  that each country is against its own average.

What it says, read live: Bulgaria's ratio is 64.04 in 2025, the second furthest
below its own average of the 27 after Romania's 47.01; Portugal is furthest
above at 136.97 and the EU at 100.03. **Each country is against its own
history**, so Bulgaria at 64 is not cheaper than Portugal at 137. On the 2025
base Bulgaria's ratio fell every year from 288.3 in 2008 to 92.84 in 2023 and
rose in 2024 and 2025. Flags are per country: Bulgaria carries `e` on
2000–2009, `b` on 2015 and 2022, and `dp` on 2023–2025.

- **One request for every member and both aggregates**, repeating `geo=` and
  `unit=`. Greece is in this cube, so `_require_geos` excuses nobody here.
- **Watched in November** with `tipsho30`, the month the 2026 edition landed.

### `ilc_lvho05a` and `ilc_lvps08` — crowding and leaving home, every member

`house_market_structure.json → overcrowding` and `→ with_parents`: the two
housing shortages a price index cannot show, as shares of the population for
every member and both aggregates from 2015. Eurostat's own definitions, read
**2026-12-20**, travel in each block's `note`: the overcrowding rate from the
glossary (oldid 523317), a room standard by household composition; and who
counts as living in the parental household from Statistics Explained's «Young
people - housing conditions» (oldid 720188), which includes students away at
university and people working away during the week. **So the second is not
"lives under the same roof"**, and copy reading it has to say so.

- **25-34, not the cube's 18-34.** Under 25 living at home is the norm: the same
  article puts over 60% of 20-24-year-olds in their parents' household in six
  members in 2025, so the wider band mostly measures that.
- **Each headline comes with its two halves for Bulgaria**, and the gate holds
  it between them: above and below the poverty line (`rskpovth=A_60`, `B_60`)
  for overcrowding, men and women (`sex=M`, `F`) for the parental household.
  Either half in the headline's place answers 200 with a plausible share, and
  sits outside the other two. All 29 geos sit strictly between their halves in
  every year of the edition read.
- **Greece is in both**, so nothing is excused.
- **Flags are per country, and Bulgaria's halves carry their own**: `b` on 2016
  in all three slices of both cubes.
- **Watched in May and June** with the other two EU-SILC cubes. Both are re-loaded
  as members report: `ilc_lvho05a`'s `updated` read 2026-12-08 and
  `ilc_lvps08`'s 2026-12-16, each carrying Bulgaria's 2025 already.

What they say, read live: 32.5% of Bulgarians live in an overcrowded home in
2025, third of the 27 after Romania's 40.4% and Latvia's 38.9%, against 16.8%
for the EU; it was 42.5% in 2016, and below the poverty line it is still 40.3%.
42.7% of Bulgarians aged 25-34 are counted in their parents' household, eighth
of the 27 (Croatia is first at 62.3%) against 30.1% for the EU, down from 49.4%
in 2021: 56.5% of the men and 27.8% of the women.

**Severe housing deprivation (`ilc_mdho06a`) is not read.** It is «the
percentage of population living in the dwelling which is considered as
overcrowded, while also exhibiting at least one of the housing deprivation
measures» (glossary, oldid 523319), so it is a subset of the overcrowding share
above, and Bulgaria's series in the edition of 2026-12-08 is 2015-2020 and 2023
with nothing since: a cross-section would set a 2023 reading beside everyone
else's 2025, and the line has holes.

### `demo_r_pjanaggr3` — the population of every област

`house_market_structure.json → population`: residents on 1 January for
Bulgaria and its 28 NUTS 3 regions, which are the 28 области, in total and in
the three broad age groups (under 15, 15-64, 65 and over), every year from
2000. The years before have gaps for some regions. Keyed by `regions.py`'s own
codes, the ones `region_salary.json` and `city_price.json` use, so a page
joins population, wages and prices without a table of its own.

- **The NUTS codes are read, never recalled.** `regions.py#NUTS3_BY_REGION`
  holds each code with the label Eurostat answered on 2026-12-20, and the fetch
  refuses a response whose label for any of the 28 differs. The labels are not
  НСИ's: BG411 is «Sofia (stolitsa)» to Eurostat and «-Sofia cap.» to НСИ, and
  BG412, «Sofia», is Софийска област.
- **Two sums, both exact.** Each place's three age groups add to its total, and
  the 28 области add to Bulgaria, for every group and every year. `UNK`, people
  of unknown age, is fetched to check it is empty, which it is for every
  Bulgarian region and year; a year with some stops the run. Two codes swapped
  pass both sums, which is what the label check is for.
- **Usually resident population.** The cube's metadata (`demo_r_gind3_esms`,
  last updated 13 March 2025) lists Bulgaria under «Usually Resident
  Population», and names it among the members that «revised their population
  time series between the reference years of the population and housing
  censuses held in 2011 and 2021»; no cell carries a flag.
- **Watched in March and April**: «Data are released via Eurobase during
  March-April of each year» (§8.1), each 1 January a year and a quarter after
  it. The cube's `updated` read 2026-12-10, a revision, with 1 January 2025 the
  newest year.

What it says, read live: Bulgaria had 8,190,876 people on 1 January 2000 and
6,437,360 on 1 January 2025, 21.4% fewer. Sofia-city is the one област with
more, 1,295,931 against 1,211,531 (+7.0%); Видин has 70,542 against 138,794,
49.2% fewer, and 31.4% of them are 65 or over against 24.0% for the country.

### `demo_gind` — the country's total, a year ahead of its regions

`house_market_structure.json → population.first_estimate`: Bulgaria's total on
1 January for the years `demo_r_pjanaggr3` has not reached, and null while there
are none. «First demographic estimates (of year T) are released in July of the
following year (T+1)» (`demo_gind_esms` §8.1), and the regions and the age
groups come the spring after.

- **Only the years the regions' cube lacks are published.** The two agreed in
  every year from 2000 to 2025 when read on 2026-12-27, but they are re-loaded
  on different nights, and a year in both would be two answers for as long as
  one of them is behind.
- **`indic_de=JAN`, and its label is checked.** The same dimension holds
  `AVG`, the mid-year average, a few thousand people away, which no gate on size
  can tell from the count.
- **Watched in July.** The cube's `updated` read 2026-11-26 with 1 January 2026
  in it: 6,423,207 people, 14,153 fewer than a year before.
- **It may move, and the flag says whether it can.** The estimates «may either be
  confirmed or updated» by the collection each December (`demo_gind_esms` §3.1).
  The page writes «първа оценка» only while Eurostat flag the year `e` or `p`:
  1 January 2026 carries neither, and НСИ announced the same 6,423,207 on
  29 April 2026 as final data.

## Bulgaria among the 27 — `eu_compare.json`

Six figures for every member and for Eurostat's own `EU27_2020`, one period
each, from `EU_COMPARE` in the connector. Every dataset code and every pinned
dimension was read off the live API on **2026-12-20**; `_require_labels` holds
each pinned code to the English label it had then, because a code that kept its
spelling and changed its meaning still answers 200.

| Block | Cube | Pinned | Period on 2026-12-20 |
|---|---|---|---|
| `inflation` | `prc_hicp_minr` | `unit=RCH_A`, `coicop18=TOTAL` | 2026-11 |
| `price_level` | `tec00120` | `indic_ppp=PLI_EU27_2020`, `ppp_cat18=E011` (household final consumption) | 2025 |
| `net_earnings` | `earn_nt_net` | `currency=EUR`, `estruct=NET`, `ecase=P1_NCH_AW100` | 2025 |
| `minimum_wage` | `earn_mw_cur` | `currency=EUR` and `PPS` in one request | 2026-S2 |
| `unemployment` | `une_rt_m` | `s_adj=SA`, `age=TOTAL`, `sex=T`, `unit=PC_ACT` | 2026-10 |
| `gdp_per_head` | `tec00114` | `indic_ppp=VI_PPS_EU27_2020_HAB`, `ppp_cat18=GDP` | 2025 |

**Two codes that sound right and are not.** `prc_hicp_manr` is the archived
ECOICOP ver.1 cube and ends at 2025-12; the ver.2 `prc_hicp_minr` is the one the
`hicp` arm reads, so Bulgaria's rate here is the calculator's cell. `prc_ppp_ind`
(COICOP 1999) stopped at 2024; `tec00120` is the household-consumption cut of
its successor `prc_ppp_ind_1`.

**The period is the newest that carries Bulgaria and the EU**, found by a probe
over the last two or three periods and then named in a second request, which is
the `api_url` published, so the link goes on returning these digits after the
next release. Anchoring on the aggregate keeps two things out: the euro-area
flash, which carries Bulgaria's rate a fortnight before the EU's, and a month
three members have reported early (`une_rt_m` carried 2026-11 for Ireland, the
Netherlands and Sweden only). A member with no figure at the chosen period is
listed in `missing` and has no value; on 2026-12-20 that was Malta's October
unemployment.

**The minimum wage has no EU figure and five members without one.**
`earn_minw_esms` §3.7, read 2026-12-20: «There is no national minimum wage in 5
EU Member States [...] (data is flagged (m)). Denmark, Italy, Austria, Finland
and Sweden [...]: minimum wages are set by sectoral collective agreements. No EU
aggregates are calculated due to the nature of the data». The five are
`not_applicable`, never `missing` and never zero, and the period is anchored on
Bulgaria alone. S1 and S2 are the rates on 1 January and 1 July (§5). Every
value is in whole euro: Bulgaria's €620.20 is published as 620. The PPS column
carries `e` for every member; §18.5 says the PPS use the household-consumption
PPPs of the last available year.

**Net earnings are euro only, because the PPS column is wrong for Bulgaria.**
Every other member's net earnings come to more PPS than euro, as a country with
prices under the EU's must. Bulgaria's come to fewer in every year from 2019:
12,374.07 PPS against €14,449.94 in 2025, and 12,374.07 × 1.95583 is about
24,200, so the column reads as the euro figure divided by a parity quoted in
lev. A ranking in that column would put Bulgaria last by a margin that is the
conversion's. The case is a single person without children on 100% of the
average wage, Eurostat's model worker for comparing tax systems, which is not
НСИ's average wage and not what the average household takes home; the 2024
value carries `b`, a break in Bulgaria's series.

**`tec00114` is provisional** for eleven members' 2025 (`p`), Bulgaria not among
them, and `tec00120`'s 2025 is the December estimate the June release revises.

Gate 10 in [`validation-gates.md`](../validation-gates.md) holds each block; the
ranks are computed in the reader's browser (`site/src/lib/view/europe.js`).

**`pay_history` is Bulgaria alone: its average gross pay for 2000 to 2019**, the
years НСИ's quarterly workbooks do not reach (`sector_salary.json` starts at
2020-Q1). `/inflacia/` reads it. Every code was read off the live API on
2026-12-22, and no one cube has all twenty years:

| Years | Cube | Pinned | Whose pay |
|---|---|---|---|
| 2000–2007 | `earn_gr_nace` | `worktime=TOT_FTE`, `sex=T`, `nace_r1=C-O` | employees in full-time equivalents, every activity but farming and fishing |
| 2008–2019 | `earn_nt_net` | `estruct=GRS`, `ecase=P1_NCH_AW100` | the average worker of the tax model, gross |

- `earn_gr_nace` is closed: Eurostat stopped it when the classification of
  activities changed. Its successor `earn_gr_nace2` runs 2008–2011 only, within
  2,3% of the gross column of `earn_nt_net`, so one cube covers the rest and not
  two.
- They meet without a jump of our making: 2 663,90 € in 2007 and 3 328,05 € in
  2008, the fastest rise in either. 2019 comes to 654,33 € a month and НСИ's first
  quarter of 2020 is 681 €.
- `nama_10_fte` has every year and is a different figure. The national accounts
  add an estimate of pay nobody declared, so its 2005 is 2 681 € against
  2 004,80 €, and no payslip of that year said it.
- The values are a year's pay, as published. The month is the browser's
  division by twelve, stated beside the figure.

## Salary distribution — `salary_dist.json`

**No single official source publishes a fresh, machine-readable, full salary
distribution for BG, and nothing at all publishes one below the national level.**
Everything was probed:

| Dataset | Cadence | Why it cannot rank a salary |
|---|---|---|
| `earn_ses_monthly` / `_hourly` / `_annual` | 4-yearly | The only individual-earnings *distribution*. **Used, for shape.** |
| `earn_nt_net` / `earn_nt_netft` | annual | A tax model at fixed reference cases, not percentiles. |
| `ilc_di01`, `ilc_di03` | annual | *Household* disposable income — the wrong unit; mixing it with a one-person salary question pushes almost every wage into the top few percent. |
| `ilc_di11` (S80/S20) | annual | A single inequality ratio. |
| НОИ insured income | monthly | Capped at the maximum insurable income, barely above the Sofia average, so the whole upper half piles at the ceiling. |
| НСИ quarterly wages | quarterly | *Average* only, no distribution — by област and by activity alike. Our level anchor. |

So the ladder needs two official sources: the **shape** from Eurostat SES 2022,
the **level** from НСИ's live all-activities average. They stay in two files to
the reader's browser, one publisher per artefact ([`legal.md`](../legal.md) §НСИ),
and are composed in the tab.

**Both halves are the COUNTRY's, and that is the constraint rather than a
default.** SES publishes D1, the median and D9 for Bulgaria and nothing below
that, from any publisher at any vintage. Re-level that national spread onto one
област's mean and the result is called that област's ranking: anchored on София's
average, a mid-range wage lands tens of percentiles from where the country's own
ladder puts it, every rung stays plausible, the ladder stays monotonic and
nothing on screen shows the difference. `view/country.js#nationalQuarter` selects
the level out of `sector_salary.json`'s all-activities «Общо» row — the one place
in the app that row is wanted, and `sectorComparison` refuses it by name
everywhere else.

**The two halves are two populations, and how much that costs cannot be worked
out from anything published.** SES is full-time employees in firms of ten or
more, NACE B–S excluding O; НСИ's average is every firm size, with public
administration and agriculture in. Three things about that, because "the
populations differ" invites either a shrug or an invented correction:

1. **The level mismatch costs nothing, by construction.** `f = НСИ_mean /
   ses_mean` sets the composed ladder's mean to НСИ's, so what the two
   populations' mean pay differs by is exactly what `f` absorbs. Only the SHAPE
   can be wrong.
2. **A coverage change of this size moves the level far more than the shape**, on
   the one such change SES publishes for BG: adding part-timers
   (`worktime=TOTAL` against `FT`) moves the mean about −5% and D9/D1 about
   +0.1%.
3. **It does not generalise, and the same cube says why.** At the 2018 vintage,
   D9/D1 for `P-S` is roughly half of `G-N`'s — composition can move dispersion
   by a factor of two. Section O would most likely narrow the true spread and
   firms under ten would widen the bottom, so **not even the SIGN is available.**

It cannot be closed by probing harder. `earn_ses_monthly` has **no firm-size
dimension** for BG at any vintage, and neither section A nor section O is a
`nace_r2` category at any vintage. The distribution of the population the level
is drawn from is not measured by anyone.

That makes it P11: **uncomputed, not concealed.** `COPY.pctMethod` names the
mismatch in both languages and says its size cannot be worked out; `COPY.pctCaveat`
carries the half that changes the reading, that the rank is approximate and does
not follow the reader's област. `verify_copy.mjs` requires the second and
`verify_render_results.mjs` requires it to stay unfolded.
Multiplying the ladder by a dispersion factor nobody publishes would replace a
disclosed unknown with an invented number.

**Method.** Steps 1–2 are `transform.py#build_ses_shape_ladder`, restated in the
JSON's own `shape.method`; steps 3–4 are `mirror.js#composeLadder`. Both
docstrings carry the reasoning — why the split is lossless, why the rungs carry
four decimals, and why the statutory floor is applied after the re-level and to
every rung rather than to P1.

1. Fill the intermediate deciles by piecewise-lognormal interpolation in the
   standard-normal quantile z, matching D1/median/D9 exactly.
2. Extrapolate the P1/P99 tails along the nearest segment's log-slope; publish at
   SES's level.
3. In the browser: read НСИ's latest published quarter for all activities. A
   quarter and not a month, because March alone spikes on annual bonuses.
4. Multiply every rung by `f` and floor each at the statutory minimum wage.

**Output:** `shape.ladder_ses` at cuts 1,10,20,…,90,99, plus `ses_mean`,
`sigma_bottom` and `sigma_top`. The composed rungs exist only in the reader's
tab. The salary input is net, so `mirror.js#buildLadder` converts each rung
through `bgNetSalary` and the comparison is net against net.

**The floor makes the bottom rungs one.** At today's level P1 and P10 both sit
on the minimum wage's net, and a pay there ties with everyone paid it and
out-earns none of them. So `mirror.js#ladderPosition` answers a bound for it,
«в долните 10%», and interpolates only above the flat run. The bound reaches a
cent past the unrounded rung because the minimum wage's own payslip rounds each
deduction and reads a fraction of a cent higher; without that, the same pay
typed as a gross and as its payslip's net would get two answers.

**Caveats**, carried in the payload's `disclaimer` and split across the SPA's
`pctCaveat` and `pctMethod`: the level is live and the shape is a 2022 survey
re-levelled to today; the middle deciles and the tails are modelled, not surveyed;
the rank does not follow the reader's област.

## Response shape (ND-cube — every Eurostat dataset)

```json
{
  "id":   ["freq", "unit", "coicop18", "geo", "time"],
  "size": [1, 1, 1, 1, 78],
  "dimension": { "coicop18": {"category": {"index": {"CP01": 0}}}, "…": "…" },
  "value": {"0": 116.06, "1": 116.23, "…": "…"}
}
```

`value` is a flat dict keyed by **linear index** over the ND-cube, decoded as
`(i_0 … i_{N-1})` using `size` as row-major strides — last dimension varies
fastest. `_cube_to_rows` does this, and nothing should need to touch it unless a
dimension is added or removed.
