<script>
  /**
   * `/za-decata/`: what a working parent gets back for their children, by when,
   * and how it is claimed.
   *
   * TWO TAPS AND NO TYPING. How many children, and whether one has a
   * disability, settle the answer for anybody on a full-time pay all year, so
   * the pay is asked for under a fold and only of those it changes anything
   * for. The sums are the act's, so the page is served with them; what a reader
   * adds about their pay is computed in their tab, and kept on the device only
   * by the tick under it (`stores.js#keepPay`).
   *
   * Which year's relief it is, and which road to it is open on the reader's
   * day, are `view/taxback.js`'s. The year before, while its return can still
   * be filed, is one line with no amount (`docs/math.md` §"The child tax
   * relief").
   */
  import {
    keepPay,
    keptPay,
    lang,
    offerToLanguageSwitch,
    rememberInputs,
    takeCarriedFor,
    whenInputsChange,
  } from "./lib/stores.js";
  import Keep from "./lib/Keep.svelte";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import Send from "./lib/Send.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import RememberInputs from "./components/RememberInputs.svelte";
  import Unloaded from "./components/Unloaded.svelte";
  import { COPY, t } from "./lib/content.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { taxbackSent, taxbackSheet } from "./lib/sheets/taxback.js";
  import { typing } from "./lib/typing.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { convertPay } from "./lib/view/payroll.js";
  import {
    reliefActs,
    reliefAnswer,
    reliefRoads,
    reliefShown,
    reliefTable,
    spendingAnswer,
  } from "./lib/view/taxback.js";
  import {
    amountText,
    dateLong,
    dateShort,
    euro,
    httpUrl,
    integer,
    moneyExact,
    parseAmount,
    provisionText,
    rateText,
    yearText,
  } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  const data = $state(payloads ?? {});
  // Which payload is late and which day it is are the reader's clock to say.
  const notice = $derived(
    dataNotice({ age: dataAge(data, payloadsFor("taxback")), ready: !prerender })
  );
  const today = prerender ? "" : sofiaDay(Date.now());

  let children = $state(1);
  let disability = $state(false);
  let basis = $state("net");
  let typed = $state("");
  let months = $state(12);
  let exact = $state(false);

  // What the other language's page held a moment ago.
  const CARRIED = {
    children: (x) => [1, 2, 3].includes(x),
    disability: (x) => typeof x === "boolean",
    basis: (x) => x === "net" || x === "gross",
    typed: (x) => typeof x === "string" && x.length <= 40,
    months: (x) => Number.isInteger(x) && x >= 1 && x <= 12,
  };
  const carried = prerender ? null : takeCarriedFor("taxback", CARRIED);
  function reopen(held) {
    ({ children, disability, basis, typed, months } = held);
    exact = Boolean(typed.trim());
  }
  if (carried) reopen(carried);

  /** The pay this device was asked to keep, on the side it was typed on. */
  function recall(kept) {
    if (!kept) return;
    basis = kept.basis;
    typed = amountText(kept.amounts[0], $lang);
    exact = true;
  }
  if (!prerender && !carried) recall(keptPay());
  $effect(() => whenInputsChange((saved) => recall(keptPay(saved))));
  const keep = () => keepPay(pay, (others) => convertPay(others, data.payroll ?? null));
  /** Here the switch says what the typed sum is, so it says it of the kept one too. */
  function setBasis(to) {
    basis = to;
    if (typed) keep();
  }

  const held = $derived(
    children !== 1 || disability || typed.trim()
      ? { children, disability, basis, typed, months }
      : null
  );
  $effect(() => offerToLanguageSwitch(() => held, "taxback"));

  const rules = $derived(data.taxRules ?? null);
  const family = $derived({ children, disability });
  const pay = $derived({ basis, amount: parseAmount(typed), months });
  const shown = $derived(reliefShown(rules, today));
  const now = $derived(
    shown && reliefAnswer({ year: shown.year, rules, payroll: data.payroll ?? null, family, pay })
  );
  const roads = $derived(shown && reliefRoads(shown.year, today));
  const spending = $derived(shown && spendingAnswer({ year: shown.year, rules, family }));
  const table = $derived(shown ? reliefTable(shown.year, rules.child_relief.income_tax_rate) : []);
  /** Cents down a whole column once one sum of it has them. */
  const yearDigits = $derived(table.every((row) => Number.isInteger(row.back)) ? 0 : 2);

  const says = (copy, args = {}) => t(copy, $lang, args);
  /** Whole euro where the figure is one, cents where it is not. */
  const sum = (x) => moneyExact(x, $lang);
  /** «от 10 януари до 30 април 2027 г.»: the year once, when it is one year. */
  const span = (from, until) =>
    says(COPY.tbkSpan, {
      from:
        from.slice(0, 4) === until.slice(0, 4)
          ? dateLong(from, $lang).replace(/\s\d{4}.*$/, "")
          : dateLong(from, $lang),
      until: dateLong(until, $lang),
    });

  const lead = $derived(now?.limited ? COPY.tbkAbout : now?.told ? COPY.tbkGets : COPY.tbkUpTo);
  const why = $derived.by(() => {
    if (!now) return "";
    if (!now.told) return says(COPY.tbkFullFrom, { net: euro(now.fullFrom, $lang) });
    if (!now.limited) return says(COPY.tbkFullTold, { tax: euro(now.tax, $lang) });
    if (!(now.back > 0)) return says(COPY.tbkNone, { most: sum(now.most) });
    // Under a euro there is nothing to send another parent to the tax office for.
    const left = now.left < 1 ? "" : ` ${says(COPY.tbkLeft, { left: sum(now.left) })}`;
    return says(COPY.tbkLimited) + left;
  });
  /** The year before the one shown, for as long as it can still be claimed. */
  const last = $derived.by(() => {
    if (!shown?.last) return "";
    const { year, lower } = shown.last;
    const { employer, filing } = reliefRoads(year, today);
    const days = span(filing.from, filing.until);
    const less = lower ? COPY.tbkLastLess : COPY.tbkLastSame;
    const how =
      employer.state === "closed"
        ? says(COPY.tbkLastFiling, { span: days })
        : says(COPY.tbkLastBoth, { until: dateLong(employer.until, $lang), span: days });
    return `${says(less, { year: yearText(year.income_year) })} ${how}`;
  });

  const KIDS = [
    { n: 1, shown: "1", unit: COPY.tbkKid1 },
    { n: 2, shown: "2", unit: COPY.tbkKid2 },
    { n: 3, shown: "3", unit: COPY.tbkKid3 },
  ];
  const ROW = {
    c1: COPY.tbkRow1,
    c2: COPY.tbkRow2,
    c3: COPY.tbkRow3,
    disability: COPY.tbkRowDis,
  };
  const acts = $derived(reliefActs(rules, shown));
  const RULES = [
    ["limit", COPY.tbkRuleLimit],
    ["apart", COPY.tbkRuleApart],
    ["ages", COPY.tbkRuleAges],
    ["debts", COPY.tbkRuleDebts],
  ];
  const TO_DO = [COPY.tbkSpendPaper, COPY.tbkSpendMixed, COPY.tbkSpendClaim, COPY.tbkSpendNot];
