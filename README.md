[![Вярно · vyarno.bg — the economy, honestly](./docs/img/banner.en.png)](https://vyarno.bg)

A free, open-source calculator that measures Bulgaria's official statistics
against one household's own numbers — computed in the reader's browser, sourced
and dated at every step.

**[Български](./README.bg.md)** · English

[![Licence: Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue)](./LICENSE)
[![Python 3.11](https://img.shields.io/badge/python-3.11-3776AB?logo=python&logoColor=white)](./pipeline/pyproject.toml)
[![Svelte 5](https://img.shields.io/badge/svelte-5-FF3E00?logo=svelte&logoColor=white)](./site/package.json)
[![Vite 8](https://img.shields.io/badge/vite-8-646CFF?logo=vite&logoColor=white)](./site/package.json)
[![CI](https://github.com/vyarno-bg/vyarno/actions/workflows/ci.yml/badge.svg)](https://github.com/vyarno-bg/vyarno/actions/workflows/ci.yml)

<!-- The CI badge renders only for a reader who can see the repository, so it
     went in with the move to vyarno-bg rather than before it. The path is the
     one `legal-nav.js` declares, and `verify_legal.mjs` fails if the two ever
     disagree — it is the same owner string the shipped legal documents
     interpolate. Keep this row identical in README.md and README.bg.md. -->

The official inflation rate is an average over a basket that is not yours. If
you rent, or drive a lot, or spend most of your income on food, the published
number can be quite far from what your year actually cost you. Вярно takes the
same official Eurostat series the headline is built from, re-weights them to
your spending — and then keeps going, through your wage, your tax, your rent
and the price of a home. Every step shows its arithmetic and its sources.

> Your personal numbers never leave your device. Every published figure is
> sourced and dated; every basket row — the 13 Eurostat divisions and the ~46
> groups underneath them — links to the official series it came from.

## Quick start

A fresh clone builds with only public dependencies. No private registry, no
licence key, no vendored blob.

```bash
git clone https://github.com/vyarno-bg/vyarno.git && cd vyarno

cd pipeline && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt && pip install -e . --no-deps
pytest -q                                     # the offline suite

cd ../site && npm ci && npm run dev           # http://localhost:5173
```

On Windows the venv puts its executables in `Scripts\` and the interpreter is
`python`, not `python3`: `python -m venv .venv` then
`.\.venv\Scripts\Activate.ps1`, and the rest is identical. CI covers Linux and
Windows —
[`docs/local-development.md`](./docs/local-development.md) §"On Windows" has the
full block and the six things that make it work.

The site reads the JSONs already committed under `data/published/`, so it runs
without ever touching an upstream API. To run everything CI runs — both suites,
the linters, the production build and the browser smoke test — use `make check`
from the repository root (`make help` lists the targets), or
`cd site && npm run check:all`, which is the same sequence for a machine with no
`make`.

Nothing here is financial, investment, tax, legal or credit advice, and no
figure it produces is a recommendation.

## What it works out

Eight questions, from one net salary and one basket:

| Question | How it is answered |
|---|---|
| **What did prices do to _me_?** | Your own basket re-weighted against the official one — the 13 ECOICOP divisions, with a drill-down into the ~46 groups underneath. Each row links to the Eurostat series it came from |
| **Did my raise beat prices?** | Real wage: the raise you got against the inflation your own basket actually saw, as a ratio and in euro per month |
| **Where does my pay sit?** | An 11-rung gross salary ladder, P1 to P99 — distribution shape from a Eurostat survey, level re-set to the latest НСИ average wage. The rank does not follow your област: nobody publishes how pay is spread inside one |
| **How does my pay compare in my line of work?** | The distance from НСИ's published average for the NACE Rev 2 section you pick, net against net. **An average, not a rank** — nobody publishes how pay is spread inside a Bulgarian sector, so the card says so and shows how far above the middle an average sits |
| **What does the "flat" tax really take?** | The tax wedge, effective and marginal, from the dated payroll table. The tax is flat; the deductions are not, because contributions stop at a ceiling and tax does not. Both figures come from the published rates and the published ceiling |
| **What does rent cost me?** | Rent as a share of net pay, and the day of the month up to which you are working for the landlord |
| **What is cash losing?** | What cash set aside at the end of 2020 buys today, on Eurostat's all-items index rather than your own basket |
| **How far is a home?** | An annuity at the ЕЦБ new-business rate, inside the БНБ lending limits (LTV, DSTI, maximum term), against the €/m² in your city — with affordability held at a deliberately strict 30% of net |

## Why you can check it

- **Every number links to its source.** Beside each category is an "↗" that
  opens exactly that series at Eurostat: not the general table, the extract
  carrying the number on your screen.
- **Every number carries a date.** Not "current", but the date the publisher
  released it. Where our date and the source's differ, the page says which one
  you are looking at.
- **A missing number shows as missing.** If a payload fails to load, the page
  does not substitute something plausible — it says the figure is not there.
  Wrong data is infinitely worse than no data, and the whole project is built
  around that sentence.
- **The arithmetic is open.** The code that computes is here and meant to be
  [read](./site/src/lib/mirror.js); how each figure is derived is written down
  in [`docs/math.md`](./docs/math.md).
- **Nothing is behind a paywall.** No account and no paid version: whatever the
  site publishes, it publishes for everyone.

## Where the numbers come from

| Publisher | What it provides |
|---|---|
| **Eurostat** | HICP — inflation across 13 divisions and ~46 groups, the official basket weights, the yearly indices, and the salary-distribution shape. Plus the property market: how many dwellings households bought each quarter, what they paid, the house price index, tenure and the census dwelling stock |
| **ЕЦБ / БНБ** | Interest rates on new home loans, APRC, and the БНБ lending limits for mortgages (LTV, DSTI, maximum term) |
| **НСИ** | The average wage in each of the 28 области, and the average wage by economic activity — 19 NACE Rev 2 sections plus the all-activities total, which is the level the salary ladder is anchored to. Named in their own Bulgarian and their own English |
| **имот.bg** | Average €/m² by district, in each of the 27 cities they publish |

Alongside these sit two dated tables maintained in the repository rather than
fetched: the Bulgarian payroll law (rates and the insurance ceiling) and the
БНБ lending limits. Both carry the date they were read.

**A second page, [`/market/`](https://vyarno.bg/market/), reads the property
series.** It has no input on it: it is the country's housing market as the
institutions publish it, every figure carrying its publisher, the period it
describes and a link to the exact table — and every figure that is our own
arithmetic saying so, explaining the arithmetic, and linking the queries that
reproduce it. It takes no position on the market; several of the figures on it
point in different directions and all of them are shown.

## How it fits together

**Build-time data bake plus a static site**: no API throttling, offline-friendly,
honest "as-of" dating. The user's browser never calls Eurostat, and every
published figure carries its provenance.

```mermaid
flowchart LR
  subgraph up["Upstream publishers"]
    E["Eurostat<br/>HICP"]
    B["БНБ · ЕЦБ<br/>rates, limits"]
    N["НСИ<br/>wages"]
    I["имот.bg<br/>€/m²"]
  end

  subgraph pipe["pipeline/ · Python, started by the release watcher"]
    C["connectors"] --> T["transform"] --> G{"validation<br/>gates"}
  end

  J["data/published/*.json<br/>17 payloads, committed"]
  S["site/ · Vite + Svelte 5<br/>static build"]
  U["the reader's browser<br/>all personal figures stay here"]

  up --> C
  G -->|"pass"| J
  G -->|"fail"| X["nothing is published<br/>the site keeps the older, dated figures"]
  J --> S --> U

  classDef stop fill:#fdeceb,stroke:#c0392b,color:#7b241c;
  class X stop;
```

The gates are the point, not the plumbing: **wrong data is infinitely worse than
no data**, so a refresh that cannot prove itself publishes nothing and the site
keeps serving the previous figures with their real date on them. What each gate
checks, and what to do when one trips, is in
[`docs/validation-gates.md`](./docs/validation-gates.md). The full map is
[`docs/architecture.md`](./docs/architecture.md).

## Technology

The project's credibility rests on being inspectable, so the stack is small.
`pipeline/pyproject.toml` and `site/package.json` are the versions; a table here
would be a second copy that only ever drifts from them. Python 3.11 and Node 22,
both pinned in CI.

The interesting entries are the ones that are not there:

- **The site has no runtime dependencies.** `site/package.json` declares no
  `dependencies` at all — every entry is a `devDependency`. Three of them build
  the app (`svelte`, `@sveltejs/vite-plugin-svelte`, `vite`); the rest lint it,
  type-check it or drive a browser. What ships is Svelte's compiled output.
- **The site has no test framework.** Its suite runs on `node:test`, built into
  Node. The pipeline uses pytest, Python's standard.
- **The page loads nothing from anyone else's address.** No CDN script, no
  hosted font, no pixel, no analytics service. Visits are counted by our own
  counter at our own address: it sets no cookie, writes nothing to the browser,
  keeps totals and no identity, and its numbers are public on `/posetiteli/`
  ([`docs/visits.md`](./docs/visits.md)). Fonts are self-hosted — IBM's
  and Adobe's own builds, vendored byte for byte and never re-subset here,
  because both families carry a Reserved Font Name and OFL 1.1 counts
  subsetting a webfont as modification (`NOTICE`). The CSP in
  `site/public/_headers` names our own origin and no other, and
  `verify_static_assets.mjs` fails on a second — which is what makes the closed
  list checkable rather than merely intended.

What is verified, and by what:

| Suite | Runs | What it protects |
|---|---|---|
| `pytest` in `pipeline/` | offline | Connectors, transforms, the validation gates, the published payloads |
| `node:test` in `site/` | no browser | Every formula, every derived value, the copy invariants, the legal claims, WCAG contrast, the response headers |
| `node:test` + Playwright | in a browser | The built page, loaded in a real browser — the only suite that runs the app |

`make check` runs all of it in CI's order and reports what each suite counted.
The counts live in that run and in `site/scripts/check-test-floors.mjs`, which
fails when a suite comes back smaller than it was — a number written out here
would be one nothing checks, and a reader cannot tell a stale count from a
current one.
[`docs/testing-strategy.md`](./docs/testing-strategy.md) says which suite a test
belongs in, and what is deliberately left uncovered. There is no coverage
threshold, on purpose.

## What is in the repository

| Path | What |
|---|---|
| `docs/` | **[Start here](./docs/README.md)** — the engineer entry point: architecture, data sources, math, validation gates, local dev, site structure, and which suite a test belongs in |
| `pipeline/` | Python 3.11 ingest from Eurostat / БНБ / ЕЦБ / имот.bg / НСИ, plus dated payroll-law and mortgage-limit tables, behind validation gates. CLI: `vyarno-pipeline refresh --source <name>`. Writes seventeen JSONs to `data/published/` |
| `data/published/` | Versioned JSONs produced by the pipeline. Committed. The site reads these at runtime and never hits an upstream API. **These figures are not ours to license — see [Licence](#licence)** |
| `site/` | Vite 8 + Svelte 5. Every route in both languages — the calculator, `/how/`, `/market/` with a page per city, `/credit/`, `/salary/`, `/obezshteteniya/`, `/honorar/`, `/za-decata/`, `/sdelka/`, `/kvadrati/`, `/naem-ili-pokupka/`, `/ceni/`, `/evropa/`, `/inflacia/`, `/legal/`, `/support/`, `/vsichko/`, `/kalendar/`, `/posetiteli/` — plus a 404. Builds to a static directory |
| `.github/workflows/ci.yml` | Both test suites and the production build, on every push to every branch and on every pull request. Does not refresh data |

For the plain-language version — what Eurostat is and why the numbers are
trustworthy — see [`docs/how-it-works.md`](./docs/how-it-works.md).

## Running it, and hosting it

Вярно is two things: a static build, and a pipeline. `npm run build` produces
`site/dist/`, a directory any static host will serve. One file in it,
`_worker.js`, is the visit counter, which Cloudflare Pages runs and any other
host may ignore: every page works without it. `site/public/_headers` is the security and cache policy that
deployment should apply, whether the host reads that format natively or you
translate it into your server's own syntax.

**How you host and automate it is yours to decide.** This repository describes
the code, not one operator's machine.

```bash
cd pipeline && source .venv/bin/activate
vyarno-pipeline refresh --source all --out ../data/published
```

That writes the seventeen JSONs and commits nothing — the diff is the review, and
a payload nobody looked at is a number nobody checked. Each `--source` runs
alone; `vyarno-pipeline refresh --help` lists them. In this repository they are
started by a release watcher rather than by a person: `.github/workflows/
watch.yml` polls each upstream inside the window
[`release_calendar.py`](./pipeline/src/vyarno_pipeline/release_calendar.py)
records for it and starts the refresh on the first look after a publication.
GitHub deliver its scheduled runs hours apart, so one that lands near a window
stays in it and looks every twenty minutes until the release is out. **That
pull request merges itself once its five CI checks are
green**, which is the only way a figure reaches a reader; the label `hold` stops
it for a person ([`docs/architecture.md`](./docs/architecture.md) §"What
happens to a data pull request").

**How to know a refresh is overdue.** Every payload declares the cadence of the
upstream it comes from and is judged against its own — monthly for HICP,
quarterly for the НСИ wage series, four-yearly for the Eurostat earnings survey
([`site/src/lib/payloads.js`](./site/src/lib/payloads.js)). Past its cadence a
payload is *due*; past 1.5× it is *overdue* and the site raises a banner. One
site-wide threshold cannot serve those rhythms: 45 days is late for a monthly
series, normal for a quarterly one, and meaningless against a four-yearly
survey.

The strip header opens a panel listing every payload with the period its figures
describe, the day we fetched it, and a link to the publisher. Those two dates are
different — June's HICP figures fetched on 27 July — and the panel is where that
stops being collapsed into one. `/version.json` on a deployed site carries the
same per-payload dates beside the commit it was built from, so one HTTPS request
answers "which code is live" and "how old is each figure":

```json
{"commit":"a1b2c3d","built_at":"2026-08-01T09:12:33Z",
 "data":{"oldest_as_of":"2026-07-23","newest_as_of":"2026-07-27",
         "payloads":{"hicp_headline":"2026-07-27","city_price":"2026-07-23"}}}
```

`--skip-link-check` is for a sandbox with no outbound HTTP only. It turns off
the one gate that catches a dead link in the published JSON — see
[`docs/validation-gates.md`](./docs/validation-gates.md) gate 6.

## Versions and releases

There are none, deliberately. Вярно is a website plus a data pipeline, not a
library: nothing installs it, nothing depends on a version of it, and the only
copy that matters is the one running at vyarno.bg. What the deployed site
carries instead is `/version.json` above — written by the build, so it cannot go
stale. If anything ever depends on a particular state of this repository, the
answer changes with it.

## Contributing

Contributions are welcome, and **corrections to the numbers most of all**. If a
figure looks wrong, that is the highest-value issue you can open — a civic tool
that is wrong is worse than no tool, and you do not need to be a programmer to
report one, to report a `source_url` that has died, or to fix clumsy Bulgarian.

[`CONTRIBUTING.md`](./CONTRIBUTING.md) has the setup, the ways to help in order
of usefulness, and the one hard rule about upstream data: a new source arrives
together with its terms of use, quoted verbatim, in the original language, with
the date they were read. [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) applies to
every space the project uses.

## Licence

**The code is [Apache-2.0](./LICENSE).** Free to use, modify and redistribute,
commercially or not. No dual licence, no commercial edition, no
source-available restrictions — there is one licence and this is it.

**The figures in `data/published/` are a deliberate exception.** They belong to
Eurostat, the ЕЦБ, БНБ, НСИ and имот.bg, are redistributed under each
publisher's own terms, and every payload carries a `source_url`. We never held
the right to license those figures out and the Apache grant does not purport to
cover them. If you fork this repository and redistribute the data, those
upstream terms travel with the figures and become yours to honour.

Read [`NOTICE`](./NOTICE) for the exact boundary, and
[`docs/legal.md`](./docs/legal.md) for each publisher's terms quoted verbatim,
in the original language, with the date we last checked them.

"Вярно", "Vyarno" and the domain vyarno.bg are the project's names. They are
not registered trade marks, and Apache-2.0 §6 does not grant permission to use
them. You are welcome to say your work is based on Vyarno; just do not name
your fork "Вярно".

The site's terms of use, privacy notice and the provider identification required
by ЗЕТ чл. 4 are published at [vyarno.bg/legal/](https://vyarno.bg/legal/),
generated from `site/src/lib/legal.js`. Nothing in this repo is legal advice.

## Support this project

Everything on the site is free to everyone, with no account and no paid version.
It is sustained by donations, and **a donation buys nothing** — no features, no
priority, no influence over any figure the site publishes. That last part does
not change even if the project one day sells something: a gift stays a gift. The site makes the same statement itself, at
[vyarno.bg/support/](https://vyarno.bg/support/).

**[Ko-fi](https://ko-fi.com/vyarno)** — one-off, no account needed.
**[GitHub Sponsors](https://github.com/sponsors/vyarno-bg)** — one-off or
monthly. Both are declared in [`.github/FUNDING.yml`](./.github/FUNDING.yml) and
[`site/src/lib/support.js`](./site/src/lib/support.js), where a `live` flag per
channel keeps a link off the page until the account behind it exists — a donate
button pointing at a 404 is worse than no button.
`site/scripts/verify_support.mjs` fails the build if the two ever disagree, and
again if a live channel is missing from the privacy notice.

Money is not the most useful support, though: report a wrong number, fix
something ([Contributing](#contributing) is ordered by usefulness), or just tell
someone the site exists. A civic tool nobody knows about helps nobody.
