<script>
  /**
   * `/salary/`: gross to net and back, the payslip line by line, what the
   * employer pays on top, and the published averages a pay is read against.
   *
   * A subject page built like `/credit/`, with one difference: it has a field.
   * What a published payload decides is prerendered (the rates, the acts they
   * are printed in, the two НСИ tables), and what the reader
   * types is computed only in their tab and only once they have typed it. The
   * build renders no result and no starting figure, because a payslip for a
   * salary nobody entered is a fact about nobody (P7), and the field is not
   * served at all to a reader without scripts, who gets the reason instead.
   *
   * The amount lives in this component and nowhere else: not in the URL, where
   * a fragment with a salary in it could reach the visit counter's referrer,
   * and in storage only across a language switch, which the page that opens
   * deletes as it reads (`stores.js#carryAcrossLanguage`). Which payload state
   * feeds each figure is decided in `view/salary.js`, never in a `$derived` here.
   */
  import { onMount } from "svelte";
  import { lang, langHref, offerToLanguageSwitch, takeCarriedPay } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote from "./components/FieldNote.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import { scrollCue } from "./lib/scrollCue.js";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { payrollNotice } from "./lib/view/payroll.js";
  import {
    minimumWageNet,
    salaryAverages,
    salaryFlip,
    salaryPayslip,
    salaryPresets,
    salaryRates,
    salarySplit,
  } from "./lib/view/salary.js";
  import {
    amountText,
    dateShort,
    euro,
    httpUrl,
    integer,
    number,
    parseAmount,
    periodLong,
    spaced,
    unreadable,
    yearText,
  } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  // Both set in `onMount` and never at build: which payloads are late, and
  // which day's law applies, are the reader's clock to decide (`Credit.svelte`).
  let notice = $state(null);
  let today = $state("");

  onMount(async () => {
    if (!payloads) data = await loadAll("salary");
    notice = dataNotice({ age: dataAge(data, payloadsFor("salary")), ready: true });
    today = sofiaDay(Date.now());
  });

  // Gross first: the contract figure is the one a reader has on paper.
  let basis = $state("gross");
  let typed = $state("");
  const amount = $derived(parseAmount(typed));
  const pay = $derived({ basis, amounts: [amount] });
  const fieldNote = $derived(
    unreadable(typed, parseAmount) ? COPY.fieldNotNumber : amount === 0 ? COPY.fieldPayZero : null
  );

  const payroll = $derived(data.payroll ?? null);
  const rates = $derived(salaryRates({ payroll, today }));
  const slip = $derived(salaryPayslip({ payroll, today, pay }));
  const averages = $derived(
    salaryAverages({
      regionSalary: data.regionSalary ?? null,
      sectorSalary: data.sectorSalary ?? null,
      payroll,
      today,
      pay,
      lang: $lang,
    })
  );
  const note = $derived(payrollNotice(payroll, today));
  const presets = $derived(
    salaryPresets({ payroll, sectorSalary: data.sectorSalary ?? null, today })
  );
  const minNet = $derived(minimumWageNet({ payroll, today }));
  // A month or a year of the same payslip, for the three figures and the bar;
  // the table under them stays a month's, as a payslip is.
  let months = $state(1);
  const split = $derived(salarySplit(slip, months));

  // What the other language's page held a moment ago, before anything is drawn.
  const carried = prerender ? null : takeCarriedPay();
  if (carried) {
    basis = carried.basis;
    typed = amountText(carried.amount, $lang);
    months = carried.months;
  }
  $effect(() =>
    offerToLanguageSwitch(() => (amount > 0 ? { basis, amount, months } : null), "salary")
  );

  /** The toggle converts in place, so the figures under it do not move. */
  function setBasis(to) {
    if (to === basis) return;
    const flipped = salaryFlip({ payroll, today, pay });
    basis = to;
    typed = flipped.amounts[0] === null ? typed : amountText(flipped.amounts[0], $lang);
  }

  /** A published figure into the box: always a gross, which is what each one is. */
  function usePreset(p) {
    basis = "gross";
    typed = amountText(p.gross, $lang);
  }

  const cents = (x, l = $lang) => euro(x, l, 2);
  const pct2 = (x, l = $lang) => `${number(x, 2, l)}%`;
  const pct1 = (x, l = $lang) => `${number(x, 1, l)}%`;
  const range = (low, high, fmt) => (low === high ? fmt(low) : `${fmt(low)}–${fmt(high)}`);

  const LINE_LABEL = {
    pension: COPY.payslipPension,
    pension2: COPY.payslipPension2,
    sicknessMaternity: COPY.payslipSickness,
    unemployment: COPY.payslipUnemp,
    health: COPY.payslipHealth,
  };
  const GAP_LABEL = { above: COPY.salGapAbove, below: COPY.salGapBelow, equal: COPY.salGapEqual };
  const PRESET_LABEL = {
    minWage: COPY.salPresetMinWage,
    average: COPY.salPresetAverage,
    ceiling: COPY.salPresetCeiling,
  };
  const PART_LABEL = {
    net: COPY.salPartNet,
    tax: COPY.salPartTax,
    employee: COPY.salPartEmployee,
    employer: COPY.salPartEmployer,
  };
