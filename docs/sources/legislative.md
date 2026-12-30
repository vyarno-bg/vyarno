# Dated legislative tables — `payroll.py`, `mortgage.py`, `sources/dv.py`

Payroll law and the БНБ borrower-based measures have no machine-readable feed,
so they are dated tables in the tree. Append a new entry; never mutate one.

[`data-sources.md`](../data-sources.md) is the index, the cross-cutting rules and
the checklist for adding a connector.

## BG payroll — `payroll.py#BG_PAYROLL_TABLE` → `payroll.json`

The percentile ladder, the област comparator and the salary verdict all convert
gross↔net using Bulgarian payroll rules, which are legislative constants with no
machine-readable feed. One dated table is the source of truth; the SPA reads it
via `mirror.js#payrollParams(data.payroll)` and threads the result through
`bgNetSalary` / `bgGrossFromNet` / `buildLadder`. The site has no rates of its
own: with no payload `payrollParams` answers null and no sum after tax is drawn.

An entry carries the five contribution lines **on both sides** — pension,
pension2, sickness-maternity, unemployment, health, once for the осигурено лице
and once for the осигурител — the flat personal income tax and its absence of
an allowance, the maximum insurable income and the statutory minimum gross
wage. **The figures live in `BG_PAYROLL_TABLE` and nowhere else**, this
file included: `build_payroll_payload(as_of)` picks whichever entry was in force
on the publish date, so what shipped is read off `payroll.json`'s
`effective_from` and not off a list somebody has to remember to update.

**The draft of a budget act is the thing to be careful of**, because a draft
outranks the act itself in search for months after it is superseded: the last
ЗБДОО draft carried a higher insurance ceiling and a raised фонд "Пенсии" rate
for those born after 1959, and neither was enacted. Read the promulgated text.
One change that act does make sits outside this table on purpose: държавни
служители begin paying personal contributions at 80:20, a different insured
category from the III категория труд employee modelled here — and НОИ publish
its split beside this one, so пенсии 11,8/3,0 and ОЗМ 2,8/0,7 are another
category's figures rather than corrections to these.

**No employer rate here is a cell anybody publishes**, which is why
`EMPLOYER_RATE_DERIVATION` carries the working beside each one and
`test_payroll.py` sums it back. Three of the five funds are a single 60:40
split — КСО чл. 6, ал. 3, т. 7 for ОЗМ and „Безработица“, ЗЗО чл. 40, ал. 1,
т. 1 for health. The other two each carry their own ratio, and фонд „Пенсии“ is
the trap: чл. 6, ал. 3, т. 9 fixes it at 7,1/5,7 of the original 12,8 на сто,
and чл. 6, ал. 1, т. 4's two 1-point rises are each split 0,56/0,44 on their
own terms, giving **8,22% employer / 6,58% employee**. Applying 60:40 to the
fund's 14,8 gives 8,88 — a number that looks right, sits 0,66 points out, and
would be wrong in the same direction for every salary on the site. ДЗПО-УПФ is
the quieter one: чл. 157, ал. 3 sets it at **2,8/2,2** of five points, where
60:40 would read 3,0.

**The ДВ citation is a field, not a caption.** The envelope's `source_url` is
dv.parliament.bg's landing page, because that key stands over the WHOLE
parameter set and four instruments produced it: КСО чл. 6 and ЗБНЗОК 2026 чл. 2
for the ten contribution rates, ЗДДФЛ чл. 48, ал. 1 for the flat tax, ЗБДОО
2026 for the insurance ceiling, a ПМС for the minimum wage. A permalink there
would resolve and would answer for a tenth of what it appeared to, which is
worse than a link that reaches nothing. P9 therefore puts the instrument in the
caption instead of behind the link, and an entry that IS one act carries
`gazette_issue` + `gazette_date` — «бр. 68 от 28.07.2026», which is what ДВ's
own archive is searched by.

**A figure whose own act is known gets its own permalink.** The ceiling is the
first: `max_insurable_income_source` cites ДВ material 244982 at ЗБДОО 2026 чл.
9, т. 2, б. „в“ — «максимален месечен размер на осигурителния доход – 2 300
евро», read from that document 2026-08-23. The id is not derivable from the
issue number, so `payroll.py#_ceiling_citation` publishes it only for a
material THIS RUN fetched and whose own «брой: N, от дата D» header matched the
pair recorded beside it; a fetch that disagrees stops the run rather than
shipping a link nothing followed, and no fetch at all publishes no link. Today
the ceiling and the ТЗПБ table are one act, so that fetch is already happening.

