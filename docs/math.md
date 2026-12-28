# Math — where every published number comes from

The precise provenance contract. For the plain-language version, read
[`how-it-works.md`](./how-it-works.md).

## Invariants that must never break

Each one, if broken, silently ships a wrong number to someone making a real
decision.

1. **One index base per observation, and it is Eurostat's.** `index_by_year`
   and `latest_index` carry the values `prc_hicp_minr` returns at `INDEX_UNIT`,
   unscaled, because the SPA computes since-anchor cumulatives as
   `latest_index / index_by_year[anchor] − 1` and the numerator and denominator
   must share a base. Nothing rescales either one, so nothing can rescale one
   and not the other. **Trap:** the 12-month rate is base-invariant, so it
   stays correct even when the base is wrong — a since-year figure is the only
   thing on the page that would show the damage. Check one against the row's
   own verify link, which returns the published digits.

   `categories[*].value` is on that base too, and it is the field the trap
   above cannot catch at all: the SPA reads it nowhere, so no figure on screen
   moves however wrong it is. It names the newest completed December, which is
   the reading `index_by_year` already carries under its newest year key, so
   the two must be equal to the digit — and a contract test asserts that,
   because nothing else would notice.

   Rescaling is a standing temptation, because a round 100 at the anchor year
   reads better in a payload. It buys nothing: every figure built from these is
   a ratio of two of them, so the factor cancels. And it costs the provenance —
   a scaled level is a modified figure under Eurostat's copyright notice, owing
   a disclaimer at every number, while the verify link starts returning digits
   that do not match the payload.

2. **Rates are verbatim from Eurostat, never derived from the index.**
   `annual_rate_pct` is taken as published (`prc_hicp_minr`, unit=RCH_A).
   Deriving it as `index[Y]/index[Y−1] − 1` uses the same formula Eurostat
   does but lands 0.1–0.3 pp away, because their published index is
   2-decimal-rounded while their published rate comes from an unrounded
   internal one. On a calculator that gap is visible.

3. **Weight, rate, index, label and verify link describe the SAME Eurostat
   bucket on the SAME classification version.** All three HICP series come from
   ECOICOP ver.2 cubes keyed by `coicop18` (`prc_hicp_minr` for rate and index,
   `prc_hicp_iw` for weights). Never join two HICP cubes by raw CP code without
   checking that both give the code the same label — the
   classification-agreement gate does exactly that before anything is written.

4. **`index_by_year` contains only completed (December-published) years.** The
   current partial year is dropped entirely (`rows_to_yearly_index`). A
   calendar-year key must mean end-of-year, or every anchor comparison shifts
   by up to eleven months.

5. **Weights are pulled live every run, never hardcoded.** Eurostat rebalances
   the basket every January. A device remembering the reader's figures holds
   the official weights of the day it saved them, so a saved official preset is
   re-read from today's on restore and only a basket the reader shaped comes
   back verbatim (`view/basket.js#restoredBasket`).

6. **Real and cumulative change is always a ratio, never a subtraction.** Real
   wage = `(1+raise)/(1+π) − 1`; multi-year price change =
   `idx[now]/idx[year] − 1`.

## Per-field provenance

All HICP rate and index fields come from one live cube, `prc_hicp_minr`
(ECOICOP ver.2), which carries both the rate (unit=RCH_A) and the index
(unit=I15). Weights come from `prc_hicp_iw`, keyed by the same `coicop18`
dimension. Divisions and groups come from the same two cubes, so a group's
fields are exactly as traceable as a division's.

| Published field | Source | Time anchor | Local transformation |
|---|---|---|---|
| `hicp_headline.json.headline_rate_pct` | `prc_hicp_minr` RCH_A (TOTAL) | latest month | none — verbatim |
| `hicp_headline.json.rate_by_period` | `prc_hicp_minr` RCH_A (TOTAL) | every month since `RATE_SINCE_YEAR` | none — verbatim |
| `hicp_categories.json.rents.index_by_period` | `prc_hicp_minr` I15 (CP041) | every month since `RENTS_SINCE_YEAR` | none — verbatim |
| `hicp_headline.json.ref_period` | `prc_hicp_minr` RCH_A (TOTAL) | latest month | none |
| `hicp_headline.json.is_flash` | which Eurostat release the run fetched | that month | none — a fact about the release, gated against the payload's own two months |
| `hicp_headline.json.index_by_year` | `prc_hicp_minr` I15 (TOTAL) | Dec of completed years, back to `HEADLINE_SINCE_YEAR` | none — verbatim |
| `hicp_headline.json.latest_index` | `prc_hicp_minr` I15 (TOTAL) | freshest monthly reading | none — verbatim |
| `hicp_headline.json.everyday[*]` | `prc_hicp_minr` I15 (`EVERYDAY_CODES`) | the two rows above, same months | none — verbatim |
| `categories[*].annual_rate_pct` | `prc_hicp_minr` RCH_A (CPnn) | latest month | none — verbatim |
| `categories[*].ref_period` | `prc_hicp_minr` RCH_A (CPnn) | latest month | none |
| `categories[*].weight_pct` | `prc_hicp_iw` (CPnn) | most recent year | per-thousand → percent (÷10) |
| `categories[*].eurostat_label` | `prc_hicp_minr` dimension label | — | none — the cube's own English name |
| `categories[*].groups[*].*` | same cubes, group code (CPnnx) | same anchors | same as the division |
| `categories[*].index_by_year` | `prc_hicp_minr` I15 (CPnn) | Dec of completed years, back to `INDEX_SINCE_YEAR` | none — verbatim |
| `categories[*].value` | `prc_hicp_minr` I15 (CPnn) | year-end of the latest completed year | none — verbatim |
| `categories[*].latest_index` | `prc_hicp_minr` I15 (CPnn) | freshest monthly reading | none — verbatim |
| `categories[*].unit` / `index_base_year` | `INDEX_UNIT`'s base | — | names the base the values are on, and `api_url_index` resolves to that unit |
| `classification.*` (envelope) | constants + the weights cube's time dim | — | names the version, dimension, both datasets and the weights vintage |
| `hicp_items.json.items[*]` | same cubes, every code `prc_hicp_iw` weights (CPnn to CPnnnnnn) | same anchors; `index_by_year` from 2020, and only the Decembers the series reaches | same as a group. `bg_name` is the regulation's text (`ecoicop_bg.py`); `en_name` is the cube's label less its (ND)/(SD)/(D)/(S) tag, which `eurostat_label` keeps |
| `hicp_items.json.items[*].index_reference_period` | `prc_hicp_minr` I15, the code's first month | the month a series Eurostat opened after the base year reads 100 | none — written only where `index_base_year` is not true of the row |
| `hicp_items.json.total`, `.aggregates[*]` | same cubes, `TOTAL` and the special aggregates `GD`/`SERV`, `NRG`/`TOT_X_NRG`, `AP`/`TOT_X_AP` | same anchors | none — verbatim |

Rate and index come from the same cube, and on a full release at the same
publication, so `annual_rate_pct`'s month equals `latest_index`'s month equals
the headline's month.

**Eurostat's flash release separates them, and every field above states its own
month for exactly this reason.** The all-items rate for a month is published
about two weeks before that month's index and before any division — so
`hicp_headline.json` can carry a `ref_period` a month ahead of its own
`latest_index`, with `hicp_categories.json` and `hicp_items.json` still wholly at
the earlier month.
Both figures are Eurostat's, at the months they name; neither is estimated,
extrapolated or carried forward. Read the months, never assume them: the pair to
compare a division against is `latest_index`, and the pair to date the national
headline by is `ref_period`.

**`is_flash` is the fact rather than the evidence for it.** The two months imply
the release shape, but a renderer that infers it re-derives the rule on every
surface, and one handed a payload with no `latest_index` concludes "settled" —
which is the wrong way to be wrong about a figure the banner prints as official.
So the publisher writes what it fetched, `validate.py#validate_headline_flash`
requires the flag and the months to agree in both directions, and the site's
banner and strip card mark the estimate off the field.

Omitting `latest_index` until the full release catches up is worse, and not by a
little: the SPA's fallback rebuilds the since-2020 cumulative from the divisions
at current weights, which runs high (§"Two since-2020 cumulatives") — hundreds of
euro on a six-figure balance — and it says on the page that the official index
failed to load, which would not be true. A published figure at a stated month
beats a better-aligned month with no figure in it.

**Year-end rule.** A year appears in `index_by_year` only once its December
reading is published. Storing the latest available month under a calendar-year
key would silently mean "mid-year" instead of "end of year" and contaminate the
anchor dropdown, the cumulative-since-anchor math and the savings card.

**Freshness rule.** Each category also carries `latest_index = {time, value}` —
the freshest monthly reading. This is what "your basket is up X% since year Y"
divides by (`latest_index / index_by_year[Y] − 1`).

## Which base the index is on

Whichever base `INDEX_UNIT` is published on. `prc_hicp_minr` offers exactly two
index units — `I15` (2015=100) and `I25` (2025=100), ver.2's official base —
and no base matching any year the anchor selector offers, which is the question
a reader asks first. The answer is that the anchor needs no base of its
own: `mirror.js#rateFor` computes `latest_index / index_by_year[anchor] − 1`,
and a ratio of two readings on one base is the same number on any base.

So the payload publishes what the cube returns, `index_base_year` names that
base, and `api_url_index` resolves to that unit — open it and the same digits
come back. **Except for a series Eurostat opened after the base year**, which
reads 100 in its first month under the same label: there `hicp_items.json`
names that month as the row's `index_reference_period`, and `/ceni/` prints a
row's levels beside its own base, never the envelope's. Switching to `I25` moves both constants in `sources/eurostat.py` and
every published level; no ratio the site renders moves at all.

That division is the only arithmetic the site does on top of the published
index. Everything else is rendering.

## Two reconciliations

There are two ways to check that the published divisions and the published
headline describe the same basket. They are not interchangeable.

### 1. The chain identity — exact, and the real gate

HICP is an annually chain-linked Laspeyres index: the basket is re-weighted
every January and linked to the previous December. So within a year `y` this is
an identity:

```
I_total(m) / I_total(Dec, y−1)  ==  Σ_i w_i(y) · I_i(m) / I_i(Dec, y−1)
```

`validate_chain_reconciliation` allows **0.02 pp** — a little over twice the
worst deviation measured across every published month, which is Eurostat's
2-decimal index rounding and nothing else. **Never widen it.**

The worst case is a measurement, not a constant, and it has already moved under
this paragraph by enough that a tolerance set from the older reading would sit
below the real one. Re-measure it; the number to trust is the one your run
prints. Deviations cluster in a few stretches of the series, which is what
rounding on a chain-linked index looks like rather than a defect.

### 2. The basket sum — approximate, a sanity band only

```
Σ (weight_pct × annual_rate_pct) / 100   vs   headline_rate_pct
```

`/how/` prints this sum beside the headline, so it is worth checking, but it is
**not** an identity: a 12-month window straddles December's chain link and the
official aggregate re-weights mid-flight, so it sits a fraction of a point from
the headline — a real methodological gap. `validate_reconciliation` allows
**0.5 pp**, and tightening it would fail on correct data. What is precise is on
either side of it: gate 2 holds the weights and the indices together, and
`validate_rates_from_index` holds each rate to its own index over the year.

**The calculator never prints it.** What stands beside a reader's basket as «средно за
България» is Eurostat's own all-items figure (`view/results.js#averageRate`), the
one in the strip and on `/inflacia/`. Three shapes keep that honest:

- The sliders are seeded with the **exact** published `weight_pct`
  (`view/basket.js#officialBasketWeights`), never rounded — rounding makes the
  default basket sum to something other than 100 and puts a third figure on
  screen.
- The strip headline comes from `view/results.js#headlineRate`, which takes only
  `hicp_headline.json`, so it cannot be handed the categories and quietly
  become Σ(w·r).
- **The prose that explains a gap branches on the two months**
  (`view/results.js#monthsSplit`). During Eurostat's flash the headline is a month
  ahead of every division, and a paragraph that names the re-weighting is then
  true and is not the reason for what a reader is looking at. The calculator's
  explainer and `/how/` call the same function.

## Two since-2020 cumulatives, and which card gets which

The gap between the headline and Σ(w·r) is a fraction of a point over 12 months,
and whole points over the years since the anchor:

```
allItemsCumulativeSince2020 = latest_index / index_by_year["2020"] − 1
                              ← Eurostat's own all-items index

officialCumulativeSince2020 = Σ w_i · (latest_index_i / idx_2020_i − 1) / Σ w_i
                              ← our reconstruction, at current weights
```

Both are honest arithmetic over published figures. Only the first is a figure
Eurostat publishes: an annually re-chained index is not the same object as one
set of current weights applied across the whole span, and the fixed-weight
version runs high.

**Every figure the calculator calls the country's takes the first**: the savings
card (`view/results.js#savingsSince2020`) and the average basket
(`averageRate`), which are the same division `/inflacia/` makes. Each falls back
to the divisions only where the headline payload cannot answer, and says so: the
savings copy reads `basis`, and the average basket's figure loses its verify
link. For the twelve months that fallback is a fortnight long every month,
because Eurostat publishes the all-items rate before the groups.

