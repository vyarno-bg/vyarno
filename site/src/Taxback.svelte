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
  import { onMount } from "svelte";
  import {
    keepPay,
    keptPay,
    lang,
    offerToLanguageSwitch,
    rememberInputs,
    takeCarriedFor,
    whenInputsChange,
  } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import RememberInputs from "./components/RememberInputs.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { convertPay } from "./lib/view/payroll.js";
  import {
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
    if (!payloads) data = await loadAll("taxback");
    notice = dataNotice({ age: dataAge(data, payloadsFor("taxback")), ready: true });
  });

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
  if (carried) {
    children = carried.children;
    disability = carried.disability;
    basis = carried.basis;
    typed = carried.typed;
    months = carried.months;
    exact = Boolean(carried.typed.trim());
  }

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

  $effect(() =>
    offerToLanguageSwitch(
      () =>
        children !== 1 || disability || typed.trim()
          ? { children, disability, basis, typed, months }
          : null,
      "taxback"
    )
  );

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
  const taxPct = $derived(100 * (rules?.child_relief.income_tax_rate ?? 0));

  const says = (copy, args = {}) => t(copy, $lang, args);
  /** Whole euro where the figure is one, cents where it is not. */
  const sum = (x) => euro(x, $lang, Number.isInteger(x) ? 0 : 2);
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
  const acts = $derived(
    shown
      ? [
          shown.year.source,
          ...Object.values(shown.year.spending?.rules ?? {}),
          ...Object.values(rules.child_relief.rules),
          ...(shown.last ? [shown.last.year.source] : []),
        ]
      : []
  );
  const RULES = [
    ["limit", COPY.tbkRuleLimit],
    ["apart", COPY.tbkRuleApart],
    ["ages", COPY.tbkRuleAges],
    ["debts", COPY.tbkRuleDebts],
  ];
  const TO_DO = [COPY.tbkSpendPaper, COPY.tbkSpendMixed, COPY.tbkSpendClaim, COPY.tbkSpendNot];
</script>

<svelte:head>
  <title>{says(COPY.tbkTitle)}</title>
</svelte:head>

<SiteHeader page="/za-decata/" tagline={COPY.tbkTagline} />

