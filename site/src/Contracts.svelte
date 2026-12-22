<script>
  /**
   * `/honorar/`: one month's money under an employment contract, a civil
   * contract and self-employment.
   *
   * ONE FIELD AND THREE FIGURES. The amount is what the other side spends, all
   * in, because that is the only sum the three have in common: a gross salary
   * and a fee of the same size do not cost the same. Beside each figure stands
   * what it insures the person for, from the acts, and nothing says which to
   * take (P6).
   *
   * What the acts settle by a fact the page does not ask for is answered with
   * the amount it starts at (`view/contracts.js`). The page opens on a round
   * sum named as the example it is, the box stays empty (P7), and what the
   * reader types is computed in their tab and goes nowhere.
   */
  import { onMount } from "svelte";
  import { lang, langHref, offerToLanguageSwitch, takeCarriedFor } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote from "./components/FieldNote.svelte";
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
    dateLong,
    euro,
    httpUrl,
    integer,
    number,
    parseAmount,
    unreadable,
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
  /** «973–979 €», and one figure where the two ends round to it. */
  const span = (low, high) => {
    const [a, b] = [integer(low, $lang), integer(high, $lang)];
    if (a === b) return whole(low);
    return $lang === "bg" ? `${a}–${whole(high)}` : `${whole(low)}–${b}`;
  };

  /** The three in one shape: the figure or the line that stands in for it. */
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
          <span class="unit" data-u="€">
            <input
              id="ctrCost"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              bind:value={typed}
              aria-invalid={unreadable(typed, parseAmount) ? "true" : undefined}
              aria-describedby={unreadable(typed, parseAmount) ? "ctrCost-note" : "ctrCost-hint"}
            />
          </span>
          <FieldNote
            id="ctrCost-note"
            copy={unreadable(typed, parseAmount) ? COPY.fieldNotNumber : null}
          />
          <p class="note" id="ctrCost-hint">{says(COPY.ctrHint)}</p>
        </div>
      {/if}
    </div>

    {#if answers}
      <div class="head" class:example>
        <p class="lead" aria-live="polite">
          {says(example ? COPY.ctrExample : COPY.ctrYours, { cost: sum(cost) })}
        </p>
        {#if law.ahead}
          <p class="when">
            {says(COPY.ctrRulesFrom, { from: dateLong(law.ahead.from, $lang) })}
          </p>
        {/if}
      </div>
      <ul class="three" style:--longest={longest}>
        {#each three as c (c.key)}
          <li data-contract={c.key}>
            <h2>{says(c.name)}</h2>
            {#if c.keep}
              <strong data-answer>{c.keep}</strong>
            {:else}
              <p class="stands">{c.stands}</p>
            {/if}
            <dl>
              <div>
                <dt>{says(COPY.ctrPensionK)}</dt>
                <dd>
                  {c.pension ? says(COPY.ctrPensionOn, { base: c.pension }) : "—"}
                </dd>
              </div>
              <div>
                <dt>{says(COPY.ctrSickK)}</dt>
                <dd>{c.sick}</dd>
              </div>
              <div>
                <dt>{says(COPY.ctrJoblessK)}</dt>
                <dd>{c.jobless}</dd>
              </div>
              <div>
                <dt>{says(COPY.ctrLeaveK)}</dt>
                <dd>{c.leave}</dd>
              </div>
            </dl>
          </li>
        {/each}
      </ul>
    {/if}

    {#if !prerender}<div class="promise"><PrivacyLine /></div>{/if}

    {#if answers}
      <div class="folds">
        {#if receipts.length}
          <details class="fold">
            <summary>{says(COPY.ctrWorkK)}</summary>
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
          </details>
        {/if}
        <details class="fold">
          <summary>{says(COPY.ctrAssumeK)}</summary>
          <ul class="rules">
            <li>{says(COPY.ctrAssumeOnly)}</li>
            <li>{says(COPY.ctrAssumeSteady, { min: sum(law.fee.selfMin) })}</li>
            <li>
              {says(COPY.ctrAssumeExpenses, {
                rate: number(100 * law.fee.expensesRate, 0, $lang),
              })}
            </li>
            <li>{says(COPY.ctrAssumeSpan)}</li>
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

  <nav class="onward" aria-label={says(COPY.tbkOnwardK)}>
    <a href={langHref("/salary/", $lang)}>{says(COPY.ctrToSalary)} →</a>
  </nav>
</main>

<SiteFooter page="contracts" />

<!-- An act by its Bulgarian name in both languages: it is what the link opens. -->
{#snippet cite(c)}
  {@const title = c.gazette_issue
    ? t(COPY.salCiteDv, $lang, {
        issue: integer(c.gazette_issue, $lang),
        year: yearText(c.gazette_date.slice(0, 4)),
      })
    : undefined}
  {#if httpUrl(c.source_url)}
    <a class="cite" lang="bg" href={httpUrl(c.source_url)} {title} rel="noopener">
      {c.provision} ↗
    </a>
  {:else}
    <span class="cite" lang="bg" {title}>{c.provision}</span>
  {/if}
{/snippet}

<style>
  .contracts {
    padding-bottom: 64px;
    /* The skip link's target, held clear of the stuck masthead. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h1 {
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.12;
    letter-spacing: -0.018em;
    margin: 20px 0 4px;
  }
  .lede {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    max-width: var(--measure);
    margin: 0 0 18px;
  }
  .ask {
    max-width: 30rem;
  }
  /* What the box and its two lines come to, so the served example does not
     move when they arrive. */
  .hold {
    min-height: 9.5rem;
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
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 2px 20px;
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
  .when {
    margin: 0;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--real-ink);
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
  .three strong {
    font-size: var(--fs-figure);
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
  /* Three columns once each holds its longest line, and their rows level. The
     promise is back beside the box: only a phone needs its room for the answer. */
  @media screen and (min-width: 56em) {
    .tool {
      display: flex;
      flex-direction: column;
    }
    .tool > :is(.ask, .promise) {
      order: -1;
    }
    .promise :global(.keeps) {
      margin-bottom: 4px;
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
  .fold > summary {
    display: flex;
    align-items: center;
    min-height: 44px;
    font-size: var(--fs-meta);
    color: var(--real-ink);
    cursor: pointer;
  }
  .fold > summary:hover {
    color: var(--ink);
  }
  /* The caret a flex summary loses. */
  .fold > summary::before {
    content: "›";
    width: 1rem;
    font-size: var(--fs-h3);
    line-height: 1;
  }
  .fold[open] > summary::before {
    transform: rotate(90deg) translate(1px, 4px);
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
  .onward {
    margin-top: 32px;
  }
  .onward a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--real-ink);
  }
</style>
