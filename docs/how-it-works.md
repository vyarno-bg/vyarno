# How this works, explained plainly

The no-jargon companion to [`math.md`](./math.md). Readable by anyone; the
precise contract is in `math.md`.

The same explanation, shortened, is shown to visitors inside the app — the "How
does this work, and what is Eurostat?" panel above the footer. If the app's
promise changes, this page changes with it.

## 1. The one idea

**We invent no number.** Every figure on the screen is an official number
published by Eurostat, or for a few non-inflation extras by НСИ, БНБ or the ЕЦБ.
The one exception is the €/m² for a city, which is имот.bg's asking prices —
what sellers ask, not what anybody paid, and the page says so wherever it
appears.
The app's whole job is to *copy* those numbers, *combine* them with what a
person tells us they spend, and *link back* to the exact source so anyone can
check. If a number cannot be traced to a public source, it does not belong in
the app.

## 2. What Eurostat is

Eurostat is the European Union's official statistics office. Every month НСИ,
Bulgaria's statistics office, collects consumer prices across the country —
food, electricity, rent, fuel, medicine — and builds the index from them;
Eurostat sets the common method, checks it was followed, and publishes the
results free, public and machine-readable. It is the same data that produces
the inflation figure you hear in the news; we go to the source instead of
quoting a headline.

Bulgaria's price data at Eurostat is **HICP**, the Harmonised Index of Consumer
Prices. "Harmonised" means every EU country measures it the same way. Prices are
grouped into **13 categories** by a standard classification called **ECOICOP**
(`CP01`…`CP13`): CP01 food, CP04 utilities and rent, CP07 transport and fuel,
and so on. **The app's 13 sliders are exactly these 13 categories.** Each splits
again into sub-groups — transport is buying a car, running a car, tickets,
deliveries — and the "+" beside a group lets you set your own split. That matters:
someone who takes the bus daily and someone who fills a tank weekly face very
different transport inflation, even though the national average lumps them
together.

> **A note on the number 13.** Older Bulgarian inflation tables have 12
> categories, the last a catch-all called "Miscellaneous". Eurostat split it:
> CP12 is now insurance and financial services, and a new CP13 covers personal
> care, social protection and everything else. That is why the two do not line
> up.

## 3. The three things we take from Eurostat

| In plain words | Eurostat source | What it gives us |
|---|---|---|
| The **"how much more" %** | `prc_hicp_minr`, unit `RCH_A` | A ready-made annual rate per category: how much more expensive food is than a year ago, in percent. |
| The **price index** | `prc_hicp_minr`, unit `I15` | A number per category that climbs as prices rise — the raw material for "since any year" comparisons. |
| The **basket recipe (weights)** | `prc_hicp_iw` | How a typical person splits their money across the 13 categories: so much of every 100 € on food, so much on transport. |

The rate and the index live in the **same** Eurostat cube, just at different
"unit" settings, so they are always for the same month. The weights come from a
separate annual dataset.

## 4. What an index is

Instead of tracking prices in currency, Eurostat gives each category an
**index** — a plain number that starts somewhere and climbs as prices go up.
Where it starts does not matter, because only the ratio between two readings
does. With round numbers, not Eurostat's:

```
food index at the end of 2020 = 120
food index now                = 180
→ 180 ÷ 120 = 1.5 → food costs 50% more than at the end of 2020
```

That single division — today's index ÷ the index in the year you pick — is how
the app produces every "your basket is up X% since [year]" number. Pick 2022 and
it divides by the 2022 index instead. No magic, just a ratio.

### Why the index numbers look odd

Eurostat starts its indices at 100 back in **2015**, so the levels do not read
the way you might expect: no year the anchor selector offers reads 100, and the
oldest ones read well under it. We leave them exactly as published rather
than rescaling them to a tidier scale, and nothing on screen suffers for it —
every figure the app shows is one index value divided by another, and a common
scale cancels in a division. What it buys is that the "check this number" link
next to a row returns the same digits the app used.