The minimum wage and the flat tax carry theirs the same way, as
`min_wage_gross_source` (ПМС № 243 от 13.11.2025 г., ДВ бр. 98 от 18.11.2025 г.,
material 238961) and `income_tax_rate_source` (ЗДДФЛ чл. 48, ал. 1, ДВ бр. 113
от 28.12.2007 г., material 4611). They are an entry's `own_acts`, and
`dv.fetch_provision` has to find the recorded words in each material before the
link is published, so `validate.py` refuses either citation without one.

The ten contribution rates have no permalink of their own, because КСО reached
its present wording through several issues: ДВ бр. 61 от 11.8.2015 г. (material
96378, § 7) prints the two 1-point rises at 0,56/0,44 and not the 7,1/5,7 they
were added to. ЗБДОО 2026 § 6, т. 1 does print «8,22 на сто за сметка на
осигурителя и 6,58 на сто за сметка на осигуреното лице», for державни
служители from 1 January 2027, which agrees with the sum here and is not its
source. ЗБНЗОК 2026 чл. 2 (material 244981) prints health's 8 на сто.

`/salary/` names the articles all the same, with no link where there is none:
`site/src/lib/view/salary.js#CONTRIB_ACTS` holds each beside the two rates it was
read for, and an article whose rate has moved is not printed.

`payroll.py#_gazette` **raises on half a citation** (the archive is indexed by
both, and a date alone names a day several issues were promulgated on) and on a
promulgation dated after the entry comes into force. Both keys are published as `null` where the set comes from
several acts — the January entry's ceiling is ЗБДОО's, its flat rate ЗДДФЛ чл.
48 ал. 1's and its minimum wage a ПМС's, so no single issue is true of it and
the caption names the year instead. The figures on `/how/` with no act
of their own render off this pair.

**Which currency is authoritative.** Pre-euro figures were legislated in BGN and
the EUR side is a conversion (1213 BGN → €620.20). From 2026-01-01 Bulgaria
legislates in euro, so the newer figures are **EUR-native** and the BGN side is
the conversion (€2300 → 4498.41 BGN, *not* the round 4500 the press quotes).
An entry therefore sets **exactly one** of `<field>_eur` / `<field>_bgn`;
`payroll.py#_pair` derives the other at the fixed 1.95583 rate and **raises if
both or neither is set**, so the two can never disagree in the output.

**To reflect a law change: add a new effective-dated entry — never mutate an old
one — and re-run `--source payroll`.** The future reaches the payload two ways,
and which one depends on how much of the next set is promulgated.

- **A whole set dated ahead is `next`.** `build_payroll_payload(as_of)`
  publishes the entry in force and, beside it, the first entry whose
  `effective_from` is after `as_of`, in the same shape and held to every gate
  the first one is. The site reads the payload by the reader's date in Sofia and
  moves onto `next` two weeks before its day, saying from when it applies
  (`view/payroll.js#payrollShown`), so the boundary does not wait for a refresh
  to run. That matters because ДВ refuses GitHub's runners for weeks at a time
  (below): a 1 January that depended on a cron would be a 1 January on last
  year's law.
- **One figure dated ahead is a row in `scheduled_changes`.** An entry is the
  whole set, so a decree that sets one figure while the rest of the year is
  unprinted cannot be one. The row names the field, the euro value, an ISO
  `effective_from` — **never a condition**: "2026 (pending the regular state
  budget)" was true until it wasn't, and nothing could tell — and a `gazette`
  citation with the act's own words. It is published only from its promulgation
  date, and only after `sources/dv.py#fetch_provision` opened that material in
  this run and found the quote in it. The site applies the figure from its day
  with the row's citation in place of the set's, and says nothing of it before.
  Two fields can be scheduled this way, `min_wage_gross` and
  `max_insurable_income`; a row naming anything else is published and applied
  by nothing, because a rate moved without its other half is a wrong payslip.

### The January entry

