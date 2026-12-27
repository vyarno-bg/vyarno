# Validation gates

Seven gates block the HICP publish, five more hold its item list (§"Item
gates"), and three more guard the by-sector wage, unemployment and EU comparison
payloads. Every other arm carries its own, listed in §"Which gates run for which
`--source`", and two run across arms: no curve skips a period, and no figure
carries float noise. They run in order, short-circuit on the first failure, and
never pass silently. On any failure the CLI exits **before** that arm's publish,
so no payload on disk is the output of a run that failed its gates. One more
looks at what was written, before anything is committed: no period goes back
(§"The period gate").

**`--source all` is per arm, not per run.** The arms run in sequence and each
publishes on success, so a failure at the eighth leaves the first seven written
— which is why the error names them: `written this run:` and `not reached:` are
printed on the way out. Read that list before re-running; the tree is a partial
refresh, not an untouched one.

| # | Gate | Catches |
|---|---|---|
| 1 | Classification agreement | The weights cube and the rates cube meaning different things by the same code |
| 2 | Chain reconciliation | Weights, rates and index not describing the same basket |
| 3 | Basket sum | A gross arithmetic or scale failure |
| 4 | Group consistency | A division's sub-groups not adding up to it |
| 5 | Coverage | A missing year, at either level, or a code still at last month on a full release |
| 6 | Link status | A published verify link that does not resolve to real data |
| 7 | Flash marker | A headline that does not say which Eurostat release it came from |
| 8 | Sector wages | An НСИ by-activity headline that was computed rather than selected |
| 9 | Unemployment | A headline that is not the series' own cell, or a status flag nobody can look up |
| 10 | EU comparison | A block out of date or in another unit, a member absent without being named, or Bulgaria's row at odds with the site's own figure |

## Gate 1 — classification agreement

`validate.py::validate_classification_agreement` (+ `validate_meta_labels_cover`)

For every code about to be published:

1. Both cubes use the **same COICOP dimension**. ECOICOP ver.1 cubes are keyed
   by `coicop`, ver.2 by `coicop18`; two dimension names mean two
   classifications, and no per-code comparison below is meaningful.
2. Both cubes **cover the same codes**.
3. Both cubes give each code the **same English label**. Cosmetic differences
   (case, `&` vs `and`, punctuation) are folded; a different bucket is not.

Plus: every published code has a friendly BG/EN name in `COICOP_META`. A code
Eurostat publishes for BG that we have no name for **fails the publish** rather
than being dropped, because a silently dropped division is invisible.

**When it trips:** Eurostat ships a new classification version and one cube
moves before the other; a connector is retargeted at a dataset on a different
version; a division is split, merged or renamed upstream.

**What to do:** read the message — it names the code and quotes both labels.
Find the matching cube for the other series by enumerating the dissemination
catalogue, never by guessing a dataset name. **Never** "fix" this by relabelling
a category or dropping a code.

## Gate 2 — chain reconciliation

`validate.py::validate_chain_reconciliation`

The published divisions must reproduce Eurostat's own all-items index movement
through HICP's aggregation identity —

```
I_total(m) / I_total(Dec, y−1)  ==  Σ_i w_i(y) · I_i(m) / I_i(Dec, y−1)
```

— to within **±0.02 pp**. It also fails if the weights vintage is not the year
of the rate month, or if the division weights do not sum to 100.

HICP is annually chain-linked, so this is an identity rather than an
approximation: measured on live BG data for every month of 2021-01 → 2026-06
(66 months), the largest deviation is 0.0091 pp, and 14 of the 66 exceed
0.005 pp. That precision — roughly half the tolerance at the worst month — is
what makes it a real test of whether weights, rates and index describe the same
basket. The figure is a measurement of live upstream data, so re-run it rather
than trusting this sentence.

**When it trips:** the weights and rates are on different classification
versions; the weights are a stale vintage (Eurostat publish the new ones with
January's full release in late February, so January's rates can load before
them that day); a division was dropped or double-counted; the time
anchor drifted.

**What to do:** the message prints both sides and the gap. Check the
classification, then the weights vintage, then the December link month. **The
fix is never to widen 0.02 pp.**

**On a flash release this gate has no inputs, and does not run.** Eurostat
publishes the all-items rate about two weeks before that month's index exists,
so `I_total(m)` — the left-hand side above — is not a number anybody has
published yet, for TOTAL or for any division. `cli.py#_refresh_hicp` detects the
flash from the cube (the headline's month missing from both the index series and
CP01..CP13) and skips gates 2, 3 and 4 on that path only. Gates 1, 5 and 6 keep
their inputs and still run, because they describe the cube the headline itself
was drawn from.

That is a narrower thing than it reads as. The flash path publishes
`hicp_headline.json` alone; `hicp_categories.json` and `hicp_items.json` are
left exactly as the last full release wrote them, and those rows passed this
gate then. Nothing reaches `data/published/` ungated — what changes is that the
headline and the other two name different months for two or three weeks, which the headline's `notes` states and
`test_published_contracts.py` enforces through `latest_index.time` rather than
through `ref_period`. During that window the committed pair is reconciled
through the index instead: the same identity as above, on the month both
payloads still share.

## Gate 3 — basket sum

`validate.py::validate_reconciliation`

`Σ (weight_pct × annual_rate_pct) / 100` must land within **±0.5 pp** of
`headline_rate_pct`.

The band is loose because Σ(w·r) is not an identity — a 12-month window
straddles December's chain link, so on correct data the two differ by up to a
few tenths of a point, by method. The precise check is gate 2; this one is a
band a real error cannot slip through. See [`math.md`](./math.md) §"Two
reconciliations".

**`validate_rates_from_index` asks the same of each row, and is exact.** Every
published 12-month rate, the headline's, the divisions', the groups' and the item
list's, is the change of that row's own index over the same twelve months, within
**±0.15 pp**: Eurostat print the rate to one decimal and the index to two, and
over every Bulgarian code and month from 2001 to 2026-11 the widest gap is 0.106.
A rate off another code's row or another month is caught there however little it
weighs. No weight comes into it, so a January reweighting cannot trip it. It runs
last of the figure gates, once the coverage gates have said which months exist.

**What to do when it trips:** something is badly wrong — a weight vector off by
an order of magnitude, a rate cube from the wrong country, a headline from a
different month. Gate 2 will usually have fired first.

## Gate 4 — group consistency

`validate.py::validate_group_consistency`

Every division has groups; every group names its parent correctly and has a
child code; and each division's groups sum to the division's own weight within
**±0.02 pp** (Eurostat publishes per-thousand weights to two decimals).

This matters because the SPA's detailed mode lets the user re-split a division
across its groups. If the groups did not add up to their parent, drilling into a
division would silently change how big that division is in the user's basket.

**When it trips:** Eurostat adds, removes or reweights a group; the
group-discovery filter drops something it should not.

## Gate 5 — coverage

`validate.py::validate_coverage` (+ `validate_reference_month`,
`validate_headline_coverage`, `validate_rate_history`)

For every division **and every group**, `index_by_year` must contain a value for
every year from `since_year` (default `INDEX_SINCE_YEAR`) through the most
recent completed year, matching the partial-year exclusion in the transform.

**On a full release every row must also be at the payload's own month**, its
rate and its index both. The transform takes each code's newest reading, so a
code Eurostat has not filled for the release month arrives a month behind, and
`hicp_categories.json` would print last month's rate under this month's
`ref_period` with exit 0. No other gate notices: the stale rate is a believable
one inside the basket-sum band, and the chain identity reads division indices
alone, never a group's. A flash writes no categories, so this half is skipped
there and the printed line drops the month.

**A year is completed once its December is published, which Eurostat does in
mid-January.** `cli.py::_completed_years` therefore asks the all-items series in
January whether last year counts yet, and the calendar from February on. Asking
the calendar in January fails correct data and blocks the December flash; asking
the series all year would let a December that never arrived shorten the window
instead of tripping the gate.

The site's anchor selector lets users pick any year in that range at both levels
of detail; a missing year renders nothing rather than an error.

**This gate is what sets the floor**, and one code sets it for the rest.
Eurostat carry most of BG's basket from 1996-12, but `CP122` (banking and
financial services) starts at 2003-12 — so `INDEX_SINCE_YEAR` is 2003, and
deepening it means either failing here or teaching this gate a per-code start,
which is the assertion it exists to make. `sources/eurostat.py#INDEX_SINCE_YEAR`
carries that and the editorial floor underneath it.