The trap is what happens if only *some* of the values get rescaled. Dividing a
number on one base by a number on another is like measuring your height in
inches at the top and centimetres at the bottom: a number comes out, and it is
nonsense.

**The rule: every index field stays on the base Eurostat published it on.** In
the data that means `index_by_year` and `latest_index` are never scaled, so
they cannot drift apart.

There is a corollary worth knowing. The "last 12 months" number divides this
month's index by the index twelve months ago. If both are wrong by the same
scale factor the error cancels and the number looks perfectly correct — **even
while a "since year Y" number is badly wrong.** So the 12-month view can never be
the only sanity check; always verify a since-a-year number against the raw
Eurostat series too, and check the OLDEST year on offer: the further back the
anchor, the larger a base mistake reads.

## 5. Why your number can differ from "official inflation"

The strip over the calculator, or under its answer on a phone, shows one number:
Eurostat's official inflation for the **average** basket, every Bulgarian pooled
together. The
calculator shows *your* number, using *your* group shares. They differ for one
honest reason: **your basket is not the average basket.** Spend more than average
on things rising fast and your inflation is higher; spend more on flat or
falling things and it is lower.

Your number is worked out the way you would do it with last year's receipts: what
you spend on each group today, divided by how much that group rose, is what the
same things cost before. Add those up, compare the two bills, and that is your
inflation. The number set beside it as "average for
Bulgaria" is Eurostat's own.

One footnote: for about two weeks after a flash release the national rate is a
month ahead of the groups, because that is the order Eurostat publish them in.
Every figure states its own month. You can click through to verify either.

## 5b. Why НСИ sometimes reports a slightly different number

Bulgaria has **two** official inflation numbers. We show Eurostat's
**harmonised** index (HICP / ХИПЦ) — the EU-wide measure Bulgaria adopted the
euro under. НСИ, the national statistics office, also publishes its own
**national** index (CPI / ИПЦ). The goods and the prices in the two are the same.
What differs is how much each thing counts: the national one goes by what
Bulgarian households spend, and the harmonised one also counts what foreigners
spend here. Some months the two are a tenth apart, some months more.

Both are correct. We deliberately
show **one** number for clarity rather than two that compete, but we say so out
loud in the app's "How does this work?" panel so nobody thinks one source is
wrong. We do not fetch or publish the national CPI.

## 6. Why you can trust the totals: the parts add up

Add up the 13 categories by their basket weights and the result sits beside
Eurostat's official headline without matching it. They are not the same number,
and the honest explanation is worth a paragraph, because most tools quietly hide
it. Eurostat re-does the basket recipe every January and links the new year to
the old one at December, so a "last 12 months" figure spans two recipes while a
simple weighted average uses only this year's. The two land close and not on one
figure. Neither is wrong — they answer slightly different questions — so **the
calculator prints Eurostat's, and `/how/` shows both and says which is which.**

The exact version *does* hold, and it is what the pipeline checks before
publishing: within a single year, the official all-items index is exactly the
weighted average of the 13 categories, linked at the previous December. On
Bulgaria's real data that has to come out right to within **0.02 percentage
points**, or nothing is published. If it ever fails,
the fix is to repair the connector, **never** to loosen the check until it
passes.

A second gate has nothing to do with arithmetic: before anything is published,
the pipeline checks that Eurostat's *weights* file and its *prices* file agree,
category by category, on what each code means — so a weight for one bucket can
never sit beside a price rise for another.

Two smaller rules keep this trustworthy:

- **The rate is copied verbatim, never recomputed.** Eurostat's published index
  is rounded to two decimals but its published rate comes from a more precise
  internal one. Deriving the rate ourselves would be off by 0.1–0.3 pp —
  invisible on a chart, but on a calculator the categories would not add up to
  the headline and people would notice.
