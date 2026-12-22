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
   * day, are `view/taxback.js`'s. The next year's sums stand under it with the
   * day they start (`docs/math.md` §"The child tax relief").
   */
  import { onMount } from "svelte";
  import {
    keepPay,
    keptPay,
    lang,
    langHref,
    offerToLanguageSwitch,
    rememberInputs,
    takeCarriedFor,
    whenInputsChange,
  } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote from "./components/FieldNote.svelte";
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
    reliefTable,
    reliefYears,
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
  const years = $derived(reliefYears(rules, today));
  const ask = (year, about = pay) =>
    reliefAnswer({ year, rules, payroll: data.payroll ?? null, family, pay: about });
  const now = $derived(years.length ? ask(years[0]) : null);
  // Next year's pay is not the one typed for this year, so its sum is the act's.
  const next = $derived(years[1] ? ask(years[1], null) : null);
  const spending = $derived(spendingAnswer({ rules, today, family }));
  const roads = $derived(years.length ? reliefRoads(years[0], today) : null);
  const tables = $derived(
    years.map((y) => ({
      year: y.income_year,
      rows: reliefTable(y, rules.child_relief.income_tax_rate),
    }))
  );
  const taxPct = $derived(100 * (rules?.child_relief.income_tax_rate ?? 0));
  const firstDay = (year) => `${year}-01-01`;
  const starts = $derived(next && !(today >= firstDay(next.year)) ? firstDay(next.year) : null);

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
    return now.back > 0
      ? says(COPY.tbkLimited, { left: euro(now.left, $lang) })
      : says(COPY.tbkNone, { most: sum(now.most) });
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
          <div class="kids">
            {#each KIDS as k (k.n)}
              <button
                type="button"
                class="kid"
                data-prints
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
        <details class="fold" bind:open={exact}>
          <summary>{says(COPY.tbkExactK)}</summary>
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
                aria-invalid={unreadable(typed, parseAmount) ? "true" : undefined}
                aria-describedby={unreadable(typed, parseAmount) ? "tbkPay-note" : undefined}
              />
            </span>
            <FieldNote
              id="tbkPay-note"
              copy={unreadable(typed, parseAmount) ? COPY.fieldNotNumber : null}
            />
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
      {/if}
    </div>

    <div class="show">
      {#if now}
        <div class="result">
          <p class="lead" aria-live="polite">
            <span>{says(lead, { year: yearText(now.year) })}</span>
            <strong data-answer>{now.limited ? euro(now.back, $lang) : sum(now.back)}</strong>
          </p>
          <p class="why">{why}</p>
        </div>

        <h2 id="tbk-how">{says(COPY.tbkHowK)}</h2>
        <ol class="roads" class:late={roads.employer.state === "closed"}>
          <li class="road employer" data-state={roads.employer.state}>
            <p class="when">
              {#if roads.employer.state === "open"}
                {says(COPY.tbkBy, { until: dateLong(roads.employer.until, $lang) })}
                <span class="now">{says(COPY.tbkOpen)}</span>
              {:else}
                {span(roads.employer.from, roads.employer.until)}
              {/if}
            </p>
            <h3>{says(COPY.tbkEmployerK)}</h3>
            {#if roads.employer.state === "closed"}
              <p>{says(COPY.tbkClosed, { until: dateLong(roads.employer.until, $lang) })}</p>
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
              {#if roads.filing.state === "open"}<span class="now">{says(COPY.tbkOpen)}</span>{/if}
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
          <summary>{says(COPY.tbkRulesK)}</summary>
          <ul class="rules">
            {#each RULES as [key, copy] (key)}
              <li>{says(copy)} {@render cite(rules.child_relief.rules[key])}</li>
            {/each}
            <li>{says(COPY.tbkRuleMonthly)} {@render cite(years[0].source)}</li>
          </ul>
        </details>
      {/if}
    </div>
  </section>

  {#if now}
    <section class="desk" aria-labelledby="tbk-next">
      <div class="say">
        {#if next}
          <h2 id="tbk-next">
            {says(COPY.tbkNextK, { year: yearText(next.year), sum: sum(next.most) })}
          </h2>
          {#if starts}
            <p class="when">{says(COPY.tbkNextFrom, { from: dateLong(starts, $lang) })}</p>
          {/if}
          <p>{says(COPY.tbkNextMonth, { month: sum(next.month) })}</p>
          <p class="cites">{@render cite(years[1].source)}</p>
        {:else}
          <h2 id="tbk-next">{says(COPY.tbkTableK)}</h2>
          <p>{says(COPY.tbkNextMonth, { month: sum(now.month) })}</p>
          <p class="cites">{@render cite(years[0].source)}</p>
        {/if}
      </div>
      <div class="show">
        <div
          class="scroll"
          role="region"
          tabindex="0"
          aria-label={says(COPY.tbkTableK)}
          use:scrollCue
        >
          <table class="fig-table sums">
            <caption>{says(COPY.tbkTableK)}</caption>
            <thead>
              <tr>
                <td></td>
                {#each tables as y (y.year)}<th scope="col" class="num">
                    {yearText(y.year)}
                  </th>{/each}
              </tr>
            </thead>
            <tbody>
              {#each tables[0].rows as row, i (row.key)}
                <tr
                  class:mine={!prerender &&
                    (row.key === `c${children}` || (row.key === "disability" && disability))}
                >
                  <th scope="row">{says(ROW[row.key])}</th>
                  {#each tables as y (y.year)}
                    <td class="num">{euro(y.rows[i].back, $lang, 2)}</td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <details class="fold">
          <summary>{says(COPY.tbkWorkK)}</summary>
          <p>
            {says(COPY.tbkWork1, {
              rate: number(taxPct, 0, $lang),
              year: yearText(now.year),
              off: sum(now.relief),
              back: sum(now.most),
            })}
          </p>
          <p>{says(COPY.tbkWork2)}</p>
          <p>{says(COPY.tbkWork3)}</p>
          <p>{says(COPY.tbkActs)}:</p>
          <ul class="rules">
            {#each years as y (y.income_year)}
              <li>{@render cite(y.source, true)}</li>
              {#each Object.values(y.spending?.rules ?? {}) as c (c.provision)}
                <li>{@render cite(c, true)}</li>
              {/each}
            {/each}
            {#each Object.values(rules.child_relief.rules) as c (c.provision)}
              <li>{@render cite(c, true)}</li>
            {/each}
          </ul>
        </details>
      </div>
    </section>

    {#if spending}
      <section class="desk" data-spending aria-labelledby="tbk-spend">
        <div class="say">
          <h2 id="tbk-spend">{says(COPY.tbkSpendK, { sum: sum(spending.most) })}</h2>
          {#if spending.from}
            <p class="when">{says(COPY.tbkSpendFrom, { from: dateLong(spending.from, $lang) })}</p>
          {/if}
          <p>
            {says(COPY.tbkSpendWhat, {
              rate: number(100 * spending.taxRate, 0, $lang),
              spent: sum(spending.bill.spent),
              back: sum(spending.bill.back),
              off: sum(spending.relief),
            })}
          </p>
          <p class="cites">{@render cite(spending.source)}</p>
        </div>
        <div class="show">
          <p>{says(COPY.tbkSpendKinds)}</p>
          <ul class="rules todo">
            {#each TO_DO as copy (copy)}<li>{says(copy)}</li>{/each}
            <li>
              {says(COPY.tbkSpendLimit, {
                both: sum(spending.both),
                net: euro(spending.bothFrom, $lang),
              })}
            </li>
          </ul>
        </div>
      </section>
    {/if}

    <nav class="onward" aria-label={says(COPY.tbkOnwardK)}>
      <a href={langHref("/salary/", $lang)}>{says(COPY.tbkToSalary)} →</a>
    </nav>
  {/if}
</main>

<SiteFooter page="taxback" />

<!-- An act by its Bulgarian name in both languages: it is what the link opens. -->
{#snippet cite(c, issue = false)}
  <!-- «г.» stays with its year at the end of a line. -->
  {@const said = (
    issue
      ? `${c.provision} · ${t(COPY.salCiteDv, $lang, {
          issue: integer(c.gazette_issue, $lang),
          year: yearText(c.gazette_date.slice(0, 4)),
        })}`
      : c.provision
  ).replaceAll(" г.", "\u00a0г.")}
  {@const title = `${t(COPY.salCiteDv, $lang, {
    issue: integer(c.gazette_issue, $lang),
    year: yearText(c.gazette_date.slice(0, 4)),
  })}, ${dateShort(c.gazette_date, $lang)}`}
  {#if httpUrl(c.source_url)}
    <a class="cite" lang="bg" href={httpUrl(c.source_url)} {title} rel="noopener">{said} ↗</a>
  {:else}
    <span class="cite" lang="bg" {title}>{said}</span>
  {/if}
{/snippet}

<style>
  .taxback {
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
    margin: 32px 0 12px;
  }
  .say > h2 {
    margin-top: 0;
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
    min-height: 15.5rem;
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
  .kid[aria-pressed="true"] {
    color: var(--paper);
    background: var(--ink);
    border-color: var(--ink);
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
  .lead span {
    display: block;
  }
  .lead strong {
    display: block;
    /* Held to a phone's width at 200% text. */
    font-size: min(calc(var(--fs-hero) * 1.25), 17vw);
    line-height: 1.1;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
  }
  .why {
    margin: 6px 0 0;
    text-wrap: pretty;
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
  .say .when {
    margin-bottom: 8px;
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
  .todo {
    max-width: var(--measure);
  }
  .scroll {
    max-width: 40rem;
    overflow-x: auto;
  }
  .sums caption {
    text-align: left;
    font-size: var(--fs-small);
    color: var(--muted);
    padding-bottom: 6px;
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
  .onward {
    margin-top: 40px;
  }
  .onward a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--real-ink);
  }
  /* A finger's width between the act links, which are one line each. */
  @media (pointer: coarse) {
    .cites a {
      min-height: 24px;
    }
  }
</style>