ЗБДОО and ЗБНЗОК are re-enacted every year and are promulgated in the second
half of December, so every 1 January is the same job on the same deadline.
`payroll.py#calendar_gap` says when it is owed: `freshness-check.yml` prints it
every Monday from 15 December while the table has no entry for the coming year.
From 1 January three things say it. The site marks every payroll figure as out
of date (`payloads.js#lapsesAfter`), so no reader is quietly given this year's
pay under an act whose own text ended on 31 December. The Monday check stays
red. And CI's `calendar` job, `pytest -m calendar`, is red on every pull request.

**None of the three stops a merge, and that is deliberate.** The entry waits on
a parliament and on a person; inflation, unemployment and a fix to the site wait
on neither. As a required check the same assertion holds every other figure back
until it is stale too, over the one that already says it is late.

An entry added in December reaches the payload as `next`, is what the pages show
from two weeks before its day, and applies on it, so on 1 January no reader
waits for a run. That night's refresh only moves the set to the top of the file.
A suite that needs two sets stages them itself and never reads one off the top
of the published payload, or that refresh is red on the day it is due.

1. **Find the acts in ДВ, and read only what is printed.** An issue's contents
   are at `https://dv.parliament.bg/DVWeb/materiali.faces?idObj=<n>`, with `n`
   running in issue order, and each title links its `idMat`. A material listed
   under an issue dated ahead answers with its header and no text; that is not
   a promulgated act and nothing is transcribed from it, or from a bill, a
   ministry page or the press. Then, from `pipeline/`:
   `.venv/bin/vyarno-pipeline read-act <ЗБДОО's idMat> <ЗБНЗОК's idMat>`. It
   prints the newest entry's figures and, under them, every clause of the acts
   that sets the ceiling, a contribution or a ТЗПБ appendix, whole and quoted.
   It exits 2 on a material that has no text yet, and names what it did not
   find: the acts are reworded from year to year, and a clause missing from the
   list reads exactly like a figure that did not move.
2. **Add one entry effective 1 January** with the year's ceiling (ЗБДОО чл. 9),
   the ten contribution rates, the flat tax and the minimum wage with the
   `own_acts` those two are printed in, the entry's own
   `tzpb.dv_material_id` and appendix name, and the gazette pair. A decree
   already carried as a scheduled row becomes the entry's own figure too; the
   row stays on the older entry, for a payload rebuilt between the two acts.
3. **If no budget act is printed**, the entry cites the act that extends the
   old one and carries the old figures under that citation. An entry that cites
   nothing is the one thing not to add: it turns the check green over a year
   nobody read.
4. **If a rate or its split moved**, `EMPLOYER_RATE_DERIVATION` is one working
   for the whole table and has to become the entry's own before the sums check
   passes, and the figures restated outside the table move in the same commit:
   `docs/math.md` and the payload's `notes`. The year's ЗБНЗОК goes into
   `view/salary.js#CONTRIB_ACTS` every January, whether its rate moved or not.
5. **Add the same year to `BG_BENEFITS_TABLE`** from the same act, as
   [`benefits.md`](./benefits.md) §"The year turns" lists it.
   `test_benefits.py` is red until both tables have the year.
6. **Add the same year to `tax_rules.py#BG_CONTRACTS_TABLE`** from чл. 9 of the
   same act: the gate stops a `payroll.json` with a new set beside a
   `payroll_tax_rules.json` without one. Then look for a new child relief in the
   year's ЗДБРБ ([`tax-rules.md`](./tax-rules.md) §"The year turns").
7. `make refresh-local SOURCE=payroll` from an ordinary connection, and commit
   the three payloads with the entries.

**The clauses are quoted and the entry is not drafted**, because a draft is a
number nobody read that already looks finished. ЗБДОО 2026 prints «8,22 на сто»
and «6,58 на сто», this table's own pair, in a provision about държавни
служители from another date, beside 11,8 and 3; a rate that did not move is not
in the act at all, so its absence has to be read too. A pull request opened with
such an entry would turn the `calendar` job green before anybody had opened the
act, and it would have to be opened by a runner ДВ refuse for days at a time.