**`hicp_headline.json` has a floor of its own**, `HEADLINE_SINCE_YEAR`, because
no basket divides by it. `validate_headline_coverage` demands every year from
there to the newest completed one of the all-items index and of each `everyday`
row, and that the rows end on the all-items index's own month. It runs on a
flash too: that file is written then, and its index half is unchanged.

`validate_rate_history` holds `rate_by_period`, the monthly all-items rate, to
every month from January of `RATE_SINCE_YEAR` to the headline's own, with the
headline's figure at that month. The months are a call of their own, so a
release landing between the two would draw a chart one month short of the figure
printed over it. `validate_every_month` is its first half, and holds the rents by
month to the same from `RENTS_SINCE_YEAR`; a flash writes no rents.

**When it trips:** Eurostat publishes a partial series; `since_year` is earlier
than the available data; a code new to BG's basket has a short history; the
release landed with one code still unfilled for its month.

**What to do:** the message names the code and the missing years, or the month
each of its two readings is at. If upstream published partially, wait — do not
widen the gate.

## Gate 6 — link status

`validate.py::validate_link_status`

Every URL below must return HTTP 200 **and** carry a real Eurostat ND-cube
rather than an error payload:

- both extracts for the all-items headline, which `hicp_headline.json` cites,
  and the index extract of each `everyday` row beside it,
- both extracts for each of the 13 divisions (`api_url`, the RCH_A rate, and
  `api_url_index`, the I15 monthly index),
- both extracts for one sampled group per division, and
- on a full release, the item list's: per division its deepest item (the
  index extract alone where the item is too young for a rate), and both
  extracts for each aggregate and for the list's total, whose index extract
  starts at a different year than the headline's.

The run prints how many that comes to. Which URLs are covered is load-bearing: a
row's link on the site resolves to `api_url_index` whenever the anchor is a
year, and every group row carries its own pair, so a gate checking division
rates alone would not be gating provenance. Sampling one group per division is a
deliberate cost trade — group URLs are built by the same two functions as the
divisions', so a shape change breaks them together.

Eurostat returns **200 OK with an error JSON payload** on rate-limit and invalid
params, so `cli.py#_is_real_estat_cube` requires `dimension` **and** `value`
**and** a non-empty value map. A 200 with `value: {}` is a failure, not a pass.
A 5xx, a 429 or no answer is asked again, three times in all, because one 500
among 95 links says nothing about the link. A server that fails all three has
not failed the gate either: nothing is published, the arm exits 4 as it does for
any publisher that is down, and an unattended run ends as an outage the watcher
comes back to within the hour.

**`--skip-link-check` is for a sandbox with no outbound HTTP, never a production
refresh.** It is the only gate that catches a dead link in the published JSON,
and that link is what the reader clicks to verify a number.

**What to do when it trips:** open the failing URL. If Eurostat is
rate-limiting, wait and re-run. If the URL shape changed, fix `api_url` in
`transform.py`.

## Item gates — `hicp_items.json`

`hicp_items.py`, run by the `hicp` arm on a full release, after gate 5 and
before the precision gate. Each holds the list to a property the page relies on
when it prints a row.

| Gate | Holds | Fails when |
|---|---|---|
| `validate_item_names` | Every weighted code has a Bulgarian name, the regulation's or one of our splits' | Eurostat start publishing a code nobody has named. **Name it; never publish it unnamed** |
| `validate_classification_agreement`, again | The weights and rates cubes give every item and aggregate the same label | Gate 1's failure, at any depth |
| `validate_item_coverage` | The list is exactly the codes the weights cube weights; a December is published iff the cube has it; a rate is present iff twelve months of index exist; flags are Eurostat's letters | A code dropped or invented; a hole filled; a rate missing for a series that has a year, or present for one that does not |
| `validate_item_months` | Every row is at the release month, and its monthly index runs unbroken from its first published December to it | A code still at last month; a month missing inside a window, which makes a since-December change a ratio across a stretch nobody priced |
| `validate_item_weights` | Each ECOICOP family sums to its parent within `(children + 1) × 0.0005` pp, the rounding of per-mille weights; an HICP split sums to no more than its parent; each aggregate pair sums to the basket | A level from another vintage, a missing child, a split heavier than what it splits |
| `validate_item_chain` | Every complete family rebuilds its parent's movement since last December, and each aggregate pair rebuilds the all-items index | Weights and indices that are not the same basket, at any depth |

**The chain gate's bound is computed, not chosen.** Gate 2's identity holds at
every depth, but a flat tolerance cannot serve a one-child family and a
twenty-child one at once. `hicp_items.py#_chain_gap` adds, to first order, what
two-decimal indices and two-decimal per-mille weights can each move the two
sides by, so each family is held to exactly its own precision. Measured on BG's
2026 releases for every month January to November, every family lands inside
its bound and the closest is CP074 in July at 0.94 of it. Moving one subclass's
index by 0.5 points trips it; moving it by 0.01 does not.

**The weights cube is the list.** Probed 2026-12-20, every code it weights has
an index at the release month and no code it leaves at zero has one, so
"Eurostat publish it for Bulgaria" and "Bulgaria's basket weights it" are the
same set today. The coverage gate holds them to stay the same set rather than
assuming it.

**When one trips:** the message names the code and the month or the two sums.
A new code is a name to add to `ecoicop_bg.py`. Anything else is upstream, and
the whole release waits for it: the item list is one of the three files the
arm writes, and a release whose finest level disagrees with its divisions is
not one to publish half of.

## Not a gate — the citation check

`citations.py`, and it is here because Gate 6 is the reason it had to exist.
**A gate checks the run that wrote a payload; nothing checked the payload
afterwards.** Gate 6 is the closest and it is liveness on Eurostat alone, so a
БНБ workbook URL now serving a Site Studio shell with HTTP 200, an ЕЦБ key
resolving to a different series, or a figure the upstream has since restated
all pass it.

It walks every citation in `data/published/`, fetches each and holds the
payload's own numbers against what comes back. **A revision is not a fault and
the split is the design**: `BROKEN` is a citation that does not resolve to what
the payload says it does and exits 3; `REVISED` is an upstream that restated;
`STALE` is a refresh falling due. Neither of the last two is fatal, because a
check that failed identically for a restated month and a dead link is one
somebody mutes.

**A citation is held to every period the payload publishes under it.** The
gates above read the reference-period cell of a series and little else, so a
window of the newest twelve months, which would do for a hand run after a
refresh, would leave everything older checked by nothing. The biggest block
that reaches is the index history — every `index_by_year` level behind
every "up X% since ⟨year⟩" the site prints, held at that year's own December,
under a citation that was already asking Eurostat for all of them.

**A spliced series cites both of its currencies in one URL**
(`ecb.py#spliced_url`). It is the lev key through 2025 and the euro key after
it, and the euro key answers for the lev years too, with the few loans made in
euro then: a reader who followed it from «9,43% през декември 2025» would find
4,53. So the link serves the two series side by side and each month is held to
the currency of its day. A link that named one of them would have the other's
months excluded and counted, per citation and in the run's last line.

**A cube of every member is held cell by cell.** `eu_compare.json` and the EU
blocks of `house_market.json` ask Eurostat for every member in one request, and
each published cell, Bulgaria's and the EU aggregate's among them, is read back
out of that same response by the connector's stride decoder, at no request the
liveness read was not already making. A query that splits one more dimension
(`currency=EUR&currency=PPS`) is held only where a field's unit names its code;
the multi-geo blocks of `house_market_structure.json` name none and stay
liveness.

