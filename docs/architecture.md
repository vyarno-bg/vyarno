# Architecture

**Build-time data bake + static site.** A Python pipeline pulls official data,
gates it, and writes versioned JSON to `data/published/`. A static Svelte SPA
reads those files. The user's browser never calls Eurostat, НСИ, ЕЦБ, БНБ or
имот.bg, and nothing the user types leaves their device.

```mermaid
flowchart TB
    ES["Eurostat<br/>prices · wages · jobs · property"]
    NSI["НСИ<br/>wages · housing"]
    ECB["ЕЦБ<br/>MIR"]
    BNB["БНБ<br/>mortgage stock"]
    IMOT["имот.bg<br/>city €/m²"]

    WATCH{{"watch.yml<br/>polls a timestamp, never a value"}}
    ARM["one refresh arm<br/>sources → transform → validate → publish"]
    PR["pull request against main"]
    JSON[("data/published/*.json<br/>committed")]
    SPA["site/ — Vite + Svelte, static"]
    READER["the reader's tab"]

    ES & NSI & ECB & BNB --> WATCH
    WATCH -->|"publisher moved"| ARM
    IMOT -.->|"403s a datacenter IP:<br/>refreshed by hand"| ARM
    ARM -->|"a gate raises: nothing published"| PR
    PR -->|"green CI merges it"| JSON
    JSON --> SPA --> READER
    READER -->|"salary, rent, savings —<br/>computed here, posted nowhere"| READER
```

The reader's browser calls no upstream, and nothing they type leaves the device.
**A published figure reaches them through a merge and no other way** — §"What
happens to a data pull request" is what makes that merge and what stops it.

## Repo map

| Directory | What is in it | Its own map |
|---|---|---|
| `pipeline/` | Python 3.11 ingest: `sources/*.py` → `transform.py` → `validate.py` → `publish.py`, driven by `cli.py`. Plus the dated legislative tables and the release calendar | [`pipeline/AGENTS.md`](../pipeline/AGENTS.md) |
| `data/published/` | The payloads, committed. These ARE what the site serves | §"What `data/published/` carries" below |
| `data/release_calendar.json` | The windows in `release_calendar.py` and the days the publishers name, exported for `/kalendar/` by `vyarno-pipeline export-calendar`. Read at build, never fetched; `test_release_calendar.py` fails while it differs from the table | [`data-sources.md`](./data-sources.md) §"The other recurring moves" |
| `site/` | The Vite + Svelte SPA, five layers | [`site.md`](./site.md) §Layout, whose file tree `verify_docs_map.mjs` holds to the directory in both directions |
| `docs/` | Everything else | [`README.md`](./README.md) |
| `.github/` | `ci.yml`, `watch.yml`, `wake.yml`, one `refresh-*.yml` per arm, `data-pr.yml`, `rerun-data-ci.yml`, `freshness-check.yml`, `audit.yml`, `indexnow.yml`, `dependabot-relock.yml`, the issue and PR templates | §CI below |

Root carries the licence pair that the rest of this repository keeps true:
`LICENSE` is Apache-2.0 over the code, `NOTICE` is the carve-out saying the
figures are not ours ([`legal.md`](./legal.md)).

**Only `site.md`'s tree lists files, and only because something checks it.** A
hand-kept list of filenames goes stale in the direction of omission, silently,
and a map naming something deleted reads as authoritative — so the one that
exists is guarded and there is not a second.

## Why bake at build time

| Concern | Baked JSON | Runtime API call |
|---|---|---|
| Upstream throttling | One fetch per refresh | One per visitor |
| Upstream downtime | Site unaffected | Site breaks |
| "As of" honesty | An `as_of` field in the payload | Cache headers and clock drift |
| Reviewability | The diff shows which numbers moved | Nobody sees a snapshot twice |
| Cold-cache latency | Instant | A round trip per upstream |

The trade: a bad upstream publish would produce a bad site until someone rolls
it back. The validation gates are the defence.

## Pipeline layers

Every layer has one job, and they do not overlap.