**The base was verified against НСИ's own press release**, which is the check
that proves it rather than assuming it — a 12-month rate is base-invariant and
cannot reveal a base bug. Their published 5-year, 3-year, since-December and
month-on-month accumulated changes each reproduce from `prc_hicp_minr` I15 to
the decimal.

## Since the euro

Bulgaria adopted the euro on 1 January 2026, so the last price level before it
is the December 2025 reading, which `index_by_year["2025"]` already carries. The
since-the-euro anchor is the year anchor at that year and has no formula of its
own:

```
r_i = latest_index_i / index_by_year_i["2025"] − 1        ← mirror.js#rateFor(row, 2025)
```

`anchorYears` keeps the newest December out of the year list because "since
2025" would call the months since it a year. This anchor is offered because its
label does not: it is named for the event and printed with both months, the
second read off `latest_index.time`. Eleven months at the November 2026 release,
twelve at the December one, thirteen after that, and the label is derived, so it
stays true. `view/basket.js#euroWindow` is where the two months come from and
`EURO_BASE_YEAR` is the only date written down.

Three limits, and each is a sentence the page must not grow:

- **Since, never because of.** The index is one price level a month and holds no
  cause. The copy names a time, and says once, beside the selector, that the
  index does not say how much of the change is due to the euro.
- **No "same months a year earlier" beside it.** That needs the November 2025
  and December 2024 readings; the payload keeps Decembers and the newest month.
  Backing November out of the 12-month rate is invariant 2 run backwards: the
  rate is rounded to one decimal, so the figure can land 0.1 pp from the one the
  verify link reproduces. Publishing the monthly index is a schema change.
- **At the December 2026 release the window is the 12-month window.** The two
  options then show Eurostat's published rate and a ratio of its rounded index
  over the same twelve months, which invariant 2 says can differ in the last
  digit. Each still matches its own verify link.

## What a sum from an earlier year is worth

`/inflacia/` takes a sum and a year and answers both ways:

```
now  = sum × (1 + r/100)                                  ← mirror.js#worthNow
then = sum / (1 + r/100)                                  ← mirror.js#cashErosion
r    = latest_index / index_by_year[year] − 1, as a %     ← mirror.js#rateFor
```

**`r` is the savings card's figure and not a second one.** Both read
`hicp_headline.json`'s TOTAL index through `rateFor`, a December against the
newest month, so 2020 reads the same change on the two pages
(`verify_view_oldmoney.mjs`). That is also why a year here is its December and
never its yearly average: the average would answer "what did the year's prices
come to", and would put another number under the same year. The page says which
two months it compared in one sentence under the answer.

- **The first year is 2000.** The index reaches back to 1996, and
  `HEADLINE_SINCE_YEAR` (`docs/sources/eurostat.md`) stops it at the first
  whole year after 5 July 1999, when 1,000 leva became one. Before that date the
  reader's own memory of the sum is in another unit, and the 1997 inflation
  would turn a wrong guess about it into an answer a thousand times off.
- **The last year is the December before the newest month's year.** That year's
  own December is "now" when it exists, and a sum from now to now is no answer.
- **Everything on it is in euro**, a year paid in leva too, and the box says so
  in its label: a sum remembered in leva and typed as euro comes out almost
  twice what it was. The fixed 1.95583 is given once, in the method.
- **Pay then is on two measures of Eurostat's before НСИ's.** `earn_gr_nace` to
  2007 and `earn_nt_net` to 2019, a year over twelve, then НСИ's own quarter
  from 2020, the same quarter as the newest so a season is not read as a raise.
  The disclosure names all three. The test holds the years on both sides of a
  change of measure to a step a real year could make.
- **Bread and fuel are what 1 € has become, never a price.** We hold no
  published price of either back to 2000, so the row starts from the euro and
  not from a loaf.
- **What is sent is worked for a round 100 €.** `sheets/oldmoney.js#oldmoneySent`
  has no parameter for the reader's sum.

## The user's own basket

The reader says what they spend **now**, so the personal number is today's basket
over what the same basket cost at the anchor (`mirror.js#personalInflation`):

```
π = Σ a_i ÷ Σ (a_i ÷ (1 + R_i)) − 1
```

Weighting the rises by today's money instead, Σ(a·R) ÷ Σa, multiplies a share of
today's budget by a rise measured on yesterday's, and overstates every rise:
45.0% against 41.3% since 2020 at the official weights on the November 2026
release.

- `a_i` is what the user entered for division `i` — a percentage share or a
  €/month amount. Both normalise by Σa, which is why the input-mode toggle
  cannot move the number.
- `R_i` is the division's effective rate: its own published rate `r_i` while
  untouched, and the same formula over its groups once the user splits it.

Untouched means the *published division rate*, not a recombination of its groups
at the official split — those differ slightly by the same chain-link effect, so
using the published rate is what makes "open a division to look inside" a no-op
on the user's number.

**Contributions** are the exact decomposition the ranked view renders. Spending
`X` on something that rose `r%` means the same goods cost `X/(1+r/100)` before,
so the rise costs `X · r/(100+r)` a month, and because π is built from the same
sums the rows add up to the amount at the top of the card:

```
Σ X_i · R_i/(100+R_i) = S · π/(100+π)        S = Σ X_i     (extraPerMonth)
```

The rent has no published rate for this reader's flat, so it is charged π and has
a row of its own. Until a basket is the reader's, π is Eurostat's all-items
figure and the thirteen rows come to about 3% more or less than it;
`contributions` spreads that difference over the rows by what is spent on each,
so the column still reaches the figure over it.

**Why the select stops at 2020** (`view/basket.js#FIRST_ANCHOR_YEAR`). Taking
today's shopping back to 2005 answers nothing about a household that bought other
things then. What an old sum is worth is `/inflacia/`'s question, on Eurostat's
index.

**What `a_i` is a share of, and what the whole-basket € figure is charged on.**
`π` normalises by `Σa`, so it does not care whether the basket is in percent or
in euro. The **€ figures do** care, and they are carved out of
`view/spend.js#basketBudget`'s `spendBase`:

```
spendBase = spendable × s/100            in share mode  (s = the stated share, default 100)
spendBase = Σa                           in euro mode   (the euros actually typed)
exposed   = housingCost + spendBase      what extraPerMonth is charged on
```

Both modes let a reader say they do not spend everything, and they differ in who
measures it. A list of euros carries its own size, so the remainder is
**measured**: `spendable − Σa`, and a reader who spends €1,000 of a €1,250 budget
must not be shown their basket scaled up by 25% to fill it. Percentage shares
carry no size at all — they say how a pot divides, never how big it is — so the
remainder has to be **stated**: `s` is the reader's own claim about how much of
`spendable` gets spent. Only one of the two is live at a time; the euro mode
ignores `s`, and the control that sets it is not rendered there, so the page
never carries two answers to the same question.

`s` defaults to **100** and the parameter is optional, which is the same rule
twice. Any other default shrinks the reader's headline € figure without their
having claimed anything, and that is a flattering default rather than merely an
unsourced one (`docs/principles.md` P7); a national household savings rate would
be sourced and still wrong, being a different household's answer. At `s = 100`,
`exposed` reduces to `salary` exactly — `spendBase` is `salary − housingCost`
there — so the headline "≈ €X more every month" is unchanged for anyone who has
not said otherwise, and is smaller, and truer, only for someone who has.

`s` moves no percentage. It scales the pot, not the division of it, so `π`,
every row's share and every contribution in percentage points are identical
before and after — which is what keeps the toggle and the control both safe to
touch. The rent stays inside `exposed`: it is spending, carved out of the *basket*
column so the thirteen divisions describe what is left, not because it sits
outside the outlay. The payment on a home being priced further down the page is
in neither: nobody owes it yet.

## Mortgage math

Three ordinary formulas in `mirror.js`. What matters is which rate goes in and
which limits bound them — both are data, not constants.

```
m = (1 + ratePct / 100)^(1/12) − 1    # a published rate, effective
m = ratePct / 1200                     # a contract rate the reader typed
n = years × 12
annuityPayment(loan, ratePct, years) = loan × m / (1 − (1 + m)^−n)
annuityReverse(payment, ratePct, years) = payment × (1 − (1 + m)^−n) / m
homeYears(price, salary) = price / (salary × 12)      # net monthly pay
```

### Which rate goes into the annuity

The **rate excluding charges** from `new_business.value_pct` — `DATA_TYPE_MIR=R`
on the ЕЦБ's new-business key, over the home-loan agreements Bulgarian banks
signed last month. For the days the ЕЦБ's table is a month behind, it is the same
rate from БНБ's workbook, which reports to it (`view/lending.js`).

**"New business" is wider than "new loan", and the annuity is fed the wider
figure.** БНБ's методологически бележки for лихвена статистика, read
**2026-08-13**: «Нов бизнес – всяко ново споразумение между клиента и отчетната
единица … Ново споразумение е и всяко предоговаряне на лихвения процент,
сроковете и/или други условия по вече съществуващ договор, когато възможността
за такова предоговаряне не е заложена в него». So a household renegotiating the
mortgage it already has is inside this average alongside one buying a first
home, and the ЕЦБ keep a separate renegotiated-amounts series precisely because
new agreements and fresh lending are not the same population. Nothing about the
formula changes; what changes is what may be said about the input, and `/how/`
says it.

**It is not established that this is the AAR**, and the payload does not claim
it is. The ЕЦБ's own codelist names `R` «Annualised agreed rate (AAR) /
Narrowly defined effective rate (NDER)» — one code, two concepts — and Reg (EU)
1072/2013 lets each national central bank choose: «Instead of the annualised
agreed rate, NCBs may require their reporting agents to implement the narrowly
defined effective rate (NDER) for all or some deposit or loan instruments»
(ЕЦБ, *Manual on MFI interest rate statistics*, January 2017, §4.2.2, read
2026-08-13). БНБ describe theirs only as «ефективни годишни проценти», a phrase
the same manual calls ambiguous by name. Both concepts annualise and both
exclude charges, so the annuity is fed the right KIND of rate either way — which
of the two Bulgaria reports is unsettled, and no publisher has written it down.