Outside `make check` for the reason `make headers` is: it needs a network and
five upstreams. Run it by hand — `vyarno-pipeline verify-citations`, or
`make citations` — after a refresh, or when an upstream announces a methodology
change. **`.github/workflows/audit.yml` runs it weekly**, after the figure audit
below, which is what makes it a standing check rather than one somebody
remembers: nothing merges on it, `contents: read` is its only scope, and a red
run is a fact about the data rather than about somebody's network. Citations read for liveness rather than
for a value (a Eurostat databrowser page, a БНБ press release) carry none to
compare, and the `UNCHECKED` ones each carry a sentence saying why —
`tests/test_citations.py` fails if a citation is neither, so a new `source_url`
cannot arrive unexamined.

## Not a gate — the figure audit

`audit.py` and `audit_book.py`. The gates and the citation check both start from
what a connector asked for: a key with the wrong counterparty in it returns a
plausible rate, passes every gate, and is confirmed by the link the same key was
written into. **So the audit says a second time, by hand, which cell each
published number is**, asks the publisher for that cell and reads the answer
with its own decoder. It shares no code with `sources/`, `transform.py` or
`citations.py`, and `test_audit.py` holds it to that.

It answers for every number in the tree. One is held to a publisher's cell, or
worked out again from numbers that are, or counted under a publisher no program
can ask (имот.bg, Държавен вестник, a БНБ press release). Anything else is
`UNCLAIMED` and fails, offline too: a new field in a payload is declared in
`audit_book.py` in the same commit. It holds what the citation check leaves out:
the weights, the flags, the members of every EU cube, and each cell of БНБ's and
НСИ's workbooks by its own headings.

**Who has to move is in the verdict.** `WRONG` is a figure that differed from
the publisher's on the day we wrote it. `LATE` is one the publisher restated
more than two days ago and no refresh has carried; inside the two days it is
`MOVED`, and reported without failing. `GONE` is a cell nobody serves. Those
and `UNCLAIMED` exit 3. A publisher that refused is a count beside the reason,
and exit 4 is a run in which nobody answered.

**What was not checked is never said as wrong.** A workbook whose layout the
readers do not know, or with no line under the heading the book names
(`UNREAD`), leaves its figures «not checked» and every other publisher's held:
the heading may be renamed or the reader mistaken, and neither is a figure that
differs. The refresh that reads the same file refuses a changed layout itself.
A host that refuses two tables is asked for no more, and after ten minutes
nobody is, so a publisher that hangs cannot cost the run its report.

`make audit` asks about this checkout and `make audit SITE=https://vyarno.bg`
about what readers are served, which is the question a stuck deploy gets wrong.
Both need a network, so neither is in `make check`.
**`.github/workflows/audit.yml` runs the second every Monday.** Exit 3 is a red
run whose page names each figure; exit 4 is a green one whose page says that
nobody answered, and what a partial run could not check is listed on either.
`watch.yml` starts an audit GitHub dropped and one nobody answered, and keeps
one issue open for the owner from a red one to the next green one.

**When one trips:** ask the publisher for the cell the line names. If it says
what we print, the declaration in `audit_book.py` is wrong. If it does not, the
connector is, or the refresh that should have carried the change did not run.

## Gate 7 — flash marker

`validate.py#validate_headline_flash`

`hicp_headline.json` carries `is_flash`, and this gate is what makes it worth
reading. Eurostat's flash publishes the all-items rate about two weeks ahead of
the index and the divisions, so on a flash `ref_period` sits one month past
`latest_index.time` and on a full release the two name one month. The gate
requires the flag and that pair to agree, in both directions, on both release
shapes.

Both directions cost the reader, which is why it is an equivalence rather than
a check for a missing marker. Unmarked, Eurostat's early estimate renders in the
banner in the same voice as a settled figure — and it moves when the full
release lands. Marked wrongly, the site hangs «експресна оценка» on a rate
Eurostat has finalised, so a reader who opens the cube finds the two agree and
the page hedging anyway.

An index AHEAD of the rate fails too. That is not a release shape: Eurostat
publish the all-items rate for a month at or before the index for it, so the two
series being the other way round means one of the extracts is wrong.

**What to do when it trips:** read the two months in the message. If they are
the ones Eurostat published, the detection at the top of `_refresh_hicp` is what
disagrees with them — fix `is_flash` there. Do not pass the flag by hand.

## Gate 8 — sector wages (`--source sector-salary`)

`validate.py#validate_sector_salary`. Guards the **payload**; the connector
guards the sheet, and the two catch different things.

The connector raises (exit 2) when: a per-year sheet's quarterly by-activity
block does not hold exactly 20 rows; the English and Bulgarian editions
disagree on any paired cell, which is what makes pairing rows by position safe;
or the all-activities row does not sit strictly between the lowest and highest
section, which is how a read that drifted onto a title row, the ownership block
or the monthly table shows up.

The gate then raises (exit 3) when: an activity is missing a name in either
language, two rows resolve to one activity, an activity has no value at the
payload's own `ref_period`, a figure falls outside 200–20000 EUR, or —
**the one it exists for** — a `value_eur` is not identical to
`series_by_period[ref_period]`.

That last check is the licence, not a sanity band. §2.1.1 of НСИ's terms forbids
distributing производни произведения, so a headline this pipeline calculated
rather than read would breach it while looking exactly like a correct number
(`docs/legal.md` §НСИ). It is an identity rather than a tolerance because
nothing here rounds.

**What to do when it trips:** open the workbook at the sheet and row the error
names. Do not widen the band — every failure it is written for puts the parse on
a column that is not a wage.

`validate_preliminary_years` stands beside it, and beside the regional gate: the
years НСИ star have to be the last years of the file, and `is_preliminary` has to
be the newest one's. A missed star prints a figure НСИ may still correct as a
settled one, with every figure in the file right. The weekly audit reads the
stars again off the Bulgarian workbook (`audit.py#nsi_open_years`).

## Gate 9 — unemployment (`--source unemployment`)

`validate.py#validate_unemployment`. Two properties, and only the second is
about the flags.

**The headline is a cell in the series, not a figure beside it.** The national
strip prints `value` and `/how/` draws `series_by_period`; a headline that is
not the series' own reading at `ref_period` puts two numbers about one month on
one page, and nothing downstream can see it. An identity rather than a band,
because there is no arithmetic between them that could round.

**Every status flag is one of Eurostat's letters, at a month the series
carries.** Eurostat flag BG at 2009-01 with `b` — a break in their own series —
and `/how/` draws a rule there rather than joining two stretches they declined
to call one measurement. A flag at a month the series does not carry would mark
nothing; a letter outside their vocabulary would render as a footnote a reader
cannot look up. `validate.py#validate_status_flags` is the same check the two
house-price indices go through, so the vocabulary lives in one place.

**What to do when it trips:** the headline check means the transform picked a
different month for `value` than for `ref_period` — read
`rows_to_unemployment_observation`, not the payload. The flag check means
Eurostat published a letter we have not read; look it up in their code list and
add it to `STATUS_FLAGS` with the reading, rather than dropping the flag.

## Gate 10 — Bulgaria among the 27 (`--source eu-compare`)

`validate.py#validate_eu_compare`. A ranking holds no arithmetic of ours, so
what can go wrong is the slice, and each way of getting it wrong is a plausible
ranking with something missing or swapped. Per block:

- **Bulgaria is in it**, and so is Eurostat's `EU27_2020` figure wherever the
  cube computes one, and no EU figure where it does not (the minimum wage). On
  the two EU = 100 indices the EU reads exactly 100.
- **Every member is accounted for.** `missing` is exactly the members with no
  figure that the connector does not excuse, at most three of them (Malta's
  unemployment ran a month behind on 2026-12-20); `not_applicable` is exactly
  the connector's five members without a minimum wage, and none of them is in
  `values`. More than three missing is a cube that changed, not members that lag.
- **Each value is in its unit**: a range per figure, wide enough for any member
  in the cube's history and narrow enough that a neighbouring unit of the same
  cube (an index for a rate, thousands of people for a percentage, a national
  currency for euro) falls outside. The PPS column covers the same members as
  the euro one. Flags are Eurostat's own letters (`validate_status_flags`).