| Layer | Files | Job |
|---|---|---|
| Source | `sources/{eurostat,bnb,ecb,imot,nsi,dv}.py` | Call one upstream, prove the response is what was asked for, return flat rows. **No math.** |
| Transform | `transform.py` | Reshape rows into published shapes: year-end selection, the salary ladder. **No network, no validation.** |
| Validate | `validate.py`, `mortgage.py`, `credit.py`, `hicp_items.py` | Gates that block the publish. A gate raises; it never repairs. Which gates run depends on the `--source` — [`validation-gates.md`](./validation-gates.md) §"Which gates run for which `--source`" is the table. |
| Publish | `publish.py` | Write the envelopes, including the provenance frame every payload carries. |
| CLI | `cli.py` | One arm per `--source`, and the exit codes. **No domain logic.** |
| Watch | `release_calendar.py`, `watch.py`, `stamps.py`, `stuck.py` | When each upstream publishes, the poll that catches one, the issue that says a figure has stopped, and the line a run leaves saying which version it read. Reads a timestamp, never a value, and **imports nothing outside the standard library** — it runs before the pipeline is installed. The same table, exported, is what `/kalendar/` tells a reader to expect. |

Legislative constants have no machine-readable feed, so they live as dated
tables: `payroll.py#BG_PAYROLL_TABLE` (BG payroll law), those of `benefits.py`
and `tax_rules.py` (what НОИ pay; reliefs and civil contracts) and
`mortgage.py#BNB_LENDING_LIMITS` (БНБ borrower-based measures). Append a new
dated entry; never mutate one.

Every module that decides something has a test file named after it under
`pipeline/tests/`. `clock.py` is the exception and stays one: it is a single
`today()` returning the date in `Europe/Sofia`, called where a run needs the
date it is dated by, and
the suites that care about the date call it rather than assert on it. Alongside
those sit the suites named after an output rather than a module
(`test_salary_dist.py`, `test_published_contracts.py`,
`test_readme_contract.py`), and `test_live_upstreams.py`, which runs only under
`pytest -m live` and probes the real endpoints.

## What `data/published/` carries

Seventeen envelopes, all committed.

**Six fields are on every one of them**: `as_of`, `first_read`,
`schema_version`, `source`, `source_url`, `notes`. That is the provenance floor:
where the figure came from, when, and what was done to it. `as_of` is the day of
the last read and moves on a correction to an old quarter; `first_read` is the
day the newest figures were first here (`publish.py#first_read`), which is what
`/kalendar/` and the feed order new data by. НСИ's building permits carry
`released_on` instead, the day НСИ announced them.

The rest of the frame is carried where it means something rather than
everywhere. `dataset` names the upstream file and the coordinates read out of
it, and appears wherever a payload has a fixed set to name — both НСИ wage
payloads name two files each, because both language editions are read and each
pins the other. A payload drawing on several cubes records provenance per row,
per tier or per block instead. `payload_name`, `ref_period`, `published_at`,
`unit` and `value` follow the same rule, and `methodology_change`,
`is_preliminary` / `disclaimer` appear only where they apply. A single-figure
payload carries most of the frame; a composite one carries it one level down.

`is_preliminary` is the newest of these and the one to copy from: it is `null`
where a publisher draws no such distinction, which is a different claim from
`false`. Only НСИ mark a release provisional, so it is a boolean only on theirs
and `null` everywhere else. It answers for `ref_period` alone; the two wage files
carry `preliminary_years` beside it, for the older quarters a page prints.