**Either way the rate is already compounded, so the monthly rate is its twelfth
root, not a twelfth of it.** Reg (EU) 1072/2013 Annex I §2 converts a rate paid
in instalments to the annual basis by x = (1 + r_ag/n)^n − 1, with n = 12 «for
monthly payments», and §3 defines the NDER as «the interest rate, on an annual
basis, that equalises the present value of all commitments other than charges»
([ELI](https://eur-lex.europa.eu/eli/reg/2013/1072/oj), read 2026-12-20 through
the Publications Office's copy). The manual's worked example (§4.2.1) is a loan
at 10% a year paid monthly, reported as 10.4713%, and §4.2.4 says that with
monthly interest payments «the AAR and the NDER coincide, with n = 12»
([manual](https://www.ecb.europa.eu/pub/pdf/other/manualonmfiinterestratestatistics_201701.en.pdf)).
So `mirror.js#annuityPayment` takes m = (1 + x)^(1/12) − 1, the monthly rate
that compounds back to the published x, and `annuityReverse` uses the same m.
Dividing x by 12 instead charges the compounding twice, and at 2.43% on the
default София home (85% of 70 m² × €2505 over 25 years) quotes €663.41 a month
against €661.42.

**A rate the reader types is the contract's, and is worked as one.** The box on
`/credit/` takes the rate from the reader's own offer, which is r_ag in that
formula, «the interest rate per annum that is agreed between the reporting
agents and the household or non-financial corporation» (Annex I §2), and not
the x it annualises to. A bank's
repayment plan charges a twelfth of it a month. So `view/loan.js#loanRate` marks
a typed rate nominal and the published one effective, and
`mirror.js#monthlyRate` takes r/12 for the first and the twelfth root for the
second. Compounded as if it were published, a typed 2.43% on €100 000 over 25
years would quote €443.76 against the €445.10 the bank's plan shows. A contract
writes the published average as 12 × ((1 + x)^(1/12) − 1), 2.40% for 2.43%, which
the page does not print: beside an offer it is a third number to choose from.
The note under the box says which of an offer's two goes in it. A bank that
counts interest on the days in each month can still differ a little, and the
page says so. The calculator on `/` takes the same rule through the same
`loanRate`, so one loan at one typed rate has one payment on the whole site.
Wherever no rate is typed it is the published one and stays compounded.

**A monthly payment on `/credit/` is rounded to the cent before anything is
added up from it**, as the bank's plan rounds it, so what is repaid in all is
the printed payment times the printed number of payments.

**What the calculator on `/credit/` does with one annuity** (`view/loan.js`).
«Ако лихвата се качи» is the same loan, term and kind of rate priced at 1, 2 and
3 points more, and what each adds over the term is its monthly difference times
the number of payments: the higher rate from the first payment to the last,
which is arithmetic and is labelled so (P5). Asked how much they can borrow, a
reader who gives their pay and no payment is answered at our 30% line of it,
never at БНБ's 50%. The loan shown before anything is typed is the average home
sold in the newest quarter, as `/market/#deal` prints it, less the least down
payment БНБ allows, and it is gone at the first character in the box.

**Not the APRC.** The APRC (`new_business.aprc.value_pct`) sits above the
charge-free rate because it folds charges into an annualised figure; feeding it
into the annuity compounds them monthly as if they were interest and overstates
the payment. **APRC is for comparing, the charge-free rate is for computing.**

**Not the outstanding-stock rate either.** `mortgage.json` carries a third
figure — the БНБ rate on the existing housing book — which is published, gated
and cross-checked but not rendered. New business, outstanding stock and total
cost of credit answer three different questions, and the UI must never let them
blur. Each of the three is the question its publisher says it is; what the round
that checked them moved was the description of the first and the third, never
which formula they feed.

### The loan is bounded by regulation

```
loan           = price × (1 − minDownPaymentPct / 100)
maxAffordLoan  = annuityReverse(net × prudentDstiPct / 100, rate, term)
maxAffordPrice = maxAffordLoan / (1 − minDownPaymentPct / 100)
```

All three inputs come from `mortgage.json → lending_limits`:

| Input | Where it comes from |
|---|---|
| `minDownPaymentPct` | `100 − ltv_max_pct`; БНБ cap the loan-to-value on origination |
| `term` max | `maturity_max_years`; БНБ cap the maturity |
| `prudentDstiPct` | `prudent_dsti_pct` — **30% of net**, our line, stricter than the DSTI-O ceiling БНБ permit |

So the down payment is the smallest a BG bank may legally lend against, and the
term input is clamped because a longer mortgage cannot be originated in
Bulgaria.

БНБ announce a change to these weeks before it binds, and the payload then
carries both sets. `view/home.js#mortgageInForce` hands the formulas the one in
force on the reader's date in Sofia, so the loan above is computed on the down
payment a bank may accept that day; `prudentDstiPct` is ours and is the same in
every set.

### The affordability line is deliberately unflattering

DSTI-O is debt service over monthly net income. We draw the line at **30% of
net** and show it beside both published figures — the ceiling БНБ permit
(`dsti_max_pct`) and the average BG borrowers actually carry
(`observed_weighted_avg_dsti_pct`) — because a payment a bank will approve is
not a payment that leaves room to live.
`test_mortgage.py::test_our_guidance_line_is_stricter_than_the_regulator_and_the_market`
asserts that ordering: our line below the observed average, below the cap.

**The payment is the annuity and nothing else**, which is what the share of net
is computed on. Part of what the ГПР folds in beside it is one-off — the valuation,
arrangement — and part runs monthly alongside the instalment: property insurance
is mandatory on a mortgaged home, life cover is often required or required for
the advertised rate, and the account the instalment is collected from usually
carries a fee. So a reader's real monthly outgoing sits above this line. It is
not added here because nobody publishes a figure for it that this project could
cite, and inventing a plausible one is the failure the whole repository is built
against — but the share on screen is a floor rather than the whole of it, and
the copy says so.

**The ГПР is a floor as well, and the boundary is drawn by law rather than by
what a buyer pays out.** The ЕЦБ's MIR manual §4.4.1, read **2026-08-13**, lists
what the two Directives defining the figure take in and leave out:

> On the costs that have to be included, the Directives mention expressly the
> following: interest, commissions, taxes and any other kind of fees which the
> consumer is required to pay in connection with the credit agreement and which
> are known to the creditor, **except for notarial costs**; costs in respect of
> ancillary services relating to the credit agreement, in particular insurance
> premiums, are also included if, in addition, the conclusion of a service
> contract is compulsory in order to obtain the credit …; the cost of valuation
> of property where such valuation is necessary to obtain the credit, but
> **excluding registration fees for the transfer of ownership of the immovable
> property**.

A Bulgarian buyer pays a notary and pays to register the transfer, and neither
is in the ГПР. Two constraints on the copy follow. The insurance and the account
fee belong in it only where the bank requires them in order to lend — «всички
такси, комисиони и други разходи за сметка на клиента, извършването на които е
условие за отпускането на кредита», in БНБ's own words — so a sentence putting
them inside unconditionally overstates the indicator. And no caption may promise
every fee: the sub-caption under the rate field names **the loan's** charges,
because the notary's is a fee the buyer pays and is not one of them. The same
manual adds that «the composition of the fees to be taken into account in the
APRC may differ across countries», so the set is not one this project can
enumerate for Bulgaria from anything either publisher has written.

БНБ's DSTI-O is debt service too, so those costs sit outside the regulator's
ratio as well and the comparison against their ceiling is like for like. The gap
is between the ratio and the reader's month, not inside the ratio.

**The side of the line is read off the share as printed.** The home row and the
rent row print a whole percent, so a verdict taken from the unrounded share puts
«30%» beside «над границата» at 30.04% and beside «под» at 29.6%.
`view/results.js#lineVerdict` decides on the rounded share instead, and a share
that prints as the line is _at_ it, which no row reads as within: no green, no
«под границата». That is the strict direction. Every share above 30%
prints 30% or more and is never read as under; what moved is the half point
below the line, from within to at. The euro gap beside the home verdict prints
in cents where whole euros would print €0 next to "over" or "under".

## A property deal, both sides

`/sdelka/` prices a purchase and a sale by the acts that set each charge. The
formulas are `mirror.js`'s DEAL block, the figures are `deal-law.js`'s dated
table, and `view/deal.js` decides which base and which rows go in. Everything is
whole euro cents, because each line is a legal amount and the receipt has to add
up to the cent it prints.

```
base            = max(price, tax valuation)            # ЗННД чл. 96, ал. 3; ЗМДТ чл. 46, ал. 2, т. 1
notary(b)       = fixed_k + rate_k × (b − floor_k), ≤ cap   # Тарифа т. 8, k = last floor < b
registry(b)     = max(0,1% × b, floor)                 # Тарифа на АВ чл. 2, ал. 1
municipal tax   = rate × base, rate ∈ [0,1%; 3%]       # ЗМДТ чл. 47, ал. 2
  − 23% of it   when чл. 47а holds (from 1.01.2027, base ≤ €300 000)
VAT on notary   = 20% × notary                         # ЗДДС чл. 66, ал. 1, т. 1
loan            = price − own money, ≤ price − БНБ's least share of it
mortgage deed   = notary(loan) + VAT + registry(loan)  # ЗННД чл. 97, ал. 1, т. 7
seller tax      = 10% × (gain − 10% of gain)           # ЗДДФЛ чл. 33, ал. 1; чл. 48, ал. 1
```

**The two tariffs are in leva and nobody restated them.** Both decrees were last
amended before the euro (the notary's in ДВ, бр. 39 от 2009 г.; the registry's
in ДВ, бр. 115 от 2025 г., still in leva), and a search of the gazette's 2025
and 2026 issues found no euro text for either. ЗВЕРБ чл. 11, ал. 2 deems every lev
figure in an existing act a euro figure at the official rate, and чл. 12–13 say
how: divide by 1,95583 unrounded, round to the cent on the third decimal. So
`deal-law.js` keeps the figures as printed, `mirror.js#bgnToEurCents` applies the
statute, and the page says the conversion is the law's. Converting each printed
figure is what чл. 11 describes; converting the finished fee instead differs by
under a cent, which `verify_deal_costs.mjs` pins at every floor.

**"Над" is strict.** «До 100 лв. включително» puts a base exactly on a floor in
the bracket below. Rounded separately, the euro floors leave adjacent brackets
up to two thirds of a cent apart, and the fee is still monotone across every one
of them.

**The seller's exemptions are per tax year.** ЗДДФЛ чл. 13, ал. 1, т. 1 frees the
income «придобити през данъчната година» from one home held more than three years
(б. „а“) and from up to two properties of any kind held more than five (б. „б“).
«Повече от» excludes the anniversary itself, and a 29 February acquisition
reaches its anniversary on 28 February. A home that fits both letters is counted
under б. „а“, which leaves both б. „б“ places for property with no other way out.
A trader or sole trader selling in the course of business is outside all of it
(чл. 13, ал. 4 in the text as promulgated in ДВ, бр. 95 от 2006 г.; the current
numbering was not read in a primary text, so the page names the article alone).

**With the price box empty the page works an example, and says so.** The
buyer's is a home at €150 000, the seller's a property bought for €100 000 and
sold for €150 000: round prices, because an example states no claim about what a
home costs. Every other box counts as the reader set it. A box holding text the
page cannot read is not empty and is not priced (`view/deal.js#priceAsked`).

**An inherited property is sold without tax**, whatever it fetches and however
long it has been the seller's (ЗДДФЛ, чл. 13, ал. 1, т. 26), so the page asks
for neither the date nor the price of the purchase. A gift and an inheritance
do not share that answer: a gift counts from the day it was given and at a
purchase price of nothing.

**A taxed sale is told the first day it would not be.** `view/deal.js` takes, for
each letter the property can reach, the day after its anniversary, and moves it
to 1 January of the next year when the letter's places for the sale's year are
already used. The earlier of the two is the day the page names.

**What the page leaves out, and says so:** a purchase the seller charges VAT on,
fees the parties agreed the seller pays, a gift, a self-built home or one
inherited only in part, a share of a property, a non-resident seller, a
trader's sale, a purchase from before 1998 whose price the law restates for inflation, the notary's
surcharges for work outside the office (Тарифа т. 23), and the bank's fees, the
valuation, the certificates and the loan's insurance. Each is either a different
rule or a figure no act sets for everybody.

## Renting or buying

`/naem-ili-pokupka/` sets two paths for one household side by side. Both start
with the cash the purchase takes on the day and pay out the same every month,
whichever costs more; the cheaper path keeps the difference. Without that the
two end sums compare two different amounts of money put in. The formulas are
`mirror.js#rentOrBuy`'s, and `view/rentbuy.js` decides which figures go in.

```
cash       = price − loan + purchase costs             # both paths hold it on the day
rent(m)    = rent × (1 + g_r)^⌊(m−1)/12⌋               # moves once a year
owner(m)   = annuity (0 after the term) + upkeep/12
renter has = cash + Σ max(0, owner − rent)  + interest on it, if the reader sets a rate
buyer has  = home(m) − still owed + Σ max(0, rent − owner) + the same interest
home(m)    = price × (1 + g_h)^(m/12)
even       = the first whole year that ends with buyer has ≥ renter has
```

By hand: a €120 000 home, €24 000 own, €4 800 of costs, a 0% loan over 20
years, so €400 a month, and a rent of €300 that never moves. The renter keeps
28 800 + 100 × 120 = €40 800 after ten years; the buyer has 120 000 − 48 000 =
€72 000. The buyer starts €4 800 behind and gains €300 a month, so they are
level at month 16 and the page says year 2.

**The change in prices and in rents is the reader's, and it starts at none.**
What Eurostat published over the last 5, 10 and 15 years stands beside each
slider as a past, with its years on it, and no figure of ours is ever the
assumption (`principles.md` P5, P7). The loan rate opens at the published AAR,
as on `/credit/`; upkeep, interest on savings and a broker's commission are left
out until typed, and the page says beside the answer that upkeep is.

**What the page leaves out, and says so:** the cost of selling, the bank's fees
and the loan's insurance, tax on interest, furnishing, moving and the landlord's
deposit. The local transfer tax is the highest a municipality may charge.

## The child tax relief, and a fee against a salary

`/za-decata/` and `/honorar/`. The rules, each with its article and the act's
words, are in [`sources/tax-rules.md`](./sources/tax-rules.md); the formulas are
`taxback.js`'s and `contracts.js`'s, and `verify_taxback.mjs` runs the acts' own
printed amounts through them.

```
back      = 10% × min(relief, the year's taxable base)          # ЗДДФЛ чл. 22в, ал. 4
base      = 12 × bgNetSalary(gross).taxable                     # the months worked, not always 12
paid      = 10% × min(what was paid, the ceiling)               # чл. 22ж, off the same base
both from = (relief + ceiling) ÷ 12 × (1 − 10%) a month on hand # the pay whose tax covers the two

salary    : gross + (18,52% + ТЗПБ) × min(gross, ceiling) = cost, then bgNetSalary(gross)
civil     : fee + 15,82% × min(75% × fee, ceiling) = cost
            on hand = fee − c − 10% × (75% × fee − c),  c = 11,98% × min(75% × fee, ceiling)
self      : fee = cost
            on hand = fee − c − 10% × (75% × fee − c),  c = 27,8% × clamp(75% × fee, minimum, ceiling)
```

**The year of a relief is the year of the income, so two can be claimed at once.**
`/za-decata/` answers for the newest one that has begun or begins within
`SHOWN_AHEAD_DAYS`, the horizon the payroll moves on. Until 30 April the return
being filed is the year before's: the page says how to claim it, and where its sums
are lower says so with no amount, because two amounts beside each other are a
parent expecting the bigger one in April. `view/taxback.js#reliefShown` compares
the two rows, so a year whose sums did not move is not called lower.

The rules a fee is under move with the reader's date through the function that moves
the payroll (`view/payroll.js#payrollShown`), so the salary and the fee beside it
are never under two years.

**Where the acts turn on a fact nobody was asked for, the page says where the case
starts.** A civil contract below a minimum wage after expenses, or a salary below
the minimum wage for a full day, is answered with the amount it can be counted
from.

## What households owe — three pieces of arithmetic over БНБ's cells

Every euro amount `/credit/` gives for the country is a cell БНБ published, with
three exceptions. All three are stated in the payload, which is what
[`legal.md`](./legal.md) §БНБ requires of a derivation from that publisher. Two
more restate a published percentage in euro, in `view/credit.js`: the interest a
year on €1000 owed, which an effective rate already is, and the least down
payment on a €100 000 home. A deposit gets no such figure, because the reader
keeps its interest less the tax on it.

```
total_eur_m       = consumer + housing + other + overdraft
overdraft_ex_cc   = overdraft − cards                                  (amount)
                  = (overdraft×r_overdraft − cards×r_cards) / (overdraft − cards)
blended_stock_pct = Σ(volume_i × rate_i) / Σ(volume_i)                 (gate only)
```

**The total adds the overdraft block WHOLE**, and that is the trap in this
workbook: БНБ nest «в т.ч. кредитни карти» inside «Овърдрафт», so adding the card
figure as a fifth term double-counts it. Every addend ships beside the total in
`outstanding.blocks`, so a reader can take the sum apart.

**The subtraction exists because the two publishers draw one boundary
differently.** ЕЦБ `A2Z1` «revolving loans and overdrafts» excludes card credit;
БНБ's «Овърдрафт» includes it. The page shows the ЕЦБ's rate, so the amount
beside it has to be the block less its card sub-block, and the rate is a
volume-weighted removal rather than a difference of rates. **What proves the
subtraction happened is that the rate it leaves is the one the ЕЦБ publish**:
either amount beside either rate looks right on its own, so the gate is the
evidence and not the arithmetic.

**The blend is the average `/credit/` prints under the four blocks**, as ours:
a reader who weighs the table's own rates by its own amounts gets that number.
`outstanding.rate_pct` is the ЕЦБ's `A20`, a few hundredths away and from the
other publisher, and under this table it reads as a mistake in it. The two held
together are also the gate, the only check here that can catch a wrong euro
amount: transposing two volumes leaves eight believable numbers and moves the
blend by almost a full point.

**A ratio is not a rate, and the NPL figures are ratios of two stocks the ЕЦБ
publish already divided.** Nothing here computes them; `I3632` is
`gross non-performing / total gross loans and advances` at the counterparty scope
asked for, and the only decision is which scope —
[`ecb.md`](./sources/ecb.md) §"CBD2 — the household NPL ratio".

## What households have against what they owe — one division, one population

```
ratio = deposits_eur_m / loans_eur_m        both ЕЦБ BSI, same month
```

The two levels are published and the division is ours, so the page marks it as
ours and links both operands (P3). It is arithmetic over two measurements rather
than anything carried forward, which is what keeps it out of P5's territory.

**The denominator is BSI's own loan level and never `outstanding.total_eur_m`,
which sits on the same page about a fiftieth below it.** That total is БНБ's
interest-rate statistics, and their reporting instruction leaves the bad loans
out: «в обхвата на лихвената статистика не се включват необслужваните и
преструктурираните кредити с лихвен процент под пазарните условия»
(`instructions_reg17_irs_new_bg.pdf` т. 5). Dividing savings by it would leave
out the debt that is not being repaid. BSI holds every loan, so it has stood
above БНБ in every month of the window, by 24% in 2014 and 2% in October 2026,
and `credit.py#cross_check_household_stock` fails on a gap that is negative or
wide. БНБ's consumer and housing blocks are also households alone where BSI adds
the non-profit institutions serving them, and that is the small part: those owed
every lender 43 million € at the end of 2025 (`nasa_10_f_bs`, S15), against a
gap of 718 million.

**The window starts at 2014-01 because the deposit series does.** Both lines
are cut to the months both publish, and `validate_savings_window` is what holds
that: the loan side reaches 2007 on БНБ's workbooks, so drawing the longer line
on alone is the available mistake, and two lines over two windows would put a
ratio on the page with no date.

**The notch at November 2014 is one bank.** КТБ lost its licence that month and
БНБ took it out of the statistics; deposits came back in December, when its
guaranteed deposits were paid out from the 4th (БНБ, `201411_s_ms_press_a1_bg.pdf`
and `201412_s_ms_press_a1_bg.pdf`).
The ЕЦБ mark no break there, so the page says it in the fold.

## Gross ↔ net (BG payroll)

The salary field collects **net** take-home, because that is the number on the
payslip. Everything that compares the user against a published wage needs the
**gross**, so the SPA inverts. Parameters come from `payroll.json`; the maths is
`mirror.js`.

The payload can hold more than one year's parameters: the set in force when it
was built, single figures dated ahead and the whole set that follows.
`view/payroll.js#payrollShown` picks by the reader's date in Sofia before any
formula runs, so *R*, *T* and *C* below are one year's, and the inversion
chooses its branch from the same *C* it is priced at. When the calendar is a
year past the newest set, the page says which year the sums use.

Forward (`bgNetSalary`), for gross *G*, employee contribution rate *R*
(`employee_contrib_rates.total`), flat tax *T* (`income_tax_rate`) and insurance
ceiling *C* (`max_insurable_income_eur`) — all three read from the payload every
run, because a rate or a ceiling written into this file goes stale one statute
later while the prose around it goes on reading as though it were checked:

```
insurance = min(G, C) × R          ← the CEILING applies here
taxable   = G − insurance
tax       = taxable × T            ← and NOT here: the tax base is uncapped
net       = G − insurance − tax
```

A reader of `/salary/` with a ТЕЛК decision of 50% or more has a relief *D* off
`taxable` every month (ЗДДФЛ чл. 18, ал. 2), so the tax is `max(0, taxable − D) × T`.
`view/salary.js#payrollWithRelief` puts *D* on the payroll of whoever ticks it, each
printed set with its own year's, and it is nought everywhere else.

**Two groups take home something else, and the page says so rather than asking.**
КСО чл. 6, ал. 3 charges contributions on no less than a sum set by occupation
(`sources/legislative.md` §"What the table leaves out"), so below it *min(G, C)*
is too small and the net a little too high; the sentence stands beside the answer
until *G* reaches the ceiling, which no floor is over. Soldiers and police have
their contributions paid by the state (чл. 6, ал. 5) and keep more.

### The inverse is piecewise, and that is where calculators go wrong

Because the ceiling caps insurance but not tax, the inverse has two branches:

```
G ≤ C:   G = net / (1 − R − T(1 − R))
G > C:   G = (net + C·R·(1 − T)) / (1 − T)
```

With a relief, `net − T·D` stands for `net` in both, and pay too low to be taxed
at all is a third: `G = net / (1 − R)`.

`bgGrossFromNet` computes each and keeps the one that **round-trips**: feed it
back through `bgNetSalary` and it must return the net that was asked for. That
check is the whole safeguard, and it is cheap.

Taking the first branch unconditionally is a real, shipped defect in this
class of calculator, not a hypothetical one. It is the branch that reads as
obviously correct, and it *is* correct up to the ceiling; past it the insurance
stops growing while the formula keeps assuming it does, so the gross it reports
is too high by the contributions nobody owes. The tell is visible without
knowing which answer is right: run that gross back through `bgNetSalary` and it
pays more than the net asked for, so the deduction column printed under it does
not add up.

The error is one-directional, grows with salary, and appears only once the
gross clears the ceiling — which is the band where nobody re-checks, because
the figure still looks like a salary. That is why the guard is a **property**
rather than a comparison: `verify_net_salary.mjs::net→gross satisfies its own
breakdown` asserts that whatever gross we report for a target net pays that net
once every deduction comes off, sampled across the ceiling. It needs no second
opinion to be checkable, and it does not go stale when a ceiling moves.

### The itemised view has to add up

`bgPayrollBreakdown` renders the same arithmetic line by line, in cents. Two
rules make it checkable rather than decorative:

1. **Each total is computed from the rounded figures above it**, not from full
   precision, so the column a reader adds up by hand is the column that
   balances.
2. **The fund lines are allocated by largest remainder**, so they sum exactly to
   the contributions total. Rounding each line on its own does not: a fund whose
   cents fall just under the rounding point loses its remainder and nothing
   gives it back, leaving the lines a cent short of the total stated above them.
   It happens at a large minority of the grosses in the range, so a handful of
   round salaries will not surface it and the test sweeps.

`bgPayslipFromNet` additionally tries both cents either side of the inverted
gross and keeps the one that reproduces the typed net — the exact inverse
rarely lands on a whole cent, and rounding it the obvious way works out a cent
off.

**Full precision is still what everything else uses.** `bgNetSalary` is
unrounded and remains the input to every comparison (the област comparator, the
net ladder, the wedge); the breakdown is a display layer over it, and
`verify_net_salary.mjs` asserts the two never differ by more than display
rounding.

### A household is several contracts, and the ceiling belongs to each of them

The insurance ceiling caps one contract's contribution base. It is not a
household allowance, so a household's gross is the sum of its earners' grosses
and never the inverse of their combined net.

Inverting the combined net as one salary applies one ceiling to two people, and
lands the household's gross low by hundreds of euro a month once either earner
clears it. Nothing about the wrong figure looks wrong — it sits inside every
plausible band — and the error grows with the household.

So `mirror.js#bgHouseholdPayroll` is the only entry point for more than one
income: it maps `bgPayslipFromNet` over the earners and adds the columns
afterwards. The household totals are sums of already-rounded cent figures, so
`gross − totalDeductions === net` holds for the household exactly as it holds
for each person in it, and the household's effective rate is total deductions
over total gross — **pay-weighted, not the average of the per-earner rates**,
which differ by whole points once anyone clears the ceiling.

**Which figures are per person and which are per household** follows from what
the figure is about, and the split is enforced by the argument shapes rather
than by review:

| Per person — the function takes a LIST | Per household — the function takes the total |
|---|---|
| the payslip, the gross, and the gross a stand-still raise takes (`payslipPanel`, `standStillPay`) | the basket and what it costs (`housingCarveOut`, `exposedSpend`) |
| the position on the net ladder (`earnerRanks`) | rent as a share of take-home (`rentBurden`) |
| the comparison with НСИ's област average (`regionGap`) | the mortgage payment, the 30% line, years-to-a-home (`mortgagePanel`, `homeYears`) |
| | the real-pay verdict in euro (`pocketPerMonth`) |

The left column takes `nets` and has no scalar parameter, so a caller holding
only the household total cannot express the mistake. The rule behind the split:
a **person** is what НСИ's wage, Eurostat's earnings ladder and the insurance
ceiling are all measured on; **money** is what arrives and gets spent, and rent
does not care who earned it.

### The reader may type either side, and it converts in exactly one place

The payslip states a net and the contract states a gross. Which one a reader
knows is not something to guess at, so the pay field takes both and
`view/payroll.js#netsOf` is the **only** place one becomes the other. Everything below
it — the basket, rent as a share of pay, the 30%-of-net mortgage line, the
position on the earnings ladder — is a statement about take-home, and each is
wrong by the whole deduction wedge when fed a gross. The mortgage one is wrong
in the direction that calls a home affordable, which `AGENTS.md` forbids in as
many words.

The amounts travel inside a `pay` object carrying `{ basis, amounts }`, so an
amount cannot reach a function without saying what it is. In gross mode the
payslip is computed **forwards** (`bgPayrollBreakdown`) rather than round-tripped
through the inverse, so the contract figure the reader typed appears in the
breakdown unchanged.

Flipping the toggle **converts in place**: the figure in the box changes and no
result on the page moves — the contract the basket's %/€ toggle already keeps.
What the reader typed in the outgoing basis is stashed, because the round trip
is lossy by a cent in the general case and a salary that creeps while nobody
edits it is its own kind of wrong.

### A household's raise is weighted by what they were paid BEFORE

Each income carries its own raise, and the household's figure is
`Σ net_now / Σ net_before − 1` — not the average of the rates. Take two earners
on the same pay today, one of whom got a rise and one nothing: the plain average
of the two rates comes out above the household's real rise, because the earner
who got the rise is the one whose *current* pay is inflated by it. The
overstatement always flatters.

A raise is typed in euros or in per cent, and euros are turned into a per cent
of the pay **before** it (`raisePctOf`): the pay typed is today's, so 40 € on
750 € is `750 / 710 − 1`, 5.63%, and not the 5.33% that 40 of 750 comes to. The
euros are on the side of the payslip the pay is typed on, and the net/gross
switch converts the two together (`view/payroll.js#convertRaises`).

In gross mode the before-and-after are converted to net **separately**, so a
10% rise on a contract that clears the ceiling is correctly worth more than 10%
in the pocket — contributions stop but the pay does not.

`householdNetRaisePct` returns **NaN unless every earner with pay has stated a
raise**, and the guard runs before the numeric coercion: `null`, `undefined`
and `""` all coerce to 0, and 0 is a legitimate answer («нямаше увеличение»).
A blank read as "no raise" is an invented number (P7) that drags the household's
figure down. The row names the missing income instead of answering around it.

### The labour tax wedge, and the denominator that is the whole point

Two figures, the same euros, and they are not interchangeable:

```
employee side   (gross − net) / gross                       = 22.402 %
labour wedge    (labour cost − net) / labour cost           = 34.748 %
  labour cost = gross + employer contributions
  net         = gross − employee contributions − income tax
```

**The formula is OECD's and the scope is one line wider.** The wedge is every
compulsory payment on employing a person, **the flat 10% included**. Leaving the
tax out would answer a narrower question — what do the contributions take —
under a name that means the wider one.

**It includes the 5% second-pillar contribution, and OECD's own wedge would
not.** ДЗПО to a universal pension fund (УПФ) is 2.2% from the employee and 2.8%
from the employer, and it goes to the worker's own account at a privately
managed pension fund. By OECD's definition that is a non-tax compulsory payment,
which their tax wedge leaves out. They define the wedge as «the sum of personal
income tax, employee and employer social security contributions plus any
payroll taxes, minus any benefits received by the employee, as a percentage of
labour costs», and note that «non-tax compulsory payments are requited and
unrequited compulsory payments to privately-managed funds, welfare agencies or
social insurance schemes outside general governments and to public
enterprises». Both are OECD, *Taxing Wages 2021*, brochure, Box 1 and its note
1 (<https://search.oecd.org/ctp/tax-policy/taxing-wages-brochure.pdf>). It was
read 2026-11-19 from the copy at
<https://www.lavorosi.it/fileadmin/user_upload/PRASSI_2020/ocse-taxing-wages-brochure-cuneo-fiscale.pdf>,
because oecd.org refuses an automated read. The background paper is B. Brys,
«Non-Tax Compulsory Payments as an Additional Burden on Labour Income», *OECD
Taxation Working Papers* No. 8, 2011
(<https://www.oecd.org/en/publications/non-tax-compulsory-payments-as-an-additional-burden-on-labour-income_5kg3h0sn2g6k-en.html>).
So 34.748% is OECD's formula over Bulgaria's whole compulsory bill, the УПФ
inside it, and not the figure OECD's scope would give. The employee-side 22.402%
carries the employee's 2.2% the same way.

**Neither figure may appear without its base named in the same sentence.** They
differ by twelve points, both are true, and a reader who takes 34.7% for a share
of their gross concludes their payslip is wrong. This is the rule §"Which rate
goes into the annuity" applies to the three mortgage rates, and the reason
`/how/` draws two charts rather than one with a toggle: `WedgeChart` is a share
of gross, `LabourCostChart` a share of labour cost, each names its denominator
in its own key, and they may share the rule at the ceiling and nothing else.

**Both sides stop at the same ceiling.** КСО чл. 6, ал. 3 puts contributions on
no more than the maximum insurable income and only THEN splits them between
осигурител and осигурено лице — one capped base, divided afterwards — while
чл. 157, ал. 6 and ЗЗО чл. 40, ал. 1, т. 1 put ДЗПО and health on that same
base. Capping only the employee's half would hold the wedge near 35% at every
salary and make the entire shape above €2400 wrong. At €6000 the employer pays
18.92% of €2400, not of €6000: €454.08, and the wedge is 20.9%.

**ТЗПБ makes the answer a range, and the range is what ships.** The
work-accident contribution is employer-only and set per economic activity
(0.4%–1.1%, ЗБДОО's Приложение № 2), so the wedge below the ceiling runs
34.748% to 35.130%. Ten of the nineteen НСИ sections span several rates —
«Преработваща промишленост» covers 0.5% to 1.1% — so a sector resolves to
`{min, max}` and never to a representative rate. `bgLabourWedge` evaluates both
ends and offers no midpoint, because a midpoint is a rate no statute sets, for
a sector nobody is in. Where a section resolves to one rate the two ends are
equal and the copy states one figure.

**The three bands are a partition, not three measurements.** `bgLabourCost`
returns `netSharePct + employeeSharePct + employerSharePct`, and they sum to 100
by construction rather than by three roundings agreeing — which is what lets the
stacked chart claim the wedge IS the top two bands.

## HICP vs the national CPI

Bulgaria has two official inflation gauges:

- **HICP** (ХИПЦ) — the EU-harmonised index Eurostat publishes
  (`prc_hicp_minr`). This is what vyarno.bg shows, everywhere.
- **National CPI** (ИПЦ) — НСИ's domestic index.

**What parts them is the weights, and only the weights.** НСИ says it in the
method note of every monthly release: «Двата индекса се изчисляват от една и съща
кошница от стоки и услуги и от едни и същи цени, но се различават по използваните
тегла». The ХИПЦ weights are the consumption of all households on Bulgaria's
territory, foreigners' and institutions' included, out of the national accounts;
the ИПЦ weights are the money spending of Bulgarian households, out of the
household budget survey
([November 2026](https://www.nsi.bg/press-release/inflaciya-i-indeksi-na-potrebitelskite-ceni-noemvri-2026-godina-9252)).
The gap moves, and mostly one way. From January 2021 to November 2026 the ИПЦ was
the higher in 51 months of 71, the lower in 18 and level in 2, by at most 3.1
points (September 2022, 18.7% against 15.6%); over the five years to November
2026 НСИ print 40.0% against 35.3%. The explainer on `/` gives no such count,
because no payload holds the ИПЦ to keep it true, and links НСИ's two tables.

**We keep one headline number.** A second competing figure confuses; instead
the in-app explainer says in plain language why НСИ's number can differ. We do
not fetch or publish the national CPI.

## A sector average, and why the card says what an average is

`view/payroll.js#sectorComparison` feeds `mirror.js#wageGap(net, sectorNet)` — the reader's
take-home against НСИ's published average for the NACE Rev 2 section they
picked, both net, `(net − ref) / ref` rounded to whole percent. Nothing else.

**A rank is not available at that granularity and never will be from the current
upstreams.** Probed 2026-08-06: `earn_ses_monthly` carries BG at no NACE section
at all; `nace_r2=J` returns an empty `value` map over a `nace_r2` dimension of
size 0, and the categories the cube does carry for BG are broad groupings, of
which only the whole-economy one is populated
([`nsi.md`](./sources/nsi.md) §"gross wage by economic activity" has
the probes). So the site can report a distance from an average and cannot report
a position in a distribution.

**The average and the middle are not close, and the difference runs against the
reader.** Earnings are right-skewed, so an average sits well above the middle.
Read off the published SES shape in `salary_dist.json`:

| | Field | Standing |
|---|---|---|
| SES mean | `shape.ses_mean` | published |
| SES median | `shape.ladder_ses.P50` | published |
| median ÷ mean | `meanRungPosition#medianPct` | inputs are Eurostat's, **the division is ours** — the card shows both published figures and attributes the ratio to us |
| the mean's own rung | `meanRungPosition#cut` | **modelled** — see below |

So someone well below their sector's average may still be paid more than most
people in it, and a card reporting only the gap would tell them the opposite.

**The two figures are not equally solid, and the copy must not say them in one
voice.** Eurostat publish D1, the median and D9 for BG and nothing between, so
`SES_SURVEYED_CUTS` is `[10, 50, 90]`. The mean falls between two rungs that are
**both interpolated**, piecewise-lognormal in the normal quantile. So the mean
against the median is two published numbers, and "the average sits near the Nth
rung" is read off modelled ones.

**The card states the skew in words and puts no level on screen.** A reader is
told that the average is not the middle and why, a few very high salaries
pulling it up, without a second figure beside it to do arithmetic with.
The rung is computed and the copy attributes it to us. The median-to-mean ratio makes the same point one
step further from the evidence, and stating both put two of our own percentages
in a four-line caveat that a reader has to hold at once. Two published levels
are easier to check than a ratio between them and easier to read than either.
`verify_copy.mjs` §"the average is said not to be the middle, in words and with no
level" fails if a level or a digit reaches the sentence, or if it stops being
gated on the published pair.

What the modelling can and cannot move: a different interpolation between the
published median and D9 shifts the rung by a few points, and cannot put the mean
below the median — that ordering follows from the two published figures alone.
The claim the card rests on is "an average is above the middle", which is
measured; the exact rung is the illustration.

**`mirror.js#meanRungPosition` publishes that correction, and it is exactly
scale-invariant.** Re-levelling multiplies every rung and the mean by one
factor, so the mean's rung is a property of the shape rather than of any
particular average — one rung across every anchor `verify_mirror_math.mjs`
sweeps. It reads Eurostat's ladder alone, so no НСИ figure and no payroll
parameter enters it.

**It takes no anchor, and that is deliberate.** Handed a sector average it would
return a sector percentile — the figure the paragraph above says nobody
publishes. There is no parameter to attempt it through, which is the same device
`headlineRate` uses to stay unable to become Σ(w·r). Do not add one, and do not
multiply a sector average by the national median-to-mean ratio to produce a
sector median: sector dispersions differ from the national one and nothing
published says by how much.

## What a sum buys, city by city

`/kvadrati/` is one division a city: `square metres = sum ÷ price per m²`, where
the price is the median of имот.bg's district averages, the figure `/market/`
and the city's own page print. Nothing is added to the sum or taken from it. The
tax, the notary and the commission depend on the deal and are `/sdelka/`'s, and
the page says beside the answer that they are on top.

A figure is printed whole, and to one decimal under ten square metres, where a
whole number would lose up to a tenth of the home. **It is rounded down**, so no
city is said to give more than the sum pays for, as on the city's own page. The
counts beside a reader's own city, «Повече е в 18 града», compare the figures as
printed: two cities at 74 кв. м are equal to the person reading them, whatever
the next decimal says.

With nothing typed the page works for an example of 100 000 € and calls it one.
Past 5 000 000 € it asks for a smaller sum instead of printing five-digit areas.

## The property market

The figures we compute on `/market/`, and the provenance rule they exist under:
**a figure we computed says so, states the arithmetic in words, and links the
query that returns its inputs.** The page's readers are the ones most likely to
disbelieve it, which is exactly why nothing there rests on being trusted.

**The one link under a figure is the query that returns it.** Eurostat's
databrowser opens a dataset with all of its units at once — `prc_hpi_hsnq`
carries a count, two indices and three rates — so a reader following a table
link under the dwellings-sold figure lands on a view whose default cell is that
dataset's quarter-on-quarter rate for the same country and quarter. One click
from the page's argument to a figure that appears to contradict it. Deep-linking
the unit would mean pinning a URL shape Eurostat do not document, so the line
under the figure carries the `api_url` the payload already has, and the
publisher's whole table is linked once in the section's disclosure.

### The average dwelling transaction

```
avg_deal_eur[q] = value[q] / deals[q]
```

Both sides are Eurostat's own published quarterly figures for the same quarter,
from `prc_hpi_hsvq` and `prc_hpi_hsnq`. Computed **per purchase type** as well
as in total, so new builds and existing dwellings can be read apart.

**A quotient of two published series is only a mean if the two describe one
population, and no gate here can see whether they do.** `validate_house_market`
proves the division reproduces; it would prove exactly as much over two cubes
about different things. What settles it is the publishers' own scope statements,
which are prose and are therefore read and dated rather than checked:

- Eurostat, `prc_hpi_inx_esms` §3.4, read 2026-08-13 — «The number **and** value
  of house sales cover dwellings transacted at national level where the
  purchaser is a household», and «The house sales value reflects the prices paid
  by household buyers and include both the price of land and the price of the
  structure of the dwelling. The prices for new dwellings include VAT. Other
  costs related to the acquisition of the dwelling (e.g. notary fees,
  registration fees, real estate agency commission, bank fees) are excluded.»
- НСИ, ППЖ metadata, read 2026-08-13 — the two are compiled from one pass over
  one register: «стойност на продажбите – измерена като общата сума на
  стойността на всички жилищни продажби в рамките на тримесечието; брой сключени
  сделки - измерва се чрез броя на всички жилищни продажби в рамките на
  тримесечието».

So the quotient is the mean price paid per dwelling sale, land included, VAT
included on new builds, and the buyer's own purchase costs excluded — which is
why the page calls it what a home costs rather than what buying one costs. Both
scope reads are in [`eurostat.md`](./sources/eurostat.md) §"The property cubes"
with their URLs.

Published in `house_market.json` rather than derived in the browser, and that is
the one derivation on the page that is: both inputs are one publisher's, so the
file stays one publisher's data, and a published figure is one a **gate** can
check. `validate_house_market` re-derives every quarter of it from the two
published series and refuses a payload where the division does not reproduce —
an average built from a different quarter's denominator is arithmetically fine,
internally consistent, and wrong in a way no plausibility band would catch.

Eurostat permit derivation on condition it is stated clearly to the end user, so
the envelope carries a modification notice and their non-responsibility clause,
and `derived_from_api_urls` carries the two queries that reproduce it.

**It is a mean, not a median, and not a price per square metre.** A quarter's
mix of flats and houses moves it, which the payload's `method` says and the page
repeats.

### Deals against the same quarter a year earlier

```
change_pct = (deals[q] − deals[q−4 quarters]) / deals[q−4 quarters] × 100
```

Year-on-year rather than quarter-on-quarter, and not for presentation: property
transactions have a strong seasonal shape, so a fall from Q3 to Q4 measures the
calendar. The year-ago quarter is found by **label arithmetic** on the period
string rather than by stepping back four entries in the series — a gap in the
data then yields null and renders nothing, instead of silently comparing against
a neighbouring quarter.

Computed per purchase type as well as in total, for the reason the average deal
is: new builds and existing dwellings move differently in volume, and one
year-on-year figure for the total leaves the table's other two rows reading as
though they had not moved.

### The nominal index and the deflated one

`prc_hpi_q` at `I15_Q` is the house price index in current prices.
`tipsho30` at the same unit is the same index divided by the national accounts
deflator for private final consumption. **Both are Eurostat's, neither is
computed here.** Nominally the index is at its highest and deflated it is below
2008, so the payload carries the two together.

**`/market/` puts the paid index in front and the deflated one in the numbers
table only.** A deflated level in euro is a price nobody paid, and beside the
paid one it reads as a second answer to what the home costs. What the section
sets beside the homes is the site's own measure of inflation, the HICP level on
the same base year (`view/market.js#marketGeneralPrices`): 100 € of 2015 was
152 € on it in November 2026, against 180 € in 2026-Q2 on the deflator inside
`tipsho30`. With
the deflator on the page a reader who has been to `/inflacia/` would find two
answers to what 100 € of 2015 is, so the page never derives it, and the EU
section's deflated switch says beside itself that it is another count.

The pair shares one axis with nothing rescaled, which is a property the
pipeline gates rather than the page assumes: **the four quarters of the base year
each index names average to 100.** That identity is definitional, so anything
else means the cube read is not the cube named — `I15_Q` against `I25_Q` is the
same series on two bases, and the levels they put today at differ by the whole
rebasing factor.

`tipsho30` has no `purchase` dimension. Eurostat deflate the total only, so
there is no new-build/existing split to be had and nothing may imply one.

### The index in euro

**An index level is an economist's object and the data was never the problem.**
A raw level printed «при 100 за базовата година» asks a reader to hold three
conventions at once — that an index carries no unit, that its anchor is a year
somebody picked, and that the level is a ratio written as though it were a
quantity. Eurostat write the base year as 100, so the level IS what a home that
cost 100 € that year costs now: «струваше 100 €, днес струва N €». No
arithmetic of ours stands between the published cell and the sentence, and the
axis, the chart's text alternative and the numbers table print the same euro.
The construction-cost chart and the EU one are read the same way, each from its
own base year.

**The base year is `price_index.base_year` and is never written into a
sentence.** Eurostat rebase, and a year typed into the chart's caption or its
text alternative survives that: the caption stays on the page, beside a chart
whose every digit is still correct, naming the wrong year. `verify_copy.mjs`
§"the market page writes no year and no quarter into its own prose" holds the
general form — every figure on that page is live, so it has no worked examples
and no period belongs in its words.

### Eurostat's flags, and why the page draws them

`status_by_period` carries the publisher's own letters at the quarters they
apply to — `b` break in series, `e` estimate, `p` provisional, `d` definition
differs. They are sparse: a quarter Eurostat did not flag has no entry, so the
presence of one means something rather than being a default to filter.

**A line drawn unbroken across a break the publisher declared is a claim they
declined to make**, on our behalf. The chart marks the break
quarters and the numbers table prints the letter per row, with a key naming only
the letters the series actually carries — a legend for a marker that is nowhere
on the chart is a question a reader cannot answer.

**Both maps are an index's, and the rate is never drawn as a line.** Eurostat
flag `prc_hpi_q` per unit: `I15_Q`'s estimate block sits at 2005-Q1..2009-Q1 and
`RCH_A`'s at 2006-Q1..2010-Q1, a year later because a year-on-year change
inherits its inputs' flag a year on. `price_index.status_by_period` is `I15_Q`'s,
so it belongs to the index chart and its table and to nothing else; the rate
reaches the page only as the newest quarter's cells. Every `b`
and `p` agrees across the two units, so no declared break goes unmarked;
`docs/sources/eurostat.md` §"The property cubes" carries the measurement and why
a second map is not worth a schema change.

### The two charts, and the axis rule they are drawn under

`plotSeries` shapes every series the page draws, and **its minimum is clamped at
or below zero with no way to raise it**. That absence is the guarantee rather
than a default: a y-axis cropped to a property series' own range turns any of
them into a cliff, which is the distortion this page exists not to make, and the
way to keep it out is to leave no caller a floor to set.

The clamp is `min(0, smallest)` rather than a constant zero, because Eurostat's
annual rate has run tens of points either side of zero and a plot that dropped
its negative half would be describing a different market. What is invariant is
that **the drawn scale contains zero**, which is what makes a bar twice as tall
mean twice as much.

A plot whose figure is defined against a reference covers that reference as well
as its data: the index chart's ×1 is the base every reading on it is a multiple
of, and a scale cropped to the data alone would be missing the thing the picture
is about in the quarters the line ran below it.

`verify_render_market.mjs` measures it rather than reading the source: for every
chart on the page, the drawn distances from the zero line to the smallest and the
largest reading have to be in the same ratio as the published figures, which no
floor can survive.

Every chart on the page carries it, and so does every row of small marks in a
table: the bars beside a ranking are drawn on **one shared scale**, because a
column of charts each drawn to its own range is a column of pictures of the
same shape and comparing rows is the only reason to put a chart in a column.

Every chart is also published as a table inside a `<details>`. That is the WCAG
text alternative, the only way to read one quarter off a line running back two
decades, and what makes the page quotable. A pointer, a finger or the arrow keys
put one point in the line over the plot (`Plot.svelte`), and a screen reader goes
through every row by the table. A `<details>` is a disclosure and not an input,
so the rule that this page takes nothing from the reader is untouched.

### The unoccupied share of the dwelling stock

```
unoccupied_pct = census.unoccupied / census.total × 100
```

Derived in the browser from the two counts the census publishes, which are shown
beside it so the division is checkable by eye.

**"Unoccupied" is a residence test, not a presence test**, and the two give
different answers for the same dwelling. Eurostat's census metadata
(`cens_21_esms`, read 2026-08-13): «'Unoccupied conventional dwellings' are
conventional dwellings which are not the usual residence of any person at the
time of the census», and «Dwellings reserved for seasonal or secondary use,
vacant dwellings, as well as conventional dwellings **with persons present but
not included in the census** are classified under the category 'Unoccupied
conventional dwellings'». So second homes and holiday properties are inside the
figure — and so is a flat with somebody sleeping in it who is counted at their
own address. Copy that dates the test to the census night describes a count
nobody took.

### The average deal in years of pay

```
years = avg_deal_eur / (nsi_monthly_gross_eur × 12)
```

**A cross-publisher figure**, and the reason it is worked out by the page:
the numerator is Eurostat's and the denominator is НСИ's, and `docs/legal.md`
§НСИ forbids distributing производни и сборни произведения — so neither
published file may carry the other's number. The two stay apart all the way to
the browser and meet in `mirror.js`, the same pattern the salary ladder uses.

**Gross, not net**, and the caller has to pass a gross figure. A net wage
depends on the payroll table of the year that converted it, which would put a
third publisher's law inside a two-publisher ratio. It reads НСИ's
all-activities row, never a sector.

**The denominator is an employee's wage, and "average wage" claims more than
that.** `Labour_1.1.2.1`'s own sheet title is `AVERAGE GROSS MONTHLY WAGES AND
SALARIES OF THE EMPLOYEES UNDER LABOUR CONTRACT` (read 2026-08-13), so anybody
working for themselves is outside it — and the numerator's buyers are all
households, self-employed ones included. The ratio is still one both publishers
support; the disclosure under the card names the population rather than letting
«средна заплата» stand for everyone earning.

### The quarter НСИ have announced

```
carried[q]  = eurostat[q − 4] × (1 + nsi_change[q] / 100)      rounded to a step
average[q]  = carried value / carried count                    from the unrounded two
```

НСИ announce a quarter's prices, number of sales and sum paid nine or ten days
before Eurostat load the counts and a week more before the sums, and the news
quotes them that day.
`view/market.js#newestHousing` puts that quarter on the end of Eurostat's series
on the page and in no published file, for the count, the sum, the average deal
and the index, and every part of the page that reads those reads it there.
Eurostat's own cell takes its place on the refresh that brings it.

- **The base is Eurostat's own quarter a year earlier**, never a quarter carried
  before it, so no error is carried into the next one.
- **The steps are what the change can support** (`CARRIED_STEPS`): 100 homes, or
  10 where the count is under 20 000, a million euro, 100 € on the average deal
  and a whole point of the index. НСИ print the change to a tenth, which on
  27 000 sales is 14 either way and on 7600 is 4. Checked against every quarter
  both publish, the figure at the step is Eurostat's own or the one beside it.
- **Every year-on-year change printed is НСИ's cell**, never one divided back out
  of a rounded figure.
- **It is said on the page**: a hollow point on a dotted line, «наша сметка» in
  the source line, and a line under the chart naming the quarter. The files a
  reader can take read Eurostat's payload and never this one (`docs/legal.md`
  §НСИ).

### Building permits this year

```
sofar[y] = Σ nsi_permits[y-Qi]             for i = 1..k, the k quarters НСИ have
sofar[y] = annual[y] × Σ index[y-Qi] / Σ index[y-Qj]      i = 1..k, j = 1..4
rate     = sofar[newest] / sofar[newest − 1] − 1
```

The chart is Eurostat's count for each whole year with the running year on the
end, from НСИ's own counts (`view/market.js#permitsByYear`). Every column is
split at the same quarter, by НСИ's counts for the years their sheet covers and
by Eurostat's quarterly index of the same permits, the second line above, for
the years before. **Never the running year against a whole one**: nine months of
2026 beside twelve of 2025 is a collapse nobody measured. The rate in the
sentence is НСИ's counts over НСИ's counts. A quarter's own change is Eurostat's
until НСИ are a quarter ahead of it, and then it is divided from two of НСИ's
counts and says it is ours.

### How much of a purchase is borrowed

```
paid[q]      = Σ value.total             over the four quarters that end with q
net[q]       = book[last month of q] − book[twelve months before]
borrowed[q]  = Σ lending[m] × (1 − renegotiated[m] / 100)   over those twelve months
```

Two shares of `paid[q]`, `net[q] / paid[q]` and `borrowed[q] / paid[q]`, printed
as one range at the newest quarter all three have
(`marketBorrowedShare#between`), in euro of every 100 € paid. **Twelve months
ending with a quarter, never a calendar year**, which would hold the third
quarter's figure back until the following April.

**Nobody publishes this and both sides of it are published**, which is P11's
case rather than a gap: Eurostat carry what households paid for dwellings,
БНБ carry the housing loan book and ЕЦБ the monthly new business. The division
happens on the page for the reason the years-of-pay figure does, and
`docs/legal.md` §БНБ is the half of it that governs a derivation from theirs.

**Two ways of counting, and the page captions neither as the true one.** The net
share is a difference of stocks, so everything repaid and written off during the
year is already out of it and it reaches back to the first twelve months the
value cube covers whole. The gross share counts every euro handed over, less the part ЕЦБ
mark as a household repricing a loan it already had, and starts where the split
series starts. The two bracket the answer, so the sentence and the bar are the
range and the years are the numbers table. Drawn as two lines, one of them dips
under zero when people repay more than they borrow, and a reader needs the
disclosure to read the picture.

**The numerator can fund what the denominator does not count.** Eurostat count
dwellings bought by households at market prices; a housing loan can also pay for
a renovation, a plot, a self-build or a purchase from a company. So this is a
ratio between two measurements rather than a share of one whole, and the page
says so beside the figure rather than in the disclosure.

Three seams, each of them a wrong number rather than a wrong picture:

- **Units.** `prc_hpi_hsvq` is whole euro and both lenders publish millions of
  them. Divided across that seam the share is 0.0%, which reads as a payload
  that failed to fetch rather than as arithmetic.
- **Currency.** Before the changeover ЕЦБ publish the lending twice, the loans
  in lev under one key and the loans in euro under another. The lev ones alone
  are 78% of what was paid for homes in 2025 and both together 84%; unconverted
  lev is past 150%. `mortgage.json` converts the first and adds the second
  (`mortgage.py#all_loans_in_euro`) and says so in `currency`, `bgn_per_eur`
  and `converted_before`; `view/market.js` reads the series only when
  `currency` is `EUR`, so a payload that does not say it is euro throughout
  draws no line.
- **Part years.** Eurostat publish a quarter at a time and ЕЦБ a month at a
  time, so the newest twelve months are short in one of them almost always.
  `trailingYearTotals` refuses a year that is not whole: three quarters of
  spending under twelve months of lending is a share wrong by exactly the
  missing quarter, with every digit in it published.

### The six cities: change against change

Nothing is computed. Both columns are НСИ's own published percentages — the
change in transaction PRICES and the change in the NUMBER of sales, each against
the same quarter a year earlier — selected from two of their workbooks and
joined on the city code.

**There is no level, and none can be built.** Every НСИ city series is an index
or a percentage, and their own лв./кв.м survey ran to 2014-Q2 and was
discontinued, so no publisher gives a transaction price per square metre for any
Bulgarian city. The имот.bg €/m² in the calculator are ASKING prices from
listings — a different measurement — and putting the two in one column would
invent a comparison neither publisher supports. `/market/` says so out loud,
which is P11: uncomputed, not concealed.

**The national change is on the page twice, from two publishers**, and that is
deliberate. НСИ compile the figure and Eurostat disseminate it; they agree to
the decimal, the pipeline gates them against each other, and a reader who checks
one against the other finds that out — worth more than either figure alone on a
page whose argument is that its numbers are checkable.

### Bulgaria against the EU

```
year[geo]  = RCH_A[geo]                                   nominal, Eurostat's own
year[geo]  = (index[geo][q] / index[geo][q − 4] − 1) × 100   deflated
five[geo]  = (index[geo][q] / index[geo][q − 20] − 1) × 100
base[geo]  = (index[geo][q] / 100 − 1) × 100              100 = the base year's average
rank       = 1 + members printed strictly above            ties share, the next skips
```

`q` is the quarter Bulgaria's own series ends, read separately on each side,
because `tipsho30` can land a month after `prc_hpi_q`. **The nominal year is
read, not computed**, for the reason `annual_rate_pct` is: from the index it
missed Eurostat's rate by up to 0.048 pp across the 28 at 2026-Q2, which swaps
neighbours in a ranking. Every other change is ours and comes back with its
`method` and the query that reproduces it.

**Ranked on the value as printed**, one decimal, so two countries the table
shows at the same figure share a place; ranked on the raw quotient, one
«15,5%» would sit above another for a reason no reader can see
(`mirror.js#rankDescending`). **Only member states are ranked.** The EU and the
euro area are reported beside the rank, never in it, because an aggregate in
the list moves every country below it down a place. A country missing either
cell has no row, and the count printed beside a rank is the rows there are;
the note under the table names every member left out of it, for either reason.

The neighbour is Romania: Eurostat publish no index for Greece, and the payload
says so in `not_published`. **A rank is a position, not a verdict**: first on
five years is the fastest rise, which is news to a seller and to a buyer in
opposite directions, and the page says which figure it is and nothing about
whose news.

### Supply: permits and the cost of building

```
permits.changePct  = PCH_SM[q]                         Eurostat's own, q = the block's ref_period
permits.annual     = THS[year]                         thousands of dwellings, as published
new'[q]            = new[q] / mean(new[2021-Q1..Q4]) × 100   the new-dwelling price index on 2021
costSince          = cost[t] − 100                     t = the last quarter both carry
newBuildPriceSince = new'[t] − 100
```

Both construction blocks are dated by their own `ref_period`, which ran a
quarter ahead of the deals at the 2026-12-20 refresh. **The quarter is read
through Eurostat's rate on the same quarter a year earlier, never against the
quarter before**: the series is not seasonally adjusted, and a quarter on
quarter would partly measure the calendar.

**The one figure that is ours is the rebasing.** Eurostat put construction cost
on 2021 and house prices on 2015, so two lines each on its own base would
compare two base years. The new-dwelling index is divided by its own 2021
average, which moves every quarter by one factor and so keeps every ratio in
the series; a base year missing a quarter returns nothing rather than a mean of
three (`mirror.js#rebaseToYear`). **New dwellings, not the total**: an existing
flat's price has no construction cost in it. Both lines run from 2021-Q1 to the
last quarter both carry, on one scale from zero.

What the pair can say is which grew faster since 2021: at 2026-Q2 construction
cost stood at 230.8 and the rebased new-dwelling price at 178.3. It cannot say
what a builder earns, because the price also carries land, VAT and the
developer's margin, and the cost index carries none of them.

### House prices against income

```
ratio[geo][y]  = (P[y] / Y[y]) / mean over the cube's years of (P / Y) × 100   Eurostat's own
offAverage     = round(ratio[BG][latest]) − 100                               ours, a subtraction
risingSince    = the lowest year, only when it came after the highest
                 and the newest year is above the one before it
```

`P` is the house price index and `Y` adjusted gross disposable income per head
(`docs/sources/eurostat.md` §"`tipsho60`"). **Each country is against its own
average since 2000**, so a level says how far a country is from its own past and
nothing about whose homes take more incomes to buy. The page draws Bulgaria and
the EU and ranks nobody: Bulgaria at 64 and Portugal at 137 in one list read as
Bulgaria being the cheap one.

The sentence says how far Bulgaria is from its own average and since when prices
have outrun incomes. The second half has no year to name while the lowest
reading is older than the highest, or once the ratio stops rising, and then it is
not printed.

**Against rents the answer is the opposite, and the same sentence says so** while
it is, with the two amounts 100 € of the base year became
(`view/market.js#homesAgainstRents`). Never as a percentage: §"What we
deliberately do not do" is why.

### Overcrowding and leaving home

```
share[geo][y]  = Eurostat's own, one decimal                  ilc_lvho05a, ilc_lvps08
rank           = 1 + members printed strictly above, at one decimal
change         = share[BG][to] − share[BG][from]              points, from = first year both lines carry
sincePeak      = share[BG][to] − max(share[BG])               points, only when the peak is an earlier year
```

Unlike the price-to-income ratio, **these are levels every country shares**, so
the rank does compare countries: Bulgaria third for overcrowding in 2025, eighth
for 25-34-year-olds in their parents' household. Each change is two published
cells of one series subtracted and rounded to the one decimal both are printed
at (`mirror.js#changePoints`), so the difference on the screen is the one a
reader gets from the two figures beside it. `marketConditionsTable` joins the two
cubes on the geo code into one row per member, and hands the page Bulgaria's
halves only where they are of the headline's own year; the definitions, and why
25-34, are in `docs/sources/eurostat.md` §"`ilc_lvho05a` and `ilc_lvps08`".

### Population by област

```
change[r]      = (TOTAL[r][to] / TOTAL[r][from] − 1) × 100     from = the first year, 2000
groupShare[r]  = group[r][to] / TOTAL[r][to] × 100              Y_LT15, Y15-64, Y_GE65
rank           = 1 + области printed strictly above, at one decimal
```

Counts on 1 January, so `to` is the start of a year and never an average over
it. **The change is ranked, not the count**: Sofia-city's size is not news, and
that it is the one област with more people than in 2000 is. The three shares
add to 100 because the three groups add to the total, which the pipeline holds
exactly. Names come from `region_salary.json` through `view/region.js`'s
renamer, so the two Софии print as the picker prints them.

### Every field the page loads, and what happens to it

Every payload the page loads is below, field by field: **drawn, or not drawn
with the reason.** A field that is neither is a gap, and this list is where one
shows.

Envelope fields — `schema_version`, `as_of`, `source`, `payload_name`, `notes`,
`disclaimer`, `_role`, `dataset`, `unit`, `method`, `note` — are machine-facing
or feed the staleness banner, and are not listed per block below.

**`house_market.json`**

| Field | Where it goes |
|---|---|
| `deals.series_by_period.total` | the volume chart and its numbers table |
| `deals.series_by_period.{new,existing}` | the sales column of §prices' table, as a change on a year earlier, and the new homes in §volume's sentence, at `ref_period` |
| `value.series_by_period.total` | the average-deal table's «Платено общо» at `ref_period`, and the denominator of both borrowed shares, summed over the twelve months each quarter ends |
| `value.series_by_period.{new,existing}` | the average-deal table's other two «Платено общо» cells, at `ref_period` |
| `price_index.series_by_period.total` | the index chart and its numbers table, the published level read as euro per 100 € of the base year |
| `price_index.annual_rate_pct.{total,new,existing}` | the total, in §prices' disclosure, as the check on НСИ's copy; the split is НСИ's in the table |
| `price_index.status_by_period` | the break rules on the INDEX chart, its flag column, and the key. Of the rate it marks one thing, the `p` on a quarter НСИ may still correct, which both units carry alike (`view/market.js#nsiHousingPreliminary`): this is `I15_Q`'s map and the rate is `RCH_A`, flagged separately |
| `price_index.base_year` | «жилище, което през {year} г. струваше 100 €», the disclosure and the chart's text alternative |
| `price_index_real.series_by_period` | its own column in the index numbers table |
| `price_index_real.status_by_period` | the flag key |
| `avg_deal_eur.series_by_period.{new,existing}` | the average-deal chart and its numbers table |
| `avg_deal_eur.series_by_period.total` | the average-deal tile, sentence and table, and the years of gross pay in §deal's disclosure |
| `avg_deal_eur.derived_from_api_urls` | the two disclosure links, twice |
| `ref_period`, `rate_ref_period` | every period caption in the section |
| `price_index_eu.annual_rate_pct`, `rate_ref_period` | the EU ranking over a year in money, read as published |
| `price_index_eu.series_by_geo` | the EU ranking over five years and since the base, and the Bulgaria, neighbour and EU lines of the EU chart with its numbers table |
| `price_index_real_eu.series_by_geo` | the same ranking and lines deflated, behind the section's switch, which says whose deflator it is |
| `price_index_eu.not_published`, `price_index_real_eu.not_published` | the note's sentence naming the members with no index, beside the members a span has no figure for |
| `price_index_eu.base_year` | the «от {year} г.» switch, the chart's 100 and its text alternative |
| `building_permits.annual_rate_pct`, `ref_period` | the quarter's change in §supply's sentence |
| `building_permits.annual.dwellings_thousands_by_year` | §supply's permits chart up to its last whole year, its numbers table and the sentence above it |
| `building_permits.series_by_period` | where each earlier year's column is split, never drawn as the index it is (§"Building permits this year") |
| `construction_cost.series_by_period`, `base_year` | §cost's line from the base year's first quarter, its numbers table, and the sentence above it |
| `construction_cost.status_by_period` | the cost numbers table's note column and its key |
| `price_index.series_by_period.new` | rebased to `construction_cost.base_year`, §cost's new-dwelling line, which is ours and says so |

Not drawn, and why. **`price_index.annual_rate_pct` as a series**: its columns
are the index chart's own movement told a second time, a year apart, and the
page draws each quarter once. **`value`'s forty-five quarters of total turnover,
as a line of its own**: it is the count times the average and both of those are
already plotted, so a third chart would restate two the page has. Its
twelve-month sums are the denominator §borrowed divides into. **The index and the
rate split by purchase type as SERIES**: `tipsho30` has no purchase dimension, so a split
nominal line would have no deflated twin beside it and the pair is the point of
that chart; the split is on the page as the tables' three rows. **`avg_deal_eur`
as a total LINE**: a mean over whatever sold that quarter moves with the mix,
and a line invites the reading the mix will not support.
**`avg_deal_eur.latest`**: the same cell as `series_by_period[ref_period]`,
which is the one the payload dates. **`price_index_eu.status_by_geo`,
`.rate_status` and their deflated twin**: the ranking has no flag column,
because the newest quarter is provisional for most members at once and thirty
rows would carry one letter that says so; the query under the table returns
them. **`building_permits.annual.index_by_year`**: the level the annual count is
checked against. **`construction_cost.annual_rate_pct`**: the newest quarter on
a year earlier, which the view reads; the section compares the two lines since
the base year, and a third change beside them would be a second window on one of
them.

**`house_market_structure.json`**

| Field | Where it goes |
|---|---|
| `tenure.{owner,owner_with_mortgage,owner_no_mortgage,rent,rent_market_price,rent_reduced_or_free}_pct` | all six, the tenure table |
| `census_dwellings.{total,occupied,unoccupied}` | the census sentence and bar; the unoccupied share is derived from two of them |
| `housing_cost_overburden.series_by_period`, `value_pct`, `ref_period` | the overburden chart, its numbers table, and the sentence above it |
| `price_to_income.series_by_geo.{BG,EU27_2020}`, `ref_period` | §pti's two lines, their numbers table and the sentence above them |
| `price_to_income.status_by_geo.{BG,EU27_2020}` | the numbers table's note column |
| `overcrowding.series_by_geo`, `with_parents.series_by_geo`, each `ref_period` | §living's sortable table, a row per member with both averages, and Bulgaria's two shares beside the EU's in the sentence above it |
| `overcrowding.status_by_geo`, `with_parents.status_by_geo` at `ref_period` | in words in §living's disclosure, naming the members each letter marks |
| `overcrowding.bg_halves`, `with_parents.bg_halves` | §living's disclosure, below and above the poverty line and men and women, at the headline's year only |
| `population.national`, `series_by_region`, `ref_period` | §people's sortable table, a row per област and one for the country, the sentence above it, and the chart of the place a reader picked with its numbers table |
| `population.first_estimate` | §people's sentence and the end of the country's line, with its own source beside the regions', at the 1 January they have not reached |
| `population.national_status`, `status_by_region` | the note column of that numbers table, where Eurostat flag a year of the line of everybody |

Not drawn: **`tenure.total_pct`**, which is 100 by construction. The two marked
rows add to it in front of the reader, which is the check; a row reading 100.0
is the arithmetic printed rather than shown. **`price_to_income`'s other
members**: each is against its own past, so a list of them ranks nothing a
reader could use. **`price_to_income.index_bg`**: the fixed-base twin of
Bulgaria's line, which already shows the fall. **`overcrowding` and
`with_parents` before `ref_period`, and `bg_halves_status`**: the section compares
members at one year, and the query under the table returns the history and its
letters. **`population`'s under-15s**: what is left between the line of
everybody and the two age groups drawn under it, so a fourth line would add a
difference the reader can already see. **`population.nuts3_by_region`**:
Eurostat's code for each област, which the query under the table carries.

**`nsi_housing.json`**

| Field | Where it goes |
|---|---|
| `national_price_index_yoy.value_pct.{total,new,existing}` | the price column of §prices' table; the total also as the opening sentence and the market tool's tile, all through `view/market.js#marketHeadlinePrice` |
| `national_price_index_yoy.series_by_period.total`, `national_deals_yoy`, `national_value_yoy`, each past Eurostat's newest quarter | the carried quarter of the index, the count, the sum and the average deal (§"The quarter НСИ have announced"), on this page, in `/naem-ili-pokupka/`'s example and in `/credit/`'s |
| `building_permits.series_by_period` | the running year's column in §supply, the same quarters of the year before it, and the sentence over the chart |
| `national_price_index_yoy.ref_period`, `city_price_index_yoy.ref_period`, `city_deals_yoy.ref_period` | the newest quarter of each workbook, which НСИ's footnotes call preliminary and the source lines do too |
| `city_price_index_yoy.cities[].{value_pct, ref_period}` | the same column, a row per city, a cell carrying its own quarter where that is not the table's |
| `city_price_index_yoy.cities[].series_by_period` | the city price numbers table in §prices' disclosure, and from the first quarter of its sales the second chart on the city's own page |
| `city_deals_yoy.cities[].{value_pct, ref_period}` | the sales column beside it |
| `city_deals_yoy.cities[].series_by_period` | the city sales numbers table in the same disclosure, and the first chart on the city's own page |

Not drawn: **`national_price_index_yoy.series_by_period` as a series**. It is the same
statistic as Eurostat's `annual_rate_pct`, from the body that compiles it rather
than the body that disseminates it, and the pipeline gates the two against each
other; neither is drawn as a series, for the reason under `house_market.json`.
The cross-publisher claim is one sentence in §prices' disclosure, Eurostat's
figure at its own quarter.

The two histories are **two numbers tables rather than one**: `HSI_2.4.5` starts
years after the price workbook, so one table would invite a comparison across
two windows, and each has room to state where it begins.

**`credit.json`** — `outstanding.volume_by_period.housing`, at the last month of
each quarter, for the net borrowed share, and `outstanding.source_url` to cite it.
Everything else in that file belongs to `/credit/`.

**`mortgage.json`** — `new_business.value_pct`, `series_by_period` and `splice`
for the loan rate's tile, its sentence and its chart, and
`new_business.monthly_volume.series_by_period` with
`new_business_split.renegotiated_share_by_period`, and the `source_url` of each,
for the gross half of the borrowed share. Everything else belongs to `/credit/`
and to the calculator's mortgage panel.

**`payroll.json`** — the table `payrollParams` reads, for the take-home figure
behind every city's years of pay.

**`sector_salary.json`** — the `Total` row's `series_by_period` cell for the
average deal's own quarter (its `value_eur` and the payload's `ref_period` only
where НСИ carry no such cell) and `source_url`, for the years of gross pay in
§deal's disclosure. Everything else in that file belongs to the calculator's
sector comparison.

**`hicp_headline.json`** — `latest_index`, `index_base_year` and
`api_url_index`, for what everything people buy costs beside the homes. Only
while the two base years are the same.

**`hicp_categories.json`** — `CP041`'s `annual_rate_pct`, `ref_period` and
`api_url`, for the renters' sentence, and the `rents` block for the chart under
it, drawn with the home price index only while the two base years are the same.
Everything else is the calculator's basket.

## Benefits: sick leave, maternity, unemployment

`src/lib/benefits.js`, a sibling of `mirror.js` that only one page loads.
[`sources/benefits.md`](./sources/benefits.md) §"The arithmetic" has the
formulas with the article behind each, and the calculations of НОИ's own that
`verify_benefits.mjs` reproduces.

## What we deliberately do not do

| Idea | Why not |
|---|---|
| A salary percentile within a sector | Nobody publishes a pay distribution by economic activity for BG — the figure would be invented, not derived |
| A sector median from the national median-to-mean ratio | 0.7429 is the country's shape; applying it to a section asserts that section's dispersion, which nothing measures |
| Derive `annual_rate_pct` from the index | 0.1–0.3 pp gap from the headline; users notice |
| Pre-compute cumulative rates per anchor year | Bloats the JSON; the site computes it in O(1) |
| Cache weights at a fixed year | Eurostat rebalances annually |
| A second headline number (НСИ CPI) | One gauge per gauge; the distinction is explained in prose instead |
| Home prices against rents in one percentage | It is the starting year's: in 2026-Q2 `prc_hpi_q` over `CP041` stood 40% above its average since 2005, 34% since 2015, 20% since 2020, and level with 2008-Q3 |
| «Still below 2008 after inflation» | 2026-Q2 is 6.9% below 2008-Q3 on the deflator in `tipsho30` and 15.4% above it on the HICP this site calls inflation, so the choice of deflator decides the sign |
| «First releases show no lean» | They do, both ways. НСИ's first estimate of growth was later cut in 13 quarters of 17 in 2015–2019 and raised in 15 of 20 in 2020–2024, and unemployment for 2011–2020 stands higher today than first published in 115 months of 120 (`ei_lm_m_vtgfix`) |
| Trust upstream "annual average" rates | A 12-month mean is a different concept from point-in-time YoY |
| Compute the mortgage payment from the APRC | Folds fees in as if they were monthly interest |
| Show a scraped "best offer" mortgage rate | Advertised promo from-rates with unstated conditions are marketing copy, not a statistic |

## Where the SPA does each of these

`mirror.js` holds the formulas; **which** published number goes into each is
`src/lib/view/`. The load-bearing pairings:

| This doc says | Enforced by |
|---|---|
| the rate is verbatim, never derived | `view/results.js#headlineRate` takes only the headline payload |
| the annuity gets the AAR, never the APRC | `view/home.js#mortgagePanel` (`verify_view_home.mjs`) |
| a typed rate is worked as a contract's, the published one as effective | `view/loan.js#loanRate` returns the rate with its kind; `loanPanel` takes the two whole and `calculator.svelte.js#homeRate` hands both to `mortgagePanel` (`verify_view_loan.mjs`, `verify_view_home.mjs`) |
| savings erosion is since-2020, not the user's rate | `view/results.js#savingsSince2020` takes the payloads, not a rate |
| the savings card deflates by Eurostat's own all-items index | `view/results.js#savingsSince2020` prefers `hicp_headline.json`'s TOTAL index and returns `basis` |
| a sum from an earlier year moves by the savings card's rate | `view/oldmoney.js#oldMoney` goes through `mirror.js#rateFor` on the same payload; `verify_view_oldmoney.mjs` holds the two to one figure at 2020 |
| the average basket's rate is Eurostat's own over every window | `view/results.js#averageRate` reads `hicp_headline.json` and returns the extract's address with it, and no address where the groups had to stand in |
| the loan is bounded by regulation | `mortgagePanel` reads `lending_limits`; it does not accept a down payment |
| the side of the line is read off the share as printed | `view/results.js#lineVerdict` returns the shown percent with its side; `mortgagePanel`'s `capVerdict` and `rentVerdict` are the only verdicts either row reads |
| a verify link resolves to the number beside it | `view/basket.js#verifyUrl(row, anchor)` |
| a since-the-euro figure is labelled with the months it covers | `view/basket.js#euroWindow` returns both, the end off `latest_index.time`, or null where a row cannot answer |
| a shared number must not reconstruct a private one | `view/share.js#sharePayload` takes no salary; `SHARE_FIELDS` is the closed list of what travels, and no € reaches what `sheets/home.js#homeSent` makes of it, in either language |
| a shared ranking must not reconstruct a private one either | the ladder position is kept off every share surface: `mirror.js#percentile` inverts through the published rungs, so "ahead of 34%" IS the salary |
| the payslip itemises a gross, never the typed net as if it were one | `view/payroll.js#payslipPanel` takes `pay.basis` and hands it to `bgHouseholdPayroll`, so a typed gross is itemised as a gross and a typed net is inverted first — the basis travels with the amounts and cannot be assumed |
| the breakdown's rates are the published ones | `payslipPanel` takes `payroll.json`, not a params object |
| the insurance ceiling is per contract, never per household | `payslipPanel` and `standStillPay` take a list and have no scalar parameter |
| the stand-still ask is priced through the payroll, never grossed up by a rate | `view/payroll.js#standStillPay` re-inverts each scaled net through `bgHouseholdPayroll`, so a euro in hand costs more gross below the ceiling than above it |
| an amount never travels without its basis | both take `pay = { basis, amounts }`; `view/payroll.js#netsOf` is the only net↔gross conversion |
| a household's raise is weighted by the earlier pay | `mirror.js#householdNetRaisePct`; a blank raise returns NaN rather than reading as 0% |
| the earnings ladder ranks people, not households | `view/payroll.js#earnerRanks` returns one row per earner; there is no total to pass it |
| the wage comparator measures a wage against a wage | `view/payroll.js#regionGap` compares earner by earner |
| both wage comparators round and dead-band alike | `mirror.js#wageGap` is the only place either computes a distance; `verify_wiring.mjs` asserts no `view/` module computes one |
| the borrowed share never divides leva by a euro figure | `mortgage.json` publishes the volume in euro and marks it, and `view/market.js#marketBorrowedShare` draws no gross line from a volume not marked `EUR` |
| an EU rank is a member's place on the value as printed, with the aggregates beside it | `view/market.js#marketEuComparison` reads `RCH_A` for the nominal year and ranks through `mirror.js#rankDescending`, which takes the printed precision and has no default |
| construction cost is set against the new-dwelling price index on one base, over the quarters both carry | `view/market.js#marketSupply` rebases the `new` field through `mirror.js#rebaseToYear` at `construction_cost.base_year` |
| a price-to-income level is a distance from the country's own past, so the members are never ranked by it | `view/market.js#marketPriceToIncome` returns Bulgaria and the EU average and no order of the members |
| a change in a share is the difference a reader gets from the two printed shares | `view/market.js#marketHousingConditions` subtracts through `mirror.js#changePoints` at `CONDITIONS_DECIMALS`, which has no default |
| an област's population is named as the picker names it | `view/market.js#marketRegionPopulation` reads the names through `view/region.js#regionDisplayName`, without `region_salary.json` takes the city's from `city_price.json`, and gives an област neither names no row |
| a city's page counts its област's people, never the city's, and Sofia's are Sofia-city's | `view/city.js#cityPeople` reads `marketRegionPopulation`'s row under the city's own code and returns nothing without the област's name; `verify_view_city.mjs` walks every payload city through it |
| the sector card can never become a sector rank | `mirror.js#meanRungPosition` takes no anchor, so there is no parameter to hand it a sector average through |
| a sum's square metres are at the price the city's own page prints | `view/squares.js#squaresPage` reads its prices through `view/map.js#priceMap`; `verify_view_squares.mjs` multiplies every figure back |
| the picture of `/kvadrati/` cannot carry the reader's sum | `view/squares.js#pictureRows` takes the payloads and nothing else |
| a deal's fees and tax are charged on the higher of the price and the tax valuation, and the broker's share on the price | `view/deal.js#buyerPanel` takes both and passes `mirror.js#buyerCosts` the base and the price separately (`verify_view_deal.mjs`) |
| a deal is priced by the law and the БНБ limits of the day it is signed | `buyerPanel` and `dealMortgage` take the deal's date; `dealLawInForce` switches чл. 47а on by it, and the limits go through `view/home.js#mortgageInForce` |
| a deal's loan is the calculator's | `buyerPanel` calls `view/home.js#mortgagePanel`, so the AAR, the down payment and the 30% line cannot differ between the two pages |
| the two paths' loan, costs and limits are the calculator's and the deal page's | `view/rentbuy.js#rentBuyPanel` takes `loanRate`'s rate with its kind, `mirror.js#buyerCosts` under `dealLawInForce`, and the limits in `rentBuyBasis` (`verify_view_rentbuy.mjs`) |
| a seller's blank purchase price is unanswered, not zero | `view/deal.js#sellerPanel` returns `needsAcquisition` rather than taxing the whole price |

## Cross-references

- [`architecture.md`](./architecture.md) — the system map
- [`data-sources.md`](./data-sources.md) — each dataset's quirks
- [`validation-gates.md`](./validation-gates.md) — what each gate catches
- `pipeline/src/vyarno_pipeline/transform.py`, `validate.py` — the implementation