- **The period is current** for its frequency on the payload's own date: four
  months for a monthly rate, thirteen for a half-year, thirty-five for a year.

`validate_eu_compare_against_site` then holds Bulgaria's inflation against
`hicp_headline.json` and its unemployment against `unemployment.json`, at a
month both carry, where the headline is not a flash and both files were read on
one day. They are one cell of one cube read by two arms, so any difference then
is a filter one of them got wrong. **Read on two days, a difference is no
error**: Eurostat revise a seasonally adjusted month in the release after it, and
a gate that refused the corrected file against the older one would refuse the
other arm's refresh for the same reason, with neither able to go first. The arm
reads both files off disk and says PARTIAL, naming what it held;
`test_published_contracts.py` asks the same of the committed files.

`validate_pay_history` holds the one block that is Bulgaria alone: each span
carries every year the connector asks for, and no year is under the one before
it or more than 35% over. The steepest true step, 24,9% into 2008, is also where
one cube hands over to the other, which is where a wrong slice would sit.

**What to do when it trips:** the error names the block and the period. A
member missing that was not before is Eurostat's to explain, usually a late
report; a value outside its range is a filter that matched a neighbouring unit,
which `_require_labels` would normally have refused first.

## Payroll gates (`--source payroll`)

`validate.py#validate_payroll`. The employee half of `payroll.json` has never
needed a gate — five constants out of the table, which `test_payroll.py`
rebuilds the shipped file from. The employer half does, because it is the first
payroll figure assembled from a **fetch**, and every way that fetch goes quietly
wrong ends as a labour cost that looks finished.

Six properties, each of them a wrong number on screen rather than an exception.
The first four hold for the set in force and again, under the name
`payroll.next`, for a set published ahead of its date:

1. **The ТЗПБ block exists.** ДВ being unreachable is not a reason to publish
   without it. Absent, the site has no accident rate at all and the employer's
   cost renders 0,4–1,1 points light — inside every plausible band, for every
   reader at once. So the fetch is not best-effort; the run stops.
2. **Its span is the code's.** КСО чл. 6, ал. 1, т. 7 bounds what ЗБДОО may set
   at «от 0,4 до 1,1 на сто», and ЗБДОО may place any activity anywhere inside
   it. A published range outside that is a parse that has left the rate column,
   not a wide year.
3. **Every НСИ section resolves to a range inside that span.** A section the
   join lost renders no employer figure for whoever picked it; a section
   claiming a range wider than the act's is a selection that has stopped being
   a selection.
4. **The employer total excludes ТЗПБ.** The two are published apart because
   ТЗПБ is not one rate. A total that has absorbed the 0,4% floor is right for
   the sectors sitting at the floor and wrong for the rest, under a figure that
   claims to be the whole employer cost — which is what a well-meaning edit
   produces, and what makes it survive a spot check.

5. **A scheduled change is one the site can apply and a reader can follow.**
   Each row's `effective_from` is an ISO date, its `value_eur` a positive
   amount, and a row that names a ДВ issue carries the permalink of the
   material this run opened. An issue number with no link is a citation
   nothing followed.
6. **`next` is in the future.** Its `effective_from` is after the payload's own
   `as_of`. A set dated on or before it is the set in force published in the
   wrong slot, and the site would apply both.

`sources/dv.py` raises before any of this (exit 2) when the appendix heading is
absent, the material's own ДВ header disagrees with the entry's citation, a rate
falls outside the statutory span, a division code repeats, or fewer than 80 rows
parse. `payroll.py#build_work_accident_block` raises when a section names a
division the appendix does not carry.

**What to do when it trips:** read the appendix the error names at the ДВ
permalink in `work_accident.source_url`. Do not fall back to the floor and do
not default the block to empty — both publish a labour cost that is complete
and too low.

**`validate.py#validate_benefits`** gates the arm's second file, for the year in
force and again for `next`. The four amounts are typed from one act, so each has
to be the right size against the others: a daily minimum under the daily
maximum, a month of childcare over a day of either. Every month an average can
reach, next January included, has its working days and a ceiling, because one
missing divides by too little and pays too much. The pay step in force is the
ceiling, share and tax `payroll.json` publishes. And the amounts carry the link
of an act this run opened, whose words `dv.fetch_provision` matched.

**`validate.py#validate_tax_rules`** gates the arm's third file. The acts print
each child relief three times, for the year, off a month's base and off a
quarter's tax, so the three have to agree to the cent each act rounds to. An
income year is claimed from the employer inside itself and by a return in the
next one. The relief for money paid is printed once, so it is held to its own
shape: the same amount for each child, and less than the relief that needs no
paper. The relief for lost working capacity is printed for a year and for a month,
so twelve of the one are the other, and no later year may be under an earlier one.
A fee's shares are held to the contributions `payroll.json` publishes
for the same day, `next` included, and a set in one file and not in the other
stops the run: on 1 January one page would move and the other stay. Every rule
and sum carries the link of an act this run opened.

## Property-market gates (`--source house-market`)

Two blocks, run before either payload is written.

**`validate_house_market`** — five properties over `house_market.json`:

1. **The disclosed derivation reproduces.** Every quarter of `avg_deal_eur`
   must equal the published value over the published count for that same
   quarter, to the cent. An identity rather than a tolerance: the payload rounds
   the quotient to two decimals and nothing else happens to it, so anything
   further out is a different denominator. This is the figure a reader is most
   likely to check by hand, and it is checked the same way here.
2. **The two purchase codes have not been swapped.** The average new-build deal
   is above the average existing-dwelling deal in every quarter of the published
   series. `DW_NEW` and `DW_EXST` differ by one letter, and swapped at the
   source they keep every series plausible **and** keep the derivation
   reproducing exactly — this is the only check that sees it.
3. **The average is in €10k–€500k.** Measured on the real series before it was
   written, at about €30,000 to €83,000 by 2026-Q1, so the floor is a third of
   the low and the ceiling six times the high. It is watching for a unit error,
   not a market move, and tightening it around the current level would make it
   fail on the market doing something.
4. **The EU comparison is complete, on the named base, and Bulgaria's row is
   the page's own.** Every member except the ones `HOUSE_EU_NOT_PUBLISHED`
   names, and both aggregates, carry a series in each EU block; each starts at
   the base year's first quarter and its four quarters average 100 within 0.05;
   none ends more than four quarters behind the newest; Bulgaria's cells equal
   `price_index` and `price_index_real` exactly; the rates sit at the quarter
   Bulgaria's index ends, cover every country indexed there, and Bulgaria's
   equals its own block's. A ranking can be wrong by one row while every figure
   in it is a real one, and each of these is a way to get that row.
5. **Permits and construction cost are each one series, published four ways
   that agree.** Each quarterly index averages 100 across 2021 within 0.05;
   Eurostat's rate on the same quarter a year earlier reproduces from the index
   within what printing both to one decimal allows, and is present wherever
   the index a year back is; the annual permit count over 2021's count
   reproduces the annual index the same way; the annual index is the mean of
   its four quarters within 0.1; each block's `ref_period` is its newest
   quarter, no more than four quarters before the payload's date, and the
   annual count no more than two years behind it. The bounds are computed per
   cell from the two figures rather than set, and across the whole published
   history no rate, count or mean uses more than half of its own. `SCA`
   instead of `NSA`, a building type that
   adds residences for communities, or `I15` for `I21` each answers 200 with a
   plausible series and breaks at least one of these.

**`validate_house_market_structure`** — the identities each cube asserts about
itself, which a wrong slice breaks while every individual number still looks
like a percentage:

- owners plus renters equals the published total, within 0.2 pp (EU-SILC
  publishes each share to one decimal, so a split population can miss 100 by a
  rounding step; a slice over the wrong household composition misses by whole
  points);