| File | Carries |
|---|---|
| `hicp_categories.json` | 13 ECOICOP ver.2 divisions and the groups Bulgaria's basket weights; per code `weight_pct`, `annual_rate_pct`, `index_by_year` (year-end, back to `INDEX_SINCE_YEAR`), `latest_index`, BG/EN labels, two verify URLs; rents (`CP041`) by month since 2010 (`rents`) |
| `hicp_headline.json` | Eurostat's all-items 12-month rate, verbatim, with its reference month and every month since 2020 (`rate_by_period`); the all-items index at each December since 2000 and at its newest month, and the same for two rows of `/inflacia/` (`everyday`) |
| `hicp_items.json` | Every ECOICOP ver.2 code the basket weights, at every depth, plus the all-items row and Eurostat's goods/services, energy and administered-prices pairs; per code the same fields as the categories file from 2020 on, and its Bulgarian name from the regulation that defines the classification. Read by `/ceni/` |
| `salary_dist.json` | An 11-point gross ladder P1…P99 inside a `shape` block carrying Eurostat SES's own provenance. The НСИ level the ladder is re-set to is **not** copied in here — the SPA reads it from `sector_salary.json`'s all-activities row, so no payload carries a second publisher's figures |
| `payroll.json` | The BG payroll-law set in force on `as_of`, `scheduled_changes` (single cited figures dated ahead) and, when the table holds one, `next`: the whole set that follows, in the same shape. The site picks between them by the reader's date, two weeks ahead of the second one's day |
| `payroll_benefits.json` | What НОИ pay for sick leave, maternity and unemployment: КСО's shares, day counts and waiting periods with the year's four amounts, `effective_to`, and `next` once the table holds it. Beside them what an average needs: `pay_steps`, the insurance ceiling month by month since 2024, and `working_days_by_month`. Read by `/obezshteteniya/` |
| `payroll_tax_rules.json` | What a fee is taxed under for the year in force and, once the table holds it, `next`: recognised expenses, each side's shares, the self-employed minimum. Beside them `child_relief.years`, the relief by the year of the income with the days it is claimed on, which no date moves, and `disability_relief`, what comes off a salary's base for somebody with 50% or more of their working capacity gone. Read by `/za-decata/`, `/honorar/` and `/salary/` |
| `region_salary.json` | НСИ's published quarterly gross wage for each of the 28 области, with their own name for it in both languages; each row's headline is their latest quarter. Keyed by `code`, which is the join to `city_price.json` |
| `sector_salary.json` | НСИ's published quarterly gross wage by economic activity — 19 NACE Rev 2 sections plus the all-activities total, each with `en_name`, `bg_name` (both НСИ's own, from their two language editions), `value_eur` and the full quarterly series. **An average, and the country's**, where `region_salary` is per област: nobody publishes a distribution by activity for BG, so there is no median and no rank in here to read |
| `city_price.json` | Per-city €/m² for the 27 cities имот.bg cover: each city's district count, summary and its OWN year window, chosen from how far back имот.bg's coverage of it supports a comparison. Keyed by the same `code`. No per-district dict — nothing read it |
| `mortgage.json` | Two rate tiers (`new_business` with nested `aprc`, and `early` for the days БНБ alone have the month; `outstanding_stock`), the БНБ↔ЕЦБ `cross_check`, `lending_limits`, the `fixation` split over four initial-fixation buckets and the `new_business_split` between pure new lending and renegotiation |
| `credit.json` | What the same household pays on everything that is not a home — consumer credit with its ГПР, overdrafts, credit-card balances carried past the interest-free period — and the two deposit series that are the comparator |
| `unemployment.json` | BG unemployment — **monthly**, seasonally adjusted, the cube's whole series (`une_rt_m`, not the annual `une_rt_a`), with Eurostat's own break flags in `status_by_period` |
| `eu_compare.json` | Bulgaria among the 27: `inflation`, `price_level`, `net_earnings`, `minimum_wage`, `unemployment` and `gdp_per_head`, each at the newest period that carries Bulgaria and the EU, with `missing` naming the members that have no figure. Beside them `pay_history`, Bulgaria's gross pay for the years НСИ's workbooks do not reach. The ranks are the browser's. Read by `/evropa/` |
| `house_market.json` | The quarterly transaction market: `deals` and `value` (how many dwellings households bought and what they paid), `avg_deal_eur`, and `price_index` beside `price_index_real` — the nominal series and the same series deflated, so a rise in prices is never reported as a rise in what a home costs in real terms. `price_index_eu` and `price_index_real_eu` are both indices for every EU member Eurostat publish, from the base year. `building_permits` and `construction_cost` are the supply side: dwellings given a permit, quarterly and as an annual count, and what building them costs |
| `house_market_structure.json` | `tenure`, `census_dwellings` and `housing_cost_overburden` — what the country owns rather than rents, the census dwelling stock, and the share spending over 40% of income on housing — then three for every EU member: `price_to_income`, house prices over income per head, each against its own average; `overcrowding`; and `with_parents`, the 25-34-year-olds counted in their parents' household. And `population`, each област's residents on 1 January by broad age group since 2000, with `first_estimate`, the country's total for the year they have not reached. Annual, so it moves on a different clock from the quarterly market above and carries its own `ref_period` |
| `nsi_housing.json` | НСИ's own housing series: `national_price_index_yoy`, `national_deals_yoy` and `national_value_yoy`, `city_price_index_yoy` for the cities НСИ publish one for, and `city_deals_yoy`. **Percentages, never a level** (`building_permits`, the dwellings given a permit each quarter, is the one count) — no НСИ city series carries €/m², which is why `/market/` compares change against change and the € level comes from `city_price.json` |