**2027 is in the table, read 2026-12-22.** ЗБДОО 2027 and ЗБНЗОК 2027 came out
that day in бр. 115. ЗБДОО
([material 248405](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=248405))
sets the ceiling, чл. 9, т. 3: «максимален месечен размер на осигурителния доход
– 2 400 евро», and one ТЗПБ table for the whole year, «Приложение № 2 към чл.
14», 87 activities with eight rates moved since August. ЗБНЗОК
([material 248406](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=248406)),
чл. 2: «Размерът на задължителната здравноосигурителна вноска за 2027 г. е 8 на
сто». The minimum wage is ПМС № 235 от 29.10.2026 г., обн. ДВ бр. 100 от
3.11.2026 г.
([material 247238](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=247238)):
«минималната месечна работна заплата за страната 660 евро».

**No contribution of a salaried worker moves, and that took three readings**,
because an act says nothing about a rate it leaves alone. ЗБДОО 2027 § 5 touches
КСО чл. 6 in ал. 5а alone, which covers the people in чл. 4, ал. 1, т. 2, 3 and
10. КСО чл. 6, ал. 1, т. 4, in the consolidated text НОИ publish, holds no step
dated later than 2018; that copy stops at ДВ бр. 79 от 2024 г. And ЗБДОО 2026,
the newer act, dated the state employees' split for 2027 at 8,22 and 6,58, which
is this table's own pair. ЗИД на ЗДДФЛ, обн. ДВ бр. 110 от 8.12.2026 г.
(material 247995), does not amend чл. 48, so the flat rate stands at 10%. It
does add an advance use of the child reliefs through the employer (чл. 22г1),
which changes a parent's monthly net and is outside what this table models.

### What the table leaves out

- **The minimum insurable income by occupation** (КСО чл. 6, ал. 2, т. 3 and
  ал. 3; ЗБДОО чл. 9, т. 1 and Приложение № 1). Contributions are due on no less
  than it, so a full-time pay under it leaves less than the page prints: at the
  minimum wage by 5 to 42 € a month in most rows of 2027, and by 120 € for
  managers in the highest one. The appendix is a grid of activities by nine groups of
  occupations: modelling it means asking the reader for both. `/salary/` says
  the rule in words and names no sum, because the grid is new every year. It
  does not bind employers funded by the budget.
- **Whose contributions the state pays** (КСО чл. 6, ал. 5: the army, МВР and the
  services). Nothing of theirs is deducted, so the sector table's net for
  «Държавно управление» is low for them, and the page says so over the tables.

## Държавен вестник — `sources/dv.py`

Two things are read from ДВ on every payroll run: the one figure that is
fetched rather than transcribed, and the words of every act a figure or a
scheduled row cites. For the first, the line is whether it exists as a published cell. КСО чл. 6, ал. 1, т. 7 sets only the span — «от 0,4 до 1,1 на
сто» — and delegates the per-activity rates to the year's ЗБДОО; чл. 6, ал. 6
puts the whole line on the осигурител. That is 87 rows in an appendix, reset
every year: a table, and 87 chances to mistype. The rate splits above are the
opposite — no table holds them for this insured category — so they stay
transcribed and this is read from the act.

## `showMaterialDV.jsp?idMat=…` — Приложение № 2 / № 2А към чл. 14

**The `idMat` cannot be derived and is recorded per entry.** ДВ build their
permalinks from an id the issue number does not yield, so «бр. 68 от
28.07.2026» reaches nothing on its own — the id is found once and stored on the
entry it belongs to. That is also what pins the fetch to ONE act rather than to
whatever a search currently returns, and `fetch_tzpb_appendix` refuses a
material whose own «брой: N, от дата D.M.YYYY» header disagrees with the
entry's citation.

**A scheduled figure is checked against the decree's own sentence.**
`fetch_provision(material_id, expect_issue=…, expect_date=…, quote=…)` opens the
material, holds its header to the recorded pair the way the appendix fetch
does, and then requires the quoted words, whitespace aside, in the text. The
header alone proves which act was opened and nothing about what it says: «660
евро» recorded against a decree that prints another amount is a mistyped
figure with a working link under it. A quote that is not there stops the run
with exit 2, and the fix is to re-read the act, never to edit the quote until
it matches.