- owners-with-a-loan is a subset of owners;
- occupied plus unoccupied does not exceed the dwelling stock;
- every member and both aggregates carry a price-to-income series, and each
  averages 100 over the years it carries within the 0.005 printing two decimals
  allows, because the cube defines the ratio against that average: a year cut
  off, or the 2025 index in its place, misses by whole points. None ends more
  than a year behind the newest; the block is dated by Bulgaria's last year, at
  most two before the payload's; Bulgaria's 2025-based index reads 100 in 2025,
  covers the same years, and over its own mean reproduces the ratio each year
  within the rounding of the three figures involved;
- overcrowding and the parental household carry every member and both
  aggregates, each a share within 0-100, none more than a year behind the
  newest, dated by Bulgaria's last year and at most two before the payload's;
  and Bulgaria's headline lies between its two halves every year, within the
  0.1 pp two one-decimal halves can round to. The headline is their average,
  so a half read in its place, above the poverty line or men only, falls
  outside; every geo in the edition read sits strictly inside;
- the population carries each of `regions.py`'s 28 области once under its NUTS
  code, every place over the same unbroken run of years in whole people; each
  place's three age groups add exactly to its total and the 28 exactly to
  Bulgaria's, every group and every year; the newest 1 January is at most two
  years before the payload's. A wrong `sex` or a region doubled breaks a sum;
  two codes swapped break neither, so the fetch checks each code's label first;
- the country's first estimate, where there is one, is for the years straight
  after the regions' last, in whole people, each within 5% of the year before.
  The widest year on record is 3.4%, with a census in it, and births or deaths
  read from the same cube are a hundredth of the population.

**Gate 6 runs over every published `api_url`**, body-checked. Those are the
queries the page links for "check it yourself", so a dead one costs the page its
argument rather than a footnote. It is the `api_url`s rather than the databrowser
pages because Eurostat answer a rate-limited or malformed query with 200 OK and
an error payload — the status code proves nothing.

## НСИ housing gates (`--source nsi-housing`)

**`validate_nsi_housing` — every published figure is a cell НСИ published.**
Gate 8's shape for the same licence reason: §2.1.1 forbids distributing
производни произведения, so a headline this pipeline calculated rather than
selected is a breach that reads as a correct number. The only way to tell from
the payload alone is that the headline and the series entry at its own reference
period are the same cell, and that is checked for the national block and for
every city in both city blocks. An identity, not a tolerance — there is no
arithmetic between them that could legitimately round. The permits carry the
day НСИ announced them, `released_on`, which has to fall after the quarter ends
and no later than the day we read the workbook.

**`validate_hpi_across_publishers` — the strongest gate in the pipeline.** НСИ
compile the house price index and Eurostat disseminate it, so `nsi_housing.json`
and `house_market.json` carry **the same statistic by two routes**. They are not
merely close; they are one number printed twice. A disagreement means we read
the wrong quarter, the wrong column or the wrong purchase type on one side, and
each of those produces a figure that looks entirely reasonable on the page —
one check catches all three. Verified by mutation: swapping the two purchase
types and shifting the quarter by one each trip it.

It compares every quarter **both** carry. **While one of the two is a release
ahead, the newest shared quarter may differ**: Eurostat disseminate a few days
behind НСИ, the release that adds a quarter may correct the one before it, and
refused on that neither file could go first. A misread is not let by with it,
because it moves the older quarters too. **No overlap at all is still a
failure**: two non-overlapping windows on the same series mean one of them is
not what it is taken for.

Measured 2026-12-23 they agree exactly at all 46 shared quarters, total, new and
existing. **If it fails, the bug is ours. Do not soften it into a band.**

**Two more cross the same pair, because the page joins them.** It multiplies
Eurostat's quarter a year ago by НСИ's change, and draws НСИ's quarters of
permits on the end of Eurostat's years:

- `validate_sales_across_publishers` — НСИ's change in the number of sales and in
  what was paid is the change between Eurostat's own counts and sums, total, new
  and existing, over every quarter both carry;
- `validate_permits_across_publishers` — НСИ's four quarters add up to the year
  Eurostat print, in thousands at the decimal they print. A count of buildings
  read for one of dwellings would stand on the chart as a collapse. The newest
  shared year may differ once НСИ are into the next one, because they correct a
  year Eurostat have already printed and the next print is a year away.

All three are skipped, loudly, when `house_market.json` is not in the output
directory — a checkout that has never run `--source house-market`.

## The month a cross-publisher gate runs at

Every gate below that holds БНБ against the ЕЦБ — and ЕЦБ BSI against БНБ —
compares **the newest month both publishers carry**
(`mortgage.py#newest_shared_period`), never each side's own newest reading. The
two calendars do not coincide: БНБ re-upload their workbooks from the 24th and
MIR's month lands between the last day of M+1 and the 5th of M+2, so for a few
days every month the workbooks carry a month the ЕЦБ do not.

Taking each side's newest compares two months and reports the gap as a misread
column. On 2026-08-27 it took both arms red on БНБ's July upload: 0.4554 pp on
the card cell against MIR's June, and 2.8634 pp on a fixation bucket whose
newest ЕЦБ reading was two months back, because the ЕЦБ omit a month nobody
lent in.

The block a gate guards publishes that same month, **and so does every series
in it** (`mortgage.py#series_through`). The card above a curve is that curve's
own last point on the page, so a series running a month past its block draws a
reading no cross-check saw under the month before it. The month a publisher had
first is not dropped — it is still in their workbook, and the run after the
other catches up publishes it.

A block whose own publishers have both reached a month does **not** wait for the
rest of the payload. `credit`'s savings pair is ЕЦБ BSI against БНБ, neither of
them MIR, and BSI reaches a month about four days before MIR does — so for those
days the block publishes a month the rates beside it do not have, under a
cross-check that ran at it. The freshness panel names every clock in a file
rather than two (`payloads.js#refPeriodsBeside`), which is what makes that
expressible instead of forcing the block back a month.

## No curve skips a period

`validate.py#validate_curves_contiguous` walks a payload for every map from
periods to figures, wherever it sits, and refuses one that skips a month, a
quarter or a year. A chart joins the readings either side of a hole with one
straight segment, so the hole draws as a trend nobody measured, and every band
and cross-check above reads single months, so none of them sees it. It is found
by shape rather than by key name, so a curve added later is held to it; the
status-flag maps hold letters, are sparse by design, and are not curves.

A gap the publisher documents passes only once it is named in
`validate.py#DOCUMENTED_GAPS` with their reason; none is. The `mortgage`,
`credit` and `unemployment` arms run it before they write, and
`test_published_contracts.py` runs it over every committed payload, which is
what holds the quarterly arms' files.

## No figure carries float noise

`validate.py#validate_no_float_noise` refuses a float that still carries digits
at the sixth decimal. No publisher behind `data/published/` stores a figure past
four, so those digits are binary noise: БНБ's 1946.592 read back from the
workbook as 1946.5919999999999, or a per-thousand weight divided by ten. A
tooltip prints the figure as given, and nobody published it.

The arms round at intake, to the publisher's own precision, so the noise never
reaches the arithmetic: БНБ amounts to the thousand euro they store
(`credit.py#at_bnb_precision`; their rate cells carry none), ЕЦБ BSI levels to
the series' `DECIMALS` of 2, and the HICP weights to 3 dp, being per-thousand at
2. The `hicp`, `mortgage` and `credit` arms run the gate before they write, and
`test_published_contracts.py` runs it over every committed payload, which is
what holds the other arms' files.

## The period gate

`refresh_report.py#gone_back`, for every arm. **No refresh publishes a period
older than the one committed.** An older table read as the newest passes every
gate above: each figure is one the publisher printed, and only its age is wrong.
НСИ renaming one year's sheet is enough to make the year before it the latest
there is.

It compares each `ref_period`, `snapshot_date` and the newest key of each series
with the same place in the committed file, by the day the period ends, and names
both. A revision keeps its period and goes through. A flag Eurostat clear is not
a period, and neither is an act's date, which comes from our own dated table.

It runs in `refresh-report` rather than in the arm, because both ways a refresh
can merge itself pass through there and nothing has been committed yet. Exit 3,
no branch, no pull request, and the committed figures stay.

