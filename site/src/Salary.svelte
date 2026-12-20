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
   * and not in storage. Which payload state feeds each figure is decided in
   * `view/salary.js`, never in a `$derived` here.
   */
  import { onMount } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote from "./components/FieldNote.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { payrollNotice } from "./lib/view/payroll.js";
  import { salaryAverages, salaryFlip, salaryPayslip, salaryRates } from "./lib/view/salary.js";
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

  /** The toggle converts in place, so the figures under it do not move. */
  function setBasis(to) {
    if (to === basis) return;
    const flipped = salaryFlip({ payroll, today, pay });
    basis = to;
    typed = flipped.amounts[0] === null ? typed : amountText(flipped.amounts[0], $lang);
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
  <h1>
    <span class="l-bg">Нетна заплата {yearText(rates.year)}: от бруто към нето и обратно</span>
    <span class="l-en">
      Net pay in Bulgaria, {yearText(rates.year)}: from gross to net and back
    </span>
  </h1>
  <p class="lede">
    <span class="l-bg">
      Напиши брутната заплата от договора си и виж колко ти остава на ръка, или нетото, което искаш,
      и виж какво бруто му отговаря. Отдолу е целият фиш, какво плаща работодателят отгоре и
      средните заплати по области и дейности. Всяка ставка е с броя на Държавен вестник, в който е
      обнародвана.
    </span>
    <span class="l-en">
      Type the gross pay on your contract and see what reaches you, or the net you want and see the
      gross it takes. Below it are the whole payslip, what the employer pays on top, and the average
      wages by oblast and by activity. Every rate carries the issue of the State Gazette it was
      published in.
    </span>
  </p>

  <DataLate {notice} inset />

  <!-- 1 ------------------------------------------------------------------ -->
  <section id="calc" aria-labelledby="calc-h">
    <h2 id="calc-h">
      <span class="l-bg">Сметни</span>
      <span class="l-en">Work it out</span>
    </h2>
    <PrivacyLine />
    {#if prerender}
      <noscript>
        <p class="nojs">
          <span class="l-bg">{COPY.noScript.bg}</span>
          <span class="l-en">{COPY.noScript.en}</span>
        </p>
      </noscript>
    {:else}
      <div class="seg basis" role="group" aria-label={t(COPY.basisGroup, $lang)}>
        <button class="segbtn" aria-pressed={basis === "gross"} onclick={() => setBasis("gross")}>
          <span class="l-bg">{COPY.basisGross.bg}</span><span class="l-en">
            {COPY.basisGross.en}
          </span>
        </button>
        <button class="segbtn" aria-pressed={basis === "net"} onclick={() => setBasis("net")}>
          <span class="l-bg">{COPY.basisNet.bg}</span><span class="l-en">{COPY.basisNet.en}</span>
        </button>
      </div>
      <div class="field">
        <label for="salPay">
          <span class="l-bg">{(basis === "gross" ? COPY.grossPay : COPY.netPay).bg}</span>
          <span class="l-en">{(basis === "gross" ? COPY.grossPay : COPY.netPay).en}</span>
          <span class="hint">
            <span class="l-bg">{(basis === "gross" ? COPY.grossPayHint : COPY.netPayHint).bg}</span>
            <span class="l-en">{(basis === "gross" ? COPY.grossPayHint : COPY.netPayHint).en}</span>
          </span>
        </label>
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
      {#if slip}
        <div class="stats answer" aria-live="polite">
          <div class="stat" class:typed={basis === "net"}>
            <strong>{cents(slip.net)}</strong>
            <span class="lbl">{t(COPY.payslipNet, $lang)}</span>
          </div>
          <div class="stat" class:typed={basis === "gross"}>
            <strong>{cents(slip.gross)}</strong>
            <span class="lbl">{t(COPY.payslipGross, $lang)}</span>
          </div>
          <div class="stat">
            <strong>{cents(slip.totalDeductions)}</strong>
            <span class="lbl">
              {t(COPY.payslipDeduct, $lang)} · {pct1(slip.effectiveRatePct)}
            </span>
          </div>
        </div>
        <PayrollNote {note} />
      {:else}
        <p class="note">
          <span class="l-bg">Напиши сума и отдолу ще се попълни целият фиш.</span>
          <span class="l-en">Type an amount and the whole payslip below fills in.</span>
        </p>
      {/if}
    {/if}
  </section>

  <!-- 2 ------------------------------------------------------------------ -->
  <section id="payslip" aria-labelledby="payslip-h">
    <h2 id="payslip-h">
      <span class="l-bg">{COPY.salPayslipK.bg}</span>
      <span class="l-en">{COPY.salPayslipK.en}</span>
    </h2>
    <p>
      <span class="l-bg">
        Осигуровките се удържат от брутната заплата, но върху най-много {euro(
          rates.maxInsurable,
          "bg"
        )} на месец: това е осигурителният таван. Данъкът е {number(
          rates.incomeTaxRatePct,
          0,
          "bg"
        )}% върху остатъка, без таван.
      </span>
      <span class="l-en">
        Contributions come out of the gross pay, but on no more than {euro(
          rates.maxInsurable,
          "en"
        )}
        a month: that is the insurance ceiling. The tax is {number(
          rates.incomeTaxRatePct,
          0,
          "en"
        )}% of what is left, with no ceiling.
      </span>
    </p>
    <div class="scroll" role="region" tabindex="0" aria-label={t(COPY.salPayslipK, $lang)}>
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
  </section>

  <!-- 3 ------------------------------------------------------------------ -->
  <section id="employer" aria-labelledby="employer-h">
    <h2 id="employer-h">
      <span class="l-bg">{COPY.salEmployerK.bg}</span>
      <span class="l-en">{COPY.salEmployerK.en}</span>
    </h2>
    <p>
      <span class="l-bg">
        Работодателят внася още {pct2(rates.employerTotalPct, "bg")} върху същия осигурителен доход, до
        същия таван, плюс вноска за трудова злополука от {range(
          rates.workAccident.minPct,
          rates.workAccident.maxPct,
          (x) => pct2(x, "bg")
        )} според дейността на фирмата. Нищо от това не минава през фиша ти, но е част от цената на труда
        ти.
      </span>
      <span class="l-en">
        The employer pays a further {pct2(rates.employerTotalPct, "en")} on the same insurable income,
        up to the same ceiling, plus a work-accident contribution of {range(
          rates.workAccident.minPct,
          rates.workAccident.maxPct,
          (x) => pct2(x, "en")
        )} depending on what the firm does. None of it is on your payslip, and all of it is part of what
        your job costs.
      </span>
    </p>
    <div class="scroll" role="region" tabindex="0" aria-label={t(COPY.salEmployerK, $lang)}>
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
    {#if rates.cites.workAccident}
      <p class="note">
        <span class="l-bg">
          Вноската за трудова злополука е по {rates.cites.workAccident.provision}: от
          {pct2(rates.workAccident.minPct, "bg")} до {pct2(rates.workAccident.maxPct, "bg")} според икономическата
          дейност на фирмата. Затова сумите с нея са от-до.
        </span>
        <span class="l-en">
          The work-accident contribution is set in {rates.cites.workAccident.provision}: from
          {pct2(rates.workAccident.minPct, "en")} to {pct2(rates.workAccident.maxPct, "en")} depending
          on the firm's economic activity. That is why the sums with it are a range.
        </span>
      </p>
    {/if}
  </section>

  <!-- 4 ------------------------------------------------------------------ -->
  <section id="averages" aria-labelledby="averages-h">
    <h2 id="averages-h">
      <span class="l-bg">Средните заплати, с които да сравниш</span>
      <span class="l-en">The averages to set your pay against</span>
    </h2>
    <p>
      <span class="l-bg">
        НСИ публикува средната брутна заплата по области и по икономически дейности всяко
        тримесечие. Нетото до нея е наша сметка по ставките за {yearText(averages.year)} г.
        {#if slip}Последната колона е твоето нето спрямо него и се смята само на това устройство.{/if}
      </span>
      <span class="l-en">
        NSI publish the average gross wage by oblast and by economic activity every quarter. The net
        beside it is our conversion at the {yearText(averages.year)} rates.
        {#if slip}The last column is your net against it, worked out on this device only.{/if}
      </span>
    </p>

    <h3 id="regions">{t(COPY.salRegionK, $lang)}</h3>
    {@render averageTable(averages.regions, COPY.salRegionK, COPY.salColRegion, "region")}
    {@render nsiLine(averages.regions)}

    <h3 id="sectors">{t(COPY.salSectorK, $lang)}</h3>
    {@render averageTable(averages.sectors, COPY.salSectorK, COPY.salColSector, "sector")}
    {@render nsiLine(averages.sectors)}
    <p class="note">
      <span class="l-bg">{COPY.sectorCoverage.bg}</span>
      <span class="l-en">{COPY.sectorCoverage.en}</span>
    </p>

    <p class="ours">
      <span class="l-bg">
        Нетото е наша сметка: брутната заплата на НСИ без осигуровките и данъка по ставките отгоре.
        Не е средното нето на хората в областта, защото осигуровките спират при тавана и нетото на
        една средна не е средна на нетата. Средната също не казва колко души изкарват под нея.
        <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
      </span>
      <span class="l-en">
        The net is our conversion: NSI's gross less the contributions and tax at the rates above. It
        is not the average net of the people in the oblast, because contributions stop at the
        ceiling and the net of an average is not the average of the nets. Nor does an average say
        how many people earn less than it.
        <a href="/legal/#sources">{COPY.oursMoreK.en} →</a>
      </span>
    </p>
  </section>

  <div class="onward">
    <a href={langHref("/", $lang)}>
      <span class="l-bg">{COPY.salToCalcK.bg} →</span>
      <span class="l-en">{COPY.salToCalcK.en} →</span>
    </a>
    <a href={langHref("/how/", $lang) + "#pay"}>
      <span class="l-bg">Как тежестта се мени със заплатата: числата за България →</span>
      <span class="l-en">How the burden changes with pay: Bulgaria's numbers →</span>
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
  An НСИ table: their gross, our net beside it under a header that says so, and
  the reader's comparison only once there is a reader's figure to compare.
-->
{#snippet averageTable(table, caption, rowHead, kind)}
  <div class="scroll" role="region" tabindex="0" aria-label={t(caption, $lang)}>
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
  }
  /* The lockup `/how/`, `/market/` and `/credit/` give their titles. */
  h1 {
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.12;
    letter-spacing: -0.018em;
    margin: 28px 0 10px;
  }
  .lede {
    font-size: var(--fs-lead);
    color: var(--ink-2);
    max-width: var(--measure);
    margin: 0 0 8px;
  }
  section {
    margin-top: 40px;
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
  /* The field, at the calculator's own width rather than the page's: a salary
     box 760px wide puts the digits a desk away from the label that names them. */
  .field {
    max-width: 22rem;
    margin: 14px 0 4px;
  }
  .basis {
    margin-top: 4px;
  }
  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 22px;
    margin: 18px 0 10px;
  }
  /* Hung from a rule, as on `/credit/` (`docs/site.md` §"A figure is hung from
     a rule, not drawn in a box"). */
  .stat {
    flex: 1 1 10rem;
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-top: 2px solid var(--line);
    padding-top: 11px;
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
  .stat .lbl {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    line-height: 1.35;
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
  .onward a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
</style>