<main id="main" class="taxback wrap">
  <h1 id="tbk-h">{says(COPY.tbkH)}</h1>
  <p class="lede">{says(COPY.tbkLede)}</p>

  <DataLate {notice} inset />

  <section class="desk ask" aria-labelledby="tbk-h">
    <div class="say" class:hold={prerender}>
      {#if prerender}
        <noscript><p class="note">{says(COPY.noScript)}</p></noscript>
      {:else}
        <fieldset>
          <legend>{says(COPY.tbkKidsK)}</legend>
          {#if shown}
            <p class="hint">{says(COPY.tbkKidsHint, { year: yearText(shown.year.income_year) })}</p>
          {/if}
          <div class="kids">
            {#each KIDS as k (k.n)}
              <button
                type="button"
                class="kid"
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
        <fieldset>
          <legend>{says(COPY.tbkDisK)}</legend>
          <div class="seg">
            <button
              type="button"
              class="segbtn"
              aria-pressed={!disability}
              onclick={() => (disability = false)}
            >
              {says(COPY.tbkNo)}
            </button>
            <button
              type="button"
              class="segbtn"
              aria-pressed={disability}
              onclick={() => (disability = true)}
            >
              {says(COPY.tbkYes)}
            </button>
          </div>
        </fieldset>
      {/if}
    </div>

    <div class="show">
      {#if now}
        <div class="result">
          <p class="lead" aria-live="polite">
            <span>{says(lead, { year: yearText(now.year) })}</span>
            <strong data-answer>{sum(now.back)}</strong>
            {#if now.back > 0 && roads.monthly.state !== "closed"}
              <span data-month>
                {says(now.told ? COPY.tbkMonthGets : COPY.tbkMonthUpTo, { month: sum(now.month) })}
              </span>
            {/if}
          </p>
          <PayrollNote note={{ ahead: shown.ahead }} />
          <p class="why">{why}</p>
          {#if disability && children > 1}<p class="why">{says(COPY.tbkDisMore)}</p>{/if}
          {#if last}<p class="why last">{last}</p>{/if}
        </div>
      {/if}
    </div>

    {#if !prerender}
      <div class="more">
        <details class="fold" bind:open={exact}>
          <summary class="disclose">
            {says(COPY.tbkExactK)}<span class="dc-caret" aria-hidden="true">›</span>
          </summary>
          <PrivacyLine />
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
            {#if typed || $rememberInputs}<RememberInputs onkeep={keep} />{/if}
          </div>
          <div class="field">
            <label for="tbkMonths">
              {says(COPY.tbkMonths, { year: yearText(now?.year) })}
            </label>
            <select id="tbkMonths" bind:value={months}>
              {#each Array.from({ length: 12 }, (_, i) => 12 - i) as m (m)}
                <option value={m}>{m}</option>
              {/each}
            </select>
          </div>
        </details>
      </div>
    {/if}
  </section>

  {#if now}
    <section aria-labelledby="tbk-how">
      <h2 id="tbk-how">{says(COPY.tbkHowK)}</h2>
      <ol class="roads" class:late={roads.employer.state === "closed"}>
        <!-- A year that is over has no more pays to take its relief with. -->
        {#if roads.monthly.state !== "closed"}
          <li class="road monthly" data-state={roads.monthly.state}>
            <p class="when">
              {says(COPY.tbkMonthlyWhen, { year: yearText(now.year) })}
              {#if roads.monthly.state === "open"}{@render open()}{/if}
            </p>
            <h3>{says(COPY.tbkMonthlyK)}</h3>
            <ul>
              <li>{says(COPY.tbkMonthly1)}</li>
              <li>{says(COPY.tbkMonthly2, { month: sum(now.month) })}</li>
            </ul>
            <p class="cites">{@render cite(shown.year.source, "paper")}</p>
          </li>
        {/if}
        <li class="road employer" data-state={roads.employer.state}>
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
          <p class="cites">
            {@render cite(rules.child_relief.rules.employer)}
            {@render cite(rules.child_relief.rules.employer_pays)}
          </p>
        </li>
        <li class="road filing" data-state={roads.filing.state}>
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
          <p class="cites">{@render cite(rules.child_relief.rules.return)}</p>
        </li>
      </ol>

      <details class="fold">
        <summary class="disclose">
          {says(COPY.tbkRulesK)}<span class="dc-caret" aria-hidden="true">›</span>
        </summary>
        <ul class="rules">
          {#each RULES as [key, copy] (key)}
            <li>{says(copy)} {@render cite(rules.child_relief.rules[key])}</li>
          {/each}
          <li>{says(COPY.tbkRuleMonthly)} {@render cite(shown.year.source, "paper")}</li>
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
          <table class="fig-table sums">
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
                  class:mine={!prerender &&
                    (row.key === `c${children}` || (row.key === "disability" && disability))}
                >
                  <th scope="row">{says(ROW[row.key])}</th>
                  <td class="num">{euro(row.month, $lang, 2)}</td>
                  <td class="num">{euro(row.back, $lang)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <details class="fold">
          <summary class="disclose">
            {says(COPY.tbkWorkK)}<span class="dc-caret" aria-hidden="true">›</span>
          </summary>
          <p>
            {says(COPY.tbkWork1, {
              rate: number(taxPct, 0, $lang),
              year: yearText(now.year),
              off: sum(now.relief),
              back: sum(now.most),
            })}
          </p>
          <p>{says(COPY.tbkWork2)}</p>
          <p>{says(COPY.tbkActs)}:</p>
          <ul class="rules">
            {#each acts as c (c.provision)}<li>{@render cite(c, "both")}</li>{/each}
          </ul>
        </details>
      </section>

      {#if spending}
        <section data-spending aria-labelledby="tbk-spend">
          <h2 id="tbk-spend">
            {says(COPY.tbkSpendK, {
              rate: number(100 * spending.taxRate, 0, $lang),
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
          <p class="cites">{@render cite(spending.source)}</p>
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
    <a class="cite" href={httpUrl(c.source_url)} {title} rel="noopener">{said} ↗</a>
  {:else}
    <span class="cite" {title}>{said}</span>
  {/if}
{/snippet}

<style>
  .taxback {
    padding-bottom: 64px;
    /* The skip link's target, held clear of the stuck masthead. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  section {
    margin-top: 48px;
  }
  .ask {
    margin-top: 0;
  }
  h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    letter-spacing: -0.012em;
    margin: 0 0 12px;
  }
  h3 {
    font-size: var(--fs-h3);
    line-height: 1.25;
    margin: 2px 0 8px;
  }
  p {
    max-width: var(--measure);
    margin: 0 0 12px;
    line-height: 1.5;
  }
  .note {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* What the two questions come to, so the served answer does not move when
     they arrive. */
  .hold {
    min-height: 12.3rem;
    margin-bottom: 20px;
  }
  @media screen and (min-width: 64em) {
    .hold {
      min-height: 12.9rem;
    }
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0 0 20px;
    min-width: 0;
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
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .kids {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    max-width: 26rem;
  }
  .kid {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: 72px;
    padding: 8px 4px;
    font: inherit;
    color: var(--ink);
    background: var(--paper-2);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .kid b {
    font-family: var(--serif);
    font-size: var(--fs-figure);
    line-height: 1;
  }
  .kid span {
    font-size: var(--fs-small);
    line-height: 1.2;
    text-align: center;
  }
  /* `screen`: paper drops the ground and would keep the pale words on it. */
  @media screen {
    .kid[aria-pressed="true"] {
      color: var(--paper);
      background: var(--ink);
      border-color: var(--ink);
    }
  }
  .result {
    border-top: 2px solid var(--ink);
    padding-top: 12px;
  }
  .lead {
    margin: 0;
    font-size: var(--fs-h3);
    line-height: 1.3;
  }
  .lead > span {
    display: block;
  }
  .lead strong {
    display: block;
    /* Held to a phone's width at 200% text. */
    font-size: min(var(--fs-hero), 14vw);
    line-height: 1.1;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
  }
  .why {
    margin: 10px 0 0;
    text-wrap: pretty;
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
    padding: 14px 16px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--paper-2);
  }
  .road[data-state="open"] {
    border-color: var(--ink);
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
  .road .cites {
    margin: auto 0 0;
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
    border-radius: 999px;
  }
  .cites {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
    font-size: var(--fs-fine);
  }
  .cite {
    color: var(--muted);
  }
  a.cite:hover {
    color: var(--ink);
  }
  .fold {
    max-width: var(--measure);
    margin: 0 0 12px;
  }
  .more,
  .scroll + .fold {
    margin-top: 12px;
  }
  .fold .field {
    margin-bottom: 14px;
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
  .rules .cite {
    font-size: var(--fs-fine);
  }
  .scroll {
    max-width: 40rem;
    overflow-x: auto;
  }
  .sums tbody th {
    font-weight: 400;
    text-align: left;
  }
  .sums .mine th,
  .sums .mine td {
    font-weight: 700;
    background: var(--paper-2);
  }
  /* A finger's width between the act links, which are one line each. */
  @media (pointer: coarse) {
    .cites a {
      min-height: 24px;
      padding: 0;
    }
  }
</style>