Field-level detail sits beside the connector that produces it, in
[`data-sources.md`](./data-sources.md). The load-bearing schema rule is in
[`math.md`](./math.md): **every index field carries Eurostat's own value, on
the base `index_base_year` names** (or the row's own `index_reference_period`
in `hicp_items.json`), because the SPA divides
`latest_index / index_by_year[anchor]` and the two have to share a base.

## The five layers in the SPA

```
data/published/*.json
   │
   ▼  data.js     WHICH published number, and what if it is missing
   │              (the fallback chains, relabelling as they degrade)
   ▼  view/*.js   WHICH inputs go into which formula
   │              (freshness.js#dataAge, results.js#headlineRate,
   │               home.js#mortgagePanel, basket.js#verifyUrl, …)
   ▼  mirror.js   THE ARITHMETIC
   │              (annuityPayment, personalInflation, pocketReal, …)
   ▼  calculator.svelte.js
   │              WHAT HOLDS IT — the $state the reader types into and the
   │              $derived graph over the three layers above. No arithmetic.
   ▼  components/ WHERE it goes, what colour, which language
```

The rule this split encodes: **where a wrong wiring would be a wrong number,
make the wrong wiring impossible to express.** `savingsSince2020` takes the
categories rather than a rate; `headlineRate` takes only the headline payload;
`mortgagePanel` reads the regulatory caps out of the published limits instead
of accepting them as arguments. Details in [`site.md`](./site.md).

## Module ownership

| Module | Owns |
|---|---|
| `sources/*.py` | Talking to one upstream, and proving the response is the one requested |
| `transform.py` | Reshaping upstream rows into published shapes |
| `validate.py` | The numbered HICP gates, plus a payload gate per family — region salary, city price, house market, НСИ housing, sector wage — each running only under its own `--source` |
| `mortgage.py` / `payroll.py` | The dated legislative tables and the mortgage gates |
| `publish.py` | The envelopes and the provenance frame |
| `audit_book.py` / `audit.py` | A second statement of which publisher's cell every published number is, and the comparison with what that publisher serves today. Shares no code with the rows above |
| `cli.py` | One arm per `--source`; exit codes **2** transform, **3** gate, **4** network, **5** a publisher that did not answer an unattended run |
| `site/src/lib/payloads.js` | Which payloads the page depends on, and which routes need each — the one list `loadAll`, the freshness verdict, `/version.json` and the sitemap all derive from |
| `site/src/lib/data.js` | Which published number, including every fallback chain |
| `site/src/lib/view/` | Which input feeds which formula — one module per subject, each paired with the suite of the same stem |
| `site/src/lib/mirror.js` | The arithmetic — the only domain math in the front end |

## Hosting and headers

The build output is a static directory, so everything the edge needs lives in
`site/public/_headers` — the CSP, the cache lifetimes and the
`Permissions-Policy`. **It is the declaration, and applying it is the
deployment's job.** [`site.md`](./site.md) §"Hosting: `public/_headers`" carries
what each directive is holding and why `make headers` sits outside `make check`.

**Credentials the deployment needs are the deployment's business, not this
repository's.** Whatever publishes the built site, and whatever runs the refresh
on a schedule, will hold something — a key, a token, a login. None of it belongs
in the tree, and this repository deliberately describes no particular hosting
arrangement, so there is nothing here to keep in step with one. What does bind:
generate a credential where it will be used rather than carrying it there, scope
it to the one thing it needs, and assume anything ever committed is permanent.

## CI

