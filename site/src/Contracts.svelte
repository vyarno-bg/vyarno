<script>
  /**
   * `/honorar/`: one month's money under an employment contract, a civil
   * contract and self-employment.
   *
   * ONE FIELD AND THREE FIGURES. The amount is what the other side spends, all
   * in, because that is the only sum the three have in common: a gross salary
   * and a fee of the same size do not cost the same. So each card says what its
   * own contract states, and under it what the person is insured for, from the
   * acts. Nothing says which to take (P6).
   *
   * What the acts settle by a fact the page does not ask for is answered with
   * the amount it starts at (`view/contracts.js`). The page opens on a round
   * sum named as the example it is, the box stays empty (P7), and what the
   * reader types is computed in their tab and goes nowhere.
   */
  import { onMount } from "svelte";
  import { lang, langHref, offerToLanguageSwitch, takeCarriedFor } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { typing } from "./lib/typing.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import {
    contractAnswers,
    contractReceipt,
    contractRules,
    EXAMPLE_COST,
  } from "./lib/view/contracts.js";
  import {
    euro,
    euroSpan,
    httpUrl,
    integer,
    number,
    parseAmount,
    provisionText,
    yearText,
  } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  // Which payload is late and which day it is are the reader's clock to say.
  let notice = $state(null);
  const today = prerender ? "" : sofiaDay(Date.now());

  onMount(async () => {
    if (!payloads) data = await loadAll("contracts");
    notice = dataNotice({ age: dataAge(data, payloadsFor("contracts")), ready: true });
  });

  let typed = $state("");
  const carried = prerender
    ? null
    : takeCarriedFor("contracts", { typed: (x) => typeof x === "string" && x.length <= 40 });
  if (carried) typed = carried.typed;
  $effect(() => offerToLanguageSwitch(() => (typed.trim() ? { typed } : null), "contracts"));

  const amount = $derived(parseAmount(typed));
  const note = $derived(amountNote(typed, true));
  const example = $derived(!(amount > 0));
  const cost = $derived(example ? EXAMPLE_COST : amount);
  const law = $derived(
    contractRules({ rules: data.taxRules ?? null, payroll: data.payroll ?? null, today })
  );
  const answers = $derived(contractAnswers(cost, law));

  const says = (copy, args = {}) => t(copy, $lang, args);
  const whole = (x) => euro(x, $lang);
  /** Whole euro where the amount is one, cents where it is not. */
  const sum = (x) => euro(x, $lang, Number.isInteger(x) ? 0 : 2);
  const span = (low, high) => euroSpan(low, high, $lang);
  const monthly = (base) => says(COPY.ctrPensionOn, { base });

  /**
   * The three in one shape: a figure with the rows under it, or the line that
   * stands in for it, which has no contract to insure anybody by.
   */
  const three = $derived.by(() => {
    if (!answers) return [];
    const { salary, civil, self, selfWithSickness } = answers;
    return [
      {
        key: "salary",
        name: COPY.ctrSalaryK,
        keep: salary.from ? null : span(salary.low.onHand, salary.high.onHand),
        stands: salary.from ? says(COPY.ctrSalaryFrom, { from: whole(salary.from) }) : "",
        leave: says(COPY.ctrLeaveYes),
        sick: says(COPY.ctrInsured),
        states: [COPY.ctrStatesK, salary.from ? null : span(salary.low.gross, salary.high.gross)],
        pension: salary.from ? null : span(salary.low.insuredOn, salary.high.insuredOn),
        jobless: says(COPY.ctrInsured),
        receipt: salary.from ? null : contractReceipt(cost, salary.high),
      },
      {
        key: "civil",
        name: COPY.ctrCivilK,
        keep: civil.from ? null : whole(civil.onHand),
        stands: civil.from ? says(COPY.ctrCivilFrom, { from: whole(civil.from) }) : "",
        leave: says(COPY.ctrLeaveNo),
        sick: says(COPY.ctrNotInsured),
        states: [COPY.ctrStatesK, civil.from ? null : whole(civil.gross)],
        pension: civil.from ? null : whole(civil.insuredOn),
        jobless: says(COPY.ctrNotInsured),
        receipt: civil.from ? null : contractReceipt(cost, civil),
      },
      {
        key: "self",
        name: COPY.ctrSelfK,
        keep: self.owed ? null : whole(self.onHand),
        stands: self.owed ? says(COPY.ctrSelfOwed, { owed: whole(self.owed) }) : "",
        leave: says(COPY.ctrLeaveNo),
        sick:
          selfWithSickness.onHand > 0
            ? says(COPY.ctrSickChoice, { net: whole(selfWithSickness.onHand) })
            : says(COPY.ctrNotInsured),
        states: [COPY.ctrFeeK, whole(cost)],
        pension: self.owed ? null : whole(self.insuredOn),
        jobless: says(COPY.ctrNotInsured),
        receipt: self.owed ? null : contractReceipt(cost, self),
      },
    ];
  });
  const receipts = $derived(three.filter((c) => c.receipt));
  /** Characters in the widest of the three figures, which are drawn in one size. */
  const longest = $derived(Math.max(1, ...three.map((c) => c.keep?.length ?? 0)));
  const LINES = [
    ["paid", COPY.ctrRowPaid, "sum"],
    ["payer", COPY.ctrRowPayer, "less"],
    ["gross", COPY.ctrRowGross, "sum"],
    ["own", COPY.ctrRowOwn, "less"],
    ["tax", COPY.ctrRowTax, "less"],
    ["keep", COPY.ctrRowKeep, "sum"],
  ];
