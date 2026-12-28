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
   * and the field is not served at all to a reader without scripts. With no
   * payroll payload there is no law to work by, so there is no calculator: НСИ's
   * own averages are what is left, under the band that names the missing file.
   *
   * The amount never goes in the URL, where a salary would be kept in the
   * browser's history and sent on with the link. It is stored across a language
   * switch (`stores.js#carryAcrossLanguage`), and past that only for a reader
   * who ticks the box under it (`stores.js#keepPay`). Which payload state feeds
   * each figure is decided in `view/salary.js`, never in a `$derived` here.
   */
  import {
    SLIP_FIELDS,
    keepPay,
    keptPay,
    lang,
    langHref,
    offerToLanguageSwitch,
    rememberInputs,
    takeCarriedPay,
    whenInputsChange,
  } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import Reading from "./lib/Reading.svelte";
  import SeriesChart from "./lib/SeriesChart.svelte";
  import ExampleLine from "./components/ExampleLine.svelte";
  import DataLate from "./components/DataLate.svelte";
  import WageMap from "./components/WageMap.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import RememberInputs from "./components/RememberInputs.svelte";
  import Unloaded from "./components/Unloaded.svelte";
  import Keep from "./lib/Keep.svelte";
  import Send from "./lib/Send.svelte";
  import { fragment } from "./lib/fragment.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { listed } from "./lib/words.js";
  import { typing } from "./lib/typing.js";
  import { COPY, SECTOR_HINTS, t } from "./lib/content.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { convertPay, payrollNotice } from "./lib/view/payroll.js";
  import { nextSort, sortedBy } from "./lib/sort.js";
  import {
    minimumWageNet,
    payrollWithRelief,
    salaryAverages,
    salaryFlip,
    salaryHistory,
    salaryPresets,
    salaryRates,
    salaryShown,
    salarySources,
    salarySplit,
  } from "./lib/view/salary.js";
  import { PAY_LINES, salarySent, salarySheet } from "./lib/sheets/salary.js";
  import {
    amountText,
    dateShort,
    euro,
    euroSpan,
    httpUrl,
    integer,
    moneyExact,
    number,
    parseAmount,
    periodMonths,
    provisionText,
    spaced,
    yearText,
  } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  const data = $state(payloads ?? {});
  // Neither is known at build: which payloads are late, and which day's law
  // applies, are the reader's clock to decide (`Credit.svelte`).
  const notice = $derived(
    dataNotice({ age: dataAge(data, payloadsFor("salary")), ready: !prerender })
  );
  const today = prerender ? "" : sofiaDay(Date.now());

  // Opens on gross: the contract figure is the one a reader has on paper.
  let basis = $state("gross");
  let typed = $state("");
  const amount = $derived(parseAmount(typed));
  const pay = $derived({ basis, amounts: [amount] });
  const fieldNote = $derived(amount === 0 ? COPY.fieldPayZero : amountNote(typed));

  // Whether the relief for lost working capacity is theirs. It says something
  // about their health, so it is stored nowhere, not even for the other language.
  let telk = $state(false);
  // Whoever came by «ТЕЛК» finds the tick under the answer it moves. For
  // everybody else it stays out of the way of theirs.
  const askedTelk = $derived($fragment === "#telk");
  const reliefRows = $derived(data.taxRules?.disability_relief ?? []);
  // The reader's own law, and everybody's: the averages and the minimum wage are
  // other people's pay, and a tick for a TELK decision does not move them.
  const everyones = $derived(data.payroll ?? null);
  const payroll = $derived(payrollWithRelief({ payroll: everyones, relief: reliefRows, on: telk }));
  const rates = $derived(salaryRates({ payroll, today }));
  const sources = $derived(rates && salarySources(rates.cites));
  const secondPension = $derived(rates?.lines.find((line) => line.key === "pension2"));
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
  const presets = $derived(
    salaryPresets({ payroll, sectorSalary: data.sectorSalary ?? null, today })
  );
  const history = $derived(salaryHistory(data.sectorSalary ?? null));
  const minimum = $derived(minimumWageNet({ payroll: everyones, today }));
  // A month or a year of the same payslip, for the answer and the bar; the
  // tables under them stay a month's, as a payslip is.
  let months = $state(1);
  const split = $derived(salarySplit(slip, months));
  const per = $derived(t(months === 12 ? COPY.salPerYear : COPY.salPerMonth, $lang));

  // What the other language's page held a moment ago, before anything is drawn.
  const carried = prerender ? null : takeCarriedPay();
  const reopen = (held) => {
    ({ basis, months } = held);
    typed = amountText(held.amount, $lang);
    telk = false;
  };
  if (carried) reopen(carried);
  const held = $derived(amount > 0 ? { basis, amount, months } : null);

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
  $effect(() => offerToLanguageSwitch(() => held, "salary"));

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
  // How many activities are drawn before the reader asks for the rest: as many
  // as stand beside the map on a desk, and one screen of a phone.
  const FIRST_ROWS = 7;
  let allSectors = $state(false);
  /** The button goes with its press, so the keyboard is handed the table. */
  function showAll({ currentTarget: button }) {
    button.parentElement.querySelector(".scroll").focus({ preventScroll: true });
    allSectors = true;
  }

  const cents = (x, l = $lang) => euro(x, l, 2);
  /** A line said in each language its own way. */
  const bothWays = (say) => ({ bg: say("bg"), en: say("en") });
  const pct2 = (x, l = $lang) => `${number(x, 2, l)}%`;
  const pct1 = (x, l = $lang) => `${number(x, 1, l)}%`;
  /** Whole euro where the figure is one, cents where it is not. */
  const sum = (x, l = $lang) => moneyExact(x, l);
  const pctRange = (low, high, fmt) => (low === high ? fmt(low) : `${fmt(low)}–${fmt(high)}`);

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
  const PART_LABEL = {
    net: COPY.salPartNet,
    tax: COPY.salPartTax,
    employee: COPY.salPartEmployee,
    employer: COPY.salPartEmployer,
  };
  // The class each part is painted by (`tokens.css#.pay-bar`).
  const PAINT = { net: "pay-net", employee: "pay-ins", tax: "pay-tax", employer: "pay-boss" };