`.github/workflows/ci.yml` runs on every push to every branch, on every pull
request, on demand, and weekly on `main`. Its jobs are `pipeline` (pytest, offline), `site` (the
module suites, the build and the built page in a browser), `windows` (the same
run on `windows-latest`, so the Makefile-free path stays true), `authorship`
(no commit, commit message or branch carries a coding agent's name) and `data` (every published
payload is committed and parses). Those five are the required checks, and
`pipeline` and `site` each hold their suite counts to a floor. `site` and
`windows` each answer for five jobs, one for the toolchain and four that share
the browser suites (`site/scripts/render-parts.mjs`): a data refresh waits for
these checks before a reader gets the figure, and run one after another those
suites are most of the wait. `site` answers for four more everywhere but on a
refresh's own branch: the same suites with the two lending files in the state
they are not in today, БНБ's month put on a loan's rate or taken off it
(`site/scripts/rehearse.mjs`, `make rehearse`). `pipeline` runs its own suite a
second time the same way, so that a page, a test or the audit's book meets both
states before a release brings the other. A sixth,
`calendar`, asks whether the payroll table has an entry for the year on the
clock and whether any payload or `security.txt` is past its own dates, and is red
without stopping anything: a required check that waits on one publisher, one act
or one person holds back every figure that does not
([`sources/legislative.md`](./sources/legislative.md) §"The January entry"). The
browser suites follow the same rule from the other side, running on the last day
every payload was on time (`site/scripts/render-clock.mjs`).

The two triggers cover different things. A push gates a branch before the merge
and re-checks `main` after it. A pull request is what reaches a **fork** at
all — a fork's commits never touch this repository's refs, so no push event
fires here and no check would ever be created against that SHA. It also builds
`refs/pull/N/merge` rather than the head, which is the one tree no push ever
sees: a branch and `main` can each be green and their merge broken. A same-repo
pull request therefore runs twice, and the second run is not a duplicate of the
first.

It does **not** refresh data — the refresh workflows are separate files with
separate triggers, and this one holds no upstream credential. Its one schedule
re-runs the suites on `main` and publishes nothing.
Every arm but one lives in `.github/workflows/refresh-*.yml` and opens a pull
request against `main` so the diff stays the review. The
exception is `city-price`: `имот.bg` answers a datacenter IP with a 403, no
runner has an ordinary Bulgarian connection to offer it, and it is refreshed by
hand for that reason and no other. A refresh that runs
anywhere still has to be given what the network there lacks: the БНБ arm needs
the missing TLS intermediate supplied before it can fetch at all
(`sources/bnb.md` §"TLS setup"). The `live` probes stay excluded from CI for
the same reason they always were: run them from an ordinary network with
`pytest -m live`.

### What starts a refresh

**`watch.yml`, within twenty minutes of the release where one of its ticks is
waiting for it.** The publishers name their days a year ahead
(`data-sources.md` §"When each upstream publishes"), and a cron set on a named
hour can still read a file minutes before it is served. So the watcher polls a
cheap marker per cube or file, a timestamp and never data, and dispatches the
arm when a publisher serves a version it has not read. `watch.py` is stdlib-only
and runs before anything is installed.

**What the arm read is what the arm says it read.** A file is saved hours or
days before it is served: БНБ's of 26 November 2026 were stamped 07:37 UTC and
served from 12:00, НСИ's carry the afternoon before their release. So the hour a
run started decides nothing. Each connector notes the stamp on the response it
read, the run prints them as the last line of its log (`stamps.py`), and
`watch.yml` hands that line to `watch.py#verdict`. A run with no such line, or a
publisher serving something older than was read, is a doubt: the arm runs once
more, six hours apart at most, and nothing is taken as read. A refresh from a
person's machine leaves no run, so the arm follows it once and finds nothing new.

**From dispatch to the live site is about eleven minutes with nobody involved.**
The refresh takes one to three, the five checks on its pull request seven to
eight with the browser suites dealt over four machines, and the host serves the
merge inside another. Several refreshes at once wait for runners: the two of 27
December 2026 took ten and fourteen minutes from pull request to merge.

**GitHub run a schedule hours after the minute it names.** Every cron line here
that asks for one run a day or fewer was answered between 28 September and 27
December 2026: a median 4 hours late in October, 5 to 8 in November, 15 in the
first half of December and 6.5 in the second. They hold one pending run for each
line and drop what the line asks for meanwhile, so two lines asking for
forty-two ticks a day were given five. So `watch.yml` carries **twelve lines, each once a day and two
hours apart** (`release_calendar.py#WATCH_CRONS`): whatever they are late by they
are late by together, and the two hours between them stay. Two jobs that come
once a day anyway, `prune-branches.yml` and `freshness-check.yml`, start the
watcher through `wake.yml` where its last tick is over two hours old, and are red
where it has had none for a day.