</script>

<svelte:head>
  <!-- Only the title, for the reason `App.svelte` gives; with no payroll year
       the entry's own title stands. -->
  {#if rates.year}
    <title>{t(COPY.salTitle, $lang, { year: yearText(rates.year) })}</title>
  {/if}
</svelte:head>

<SiteHeader page="/salary/" tagline={COPY.salTagline} />

<main id="main" class="salary wrap">
  <h1 id="salary-h">
    <span class="l-bg">Нетна заплата {yearText(rates.year)}</span>
    <span class="l-en">Net pay in Bulgaria, {yearText(rates.year)}</span>
  </h1>
  <p class="lede">
    <span class="l-bg">{COPY.salLede.bg}</span>
    <span class="l-en">{COPY.salLede.en}</span>
  </p>

  <DataLate {notice} inset />

  <!-- 1 ------------------------------------------------------------------ -->
  <!-- The tool is the first screen: the box, the published figures that fill
       it, then the answer. `verify_render_salary.mjs` holds the answer above
       the fold of a 360x740 phone. -->
  <section id="calc" aria-labelledby="salary-h">
    {#if prerender}
      <noscript>
        <p class="nojs">
          <span class="l-bg">{COPY.noScript.bg}</span>
          <span class="l-en">{COPY.noScript.en}</span>
        </p>
      </noscript>
    {:else}
      <div class="field">
        <div class="ask">
          <label for="salPay">
            <span class="l-bg">
              {(basis === "gross" ? COPY.salFieldGross : COPY.salFieldNet).bg}
            </span>
            <span class="l-en">
              {(basis === "gross" ? COPY.salFieldGross : COPY.salFieldNet).en}
            </span>
          </label>
          <div class="seg basis" role="group" aria-label={t(COPY.basisGroup, $lang)}>
            <button
              class="segbtn"
              aria-pressed={basis === "gross"}
              onclick={() => setBasis("gross")}
            >
              <span class="l-bg">{COPY.basisGross.bg}</span><span class="l-en">
                {COPY.basisGross.en}
              </span>
            </button>
            <button class="segbtn" aria-pressed={basis === "net"} onclick={() => setBasis("net")}>
              <span class="l-bg">{COPY.basisNet.bg}</span><span class="l-en">
                {COPY.basisNet.en}
              </span>
            </button>
          </div>
        </div>
        <span class="unit" data-u="€">
          <input
            id="salPay"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            bind:value={typed}
            aria-invalid={fieldNote ? "true" : undefined}
            aria-describedby={fieldNote ? "salPay-note" : undefined}
          />
        </span>
        <FieldNote id="salPay-note" copy={fieldNote} />
      </div>

      {#if presets.length}
        <ul class="presets" aria-label={t(COPY.salPresetsK, $lang)}>
          {#each presets as p (p.key)}
            <li>
              <button
                type="button"
                class="preset"
                data-prints
                class:on={basis === "gross" && amount === p.gross}
                onclick={() => usePreset(p)}
              >
                <span class="pl">{t(PRESET_LABEL[p.key], $lang)}</span>
                <span class="pv">{euro(p.gross, $lang, Number.isInteger(p.gross) ? 0 : 2)}</span>
              </button>
              <span class="psrc">
                {#if p.cite}
                  {@render cite(p.cite)}
                {:else if p.refPeriod}
                  {@const href = httpUrl($lang === "bg" ? p.sourceUrlBg : p.sourceUrl)}
                  {@const said = t(COPY.salPresetNsi, $lang, {
                    period: periodLong(p.refPeriod, $lang),
                  })}
                  {#if href}
                    <a class="cite" {href} rel="noopener">{said} ↗</a>
                  {:else}
                    <span class="cite">{said}</span>
                  {/if}
                {/if}
              </span>
            </li>
          {/each}
        </ul>
      {/if}

      {#if split}
        <div class="seg period" role="group" aria-label={t(COPY.salPeriodK, $lang)}>
          <button class="segbtn" aria-pressed={months === 1} onclick={() => (months = 1)}>
            <span class="l-bg">{COPY.salPerMonth.bg}</span><span class="l-en">
              {COPY.salPerMonth.en}
            </span>
          </button>
          <button class="segbtn" aria-pressed={months === 12} onclick={() => (months = 12)}>
            <span class="l-bg">{COPY.salPerYear.bg}</span><span class="l-en">
              {COPY.salPerYear.en}
            </span>
          </button>
        </div>
      {:else}
        {#if minNet}
          <p class="min">
            {t(COPY.salMinNet, $lang, { gross: cents(minNet.gross), net: cents(minNet.net) })}
          </p>
        {/if}
        <p class="prompt">
          <JumpTo to="salPay">
            <span class="l-bg">{COPY.salPrompt.bg}</span>
            <span class="l-en">{COPY.salPrompt.en}</span>
          </JumpTo>
        </p>
      {/if}
      <!-- Drawn empty before a figure arrives, so the answer lands where the
           reader is already looking and nothing under it moves. -->
      <div class="stats" class:answer={Boolean(split)} aria-live="polite">
        <div class="stat" class:typed={basis === "net"}>
          <strong class:blank={!split}>{split ? cents(split.net) : ""}</strong>
          <span class="lbl">{t(COPY.payslipNet, $lang)}</span>
        </div>
        <div class="stat" class:typed={basis === "gross"}>
          <strong class:blank={!split}>{split ? cents(split.gross) : ""}</strong>
          <span class="lbl">{t(COPY.payslipGross, $lang)}</span>
        </div>
        <div class="stat">
          <strong class:blank={!split}>{split ? cents(split.deductions) : ""}</strong>
          <span class="lbl">
            {t(COPY.payslipDeduct, $lang)}{split ? ` · ${pct1(split.effectiveRatePct)}` : ""}
          </span>
        </div>
      </div>

      {#if split}
        {@render costBar(split)}
        <PayrollNote {note} />
      {/if}
    {/if}
    <PrivacyLine />
  </section>

  <!-- 2 ------------------------------------------------------------------ -->
  <section id="payslip" aria-labelledby="payslip-h">
    <h2 id="payslip-h">
      <span class="l-bg">{COPY.salPayslipK.bg}</span>
      <span class="l-en">{COPY.salPayslipK.en}</span>
    </h2>
    <p class="intro">
      <span class="l-bg">
        {t(COPY.salPayslipIntro, "bg", {
          cap: euro(rates.maxInsurable, "bg"),
          tax: number(rates.incomeTaxRatePct, 0, "bg"),
        })}
      </span>
      <span class="l-en">
        {t(COPY.salPayslipIntro, "en", {
          cap: euro(rates.maxInsurable, "en"),
          tax: number(rates.incomeTaxRatePct, 0, "en"),
        })}
      </span>
    </p>
    <div
      class="scroll"
      role="region"
      tabindex="0"
      aria-label={t(COPY.salPayslipK, $lang)}
      use:scrollCue
    >
      <table class="fig-table">
        <thead>
          <tr>
            <th scope="col">{t(COPY.salColItem, $lang)}</th>
            <th scope="col" class="num">{t(COPY.salColRate, $lang)}</th>
            {#if slip}<th scope="col" class="num">{t(COPY.salColAmount, $lang)}</th>{/if}
          </tr>
        </thead>
        <tbody>
          {#if slip}
            <tr>
              <th scope="row">{t(COPY.payslipGross, $lang)}</th>
              <td class="num"></td>
              <td class="num">{cents(slip.gross)}</td>
            </tr>
            <tr class:mark={slip.insuranceCapped}>
              <th scope="row">
                {t(COPY.payslipBase, $lang)}
                {#if slip.insuranceCapped}
                  <span class="aside">
                    {t(COPY.payslipCap, $lang, { cap: integer(slip.maxInsurable, $lang) })}
                  </span>
                  {@render cite(rates.cites.ceiling)}
                {/if}
              </th>
              <td class="num"></td>
              <td class="num">{cents(slip.insurableBase)}</td>
            </tr>
          {/if}
          {#each rates.lines as line, i (line.key)}
            <tr>
              <th scope="row">
                {t(LINE_LABEL[line.key], $lang)}
                {@render cite(rates.cites.set)}
              </th>
              <td class="num">{pct2(line.employeePct)}</td>
              {#if slip}<td class="num">{cents(slip.lines[i].amount)}</td>{/if}
            </tr>
          {/each}
          <tr class="sum">
            <th scope="row">{t(COPY.payslipInsurance, $lang)}</th>
            <td class="num">{pct2(rates.employeeTotalPct)}</td>
            {#if slip}<td class="num">{cents(slip.insurance)}</td>{/if}
          </tr>
          {#if slip}
            <tr>
              <th scope="row">{t(COPY.payslipTaxable, $lang)}</th>
              <td class="num"></td>
              <td class="num">{cents(slip.taxable)}</td>
            </tr>
          {/if}
          <tr>
            <th scope="row">
              {t(COPY.payslipTax, $lang)}
              {@render cite(rates.cites.set)}
            </th>
            <td class="num">{pct2(rates.incomeTaxRatePct)}</td>
            {#if slip}<td class="num">{cents(slip.tax)}</td>{/if}
          </tr>
          {#if slip}
            <tr class="sum">
              <th scope="row">{t(COPY.payslipDeduct, $lang)}</th>
              <td class="num">{pct2(slip.effectiveRatePct)}</td>
              <td class="num">{cents(slip.totalDeductions)}</td>
            </tr>
            <tr class="mark">
              <th scope="row">{t(COPY.payslipNet, $lang)}</th>
              <td class="num"></td>
              <td class="num">{cents(slip.net)}</td>
            </tr>
          {/if}
        </tbody>
      </table>
    </div>
    <details class="method">
      <summary>
        <span class="l-bg">{COPY.mktHowMade.bg}</span>
        <span class="l-en">{COPY.mktHowMade.en}</span>
      </summary>
      <p class="note">
        <span class="l-bg">
          {t(COPY.payslipSource, "bg", { year: yearText(rates.year) })}
          {#if rates.cites.ceiling?.provision}Таванът е в {rates.cites.ceiling.provision}.{/if}
        </span>
        <span class="l-en">
          {t(COPY.payslipSource, "en", { year: yearText(rates.year) })}
          {#if rates.cites.ceiling?.provision}The ceiling is set in {rates.cites.ceiling
              .provision}.{/if}
        </span>
      </p>
    </details>
    <p class="see">
      <a href={langHref("/how/", $lang) + "#pay"}>
        <span class="l-bg">{COPY.salToHowK.bg} →</span>
        <span class="l-en">{COPY.salToHowK.en} →</span>
      </a>
    </p>
  </section>

  <!-- 3 ------------------------------------------------------------------ -->
  <section id="employer" aria-labelledby="employer-h">
    <h2 id="employer-h">
      <span class="l-bg">{COPY.salEmployerK.bg}</span>
      <span class="l-en">{COPY.salEmployerK.en}</span>
    </h2>
    <p class="intro">
      <span class="l-bg">
        {t(COPY.salEmployerIntro, "bg", {
          rate: pct2(rates.employerTotalPct, "bg"),
          range: range(rates.workAccident.minPct, rates.workAccident.maxPct, (x) => pct2(x, "bg")),
        })}
      </span>
      <span class="l-en">
        {t(COPY.salEmployerIntro, "en", {
          rate: pct2(rates.employerTotalPct, "en"),
          range: range(rates.workAccident.minPct, rates.workAccident.maxPct, (x) => pct2(x, "en")),
        })}
      </span>
    </p>
    <div
      class="scroll"
      role="region"
      tabindex="0"
      aria-label={t(COPY.salEmployerK, $lang)}
      use:scrollCue
    >
      <table class="fig-table">
        <thead>
          <tr>
            <th scope="col">{t(COPY.salColItem, $lang)}</th>
            <th scope="col" class="num">{t(COPY.salColRate, $lang)}</th>
            {#if slip}<th scope="col" class="num">{t(COPY.salColAmount, $lang)}</th>{/if}
          </tr>
        </thead>
        <tbody>
          {#if slip}
            <tr>
              <th scope="row">{t(COPY.payslipGross, $lang)}</th>
              <td class="num"></td>
              <td class="num">{cents(slip.gross)}</td>
            </tr>
          {/if}
          <tr>
            <th scope="row">
              {t(COPY.salEmployerSocial, $lang)}
              {@render cite(rates.cites.set)}
            </th>
            <td class="num">{pct2(rates.employerTotalPct)}</td>
            {#if slip}<td class="num">{cents(slip.employer.social)}</td>{/if}
          </tr>
          <tr>
            <th scope="row">
              {t(COPY.salWorkAccident, $lang)}
              {@render cite(rates.cites.workAccident)}
            </th>
            <td class="num wrap">
              {range(rates.workAccident.minPct, rates.workAccident.maxPct, pct2)}
            </td>
            {#if slip}
              <td class="num wrap">
                {range(slip.employer.accidentLow, slip.employer.accidentHigh, cents)}
              </td>
            {/if}
          </tr>
          {#if slip}
            <tr class="sum">
              <th scope="row">{t(COPY.salLabourCost, $lang)}</th>
              <td class="num"></td>
              <td class="num wrap">
                {range(slip.employer.labourCostLow, slip.employer.labourCostHigh, cents)}
              </td>
            </tr>
            <tr class="mark">
              <th scope="row">{t(COPY.salNetShare, $lang)}</th>
              <td class="num wrap">
                {range(slip.employer.netShareLowPct, slip.employer.netShareHighPct, pct1)}
              </td>
              <td class="num">{cents(slip.net)}</td>
            </tr>
          {/if}
        </tbody>
      </table>
    </div>
    <details class="method">
      <summary>
        <span class="l-bg">{COPY.mktHowMade.bg}</span>
        <span class="l-en">{COPY.mktHowMade.en}</span>
      </summary>
      <p class="note">
        <span class="l-bg">
          Нищо от това не минава през фиша ти, но е част от цената на труда ти.
          {#if rates.cites.workAccident}
            Вноската за трудова злополука е по {rates.cites.workAccident.provision}: от
            {pct2(rates.workAccident.minPct, "bg")} до {pct2(rates.workAccident.maxPct, "bg")} според
            икономическата дейност на фирмата. Затова сумите с нея са от-до.
          {/if}
        </span>
        <span class="l-en">
          None of it is on your payslip, and all of it is part of what your job costs.
          {#if rates.cites.workAccident}
            The work-accident contribution is set in {rates.cites.workAccident.provision}: from
            {pct2(rates.workAccident.minPct, "en")} to {pct2(rates.workAccident.maxPct, "en")} depending
            on the firm's economic activity. That is why the sums with it are a range.
          {/if}
        </span>
      </p>
    </details>
  </section>

  <!-- 4 ------------------------------------------------------------------ -->
  <section id="averages" aria-labelledby="averages-h">
    <h2 id="averages-h">
      <span class="l-bg">Средните заплати, с които да сравниш</span>
      <span class="l-en">The averages to set your pay against</span>
    </h2>
    <p class="intro">
      <span class="l-bg">{t(COPY.salAveragesIntro, "bg", { year: yearText(averages.year) })}</span>
      <span class="l-en">{t(COPY.salAveragesIntro, "en", { year: yearText(averages.year) })}</span>
    </p>

    <h3 id="regions">{t(COPY.salRegionK, $lang)}</h3>
    {@render averageTable(averages.regions, COPY.salRegionK, COPY.salColRegion, "region")}
    {@render nsiLine(averages.regions)}

    <h3 id="sectors">{t(COPY.salSectorK, $lang)}</h3>
    {@render averageTable(averages.sectors, COPY.salSectorK, COPY.salColSector, "sector")}
    {@render nsiLine(averages.sectors)}
    <details class="method">
      <summary>
        <span class="l-bg">{COPY.mktHowMade.bg}</span>
        <span class="l-en">{COPY.mktHowMade.en}</span>
      </summary>
      <p class="note">
        <span class="l-bg">{COPY.sectorCoverage.bg}</span>
        <span class="l-en">{COPY.sectorCoverage.en}</span>
      </p>
      <p class="ours">
        <span class="l-bg">
          Нетото е наша сметка: брутната заплата на НСИ без осигуровките и данъка по ставките
          отгоре. Не е средното нето на хората в областта, защото осигуровките спират при тавана и
          нетото на една средна не е средна на нетата. Средната също не казва колко души изкарват
          под нея. Колоната с твоето нето се смята само на това устройство.
          <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
        </span>
        <span class="l-en">
          The net is our conversion: NSI's gross less the contributions and tax at the rates above.
          It is not the average net of the people in the oblast, because contributions stop at the
          ceiling and the net of an average is not the average of the nets. Nor does an average say
          how many people earn less than it. The column with your net is worked out on this device
          only.
          <a href="{langHref('/legal/', 'en')}#sources">{COPY.oursMoreK.en} →</a>
        </span>
      </p>
    </details>
  </section>

  <div class="onward">
    <a href={langHref("/", $lang)}>
      <span class="l-bg">{COPY.salToCalcK.bg} →</span>
      <span class="l-en">{COPY.salToCalcK.en} →</span>
    </a>
  </div>
</main>

<!--
  One act per cell: the issue and its year as the link text, the full day and
  the provision in its title. A figure with no citation in the payload gets an
  empty cell rather than the gazette's landing page passed off as its source.
-->
{#snippet cite(c)}
  {#if c}
    {@const l = $lang}
    {@const label = t(COPY.salCiteDv, l, { issue: integer(c.issue, l), year: yearText(c.year) })}
    {@const title = [
      c.provision,
      `${t(COPY.howSrcDv, l)}, ${t(COPY.howSrcDvIssue, l, { issue: integer(c.issue, l), date: dateShort(c.date, l) })}`,
    ]
      .filter(Boolean)
      .join(" · ")}
    {#if httpUrl(c.url)}
      <a class="cite" href={httpUrl(c.url)} {title} target="_blank" rel="noopener noreferrer">
        {label} ↗
      </a>
    {:else}
      <span class="cite" {title}>{label}</span>
    {/if}
  {/if}
{/snippet}

<!--
  The cost of the job as one bar: what reaches the worker, then the three
  things that do not. Drawn at ТЗПБ's cheap end with the range in words under
  it (`view/salary.js#salarySplit`); the key carries every amount and share,
  and the bar's label says the same for a reader who cannot see it.
-->
{#snippet costBar(sp)}
  {@const l = $lang}
  {@const period = t(sp.months === 12 ? COPY.salPerYear : COPY.salPerMonth, l)}
  {@const part = Object.fromEntries(sp.parts.map((x) => [x.key, x]))}
  <figure class="cost">
    <figcaption>
      {t(COPY.salCostHead, l, { cost: cents(sp.labourCost, l), per: period })}
    </figcaption>
    <div
      class="bar"
      role="img"
      aria-label={t(COPY.salCostAlt, l, {
        cost: cents(sp.labourCost, l),
        per: period,
        net: cents(part.net.amount, l),
        netPct: pct1(part.net.sharePct, l),
        tax: cents(part.tax.amount, l),
        taxPct: pct1(part.tax.sharePct, l),
        emp: cents(part.employee.amount, l),
        empPct: pct1(part.employee.sharePct, l),
        er: cents(part.employer.amount, l),
        erPct: pct1(part.employer.sharePct, l),
      })}
    >
      {#each sp.parts as x (x.key)}
        <span class="part p-{x.key}" style="flex-grow: {x.sharePct}"></span>
      {/each}
    </div>
    <ul class="key">
      {#each sp.parts as x (x.key)}
        <li class="p-{x.key}">
          <span class="kl">{t(PART_LABEL[x.key], l)}</span>
          <span class="kv">{cents(x.amount, l)} · {pct1(x.sharePct, l)}</span>
        </li>
      {/each}
    </ul>
    {#if sp.accidentMaxPct > sp.accidentMinPct}
      <p class="tzpb">
        {t(COPY.salCostTzpb, l, {
          min: pct2(sp.accidentMinPct, l),
          max: pct2(sp.accidentMaxPct, l),
          high: cents(sp.labourCostHigh, l),
        })}
      </p>
    {/if}
  </figure>
{/snippet}

<!--
  An НСИ table: their gross, our net beside it under a header that says so, and
  the reader's comparison only once there is a reader's figure to compare.
-->
{#snippet averageTable(table, caption, rowHead, kind)}
  <div class="scroll" role="region" tabindex="0" aria-label={t(caption, $lang)} use:scrollCue>
    <table class="fig-table">
      <caption>
        {t(caption, $lang)} · {periodLong(table.refPeriod, $lang)}{table.isPreliminary
          ? t(COPY.srcPrelim, $lang)
          : ""}
      </caption>
      <thead>
        <tr>
          <th scope="col">{t(rowHead, $lang)}</th>
          <th scope="col" class="num">{t(COPY.salColGross, $lang)}</th>
          <th scope="col" class="num">{t(COPY.salColNet, $lang)}</th>
          {#if slip}<th scope="col" class="num">{t(COPY.salColYou, $lang)}</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each table.rows as row (row.code ?? row.key)}
          <tr class:mark={row.total}>
            <th scope="row">
              {kind === "region" ? row.name : spaced($lang === "bg" ? row.bg : row.en)}
            </th>
            <td class="num">{euro(row.gross, $lang)}</td>
            <td class="num">{euro(row.net, $lang)}</td>
            {#if slip}
              <td class="num">
                {row.gap
                  ? t(GAP_LABEL[row.gap.direction], $lang, {
                      n: integer(row.gap.magnitudePct, $lang),
                    })
                  : ""}
              </td>
            {/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/snippet}

{#snippet nsiLine(table)}
  {@const href = httpUrl($lang === "bg" ? table.sourceUrlBg : table.sourceUrl)}
  <p class="note src">
    {#if href}
      <a {href} rel="noopener">
        <span class="l-bg">НСИ, средна брутна месечна заплата</span>
        <span class="l-en">NSI, average gross monthly wage</span>
      </a>
    {:else}
      <span class="l-bg">НСИ, средна брутна месечна заплата</span>
      <span class="l-en">NSI, average gross monthly wage</span>
    {/if}
    · {periodLong(table.refPeriod, $lang)}{table.isPreliminary ? t(COPY.srcPrelim, $lang) : ""}
  </p>
{/snippet}

<SiteFooter page="salary" />

<style>
  /* The column the other subject pages take, through the same token. */
  .salary {
    padding-bottom: 64px;
    max-width: var(--col-box);
    /* The skip link's target: a bare `#main` jump parks the h1 under what
       `--masthead-h` says is stuck. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* The lockup `/how/`, `/market/` and `/credit/` give their titles, closer
     to the masthead: on a phone the box under it is the first screen. */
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
    margin: 0 0 14px;
  }
  section {
    margin-top: 40px;
    /* A link to a section lands it under the stuck masthead, not behind it. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  #calc {
    margin-top: 0;
  }
  h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    letter-spacing: -0.012em;
    margin: 0 0 10px;
    color: var(--ink);
  }
  h3 {
    font-size: var(--fs-h3);
    line-height: 1.3;
    margin: 28px 0 0;
  }
  p {
    max-width: var(--measure);
    margin: 0 0 12px;
  }
  .note {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .nojs {
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  /* The box and what fills it, at the calculator's own width rather than the
     page's: a box 760px wide puts the digits a desk away from their label. */
  .field,
  .presets {
    max-width: 30rem;
  }
  .field {
    margin: 0 0 10px;
  }
  /* The label and the switch that decides what it names, on one row while the
     label's longest word and both halves of the switch fit it. The switch
     clips what overflows it, so squeezed it would hide «нето» rather than
     wrap: at 320px, or at 200% text, it goes under the label instead. */
  .ask {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }
  .ask label {
    flex: 1 1 0;
    margin: 0;
  }
  .ask .seg {
    flex: none;
  }
  /* One row of buttons and one of sources, so a name that wraps in one button
     still leaves the sources starting on one line. As many to a row as hold
     their longest word, «Осигурителен» and its padding in 6.5rem: three on a
     360px phone, fewer at 320px or at 200% text, where three would push the
     page sideways. */
  .presets {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.5rem), 1fr));
    grid-template-rows: auto auto;
    gap: 3px 6px;
    list-style: none;
    padding: 0;
    margin: 0 0 14px;
  }
  .presets li {
    display: grid;
    grid-row: span 2;
    grid-template-rows: subgrid;
    min-width: 0;
  }
  /* A published figure, not a suggestion: the amount in figures, its name over
     it, and a target a thumb can hit (`docs/design.md` §"A thumb gets 44px"). */
  .preset {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-height: 44px;
    padding: 6px 8px;
    text-align: left;
    font: inherit;
    color: var(--ink);
    background: var(--paper-2);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .preset.on {
    border-color: var(--ink);
    box-shadow: inset 0 0 0 1px var(--ink);
  }
  /* 12px: «Осигурителен» is one word and has to fit a third of a phone. */
  .preset .pl {
    font-size: var(--fs-fine);
    line-height: 1.25;
    color: var(--ink-2);
  }
  .preset .pv {
    font-family: var(--mono);
    font-size: var(--fs-body);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .psrc {
    min-width: 0;
  }
  .psrc .cite {
    white-space: normal;
  }
  .period {
    margin: 0 0 2px;
  }
  .min {
    margin: 4px 0 0;
    font-size: var(--fs-small);
    color: var(--ink);
  }
  .prompt {
    min-height: 34px;
    display: flex;
    align-items: center;
    margin: 0 0 2px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 18px;
    margin: 10px 0 10px;
  }
  /* Hung from a rule, as on `/credit/` (`docs/site.md` §"A figure is hung from
     a rule, not drawn in a box"). */
  .stat {
    flex: 1 1 9rem;
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-top: 2px solid var(--line);
    padding-top: 9px;
  }
  /* The figure the reader did not type is the answer, so it carries the heavy
     rule; the one they typed is the question, drawn quieter. */
  .answer .stat:not(.typed) {
    border-top-color: var(--ink);
  }
  .stat strong {
    font-size: var(--fs-figure);
    line-height: 1.02;
    letter-spacing: -0.025em;
    font-variant-numeric: tabular-nums;
  }
  /* Before a figure: the slot it will fill, at its height, so nothing moves. */
  .stat strong.blank::before {
    content: "";
    display: block;
    width: 4.5em;
    max-width: 100%;
    height: 1.02em;
    border-radius: var(--radius);
    background: var(--line-2);
  }
  .stat .lbl {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    line-height: 1.35;
  }
  /* The cost of the job as one bar. Green is what stays with the worker and
     red what leaves, as on every figure on the site; the employer's share is
     told from the worker's by its hatch, as `LabourCostChart` tells it. */
  .cost {
    margin: 14px 0 8px;
  }
  .cost figcaption {
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
    margin-bottom: 6px;
  }
  .bar {
    display: flex;
    gap: 2px;
    height: 18px;
  }
  .part {
    flex-basis: 0;
    min-width: 2px;
    border-radius: 1px;
  }
  .p-net.part,
  .key .p-net::before {
    background: var(--real);
  }
  .p-tax.part,
  .key .p-tax::before {
    background: var(--erode);
  }
  .p-employee.part,
  .key .p-employee::before {
    background: var(--erode-soft);
    box-shadow: inset 0 0 0 1px var(--erode);
  }
  .p-employer.part,
  .key .p-employer::before {
    background:
      repeating-linear-gradient(45deg, var(--erode) 0 1px, transparent 1px 5px), var(--erode-soft);
    box-shadow: inset 0 0 0 1px var(--erode);
  }
  /* The key is the bar's figures: each part's name, then its amount and share. */
  .key {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
    gap: 8px 16px;
    list-style: none;
    padding: 0;
    margin: 8px 0 0;
    font-size: var(--fs-small);
  }
  /* Packed to the bottom of the row, so the amounts line up when a name wraps. */
  .key li {
    display: grid;
    grid-template-columns: 12px 1fr;
    column-gap: 6px;
    align-items: center;
    align-content: end;
  }
  .key li::before {
    content: "";
    width: 12px;
    height: 10px;
    border-radius: 1px;
  }
  .key .kl {
    color: var(--ink-2);
    line-height: 1.3;
  }
  .key .kv {
    grid-column: 2;
    font-family: var(--mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .tzpb {
    margin: 6px 0 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .intro {
    color: var(--ink-2);
  }
  /* What a table needs explained, folded under it and never between it and
     its source line, as `/market/` folds its own. */
  .method {
    margin: 4px 0 10px;
    max-width: var(--measure);
  }
  .method > summary {
    display: flex;
    align-items: center;
    min-height: 44px;
    font-family: var(--mono);
    font-size: var(--fs-small);
    color: var(--real-ink);
    cursor: pointer;
  }
  .method > summary:hover {
    color: var(--ink);
  }
  .method .note,
  .method .ours {
    margin-top: 4px;
  }
  .scroll {
    overflow-x: auto;
    margin: 0 0 10px;
  }
  .fig-table tr.sum th,
  .fig-table tr.sum td {
    border-top: 1px solid var(--line);
  }
  .aside {
    display: block;
    font-weight: 400;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* Under the line it cites rather than in a column of its own: a fourth
     column put the amounts past the edge of a phone. */
  th .cite {
    display: block;
    margin-top: 2px;
  }
  /* A range breaks after its dash and nowhere else: each end keeps its unit. */
  .fig-table td.wrap {
    white-space: normal;
  }
  .fig-table thead th {
    white-space: normal;
  }
  .cite {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
    white-space: nowrap;
  }
  a.cite {
    text-decoration: none;
    border-bottom: 1px dotted var(--muted);
  }
  .src a,
  section p a,
  .onward a {
    color: var(--real-ink);
  }
  .see {
    margin: 10px 0 0;
  }
  /* The disclosure that a figure is ours, marked the way `/market/` marks it. */
  .ours {
    margin-top: 14px;
    padding-left: 10px;
    border-left: 2px solid var(--erode);
    font-size: var(--fs-meta);
    line-height: 1.55;
    color: var(--muted);
  }
  .onward {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 40px;
  }
  /* A target a thumb can hit: `docs/design.md` §"A thumb gets 44px". */
  .see a,
  .onward a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
</style>
