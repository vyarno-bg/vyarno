<script>
  /**
   * `/honorar/`: one month's money under an employment contract, a civil
   * contract and self-employment.
   *
   * ONE FIELD AND THREE FIGURES. The three are compared on what the other side
   * spends, all in, because that is the only sum they have in common: a gross
   * salary and a fee of the same size do not cost the same. Somebody in work
   * knows the gross in their contract and not that, so the box opens on the
   * gross and the cost is worked out and said; who does know it says so on the
   * switch. Each card says what its own contract states, and under it what the
   * person is insured for, from the acts. Nothing says which to take (P6).
   *
   * What the acts settle by a fact the page does not ask for is answered with
   * the amount it starts at (`view/contracts.js`). The page opens on a round
   * sum named as the example it is, the box stays empty (P7), and what the
   * reader types is computed in their tab and goes nowhere.
   */
  import { onMount } from "svelte";
  import {
    keptPay,
    lang,
    offerToLanguageSwitch,
    takeCarriedFor,
    whenInputsChange,
  } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import ExampleLine from "./components/ExampleLine.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import Unloaded from "./components/Unloaded.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { typing } from "./lib/typing.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import {
    CONTRACT_TERMS,
    contractAnswers,
    contractReceipt,
    contractRules,
    EXAMPLE_AMOUNT,
    keptGross,
  } from "./lib/view/contracts.js";
  import {
    amountText,
    euro,
    euroSpan,
    httpUrl,
    integer,
    moneyExact,
    number,
    parseAmount,
    provisionText,
    rateText,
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
    recall(keptPay());
  });

  let basis = $state("gross");
  let typed = $state("");
  const carried = prerender
    ? null
    : takeCarriedFor("contracts", {
        typed: (x) => typeof x === "string" && x.length <= 40,
        basis: (x) => x === "gross" || x === "cost",
      });
  if (carried) ({ basis, typed } = carried);
  $effect(() => offerToLanguageSwitch(() => (typed.trim() ? { basis, typed } : null), "contracts"));
  $effect(() => whenInputsChange((saved) => recall(keptPay(saved))));

  /** What the box was filled with off this device, which it says of itself. */
  let kept = $state("");
  /** Read and never written: a fee tried out here is nobody's pay. */
  function recall(pay) {
    if (typed.trim() && typed !== kept) return;
    kept = amountText(keptGross(pay, data.payroll ?? null, today), $lang);
    typed = kept;
    if (kept) basis = "gross";
  }

  const amount = $derived(parseAmount(typed));
  const note = $derived(amountNote(typed, true));
  const example = $derived(!(amount > 0));
  const figure = $derived(example ? EXAMPLE_AMOUNT : amount);
  const law = $derived(
    contractRules({ rules: data.taxRules ?? null, payroll: data.payroll ?? null, today })
  );
  const answers = $derived(contractAnswers(figure, law, basis));

  const says = (copy, args = {}) => t(copy, $lang, args);
  const whole = (x) => euro(x, $lang);
  /** Whole euro where the amount is one, cents where it is not. */
  const sum = (x) => moneyExact(x, $lang);
  const span = (low, high) => euroSpan(low, high, $lang);
  /** One field of a contract, from the one end to the other. */
  const ends = (one, field) => span(one.low[field], one.high[field]);
  const cost = $derived(answers ? span(answers.cost.low, answers.cost.high) : "");
  const isGross = $derived(basis === "gross");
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
        keep: salary.from ? null : ends(salary, "onHand"),
        stands: salary.from
          ? says(isGross ? COPY.ctrSalaryFromGross : COPY.ctrSalaryFrom, { from: sum(salary.from) })
          : "",
        leave: says(COPY.ctrLeaveYes, { n: CONTRACT_TERMS.leaveDays.days }),
        sick: says(COPY.ctrInsured),
        states: [COPY.ctrStatesK, salary.from ? null : ends(salary, "gross")],
        pension: salary.from ? null : ends(salary, "insuredOn"),
        jobless: says(COPY.ctrInsured),
        receipt: salary.from ? null : contractReceipt(answers.cost.low, salary.high),
      },
      {
        key: "civil",
        name: COPY.ctrCivilK,
        keep: civil.from ? null : ends(civil, "onHand"),
        stands: civil.from
          ? says(isGross ? COPY.ctrCivilFromGross : COPY.ctrCivilFrom, { from: whole(civil.from) })
          : "",
        leave: says(COPY.ctrLeaveNo),
        sick: says(COPY.ctrNotInsured),
        states: [COPY.ctrStatesK, civil.from ? null : ends(civil, "gross")],
        pension: civil.from ? null : ends(civil, "insuredOn"),
        jobless: says(COPY.ctrNotInsured),
        receipt: civil.from ? null : contractReceipt(answers.cost.low, civil.low),
      },
      {
        key: "self",
        name: COPY.ctrSelfK,
        keep: self.owed ? null : ends(self, "onHand"),
        stands: self.owed ? says(COPY.ctrSelfOwed, { owed: whole(self.owed) }) : "",
        leave: says(COPY.ctrLeaveNo),
        sick:
          selfWithSickness.low.onHand > 0
            ? says(COPY.ctrSickChoice, { net: ends(selfWithSickness, "onHand") })
            : says(COPY.ctrNotInsured),
        states: [COPY.ctrFeeK, cost],
        pension: self.owed ? null : ends(self, "insuredOn"),
        jobless: says(COPY.ctrNotInsured),
        receipt: self.owed ? null : contractReceipt(answers.cost.low, self.low),
      },
    ];
  });
  const spoken = $derived(
    three
      .map((c) => `${says(c.name)}: ${c.keep ? `${c.keep} ${says(COPY.salBasisNet)}.` : c.stands}`)
      .join(" ")
  );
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

  <DataLate {notice} inset />

  <section class="tool" aria-labelledby="ctr-h">
    <div class="m-card box" use:typing>
      <div class="field">
        <label for={prerender ? undefined : "ctrCost"}>
          {says(isGross ? COPY.ctrFieldGross : COPY.ctrField)}
        </label>
        <!-- The digits stay: what a contract costs is a span, and no one figure
             of it is what the reader typed. -->
        <div class="seg side" role="group" aria-label={says(COPY.basisGroup)}>
          {#each [["gross", COPY.ctrBasisGross], ["cost", COPY.ctrBasisCost]] as [side, word] (side)}
            <button
              type="button"
              class="segbtn"
              disabled={prerender}
              aria-pressed={basis === side}
              data-prints={basis === side || undefined}
              onclick={() => (basis = side)}
            >
              {says(word)}
            </button>
          {/each}
        </div>
        <span class="unit first" data-u="€">
          {#if prerender}
            <span class="place"></span>
          {:else}
            <input
              id="ctrCost"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              bind:value={typed}
              aria-invalid={note ? "true" : undefined}
              aria-describedby={note ? "ctrCost-note" : undefined}
            />
          {/if}
        </span>
        <FieldNote id="ctrCost-note" copy={note} />
        {#if isGross && kept && typed === kept}<p class="note">{says(COPY.keptOne)}</p>{/if}
      </div>
      {#if prerender}
        <Unloaded />
        <noscript><p class="nojs">{says(COPY.noScript)}</p></noscript>
      {/if}
    </div>

    {#if answers}
      <div class="head">
        <!-- The figures are drawn under the note, so a screen reader is told them
             here, in the one region that speaks when an amount is typed. -->
        <div class="lead" aria-live="polite" aria-atomic="true">
          {#if example}
            <ExampleLine
              said={isGross
                ? says(COPY.ctrExampleGross, { gross: sum(figure), cost })
                : says(COPY.ctrExample, { cost: sum(figure) })}
              to="ctrCost"
              yours={says(COPY.ctrEgYours)}
              served={prerender}
            />
          {:else}
            <p>
              {isGross
                ? says(COPY.ctrYoursGross, { cost })
                : says(COPY.ctrYours, { cost: sum(figure) })}
            </p>
          {/if}
          {#if !prerender}<p class="sr" data-spoken>{spoken}</p>{/if}
        </div>
        <PayrollNote note={law.notice} />
      </div>
      <!-- A phone has a line for each of the three, over its bar, and the cards
           under them say what comes with it. A desk has them side by side. -->
      <ul class="sums">
        {#each three as c (c.key)}
          <li>
            <span>{says(c.name)}</span>
            {#if c.keep}
              <span class="sum">
                <strong data-answer>{c.keep}</strong>
                {says(COPY.salBasisNet)}
              </span>
            {:else}
              <p class="stands">{c.stands}</p>
            {/if}
          </li>
        {/each}
      </ul>
      <ul class="three" style:--longest={longest}>
        {#each three as c (c.key)}
          <li class="m-card" class:only={!c.keep} data-contract={c.key}>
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
          <details>
            <summary class="disclose">
              <span class="dc-caret" aria-hidden="true">›</span>
              {says(COPY.ctrWorkK)}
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
                        {says(copy, { rate: rateText(law.fee.taxRate, $lang) })}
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
                rate: rateText(law.params.workAccident.min, $lang),
              })}
            </p>
          </details>
        {/if}
        <details>
          <summary class="disclose">
            <span class="dc-caret" aria-hidden="true">›</span>
            {says(COPY.ctrAssumeK)}
          </summary>
          <ul class="rules">
            <li>{says(COPY.ctrAssumeOnly)}</li>
            <li>{says(COPY.ctrAssumeSteady, { min: sum(law.fee.selfMin) })}</li>
            <li>
              {says(COPY.ctrAssumeExpenses, {
                rate: rateText(law.fee.expensesRate, $lang),
              })}
            </li>
            <li>{says(COPY.salFloor)}</li>
            <li>{says(COPY.ctrAssumeChoice, { n: CONTRACT_TERMS.choiceDays.days })}</li>
            <li>{says(COPY.ctrAssumeCosts)}</li>
          </ul>
          <p class="src">
            {says(COPY.tbkActs)}:
            {#each [law.amountsSource, ...(data.taxRules.sources ?? [])].filter(Boolean) as c, i (i)}
              {#if i}&nbsp;·
              {/if}{@render cite(c)}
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
    <a href={httpUrl(c.source_url)} {title} rel="noopener">{provisionText(c.provision, $lang)}</a>
  {:else}
    <span {title}>{provisionText(c.provision, $lang)}</span>
  {/if}
{/snippet}

<style>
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
  .nojs {
    margin: 14px 0 0;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .box .seg {
    margin-bottom: 6px;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 12px;
    margin-top: 18px;
  }
  .lead > :global(p) {
    margin: 0;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .lead > p {
    font-size: var(--fs-lead);
    line-height: 1.35;
  }
  .head :global(.payroll-note) {
    flex: 1 0 100%;
    margin: 0;
  }
  .sums {
    display: none;
    list-style: none;
    padding: 0;
    margin: 10px 0 0;
    border-top: 2px solid var(--ink);
  }
  .sums li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 6px;
    padding: 8px 0;
  }
  .sums li + li {
    border-top: 1px solid var(--rule);
  }
  .sums .sum {
    margin-left: auto;
    font-size: var(--fs-fine);
    color: var(--ink-2);
  }
  .sums strong {
    font-size: var(--fs-h3);
    color: var(--ink);
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  .sums .stands {
    flex: 1 0 100%;
    margin: 0;
    font-size: var(--fs-meta);
  }
  @media screen and (max-width: 55.99em) {
    .tool {
      display: flex;
      flex-direction: column;
    }
    .three,
    .authors,
    .promise,
    .folds {
      order: 1;
    }
    .head {
      margin-top: 12px;
    }
    .sums {
      display: block;
    }
    .three .keep,
    .three .only {
      display: none;
    }
  }
  .three {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
    list-style: none;
    padding: 0;
    margin: 12px 0 0;
  }
  .three h2 {
    margin-bottom: 4px;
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
    margin: 4px 0 0;
    line-height: 1.45;
    color: var(--ink-2);
  }
  /* Two facts to a row on a phone, and one at 200% text. */
  dl {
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
  /* Three columns once each holds its longest line, and their rows level. */
  @media screen and (min-width: 56em) {
    h1 {
      margin-bottom: 14px;
    }
    .box > div,
    .nojs {
      max-width: 34rem;
    }
    .head :global(.payroll-note) {
      flex: none;
      margin-left: auto;
    }
    .three {
      container-type: inline-size;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0 16px;
    }
    /* A row to the name, one to the figure and one to each of the five facts,
       so an answer that takes two lines moves the same fact in all three. */
    .three > li,
    dl {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      grid-row: span 7;
      grid-template-rows: subgrid;
      align-items: start;
    }
    dl {
      grid-row: span 5;
    }
    .three strong {
      display: block;
      line-height: 1.05;
    }
    /* What a third of the row holds: a salary's «10 505–10 544 €» at the full
       size is wider than its card. Asked for first, as in OldMoney.svelte. */
    @supports (width: 1cqi) {
      .three strong {
        font-size: min(
          var(--fs-hero),
          calc(((100cqi - 32px) / 3 - 44px) / (0.58 * var(--longest)))
        );
      }
    }
    .stands {
      grid-row: 2 / -1;
      font-size: var(--fs-lead);
    }
    dl {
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
  .folds > details + details {
    margin-top: 10px;
  }
  .folds p {
    max-width: var(--measure);
    line-height: 1.5;
  }
  .scroll {
    max-width: 44rem;
    margin: 12px 0 16px;
    overflow-x: auto;
  }
  /* The names wrap, or three of them alone are wider than a phone. */
  .receipt thead th {
    text-align: right;
    white-space: normal;
  }
  /* The figures end where the rules do, which is also what lets five digits a
     column stand on the narrowest phone. */
  .receipt :is(th, td):last-child {
    padding-right: 0;
  }
  .receipt .less th {
    padding-left: 8px;
    color: var(--ink-2);
  }
  .receipt .sum th,
  .receipt .sum td {
    font-weight: 600;
  }
  .rules {
    max-width: var(--measure);
    margin: 12px 0;
    padding-left: 1.1rem;
    line-height: 1.5;
  }
  .rules li + li {
    margin-top: 8px;
  }
</style>