</script>

<svelte:head>
  <!-- Only the title, for the reason `App.svelte` gives; with no payroll year
       the entry's own title stands. -->
  {#if rates}
    <title>{t(COPY.salTitle, $lang, { year: yearText(rates.year) })}</title>
  {/if}
</svelte:head>

<SiteHeader page="/salary/" tagline={COPY.salTagline} />

<main id="main" class="salary wrap">
  <h1 id="salary-h">
    <span class="l-bg">
      Колко остава на ръка от заплатата{rates ? ` през ${yearText(rates.year)} г.` : ""}?
    </span>
    <span class="l-en">
      How much of your salary do you take home{rates ? ` in ${yearText(rates.year)}` : ""}?
    </span>
  </h1>
  <p class="lede">
    <span class="l-bg">{COPY.salLede.bg}</span>
    <span class="l-en">{COPY.salLede.en}</span>
  </p>

  <DataLate {notice} inset />

  {#if rates}
    <!-- 1 ---------------------------------------------------------------- -->
    <!-- The tool is the first screen: the box and the published figures that
         fill it, then the answer, beside them on a desk. The served page has
         the same box, and `swap.js` carries what is typed into it. -->
    <section id="calc" class="ask-grid" aria-labelledby="salary-h">
      <div class="m-card ask" use:typing>
        <div class="field">
          <div class="over">
            <label for="salPay">
              <span class="l-bg">{COPY.salField.bg}</span>
              <span class="l-en">{COPY.salField.en}</span>
            </label>
            <div class="seg basis" role="group" aria-label={t(COPY.basisGroup, $lang)}>
              <!-- In the order every page has them, whichever is on. -->
              {#each [["net", COPY.salBasisNet], ["gross", COPY.basisGross]] as [side, word] (side)}
                <button
                  class="segbtn"
                  disabled={prerender}
                  aria-pressed={basis === side}
                  data-prints={basis === side || undefined}
                  onclick={() => setBasis(side)}
                >
                  {t(word, $lang)}
                </button>
              {/each}
            </div>
          </div>
          <span class="unit first" data-u="€">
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
          <ul class="presets" aria-label={t(COPY.salPresetsK, $lang)}>
            {#each presets as p (p.key)}
              {@const on = basis === "gross" && amount === p.gross}
              <li>
                <button
                  type="button"
                  class="chip preset"
                  disabled={prerender}
                  aria-pressed={on}
                  data-prints={on || undefined}
                  onclick={() => usePreset(p)}
                >
                  {t(PRESET_LABEL[p.key], $lang)} <b>{sum(p.gross)}</b>
                  <small>{t(COPY.salPresetNet, $lang, { net: cents(p.net) })}</small>
                </button>
              </li>
            {/each}
          </ul>
        </div>
        {#if prerender}
          <Unloaded />
          <noscript>
            <p class="nojs">
              <span class="l-bg">{COPY.noScript.bg}</span>
              <span class="l-en">{COPY.noScript.en}</span>
            </p>
          </noscript>
        {/if}
      </div>

      <!-- Always drawn. Until there is an amount it is НСИ's average, and says
           so over the figure, so nobody takes the example's net for their own. -->
      <div class="m-card answer">
        {#if split}
          <div class="result" class:example>
            {#if example}
              <ExampleLine
                said={t(COPY.salExample, $lang)}
                to="salPay"
                yours={t(COPY.salEgYours, $lang)}
                served={prerender}
              />
            {/if}
            <div class="figure head">
              <p class="says" aria-live="polite">
                <span class="k">
                  {t(slip.basis === "net" ? COPY.salSaysGross : COPY.salSaysNet, $lang, {
                    gross: sum(split.gross),
                    net: sum(split.net),
                    per: slip.relief ? `${per} ${t(COPY.salWithTelk, $lang)}` : per,
                  })}
                </span>
                <strong>{cents(slip.basis === "net" ? split.gross : split.net)}</strong>
                {#if slip.relief}
                  <span class="gain">
                    {t(slip.basis === "net" ? COPY.salTelkLess : COPY.salTelkMore, $lang, {
                      sum: sum(slip.reliefTax * months),
                    })}
                  </span>
                {/if}
              </p>
              <div class="seg period" role="group" aria-label={t(COPY.salPeriodK, $lang)}>
                {#each [[1, COPY.salPerMonth], [12, COPY.salPerYear]] as [many, word] (many)}
                  <button
                    class="segbtn"
                    disabled={prerender}
                    aria-pressed={months === many}
                    data-prints={months === many || undefined}
                    onclick={() => (months = many)}
                  >
                    {t(word, $lang)}
                  </button>
                {/each}
              </div>
            </div>
            {#if askedTelk}{@render telkTick()}{/if}
            <div class="hand">
              <Send
                mine={!example}
                sent={(l) => salarySent(everyones, data.sectorSalary ?? null, today, l)}
                served={prerender}
              />
              <Keep
                page="salary"
                day={today}
                figures={held}
                fields={SLIP_FIELDS}
                health={telk}
                sheet={(l) => salarySheet({ slip, rates, example, months }, l)}
                served={prerender}
                {reopen}
              />
            </div>
            {@render costBar(split)}
            <!-- Under the picture: over it, whose average it is and from which
                 day are three lines between a figure and what it is made of. -->
            {#if example}{@render nsiLine(averages.sectors)}{/if}
            <PayrollNote {note} />
            {#if !slip.insuranceCapped}<p class="floor">{t(COPY.salFloor, $lang)}</p>{/if}
          </div>
        {/if}
      </div>

      <!-- What moves the answer for a few, and what becomes of what was typed. -->
      <div class="m-card more">
        {#if !askedTelk}{@render telkTick()}{/if}
        {#if !prerender && (typed || $rememberInputs)}<RememberInputs onkeep={keep} />{/if}
        <PrivacyLine />
      </div>
    </section>

    <div class="pair four">
      <!-- 2 -------------------------------------------------------------- -->
      <section id="payslip" aria-labelledby="payslip-h">
        <h2 id="payslip-h">
          <span class="l-bg">{COPY.salPayslipK.bg}</span>
          <span class="l-en">{COPY.salPayslipK.en}</span>
        </h2>
        <p class="intro">
          {t(COPY.salPayslipIntro, $lang, {
            cap: euro(rates.maxInsurable, $lang),
            year: yearText(rates.year),
          })}
        </p>
        <div
          class="scroll"
          role="region"
          tabindex="0"
          aria-label={t(COPY.salTableOf, $lang, { what: t(COPY.salPayslipK, $lang) })}
          use:scrollCue
        >
          <table class="fig-table">
            {@render columns()}
            <tbody>
              {@render grossRow()}
              {#each rates.lines as line, i (line.key)}
                <tr>
                  <th scope="row">
                    {t(PAY_LINES[line.key], $lang)}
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
          {@render howMade()}
          <div class="note l-bg">
            <p>
              Сметнато е по ставките за {yearText(rates.year)} г., без {telk
                ? "други данъчни"
                : "данъчни"} облекчения, болнични и извънреден труд. Редовете са закръглени така, че сборът
              им да дава точно общата сума. Затова някой ред може да се различава с по-малко от цент от
              точния процент.
            </p>
            <p>
              Най-ниската сума, върху която се плащат осигуровки в твоята професия, се нарича
              минимален осигурителен доход (КСО, чл. 6, ал. 3). Тук не сме го включили в сметката.
              За бюджетните учреждения той не важи.
            </p>
            {#if secondPension}
              <p>
                Ако си роден преди 1960 г., втора пенсия няма: тези {pct2(
                  secondPension.employeePct,
                  "bg"
                )} отиват за пенсията от държавата, а на ръка ти остава същото.
              </p>
            {/if}
            <p>
              Осигуровките на военните и полицаите ги плаща държавата, затова на ръка им остава
              повече.
            </p>
            <p>
              Границата от {euro(rates.maxInsurable, "bg")} се нарича максимален осигурителен доход{rates
                .cites.ceiling?.provision
                ? ` (${rates.cites.ceiling.provision})`
                : ""}. КСО е Кодексът за социално осигуряване, ЗЗО е Законът за здравното
              осигуряване, а ЗБНЗОК е Законът за бюджета на Здравната каса.
            </p>
          </div>
          <div class="note l-en">
            <p>
              Worked out at the {yearText(rates.year)} rates, without {telk ? "other " : ""}tax
              reliefs, sick leave or overtime. The lines add up to the total exactly, so one of them
              can be off its own percentage by less than a cent.
            </p>
            <p>
              The smallest sum for your occupation is called the minimum insurable income (Social
              Insurance Code, art. 6, para. 3). It is not counted here. It does not apply to
              employers funded by the state budget.
            </p>
            {#if secondPension}
              <p>
                If you were born before 1960 there is no second pension: that {pct2(
                  secondPension.employeePct,
                  "en"
                )} goes to the state pension, and your take-home pay is the same.
              </p>
            {/if}
            <p>The state pays the contributions of soldiers and police, who take home more.</p>
            <p>
              The {euro(rates.maxInsurable, "en")} limit is called the maximum insurable income{rates
                .cites.ceiling?.provision
                ? ` (${provisionText(rates.cites.ceiling.provision, "en")})`
                : ""}.
            </p>
          </div>
        </details>
        <p class="onward see">
          <a href={langHref("/how/", $lang) + "#pay"}>
            <span class="l-bg">{COPY.salToHowK.bg} →</span>
            <span class="l-en">{COPY.salToHowK.en} →</span>
          </a>
        </p>
      </section>

      <!-- 3 ------------------------------------------------------------ -->
      <section id="employer" aria-labelledby="employer-h">
        <h2 id="employer-h">
          <span class="l-bg">{COPY.salEmployerK.bg}</span>
          <span class="l-en">{COPY.salEmployerK.en}</span>
        </h2>
        <p class="intro">
          <span class="l-bg">{COPY.salEmployerIntro.bg}</span>
          <span class="l-en">{COPY.salEmployerIntro.en}</span>
        </p>
        <div
          class="scroll"
          role="region"
          tabindex="0"
          aria-label={t(COPY.salTableOf, $lang, { what: t(COPY.salEmployerK, $lang) })}
          use:scrollCue
        >
          <table class="fig-table">
            {@render columns()}
            <tbody>
              {@render grossRow()}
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
                  {pctRange(rates.workAccident.minPct, rates.workAccident.maxPct, pct2)}
                </td>
                {#if slip}
                  <td class="num wrap">
                    {euroSpan(slip.employer.accidentLow, slip.employer.accidentHigh, $lang, 2)}
                  </td>
                {/if}
              </tr>
              {#if slip}
                <tr class="sum">
                  <th scope="row">
                    {t(COPY.salLabourCost, $lang)}
                    {@render upTo(
                      slip.employer.labourCostLow,
                      slip.employer.labourCostHigh,
                      "aside"
                    )}
                  </th>
                  <td class="num"></td>
                  <td class="num">{cents(slip.employer.labourCostLow)}</td>
                </tr>
                <tr class="mark">
                  <th scope="row">{t(COPY.salNetShare, $lang)}</th>
                  <td class="num wrap">
                    {pctRange(slip.employer.netShareLowPct, slip.employer.netShareHighPct, pct1)}
                  </td>
                  <td class="num">{cents(slip.net)}</td>
                </tr>
              {/if}
            </tbody>
          </table>
        </div>
        {@render source(sources.employer)}
      </section>

      <!-- 4 ------------------------------------------------------------ -->
      {#if minimum}
        <section id="min-wage" aria-labelledby="min-wage-h">
          <h2 id="min-wage-h">
            <span class="l-bg">{t(COPY.salMinWageK, "bg", { year: yearText(rates.year) })}</span>
            <span class="l-en">{t(COPY.salMinWageK, "en", { year: yearText(rates.year) })}</span>
          </h2>
          <Reading
            said={{ values: [{ text: sum(minimum.gross) }] }}
            what={COPY.salMinWageWhat}
            told={bothWays((l) =>
              [
                t(COPY.salMinWageNet, l, { net: cents(minimum.net, l) }),
                telk && t(COPY.salMinWageNoTelk, l),
              ]
                .filter(Boolean)
                .join(" ")
            )}
          />
          {@render source([{ of: null, acts: [rates.cites.minWage] }].filter((e) => e.acts[0]))}
        </section>
      {/if}
      {@render overTime()}
    </div>
  {:else}
    {@render overTime()}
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
    <p class="onward see">
      <a href={langHref("/", $lang) + "#q-place-h"}>
        <span class="l-bg">{COPY.salToPlaceK.bg} →</span>
        <span class="l-en">{COPY.salToPlaceK.en} →</span>
      </a>
      <a href={langHref("/evropa/", $lang)}>
        <span class="l-bg">{COPY.salToEuropeK.bg} →</span>
        <span class="l-en">{COPY.salToEuropeK.en} →</span>
      </a>
    </p>
    <!-- Each only with its own file: a heading and a source line over no figures
         read as a page that broke, and the band at the top names what is missing. -->
    <div class="pair">
      {#if averages.regions.rows.length}
        <div>
          <h3 id="regions">{t(COPY.salRegionK, $lang)}</h3>
          <WageMap regionSalary={data.regionSalary} />
          <!-- The map has every one of these figures on it. The table is for whoever
             wants them in order, on hand, or against their own. -->
          <details class="table">
            <summary class="disclose">
              <span class="dc-caret" aria-hidden="true">›</span>
              <span class="l-bg">
                {t(COPY.salRegionAll, "bg", { n: averages.regions.rows.length })}
              </span>
              <span class="l-en">
                {t(COPY.salRegionAll, "en", { n: averages.regions.rows.length })}
              </span>
            </summary>
            {@render averageTable(averages.regions, COPY.salRegionK, COPY.salColRegion, "region")}
          </details>
          {@render nsiLine(averages.regions)}
        </div>
      {/if}
      {#if averages.sectors.rows.length}
        <div>
          <h3 id="sectors">{t(COPY.salSectorK, $lang)}</h3>
          {@render averageTable(
            averages.sectors,
            COPY.salSectorK,
            COPY.salColSector,
            "sector",
            allSectors || prerender ? 0 : FIRST_ROWS
          )}
          {#if !prerender && !allSectors && averages.sectors.rows.length > FIRST_ROWS}
            <button type="button" class="btn wide all" onclick={showAll}>
              {t(COPY.salShowAll, $lang, {
                n: averages.sectors.rows.filter((r) => !r.total).length,
              })}
            </button>
          {/if}
          {@render nsiLine(averages.sectors)}
        </div>
      {/if}
    </div>
    <details class="method">
      {@render howMade()}
      <p class="note">
        <span class="l-bg">{COPY.sectorCoverage.bg}</span>
        <span class="l-en">{COPY.sectorCoverage.en}</span>
      </p>
      <p class="note">
        <span class="l-bg">
          На военните и полицаите остава повече, защото държавата плаща осигуровките им.
        </span>
        <span class="l-en">
          Soldiers and police keep more, because the state pays their contributions.
        </span>
      </p>
      {#if rates}
        <p class="ours">
          <span class="l-bg">
            Сумата на ръка я смятаме ние: от брутната заплата по данни на НСИ вадим осигуровките и
            данъка по ставките за
            {yearText(rates.year)} г. Това не е средната заплата на ръка в областта или в бранша: върху
            частта над {euro(rates.maxInsurable, "bg")} осигуровки не се плащат и при високите заплати
            сметката е друга.
            <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
          </span>
          <span class="l-en">
            The take-home figure is NSI's gross less the contributions and tax at the
            {yearText(rates.year)} rates. It is not the average take-home pay there: no contributions
            are paid above {euro(rates.maxInsurable, "en")}, so the sums for high wages work out
            differently.
            <a href="{langHref('/legal/', 'en')}#sources">{COPY.oursMoreK.en} →</a>
          </span>
        </p>
      {/if}
    </details>
  </section>

  <NextQuestions from="salary" />
</main>

{#snippet telkTick()}
  {#if reliefRows.length}
    <div class="telk">
      <label>
        <input type="checkbox" id="telk" disabled={prerender} bind:checked={telk} />
        <span class="l-bg">{COPY.salTelk.bg}</span>
        <span class="l-en">{COPY.salTelk.en}</span>
      </label>
      {#if slip?.relief}
        <p>
          {#if !askedTelk}
            {t(COPY.salTelkTax, $lang, { less: sum(slip.reliefTax * months), per })}
          {/if}
          {t(COPY.salTelkTell, $lang)}
        </p>
      {/if}
    </div>
  {/if}
{/snippet}

<!-- НСИ's own cells and no change in percent: the page ships built, and a figure
     worked out from theirs may not (`docs/legal.md` §НСИ). -->
{#snippet overTime()}
  {#if history}
    {@const { now, yearAgo } = history}
    <section id="over-time" class="of-pay" aria-labelledby="over-time-h">
      <h2 id="over-time-h">
        <span class="l-bg">{COPY.salHistoryK.bg}</span>
        <span class="l-en">{COPY.salHistoryK.en}</span>
      </h2>
      <SeriesChart
        series={{
          ...history,
          what: COPY.salHistoryWhat,
          told: bothWays((l) =>
            [
              yearAgo && t(COPY.salHistoryYearAgo, l, { v: euro(yearAgo.value, l) }),
              t(COPY.salHistoryRaw, l),
            ]
              .filter(Boolean)
              .join(" ")
          ),
        }}
        w={540}
        h={270}
        years={7}
        own={slip && !example
          ? { value: slip.gross, label: t(COPY.salOwnLine, $lang, { v: euro(slip.gross, $lang) }) }
          : null}
        aria={t(COPY.newAria, $lang, {
          name: t(COPY.salHistoryTitle, $lang),
          from: periodMonths(history.points[0].period, $lang),
          to: periodMonths(now.refPeriod, $lang),
          value: euro(now.value, $lang),
        })}
      />
      {@render nsiLine(
        averages.sectors,
        history.openYears.length
          ? t(COPY.nsiOpenYears, $lang, { years: listed(history.openYears, $lang) })
          : ""
      )}
    </section>
  {/if}
{/snippet}

{#snippet howMade()}
  <summary class="disclose">
    <span class="dc-caret" aria-hidden="true">›</span>
    <span class="l-bg">{COPY.mktHowMade.bg}</span>
    <span class="l-en">{COPY.mktHowMade.en}</span>
  </summary>
{/snippet}

{#snippet grossRow()}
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
{#snippet source(cited)}
  {#if cited.length}
    <p class="src">
      {t(COPY.salSource, $lang)}
      {#each cited as { of, acts } (of)}
        <span class="cited" data-of={of}>
          {#if of}{t(CITED_FOR[of], $lang, { cap: euro(rates.maxInsurable, $lang) })}:{/if}
          {#each acts as c, i (i)}{i ? "; " : ""}{@render cite(c)}{/each}
        </span>
      {/each}
    </p>
  {/if}
{/snippet}

<!--
  One act: a named article as it is, or the issue and its year with the full day
  and the provision in the title. A figure with no citation in the payload gets nothing
  rather than the gazette's landing page passed off as its source.
-->
{#snippet cite(c)}
  {@const l = $lang}
  {@const label = c.act
    ? t(ACT[c.act], l, { year: yearText(c.year) })
    : t(COPY.salCiteDv, l, { issue: integer(c.issue, l), year: yearText(c.year) })}
  {@const title = c.act
    ? undefined
    : [
        provisionText(c.provision, l),
        `${t(COPY.howSrcDv, l)}, ${t(COPY.howSrcDvIssue, l, { issue: integer(c.issue, l), date: dateShort(c.date, l) })}`,
      ]
        .filter(Boolean)
        .join(" · ")}
  {#if httpUrl(c.url)}
    <a href={httpUrl(c.url)} {title} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  {:else}
    <span {title}>{label}</span>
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
  {@const part = Object.fromEntries(sp.parts.map((x) => [x.key, x]))}
  <figure class="cost">
    <figcaption>
      {t(COPY.salOf100, l, {
        n: euro(100, l),
        net: euroSpan(sp.netOf100[0], sp.netOf100[1], l),
      })}
    </figcaption>
    <div
      class="pay-bar"
      role="img"
      aria-label={t(COPY.salCostAlt, l, {
        cost: cents(sp.labourCost, l),
        per,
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
        <span class={PAINT[x.key]} style="flex-grow: {x.sharePct}"></span>
      {/each}
    </div>
    <!-- One column for the amounts, wide enough for a year of them, so the
         words beside them stay put when the switch goes to a year. -->
    <ul class="pay-key" style:--amount="{cents((12 / months) * sp.labourCost, l).length}ch">
      {#each sp.parts as x (x.key)}
        <li class={PAINT[x.key]}>
          <b>{cents(x.amount, l)}</b>
          <span>{t(PART_LABEL[x.key], l)}</span>
        </li>
      {/each}
      <li class="sum">
        <b>{cents(sp.labourCost, l)}</b>
        <span>
          {t(COPY.salPartTotal, l)}
          {@render upTo(sp.labourCost, sp.labourCostHigh, "upto")}
        </span>
      </li>
    </ul>
  </figure>
{/snippet}

<!--
  An НСИ table: their gross, our net beside it under a header that says so, and
  the reader's comparison only once there is a reader's figure to compare. Every
  head but the reader's sorts, the way `/market/`'s city table does
  (`lib/sort.js#nextSort`). `rows` is how many are drawn, 0 for all of them.
-->
{#snippet averageTable(table, caption, rowHead, kind, rows = 0)}
  {@const compares = table.rows.some((row) => row.gap)}
  <div class="scroll" role="region" tabindex="0" aria-label={t(caption, $lang)} use:scrollCue>
    <table class="fig-table avg">
      <caption class="sr">{t(caption, $lang)}, {periodMonths(table.refPeriod, $lang)}</caption>
      <thead>
        <tr>
          {@render sortHead(kind, "name", rowHead, "asc")}
          {@render sortHead(kind, "gross", COPY.salColGross, "desc")}
          {#if rates}{@render sortHead(kind, "net", COPY.salColNet, "desc")}{/if}
          {#if compares}<th scope="col" class="num you">{t(COPY.salColYou, $lang)}</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each inOrder(kind) as row, i (row.code ?? row.key)}
          <tr class:mark={row.total} class:rest={rows && i >= rows}>
            <th scope="row">
              <span class="said">{row.said[$lang]}</span>
              {#if row.official}<span class="aside">{row.official[$lang]}</span>{/if}
            </th>
            <td class="num">{euro(row.gross, $lang)}</td>
            {#if rates}<td class="num">{euro(row.net, $lang)}</td>{/if}
            {#if compares}
              <td class="num you">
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

<!-- `years` names those НСИ may still correct, where the figures over the line
     are more than its newest quarter. -->
{#snippet nsiLine(table, years = "")}
  {@const href = httpUrl($lang === "bg" ? table.sourceUrlBg : table.sourceUrl)}
  <!-- The period closes with «г.» in Bulgarian, so only English needs a stop. -->
  <p class="src">
    {t(COPY.salSource, $lang)}
    {#if href}
      <a {href} rel="noopener">
        {t(COPY.salPresetNsi, $lang, { period: periodMonths(table.refPeriod, $lang) })}
      </a>
    {:else}
      <span>
        {t(COPY.salPresetNsi, $lang, { period: periodMonths(table.refPeriod, $lang) })}
      </span>
    {/if}{#if years}{$lang === "en" ? "." : ""}
      <span>{years}</span>{:else if table.isPreliminary}{t(COPY.srcPrelim, $lang)}{/if}
  </p>
{/snippet}

<SiteFooter page="salary" />

<style>
  section {
    margin-top: 40px;
    /* A link to a section lands it under the stuck masthead, not behind it. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* Four sections of unlike heights in two columns, in the order a phone reads
     them. The middle row takes what the payslip needs past the employer's table,
     so neither column waits for the other. */
  @media screen and (min-width: 64em) {
    .four {
      grid-template-rows: auto 1fr auto;
    }
    #payslip {
      grid-area: 1 / 1 / span 2;
    }
    #employer {
      grid-area: 1 / 2;
    }
    #min-wage {
      grid-area: 3 / 1;
    }
    .four > :global(#over-time) {
      grid-area: 2 / 2 / span 2;
    }
  }
  #calc {
    margin-top: 0;
  }
  h3 {
    font-size: var(--fs-h3);
    line-height: 1.3;
    margin: 16px 0 0;
  }
  p:where(:not(.src)) {
    max-width: var(--measure);
    margin: 0 0 12px;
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
  .field {
    margin: 0;
  }
  /* The label and the switch that says which pay, on one row while both fit
     it. The switch clips what overflows it, so squeezed it would hide «на
     ръка» rather than wrap: at 200% text it goes under the label instead. */
  .over {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }
  .over label {
    flex: 1 1 0;
    margin: 0;
  }
  .over .seg {
    flex: none;
  }
  .telk {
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
    .telk label {
      min-height: 44px;
    }
    .telk p {
      margin-top: 0;
    }
  }
  /* Published figures, not suggestions: each says whose it is and what it is,
     and is a target a thumb can hit. They wrap where 200% text needs it. */
  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    list-style: none;
    padding: 0;
    margin: 8px 0 0;
  }
  /* Narrow enough at the sides for the two to stand abreast on a small phone,
     where a second row of them puts the answer under the bar. */
  .preset {
    padding-inline: 8px;
    text-align: left;
  }
  .preset b {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .preset small {
    display: block;
    margin-top: 2px;
    font-size: var(--fs-fine);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    color: var(--ink-2);
  }
  .more > :global(.keeps) {
    margin-bottom: 0;
  }
  .floor {
    margin: 4px 0 0;
    font-size: var(--fs-fine);
    line-height: 1.5;
    color: var(--muted);
  }
  /* The switch stands beside the figure it turns, under the same rule. */
  .head {
    flex-flow: row wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px 16px;
  }
  .says {
    display: flex;
    flex-direction: column;
    flex: 1 1 14rem;
    gap: 4px;
    margin: 0;
  }
  .gain {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--real-ink);
  }
  .period {
    flex: 0 1 auto;
    flex-wrap: wrap;
  }
  .answer .telk {
    margin-top: 10px;
  }
  .cost {
    margin: 12px 0 8px;
  }
  .pay-key b {
    min-width: var(--amount);
  }
  .cost figcaption {
    font-size: var(--fs-body);
    line-height: 1.4;
    margin-bottom: 8px;
  }
  .upto {
    display: block;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .intro {
    color: var(--ink-2);
  }
  .method {
    margin: 12px 0 10px;
    max-width: var(--measure);
  }
  .table {
    margin: 0 0 12px;
  }
  .method .note,
  .table .scroll {
    margin-top: 12px;
  }
  .method .note p {
    margin: 0 0 8px;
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
  }
  /* Beside an activity's name a phone has room for all four columns only so. */
  @media (max-width: 40em) {
    .avg th,
    .avg td {
      padding-right: 6px;
    }
    .avg td.you {
      white-space: normal;
    }
  }
  /* НСИ's hints are written lower case, to follow a name; here they lead. */
  .avg th .said {
    display: block;
  }
  .avg th .said::first-letter {
    text-transform: uppercase;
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
  /* `screen`, so paper gets every row. */
  @media screen {
    .avg tr.rest {
      display: none;
    }
  }
  /* Each source on a line of its own where two do not fit one, and broken over
     two only where one does not. */
  .cited {
    display: inline-block;
    margin-right: 8px;
  }
  @media (pointer: coarse) {
    .src:has(.cited ~ .cited) {
      line-height: 2;
    }
  }
  section p:where(:not(.src)) a {
    color: var(--real-ink);
  }
  .see {
    display: flex;
    flex-wrap: wrap;
    gap: 0 24px;
    margin: 0;
  }
  /* The disclosure that a figure is ours, marked the way `/market/` marks it. */
  .ours {
    margin-top: 14px;
    padding-left: 10px;
    border-left: 2px solid var(--line);
    font-size: var(--fs-meta);
    line-height: 1.55;
    color: var(--muted);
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