So no workflow may reason from the hour its cron names, and the watcher does
not. **A tick covers the time since the tick before it**: `watch.py#sweep`
probes every window that was open after the last tick that ran, and every
upstream once one of the four-hourly sweep instants has passed. A tick five
hours late therefore does five hours of looking, and one twenty minutes after
another asks no publisher twice. The windows still bound how often a publisher is
polled, which is what they are for.

**A tick that does arrive stays for the release.** One that lands inside a
daytime window, or up to three hours before one opens, asks again every twenty
minutes until everything it is waiting for has come or the window has closed
(`watch.py#stay`), and starts the arm at that look. Where the publisher's
calendar names the day it waits on that day, and on the ones after it only while
the figure is late. It leaves once a later tick is waiting, which has read
fresher runs (`watch.py#relieved`). That is a runner asleep for three hours or
so a day by daylight, and none at night: a 23:00 batch is left to the next tick,
because nobody is up to read it.

| 31 daytime releases, 28 September to 27 December 2026 | Median wait | Over 20 min | Over 2 h | Worst |
|---|---|---|---|---|
| The ticks GitHub delivered, on two lines | 17 min | 11 | 8 | 4.4 h |
| Twelve lines, each as late as the daily lines of those days | 5 min | 1 | 0 | 1.1 h |
| The same, with only half of them delivered | 7 min | 4 | 2 | 3.1 h |

The first row replays the ticks that came and the other two a schedule nobody has
run yet: whether GitHub answer twelve lines as they answer one is for the first
weeks to show. If they do not, what is left is a trigger outside their
scheduler. `watch.yml` accepts `workflow_dispatch`, so a scheduler the owner
controls could call
`POST /repos/<owner>/<repo>/actions/workflows/watch.yml/dispatches` with a
fine-grained token scoped to this one repository and to *Actions: read and
write* alone, stored at the scheduler and never here. It is an account and a
credential, so it is the owner's to set up.

**An arm that went red is tried again.** Its run still READ its upstream, so it
would otherwise take the release it died on off the watcher's list for good.
`watch.py#readings` counts from the last green run for three ticks, which is
enough for a push that failed. After that, or where nothing upstream had moved
in the first place, it gets one try a day (`watch.py#red_again`), and all the red
arms get one at once when a merge touches `pipeline/src/` or a refresh workflow:
that push is what mends them, and it starts a tick with `--mended`. Without the
daily try an arm red over a file that never moves waits for its backstop: on 25
December 2026 one HTTP 500 at a link left `refresh-hicp` red for 64 hours.

**One issue per figure that has stopped, opened once and closed once**
(`stuck.py`). A dispatched arm runs as `github-actions[bot]` and GitHub mail a
failed run to whoever started it, so its failure reaches nobody. The issue is
in English, names the figure and the reason, quotes the log's last line, and
is assigned to whoever GitHub run the schedules as, because this repository has
no watchers and an issue nobody is assigned to is one nobody is told of:

| What stopped it | Who opens it, and when | Who closes it |
|---|---|---|
| A gate, a changed file, a dead address, a step of ours | the `tell` job of `refresh.yml`, minutes after the first red run | the same job of the first green one |
| The pages fail their own tests with the new figure | `rerun-data-ci.yml`, after the second red CI run | the next green CI run on that figure's branch |
| The publisher is silent and the release is late | the watcher, once the publisher's own day is over | the first green run |
| The address the watcher asks has moved | the watcher, at the look that met a 404 | the watcher, at a look every file of the arm answers |
| No green run inside the backstop's longest gap, or a red one nobody told of for a day | the watcher | the first green run |
| The weekly audit found a figure that differs | the watcher | the watcher, after a green audit |

A second failure on top of an open issue rewrites its text and mails nobody. A
tick is red only when the watcher could not do its own work: GitHub would not
start an arm or take an issue. Failing the tick over an arm was the other
candidate. It mails the owner once per tick that meets the same moved file, and
hours late, because a tick waiting for a release ends when the window does.