- **Only finished years count.** A year's index enters the "since year" math
  only once December is published. The current half-finished year is dropped,
  otherwise "2026" would secretly mean "June 2026" and every comparison would
  quietly drift.

## 7. The other numbers

A few cards use non-Eurostat sources. Same rule — every number is sourced and
linked:

- **Your област's average wage** — НСИ's gross wage for the област you pick,
  converted to net for a
  fair net-vs-net comparison with the user's take-home pay.
- **Average wage in your line of work** — the same НСИ quarterly release, cut by
  economic activity instead of by region: 19 sections, each carrying НСИ's own
  Bulgarian and English name. It is an **average**, and the card says so in as
  many words, because nobody publishes how pay is spread inside a Bulgarian
  sector. That matters more than it sounds. Pay is lopsided — a few large
  salaries pull the average up — so the average sits above the middle, and being
  below your sector's average is not the same as being paid less than most
  people in it. The card says so in words rather than printing a second figure,
  because the correction is the point and a number beside it invites the
  arithmetic we are warning against.
  This table covers the whole country while the област line above it covers one
  district, and both figures are shown rather than one divided by the other.
- **Mortgage rate** — the ЕЦБ's sector average for home loans signed in the
  month the figure names. The all-in cost including fees (the APRC/ГПР) is
  shown as a sub-caption, so the cheaper headline is never the only number on
  screen.
- **Your city's €/m²** — per-district figures from имот.bg for the cities
  they cover, because no
  official machine-readable €/m² *level* series exists for Bulgaria: Eurostat
  publishes a price *change* index, not an absolute price per square metre.
- **Salary ladder ("where you stand")** — two official numbers combined, because
  neither is enough alone. The **shape** of pay (who earns what) comes from
  Eurostat's Structure of Earnings Survey — the right unit, individual gross
  earnings, but published only every few years. The **level** is НСИ's latest
  average gross wage across all activities, refreshed each quarter; we scale the
  shape so its average matches it. Then each rung is converted to net and
  compared to the user's take-home pay.

  **Both halves are the country's, and the ladder does not follow the област you
  picked.** The survey measures how pay is spread across Bulgaria and nobody
  measures it inside a single област, so setting a national spread against one
  district's average would assert something nothing has counted. The card says
  so, and it means the same wage places you higher in a lower-paid област than
  the figure shows.

Full provenance for each is in [`data-sources.md`](./data-sources.md).

## 8. How a number gets from Eurostat to the screen

The pipeline runs on a schedule — one arm per upstream, on its own cadence, plus
by hand when somebody wants a refresh now. It copies the official data, runs the
gates, and writes a small JSON file per subject, each stamped with its date.
A run that finds a new figure opens a pull request, which merges itself once
every check on it is green, unless a person holds it. Those files are committed
and shipped alongside the site.

**Your browser downloads those files and never calls Eurostat.** Everything
personal — your salary, your basket, your rent, your savings — is computed in
your own tab and sent nowhere. That is why the page is fast, why the numbers are
the same for everyone on the same day, and why there is nothing for us to hold
about you. [The privacy notice](https://vyarno.bg/legal/#privacy) says so, and
the Content-Security-Policy the site is served with enforces it.

The full system map is in [`architecture.md`](./architecture.md).

## 9. If you are about to change the math

Read [`math.md`](./math.md) §"Invariants that must never break" first. The short
version:

1. Keep every index field on the base Eurostat published it on — the same one, unscaled (§4).
2. The 12-month view hides base bugs — **also check a since-year number** (§4).
3. Take the official rate **verbatim**; do not recompute it (§6).
4. Never widen a reconciliation tolerance to make a red gate go green (§6).
5. Only completed (December-published) years enter the "since year" math (§6).
6. Real and cumulative change is always a **ratio**, never a subtraction.

## Cross-references

- [`math.md`](./math.md) — the exact formulas and the invariant contract
- [`data-sources.md`](./data-sources.md) — every source, with provenance tags
- [`architecture.md`](./architecture.md) — the system map
