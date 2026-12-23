[![Vyarno · vyarno.bg: the economy, honestly](./docs/img/banner.en.png)](https://vyarno.bg/en/)

What the official statistics and the law of Bulgaria mean for one household:
how much more life costs, what is left of a salary, what comes in when somebody
cannot work, and whether a home is within reach. Free, in Bulgarian and in
English, at **[vyarno.bg](https://vyarno.bg/en/)**.

**[Български](./README.bg.md)** · English

[![Licence: Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue)](./LICENSE)
[![Python 3.11](https://img.shields.io/badge/python-3.11-3776AB?logo=python&logoColor=white)](./pipeline/pyproject.toml)
[![Svelte 5](https://img.shields.io/badge/svelte-5-FF3E00?logo=svelte&logoColor=white)](./site/package.json)
[![Vite 8](https://img.shields.io/badge/vite-8-646CFF?logo=vite&logoColor=white)](./site/package.json)
[![CI](https://github.com/vyarno-bg/vyarno/actions/workflows/ci.yml/badge.svg)](https://github.com/vyarno-bg/vyarno/actions/workflows/ci.yml)

<!-- Keep this row the same in README.md and README.bg.md. The repository's name
     in it is the one `legal-nav.js` declares; `verify_legal.mjs` holds the two
     together. -->

The official inflation rate is an average over a basket that is not yours. If
you rent, or drive a lot, or spend most of your income on food, the published
number can be far from what your year cost you. Vyarno takes the same Eurostat
series the headline is built from and re-weights them to your spending. The
other pages do the same with the rules on pay, benefits, tax, loans and homes:
you type your own figures and see the sum, how it was worked out and where every
number in it comes from.

> The figures you type never leave your browser. Every published figure on the
> site carries its publisher, its date and a link to the source.

## What you can find out

- **Prices.** Your own inflation. What went up and by how much, item by item.
  Inflation now and by year, and what money from years ago is worth today. How
  prices and pay here compare with the rest of the EU.
- **Pay.** Take-home from gross and gross from take-home. Whether a raise beat
  prices, what others earn in your region and your line of work, and which
  leaves more: an employment contract, a civil contract or an invoice.
- **When you are not working.** Sick pay, maternity and unemployment benefit,
  and the tax that comes back for children.
- **A home.** Prices by city, how many square metres your money buys, renting
  against buying, and the fees and taxes on a deal.
- **A loan.** The monthly payment, how much you can borrow, and the rates banks
  charge now.

The full list is at [vyarno.bg/en/vsichko/](https://vyarno.bg/en/vsichko/).
Nothing on the site is financial, investment, tax, legal or credit advice.

## Why you can check it

- **Every number links to its source**: the exact series or the article of the
  law, not the publisher's front page.
- **Every number carries a date**, and the period it describes.
- **A missing number shows as missing.** Wrong data is worse than no data, so
  where a figure did not load the page says so and puts nothing in its place.
- **Our own arithmetic says it is ours**, and how it was done. The code is
  [here to be read](./site/src/lib/mirror.js) and the formulas are written down
  in [`docs/math.md`](./docs/math.md).
- **Nothing is behind a paywall.** No account and no paid version.

## Where the numbers come from

| Publisher | What it provides |
|---|---|
| **Eurostat** | Inflation by group and by item, the official basket weights, how pay is spread, unemployment, the comparisons with the EU, and what households pay for homes |
| **ECB** | The rates on new home and consumer loans |
| **BNB** (БНБ) | The limits a bank must keep to on a home loan, and the rate on the loans already being repaid |
| **NSI** (НСИ) | Average pay by region and by economic activity, and how home prices move by city |
| **имот.bg** | The asking price per square metre, by city and district |

The rules on pay, tax, benefits and property deals are read from the acts
themselves, kept as dated tables in this repository, and linked article by
article.

## How it fits together

The data is fetched, checked and committed **before** the site is built, and the
site is static. A reader's browser never calls a publisher, and a publisher that
is down or wrong cannot take the page with it.

```mermaid
flowchart LR
  subgraph up["Upstream publishers"]
    E["Eurostat"]
    B["ECB · BNB"]
    N["NSI"]
    I["имот.bg"]
  end

  subgraph pipe["pipeline/ · Python"]
    C["connectors"] --> T["transform"] --> G{"validation<br/>gates"}
  end

  J["data/published/*.json<br/>committed"]
  S["site/ · Vite + Svelte<br/>static build"]
  U["the reader's browser<br/>all personal figures stay here"]

  up --> C
  G -->|"pass"| J
  G -->|"fail"| X["nothing is published<br/>the site keeps the older, dated figures"]
  J --> S --> U

  classDef stop fill:#fdeceb,stroke:#c0392b,color:#7b241c;
  class X stop;
```

A release watcher starts each refresh when its publisher is due. The refresh
opens a pull request; if every check passes it is merged by itself, and a run
that raised a doubt waits for a person.
[`docs/architecture.md`](./docs/architecture.md) is the whole map, and
[`docs/validation-gates.md`](./docs/validation-gates.md) says what each gate
checks.

Three things that are not there on purpose:

- **No runtime dependencies.** `site/package.json` declares no `dependencies`;
  what ships is Svelte's compiled output.
- **Nothing from anyone else's address.** No CDN, no hosted font, no pixel, no
  analytics service. The content security policy names our own origin alone, and
  a test fails on a second. Visits are counted by our own counter, which sets no
  cookie and keeps totals only; its numbers are public on
  [`/en/posetiteli/`](https://vyarno.bg/en/posetiteli/)
  ([`docs/visits.md`](./docs/visits.md)).
- **No accounts and no database of readers.** There is nothing to log in to.

## Quick start

A fresh clone builds with only public dependencies: no private registry, no
licence key. It needs Python 3.11 and Node 22.

```bash
git clone https://github.com/vyarno-bg/vyarno.git && cd vyarno
make setup                    # the Python venv, npm and the git hooks
cd site && npm run dev        # http://localhost:5173
```

The site reads the JSON already committed under `data/published/`, so it runs
without touching an upstream. `make check` from the root runs what CI runs: the
linters, both test suites, and the built page in a real browser.
[`docs/local-development.md`](./docs/local-development.md) has the same without
`make`, the full block for Windows, and how to debug a run.

## What is in the repository

| Path | What |
|---|---|
| `docs/` | **[Start here](./docs/README.md)**: architecture, data sources, math, validation gates, and which test belongs where. [`docs/how-it-works.md`](./docs/how-it-works.md) is the version in plain language |
| `pipeline/` | The Python ingest: connectors, transforms, validation gates, and the dated tables of the law |
| `data/published/` | What the pipeline writes and the site reads. **These figures are not ours to license, see [Licence](#licence)** |
| `site/` | The Vite + Svelte site. Every page in Bulgarian and in English |
| `.github/` | CI, the release watcher and the refresh workflows |

## Hosting it yourself

`npm run build` in `site/` writes `site/dist/`, a directory any static host will
serve. `site/public/_headers` is the security and cache policy to apply there,
whether the host reads that format or you translate it. One file in the output,
`_worker.js`, is the visit counter; Cloudflare Pages runs it, any other host may
ignore it, and every page works without it.

```bash
cd pipeline && source .venv/bin/activate
vyarno-pipeline refresh --source all --out ../data/published
```

That refreshes the figures and commits nothing: the diff is the review. Each
`--source` runs alone, and `vyarno-pipeline refresh --help` lists them.

`/version.json` on a deployed site names the commit it was built from and the
date of every payload, so one request answers which code is live and how old each
figure is.

## Versions and releases

There are none. Vyarno is a website and a data pipeline, not a library: nothing
installs it, and the only copy that matters is the one running at vyarno.bg.

## Contributing

Contributions are welcome, and **corrections to the numbers most of all**. You
do not need to be a programmer to report a figure that looks wrong or a source
link that has died, or to fix clumsy Bulgarian.

[`CONTRIBUTING.md`](./CONTRIBUTING.md) has the ways to help in order of
usefulness and the one hard rule about data: a new source arrives together with
its terms of use, quoted verbatim, with the date they were read.
[`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) applies everywhere the project is.

## Licence

**The code is [Apache-2.0](./LICENSE).** Free to use, modify and redistribute,
commercially or not.

**The figures in `data/published/` are a deliberate exception.** They belong to
Eurostat, the ECB, the Bulgarian National Bank (БНБ), the National Statistical
Institute (НСИ) and имот.bg, are redistributed under each publisher's own terms,
and every payload carries a `source_url`. We never held the right to license
those figures out and the Apache grant does not purport to cover them. If you
fork this repository and redistribute the data, those upstream terms travel with
the figures and become yours to honour.

[`NOTICE`](./NOTICE) has the exact boundary, and [`docs/legal.md`](./docs/legal.md)
quotes each publisher's terms, in the original language, with the date we last
checked them.

"Вярно", "Vyarno" and the domain vyarno.bg are the project's names. They are
not registered trade marks, and Apache-2.0 §6 does not grant permission to use
them. You are welcome to say your work is based on Vyarno; just do not name
your fork "Вярно".

The site's terms of use, its privacy notice and the provider identification the
Electronic Commerce Act requires are at
[vyarno.bg/en/legal/](https://vyarno.bg/en/legal/). Nothing in this repository is
legal advice.

## Support this project

Everything on the site is free to everyone. It is sustained by donations, and
**a donation buys nothing**: no features, no priority, no influence over any
figure the site publishes.

**[Ko-fi](https://ko-fi.com/vyarno)**: one-off, no account needed.
**[GitHub Sponsors](https://github.com/sponsors/vyarno-bg)**: one-off or monthly.

Money is not the most useful support, though. Report a wrong number, or tell
someone the site exists: a civic tool nobody knows about helps nobody.