</script>

<svelte:head>
  {#if shown}
    <title>{says(COPY.tbkTitle, { year: yearText(shown.year.income_year) })}</title>
  {/if}
</svelte:head>

<SiteHeader page="/za-decata/" tagline={COPY.tbkTagline} />

<main id="main" class="taxback wrap">
  <h1 id="tbk-h">{says(COPY.tbkH)}</h1>
  <p class="lede">{says(COPY.tbkLede)}</p>

  <DataLate {notice} inset />

  <section class="ask-grid" aria-labelledby="tbk-h">
    <div class="m-card ask" use:typing>
      <fieldset>
        <legend>{says(COPY.tbkKidsK)}</legend>
        {#if shown}
          <p class="hint">{says(COPY.tbkKidsHint, { year: yearText(shown.year.income_year) })}</p>
        {/if}
        <div class="kids">
          {#each KIDS as k (k.n)}
            <button
              type="button"
              class="chip kid"
              disabled={prerender}
              data-prints={children === k.n || undefined}
              aria-pressed={children === k.n}
              onclick={() => (children = k.n)}
            >
              <b>{k.shown}</b>
              <span>{says(k.unit)}</span>
            </button>
          {/each}
        </div>
      </fieldset>
      <fieldset class="yesno">
        <legend>{says(COPY.tbkDisK)}</legend>
        <div class="seg">
          <button
            type="button"
            class="segbtn"
            disabled={prerender}
            aria-pressed={!disability}
            onclick={() => (disability = false)}
          >
            {says(COPY.tbkNo)}
          </button>
          <button
            type="button"
            class="segbtn"
            disabled={prerender}
            aria-pressed={disability}
            onclick={() => (disability = true)}
          >
            {says(COPY.tbkYes)}
          </button>
        </div>
      </fieldset>
      <!-- What it asks for is worked with the payroll law, so not without it.
           Served as its place alone, since nothing in it works before the page. -->
      {#if now && data.payroll}
        <details class="own" class:served={prerender} inert={prerender} bind:open={exact}>
          <summary class="disclose">
            <span class="dc-caret" aria-hidden="true">›</span>
            {says(COPY.tbkExactK)}
          </summary>
          {#if !prerender}
            <div class="field">
              <div class="top">
                <label for="tbkPay">{says(COPY.tbkPay)}</label>
                <div class="seg" role="group" aria-label={says(COPY.basisGroup)}>
                  <button
                    type="button"
                    class="segbtn"
                    aria-pressed={basis === "net"}
                    onclick={() => setBasis("net")}
                  >
                    {says(COPY.salBasisNet)}
                  </button>
                  <button
                    type="button"
                    class="segbtn"
                    aria-pressed={basis === "gross"}
                    onclick={() => setBasis("gross")}
                  >
                    {says(COPY.basisGross)}
                  </button>
                </div>
              </div>
              <span class="unit" data-u="€">
                <input
                  id="tbkPay"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  value={typed}
                  oninput={(e) => {
                    typed = e.currentTarget.value;
                    keep();
                  }}
                  aria-invalid={amountNote(typed) ? "true" : undefined}
                  aria-describedby={amountNote(typed) ? "tbkPay-note" : undefined}
                />
              </span>
              <FieldNote id="tbkPay-note" copy={amountNote(typed)} />
            </div>
            <div class="field">
              <label for="tbkMonths">
                {says(COPY.tbkMonths, { year: yearText(now.year) })}
              </label>
              <select id="tbkMonths" bind:value={months}>
                {#each Array.from({ length: 12 }, (_, i) => 12 - i) as m (m)}
                  <option value={m}>{m}</option>
                {/each}
              </select>
            </div>
          {/if}
        </details>
      {/if}
      {#if prerender}
        <Unloaded />
        <noscript><p class="nojs">{says(COPY.noScript)}</p></noscript>
      {/if}
    </div>

    {#if now}
      <div class="m-card answer">
        <div class="result">
          <p class="figure" aria-live="polite" aria-atomic="true">
            <span class="k">{says(lead, { year: yearText(now.year) })}</span>
            <strong data-answer>{sum(now.back)}</strong>
            {#if now.back > 0 && roads.monthly.state !== "closed"}
              <span class="k" data-month>
                {says(now.told ? COPY.tbkMonthGets : COPY.tbkMonthUpTo, { month: sum(now.month) })}
              </span>
            {/if}
          </p>
          <div class="hand">
            <Send
              mine={!!held}
              sent={(l) => taxbackSent(rules, today, l)}
              note={COPY.tbkSendNote}
              served={prerender}
            />
            <Keep
              page="taxback"
              day={today}
              figures={held}
              fields={CARRIED}
              health={disability}
              served={prerender}
              sheet={(l) => taxbackSheet({ now, year: shown.year, family, pay }, l)}
              {reopen}
            />
          </div>
          <PayrollNote note={{ ahead: shown.ahead }} />
          <p class="why">{why}</p>
          {#if disability && children > 1}<p class="why">{says(COPY.tbkDisMore)}</p>{/if}
          {#if last}<p class="why last">{last}</p>{/if}
        </div>
      </div>
    {/if}

    {#if exact && !prerender}
      <div class="m-card more">
        {#if typed || $rememberInputs}<RememberInputs onkeep={keep} />{/if}
        <PrivacyLine />
      </div>
    {/if}
  </section>

  {#if now}
    <section aria-labelledby="tbk-how">
      <h2 id="tbk-how">{says(COPY.tbkHowK)}</h2>
      <ol class="roads" class:late={roads.employer.state === "closed"}>
        <!-- A year that is over has no more pays to take its relief with. -->
        {#if roads.monthly.state !== "closed"}
          <li class="m-card road monthly" data-state={roads.monthly.state}>
            <p class="when">
              {says(COPY.tbkMonthlyWhen, { year: yearText(now.year) })}
              {#if roads.monthly.state === "open"}{@render open()}{/if}
            </p>
            <h3>{says(COPY.tbkMonthlyK)}</h3>
            <ul>
              <li>{says(COPY.tbkMonthly1)}</li>
              <li>{says(COPY.tbkMonthly2, { month: sum(now.month) })}</li>
            </ul>
            <p class="src">{@render cite(shown.year.source, "paper")}</p>
          </li>
        {/if}
        <li class="m-card road employer" data-state={roads.employer.state}>
          <p class="when">
            {#if roads.employer.state === "open"}
              {says(COPY.tbkBy, { until: dateLong(roads.employer.until, $lang) })}
              {@render open()}
            {:else}
              {span(roads.employer.from, roads.employer.until)}
            {/if}
          </p>
          <h3>{says(COPY.tbkEmployerK)}</h3>
          {#if roads.employer.state === "closed"}
            <p>
              {says(COPY.tbkClosed, { until: dateLong(roads.employer.until, $lang) })}
              {#if roads.employer.paying}
                {says(COPY.tbkPaying, { paidBy: dateLong(roads.employer.paidBy, $lang) })}
              {/if}
            </p>
          {:else}
            <ul>
              <li>{says(disability ? COPY.tbkEmployer1Dis : COPY.tbkEmployer1)}</li>
              <li>{says(COPY.tbkEmployer2)}</li>
              <li>
                {says(COPY.tbkEmployer3, { paidBy: dateLong(roads.employer.paidBy, $lang) })}
              </li>
            </ul>
            <p class="note">
              {says(COPY.tbkEmployerWho, { until: dateLong(roads.employer.until, $lang) })}
            </p>
          {/if}
          <p class="src">
            {@render cite(rules.child_relief.rules.employer)} ·
            {@render cite(rules.child_relief.rules.employer_pays)}
          </p>
        </li>
        <li class="m-card road filing" data-state={roads.filing.state}>
          <p class="when">
            {span(roads.filing.from, roads.filing.until)}
            {#if roads.filing.state === "open"}{@render open()}{/if}
          </p>
          <h3>{says(COPY.tbkFilingK)}</h3>
          <ul>
            <li>{says(COPY.tbkFiling1, { year: yearText(now.year) })}</li>
            {#if roads.employer.state !== "closed"}
              <li>{says(COPY.tbkFiling2)}</li>
            {/if}
          </ul>
          <p class="src">{@render cite(rules.child_relief.rules.return)}</p>
        </li>
      </ol>

      <details>
        <summary class="disclose">
          <span class="dc-caret" aria-hidden="true">›</span>
          {says(COPY.tbkRulesK)}
        </summary>
        <ul class="rules">
          {#each RULES as [key, copy] (key)}
            <li>
              {says(copy)} <span class="src">{@render cite(rules.child_relief.rules[key])}</span>
            </li>
          {/each}
          <li>
            {says(COPY.tbkRuleMonthly)}
            <span class="src">{@render cite(shown.year.source, "paper")}</span>
          </li>
        </ul>
      </details>
    </section>

    <div class="pair">
      <section aria-labelledby="tbk-table">
        <h2 id="tbk-table">{says(COPY.tbkTableK, { year: yearText(now.year) })}</h2>
        <div
          class="scroll"
          role="region"
          tabindex="0"
          aria-label={says(COPY.salTableOf, {
            what: says(COPY.tbkTableK, { year: yearText(now.year) }),
          })}
          use:scrollCue
        >
          <table class="fig-table">
            <thead>
              <tr>
                <td></td>
                <th scope="col" class="num">{says(COPY.tbkColMonth)}</th>
                <th scope="col" class="num">{says(COPY.tbkColYear)}</th>
              </tr>
            </thead>
            <tbody>
              {#each table as row (row.key)}
                <tr
                  class:mark={!prerender &&
                    (row.key === `c${children}` || (row.key === "disability" && disability))}
                >
                  <th scope="row">{says(ROW[row.key])}</th>
                  <td class="num">{euro(row.month, $lang, 2)}</td>
                  <td class="num">{euro(row.back, $lang, yearDigits)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <details>
          <summary class="disclose">
            <span class="dc-caret" aria-hidden="true">›</span>
            {says(COPY.tbkWorkK)}
          </summary>
          <p>
            {says(COPY.tbkWork1, {
              rate: rateText(rules.child_relief.income_tax_rate, $lang),
              year: yearText(now.year),
              off: sum(now.relief),
              back: sum(now.most),
            })}
          </p>
          <p>{says(COPY.tbkWork2)}</p>
          <p>{says(COPY.tbkActs)}:</p>
          <ul class="rules">
            {#each acts as c (c.provision)}<li class="src">{@render cite(c, "both")}</li>{/each}
          </ul>
        </details>
      </section>

      {#if spending}
        <section data-spending aria-labelledby="tbk-spend">
          <h2 id="tbk-spend">
            {says(COPY.tbkSpendK, {
              rate: rateText(spending.taxRate, $lang),
              sum: sum(spending.most),
            })}
          </h2>
          <p>
            {says(COPY.tbkSpendWhat, {
              year: yearText(now.year),
              spent: sum(spending.bill.spent),
              back: sum(spending.bill.back),
              off: sum(spending.relief),
            })}
          </p>
          <p>{says(COPY.tbkSpendKinds)}</p>
          <ul class="rules">
            {#each TO_DO as copy (copy)}<li>{says(copy)}</li>{/each}
            <li>
              {says(COPY.tbkSpendLimit, {
                both: sum(spending.both),
                net: euro(spending.bothFrom, $lang),
              })}
            </li>
          </ul>
          <p class="src">{@render cite(spending.source)}</p>
        </section>
      {/if}
    </div>
  {/if}

  <NextQuestions from="taxback" />
</main>

<SiteFooter page="taxback" />

{#snippet open()}<span class="now">{says(COPY.tbkOpen)}</span>{/snippet}

<!-- `paper` where the sum is in an article of the act that the payload does not name. -->
{#snippet cite(c, show = "act")}
  <!-- «г.» stays with its year at the end of a line. -->
  {@const act = provisionText(c.provision, $lang).replaceAll(" г.", "\u00a0г.")}
  {@const paper = says(COPY.salCiteDv, {
    issue: integer(c.gazette_issue, $lang),
    year: yearText(c.gazette_date.slice(0, 4)),
  })}
  {@const said = { act, paper, both: `${act} · ${paper}` }[show]}
  {@const title = `${paper}, ${dateShort(c.gazette_date, $lang)}`}
  {#if httpUrl(c.source_url)}
    <a href={httpUrl(c.source_url)} {title} rel="noopener">{said}</a>
  {:else}
    <span {title}>{said}</span>
  {/if}
{/snippet}

<style>
  section {
    margin-top: 40px;
  }
  .ask-grid {
    margin-top: 0;
  }
  p:where(:not(.src, .figure)) {
    max-width: var(--measure);
    margin: 0 0 12px;
    line-height: 1.5;
  }
  .note {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .nojs {
    margin: 14px 0 0;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  fieldset + fieldset {
    margin-top: 12px;
  }
  legend {
    padding: 0;
    margin-bottom: 8px;
    font-size: var(--fs-lead);
    font-weight: 600;
    line-height: 1.35;
  }
  .hint {
    margin: -4px 0 8px;
  }
  .yesno {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
  }
  /* Only a floated legend is laid out as one of the row. The floor in `rem` is
     what sends the answers under it at 200% text. */
  .yesno legend {
    float: left;
    flex: 1 1 7rem;
    margin: 0;
  }
  .yesno .seg {
    flex: none;
  }
  /* Its card opens on the figure, so the card's own edge is the rule over it. */
  .result:first-child > .figure:first-child {
    border-top: 0;
    padding-top: 0;
  }
  .kids {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .kid {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-height: 68px;
    padding: 8px 4px;
  }
  .kid b {
    font-size: var(--fs-figure);
    font-weight: 700;
    line-height: 1;
  }
  .kid span {
    line-height: 1.2;
    text-align: center;
  }
  /* The figure ends one sentence and starts the next. */
  .figure {
    margin: 0;
  }
  .result .why {
    margin: 10px 0 0;
  }
  .last {
    color: var(--ink-2);
  }
  .roads {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: 12px;
    list-style: none;
    padding: 0;
    margin: 0 0 16px;
  }
  /* The road that is still open comes first once the other has closed. */
  .roads.late .employer {
    order: 1;
  }
  .road {
    display: flex;
    flex-direction: column;
    padding: 16px 20px;
  }
  .road[data-state="open"] {
    border-color: var(--real);
  }
  .road ul {
    margin: 0 0 10px;
    padding-left: 1.1rem;
    line-height: 1.45;
  }
  .taxback ul {
    list-style: disc;
  }
  .taxback ul li::marker {
    color: var(--muted);
  }
  .road li + li {
    margin-top: 6px;
  }
  .road .src {
    margin: auto 0 0;
  }
  .road h3 {
    margin: 2px 0 8px;
  }
  .when {
    margin: 0;
    font-weight: 600;
    color: var(--real-ink);
  }
  .now {
    display: inline-block;
    margin-left: 6px;
    padding: 1px 8px;
    font-size: var(--fs-fine);
    color: var(--paper);
    background: var(--real-ink);
    border-radius: var(--radius);
  }
  details {
    max-width: var(--measure);
  }
  .scroll + details {
    margin-top: 12px;
  }
  details[open] > summary {
    margin-bottom: 12px;
  }
  .own {
    margin-top: 14px;
  }
  .own.served {
    visibility: hidden;
  }
  @media (scripting: none) {
    .own.served {
      display: none;
    }
  }
  .own .field + .field {
    margin-top: 14px;
  }
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }
  .top label {
    margin: 0;
  }
  .rules {
    margin: 0 0 12px;
    padding-left: 1.1rem;
    line-height: 1.5;
  }
  .rules li + li {
    margin-top: 8px;
  }
  .scroll {
    max-width: 40rem;
    overflow-x: auto;
  }
</style>