**When it trips:** open the publisher's own table. If the newest period is there,
the connector read the wrong sheet, column or copy: fix that. If the publisher
withdrew it, a person commits the older payload by hand, with the reason.

## Mortgage gates (`--source mortgage`)

All eleven are hard-required; none degrades. The arm writes a complete
`mortgage.json` or exits non-zero having written nothing.

| Gate | What it catches | Exit |
|---|---|---|
| **Response identity** (`ecb.py`) | The ЕЦБ returning a series other than the one requested, or more than one series — a filter that stopped applying | 2 |
| **Header discovery** (`bnb.py`) | The БНБ workbook's merged headers moving, so the housing/EUR/total column is no longer where we read it | 2 |
| **Plausibility bounds** [0.25%, 12%] | Reading the wrong cell entirely — calibrated to reject the 14.83% consumer-credit column in the same workbook while admitting the 2008-era outstanding peak | 3 |
| **APRC ≥ AAR − 0.05 pp** | The two ЕЦБ series being swapped (`DATA_TYPE_MIR` `R` vs `C`). Fees cannot be negative. The 0.05 pp (`APRC_BELOW_AAR_TOLERANCE_PP`) absorbs the two series rounding independently of each other, and nothing else — a genuine swap puts the pair 0.3 pp the wrong way round | 3 |
| **БНБ vs ЕЦБ cross-check** (≤0.30 pp) | Either side's outstanding-stock read drifting. They are the same data — БНБ reports MIR to the ЕЦБ — so disagreement means one read is broken | 3 |
| **Fixation buckets sum** (≤0.05 m) | A bucket dropping out of `s_ir_loan_nbf_hh_bg.xlsx`, or a column drifting out of the housing block. It cannot see a REORDERED block — every total stays intact — which is why `bnb.py` asserts the four bucket labels as well | 3 |
| **Fixation rates blend** (≤0.001 pp) | A rate beside another bucket's amount, or a decimal point in a bucket too thin to move the sum. The four rates weighted by their four amounts are the rate БНБ print for the whole, to the four decimals they store: within 0.00012 pp in all 238 months to 2026-10 | 3 |
| **Bucket rate bounds** [0.25%, 16%] | A decimal point, and not a column: the consumer block in the same workbook reads 8.7–13.4%, inside this range. Wider than the headline band because a bucket is one month's slice and can be a single loan — measured, buckets run 1.76% to 14.82% while the month's own total never passes 9.45% | 3 |
| **Fixation cross-check** (≤0.30 pp) | The workbook column and the ЕЦБ series key ceasing to describe the same bucket. MIR's euro leg carries no volume by fixation, so the SPLIT has one source and only the rates beside it can be confirmed this way | 3 |
| **New-business volume cross-check** (≤1%) | Either publisher reading a different month or a different column for how much was lent, the lev months reaching the payload unconverted, and the loans in euro left out of the months before the changeover. The one VOLUME in the payload two publishers answer for: the published euro series against the printed total of the four БНБ buckets, every month both carry. The two sit within 0.557% from 2020-01, while the lev leg alone is 1.86–16.90% off and unconverted lev about 90% | 3 |
| **БНБ's month ahead** (≤0.10 pp) | A column in БНБ's workbook that is no longer the rate the ЕЦБ publish. БНБ's newest months go out as `early` only where the two agree at the last month both carry: within 0.005 pp, MIR's own rounding, in every month of 2026. The months ahead are held to the plausibility bounds and to following on without a gap. `credit` runs the same on the consumer rate | 3 |
| **New-business split** (≤0.05 m) | `IR_BUS_COV` `P` + `R` ceasing to equal `N`. They partition new business by the ЕЦБ's own definition, and the band is the rounding of three printed amounts | 3 |

Plus **freshness**: every month a published block is dated by must be within
150 days, so a source that quietly stops publishing fails instead of serving a
stale figure as current. `mortgage.py#validate_published_freshness` walks the
assembled blocks for every `ref_period` and `*_ref_period` rather than being
called per series, because the APRC, the volume, the fixation split and the
renegotiated share each carry a month of their own and any one of them can stop
while the AAR beside it carries on. A series added later is held to it without
anyone remembering to.

A good mortgage run:

```
→ fetching ECB MIR new business (BG households, house purchase)...
→ fetching ECB MIR outstanding stock (for the cross-check gate)...
→ fetching ECB MIR new business split (pure new loans vs renegotiation)...
→ fetching ECB MIR rates by initial rate fixation...
  AAR 78 months (BGN→EUR spliced at 2026-01), APRC 78, volume 78
→ fetching BNB housing-loan XLSX (outstanding stock, EUR)...
  got 234 monthly rows
→ fetching BNB new-business XLSX (volumes by initial rate fixation)...
  got 234 monthly rows
→ gate: rate plausibility bounds + series completeness...
→ gate: APRC ≥ AAR (fees cannot be negative)...
→ gate: the four fixation buckets are all of new housing lending...
→ gate: pure new lending + renegotiation = new business...
→ gate: БНБ vs ЕЦБ MIR agree on how much was lent...
  77 month(s) from 2020-01, worst 0.5572% at 2020-04 (tolerance 1.0%)
→ gate: BNB vs ECB MIR agree on the outstanding book...
  BNB 2.6609% vs ECB 2.66% → Δ 0.0009 pp (tolerance 0.3 pp)
→ gate: freshness (every month a published block is dated by)...
→ gate: no curve skips a month...
→ gate: every figure at its publisher's precision...
OK: wrote mortgage.json — new_business AAR=2.41% / APRC=2.75% (2026-06), outstanding_stock=2.6609% (2026-06), floating=99.59%, renegotiated=19.94%
```

An exit **4** here is usually the БНБ TLS quirk — their server omits an
intermediate certificate, so a client with no cached copy of it cannot complete
the chain. The error message points at the fix, in
[`bnb.md`](./sources/bnb.md) §"TLS setup".

## Credit gates (`--source credit`)

`credit.json` carries five products with five different price levels, so the
plausibility gate is **one band per product and never one band for the payload**
— a range admitting both a 0.01% overnight deposit and a 21% card rate admits
everything, and the failure it exists for is a series landing under the wrong
label, where the value is perfectly plausible for what it is.

| Gate | What it catches | Exit |
|---|---|---|
| **Per-product bands** (`credit.py#PRODUCT_BANDS`) | A card rate arriving on the consumer key, or a deposit rate on a lending one. The bands overlap where the products do — an overdraft and a consumer loan are not far apart — because a band tighter than the market trips on a real move; what none of them admits is another's extremes | 3 |
| **APRC ≥ AAR − 0.05 pp** | The same swap the mortgage arm checks, on consumer credit | 3 |
| **Card above mortgage** | `BS_ITEM` swapped between `A2Z3` and `A2C`. Unsecured revolving credit is not cheaper than a secured home loan, anywhere, ever — so this is a claim about which series is which rather than about the market. The mortgage rate is FETCHED for the comparison rather than read off `mortgage.json`, so the arm does not succeed or fail by which order the arms ran in | 3 |
| **Freshness** (150 days) | Any one series quietly stopping while the rest carry on, on the same walk and window the mortgage arm uses: every monthly block, its APRC, its stock rate and BSI's savings pair. The two volumes carry no month of their own and are printed under their rate's, so each is read at that month and refused when it does not have it (`credit.py#volume_at`) | 3 |

The euro amounts need their own, because **a volume band is not a rate band**:
the stock blocks differ by two orders of magnitude, so one range over all of them
admits every cell in the workbook.