**ДВ refuses the runner, and the refusal is not the upstream being down.**
Every fetch the payroll arm makes is a single GET of a ДВ material. On 2026-10-29 it
died on `httpx.ConnectError: [Errno 111] Connection refused` — and the host
answered 200 in 0,6 s from the development box at the same minute, and from
every runner between 2026-08-29 and 2026-10-01. What the runner sees is a SYN
that is dropped and then refused after the full 60 s connect timeout, which is
a firewall between GitHub's runner addresses and `dv.parliament.bg`, not an
outage at ДВ. A reader chasing this will find the upstream perfectly healthy
and conclude the pipeline is broken; the two are different faults with the
same symptom.

So the fetch retries once (`_get_page` in `sources/dv.py`), and the arm exits
**4** on a network failure rather than 1: wait for the schedule rather than open
the code, or run `make refresh-local SOURCE=payroll` from an ordinary
connection, which ДВ answers. On a schedule that refusal ends as exit 5 and a
green run with a warning, and the watcher says so once no run has read ДВ for
longer than the schedule's own longest gap
([`architecture.md`](../architecture.md) §"What starts a refresh"). The payroll arm was the only one of
the eleven without that handler, so on 2026-10-29 a refusal surfaced as an
unhandled traceback and exit 1 — the one code that says "the code is broken".
`pipeline/tests/test_refresh_reliability.py` holds both: the exit code, and
that the fetch retries.

**An act is opened once a run, however many figures cite it.** On 2026-12-30 ДВ
stalled 11 of the runner's first 21 requests for the full 60 s while the arm
asked for the same 12 acts 31 times, and the step ran out of its 14 minutes: a
red run with no exit code, which `stuck.py` can only report as a step of ours.
`refresh` keeps each page it has read (`dv._material`), across its network
retries too. The connect is given 10 s of the page's 60, because the stall of
2026-10-29 was a SYN the firewall never answered.

Nothing about the published payload changes while this fails. `payroll.json`
carries a 366-day cadence because the table is legislative, so a refused fetch
leaves the last good payload in place and the freshness check silent. The arm
is due on the last four days of a month and again twice a day on the first
three of the next, because the boundary is statutory and a single refused run
on the 31st would otherwise wait four weeks for its retry. A run that reached ДВ
and could not verify a rate is red and publishes nothing.

The cadence has one exception, and it is the year. A payload whose newest
parameter set is for a year that has ended is overdue from 1 January in Sofia
however recently it was fetched (`payloads.js`, the payroll row's
`lapsesAfter`), because a refresh restamps `as_of` and never the act.

**Name the appendix, never "the ТЗПБ table".** ЗБДОО 2026 legislates the whole
year and чл. 14 splits it: Приложение № 2 runs 1 January – 31 July, № 2А from
1 August. Seven activities move between them — food manufacturing 0,7→0,9%,
architectural and engineering 0,7→0,5%, sport 0,5→0,7%. A parser that took the
first table it found would be right for eighty sectors and wrong for seven,
which is the shape of wrong that never announces itself.

**Two classifications meet here, and the site has to say so.** ЗБДОО sets ТЗПБ
by **КИД-2025 division** (NACE Rev. 2.1); НСИ publish wages by **NACE Rev. 2
section** (`sector_salary.json`). `payroll.py#NSI_SECTION_DIVISIONS` is the
join, it is ours rather than anybody's published correspondence, and it carries
two consequences that may not be smoothed over:

- **Ten of the nineteen sections span several rates.** «Преработваща
  промишленост» runs 0,5% to 1,1%. A section therefore resolves to a RANGE and
  never to a representative rate — a modal division would give one confident
  figure that is wrong for most of the people reading it.
- **Rev. 2.1 moved work between divisions.** Division 45 (trade and repair of
  motor vehicles) has no КИД-2025 successor of its own; its repair half sits
  inside 95, which also serves section S. So 95 appears under two sections in
  the join, deliberately.

`build_work_accident_block` **raises** if a section names a division the
appendix does not carry, because dropping it silently narrows that section's
published range — more precise-looking, and wrong.

**What the payload carries.** `work_accident` publishes the act's own span,
the appendix name, its ДВ permalink and issue, and `by_nsi_section` with a
`{min, max}` per section — always both, even where they are equal, so no
template branches on which shape it got. The 87 division rows are **not**
published: nothing renders them, and a payload field nothing reads is a number
nobody checks.

## БНБ lending limits — `mortgage.py#BNB_LENDING_LIMITS`