</script>

<svelte:head>
  <title>{says(COPY.ctrTitle)}</title>
</svelte:head>

<SiteHeader page="/honorar/" tagline={COPY.ctrTagline} />

<main id="main" class="contracts wrap">
  <h1 id="ctr-h">{says(COPY.ctrH)}</h1>
  <p class="lede">{says(COPY.ctrLede)}</p>

  <DataLate {notice} inset />

  <section class="tool" aria-labelledby="ctr-h">
    <div class="ask" class:hold={prerender} use:typing>
      {#if prerender}
        <noscript><p class="note">{says(COPY.noScript)}</p></noscript>
      {:else}
        <div class="field">
          <label for="ctrCost">{says(COPY.ctrField)}</label>
          <span class="unit first" data-u="€">
            <input
              id="ctrCost"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              bind:value={typed}
              aria-invalid={note ? "true" : undefined}
              aria-describedby={note ? "ctrCost-note" : "ctrCost-hint"}
            />
          </span>
          <FieldNote id="ctrCost-note" copy={note} />
        </div>
      {/if}
    </div>
    <p class="note" id="ctrCost-hint">
      {says(COPY.ctrHint)}
      <a href={langHref("/salary/#employer", $lang)}>{says(COPY.ctrToEmployerK)}</a>
    </p>

    {#if answers}
      <div class="head" class:example>
        <p class="lead" aria-live="polite">
          {says(example ? COPY.ctrExample : COPY.ctrYours, { cost: sum(cost) })}
          {#if example && !prerender}
            <JumpTo to="ctrCost">{says(COPY.salEgYours)}</JumpTo>
          {/if}
        </p>
        <PayrollNote note={{ ahead: law.ahead }} />
      </div>
      <ul class="three" style:--longest={longest}>
        {#each three as c (c.key)}
          <li data-contract={c.key}>
            <h2>{says(c.name)}</h2>
            {#if c.keep}
              <p class="keep">
                <strong data-answer>{c.keep}</strong>
                <span>{says(COPY.salBasisNet)}</span>
              </p>
              <dl>
                <div data-row="states">
                  <dt>{says(c.states[0])}</dt>
                  <dd>{monthly(c.states[1])}</dd>
                </div>
                <div data-row="pension">
                  <dt>{says(COPY.ctrPensionK)}</dt>
                  <dd>{monthly(c.pension)}</dd>
                </div>
                <div data-row="sick">
                  <dt>{says(COPY.ctrSickK)}</dt>
                  <dd>{c.sick}</dd>
                </div>
                <div data-row="jobless">
                  <dt>{says(COPY.ctrJoblessK)}</dt>
                  <dd>{c.jobless}</dd>
                </div>
                <div data-row="leave">
                  <dt>{says(COPY.ctrLeaveK)}</dt>
                  <dd>{c.leave}</dd>
                </div>
              </dl>
            {:else}
              <p class="stands">{c.stands}</p>
            {/if}
          </li>
        {/each}
      </ul>
      <p class="authors">{says(COPY.ctrAuthors)}</p>
    {/if}

    {#if !prerender}<div class="promise"><PrivacyLine /></div>{/if}

    {#if answers}
      <div class="folds">
        {#if receipts.length}
          <details class="fold">
            <summary class="disclose">
              {says(COPY.ctrWorkK)}<span class="dc-caret" aria-hidden="true">›</span>
            </summary>
            <div
              class="scroll"
              role="region"
              tabindex="0"
              aria-label={says(COPY.ctrWorkK)}
              use:scrollCue
            >
              <table class="fig-table receipt">
                <thead>
                  <tr>
                    <td>€</td>
                    {#each receipts as c (c.key)}
                      <th scope="col" class="num">{says(c.name)}</th>
                    {/each}
                  </tr>
                </thead>
                <tbody>
                  {#each LINES as [key, copy, kind] (key)}
                    <tr class={kind}>
                      <th scope="row">
                        {says(copy, { rate: number(100 * law.fee.taxRate, 0, $lang) })}
                      </th>
                      {#each receipts as c (c.key)}
                        <td class="num">
                          {kind === "less" && c.receipt[key] > 0 ? "−" : ""}{number(
                            c.receipt[key],
                            2,
                            $lang
                          )}
                        </td>
                      {/each}
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
            <p>
              {says(COPY.ctrAssumeSpan, {
                rate: number(100 * law.params.workAccident.min, 1, $lang),
              })}
            </p>
          </details>
        {/if}
        <details class="fold">
          <summary class="disclose">
            {says(COPY.ctrAssumeK)}<span class="dc-caret" aria-hidden="true">›</span>
          </summary>
          <ul class="rules">
            <li>{says(COPY.ctrAssumeOnly)}</li>
            <li>{says(COPY.ctrAssumeSteady, { min: sum(law.fee.selfMin) })}</li>
            <li>
              {says(COPY.ctrAssumeExpenses, {
                rate: number(100 * law.fee.expensesRate, 0, $lang),
              })}
            </li>
            <li>{says(COPY.salFloor)}</li>
            <li>{says(COPY.ctrAssumeChoice)}</li>
            <li>{says(COPY.ctrAssumeCosts)}</li>
          </ul>
          <p class="acts">
            {says(COPY.tbkActs)}:
            {#each [law.amountsSource, ...(data.taxRules.sources ?? [])].filter(Boolean) as c, i (i)}
              {@render cite(c)}
            {/each}
          </p>
        </details>
      </div>
    {/if}
  </section>

  <NextQuestions from="contracts" />
</main>

<SiteFooter page="contracts" />

{#snippet cite(c)}
  {@const title = c.gazette_issue
    ? t(COPY.salCiteDv, $lang, {
        issue: integer(c.gazette_issue, $lang),
        year: yearText(c.gazette_date.slice(0, 4)),
      })
    : undefined}
  {#if httpUrl(c.source_url)}
    <a class="cite" href={httpUrl(c.source_url)} {title} rel="noopener">
      {provisionText(c.provision, $lang)} ↗
    </a>
  {:else}
    <span class="cite" {title}>{provisionText(c.provision, $lang)}</span>
  {/if}
{/snippet}

<style>
  .contracts {
    padding-bottom: 64px;
    /* The skip link's target, held clear of the stuck masthead. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .ask {
    max-width: 30rem;
  }
  /* What the label and the box come to, so the served example does not move
     when they arrive. */
  .hold {
    min-height: 6.75rem;
  }
  .field label {
    font-size: var(--fs-lead);
    color: var(--ink);
  }
  .note {
    margin: 6px 0 0;
    font-size: var(--fs-small);
    line-height: 1.45;
    color: var(--muted);
  }
  .note a {
    color: var(--real-ink);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 12px;
    border-top: 2px solid var(--ink);
    margin-top: 10px;
    padding-top: 12px;
  }
  .head.example {
    border-top-color: var(--line);
  }
  .lead {
    margin: 0;
    font-size: var(--fs-h3);
    line-height: 1.3;
  }
  .example .lead {
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .head :global(.payroll-note) {
    flex: 1 0 100%;
    margin: 0;
  }
  .three {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
    list-style: none;
    padding: 0;
    margin: 12px 0 0;
  }
  .three > li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    column-gap: 12px;
    padding: 12px 16px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--paper-2);
  }
  h2 {
    margin: 0;
    font-size: var(--fs-strong);
    line-height: 1.3;
    font-weight: 600;
  }
  .keep {
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .three strong {
    font-size: var(--fs-figure);
    color: var(--ink);
    line-height: 1.15;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }
  .stands {
    flex: 1 0 100%;
    margin: 4px 0 0;
    line-height: 1.45;
    color: var(--ink-2);
  }
  /* Two facts to a row on a phone, and one at 200% text. */
  dl {
    flex: 1 0 100%;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
    gap: 8px 14px;
    margin: 8px 0 0;
    padding-top: 8px;
    border-top: 1px solid var(--rule);
    line-height: 1.35;
  }
  dt {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  dd {
    margin: 0;
    font-size: var(--fs-meta);
  }
  .authors {
    max-width: var(--measure);
    margin: 12px 0 0;
    line-height: 1.5;
  }
  @media screen and (min-width: 80em) {
    .hold {
      min-height: 5.6rem;
    }
  }
  /* Three columns once each holds its longest line, and their rows level. What
     the box does not mean stands beside it, with the promise about it. */
  @media screen and (min-width: 56em) {
    .tool {
      display: grid;
      grid-template-columns: minmax(0, 30rem) minmax(0, 1fr);
      column-gap: 2.5rem;
    }
    .tool > :global(*) {
      grid-column: 1 / -1;
    }
    .tool > .ask {
      grid-area: 1 / 1 / span 2;
    }
    .tool > .note {
      grid-area: 1 / 2;
      align-self: end;
      max-width: 37rem;
      font-size: var(--fs-meta);
    }
    .tool > .promise {
      grid-area: 2 / 2;
    }
    .head :global(.payroll-note) {
      flex: none;
      margin-left: auto;
    }
    .three {
      container-type: inline-size;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }
    .three > li {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      grid-row: span 3;
      grid-template-rows: subgrid;
      align-items: start;
      row-gap: 4px;
      padding: 18px 20px;
    }
    /* What a third of the row holds: a salary's «10 505–10 544 €» at the full
       size is wider than its card. */
    .three strong {
      display: block;
      font-size: min(var(--fs-hero), calc(((100cqi - 32px) / 3 - 44px) / (0.58 * var(--longest))));
      line-height: 1.05;
    }
    .stands {
      font-size: var(--fs-lead);
    }
    dl {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
      margin-top: 12px;
      padding-top: 0;
    }
    dl > div {
      padding: 8px 0;
    }
    dl > div + div {
      border-top: 1px solid var(--rule);
    }
    dd {
      font-size: var(--fs-lead);
    }
  }
  .folds {
    margin-top: 16px;
  }
  .fold + .fold {
    margin-top: 10px;
  }
  .fold > :global(summary + *) {
    margin-top: 12px;
  }
  .fold > p {
    max-width: var(--measure);
    line-height: 1.5;
  }
  .scroll {
    max-width: 44rem;
    margin: 4px 0 16px;
    overflow-x: auto;
  }
  .receipt th {
    font-weight: 400;
    text-align: left;
  }
  /* The names wrap, or three of them alone are wider than a phone. */
  .receipt thead th {
    text-align: right;
    white-space: normal;
    font-size: var(--fs-fine);
    line-height: 1.25;
    vertical-align: bottom;
  }
  .receipt .less th {
    padding-left: 12px;
    color: var(--ink-2);
  }
  .receipt .sum th,
  .receipt .sum td {
    font-weight: 600;
  }
  .rules {
    max-width: var(--measure);
    margin: 0 0 12px;
    padding-left: 1.1rem;
    line-height: 1.5;
  }
  .rules li + li {
    margin-top: 8px;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    max-width: 60rem;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .cite {
    color: var(--muted);
  }
  a.cite:hover {
    color: var(--ink);
  }
  .acts a {
    margin-top: calc(-1 * var(--over-link));
  }
</style>