| Gate | What it catches | Exit |
|---|---|---|
| **Per-block volume bands** (`credit.py#STOCK_BANDS`) | «Други кредити» read into the consumer slot, forty times too small. The two large blocks overlap because since 2007 they have occupied the same range, so what a band separates is orders of magnitude, not today's levels. It does **not** catch a maturity bucket read as its block's total — `bnb.py` asserts the blank maturity label for that | 3 |
| **Card nesting** (`validate_card_nesting`) | БНБ's «в т.ч.» read flat. The overdraft block holds the card balances, which hold the part charged interest, and summed instead of contained they report roughly twice what is owed — every one of the three being a believable card balance is what makes this worth a gate | 3 |
| **Three БНБ-vs-ЕЦБ cross-checks** (`cross_check_stock_rate`, 0.30 pp) | A workbook column drifting away from the ЕЦБ series it is. The card cell against `A2Z3` (observed 0.014 pp), the overdraft block **less its card sub-block** against `A2Z1` (0.021 pp), and the four blocks blended by volume against `A20` (0.049 pp) | 3 |
| **The blend** (`blended_stock_rate`) | **The only gate that catches a wrong euro amount.** Transposing the consumer and housing volumes leaves four believable amounts and four believable rates, and moves the blend by almost a full point away from a figure the ЕЦБ publish independently | 3 |
| **NPL band + ordering** (`validate_npl_scopes`) | CBD2 switching `I3632` to a fraction, so «0,02% не се обслужват»; and the two counterparty codes swapped, which leaves both figures plausible while the page says the opposite of the truth. Corporates have run above households in every quarter CBD2 have published. It does **not** assert households below the whole-portfolio ratio — that was false before 2024 | 3 |
| **NPL freshness** (300 days) | Two quarterly release cycles passing with nothing landing. Wider than the 150-day MIR window on purpose: CBD2 lands about five months after its quarter, so a quarter is already some 140 days old on the day it is the freshest published | 3 |

## Which gates run for which `--source`

| `--source` | Gates | Notes |
|---|---|---|
| `hicp` (full release) | 1-7 (gate 6 unless `--skip-link-check`), the five item gates, then every figure at its publisher's precision | The full set; writes all three payloads |
| `hicp` (flash) | 1, 5, 6 and 7 and the precision gate — 2, 3 and 4 have no inputs at the flash month, and the flash carries no item | Writes `hicp_headline.json` only, exit 0 |
| `mortgage` | the ten mortgage gates (above) + freshness on every month a block is dated by + no curve skips a month + every figure at its publisher's precision | No best-effort tier |
| `credit` | the four rate gates plus the six on the euro amounts and the arrears ratio (above), then no curve skipping a month or a quarter and every figure at its publisher's precision. Three upstreams, all hard-required: ЕЦБ MIR, ЕЦБ CBD2 and two БНБ workbooks | The euro amounts have no second publisher — every MIR outstanding-amount volume key for BG is a 404 — so the blend against `A20` is what stands in for one |
| `city-price` | bounds [100, 10000] €/m², per city; a count below 60% of that city's own, or a city-year dropping over 20% of its rows, raises inside `imot.py` — and the arm **catches it and skips that city**, because one unreadable city is not a reason to publish nothing for the other twenty-six. The skip is reported, never silent. Then `validate_city_price` on the payload: every code one `regions.py` covers, no duplicate, a name in both languages, the median inside its own min-max, the published years unbroken and in order, and the headline since-baseline percentage equal to the newest year's | Publishes `n_dropped` per city-year, so the drop is never silent; `snapshot_date` off имот.bg's own list, so the payload is dated by them rather than by us; and `city_pages` beside `cities`, so a city nobody read is never reported as one имот.bg do not publish |
| `region-salary` | all 28 области present, no district row we do not name, София-city the maximum. The connector guards exit 2; the payload gate exits 3 | Three-part regression guard on the row selector — an off-by-one that shifts every reading by one област passes any two of them |
| `sector-salary` | gate 8 (below) + three connector guards, else exit 2 / exit 3 | Both language editions must agree cell for cell |
| `salary-dist` | No published-JSON gate. The arm fetches, transforms and writes | **The P1 floor is not here.** It applies after the ladder is re-levelled to НСИ's national average, which happens in the reader's browser (`mirror.js#composeLadder`, minimum wage out of `payroll.json`) — flooring an unlevelled rung would floor a number that is not a wage |
| `payroll` | the six payroll gates (above) over the assembled payload and the benefits and tax-rules gates over the other two, plus `sources/dv.py`'s five refusals on the fetched appendix and its refusal of a decree that does not print the words a scheduled row quotes. `payroll.py` still raises on an entry setting both or neither currency side, and on half a ДВ citation or one dated after the entry is in force | One network call per act: ЗБДОО's ТЗПБ appendix for the set in force, the same for `next` when there is one, each decree a scheduled row cites, the ЗБДОО passage the benefit amounts are in and each act behind a child relief or a fee. None is best-effort: no `work_accident` block, no publish. `test_payroll.py` reads `mirror.js` and rebuilds the shipped payload from a committed ДВ fixture |
| `unemployment` | gate 9 (above) and no curve skipping a month, over the assembled payload, plus the transform's own refusal on a shape mismatch | The three pinned dimensions have no fallback: each neighbour is a different statistic |
| `eu-compare` | gate 10 (above) over the six blocks and the pay history, then Bulgaria's inflation and unemployment against the two payloads on disk, then gate 6 over the eight published `api_url`s unless `--skip-link-check` | The connector refuses a relabelled code and a period without Bulgaria and the EU before anything is built |
| `nsi-housing` | every published figure is a cell НСИ published, and the national changes in prices, sales and sums and the yearly permits reconcile with Eurostat's wherever both have the period | The reconciliations read `house_market.json` off disk and says so when it is absent rather than passing quietly |
| `house-market` | the two blocks above: the derivation reproduces, the purchase codes are not swapped, the average is inside €10k–€500k, both indices average 100 across the base year they name, the EU comparison carries every member on that base with Bulgaria's row its own, permits and construction cost agree with their own rates, annual count and base and are no more than a year old, every member's price-to-income ratio averages 100 over its own years with Bulgaria's fixed-base index the same series, Bulgaria's overcrowding and parental-household shares lie between their two halves with every member present, every област's age groups add to its population and the 28 to Bulgaria's, every published flag is one of Eurostat's own letters at a quarter the series carries, and the tenure and census identities hold. Gate 6 over every published `api_url` unless `--skip-link-check` | One arm, two payloads — the stems both start `house_market` because a refresh matches them against the `--source` name, and a payload no arm owns publishes nothing while the run reports success |

## A good HICP run

```
→ fetching item weights (prc_hicp_iw, latest year) for BG...
  got 557 weight rows · vintage 2026 · 46 groups in BG's basket
→ fetching annual rates (prc_hicp_minr RCH_A, last 12 months)...
  got 5028 rows
→ fetching monthly index (prc_hicp_minr I15, since 2000)...
  got 115500 rows
  weights sum (CP01..CP13): 99.9990% (expected 100.0)
→ gate: classification agreement (59 codes × prc_hicp_iw vs prc_hicp_minr)...
→ gate: item names and labels (374 codes at every depth + 7 aggregates × the regulation's annex, prc_hicp_iw vs prc_hicp_minr)...
→ gate: chain reconciliation (divisions rebuild the all-items index, ±0.02 pp)...
→ gate: basket sum (Σ(w·r) near headline, ±0.5 pp)...
→ gate: group consistency (each division's groups sum to it)...
→ gate: flash marker (is_flash agrees with the two published months)...
→ gate: coverage (every division AND group at 2026-11, every completed year 2003→2025; partial 2026 excluded)...
→ gate: headline coverage (the all-items index and 2 rows beside it, every year 2000→2025, one newest month)...
→ gate: item coverage (every code the basket weights, each December the cube holds and no other, a rate wherever a year of index exists)...
→ gate: item months (every row at 2026-11, no hole inside a window)...
→ gate: item weights (each level sums to the one above it, each aggregate pair to the basket)...
→ gate: item chain (every complete family rebuilds its parent since 2025-12, within what rounding explains)...
→ gate: rates from the index (439 published 12-month rates, each against its own index over the year, ±0.15 pp)...
→ gate: every figure at its publisher's precision...
→ gate: link status (95 URLs — the headline's own, both extracts per division plus a sampled group, per division its deepest item, each aggregate and the total, body inspection)...
→ publishing to ../data/published/
OK: wrote hicp_categories.json (13 divisions + 46 groups, 2026 weights) + hicp_items.json (374 items) + hicp_headline.json (headline 6.0% / 2026-11)
```