Borrower-based measures for household loans secured by residential property,
set by the БНБ Governing Council under the Law on Credit Institutions. Each
decision is an entry
and each is announced in a press release, which is the source: there is no
gazette text and no feed.

| Limit | In force 2024-10-01 | In force 2027-02-01 |
|---|---|---|
| LTV-O | **≤ 85%** | **≤ 80%** |
| DSTI-O | **≤ 50%** | **≤ 45%** |
| Maturity | **≤ 30 years** | **≤ 30 years**, unchanged |
| Deviation allowance | **≤ 5%** | **≤ 5%** |

**Adopted 2024-09-11** ([press release](https://bnb.bg/AboutUs/PressOffice/POPressReleases/POPRDate/PR_20240911_1_EN),
[in Bulgarian](https://www.bnb.bg/AboutUs/PressOffice/POPressReleases/POPRDate/PR_20240911_1_BG),
re-read 2026-08-23): "the ratio between the loan amount and the value of the
immovable property at origination (LTV-O) shall not exceed 85%"; "the ratio
between the current debt service amount and the **monthly disposable income**
of the debtor at origination (DSTI-O) shall not exceed 50%"; "the maximum term
of the loan agreement (maturity) shall not exceed 30 years"; "banks could
originate or renegotiate RRE loans with parameters that deviate from the
introduced requirements with a total approved or renegotiated volume during the
current quarter of up to 5% of the total gross amount of the new or
renegotiated RRE loans during the preceding quarter".

**Announced 2026-12-07** ([press release](https://www.bnb.bg/AboutUs/PressOffice/POPressReleases/POPRDate/PR_20261207_EN),
[in Bulgarian](https://www.bnb.bg/AboutUs/PressOffice/POPressReleases/POPRDate/PR_20261207_BG),
read 2026-12-20): LTV-O "shall not exceed 80%"; DSTI-O, on the same monthly
disposable income, "shall not exceed 45%"; "the requirement for the maximum
term of the loan agreement (maturity) of not more than 30 years remains
unchanged"; the 5% allowance is restated in the 2024 wording; "the measure
enters into force on 1 February 2027". It applies to loans granted and
renegotiated, and the release names no exemption for applications already
filed. bnb.bg answered the machine this entry was written on with a refusal
page, so the two editions were read through a fetching service rather than as
saved bytes; they agree with each other on every figure and date. Anyone
adding the next entry from an ordinary connection should re-read this one
while they are there.

`source_url` names the Bulgarian edition, the one most readers can read. The
English one is the same address ending in `_EN`, which is the link the site
gives an English reader (`format.js#bnbRelease`).

Four caps and the payload carries four, though only three have a surface: the
allowance is `deviation_allowance_pct_of_prior_quarter` and nothing on the site
reads it. It stays because a reader auditing the other three against the
decision meets a fourth there.

**The down payment is the regulatory floor**, not a convention — it is
`100 − LTV-O`, so 15% until 2027-01-31 and 20% from 2027-02-01. DSTI-O is
measured against **net** income, which matches the app's "% of net pay" cap.
**Our affordability line is 30%**, deliberately stricter than either legal
ceiling and than the ~38.5% weighted-average DSTI-O BG borrowers carry
([macroprudential overview](https://www.bnb.bg/bnbweb/groups/public/documents/bnb_download/bs_mpp_overview_en.pdf),
banking-system column, 2024 Q1); `test_mortgage.py` asserts `30 < 38.5 <` the
ceiling for every entry, so the ordering cannot silently invert when a ceiling
comes down.

Same rule as payroll: **append a new dated entry, never mutate**, and cite the
БНБ press release in `source_url`. **Enter a decision when it is announced, not
when it binds.** `lending_limits_at(as_of)` publishes the entry in force and,
under `next`, the one that replaces it; the site reads the pair by the reader's
date in Sofia (`view/home.js#mortgageInForce`), announces the change beside the
limits it replaces and moves onto it on its day. The mortgage arm needs БНБ's
workbooks and БНБ refuse datacenter addresses on some days, so the day a limit
changes is not a day a refresh can be promised for. `content.js#HOME.lendingLimits`
is the site's copy for a page whose `mortgage.json` never arrived, one row per
entry, and `test_mortgage.py` reads it out of the file and fails on a row the
table does not have.