**A publisher that is down is not an arm that is broken.** An unattended arm
that got a 5xx, a 403, a 429 or no answer at all on three attempts exits 5, and
`refresh.yml` ends that run green with a warning: there is nothing here to
mend, and a red run on a schedule mails the owner a failure to investigate. A
404 or a certificate that does not verify stays exit 4 and red. What the green
run must not do is count as a release that was read, so `watch.yml` recognises
it by the step that says so and `watch.py` treats the arm as owed a run:

- it is probed on every tick, window or not, and started on the first one where
  every file it watches answers, whatever their markers say. A release uploaded
  behind the outage is older than the runs that met it, and НСИ's third-quarter
  housing prices were on their way to being missed like that in December 2026;
- nobody is told while no release is late. Once the day its publisher names is
  over, or the window where none is named, with nothing read since the silence
  began, the arm's issue says who is not answering, since when, and what a person
  can do. A refused probe is only ever a warning for the same reason, in every
  arm: `test_a_silence_that_lasts_is_told_in_every_arm` plays each one to its
  alarm. An outage a week past the payload's cadence is in
  `freshness-check.yml`'s report as well.

`test_watch.py` plays the December outage forward with a fake clock and ends it
on six different days, one of them ten minutes into the new year.

The cron each arm still carries is the backstop for the watcher being broken.
It fires once that arm's window has closed, which is the last hour at which
running unconditionally is right, and `payroll` is the one arm where the cron
is the whole schedule — its trigger is a statutory boundary in Sofia rather
than an upstream anybody can poll. It therefore fires on both sides of the
boundary, and the payload it publishes before one already carries what applies
after it, so a run ДВ refuses costs a link check and not a wrong payslip.

### What happens to a data pull request

Every refresh arm but `city-price` pushes `data/<source>` and
opens a pull request against `main` — **when the upstream republished, and at no
other time.** `city-price`, and `payroll` when ДВ will not answer a runner, go
through `make refresh-local` instead: it pushes `data/<source>-<date>` from a
person's machine, and `data-pr.yml` opens the pull request from that commit's
body, labels it `needs-review` when its `Refresh-Flags:` trailer is not 0, and
then runs `automerge.py` like the refresh arms do. A run that re-reads the same
figures on a later day writes the same payload with a later date on it, and
`refresh_report.py` is what tells those two apart: it drops the fields the
pipeline stamps with the run date, at every depth, and compares the rest against
what is committed. A pull request that moves no
number would spend a deploy, or a person's review, on nothing. The same
comparison refuses a payload older than the committed one, with exit 3 and no
branch ([`validation-gates.md`](./validation-gates.md) §"The period gate").

**A published figure reaches a reader through a merge and no other way, and a
green gate run plus green CI now makes that merge.** The refresh arms its own
pull request for GitHub auto-merge (`automerge.py`, rebase, the way every data
PR has landed), and GitHub merges it the moment the five required CI checks are
green on its head. They report there because `refresh.yml`'s `ci-push` job
pushes the refresh again with the `PUSH_DEPLOY_KEY` deploy key: a push made with
the workflow token starts no run a pull request counts, and without the key the
PR waits for a person to approve its own. Cloudflare Pages builds `main` from
the push whoever made it, so the token's merge deploys. That merge leaves its
branch behind, which the repository's delete-on-merge setting does not catch;
`prune-branches.yml` deletes it daily once the branch head is the merged commit. What it gives up is the
human look before publication: the gates catch a payload wrong in a way
somebody already thought of, and CI that the site still renders it.

**`hold` or `needs-review` stops it.** A refresh that raised soft flags labels
its own PR `needs-review`; a person adds `hold`. Either one keeps the PR for a
hand merge, and `data-pr-hold.yml` switches auto-merge off when one is added
after the PR armed, and back on when the last comes off. Where CI finished green
while the label was on there is nothing left to arm, since GitHub refuses
auto-merge on a PR with nothing to wait for, so `automerge.py` merges it itself:
on the head it read, and only after reading that every check branch protection
requires of that head succeeded. The PR's own *Disable
auto-merge* button is the immediate stop. The bot arms raise no soft flag: every
gate is hard, and a payload that fails one exits before any PR exists.