**Fifteen gate lines is the pass condition.** A run that publishes with fewer has
skipped one — usually `--skip-link-check`.

## A good HICP flash run

```
  weights sum (CP01..CP13): 99.9990% (expected 100.0)
→ gate: classification agreement (59 codes × prc_hicp_iw vs prc_hicp_minr)...
  FLASH: 2026-07 carries CP00 alone — the divisions and the index are still at 2026-06
→ gates: chain reconciliation, basket sum, group consistency SKIPPED — no index and no divisions at the flash month to feed them
→ gate: flash marker (is_flash agrees with the two published months)...
→ gate: coverage (every division AND group, every completed year 2003→2025; partial 2026 excluded)...
→ gate: headline coverage (the all-items index and 2 rows beside it, every year 2000→2025, one newest month)...
→ gate: every figure at its publisher's precision...
→ gate: link status (56 URLs — the headline's own, both extracts per division plus a sampled group, body inspection)...
→ publishing to ../data/published/
  hicp_categories.json left untouched — the flash has no divisions
  hicp_items.json left untouched — the flash has no items
OK: wrote hicp_headline.json only (flash headline 4.1% / 2026-07; index still 2026-06) — hicp_categories.json and hicp_items.json untouched
```

**The `FLASH:` line is the pass condition here, and its absence is the one to
check first.** Without it the run took the full-release path, and a full-release
path on a flash cube dies at gate 2 with exit 3 rather than publishing anything
— which is the correct failure, not a bug to route around. Seeing the skip line
on a month whose divisions Eurostat has already published is the reverse fault,
and the more serious one.

A failing run stops at the gate that caught it:

```
→ gate: classification agreement (59 codes × prc_hicp_iw vs prc_hicp_minr)...
GATE FAILED: classification: 1 code(s) mean different things in the two cubes — CP12: weights say 'Miscellaneous goods and services' but rates say 'Insurance and financial services'. Publishing would show one bucket's weight next to another bucket's rate.
```

## Exit codes

| Code | Meaning |
|---|---|
| `0` | All gates passed, JSON written |
| `2` | Input / transform error (wrong shape, missing data) |
| `3` | A validation gate failed |
| `4` | Network / HTTP error (upstream down, timeout, rate-limit, БНБ TLS chain) |
| `5` | The publisher never answered an unattended run (`--retry-network`), after every retry. `refresh.yml` ends green on it and `watch.py` asks again |

These are stable; scripts and CI rely on them.

## What the gates do not catch

| Failure mode | Caught? |
|---|---|
| Eurostat publishes a wrong number | **No** — we trust Eurostat verbatim by design |
| A weight is revised but its rate is not, within a year | **Partly** — gate 2 catches a vintage mismatch, not a same-year revision to one cube |
| Two cubes meaning different things by the same code | **Yes, gate 1** |
| A whole division missing from the published basket | **Yes** — the transform raises rather than skipping, and gates 1–3 fail on a short basket |
| A hand-edited payload in `data/published/` | **Partly** — no file integrity check, but the offline suites re-check the published payloads' identities and CI runs them on every push |
| The SPA feeds a correct number into the wrong formula | **Yes** — the `site/scripts/verify_view_*.mjs` suites. The pipeline gates structurally cannot see this: everything they check is already correct on disk |
| A published field with no consumer | **Partly** — `test_published_contracts.py` asserts every payload has a publisher and a loader; an unread *field* inside a payload is not caught |
| A refresh that ran but was never committed | **No** — the CI `data` job catches the missing file, not the stale one |

## How the gates are tested

| Where | Question it answers | Runs |
|---|---|---|
| `pipeline/tests/test_validate.py` (gates 1-9), `test_eu_compare.py` (gate 10), `test_house_market.py`, `test_nsi_housing.py`, `test_mortgage.py` (the three sets above that this page numbers nowhere) | Does the gate raise on the wrong value it exists to catch? | `pytest -q` |
| `pipeline/tests/test_cli_dispatch.py` (`ARM_GATES`) | Does every arm still call each of its gates, inside the handler that exits 3, **before** it writes? Read off `cli.py`'s source, because most arms have no fixture that could make their gate raise | `pytest -q` |
| `pipeline/tests/test_cli.py`, `test_cli_mortgage.py`, `test_cli_payroll.py` | On recorded upstream responses: does the wrong value reach the gate, abort the run before publishing and exit with the documented code? | `pytest -q` |
| `test_published_contracts.py`, `test_mortgage.py` (published section), `site/scripts/verify_data_contracts.mjs` | Does the JSON **committed in this repo** still satisfy what the gate promised? | `pytest -q`, `npm run verify:math` |
| `site/scripts/verify_view_*.mjs` | Does the SPA feed the right published number into the right formula? | `npm run verify:math` |

All of them run in CI on every push.

Three rules keep this honest:

- **Every gate test must fail when the gate is removed, and removing a gate's
  call from an arm must fail one too.** They are two tests. A gate's own test
  calls the gate, so it stays green with the call in `cli.py` replaced by
  `pass`; `ARM_GATES` is what counts the call sites per arm. It proves the call
  is there and guarded, and not that the right series is handed to it. That is
  proved only where an arm is run against a recorded response with one wrong
  value in it, which today is the HICP, mortgage and payroll arms.
- **Do not widen a tolerance to make a test pass.** The tolerances (0.02 pp
  chain, 0.5 pp basket sum, 0.15 pp rate from index, 0.02 pp group sums, 0.30 pp
  БНБ↔ЕЦБ, [0.25%, 12%] rate bounds, half a point on the weights summing to 100,
  a cent on the average deal, 0.2 pp on the tenure split, 150 days from the
  close of the reference month) are pinned by their own tests so that widening
  one is a visible, deliberate act. A tolerance is pinned by a value just inside
  it and one just outside: a test that is whole points out passes under a band
  ten times wider. If a gate trips on real data, the cause is upstream.
- **A tolerance that fails on correct data is a wrong formula, not a tight
  number.** Before retuning, check whether you are measuring the identity the
  data actually satisfies.

### Probing the upstreams

The gates protect against bad data; `pytest -m live` protects against the
premise changing underneath them. `tests/test_live_upstreams.py` calls the real
connectors and asserts the live responses still have the shape the parsers
expect — the rate cube is still current, every ЕЦБ series key still resolves to
its own series, the НСИ workbooks still have the Sofia-city row and both
language editions of the by-activity table, БНБ still agrees with ЕЦБ MIR.
Excluded from the default run; never gates a commit. Run it when a refresh looks
wrong, or before trusting a fixture.

**One probe treats a status as a finding rather than as an environment
result.** НСИ serve their workbooks to anyone, so a 404 or a 410 on either
edition of `Labour_1.1.2.1` means the file was renamed or withdrawn, and that is
the whole reason the probe exists — it fails there instead of skipping. A 403, a
rate limit, a 5xx or a timeout still skips, and so does every status on
имот.bg, which answers datacenter IPs with 403 by policy.

**The detail probes read the newest COMPLETE month, not the newest one**, and
that follows from the flash regime above rather than being a looser assertion.
For two or three weeks in every month the newest month in `prc_hicp_minr`
carries the all-items rate and no divisions, which is exactly what the flash
path is built for — so a probe reading `max(times)` and expecting divisions
under it reports "upstream reshaped the cube" on roughly a fifth of all days,
against an upstream behaving as documented. The live suite's whole value is that
a red run means something, and a probe that cries wolf monthly is one somebody
stops running.

Two assertions keep the wider window from buying that quiet. If **no** month in
the window carries the full set, the probe raises — the newest month being
partial is normal, every month being partial is a reshape. And the newest
complete month must still be recent: a flash costs one month, so anything past
two has stopped being published rather than being briefly ahead.

## Cross-references

- [`math.md`](./math.md) — why each reconciliation is shaped the way it is
- [`data-sources.md`](./data-sources.md) — the upstream quirks the gates guard against
- [`local-development.md`](./local-development.md) — running a refresh, and reading a failed one
- [`local-development.md`](./local-development.md) — running the suites
