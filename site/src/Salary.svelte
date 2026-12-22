<script>
  /**
   * `/salary/`: gross to net and back, the payslip line by line, what the
   * employer pays on top, and the published averages a pay is read against.
   *
   * A subject page built like `/credit/`, with one difference: it has a field.
   * What a published payload decides is prerendered: the rates, the acts they
   * are printed in, the two НСИ tables, and the payslip of НСИ's average gross,
   * labelled as the example it is, so the page never opens onto a blank. The
   * box stays empty (P7), what the reader types is computed only in their tab,
   * and the field is not served at all to a reader without scripts.
   *
   * The amount never goes in the URL, where a salary would be kept in the
   * browser's history and sent on with the link. It is stored across a language
   * switch (`stores.js#carryAcrossLanguage`), and past that only for a reader
   * who ticks the box under it (`stores.js#keepPay`). Which payload state feeds
   * each figure is decided in `view/salary.js`, never in a `$derived` here.
   */
  import { onMount } from "svelte";
  import {
    keepPay,
    keptPay,
    lang,
    langHref,
    offerToLanguageSwitch,
    rememberInputs,
    takeCarriedPay,
    whenInputsChange,
  } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import DataLate from "./components/DataLate.svelte";
  import WageMap from "./components/WageMap.svelte";
  import FieldNote from "./components/FieldNote.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import RememberInputs from "./components/RememberInputs.svelte";
  import { scrollCue } from "./lib/scrollCue.js";
  import { typing } from "./lib/typing.js";
  import { COPY, SECTOR_HINTS, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { convertPay, labelFrom, payrollNotice } from "./lib/view/payroll.js";
  import { nextSort, sortedBy } from "./lib/sort.js";
  import {
    minimumWageNet,
    payRules,
    payrollWithRelief,
    rulesChange,
    salaryAverages,
    salaryFlip,
    salaryPresets,
    salaryRates,
    salaryShown,
    salarySources,
    salarySplit,
  } from "./lib/view/salary.js";
  import {
    amountText,
    dateLong,
    dateShort,
    euro,
    httpUrl,
    integer,
    number,
    parseAmount,
    periodMonths,
    spaced,
    unreadable,
    yearText,
  } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  // Neither is known at build: which payloads are late, and which day's law
  // applies, are the reader's clock to decide (`Credit.svelte`).
  let notice = $state(null);
  const today = prerender ? "" : sofiaDay(Date.now());

  onMount(async () => {
    if (!payloads) data = await loadAll("salary");
    notice = dataNotice({ age: dataAge(data, payloadsFor("salary")), ready: true });
  });

  // Opens on gross: the contract figure is the one a reader has on paper.
  let basis = $state("gross");
  let typed = $state("");
  const amount = $derived(parseAmount(typed));
  const pay = $derived({ basis, amounts: [amount] });
  const fieldNote = $derived(
    unreadable(typed, parseAmount) ? COPY.fieldNotNumber : amount === 0 ? COPY.fieldPayZero : null
  );

  // While next year's set is printed and has not started, a reader can still ask
  // for the one their payslip follows. Everything below works from this one.
  let oldRules = $state(false);
  // Whether the relief for lost working capacity is theirs. It says something
  // about their health, so it is stored nowhere, not even for the other language.
  let telk = $state(false);
  const reliefRows = $derived(data.taxRules?.disability_relief ?? []);
  const own = $derived(
    payrollWithRelief({ payroll: data.payroll ?? null, relief: reliefRows, on: telk })
  );
  const law = $derived(payRules({ payroll: own, today, old: oldRules }));
  const payroll = $derived(law.payroll);
  const everyones = $derived(
    telk ? payRules({ payroll: data.payroll ?? null, today, old: oldRules }).payroll : payroll
  );
  const rules = $derived(law.rules);
  const rates = $derived(salaryRates({ payroll, today }));
  const sources = $derived(salarySources(rates.cites));
  const shown = $derived(
    salaryShown({ payroll, sectorSalary: data.sectorSalary ?? null, today, pay })
  );
  const slip = $derived(shown.slip);
  // The example is the reader's cue and never their comparison: `averages` is
  // handed what they typed, and nothing until they have.
  const example = $derived(shown.example);
  const averages = $derived(
    salaryAverages({
      regionSalary: data.regionSalary ?? null,
      sectorSalary: data.sectorSalary ?? null,
      payroll: everyones,
      own: payroll,
      today,
      pay,
      lang: $lang,
    })
  );
  const note = $derived(payrollNotice(payroll, today));
  const change = $derived(rulesChange({ payroll: own, today, gross: slip?.gross }));
  const presets = $derived(
    salaryPresets({ payroll, sectorSalary: data.sectorSalary ?? null, today })
  );
  // Everybody's, so a tick for a TELK decision does not move it.
  const minimum = $derived(minimumWageNet({ payroll: everyones, today }));
  // A month or a year of the same payslip, for the answer and the bar; the
  // tables under them stay a month's, as a payslip is.
  let months = $state(1);
  const split = $derived(salarySplit(slip, months));

  // What the other language's page held a moment ago, before anything is drawn.
  const carried = prerender ? null : takeCarriedPay();
  if (carried) {
    oldRules = carried.oldRules;
    basis = carried.basis;
    typed = amountText(carried.amount, $lang);
    months = carried.months;
  }

  /** The pay this device was asked to keep, on the side it was typed on. */
  function recall(kept) {
    if (!kept) return;
    basis = kept.basis;
    typed = amountText(kept.amounts[0], $lang);
  }
  if (!prerender && !carried) recall(keptPay());
  $effect(() => whenInputsChange((saved) => recall(keptPay(saved))));
  // What is typed, and neither a published figure put in the box nor a flip.
  const keep = () => keepPay({ basis, amount }, (pay) => convertPay(pay, everyones));
  $effect(() =>
    offerToLanguageSwitch(() => (amount > 0 ? { basis, amount, months, oldRules } : null), "salary")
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

  // Both tables open on the best paid, and each column head turns its own table
  // round: by name is how a reader finds the place they live in.
  const sorts = $state({
    region: { key: "gross", dir: "desc" },
    sector: { key: "gross", dir: "desc" },
  });
  const SORT_BY = {
    name: (row) => row.said[$lang],
    gross: (row) => row.gross,
    net: (row) => row.net,
  };
  /** The words people use for an activity, НСИ's own name for it under them. */
  const activity = (row) => {
    const named = { bg: spaced(row.bg), en: spaced(row.en) };
    const hint = row.total ? COPY.salRowCountry : SECTOR_HINTS[row.key];
    return hint?.bg ? { ...row, said: hint, official: named } : { ...row, said: named };
  };
  const tables = $derived({
    region: averages.regions.rows.map((row) => ({
      ...row,
      said: { bg: row.name, en: row.name },
    })),
    sector: averages.sectors.rows.map(activity),
  });
  /** The country's own row stays first however the rest are ordered. */
  const inOrder = (kind) => {
    const { key, dir } = sorts[kind];
    const rows = tables[kind];
    return [
      ...rows.filter((r) => r.total),
      ...sortedBy(
        rows.filter((r) => !r.total),
        SORT_BY[key],
        dir,
        $lang
      ),
    ];
  };
  // How much of a table a phone opens on: all 28 области and 19 activities are
  // four screens of it, and a desk has them side by side.
  const PHONE_ROWS = 10;
  const whole = $state({ region: false, sector: false });
  const topGross = (kind) => Math.max(...tables[kind].map((r) => r.gross), 0);

  const cents = (x, l = $lang) => euro(x, l, 2);
  const pct2 = (x, l = $lang) => `${number(x, 2, l)}%`;
  const pct1 = (x, l = $lang) => `${number(x, 1, l)}%`;
  /** Whole euro where the figure is one, cents where it is not. */
  const sum = (x, l = $lang) => euro(x, l, Number.isInteger(x) ? 0 : 2);
  const range = (low, high, fmt) => (low === high ? fmt(low) : `${fmt(low)}–${fmt(high)}`);

  const LINE_LABEL = {
    pension: COPY.salLinePension,
    pension2: COPY.salLinePension2,
    sicknessMaternity: COPY.salLineSickness,
    unemployment: COPY.salLineUnemp,
    health: COPY.salLineHealth,
  };
  // The statute's name for the same line, as the reader's own payslip has it.
  const LINE_LAW = {
    pension: COPY.payslipPension,
    pension2: COPY.payslipPension2,
    sicknessMaternity: COPY.payslipSickness,
    unemployment: COPY.payslipUnemp,
    health: COPY.payslipHealth,
  };
  /** What an act in a source line is cited for, and the articles named there. */
  const CITED_FOR = {
    social: COPY.salOfSocial,
    health: COPY.salOfHealth,
    ceiling: COPY.salOfCeiling,
    tax: COPY.salOfTax,
    relief: COPY.salOfRelief,
    accident: COPY.salOfAccident,
  };
  const ACT = {
    kso6: COPY.salActKso6,
    kso157: COPY.salActKso157,
    zzo40: COPY.salActZzo40,
    nzok2: COPY.salActNzok2,
  };
  const GAP_LABEL = { above: COPY.salGapAbove, below: COPY.salGapBelow, equal: COPY.salGapEqual };
  const PRESET_LABEL = {
    minWage: COPY.salPresetMinWage,
    average: COPY.salPresetAverage,
  };
  const CHANGE = {
    same: COPY.salChangeSame,
    more: COPY.salChangeMore,
    less: COPY.salChangeLess,
    cap: COPY.salChangeCap,
    minWage: COPY.salChangeMinWage,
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
    <span class="l-bg">Калкулатор за нетна заплата {yearText(rates.year)}</span>
    <span class="l-en">Net salary calculator for Bulgaria, {yearText(rates.year)}</span>
  </h1>
  <p class="lede">
    <span class="l-bg">{COPY.salLede.bg}</span>
    <span class="l-en">{COPY.salLede.en}</span>
  </p>

  <DataLate {notice} inset />

  <!-- 1 ------------------------------------------------------------------ -->
  <!-- The tool is the first screen: the box and the published figures that
       fill it, then the answer, beside them on a desk. The served page holds
       the box's height, so the bundle does not push the answer down. -->
  <section id="calc" class="desk" aria-labelledby="salary-h">
    <div class="say" class:hold={prerender} use:typing>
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
              <span class="l-bg">{COPY.salField.bg}</span>
              <span class="l-en">{COPY.salField.en}</span>
            </label>
            <div class="seg basis" role="group" aria-label={t(COPY.basisGroup, $lang)}>
              <!-- In the order every page has them, whichever is on. -->
              <button class="segbtn" aria-pressed={basis === "net"} onclick={() => setBasis("net")}>
                <span class="l-bg">{COPY.salBasisNet.bg}</span><span class="l-en">
                  {COPY.salBasisNet.en}
                </span>
              </button>
              <button
                class="segbtn"
                aria-pressed={basis === "gross"}
                onclick={() => setBasis("gross")}
              >
                <span class="l-bg">{COPY.basisGross.bg}</span><span class="l-en">
                  {COPY.basisGross.en}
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
              value={typed}
              oninput={(e) => {
                typed = e.currentTarget.value;
                keep();
              }}
              aria-invalid={fieldNote ? "true" : undefined}
              aria-describedby={fieldNote ? "salPay-note" : undefined}
            />
          </span>
          <FieldNote id="salPay-note" copy={fieldNote} />
        </div>
      {/if}
    </div>

    <!-- Always drawn. Until there is an amount it is НСИ's average, and says
         so over the figure, so nobody takes the example's net for their own. -->
    <div class="show">
      {#if split}
        <div class="result" class:answer={!example} class:example>
          {#if rules}
            <div class="rules">
              <p>{@render rulesSaid()}</p>
              <!-- The served page has nothing to switch with. -->
              {#if !prerender}
                <div class="seg years" role="group" aria-label={t(COPY.salRulesK, $lang)}>
                  {#each [false, true] as old (old)}
                    {@const year = yearText(old ? rules.years.now : rules.years.next)}
                    <button
                      class="segbtn"
                      aria-label={t(COPY.salRulesYear, $lang, { year })}
                      aria-pressed={oldRules === old}
                      onclick={() => (oldRules = old)}
                    >
                      {year}
                    </button>
                  {/each}
                </div>
              {/if}
            </div>
          {/if}
          {#if example}
            <p class="whose">
              {t(COPY.salExample, $lang, {
                source: t(COPY.salPresetNsi, $lang, {
                  period: periodMonths(example.refPeriod, $lang),
                }),
              })}
              {#if !prerender}<JumpTo to="salPay">{t(COPY.salEgYours, $lang)}</JumpTo>{/if}
            </p>
          {/if}
          <div class="head">
            <p class="says" aria-live="polite">
              <span class="ask-line">
                {t(slip.basis === "net" ? COPY.salSaysGross : COPY.salSaysNet, $lang, {
                  gross: sum(split.gross),
                  net: sum(split.net),
                  per: t(months === 12 ? COPY.salPerYear : COPY.salPerMonth, $lang),
                })}
              </span>
              <strong>{cents(slip.basis === "net" ? split.gross : split.net)}</strong>
            </p>
            {#if !prerender}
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
            {/if}
          </div>
          {#if change}
            <p class="change">
              {t(CHANGE[change.kind], $lang, {
                gross: sum(change.gross),
                diff: cents(change.diff),
                from: dateLong(change.from, $lang),
                now: sum(change.caps.now),
                next: sum(change.caps.next),
              })}
            </p>
          {/if}
          {@render costBar(split)}
          <!-- Under the sums it moves: the phone's first screen is the answer's. -->
          {#if reliefRows.length && !prerender}
            <div class="telk">
              <label>
                <input type="checkbox" bind:checked={telk} />
                <span class="l-bg">{COPY.salTelk.bg}</span>
                <span class="l-en">{COPY.salTelk.en}</span>
              </label>
              {#if slip.relief}
                <p>
                  {t(COPY.salTelkTax, $lang, {
                    less: sum(slip.reliefTax * months),
                    per: t(months === 12 ? COPY.salPerYear : COPY.salPerMonth, $lang),
                  })}
                </p>
              {/if}
            </div>
          {/if}
          <!-- The year ahead is said over the answer, with its switch. -->
          <PayrollNote note={{ lag: note.lag }} />
        </div>
      {/if}
    </div>
    <!-- What fills the box, once what it says is answered. -->
    <div class="more" class:hold={prerender}>
      {#if !prerender}
        {#if typed || $rememberInputs}<RememberInputs onkeep={keep} />{/if}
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
                  <span class="pl">
                    {(p.key === "minWage"
                      ? labelFrom(PRESET_LABEL[p.key], note)
                      : PRESET_LABEL[p.key])[$lang]}
                  </span>
                  <span class="pv">{sum(p.gross)}</span>
                  <span class="pn">{t(COPY.salPresetNet, $lang, { net: cents(p.net) })}</span>
                </button>
              </li>
            {/each}
          </ul>
          {@render source(
            [{ of: null, acts: presets.map((p) => p.cite).filter(Boolean) }],
            presets.find((p) => p.refPeriod)
          )}
        {/if}
      {/if}
      <PrivacyLine />
    </div>
  </section>

  <div class="pair">
    <!-- 2 ---------------------------------------------------------------- -->
    <section id="payslip" aria-labelledby="payslip-h">
      <h2 id="payslip-h">
        <span class="l-bg">{COPY.salPayslipK.bg}</span>
        <span class="l-en">{COPY.salPayslipK.en}</span>
      </h2>
      {#if rules}<p class="under">{@render rulesSaid()}</p>{/if}
      <p class="intro">
        {t(COPY.salPayslipIntro, $lang, {
          rate: pct2(rates.employeeTotalPct),
          cap: euro(rates.maxInsurable, $lang),
          tax: number(rates.incomeTaxRatePct, 0, $lang),
        })}
      </p>
      <div
        class="scroll"
        role="region"
        tabindex="0"
        aria-label={t(COPY.salPayslipK, $lang)}
        use:scrollCue
      >
        <table class="fig-table">
          {@render columns()}
          <tbody>
            {#if slip}
              <tr>
                <th scope="row">
                  {t(COPY.salRowGross, $lang)}
                  {#if slip.insuranceCapped}
                    <span class="aside">
                      {t(COPY.salCapped, $lang, { cap: euro(slip.maxInsurable, $lang) })}
                    </span>
                  {/if}
                </th>
                <td class="num"></td>
                <td class="num">{cents(slip.gross)}</td>
              </tr>
            {/if}
            {#each rates.lines as line, i (line.key)}
              <tr>
                <th scope="row">
                  {t(LINE_LABEL[line.key], $lang)}
                  <span class="aside">{t(LINE_LAW[line.key], $lang)}</span>
                </th>
                <td class="num">{pct2(line.employeePct)}</td>
                {#if slip}<td class="num">{cents(slip.lines[i].amount)}</td>{/if}
              </tr>
            {/each}
            <tr class="sum">
              <th scope="row">{t(COPY.salRowInsurance, $lang)}</th>
              <td class="num">{pct2(rates.employeeTotalPct)}</td>
              {#if slip}<td class="num">{cents(slip.insurance)}</td>{/if}
            </tr>
            <tr>
              <th scope="row">
                {t(COPY.salRowTax, $lang)}
                {#if slip}
                  <span class="aside">
                    {t(slip.relief ? COPY.salTaxOnRelief : COPY.salTaxOn, $lang, {
                      taxable: cents(slip.taxable),
                      taxed: cents(slip.taxable - slip.relief),
                      relief: cents(slip.relief),
                    })}
                  </span>
                {/if}
              </th>
              <td class="num">{pct2(rates.incomeTaxRatePct)}</td>
              {#if slip}<td class="num">{cents(slip.tax)}</td>{/if}
            </tr>
            {#if slip}
              <tr class="sum">
                <th scope="row">{t(COPY.salRowDeduct, $lang)}</th>
                <td class="num">{pct2(slip.effectiveRatePct)}</td>
                <td class="num">{cents(slip.totalDeductions)}</td>
              </tr>
              <tr class="mark">
                <th scope="row">{t(COPY.salRowNet, $lang)}</th>
                <td class="num"></td>
                <td class="num">{cents(slip.net)}</td>
              </tr>
            {/if}
          </tbody>
        </table>
      </div>
      {@render source(sources.payslip)}
      <details class="method">
        <summary>
          <span class="l-bg">{COPY.mktHowMade.bg}</span>
          <span class="l-en">{COPY.mktHowMade.en}</span>
        </summary>
        <p class="note">
          <span class="l-bg">
            Сметнато е по ставките за {yearText(rates.year)} г. за хора, родени след 1959 г., на работа
            от трета категория труд. {telk ? "Други данъчни" : "Данъчни"} облекчения, болнични и извънреден
            труд не са сметнати. Закръглен е общият сбор, а редовете са нагласени да дават точно него.
            Затова някой ред може да се различава от своя процент с по-малко от цент.
            {#if rates.cites.ceiling?.provision}Границата от {euro(rates.maxInsurable, "bg")},
              максималният осигурителен доход, е в {rates.cites.ceiling.provision}.{/if}
            КСО е Кодексът за социално осигуряване, ЗЗО е Законът за здравното осигуряване, а ЗБНЗОК е
            Законът за бюджета на Здравната каса.
          </span>
          <span class="l-en">
            Worked out at the {yearText(rates.year)} rates for people born after 1959 in third-category
            work. {telk ? "Other tax" : "Tax"} reliefs, sick leave and overtime are not counted. The total
            is what is rounded, and its lines are fitted to add up to it exactly, so a line can be off
            its own percentage by less than a cent.
            {#if rates.cites.ceiling?.provision}The {euro(rates.maxInsurable, "en")} limit, the maximum
              insurable income, is set in {rates.cites.ceiling.provision}.{/if}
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

    <!-- 3 ---------------------------------------------------------------- -->
    <section id="employer" aria-labelledby="employer-h">
      <h2 id="employer-h">
        <span class="l-bg">{COPY.salEmployerK.bg}</span>
        <span class="l-en">{COPY.salEmployerK.en}</span>
      </h2>
      {#if rules}<p class="under">{@render rulesSaid()}</p>{/if}
      <p class="intro">
        <span class="l-bg">{COPY.salEmployerIntro.bg}</span>
        <span class="l-en">{COPY.salEmployerIntro.en}</span>
      </p>
      <div
        class="scroll"
        role="region"
        tabindex="0"
        aria-label={t(COPY.salEmployerK, $lang)}
        use:scrollCue
      >
        <table class="fig-table">
          {@render columns()}
          <tbody>
            {#if slip}
              <tr>
                <th scope="row">{t(COPY.salRowGross, $lang)}</th>
                <td class="num"></td>
                <td class="num">{cents(slip.gross)}</td>
              </tr>
            {/if}
            <tr>
              <th scope="row">
                {t(COPY.salEmployerSocial, $lang)}
                <span class="aside">{t(COPY.salEmployerSocialLaw, $lang)}</span>
              </th>
              <td class="num">{pct2(rates.employerTotalPct)}</td>
              {#if slip}<td class="num">{cents(slip.employer.social)}</td>{/if}
            </tr>
            <tr>
              <th scope="row">
                {t(COPY.salWorkAccident, $lang)}
                <span class="aside">{t(COPY.salWorkAccidentLaw, $lang)}</span>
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
                <th scope="row">
                  {t(COPY.salLabourCost, $lang)}
                  {@render upTo(slip.employer.labourCostLow, slip.employer.labourCostHigh, "aside")}
                </th>
                <td class="num"></td>
                <td class="num">{cents(slip.employer.labourCostLow)}</td>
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
      {@render source(sources.employer)}
      <details class="method">
        <summary>
          <span class="l-bg">{COPY.mktHowMade.bg}</span>
          <span class="l-en">{COPY.mktHowMade.en}</span>
        </summary>
        <p class="note">
          <span class="l-bg">
            Осигуровките спират на същата граница от {euro(rates.maxInsurable, "bg")}.
            {#if rates.cites.workAccident}
              Вноската за злополуки е по {rates.cites.workAccident.provision}: от
              {pct2(rates.workAccident.minPct, "bg")} до {pct2(rates.workAccident.maxPct, "bg")} според
              дейността на фирмата. Общата сума е с по-ниската.
            {/if}
          </span>
          <span class="l-en">
            The contributions stop at the same {euro(rates.maxInsurable, "en")} limit.
            {#if rates.cites.workAccident}
              The one for accidents is set in {rates.cites.workAccident.provision}: from
              {pct2(rates.workAccident.minPct, "en")} to {pct2(rates.workAccident.maxPct, "en")}
              depending on what the firm does. The total is with the lower one.
            {/if}
          </span>
        </p>
      </details>
    </section>
  </div>

  <!-- 4 ------------------------------------------------------------------ -->
  {#if minimum}
    <section id="min-wage" aria-labelledby="min-wage-h">
      <h2 id="min-wage-h">
        <span class="l-bg">{t(COPY.salMinWageK, "bg", { year: yearText(rates.year) })}</span>
        <span class="l-en">{t(COPY.salMinWageK, "en", { year: yearText(rates.year) })}</span>
      </h2>
      {#if rules}<p class="under">{@render rulesSaid()}</p>{/if}
      <p class="intro">
        {t(COPY.salMinWageSays, $lang, { gross: sum(minimum.gross), net: cents(minimum.net) })}
      </p>
      {@render source([{ of: null, acts: [rates.cites.minWage].filter(Boolean) }])}
    </section>
  {/if}

  <!-- 5 ------------------------------------------------------------------ -->
  <section id="averages" aria-labelledby="averages-h">
    <h2 id="averages-h">
      <span class="l-bg">{COPY.salAveragesK.bg}</span>
      <span class="l-en">{COPY.salAveragesK.en}</span>
    </h2>
    <p class="intro">
      <span class="l-bg">{COPY.salAveragesIntro.bg}</span>
      <span class="l-en">{COPY.salAveragesIntro.en}</span>
    </p>
    <div class="pair">
      <div>
        <h3 id="regions">{t(COPY.salRegionK, $lang)}</h3>
        <WageMap regionSalary={data.regionSalary} />
        {@render averageTable(averages.regions, COPY.salRegionK, COPY.salColRegion, "region")}
        {@render nsiLine(averages.regions)}
      </div>
      <div>
        <h3 id="sectors">{t(COPY.salSectorK, $lang)}</h3>
        {@render averageTable(averages.sectors, COPY.salSectorK, COPY.salColSector, "sector")}
        {@render nsiLine(averages.sectors)}
      </div>
    </div>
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
          Сумата на ръка е брутната заплата на НСИ без осигуровките и данъка по ставките за
          {yearText(averages.year)} г. Не е средното, което хората там взимат: осигуровките спират на
          {euro(rates.maxInsurable, "bg")} и за високите заплати излиза друго. Колоната с твоята заплата
          се смята само на това устройство.
          <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
        </span>
        <span class="l-en">
          The take-home figure is NSI's gross less the contributions and tax at the
          {yearText(averages.year)} rates. It is not the average people there take home: contributions
          stop at {euro(rates.maxInsurable, "en")}, so high wages come out differently. The column
          with your pay is worked out on this device only.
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

<!-- Which set the figures are under, in the weeks two of them are printed. -->
{#snippet rulesSaid()}
  {rules.old
    ? t(COPY.salRulesNow, $lang, { until: dateLong(rules.until, $lang) })
    : t(COPY.payrollAheadShort, $lang, { from: dateLong(rules.from, $lang) })}
{/snippet}

{#snippet columns()}
  <thead>
    <tr>
      <th scope="col">{t(COPY.salColItem, $lang)}</th>
      <th scope="col" class="num">{t(COPY.salColRate, $lang)}</th>
      {#if slip}<th scope="col" class="num">{t(COPY.salColAmount, $lang)}</th>{/if}
    </tr>
  </thead>
{/snippet}

<!--
  Who published the figures over it: what is cited, then its acts
  (`view/salary.js#salarySources`). One line for a table rather than one a row,
  which reads as a table of laws.
-->
{#snippet source(cited, nsi = null)}
  {#if cited.length || nsi}
    <p class="src">
      {t(COPY.salSource, $lang)}
      {#each cited as { of, acts } (of)}
        {#if acts.length}
          <span class="act" data-of={of}>
            {#if of}{t(CITED_FOR[of], $lang, { cap: euro(rates.maxInsurable, $lang) })}:{/if}
            {#each acts as c, i (i)}{i ? "; " : ""}{@render cite(c)}{/each}
          </span>
        {/if}
      {/each}
      {#if nsi}
        {@const href = httpUrl($lang === "bg" ? nsi.sourceUrlBg : nsi.sourceUrl)}
        {@const said = t(COPY.salPresetNsi, $lang, { period: periodMonths(nsi.refPeriod, $lang) })}
        {#if href}
          <a class="cite" {href} rel="noopener">{said} ↗</a>
        {:else}
          <span class="cite">{said}</span>
        {/if}
      {/if}
    </p>
  {/if}
{/snippet}

<!--
  One act: a named article as it is, or the issue and its year with the full day
  and the provision in the title. A figure with no citation in the payload gets nothing
  rather than the gazette's landing page passed off as its source.
-->
{#snippet cite(c)}
  {#if c}
    {@const l = $lang}
    {@const label = c.act
      ? t(ACT[c.act], l, { year: yearText(c.year) })
      : t(COPY.salCiteDv, l, { issue: integer(c.issue, l), year: yearText(c.year) })}
    {@const title = c.act
      ? undefined
      : [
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

<!-- The cost of the job at ТЗПБ's dear end, beside the one the parts add up to. -->
{#snippet upTo(low, high, kind)}
  {#if high > low}
    <span class={kind}>{t(COPY.salPartUpTo, $lang, { high: cents(high) })}</span>
  {/if}
{/snippet}

<!--
  The cost of the job as one bar and the sum under it: what is taken home, then
  the three things that are not. Drawn at ТЗПБ's cheap end with the dear end
  beside the total (`view/salary.js#salarySplit`), and the bar's
  label says every amount and share for a reader who cannot see it.
-->
{#snippet costBar(sp)}
  {@const l = $lang}
  {@const period = t(sp.months === 12 ? COPY.salPerYear : COPY.salPerMonth, l)}
  {@const part = Object.fromEntries(sp.parts.map((x) => [x.key, x]))}
  <figure class="cost">
    <figcaption>
      {t(COPY.salOf100, l, {
        n: euro(100, l),
        net: range(sp.netOf100[0], sp.netOf100[1], (x) => euro(x, l)),
      })}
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
          <span class="kv">{cents(x.amount, l)}</span>
          <span class="kl">
            {t(PART_LABEL[x.key], l)}
          </span>
        </li>
      {/each}
      <li class="whole">
        <span class="kv">{cents(sp.labourCost, l)}</span>
        <span class="kl">
          {t(COPY.salPartTotal, l)}
          {@render upTo(sp.labourCost, sp.labourCostHigh, "upto")}
        </span>
      </li>
    </ul>
  </figure>
{/snippet}

<!--
  An НСИ table: their gross with a bar as long as it is, our net beside it
  under a header that says so, and the reader's comparison only once there is
  a reader's figure to compare. Every head but the reader's sorts, in the
  pattern `/market/`'s city table keeps (`Market.svelte#sortHead`).
-->
{#snippet averageTable(table, caption, rowHead, kind)}
  {@const top = topGross(kind)}
  {@const compares = table.rows.some((row) => row.gap)}
  <div class="scroll" role="region" tabindex="0" aria-label={t(caption, $lang)} use:scrollCue>
    <table class="fig-table avg">
      <caption class="sr">{t(caption, $lang)}, {periodMonths(table.refPeriod, $lang)}</caption>
      <thead>
        <tr>
          {@render sortHead(kind, "name", rowHead, "asc")}
          {@render sortHead(kind, "gross", COPY.salColGross, "desc")}
          {@render sortHead(kind, "net", COPY.salColNet, "desc")}
          {#if compares}<th scope="col" class="num you">{t(COPY.salColYou, $lang)}</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each inOrder(kind) as row, i (row.code ?? row.key)}
          <tr class:mark={row.total} class:rest={i >= PHONE_ROWS && !whole[kind] && !prerender}>
            <th scope="row">
              <span class="said">{row.said[$lang]}</span>
              {#if row.official}<span class="aside">{row.official[$lang]}</span>{/if}
            </th>
            <td class="num len" style="--m: {(row.gross / top).toFixed(3)}">
              {euro(row.gross, $lang)}
            </td>
            <td class="num">{euro(row.net, $lang)}</td>
            {#if compares}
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
  {#if !prerender && !whole[kind] && table.rows.length > PHONE_ROWS}
    <button type="button" class="all" onclick={() => (whole[kind] = true)}>
      {t(COPY.salShowAll, $lang, { n: table.rows.filter((r) => !r.total).length })}
    </button>
  {/if}
{/snippet}

{#snippet sortHead(kind, key, label, first)}
  {@const sort = sorts[kind]}
  <th
    scope="col"
    class={first === "asc" ? "" : "num"}
    aria-sort={sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
  >
    <!-- The served page has nothing to sort with. -->
    {#if prerender}
      {t(label, $lang)}
    {:else}
      <button
        type="button"
        class="sort"
        data-prints
        onclick={() => (sorts[kind] = nextSort(sort, key, first))}
      >
        <span>{t(label, $lang)}</span>
        <span class="dir" aria-hidden="true">
          {sort.key !== key ? "↕" : sort.dir === "asc" ? "↑" : "↓"}
        </span>
      </button>
    {/if}
  </th>
{/snippet}

{#snippet nsiLine(table)}
  {@const href = httpUrl($lang === "bg" ? table.sourceUrlBg : table.sourceUrl)}
  <p class="src">
    {t(COPY.salSource, $lang)}
    {#if href}
      <a class="cite" {href} rel="noopener">
        {t(COPY.salPresetNsi, $lang, { period: periodMonths(table.refPeriod, $lang) })} ↗
      </a>
    {:else}
      <span class="cite">
        {t(COPY.salPresetNsi, $lang, { period: periodMonths(table.refPeriod, $lang) })}
      </span>
    {/if}
    {#if table.isPreliminary}<span>{t(COPY.salPrelim, $lang)}</span>{/if}
  </p>
{/snippet}

<SiteFooter page="salary" />

<style>
  .salary {
    padding-bottom: 64px;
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
    margin: 16px 0 0;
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
  /* What the box comes to, and the two buttons with their source lines, so what
     is under each is served where the bundle leaves it. */
  .say.hold {
    min-height: 6.5rem;
  }
  .more.hold {
    min-height: 11rem;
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
  /* The label and the switch that says which pay, on one row while both fit
     it. The switch clips what overflows it, so squeezed it would hide «на
     ръка» rather than wrap: at 200% text it goes under the label instead. */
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
  .telk {
    margin-top: 14px;
    padding-top: 8px;
    border-top: 1px solid var(--line);
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .telk label {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0;
    font-size: inherit;
    font-weight: 400;
    cursor: pointer;
  }
  .telk input {
    flex: none;
    width: 15px;
    height: 15px;
    margin: 0;
    accent-color: var(--real);
    cursor: pointer;
  }
  .telk p {
    margin: 4px 0 0;
  }
  @media (pointer: coarse) {
    .telk {
      padding-top: 0;
    }
    .telk label {
      min-height: 44px;
    }
    .telk p {
      margin-top: 0;
    }
  }
  /* Two to a row, and one under the other at 200% text on a phone, where two
     would push the page sideways. */
  .presets {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
    gap: 6px;
    list-style: none;
    padding: 0;
    margin: 0 0 6px;
  }
  .presets li {
    display: grid;
    min-width: 0;
  }
  /* A published figure, not a suggestion: the amount in figures, its name over
     it, what it leaves under it, and a target a thumb can hit. */
  .preset {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-height: 44px;
    padding: 6px 7px;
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
  .preset .pl,
  .preset .pn {
    font-size: var(--fs-fine);
    line-height: 1.25;
    color: var(--ink-2);
  }
  /* The amounts sit on one line across the two, whichever name wraps. */
  .preset .pl {
    flex: 1;
  }
  .preset .pv {
    font-family: var(--mono);
    font-size: var(--fs-body);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .preset .pn {
    letter-spacing: -0.01em;
  }
  .more :global(.remember) {
    margin: 0 0 10px;
  }
  .more .src {
    margin-bottom: 22px;
  }
  .src {
    margin: 0 0 12px;
    font-size: var(--fs-fine);
    line-height: 1.5;
    color: var(--muted);
  }
  /* The answer: whose pay it is, the sentence, and the figure that ends it. */
  .result {
    border-top: 2px solid var(--ink);
    padding-top: 10px;
  }
  .example {
    border-top-color: var(--line);
  }
  /* Which year's rules, and the switch between two of them on one row. */
  .rules {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    margin-bottom: 8px;
  }
  .rules p {
    flex: 1 1 11rem;
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.35;
    font-weight: 600;
  }
  .rules .seg {
    flex: none;
  }
  .change {
    margin: 10px 0 0;
    font-size: var(--fs-meta);
    line-height: 1.45;
  }
  .under {
    margin: 0 0 4px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .whose {
    max-width: none;
    margin: 0 0 6px;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 6px 16px;
  }
  .says {
    flex: 1 1 14rem;
    margin: 0;
  }
  .ask-line {
    display: block;
    font-size: var(--fs-lead);
    line-height: 1.35;
    color: var(--ink-2);
  }
  .says strong {
    display: block;
    /* Held to the phone's width at 200% text, where a year's pay in one word
       would leave its card. Nothing at 100% is wide enough to reach it. */
    font-size: min(var(--fs-hero), 14vw);
    line-height: 1.05;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
  }
  .period {
    flex: 0 1 auto;
    flex-wrap: wrap;
  }
  /* On a phone the figure is the line after the box, over the keyboard, and
     what qualifies it or fills the box comes under it. The wrappers dissolve so
     `order` can reach past them (`card.css` §".m-col"), and the two switches,
     which change the same figure, share a row. */
  @media screen and (max-width: 63.99em) {
    #calc {
      display: flex;
      flex-wrap: wrap;
      gap: 0 12px;
    }
    .show,
    .result,
    .head,
    .rules {
      display: contents;
    }
    #calc > :is(.say, .more),
    .result > :global(*),
    .says,
    .rules p {
      flex: 1 0 100%;
    }
    .example .whose,
    .answer .says {
      border-top: 2px solid var(--ink);
      padding-top: 10px;
    }
    .example .whose {
      border-color: var(--line);
    }
    .period,
    .rules .seg {
      flex: 0 1 auto;
      margin-top: 8px;
    }
    .rules .seg {
      order: 1;
    }
    .rules p {
      order: 2;
      margin: 8px 0 10px;
    }
    .more {
      order: 3;
      margin-top: 4px;
    }
    .result > :global(:not(.whose, .head, .rules)) {
      order: 4;
    }
  }
  /* The cost of the job as one bar. Green is what stays with the worker and
     red what leaves, as on every figure on the site; the employer's share is
     told from the worker's by its hatch, as `LabourCostChart` tells it. */
  .cost {
    margin: 12px 0 8px;
  }
  .cost figcaption {
    font-size: var(--fs-body);
    line-height: 1.4;
    margin-bottom: 8px;
  }
  .bar {
    display: flex;
    gap: 2px;
    height: 28px;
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
  /* The key is the bar's sum: an amount and what it is, one to a line, down to
     the total they add up to. */
  .key {
    list-style: none;
    padding: 0;
    margin: 8px 0 0;
    font-size: var(--fs-meta);
  }
  .key li {
    display: grid;
    grid-template-columns: 12px minmax(6.25rem, max-content) minmax(0, 1fr);
    column-gap: 10px;
    align-items: baseline;
    padding: 6px 0;
    border-bottom: 1px solid var(--rule);
  }
  .key li::before {
    content: "";
    width: 12px;
    height: 10px;
    border-radius: 1px;
  }
  .key .kl {
    color: var(--ink-2);
    line-height: 1.35;
  }
  .key .kv {
    font-family: var(--mono);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
  .key .upto {
    display: block;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .key .whole {
    border-top: 1px solid var(--line);
    border-bottom: 0;
  }
  .key .whole .kl {
    color: var(--ink);
  }
  .intro {
    color: var(--ink-2);
  }
  /* What a table needs explained, folded under it and never between it and
     its source line, as `/market/` folds its own. */
  .method {
    margin: 0 0 10px;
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
  .fig-table tr.mark th {
    font-weight: 600;
  }
  .aside {
    display: block;
    font-weight: 400;
    font-size: var(--fs-fine);
    line-height: 1.35;
    color: var(--muted);
  }
  /* A range breaks after its dash and nowhere else: each end keeps its unit. */
  @media (max-width: 63.99em) {
    .fig-table td.wrap {
      white-space: normal;
    }
  }
  .fig-table thead th {
    white-space: normal;
    vertical-align: bottom;
  }
  /* НСИ's hints are written lower case, to follow a name; here they lead. */
  .avg th .said {
    display: block;
  }
  .avg th .said::first-letter {
    text-transform: uppercase;
  }
  /* The gross as a length behind its own digits, as `/ceni/` draws a change. */
  .avg td.len {
    padding-left: 8px;
    background: linear-gradient(
      to left,
      var(--real-soft) calc(var(--m) * 100%),
      transparent calc(var(--m) * 100%)
    );
  }
  .avg tr.mark {
    background: none;
  }
  .avg tr.mark th,
  .avg tr.mark td {
    border-bottom: 1px solid var(--line);
    font-weight: 600;
    color: var(--ink);
  }
  /* A head that sorts its table, drawn as `/market/`'s: the whole cell to a
     thumb, with an arrow after the column's name. */
  .avg th button.sort {
    display: flex;
    align-items: flex-end;
    gap: 4px;
    width: 100%;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: inherit;
    cursor: pointer;
  }
  .avg th.num button.sort {
    justify-content: flex-end;
  }
  .sort .dir {
    font-family: var(--mono);
    color: var(--muted);
  }
  .avg th[aria-sort] .dir {
    color: var(--ink);
  }
  @media print {
    .sort .dir {
      display: none;
    }
  }
  .all {
    display: none;
  }
  /* `screen`, so paper gets every row whatever its width. */
  @media screen and (max-width: 63.99em) {
    .avg tr.rest {
      display: none;
    }
    .all {
      display: block;
      width: 100%;
      min-height: 44px;
      margin: 0 0 10px;
      font: inherit;
      font-size: var(--fs-meta);
      font-weight: 600;
      color: var(--real-ink);
      background: none;
      border: 1px solid var(--control-line);
      border-radius: var(--radius);
      cursor: pointer;
    }
  }
  .cite {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  /* Each source on a line of its own where two do not fit one, and broken over
     two only where one does not. */
  .cite,
  .act {
    display: inline-block;
  }
  .act {
    margin-right: 8px;
  }
  a.cite {
    text-decoration: none;
    border-bottom: 1px dotted var(--muted);
  }
  section p a:not(.cite),
  .onward a {
    color: var(--real-ink);
  }
  .see {
    margin: 0;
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
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