**Only a diff confined to `data/published/` merges itself.** The branch name is
a convention anyone with push access can borrow, so `automerge.py` judges the
files instead: one path outside that directory and the PR waits for a person,
with auto-merge switched off if a later push brought the code in. A fork's pull
request never reaches the script at all, since both workflows that run it act
only on this repository's own branches.

Three things that follow. **Arming is refused unless branch protection is
holding the PR**, since auto-merge on an unprotected PR merges before CI reports,
so the five required checks are now the whole publication gate. The direct merge
is held to the same line: a PR with no required check on its head is refused,
and a skipped run does not count as a green one. **A merge made
by the automatic token raises no workflow run**, so `ci.yml` does not re-check
`main` after it: the head was checked, and if `main` moved in between, the
rebased combination was not. `ci.yml`'s weekly cron is what bounds that, at a
week. And a PR that CI fails is run once more by itself (`rerun-data-ci.yml`),
because a layout suite fails now and then with nothing wrong; a second failure
is an issue for the owner, and the figure waits.

**Nor does a merge prove a deploy.** The host builds `main` outside this
repository, so a build it failed leaves `main` on the new figures and readers on
the old ones with every check here green. `freshness-check.yml`'s `deployed` job
asks `/version.json` daily and fails once the live commit has trailed `main`'s
head for an hour, naming the payloads a reader is not getting
(`live-site.mjs#deployVerdict`). Its `headers` job runs `make headers` weekly,
because a script the CDN's dashboard adds to the page arrives with no commit
either. Its `visits` job asks the visit counter daily whether it counted anybody
yesterday ([`visits.md`](./visits.md)). Each is a job of its own, so one staying
red does not stand in for another.

**What is left waiting is reported, by name.** `freshness-check.yml` reports and
never merges: it takes `pull-requests: read`, and `test_cli_dispatch.py` asserts
it never takes write. Its `waiting` job is red the day after a `data/*` pull
request should have merged itself and did not. One labelled `hold` or
`needs-review` is a person's decision and it only names it, until a week has
gone by with nobody taking it, when it is red too. The rest is weekly, because
it moves in weeks:

- a payload a week past **the cadence its own manifest row declares**, read from
  `payload-cadence.mjs --alert` so that one flat threshold cannot creep back in.
  `as_of` is the day a refresh ran and two releases of a monthly series come 29
  to 36 days apart, so an alert at the cadence itself reports that wobble as an
  arm that stopped (`view/freshness.js#alertAfterDays`). A reader is still told
  at the cadence;
- `city_price` past 28 days, by its row's `alertDays`: nothing but a person
  refreshes it ([`sources/imot.md`](./sources/imot.md));
- a payroll table without the year about to begin (`payroll.py#calendar_gap`);
- what only a person can read again, from the day each reading is due
  (`release_calendar.py#HAND_READ`): БНБ's lending limits, the acts behind
  `/sdelka/`, the articles behind the benefits, the child relief and the fees,
  the publishers' licences and the two supervisors' addresses, the days off
  declared for next year;
- `security.txt` within 30 days of expiring (`npm run verify:dates`).

The owner is an organisation rather than a user, so no file here names a
reviewer or an assignee: that would assert something about a person the
repository does not know. `stuck.py#owner` asks GitHub who the schedules run as.

**The workflow uses no secrets**, with `permissions: contents: read`. Because it
does not refresh data it holds no upstream credential, and that is what lets a
pull request from a stranger run the full suite. Keep it that way — the refresh
workflows write, and this one must not: they take `contents: write` to push a
`data/<source>` branch, which is a token a fork's code must never run under.

That property is also what makes the `pull_request` trigger safe to have. It
runs **this** repository's copy of the workflow against the merge ref with a
read-only token, so a fork controls the code under test and nothing else.
`pull_request_target` is the trigger that would hand a fork a writable token and
whatever secrets the repository holds; it is not used here and there is nothing
it could be used for. Every checkout also sets `persist-credentials: false`, so
the run's own token is not left in `.git/config` for a later step to read.

## Cross-references

- [`site.md`](./site.md) — the SPA module by module
- [`data-sources.md`](./data-sources.md) — every upstream endpoint and its quirks
- [`math.md`](./math.md) — where every number comes from
- [`validation-gates.md`](./validation-gates.md) — what blocks a publish
- [`local-development.md`](./local-development.md) — how to run it
