<script>
  /**
   * `/credit/` — what a loan costs the reader, and what borrowing costs in
   * Bulgaria.
   *
   * THE LOAN CALCULATOR IS THE FIRST SCREEN. Two questions on one switch, the
   * answer as a receipt under them, and what it means for the reader's pay and
   * price below that. Every figure in it is the reader's own arithmetic, done
   * in this tab and posted nowhere, so it is the build's to hold and not to
   * fill (`scripts/prerender.mjs` §"What may be prerendered"), as on
   * `/sdelka/`. Which published rate and which БНБ limits it starts from is
   * `view/credit.js#creditLoanBasis`; the arithmetic on the reader's figures is
   * `view/loan.js`.
   *
   * Until a figure is typed the answer is a worked example on the average home
   * sold, named as one; the boxes stay empty (P7). `view/loan.js#loanExample`.
   *
   * Under it the country's figures, prerendered in both languages, in the order
   * somebody holding a bank's offer asks for them: the rate, whether it can
   * change, what the bank requires, what the other loans cost. What describes
   * the country rather than their loan comes last and folded.
   *
   * NO LENDER APPEARS ON IT. P10 forbids a commercial relationship moving which
   * lender a reader sees, and the cheapest way to keep that true is to have no
   * list to move: БНБ's own registers are linked so a reader can check the firm
   * in front of them, and nothing here is reproduced or ranked.
   *
   * THE PAGE DESCRIBES AND DOES NOT ADVISE (P6), and this is the page where
   * that is hardest. «99,6% плаваща» plus the same loan at a higher rate writes
   * "fix your rate" for the reader without our writing it, and that is the
   * honest form: the comparison and the number, with what to do about it left
   * where it belongs. `verify_copy.mjs` holds the vocabulary.
   */
  import { onMount } from "svelte";
  import { home as averageHome } from "virtual:loan-example";
  import { lang, langHref, offerToLanguageSwitch, takeCarriedFor } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import KeptIncome from "./components/KeptIncome.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import { COPY, HOME, t } from "./lib/content.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import LimitsNote from "./lib/LimitsNote.svelte";
  import WhenNext from "./lib/WhenNext.svelte";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { downPaymentAhead, lendingLimitsAhead, mortgageInForce } from "./lib/view/home.js";
  import { loanExample, loanPanel, loanRate, rateIsUsable } from "./lib/view/loan.js";
  import {
    creditArrears,
    creditBusinessSpread,
    creditFixation,
    creditFixationHistory,
    creditGlance,
    creditLimits,
    creditLoanBasis,
    creditOutstanding,
    creditProductHistory,
    creditProducts,
    creditStockHistory,
    peakWorthNaming,
    troughWorthNaming,
    creditRenegotiation,
    creditSavings,
  } from "./lib/view/credit.js";
  import {
    bgWith,
    dateLong,
    dateShort,
    decimalText,
    euro,
    bnbRelease,
    ecbPage,
    httpUrl,
    integer,
    number,
    parseAmount,
    parsePercent,
    periodLong,
    periodMonths,
    signed,
    unreadable,
  } from "./lib/format.js";
  import {
    columnW,
    columnX,
    niceTicks,
    pathOf,
    plotX,
    plotY,
    tickAt,
    yearTicks,
  } from "./lib/plot.js";
  import { readout } from "./lib/readout.js";
  import { typing } from "./lib/typing.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  // `"credit"` rather than the whole manifest: the calculator's payroll table
  // and percentile ladder render nothing here, and `payloadsFor` is what stops
  // a reader of this page paying for them (`payloads.js`).
  let data = $state(payloads ?? {});
  // Which payloads are overdue, and which never arrived. Set in `onMount` and
  // never seeded from the prop: the verdict is a function of the clock, and the
  // build's clock is not the reader's. `ready: true` because this line only
  // runs once the fetch resolved — the gate is for surfaces that render while
  // the fetch is still outstanding (view/freshness.js#dataNotice).
  let notice = $state(null);
  // The reader's day in Sofia, empty at build for the same reason: which БНБ
  // limits bind is a function of it (view/home.js#mortgageInForce).
  const today = prerender ? "" : sofiaDay(Date.now());

  // `credit-main.js` hands the payloads in, fetched before it mounts
  // (`Market.svelte` says why); the fetch here is for a mount without them.
  onMount(async () => {
    if (!payloads) data = await loadAll("credit");
    notice = dataNotice({ age: dataAge(data, payloadsFor("credit")), ready: true });
  });

  const mortgage = $derived(data.mortgage ?? null);

  // ---- the loan the reader is asking about ----------------------------------
  let ask = $state("pay");
  let amountText = $state("");
  let paymentText = $state("");
  let term = $state(HOME.termDefaultYears);
  // The rate box shows the published rate until the reader types over it, and
  // is refilled from it rather than re-derived from a number, so «3,» is left
  // alone mid-keystroke (`InputsCard.svelte` §rateDraft is the same contract).
  let rateText = $state("");
  let rateOwn = $state(false);
  let netText = $state("");
  let priceText = $state("");

  // What the other language's page held a moment ago, and nothing unless every
  // field is one this page could have written.
  const text = (x) => typeof x === "string" && x.length <= 40;
  const CARRIED = {
    ask: (x) => x === "pay" || x === "borrow",
    amountText: text,
    paymentText: text,
    term: (x) => x === null || (Number.isFinite(x) && x >= 0 && x <= 100),
    rateText: text,
    rateOwn: (x) => typeof x === "boolean",
    netText: text,
    priceText: text,
  };
  const carried = prerender ? null : takeCarriedFor("credit", CARRIED);
  if (carried) {
    ask = carried.ask;
    amountText = carried.amountText;
    paymentText = carried.paymentText;
    term = carried.term;
    rateText = carried.rateText;
    rateOwn = carried.rateOwn;
    netText = carried.netText;
    priceText = carried.priceText;
  }
  $effect(() =>
    offerToLanguageSwitch(
      () =>
        amountText.trim() || paymentText.trim() || netText.trim() || priceText.trim() || rateOwn
          ? { ask, amountText, paymentText, term, rateText, rateOwn, netText, priceText }
          : null,
      "credit"
    )
  );

  const basis = $derived(creditLoanBasis(mortgage, today, data.credit ?? null));
  $effect(() => {
    if (!rateOwn) rateText = basis.rate ? decimalText(basis.rate.value, $lang) : "";
  });
  const rate = $derived(
    loanRate(rateOwn ? parsePercent(rateText) : null, basis.rate?.value ?? null)
  );
  // An empty box is null and one holding something else is NaN, so only an
  // empty one lets the example, or the reader's pay, answer in its place.
  const typed = (value) => (value.trim() ? (parseAmount(value) ?? NaN) : null);
  const asked = $derived({
    ask,
    amount: typed(amountText),
    payment: typed(paymentText),
    rate,
    termYears: term,
    netIncome: typed(netText),
    price: parseAmount(priceText),
    limits: basis.limits,
  });
  const example = $derived(loanExample(averageHome, asked));
  const loan = $derived(example?.loan ?? loanPanel(asked));
  // The first year and the last, which on a one-year loan are the same row: a
  // key drawn twice throws, and stops the answer above it at the loan before.
  const splitEnds = $derived(
    (loan.years ?? []).filter((_, i, all) => i === 0 || i === all.length - 1)
  );
  const splitYear = (y) =>
    t(COPY.crdSplitYear, $lang, {
      y: y.year,
      i: whole(y.interest, $lang),
      p: whole(y.principal, $lang),
    });
  // The box each sentence waits on, for `JumpTo`, and the sentence.
  // Asked how much, that is the pay: somebody who does not know the payment
  // they can carry knows it, and typed into a payment box it is three loans.
  const WAITS_ON = { amount: "crAmount", payment: "crNet", term: "crYears", rate: "crRate" };
  const WAIT_COPY = {
    amount: COPY.crdWaitAmount,
    payment: COPY.crdWaitPayment,
    term: COPY.homeNoTerm,
    rate: COPY.crdWaitRate,
  };
  const rateRowLabel = $derived(
    rate.own || !basis.rate
      ? COPY.crdRowRateOwn
      : Object.fromEntries(
          ["bg", "en"].map((l) => [
            l,
            t(COPY.crdRowRatePub, l, { p: periodLong(basis.rate.refPeriod, l) }),
          ])
        )
  );
  // The button goes with the rate it undoes, so the focus goes to the box.
  const backToAverage = () => {
    rateOwn = false;
    document.getElementById("crRate").focus();
  };

  const rateNote = $derived(
    rateOwn && unreadable(rateText, (x) => (rateIsUsable(parsePercent(x)) ? 1 : null))
      ? basis.rate
        ? COPY.fieldRateKept
        : COPY.crdRateUnread
      : null
  );
  // Euros to the cent where the receipt lines up, whole in a sentence.
  const money = (x, l) => euro(x, l, 2);
  const whole = (x, l) => integer(x, l);
  const pct = (x, l) => number(x, 2, l);

  const stockHistory = $derived(creditStockHistory(mortgage));
  const fixation = $derived(creditFixation(mortgage));
  const fixationHistory = $derived(creditFixationHistory(mortgage));
  const renegotiation = $derived(creditRenegotiation(mortgage));
  const limits = $derived(creditLimits(mortgageInForce(mortgage, today)));
  const limitsAhead = $derived(lendingLimitsAhead(mortgage, today));
  /** A limit from its announced day, as its tile prints it, or "". */
  const soonOf = (limit, show) => {
    const change = limitsAhead?.changes.find((c) => c.limit === limit);
    return change ? show(change.next) : "";
  };
  const products = $derived(creditProducts(data.credit ?? null));
  const glance = $derived(creditGlance(mortgage, data.credit ?? null));
  // The three a home loan is measured against; the table has every rate.
  const TILE_KEYS = ["aar", "aprc", "outstanding"];
  const tiles = $derived(glance.rows.filter((row) => TILE_KEYS.includes(row.key)));
  const productHistory = $derived(creditProductHistory(data.credit ?? null, mortgage));
  const owed = $derived(creditOutstanding(data.credit ?? null));
  const savings = $derived(creditSavings(data.credit ?? null));
  const arrears = $derived(creditArrears(data.credit ?? null));
  const spread = $derived(creditBusinessSpread(data.credit ?? null, mortgage));
  /** One rate over the other, as the euro it comes to on 100 € in a year. */
  const dearer = (gap, l) => {
    const sum = euro(Math.abs(gap), l, 2);
    if (l === "en") return `${sum} ${gap < 0 ? "less" : "more"}`;
    return `${bgWith(sum)} ${sum} ${gap < 0 ? "по-малко" : "повече"}`;
  };
  const termDeposit = $derived(products.find((p) => p.key === "deposit_term") ?? null);
  const overnight = $derived(products.find((p) => p.key === "deposit_overnight")?.rate ?? null);

  /**
   * The box every chart on this page is drawn in, in its own units. Two sizes,
   * and the taller one is for the debt levels: nineteen years of two lines that
   * cross needs the height to show where.
   *
   * **4:1 is a strip, not a plot.** At 600x150 the rate series' whole descent
   * from 8.4% to 2.6% is 90 units of a box 600 wide, so a nineteen-year fall
   * reads as a slope of about eight degrees and the year the prose points at is
   * a wiggle. 600x230 is the same honest scale at a shape a reader can take a
   * value off — near the 2.5:1 the two panels on `/market/` are drawn at, which
   * is the other page a reader arrives here from.
   */
  const CH_W = 600,
    CH_H = 230,
    CH_TALL = 300;
  // Between the two parts of a column, in the box's units: a pixel or more at
  // a phone's width, so interest and principal never touch.
  const SPLIT_GAP = 3;
  const yOf = (v, axis, h = CH_H) => plotY(v, axis, h);
  const xOf = (i, n) => plotX(i, n, CH_W);
  // A year rule's x. `yearTicks` answers in a percentage so one value places
  // both the HTML label in the gutter and the rule inside the box, and this is
  // the inverse it goes back through — the same `plotX` and the same width, so
  // the rule lands on the column it labels rather than a last bit away.
  const yearX = (at) => (at / 100) * CH_W;
  const path = (series, axis, h = CH_H) => pathOf({ ...series, ...axis }, CH_W, h);
  const xTicks = (series) => yearTicks(series, CH_W);
  // Billions on the axis and in the headline, millions in the payload. €30,863 m
  // is not a figure anybody reads, and the table under the chart carries the
  // millions so nothing is lost by rounding the label a reader scans.
  const bn = (m, digits = 1) => number(m / 1000, digits, $lang);

  /**
   * What `use:readout` says at point `i` of a chart: the month, then each line
   * named and its figure at that month, matched by period rather than by
   * position, so a series that starts later is never read a month out.
   * `series: null` is the points' own value.
   */
  const readAt = (points, lines, kind = "line") => ({
    n: points.length,
    kind,
    hint: t(COPY.readoutHint, $lang),
    text: (i) => {
      const p = points[i];
      if (!p) return "";
      const figures = lines.map(([key, series, fmtv]) => {
        const v =
          series === null ? p.value : series?.points.find((q) => q.period === p.period)?.value;
        const figure = Number.isFinite(v) ? fmtv(v) : "—";
        return key ? `${t(key, $lang)} ${figure}` : figure;
      });
      return [periodLong(p.period, $lang), ...figures].join(" · ");
    },
  });
  const pct2 = (v) => `${number(v, 2, $lang)}%`;
  const eurM = (v) => `${integer(v, $lang)} ${t(COPY.crdStockUnit, $lang)}`;

  const PRODUCT_LABEL = {
    card: COPY.crdPCard,
    consumer: COPY.crdPConsumer,
    overdraft: COPY.crdPOverdraft,
    deposit_term: COPY.crdPDepositTerm,
    deposit_overnight: COPY.crdPDepositOvernight,
  };

  const BUCKET_LABEL = {
    up_to_1y: COPY.crdFixUpTo1y,
    "1y_to_5y": COPY.crdFix1to5,
    "5y_to_10y": COPY.crdFix5to10,
    over_10y: COPY.crdFixOver10,
  };

  const GLANCE_LABEL = {
    aar: COPY.crdKAar,
    aprc: COPY.crdKAprc,
    outstanding: COPY.crdKStock,
    consumer: COPY.crdPConsumer,
    consumer_aprc: COPY.crdGlanceConsumerAprc,
    overdraft: COPY.crdPOverdraft,
    card: COPY.crdPCard,
    deposit_term: COPY.crdPDepositTerm,
    deposit_overnight: COPY.crdPDepositOvernight,
  };
  // The two labels a section's fold carries: its working, or its chart as well.
  const HOW_READ = { bg: "Как се чете", en: "How to read it" };
  const CHART_AND = { bg: "Графика и обяснение", en: "Chart and explanation" };
  const WHOSE = { ecb: COPY.crdWhoseEcb, bnb: COPY.crdWhoseBnb };

  const BLOCK_LABEL = {
    consumer: COPY.crdBlockConsumer,
    housing: COPY.crdBlockHousing,
    other: COPY.crdBlockOther,
    overdraft: COPY.crdBlockOverdraft,
  };
  const A_MONTH = { bg: "на месец", en: "a month" };
</script>

{#snippet amountField(id, label, hint, value, onInput, first = false)}
  {@const note = amountNote(value, id === "crAmount")}
  <div class="field">
    <label for={id}>
      <span class="l-bg">{label.bg}</span>
      <span class="l-en">{label.en}</span>
      {#if hint}
        <span class="hint">
          <span class="l-bg">{hint.bg}</span>
          <span class="l-en">{hint.en}</span>
        </span>
      {/if}
    </label>
    <span class="unit" class:first data-u="€">
      <input
        {id}
        type="text"
        inputmode="decimal"
        autocomplete="off"
        {value}
        oninput={(e) => onInput(e.currentTarget.value)}
        aria-invalid={note ? "true" : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
      />
    </span>
    <FieldNote id="{id}-note" copy={note} />
  </div>
{/snippet}

<!-- One box, asked where it answers: first when the question is how much to
     borrow, among the optional figures when it is what to pay. -->
{#snippet netField(first = false)}
  {@render amountField("crNet", COPY.crdNetK, A_MONTH, netText, (v) => (netText = v), first)}
  <KeptIncome text={netText} fill={(v) => (netText = v)} />
{/snippet}

{#snippet row(label, amount, cls = "")}
  <tr class={cls}>
    <th scope="row">
      <span class="l-bg">{label.bg}</span>
      <span class="l-en">{label.en}</span>
    </th>
    <td class="num mono">{amount}</td>
  </tr>
{/snippet}

<!-- The one control every section's detail hides behind, so a reader meets
     headings and figures and opens what they want more of. -->
{#snippet foldHead(label)}
  <summary class="disclose">
    <span class="dc-caret" aria-hidden="true">›</span>
    <span class="l-bg">{label.bg}</span>
    <span class="l-en">{label.en}</span>
  </summary>
{/snippet}

<!-- A published figure: the number, what it is, and the way out to the page it
     came from. Never one of ours, which has no such page. -->
{#snippet stat(value, label, publisher, period, href, cls = "", soon = "")}
  <div class="stat {cls}">
    <strong>{value}</strong>
    <span class="lbl">{label}</span>
    {#if soon}
      <a class="soon" href={httpUrl(bnbRelease(limitsAhead.sourceUrl, $lang))} rel="noopener">
        {t(COPY.crdSoon, $lang, { date: dateLong(limitsAhead.effectiveFrom, $lang), v: soon })}
      </a>
    {/if}
    <a class="src" href={httpUrl(ecbPage(href))} rel="noopener">
      {publisher ? `${t(publisher, $lang)}${period ? " · " : ""}` : ""}{period
        ? periodLong(period, $lang)
        : ""}
    </a>
  </div>
{/snippet}
<SiteHeader page="/credit/" tagline={COPY.creditTagline ?? COPY.brandSmall} />

<main id="main" class="credit wrap">
  <h1>
    <span class="l-bg">Кредитен калкулатор и лихви по кредити</span>
    <span class="l-en">Loan calculator and interest rates in Bulgaria</span>
  </h1>
  <p class="lede">
    <span class="l-bg">
      Колко ще плащаш на месец по ипотека или друг кредит, колко можеш да вземеш и какво става, ако
      лихвата се качи.
    </span>
    <span class="l-en">
      What you will pay a month on a mortgage or another loan, how much you can borrow, and what
      happens if the rate goes up.
    </span>
  </p>

  <DataLate {notice} inset />

  {#if prerender}
    <!-- The calculator's place, held by the build (the module comment says
         why). A window tall, so nothing a reader is looking at moves when the
         bundle mounts. -->
    <div class="loan-grid wait" id="rise">
      <div class="m-card">
        <span class="shape seg-shape" id="capacity" aria-hidden="true"></span>
        <span class="shape label" aria-hidden="true"></span>
        <span class="shape box" aria-hidden="true"></span>
        <noscript>
          <p class="nojs">
            <span class="l-bg">
              Сметката се прави в браузъра ти и без JavaScript не работи. Лихвите, с които смята, са
              по-долу.
            </span>
            <span class="l-en">
              The sums are done in your browser and cannot start without JavaScript. The rates they
              start from are below.
            </span>
          </p>
        </noscript>
      </div>
    </div>
  {:else}
    <div class="loan-grid" id="loan" use:typing={".answer"}>
      <div class="loan-col">
        <!-- ASK: which way round, the one figure that decides it, and the two
             that price it. -->
        <div class="m-card ask">
          <div class="seg side" role="group" aria-label={t(COPY.crdAskK, $lang)}>
            <button
              type="button"
              class="segbtn"
              aria-pressed={ask === "pay"}
              onclick={() => (ask = "pay")}
            >
              <span class="l-bg">Колко ще плащам</span>
              <span class="l-en">What I will pay</span>
            </button>
            <button
              type="button"
              class="segbtn"
              id="capacity"
              aria-pressed={ask === "borrow"}
              onclick={() => (ask = "borrow")}
            >
              <span class="l-bg">Колко мога да взема</span>
              <span class="l-en">How much I can borrow</span>
            </button>
          </div>

          {#if ask === "pay"}
            {@render amountField(
              "crAmount",
              COPY.crdAmountK,
              null,
              amountText,
              (v) => (amountText = v),
              true
            )}
          {:else}
            {@render netField(true)}
            <p class="rate-src instead">
              {t(COPY.crdNetInstead, $lang, { cap: integer(basis.limits.prudentDstiPct, $lang) })}
            </p>
            {@render amountField(
              "crPayment",
              COPY.crdPaymentK,
              A_MONTH,
              paymentText,
              (v) => (paymentText = v)
            )}
          {/if}

          <div class="two">
            <div class="field">
              <label for="crYears">
                <span class="l-bg">Срок</span>
                <span class="l-en">Term</span>
                <span class="hint">
                  <span class="l-bg">до {basis.limits.maturityMaxYears} г.</span>
                  <span class="l-en">up to {basis.limits.maturityMaxYears} years</span>
                </span>
              </label>
              <span class="unit" data-u={$lang === "bg" ? "г." : "yrs"}>
                <input
                  id="crYears"
                  type="number"
                  inputmode="numeric"
                  min="1"
                  max={basis.limits.maturityMaxYears}
                  step="1"
                  bind:value={term}
                />
              </span>
            </div>
            <div class="field">
              <label for="crRate">
                <span class="l-bg">Годишна лихва</span>
                <span class="l-en">Annual rate</span>
              </label>
              <span class="unit" data-u="%">
                <input
                  id="crRate"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  value={rateText}
                  oninput={(e) => {
                    rateText = e.currentTarget.value;
                    rateOwn = true;
                  }}
                  aria-invalid={rateNote ? "true" : undefined}
                  aria-describedby={rateNote
                    ? "crRate-note"
                    : rate.own
                      ? "crRate-kind"
                      : "crRate-src crRate-kind"}
                />
              </span>
              <FieldNote
                id="crRate-note"
                copy={rateNote}
                args={{ rate: basis.rate ? pct(basis.rate.value, $lang) : "" }}
              />
            </div>
          </div>
          <!-- Whose rate is in the box, and that a consumer loan has another; the
               reader's own needs neither, only the way back. -->
          {#if !rate.own}
            <p class="rate-src" id="crRate-src">
              {#if basis.rate}
                {t(COPY.crdRateSrc, $lang, { p: periodLong(basis.rate.refPeriod, $lang) })}
                <a
                  class="src"
                  href={httpUrl(ecbPage(basis.rate.sourceUrl))}
                  rel="noopener"
                  aria-label={t(COPY.dealRateSrcK, $lang)}
                >
                  <span class="src-mark"></span>
                </a>
                {#if basis.consumer}
                  {t(COPY.crdRateConsumer, $lang)}
                  <a href="#other">
                    {t(COPY.crdRateConsumerIs, $lang, { pct: pct(basis.consumer.value, $lang) })}
                  </a>.
                {/if}
              {:else}
                {t(COPY.crdRateNone, $lang)}
              {/if}
            </p>
          {/if}
          {#if rateOwn && basis.rate}
            <button type="button" class="back" onclick={backToAverage}>
              {t(COPY.crdRateBack, $lang, { pct: pct(basis.rate.value, $lang) })}
            </button>
          {/if}
          <!-- Which of an offer's two numbers goes in the box, and how the one
               in it is worked (`view/loan.js#loanRate`). -->
          <details class="which">
            {@render foldHead(COPY.crdRateWhich)}
            <p id="crRate-kind">
              {t(rate.basis === "nominal" ? COPY.crdRateNominal : COPY.crdRateOffer, $lang)}
            </p>
          </details>
        </div>

        <!-- MORE: figures that do not change the loan, only what it is measured
             against. -->
        <div class="m-card more">
          <h2>
            <span class="l-bg">Какво значи това за теб</span>
            <span class="l-en">What that means for you</span>
          </h2>
          <p class="rate-src why">
            {t(ask === "pay" ? COPY.crdMorePay : COPY.crdMoreBorrow, $lang)}
          </p>
          {#if ask === "pay"}
            {@render netField()}
          {/if}
          {@render amountField("crPrice", COPY.crdPriceK, null, priceText, (v) => (priceText = v))}
          <PrivacyLine />
        </div>
      </div>

      <!-- ANSWER: one figure and its lines, what a higher rate does to it, and
           what it means against the reader's own pay and price. -->
      <section class="m-card answer" aria-labelledby="loanAnswerHead">
        <h2 id="loanAnswerHead" class="sr">
          <span class="l-bg">Резултат</span>
          <span class="l-en">Result</span>
        </h2>
        {#if loan.missing}
          <p class="empty">
            <JumpTo to={WAITS_ON[loan.missing]}>
              <span class="l-bg">{WAIT_COPY[loan.missing].bg}</span>
              <span class="l-en">{WAIT_COPY[loan.missing].en}</span>
            </JumpTo>
          </p>
        {:else}
          {@const top = loan.steps.at(-1).payment}
          {@const n = loan.years.length}
          {@const yearAxis = niceTicks(0, loan.aYear, 4)}
          <div class="col">
            <div class="part sum">
              <!-- Whose loan this is, before its figure: nobody has typed one. -->
              {#if example}
                <p class="eg">
                  <b>{t(COPY.crdEgK, $lang)}</b>
                  {ask === "pay"
                    ? t(COPY.crdEgPay, $lang, { loan: whole(loan.loan, $lang) })
                    : t(COPY.crdEgBorrow, $lang, { pay: money(loan.payment, $lang) })}
                  <JumpTo to={ask === "pay" ? "crAmount" : "crNet"}>
                    {t(COPY.crdEgYours, $lang)}
                  </JumpTo>
                </p>
              {/if}
              <div class="figure" aria-live="polite" aria-atomic="true">
                <strong>
                  {money(ask === "pay" ? loan.payment : loan.loan, $lang)}
                </strong>
                <span class="k">
                  {ask === "pay"
                    ? t(COPY.crdPayK, $lang, { t: integer(loan.term, $lang) })
                    : t(loan.fromNet ? COPY.crdBorrowNetK : COPY.crdBorrowK, $lang, {
                        pay: money(loan.payment, $lang),
                        t: integer(loan.term, $lang),
                        cap: integer(basis.limits.prudentDstiPct, $lang),
                      })}
                </span>
              </div>
              {#if loan.termCut}
                <p class="note">{t(COPY.crdTermCut, $lang, { max: integer(loan.term, $lang) })}</p>
              {/if}
              <table class="receipt">
                <caption>{t(COPY.crdReceipt, $lang)}</caption>
                <thead class="sr">
                  <tr>
                    <th scope="col">{t(COPY.crdColLine, $lang)}</th>
                    <th scope="col" class="num">{t(COPY.dealColSum, $lang)}</th>
                  </tr>
                </thead>
                <tbody>
                  {@render row(COPY.crdRowLoan, money(loan.loan, $lang))}
                  {@render row(
                    COPY.crdRowTerm,
                    t(COPY.crdRowTermV, $lang, {
                      t: integer(loan.term, $lang),
                      n: integer(loan.months, $lang),
                    }),
                    "term"
                  )}
                  {@render row(rateRowLabel, `${pct(loan.ratePct, $lang)}%`)}
                  {@render row(COPY.crdRowPayment, money(loan.payment, $lang), "sum")}
                  {@render row(COPY.crdRowInterest, money(loan.interest, $lang))}
                  {@render row(COPY.crdRowTotal, money(loan.totalPaid, $lang), "sum grand")}
                </tbody>
              </table>
              <button type="button" class="print" onclick={() => window.print()}>
                <span class="l-bg">Отпечатай сметката</span>
                <span class="l-en">Print the sums</span>
              </button>
              <p class="note bank">{t(COPY.crdBankMore, $lang)}</p>
              {#if example}
                <p class="note">
                  {t(COPY.crdEgWhence, $lang, { p: periodMonths(example.period, $lang) })}
                  <a href={langHref("/market/#deal", $lang)}>
                    {t(COPY.crdEgPrice, $lang, { price: euro(example.price, $lang) })}
                  </a>
                  {t(COPY.crdEgOurs, $lang, {
                    down: integer(example.minDownPct, $lang),
                  })}
                </p>
              {/if}
              <!-- Whoever is saving needs the day's figure, not the one in force
                   while they read. With no price typed it is the example's home. -->
              <div class="soon-note">
                <LimitsNote
                  ahead={limitsAhead}
                  price={asked.price > 0 ? asked.price : example ? example.price : null}
                />
              </div>
            </div>

            {#if !example}
              <div class="part you">
                <h3 class="sub">
                  <span class="l-bg">Какво значи това за теб</span>
                  <span class="l-en">What it means for you</span>
                </h3>
                {#if loan.share}
                  {@const share = loan.share}
                  {@const gap = Math.abs(loan.payment - share.lineEur)}
                  <p class="said" aria-live="polite">
                    {t(COPY.dealBuyShare, $lang, {
                      s: integer(share.shown, $lang),
                      cap: integer(share.linePct, $lang),
                      dsti: integer(share.ceilingPct, $lang),
                    })}
                    {#if share.side === "over"}
                      <b class="over">
                        {t(COPY.dealBuyOver, $lang, {
                          gap: gap < 1 ? pct(gap, $lang) : whole(gap, $lang),
                        })}
                      </b>
                    {:else if share.side === "under"}
                      <b class="under">
                        {t(COPY.dealBuyUnder, $lang, {
                          gap: gap < 1 ? pct(gap, $lang) : whole(gap, $lang),
                        })}
                      </b>
                    {:else if !loan.fromNet}
                      <b class="over">{t(COPY.dealBuyAt, $lang)}</b>
                    {/if}
                    {#if share.overCeiling}
                      {t(COPY.crdOverCeiling, $lang, { dsti: integer(share.ceilingPct, $lang) })}
                    {/if}
                    {t(COPY.crdOtherLoans, $lang)}
                  </p>
                  <!-- The share against both lines on one scale: ours, and БНБ's
                 ceiling. The scale is the view's, so both lines are always on
                 it and a share past the top is drawn rather than clipped. -->
                  <div
                    class="meter"
                    role="img"
                    aria-label={t(COPY.crdMeter, $lang, {
                      s: integer(share.shown, $lang),
                      cap: integer(share.linePct, $lang),
                      dsti: integer(share.ceilingPct, $lang),
                    })}
                  >
                    <span class="track">
                      <span
                        class="fill"
                        class:over={share.side !== "under" && !loan.fromNet}
                        style="width:{Math.min(100, (100 * share.pct) / share.scaleMax).toFixed(
                          2
                        )}%"
                      ></span>
                    </span>
                    <span
                      class="mark line"
                      style="left:{((100 * share.linePct) / share.scaleMax).toFixed(2)}%"
                    >
                      <span class="ml">
                        {t(COPY.crdMeterLine, $lang, { cap: integer(share.linePct, $lang) })}
                      </span>
                    </span>
                    <span
                      class="mark ceil"
                      style="left:{((100 * share.ceilingPct) / share.scaleMax).toFixed(2)}%"
                    >
                      <span class="ml">
                        {t(COPY.crdMeterBnb, $lang, { dsti: integer(share.ceilingPct, $lang) })}
                      </span>
                    </span>
                  </div>
                {:else}
                  <p class="empty">
                    <JumpTo to="crNet">
                      <span class="l-bg">
                        Напиши дохода си и тук ще видиш каква част от него отива за вноската.
                      </span>
                      <span class="l-en">
                        Type your income to see here how much of it the payment takes.
                      </span>
                    </JumpTo>
                  </p>
                {/if}
                {#if loan.price}
                  {@const p = loan.price}
                  <p class="said" aria-live="polite">
                    {#if p.side === "past"}
                      {t(COPY.crdLoanOverPrice, $lang, {
                        price: whole(p.price, $lang),
                        most: whole(p.maxLoan, $lang),
                        min: whole(p.minDown, $lang),
                      })}
                    {:else}
                      {t(COPY.crdLtv, $lang, {
                        ltv: number(p.ltvPct, p.ltvDigits, $lang),
                        down: whole(p.downPayment, $lang),
                        max: integer(p.maxLtvPct, $lang),
                        min: whole(p.minDown, $lang),
                      })}
                    {/if}
                    {#if p.side === "over"}
                      <b class="over">
                        {t(COPY.crdLtvOver, $lang, { gap: whole(p.short, $lang) })}
                      </b>
                    {:else if p.side === "at"}
                      <b>{t(COPY.crdLtvAt, $lang)}</b>
                    {/if}
                  </p>
                {:else}
                  <p class="empty">
                    <JumpTo to="crPrice">
                      <span class="l-bg">
                        Напиши цената на жилището и тук ще видиш колко от нея трябва да са твои
                        пари.
                      </span>
                      <span class="l-en">
                        Type the price of the home to see here how much of it has to be your own
                        money.
                      </span>
                    </JumpTo>
                  </p>
                {/if}
              </div>
            {:else if asked.netIncome > 0 || asked.price > 0}
              <!-- Pay and a price say nothing of a loan nobody has asked for. -->
              <p class="empty">
                <JumpTo to={ask === "pay" ? "crAmount" : "crNet"}>
                  {t(COPY.crdEgNeeds, $lang)}
                </JumpTo>
              </p>
            {/if}
          </div>
          <div class="col">
            <!-- Fixed steps on the same loan, said to be arithmetic. All of them
               are on show at once, since what a reader compares is one with
               the next; none is likelier and none is a forecast (P5). -->
            <div class="part rise" id="rise">
              <h3 class="sub">
                <span class="l-bg">Ако лихвата се качи</span>
                <span class="l-en">If the rate goes up</span>
              </h3>
              <p class="note">
                {#if fixation.floating.value !== null}
                  <!-- The words are in the link: «99,8%» alone is announced as a number. -->
                  <a href="#fixation">
                    {number(fixation.floating.value, 1, $lang)}% {t(COPY.crdRiseOf, $lang)}
                  </a>
                  {t(COPY.crdRiseShare, $lang)}
                {/if}
                {t(COPY.crdRiseNote, $lang)}
              </p>
              <ul>
                {#each [{ plus: 0, ratePct: loan.ratePct, payment: loan.payment }, ...loan.steps] as step (step.plus)}
                  <li>
                    <span class="at">
                      {pct(step.ratePct, $lang)}%
                      {#if step.plus === 0}<i>{t(COPY.crdRiseNow, $lang)}</i>{/if}
                    </span>
                    <b class="mono">{money(step.payment, $lang)}</b>
                    <span class="bar" aria-hidden="true">
                      <span class="base" style="width:{((100 * loan.payment) / top).toFixed(2)}%"
                      ></span>
                      <span
                        class="plus"
                        style="width:{((100 * (step.more ?? 0)) / top).toFixed(2)}%"
                      ></span>
                    </span>
                    {#if step.plus > 0}
                      <span class="extra">
                        {t(COPY.crdRiseMore, $lang, {
                          more: money(step.more, $lang),
                          all: euro(step.moreInAll, $lang),
                        })}
                      </span>
                    {/if}
                  </li>
                {/each}
              </ul>
            </div>

            <div class="part years">
              <!-- How each year's payments divide, on a scale in euros: every
               column is the same twelve payments, interest stands on the floor
               so its shrinking reads as a height from zero, and the readout
               names any year under a pointer, a finger or the arrow keys. -->
              <h3 class="sub">
                <span class="l-bg">Колко от вноските за всяка година отива за лихва</span>
                <span class="l-en">How much of each year's payments goes on interest</span>
              </h3>
              <figure class="chart split-fig">
                <div
                  class="plot"
                  use:readout={{
                    n,
                    kind: "column",
                    hint: t(COPY.readoutHint, $lang),
                    text: (i) => splitYear(loan.years[i]),
                  }}
                >
                  {@render yAxis(
                    yearAxis.values.map((v) => ({
                      at: tickAt(v, yearAxis),
                      label: v === 0 ? "0" : euro(v, $lang, 0),
                    }))
                  )}
                  <svg
                    class="pane split-pane"
                    viewBox="0 0 {CH_W} {CH_H}"
                    role="img"
                    aria-label={[
                      t(COPY.crdChartSplit, $lang),
                      ...splitEnds.map((y) => splitYear(y)),
                    ].join(" ")}
                  >
                    {#each yearAxis.values as v (v)}
                      <line
                        class="plot-grid"
                        x1="0"
                        y1={yOf(v, yearAxis)}
                        x2={CH_W}
                        y2={yOf(v, yearAxis)}
                      />
                    {/each}
                    {#each loan.years as y, i (y.year)}
                      {@const top = yOf(y.interest + y.principal, yearAxis)}
                      {@const cut = yOf(y.interest, yearAxis)}
                      <g class="plot-bar yr">
                        <title>{splitYear(y)}</title>
                        <rect
                          class="i"
                          x={columnX(i, n, CH_W)}
                          y={cut}
                          width={columnW(n, CH_W)}
                          height={Math.max(0, yOf(0, yearAxis) - cut)}
                        />
                        <!-- The surface gap between the two parts, as between columns. -->
                        <rect
                          class="p"
                          x={columnX(i, n, CH_W)}
                          y={top}
                          width={columnW(n, CH_W)}
                          height={Math.max(0, cut - top - SPLIT_GAP)}
                        />
                      </g>
                    {/each}
                    <line
                      class="plot-axis"
                      x1="0"
                      y1={yOf(0, yearAxis)}
                      x2={CH_W}
                      y2={yOf(0, yearAxis)}
                    />
                  </svg>
                  <!-- The two ends named in figures, for a reader who reads the
                   picture without touching it. Hidden from a screen reader,
                   which has both ends in the chart's name already. -->
                  <div class="split-x" aria-hidden="true">
                    {#each splitEnds as y (y.year)}
                      <span>
                        {t(COPY.crdYearN, $lang, { y: y.year })}
                        <b>{t(COPY.crdSplitEnd, $lang, { i: whole(y.interest, $lang) })}</b>
                      </span>
                    {/each}
                  </div>
                </div>
                <figcaption>
                  <span class="key i">{t(COPY.crdKeyInterest, $lang)}</span>
                  <span class="key p">{t(COPY.crdKeyPrincipal, $lang)}</span>
                </figcaption>
              </figure>
            </div>
          </div>
        {/if}
      </section>
    </div>
  {/if}

  <!-- 1 · what a normal rate is ------------------------------------------- -->
  {#if glance.rows.length}
    <section id="glance" class="desk">
      <div class="say">
        <h2>
          <span class="l-bg">{COPY.crdGlanceHead.bg}</span>
          <span class="l-en">{COPY.crdGlanceHead.en}</span>
        </h2>
        <p>
          <span class="l-bg">
            Вноската се смята по лихвата. Когато сравняваш две оферти, гледай ГПР, годишния процент
            на разходите: в него са и задължителните такси.
          </span>
          <span class="l-en">
            The payment is worked out from the interest rate. When you compare two offers, look at
            the APRC, the annual percentage rate of charge: it includes the compulsory fees too.
          </span>
        </p>
        <p>
          <a href="#rise">
            <span class="l-bg">С колко се вдига вноската, ако лихвата се качи →</span>
            <span class="l-en">How much the payment goes up if the rate does →</span>
          </a>
        </p>
      </div>
      <div class="show">
        <!-- `#rates` is the address the three home-loan rates have always had. -->
        <div class="stats" id="rates">
          {#each tiles as row (row.key)}
            {@render stat(
              `${number(row.value, 2, $lang)}%`,
              t(GLANCE_LABEL[row.key], $lang),
              WHOSE[row.publisher],
              row.refPeriod,
              row.sourceUrl
            )}
          {/each}
        </div>
        {#if stockHistory}
          {@const line = stockHistory.series}
          {@const axis = niceTicks(0, line.max, 5)}
          <div id="stock-history">
            <p class="point">
              {t(COPY.crdStockSaid, $lang, {
                from: periodLong(line.from, $lang),
                a: number(line.first.value, 2, $lang),
                b: number(line.latest.value, 2, $lang),
              })}
            </p>
            <figure class="chart">
              <div class="plot" use:readout={readAt(line.points, [[null, null, pct2]])}>
                {@render yAxis(
                  axis.values.map((v) => ({
                    at: tickAt(v, axis),
                    label: v === 0 ? "0" : `${number(v, Number.isInteger(v) ? 0 : 1, $lang)}%`,
                  }))
                )}
                <svg
                  class="pane"
                  viewBox="0 0 {CH_W} {CH_H}"
                  role="img"
                  aria-label={t(
                    peakWorthNaming(stockHistory.series)
                      ? COPY.crdChartStockRate
                      : COPY.crdChartStockRateNoPeak,
                    $lang,
                    {
                      from: periodLong(line.from, $lang),
                      to: periodLong(line.to, $lang),
                      fromPct: number(line.first?.value, 2, $lang),
                      toPct: number(line.latest?.value, 2, $lang),
                      peakPct: number(stockHistory.peak.value, 2, $lang),
                      peakAt: periodLong(stockHistory.peak.period, $lang),
                    }
                  )}
                >
                  {#each axis.values as v (v)}
                    <line class="plot-grid" x1="0" y1={yOf(v, axis)} x2={CH_W} y2={yOf(v, axis)} />
                  {/each}
                  {#each xTicks(line) as tick (tick.year)}
                    <line
                      class="plot-year"
                      x1={yearX(tick.at)}
                      y1="0"
                      x2={yearX(tick.at)}
                      y2={CH_H}
                    />
                  {/each}
                  <path class="plot-line" d={path(line, axis)} />
                  {@render lastPoint(line, axis)}
                  <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
                  {#each line.points as p, i (p.period)}
                    <rect
                      class="plot-hit"
                      x={xOf(i, line.points.length) - 2}
                      y="0"
                      width="4"
                      height={CH_H}
                    >
                      <title>{periodLong(p.period, $lang)}: {number(p.value, 2, $lang)}%</title>
                    </rect>
                  {/each}
                </svg>
                {@render xYears(xTicks(line))}
              </div>
            </figure>
            <p class="note">
              <a href={stockHistory.sourceUrl} rel="noopener">{t(COPY.crdWhoseBnb, $lang)}</a>
              · {periodLong(line.from, $lang)} – {periodLong(line.to, $lang)}
            </p>
          </div>
        {/if}
      </div>
      <!-- Every rate on the page, for a reader who searched for one: the
           caption carries the day we fetched it. -->
      <div class="more">
        <details class="read wide">
          {@render foldHead({ bg: "Всички лихви в една таблица", en: "Every rate in one table" })}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div
            class="scroll"
            role="region"
            tabindex="0"
            aria-label={t(COPY.crdGlanceHead, $lang)}
            use:scrollCue
          >
            <table class="fig-table glance">
              <caption>
                {t(COPY.crdGlanceCaption, $lang, {
                  d: glance.fetched
                    .map((d) => dateShort(d, $lang))
                    .join($lang === "bg" ? " и " : " and "),
                })}
                <br />
                <WhenNext lang={$lang} />
              </caption>
              <thead>
                <tr>
                  <th scope="col">{t(COPY.crdGlanceColWhat, $lang)}</th>
                  <th scope="col" class="num">{t(COPY.crdGlanceColRate, $lang)}</th>
                  <th scope="col">{t(COPY.crdGlanceColSource, $lang)}</th>
                </tr>
              </thead>
              <tbody>
                {#each glance.rows as row (row.key)}
                  <tr>
                    <th scope="row">{t(GLANCE_LABEL[row.key], $lang)}</th>
                    <td class="num mono">{number(row.value, 2, $lang)}%</td>
                    <td>
                      <a class="src" href={row.sourceUrl} rel="noopener">
                        {WHOSE[row.publisher]
                          ? `${t(WHOSE[row.publisher], $lang)} · `
                          : ""}{periodLong(row.refPeriod, $lang)}
                      </a>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  {/if}

  <!-- 2 · whether it can change ------------------------------------------- -->
  <section id="fixation" class="desk">
    <div class="say">
      <h2>
        <span class="l-bg">Може ли лихвата да се промени</span>
        <span class="l-en">Can the rate change</span>
      </h2>
    </div>
    <div class="show">
      <div class="stats">
        {@render stat(
          fixation.floating.value === null ? "—" : `${number(fixation.floating.value, 1, $lang)}%`,
          t(COPY.crdKFloating, $lang),
          COPY.crdWhoseBnb,
          fixation.period,
          fixation.floating.sourceUrl,
          "wide"
        )}
      </div>
      <p>
        <a href="#rise">
          <span class="l-bg">Колко повече ще плащаш, ако се качи →</span>
          <span class="l-en">What that would cost you →</span>
        </a>
      </p>
      <!-- One figure answers the heading, so the table and nineteen years of the
         same figure open on a press. -->
      <details class="read">
        {@render foldHead(CHART_AND)}
        <div class="pair">
          <div>
            <div
              class="scroll"
              use:scrollCue
              role="region"
              tabindex="0"
              aria-label={t(COPY.crdTblFixation, $lang)}
            >
              <table class="fig-table">
                <thead>
                  <tr>
                    <th scope="col">{t(COPY.crdColFixation, $lang)}</th>
                    <th scope="col" class="num">{t(COPY.crdColShare, $lang)}</th>
                    <th scope="col" class="num">{t(COPY.crdColRate, $lang)}</th>
                  </tr>
                </thead>
                <tbody>
                  {#each fixation.buckets as bucket (bucket.bucket)}
                    <tr>
                      <th scope="row">
                        {t(BUCKET_LABEL[bucket.bucket] ?? COPY.crdFixUpTo1y, $lang)}
                      </th>
                      <td class="num">
                        {bucket.sharePct === null ? "—" : `${number(bucket.sharePct, 2, $lang)}%`}
                      </td>
                      <td class="num" class:words={bucket.ratePct === null}>
                        {bucket.ratePct === null
                          ? t(bucket.thin ? COPY.crdFixThin : COPY.crdNoLending, $lang)
                          : `${number(bucket.ratePct, 2, $lang)}%`}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </div>
          {#if fixationHistory}
            {@const line = fixationHistory.series}
            {@const axis = niceTicks(0, line.max, 4)}
            <div>
              <p class="point">
                <span class="l-bg">
                  От {periodLong(line.from, "bg")} насам делът на кредитите от първия ред не е падал под
                  {number(fixationHistory.trough.value, 1, "bg")}%.
                </span>
                <span class="l-en">
                  Since {periodLong(line.from, "en")} the share of these loans has not fallen below {number(
                    fixationHistory.trough.value,
                    1,
                    "en"
                  )}%.
                </span>
              </p>
              <figure class="chart">
                <div class="plot" use:readout={readAt(line.points, [[null, null, pct2]])}>
                  {@render yAxis(
                    axis.values.map((v) => ({
                      at: tickAt(v, axis),
                      label: `${number(v, 0, $lang)}%`,
                    }))
                  )}
                  <svg
                    class="pane"
                    viewBox="0 0 {CH_W} {CH_H}"
                    role="img"
                    aria-label={t(COPY.crdChartFixation, $lang, {
                      from: periodLong(line.from, $lang),
                      to: periodLong(line.to, $lang),
                      troughPct: number(fixationHistory.trough.value, 1, $lang),
                      troughAt: periodLong(fixationHistory.trough.period, $lang),
                      toPct: number(fixationHistory.latest.value, 1, $lang),
                    })}
                  >
                    {#each axis.values as v (v)}
                      <line
                        class="plot-grid"
                        x1="0"
                        y1={yOf(v, axis)}
                        x2={CH_W}
                        y2={yOf(v, axis)}
                      />
                    {/each}
                    {#each xTicks(line) as tick (tick.year)}
                      <line
                        class="plot-year"
                        x1={yearX(tick.at)}
                        y1="0"
                        x2={yearX(tick.at)}
                        y2={CH_H}
                      />
                    {/each}
                    <path class="plot-line" d={path(line, axis)} />
                    <!-- **The one quarter «Как се чете» under this chart names.** A
                 share that never leaves 84-100% on an axis that has to contain
                 zero is a flat line with a notch in it, and «най-ниската му
                 стойност е през декември 2022 г.» sends a reader to find that
                 notch across nineteen years. The axis is not cropped to fix
                 that — it may not be — so the mark is what carries the reading
                 instead. Guarded on the trough not being the last point, which
                 is the case where `.plot-last` already marks it. -->
                    {#if fixationHistory.trough && fixationHistory.trough !== line.points.at(-1)}
                      {@const i = line.points.findIndex(
                        (p) => p.period === fixationHistory.trough.period
                      )}
                      {#if i >= 0}
                        <circle
                          class="plot-peak"
                          cx={xOf(i, line.points.length)}
                          cy={yOf(fixationHistory.trough.value, axis)}
                          aria-hidden="true"
                        />
                      {/if}
                    {/if}
                    {@render lastPoint(line, axis)}
                    <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
                    {#each line.points as p, i (p.period)}
                      <rect
                        class="plot-hit"
                        x={xOf(i, line.points.length) - 2}
                        y="0"
                        width="4"
                        height={CH_H}
                      >
                        <title>{periodLong(p.period, $lang)}: {number(p.value, 2, $lang)}%</title>
                      </rect>
                    {/each}
                  </svg>
                  {@render xYears(xTicks(line))}
                </div>
                <figcaption>
                  <span class="key peak">
                    <span class="l-bg">{COPY.crdKeyTrough.bg}</span><span class="l-en">
                      {COPY.crdKeyTrough.en}
                    </span>
                  </span>
                </figcaption>
              </figure>
              <p class="note">
                <a href={fixationHistory.sourceUrl} rel="noopener">{t(COPY.crdWhoseBnb, $lang)}</a>
                · {periodLong(line.from, $lang)} – {periodLong(line.to, $lang)} ·
                <span class="l-bg">дял от сумите, а не от броя на договорите</span>
                <span class="l-en">
                  a share of the amounts lent, not of the number of agreements
                </span>
              </p>
            </div>
          {/if}
        </div>
        <div class="read-body">
          <p>
            <span class="l-bg">
              БНБ брои заедно кредитите с плаваща лихва и тези, при които лихвата е фиксирана
              най-много за една година. Затова първият ред не значи, че лихвата е сигурна за една
              година, а че банката може да я промени още преди годината да е минала.
            </span>
            <span class="l-en">
              BNB counts variable-rate loans and loans fixed for up to a year together. So the first
              row does not mean the rate is safe for a year. It means the bank may change it before
              the year is over.
            </span>
          </p>
          <!-- Why the dip happened, and only where the dip is history: the
               sentence goes false the month a fresh low is the latest reading,
               which is the test the chart's own trough marker takes. -->
          {#if fixationHistory && troughWorthNaming(fixationHistory.series)}
            <p>
              <span class="l-bg">
                Делът е бил най-нисък през {periodLong(fixationHistory.trough.period, "bg")} Тогава лихвите
                в Европа се вдигаха и част от хората избраха фиксирана.
              </span>
              <span class="l-en">
                The share was lowest in {periodLong(fixationHistory.trough.period, "en")}. Rates
                across Europe were rising then and some borrowers fixed theirs.
              </span>
            </p>
          {/if}
          <p>
            <span class="l-bg">{COPY.crdBeforeEuro.bg}</span>
            <span class="l-en">{COPY.crdBeforeEuro.en}</span>
          </p>
        </div>
      </details>
    </div>
  </section>

  <!-- 3 · what the bank asks for ------------------------------------------ -->
  {#if limits}
    <section id="limits" class="desk">
      <div class="say">
        <h2>
          <span class="l-bg">Какво ще иска банката от теб</span>
          <span class="l-en">What the bank will ask of you</span>
        </h2>
        <p>
          <span class="l-bg">
            Това са правила на БНБ, в сила от {dateShort(limits.effectiveFrom, "bg")} Важат за всяка банка.
          </span>
          <span class="l-en">
            These are rules of the central bank (BNB), in force since {dateShort(
              limits.effectiveFrom,
              "en"
            )}. They bind every bank.
          </span>
        </p>
      </div>
      <div class="show">
        <div class="stats">
          {@render stat(
            `${integer(limits.minDownPaymentPct, $lang)}%`,
            t(COPY.crdKDown, $lang, { on100k: euro(limits.minDownOn100k, $lang) }),
            COPY.crdWhoseBnb,
            null,
            bnbRelease(limits.sourceUrl, $lang),
            "",
            soonOf("down", (v) =>
              t(COPY.crdSoonDown, $lang, {
                pct: integer(v, $lang),
                on100k: euro(downPaymentAhead(100_000, limitsAhead).eur, $lang),
              })
            )
          )}
          {@render stat(
            `${integer(limits.dstiMaxPct, $lang)}%`,
            t(COPY.crdKDsti, $lang),
            COPY.crdWhoseBnb,
            null,
            bnbRelease(limits.sourceUrl, $lang),
            "",
            soonOf("dsti", (v) => `${integer(v, $lang)}%`)
          )}
          {@render stat(
            t(COPY.crdYears, $lang, { n: integer(limits.maturityMaxYears, $lang) }),
            t(COPY.crdKTerm, $lang),
            COPY.crdWhoseBnb,
            null,
            bnbRelease(limits.sourceUrl, $lang),
            "",
            soonOf("term", (v) => t(COPY.crdYears, $lang, { n: integer(v, $lang) }))
          )}
        </div>
        <p>{t(COPY.limitsValuation, $lang)}</p>
      </div>
      <div class="more">
        <p>
          <a href={langHref("/sdelka/", "bg")} class="l-bg">
            Колко пари трябват в деня на сделката →
          </a>
          <a href={langHref("/sdelka/", "en")} class="l-en">
            How much cash you need on the day of the deal →
          </a>
        </p>
        <details class="read">
          {@render foldHead({
            bg: "Защо при нас границата е 30% от дохода",
            en: "Why our line is 30% of income",
          })}
          <div class="read-body">
            <p>
              <span class="l-bg">
                БНБ допуска вноските да стигнат {integer(limits.dstiMaxPct, "bg")}% от дохода на
                ръка: от 1000&nbsp;€ остават {euro(limits.leftOn1000.ceiling, "bg")} за всичко друго.
                При нашите {integer(limits.prudentDstiPct, "bg")}% остават {euro(
                  limits.leftOn1000.line,
                  "bg"
                )} и ще ти е по-леко, ако лихвата се качи. Нашата граница е по-строга от тази на БНБ и
                не я променяме.
              </span>
              <span class="l-en">
                BNB lets payments reach {integer(limits.dstiMaxPct, "en")}% of take-home income: out
                of €1,000 that leaves {euro(limits.leftOn1000.ceiling, "en")} for everything else. At
                our
                {integer(limits.prudentDstiPct, "en")}% it leaves {euro(
                  limits.leftOn1000.line,
                  "en"
                )}, with room if the rate goes up. Our line is stricter than BNB's and does not
                move.
              </span>
            </p>
          </div>
        </details>
      </div>
    </section>
  {/if}

  <!-- 4 · what the other loans cost ---------------------------------------- -->
  <section id="other" class="desk">
    <div class="say">
      <h2>
        <span class="l-bg">Какви са лихвите по другите кредити</span>
        <span class="l-en">The rates on other loans</span>
      </h2>
      <!-- The REASON, never the ordering: which is dearest is a fact about this
           month's payload, and a secured loan being priced below an unsecured
           one is not. -->
      <p>
        <span class="l-bg">
          При жилищния кредит самото жилище е гаранция за банката, затова обикновено това е
          най-евтиният начин да вземеш пари назаем.
        </span>
        <span class="l-en">
          With a home loan the home itself is the bank's security, which is why it is usually the
          cheapest way to borrow.
        </span>
      </p>
    </div>
    <div class="show pair">
      <div class="stats rows">
        {#each products.filter((p) => !p.isDeposit) as product (product.key)}
          <div class="stat">
            <strong>{number(product.rate.value, 2, $lang)}%</strong>
            <span class="lbl">{t(PRODUCT_LABEL[product.key], $lang)}</span>
            {#if product.yearOn1000Eur !== null}
              <span class="qty">
                {t(COPY.crdYearOn1000, $lang, { x: euro(product.yearOn1000Eur, $lang) })}
              </span>
            {/if}
            <a class="src" href={httpUrl(ecbPage(product.rate.sourceUrl))} rel="noopener">
              {t(COPY.crdWhoseEcb, $lang)} · {periodLong(product.rate.refPeriod, $lang)}
            </a>
          </div>
        {/each}
      </div>
      {#if productHistory}
        {@const axis = niceTicks(0, productHistory.scaleMax, 5)}
        {@const card = productHistory.series.card}
        {@const consumer = productHistory.series.consumer}
        {@const mortgageLine = productHistory.series.mortgage}
        <div>
          <p class="point">
            <span class="l-bg">Лихвата по нов договор, месец по месец</span>
            <span class="l-en">The rate on a new agreement, month by month</span>
          </p>
          <figure class="chart">
            <div
              class="plot"
              use:readout={readAt(card.points, [
                [COPY.crdKeyCard, null, pct2],
                [COPY.crdKeyConsumerLoan, consumer, pct2],
                [COPY.crdKeyMortgage, mortgageLine, pct2],
              ])}
            >
              {@render yAxis(
                axis.values.map((v) => ({ at: tickAt(v, axis), label: `${number(v, 0, $lang)}%` }))
              )}
              <svg
                class="pane"
                viewBox="0 0 {CH_W} {CH_TALL}"
                role="img"
                aria-label={t(
                  peakWorthNaming(consumer) ? COPY.crdChartPrices : COPY.crdChartPricesNoPeak,
                  $lang,
                  {
                    from: periodLong(productHistory.from, $lang),
                    to: periodLong(productHistory.to, $lang),
                    cardFrom: number(card.first.value, 2, $lang),
                    cardTo: number(card.latest.value, 2, $lang),
                    consFrom: number(consumer.first.value, 2, $lang),
                    consTo: number(consumer.latest.value, 2, $lang),
                    consPeak: number(consumer.peak.value, 2, $lang),
                    consPeakAt: periodLong(consumer.peak.period, $lang),
                    mortFrom: number(mortgageLine.first.value, 2, $lang),
                    mortTo: number(mortgageLine.latest.value, 2, $lang),
                  }
                )}
              >
                {#each axis.values as v (v)}
                  <line
                    class="plot-grid"
                    x1="0"
                    y1={yOf(v, axis, CH_TALL)}
                    x2={CH_W}
                    y2={yOf(v, axis, CH_TALL)}
                  />
                {/each}
                {#each xTicks(card) as tick (tick.year)}
                  <line
                    class="plot-year"
                    x1={yearX(tick.at)}
                    y1="0"
                    x2={yearX(tick.at)}
                    y2={CH_TALL}
                  />
                {/each}
                <!-- The mortgage is the floor the other two are read against, and it
                 is drawn at full weight rather than faded the way §6's debt total
                 is. That total is context behind its own components; this line is
                 the section's opening claim, and at 390px a 55%-opacity hairline
                 lying on the zero rule is a claim a phone cannot check. -->
                <path class="plot-line floor" d={path(mortgageLine, axis, CH_TALL)} />
                <path class="plot-line second" d={path(consumer, axis, CH_TALL)} />
                <path class="plot-line" d={path(card, axis, CH_TALL)} />
                {@render lastPoint(mortgageLine, axis, CH_TALL, "floor")}
                {@render lastPoint(consumer, axis, CH_TALL, "second")}
                {@render lastPoint(card, axis, CH_TALL)}
                <line
                  class="plot-axis"
                  x1="0"
                  y1={yOf(0, axis, CH_TALL)}
                  x2={CH_W}
                  y2={yOf(0, axis, CH_TALL)}
                />
                {#each card.points as p, i (p.period)}
                  <rect
                    class="plot-hit"
                    x={xOf(i, card.points.length) - 2}
                    y="0"
                    width="4"
                    height={CH_TALL}
                  >
                    <title>
                      {periodLong(p.period, $lang)}: {number(p.value, 2, $lang)}% ·
                      {number(consumer.points[i]?.value, 2, $lang)}% ·
                      {number(mortgageLine.points[i]?.value, 2, $lang)}%
                    </title>
                  </rect>
                {/each}
              </svg>
              {@render xYears(xTicks(card))}
            </div>
            <figcaption>
              <span class="key">{t(COPY.crdKeyCard, $lang)}</span>
              <span class="key consumer">{t(COPY.crdKeyConsumerLoan, $lang)}</span>
              <span class="key floor">{t(COPY.crdKeyMortgage, $lang)}</span>
            </figcaption>
          </figure>
          <p class="note">
            <a href={productHistory.sourceUrl} rel="noopener">{t(COPY.crdWhoseEcb, $lang)}</a>
            · {periodLong(productHistory.from, $lang)} – {periodLong(productHistory.to, $lang)} ·
            <span class="l-bg">до края на 2025 г. кредитите в левове, след това в евро</span>
            <span class="l-en">loans in leva until 2026, in euro since</span>
          </p>
        </div>
      {/if}
    </div>
    <div class="more">
      <details class="read">
        {@render foldHead(HOW_READ)}
        <div class="read-body">
          <p>
            <span class="l-bg">
              Лихвата за всеки 1000 € е наша сметка: толкова плащаш, ако ги дължиш цяла година.
            </span>
            <span class="l-en">
              The interest on every €1,000 is our arithmetic: it is what they cost if you owe them
              for a whole year.
            </span>
          </p>
          <!-- The amounts are a second publisher's: the ЕЦБ carry no
               outstanding volume for BG, so each brings its own source. -->
          {#each products.filter((p) => p.stockEurM !== null) as product (product.key)}
            <p>
              <span class="l-bg">
                {t(product.key === "card" ? COPY.crdOwedCard : COPY.crdOwedOverdraft, "bg", {
                  x: integer(product.stockEurM, "bg"),
                })}
              </span>
              <span class="l-en">
                {t(product.key === "card" ? COPY.crdOwedCard : COPY.crdOwedOverdraft, "en", {
                  x: integer(product.stockEurM, "en"),
                })}
              </span>
              <a class="src" href={httpUrl(product.stockSourceUrl)} rel="noopener">
                {t(COPY.crdWhoseBnb, $lang)} · {periodLong(product.stockRefPeriod, $lang)}
              </a>
            </p>
          {/each}
        </div>
      </details>
    </div>
  </section>

  <!-- 5 · the country, for the curious: closed under one heading, since none of
       it answers somebody asking for a loan. Each opens on its figure, its
       source beside it, and keeps its chart and its working a tap down. -->
  <section class="folded">
    <details class="fold" id="country">
      <summary>
        <span class="dc-caret" aria-hidden="true">›</span>
        <h2>
          <span class="l-bg">Още за кредитите в България</span>
          <span class="l-en">More on borrowing in Bulgaria</span>
        </h2>
        <span class="in">
          <span class="l-bg">дълг, спестявания, фирмени кредити, просрочени плащания</span>
          <span class="l-en">debt, savings, company loans, late payments</span>
        </span>
      </summary>
      <div class="bits">
        <section id="renegotiation">
          <h3>
            <span class="l-bg">Колко от новите кредити са всъщност стари</span>
            <span class="l-en">How many new loans are really old</span>
          </h3>
          {@render stat(
            renegotiation.share.value === null
              ? "—"
              : `${number(renegotiation.share.value, 1, $lang)}%`,
            t(COPY.crdKReneg, $lang),
            COPY.crdWhoseEcb,
            renegotiation.share.refPeriod,
            renegotiation.share.sourceUrl,
            "wide"
          )}
          <details class="read">
            {@render foldHead(HOW_READ)}
            <div class="read-body">
              <p>
                <span class="l-bg">
                  Когато човек договори нова лихва по стар кредит, статистиката го брои за нов.
                  Затова, когато в новините чуеш за „рекорден месец за жилищните кредити“, вътре са
                  и новите, и старите с нова лихва.
                </span>
                <span class="l-en">
                  When somebody agrees a new rate on an old loan, the statistics count it as a new
                  one. So when you hear of a “record month for home loans” in the news, it includes
                  both new loans and old ones with a new rate.
                </span>
              </p>
            </div>
          </details>
        </section>

        {#if owed}
          {@const stock = owed.series}
          <section id="owed">
            <h3>
              <span class="l-bg">Колко дължат домакинствата</span>
              <span class="l-en">How much households owe</span>
            </h3>
            {@render stat(
              owed.totalEurM === null ? "—" : t(COPY.crdBn, $lang, { x: bn(owed.totalEurM) }),
              t(COPY.crdKOwed, $lang),
              COPY.crdWhoseBnb,
              owed.refPeriod,
              owed.sourceUrl,
              "wide"
            )}
            <details class="read">
              {@render foldHead(CHART_AND)}
              {#if stock.total?.points.length > 1}
                {@const axis = niceTicks(0, stock.total.max, 4)}
                <figure class="chart">
                  <div
                    class="plot"
                    use:readout={readAt(stock.total.points, [
                      [COPY.crdKeyTotal, null, eurM],
                      [COPY.crdKeyHousing, stock.housing, eurM],
                      [COPY.crdKeyConsumer, stock.consumer, eurM],
                    ])}
                  >
                    {@render yAxis(
                      axis.values.map((v) => ({
                        at: tickAt(v, axis),
                        label: v === 0 ? "0" : bn(v, 0),
                      }))
                    )}
                    <svg
                      class="pane"
                      viewBox="0 0 {CH_W} {CH_TALL}"
                      role="img"
                      aria-label={t(COPY.crdChartStock, $lang, {
                        from: periodLong(stock.total.from, $lang),
                        to: periodLong(stock.total.to, $lang),
                        hFrom: integer(stock.housing?.first?.value, $lang),
                        hTo: integer(stock.housing?.latest?.value, $lang),
                        cFrom: integer(stock.consumer?.first?.value, $lang),
                        cTo: integer(stock.consumer?.latest?.value, $lang),
                      })}
                    >
                      {#each axis.values as v (v)}
                        <line
                          class="plot-grid"
                          x1="0"
                          y1={yOf(v, axis, CH_TALL)}
                          x2={CH_W}
                          y2={yOf(v, axis, CH_TALL)}
                        />
                      {/each}
                      {#each xTicks(stock.total) as tick (tick.year)}
                        <line
                          class="plot-year"
                          x1={yearX(tick.at)}
                          y1="0"
                          x2={yearX(tick.at)}
                          y2={CH_TALL}
                        />
                      {/each}
                      <!-- The total is the quiet line and the two components are the
                   story: housing overtook consumer credit and kept going. Drawn
                   total-first so the components sit on top of it. -->
                      <path class="plot-line total" d={path(stock.total, axis, CH_TALL)} />
                      <path class="plot-line" d={path(stock.housing, axis, CH_TALL)} />
                      <path class="plot-line second" d={path(stock.consumer, axis, CH_TALL)} />
                      {@render lastPoint(stock.total, axis, CH_TALL, "total")}
                      {@render lastPoint(stock.consumer, axis, CH_TALL, "second")}
                      {@render lastPoint(stock.housing, axis, CH_TALL)}
                      <line
                        class="plot-axis"
                        x1="0"
                        y1={yOf(0, axis, CH_TALL)}
                        x2={CH_W}
                        y2={yOf(0, axis, CH_TALL)}
                      />
                      {#each stock.total.points as p, i (p.period)}
                        <rect
                          class="plot-hit"
                          x={xOf(i, stock.total.points.length) - 2}
                          y="0"
                          width="4"
                          height={CH_TALL}
                        >
                          <title>
                            {periodLong(p.period, $lang)}: {integer(p.value, $lang)}
                            {t(COPY.crdStockUnit, $lang)}
                          </title>
                        </rect>
                      {/each}
                    </svg>
                    {@render xYears(xTicks(stock.total))}
                  </div>
                  <figcaption>
                    <span class="key total">{t(COPY.crdKeyTotal, $lang)}</span>
                    <span class="key housing">{t(COPY.crdKeyHousing, $lang)}</span>
                    <span class="key consumer">{t(COPY.crdKeyConsumer, $lang)}</span>
                    <span>{t(COPY.crdAxisBn, $lang)}</span>
                  </figcaption>
                </figure>
              {/if}

              <div
                class="scroll"
                use:scrollCue
                role="region"
                tabindex="0"
                aria-label={t(COPY.crdTblOwed, $lang)}
              >
                <table class="fig-table">
                  <thead>
                    <tr>
                      <th scope="col">{t(COPY.crdColBlock, $lang)}</th>
                      <th scope="col" class="num">{t(COPY.crdColOwed, $lang)}</th>
                      <th scope="col" class="num">{t(COPY.crdColOwedShare, $lang)}</th>
                      <th scope="col" class="num">{t(COPY.crdColRate, $lang)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {#each owed.blocks as row (row.block)}
                      <tr>
                        <th scope="row">
                          {t(BLOCK_LABEL[row.block] ?? COPY.crdBlockOther, $lang)}
                        </th>
                        <td class="num">
                          {row.volumeEurM === null ? "—" : `${integer(row.volumeEurM, $lang)}`}
                        </td>
                        <td class="num">
                          {row.sharePct === null ? "—" : `${number(row.sharePct, 1, $lang)}%`}
                        </td>
                        <td class="num">
                          {row.ratePct === null ? "—" : `${number(row.ratePct, 2, $lang)}%`}
                        </td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
              <div class="read-body">
                {#if owed.ratePct !== null}
                  <p>{t(COPY.crdKOwedRate, $lang, { pct: number(owed.ratePct, 2, $lang) })}</p>
                {/if}
                <p>
                  <span class="l-bg">
                    Сумите и лихвите са от БНБ. Картите са включени в овърдрафта, така че нищо не е
                    броено два пъти.
                  </span>
                  <span class="l-en">
                    The amounts and the rates are BNB's. Cards are inside the overdraft row, so
                    nothing is counted twice.
                  </span>
                </p>
                <p>
                  <span class="l-bg">{COPY.crdBeforeEuro.bg}</span>
                  <span class="l-en">{COPY.crdBeforeEuro.en}</span>
                </p>
              </div>
            </details>
          </section>
        {/if}

        {#if savings}
          {@const held = savings.series}
          <section id="savings">
            <h3>
              <span class="l-bg">Колко имат домакинствата в банките и колко дължат</span>
              <span class="l-en">What households have in the bank and what they owe</span>
            </h3>
            <!-- The ratio is ours, so it is not a `.stat`: every one of those is a
               publisher's figure with a link out to it. Both sides of the
               division are linked where it is stated. -->
            <p class="ours">
              <strong>{savings.ratio === null ? "—" : euro(savings.ratio, $lang, 2)}</strong>
              <span class="l-bg">
                имат домакинствата в банките срещу всяко евро, което дължат. През {periodLong(
                  savings.from,
                  "bg"
                )} са имали {euro(savings.ratioFirst, "bg", 2)}.
              </span>
              <span class="l-en">
                is what households have in the banks for every euro they owe. In {periodLong(
                  savings.from,
                  "en"
                )} it was {euro(savings.ratioFirst, "en", 2)}.
              </span>
              <span class="src">
                <span class="l-bg">
                  наша сметка: <a href={httpUrl(ecbPage(savings.depositsSourceUrl))} rel="noopener">
                    парите
                  </a>, разделени на
                  <a href={httpUrl(ecbPage(savings.loansSourceUrl))} rel="noopener">дълга</a>, ЕЦБ · {periodLong(
                    savings.refPeriod,
                    "bg"
                  )}
                </span>
                <span class="l-en">
                  our arithmetic: <a
                    href={httpUrl(ecbPage(savings.depositsSourceUrl))}
                    rel="noopener"
                  >
                    the money
                  </a>
                  divided by
                  <a href={httpUrl(ecbPage(savings.loansSourceUrl))} rel="noopener">the debt</a>,
                  ECB · {periodLong(savings.refPeriod, "en")}
                </span>
              </span>
            </p>
            <details class="read">
              {@render foldHead(CHART_AND)}
              <div class="stats">
                {@render stat(
                  savings.depositsEurM === null
                    ? "—"
                    : t(COPY.crdBn, $lang, { x: bn(savings.depositsEurM) }),
                  t(COPY.crdKHeld, $lang),
                  COPY.crdWhoseEcb,
                  savings.refPeriod,
                  savings.depositsSourceUrl
                )}
                {@render stat(
                  savings.loansEurM === null
                    ? "—"
                    : t(COPY.crdBn, $lang, { x: bn(savings.loansEurM) }),
                  t(COPY.crdKHeldOwed, $lang),
                  COPY.crdWhoseEcb,
                  savings.refPeriod,
                  savings.loansSourceUrl
                )}
              </div>
              {#if held.deposits?.points.length > 1 && held.loans?.points.length > 1}
                {@const axis = niceTicks(0, savings.scaleMax, 4)}
                <figure class="chart">
                  <div
                    class="plot"
                    use:readout={readAt(held.deposits.points, [
                      [COPY.crdKeyHeld, null, eurM],
                      [COPY.crdKeyOwedBsi, held.loans, eurM],
                    ])}
                  >
                    {@render yAxis(
                      axis.values.map((v) => ({
                        at: tickAt(v, axis),
                        label: v === 0 ? "0" : bn(v, 0),
                      }))
                    )}
                    <svg
                      class="pane"
                      viewBox="0 0 {CH_W} {CH_H}"
                      role="img"
                      aria-label={t(COPY.crdChartSavings, $lang, {
                        from: periodLong(savings.from, $lang),
                        to: periodLong(savings.to, $lang),
                        dFrom: integer(held.deposits.first?.value, $lang),
                        dTo: integer(held.deposits.latest?.value, $lang),
                        lFrom: integer(held.loans.first?.value, $lang),
                        lTo: integer(held.loans.latest?.value, $lang),
                        rFrom: number(savings.ratioFirst, 2, $lang),
                        rTo: number(savings.ratioLatest, 2, $lang),
                      })}
                    >
                      {#each axis.values as v (v)}
                        <line
                          class="plot-grid"
                          x1="0"
                          y1={yOf(v, axis)}
                          x2={CH_W}
                          y2={yOf(v, axis)}
                        />
                      {/each}
                      {#each xTicks(held.deposits) as tick (tick.year)}
                        <line
                          class="plot-year"
                          x1={yearX(tick.at)}
                          y1="0"
                          x2={yearX(tick.at)}
                          y2={CH_H}
                        />
                      {/each}
                      <path class="plot-line" d={path(held.deposits, axis)} />
                      <path class="plot-line second" d={path(held.loans, axis)} />
                      {@render lastPoint(held.loans, axis, CH_H, "second")}
                      {@render lastPoint(held.deposits, axis)}
                      <line
                        class="plot-axis"
                        x1="0"
                        y1={yOf(0, axis)}
                        x2={CH_W}
                        y2={yOf(0, axis)}
                      />
                      <!-- One hit box per month carrying both readings, because the
                   question a reader has at a given month is the gap rather than
                   either line, and two overlapping targets answer half of it. -->
                      {#each held.deposits.points as p, i (p.period)}
                        <rect
                          class="plot-hit"
                          x={xOf(i, held.deposits.points.length) - 2}
                          y="0"
                          width="4"
                          height={CH_H}
                        >
                          <title>
                            {periodLong(p.period, $lang)}: {integer(p.value, $lang)} / {integer(
                              held.loans.points[i]?.value,
                              $lang
                            )}
                            {t(COPY.crdStockUnit, $lang)}
                          </title>
                        </rect>
                      {/each}
                    </svg>
                    {@render xYears(xTicks(held.deposits))}
                  </div>
                  <figcaption>
                    <span class="key">{t(COPY.crdKeyHeld, $lang)}</span>
                    <span class="key consumer">{t(COPY.crdKeyOwedBsi, $lang)}</span>
                    <span>{t(COPY.crdAxisBn, $lang)}</span>
                  </figcaption>
                </figure>
              {/if}
              <div class="read-body">
                <p>
                  <span class="l-bg">
                    Дългът тук е {bgWith(number(savings.crossCheckPct, 1, "bg"))}
                    {number(savings.crossCheckPct, 1, "bg")}% по-голям, отколкото при БНБ, защото
                    ЕЦБ брои към домакинствата и читалищата, църквите и синдикатите. И двете суми
                    тук са от ЕЦБ, за да са сметнати по един и същи начин. За България ги има от {periodLong(
                      savings.startsAt,
                      "bg"
                    )}
                  </span>
                  <span class="l-en">
                    The debt here is {number(savings.crossCheckPct, 1, "en")}% larger than BNB
                    counts it, because the ECB puts community centres, churches and trade unions in
                    with households. Both amounts here are the ECB's, so they are counted in the
                    same way. The figures for Bulgaria start in {periodLong(
                      savings.startsAt,
                      "en"
                    )}.
                  </span>
                </p>
              </div>
            </details>
          </section>
        {/if}

        <!-- What the bank pays the reader, in one place: a new deposit, against
           what the money already in one and in a current account earns. -->
        {#if termDeposit}
          <section id="deposits">
            <h3>
              <span class="l-bg">Колко лихва ти плаща банката</span>
              <span class="l-en">What the bank pays you</span>
            </h3>
            {@render stat(
              `${number(termDeposit.rate.value, 2, $lang)}%`,
              t(COPY.crdDepositNew, $lang),
              COPY.crdWhoseEcb,
              termDeposit.rate.refPeriod,
              termDeposit.rate.sourceUrl,
              "wide pays"
            )}
            <div class="stats rows">
              {#if termDeposit.stockRatePct !== null}
                {@render stat(
                  `${number(termDeposit.stockRatePct, 2, $lang)}%`,
                  t(COPY.crdDepositStock, $lang),
                  COPY.crdWhoseEcb,
                  termDeposit.stockRefPeriod,
                  termDeposit.stockSourceUrl
                )}
              {/if}
              {#if overnight}
                {@render stat(
                  `${number(overnight.value, 2, $lang)}%`,
                  t(COPY.crdDepositCurrent, $lang),
                  COPY.crdWhoseEcb,
                  overnight.refPeriod,
                  overnight.sourceUrl
                )}
              {/if}
            </div>
          </section>
        {/if}

        {#if spread}
          {@const axis = niceTicks(0, spread.scaleMax, 5)}
          {@const business = spread.series.business}
          {@const home = spread.series.home}
          <section id="business">
            <h3>
              <span class="l-bg">Колко лихва плащат фирмите</span>
              <span class="l-en">What companies pay</span>
            </h3>
            {@render stat(
              spread.business.value === null ? "—" : `${number(spread.business.value, 2, $lang)}%`,
              t(COPY.crdKBusiness, $lang),
              COPY.crdWhoseEcb,
              spread.business.refPeriod,
              spread.business.sourceUrl,
              "wide"
            )}
            <details class="read">
              {@render foldHead(CHART_AND)}
              {@render stat(
                spread.home.value === null ? "—" : `${number(spread.home.value, 2, $lang)}%`,
                t(COPY.crdKHomeBuyer, $lang),
                COPY.crdWhoseEcb,
                spread.home.refPeriod,
                spread.home.sourceUrl
              )}
              <figure class="chart">
                <div
                  class="plot"
                  use:readout={readAt(spread.gap.points, [
                    [COPY.crdKeyBusiness, business, pct2],
                    [COPY.crdKeyHomeBuyer, home, pct2],
                    [null, null, (v) => `${signed(v, 2, $lang)} ${t(COPY.rankPp, $lang)}`],
                  ])}
                >
                  {@render yAxis(
                    axis.values.map((v) => ({
                      at: tickAt(v, axis),
                      label: v === 0 ? "0" : `${number(v, Number.isInteger(v) ? 0 : 1, $lang)}%`,
                    }))
                  )}
                  <svg
                    class="pane"
                    viewBox="0 0 {CH_W} {CH_H}"
                    role="img"
                    aria-label={t(COPY.crdChartSpread, $lang, {
                      from: periodLong(spread.from, $lang),
                      to: periodLong(spread.to, $lang),
                      bFrom: number(business.first?.value, 2, $lang),
                      bTo: number(business.latest?.value, 2, $lang),
                      hFrom: number(home.first?.value, 2, $lang),
                      hTo: number(home.latest?.value, 2, $lang),
                      min: signed(spread.gap.narrowest.value, 2, $lang),
                      minAt: periodLong(spread.gap.narrowest.period, $lang),
                      max: signed(spread.gap.widest.value, 2, $lang),
                      maxAt: periodLong(spread.gap.widest.period, $lang),
                    })}
                  >
                    {#each axis.values as v (v)}
                      <line
                        class="plot-grid"
                        x1="0"
                        y1={yOf(v, axis)}
                        x2={CH_W}
                        y2={yOf(v, axis)}
                      />
                    {/each}
                    {#each xTicks(home) as tick (tick.year)}
                      <line
                        class="plot-year"
                        x1={yearX(tick.at)}
                        y1="0"
                        x2={yearX(tick.at)}
                        y2={CH_H}
                      />
                    {/each}
                    <path class="plot-line second" d={path(business, axis)} />
                    <path class="plot-line" d={path(home, axis)} />
                    {@render lastPoint(business, axis, CH_H, "second")}
                    {@render lastPoint(home, axis)}
                    <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
                    {#each spread.gap.points as p, i (p.period)}
                      <rect
                        class="plot-hit"
                        x={xOf(i, spread.gap.points.length) - 2}
                        y="0"
                        width="4"
                        height={CH_H}
                      >
                        <title>
                          {periodLong(p.period, $lang)}: {number(
                            business.points[i]?.value,
                            2,
                            $lang
                          )}% ·
                          {number(home.points[i]?.value, 2, $lang)}% ·
                          {signed(p.value, 2, $lang)}
                        </title>
                      </rect>
                    {/each}
                  </svg>
                  {@render xYears(xTicks(home))}
                </div>
                <figcaption>
                  <span class="key">{t(COPY.crdKeyHomeBuyer, $lang)}</span>
                  <span class="key consumer">{t(COPY.crdKeyBusiness, $lang)}</span>
                </figcaption>
              </figure>
              <div class="read-body">
                <!-- WHY they can come apart, never which is dearer today: the
                   ordering is this month's payload, the funding is structural.
                   The deposit claim is `#savings`'s own. -->
                <p>
                  <span class="l-bg">
                    На всеки 100&nbsp;€ кредит фирмите плащат {dearer(
                      spread.gap.latest.value,
                      "bg"
                    )} лихва на година, отколкото хората, които купуват жилище (наша сметка: едната лихва
                    минус другата, за {periodLong(spread.gap.latest.period, "bg")}). Най-голяма беше
                    разликата през {periodLong(spread.gap.widest.period, "bg")}: {dearer(
                      spread.gap.widest.value,
                      "bg"
                    )}. През {periodLong(spread.gap.narrowest.period, "bg")} фирмите плащаха {dearer(
                      spread.gap.narrowest.value,
                      "bg"
                    )}.
                  </span>
                  <span class="l-en">
                    On every €100 borrowed a firm pays {dearer(spread.gap.latest.value, "en")} interest
                    a year than a home buyer (our arithmetic: one rate minus the other, for {periodLong(
                      spread.gap.latest.period,
                      "en"
                    )}). The gap was widest in {periodLong(spread.gap.widest.period, "en")}: {dearer(
                      spread.gap.widest.value,
                      "en"
                    )}. In {periodLong(spread.gap.narrowest.period, "en")} a firm paid {dearer(
                      spread.gap.narrowest.value,
                      "en"
                    )}.
                  </span>
                </p>
                <p>
                  <span class="l-bg">
                    Двете лихви невинаги се движат заедно. Тази за фирмите следва по-бързо лихвата
                    на ЕЦБ. Парите за жилищни кредити банките взимат от това, което хората държат
                    при тях, а по разплащателните сметки плащат само {overnight
                      ? number(overnight.value, 2, "bg")
                      : "—"}%.
                  </span>
                  <span class="l-en">
                    The two rates do not always move together. The company rate follows the ECB's
                    rate more quickly. Banks make home loans from the money people keep with them,
                    and on money in a current account they pay {overnight
                      ? number(overnight.value, 2, "en")
                      : "—"}%.
                  </span>
                </p>
              </div>
            </details>
          </section>
        {/if}

        {#if arrears}
          <section id="arrears">
            <h3>
              <span class="l-bg">Каква част от дълга не се връща навреме</span>
              <span class="l-en">How much is not paid on time</span>
            </h3>
            {@render stat(
              arrears.households === null ? "—" : `${number(arrears.households, 2, $lang)}%`,
              t(COPY.crdKArrears, $lang),
              COPY.crdWhoseEcb,
              arrears.refPeriod,
              arrears.scopeSourceUrls.households,
              "wide"
            )}
            <details class="read">
              {@render foldHead(CHART_AND)}
              <div class="stats">
                {@render stat(
                  arrears.corporations === null
                    ? "—"
                    : `${number(arrears.corporations, 2, $lang)}%`,
                  t(COPY.crdKArrearsFirms, $lang),
                  COPY.crdWhoseEcb,
                  arrears.refPeriod,
                  arrears.scopeSourceUrls.corporations
                )}
                {@render stat(
                  arrears.allCounterparties === null
                    ? "—"
                    : `${number(arrears.allCounterparties, 2, $lang)}%`,
                  t(COPY.crdKArrearsAll, $lang),
                  COPY.crdWhoseEcb,
                  arrears.refPeriod,
                  arrears.scopeSourceUrls.all
                )}
              </div>
              {#if arrears.series.households.points.length > 1}
                {@const axis = niceTicks(
                  0,
                  Math.max(arrears.series.corporations.max, arrears.series.households.max),
                  4
                )}
                <figure class="chart">
                  <div
                    class="plot"
                    use:readout={readAt(arrears.series.households.points, [
                      [COPY.crdKeyHouseholds, null, pct2],
                      [COPY.crdKeyFirms, arrears.series.corporations, pct2],
                    ])}
                  >
                    {@render yAxis(
                      axis.values.map((v) => ({
                        at: tickAt(v, axis),
                        label: v === 0 ? "0" : `${number(v, 0, $lang)}%`,
                      }))
                    )}
                    <svg
                      class="pane"
                      viewBox="0 0 {CH_W} {CH_H}"
                      role="img"
                      aria-label={t(COPY.crdChartArrears, $lang, {
                        from: periodLong(arrears.series.households.from, $lang),
                        to: periodLong(arrears.series.households.to, $lang),
                        hFrom: number(arrears.series.households.first?.value, 2, $lang),
                        hTo: number(arrears.series.households.latest?.value, 2, $lang),
                        cFrom: number(arrears.series.corporations.first?.value, 2, $lang),
                        cTo: number(arrears.series.corporations.latest?.value, 2, $lang),
                      })}
                    >
                      {#each axis.values as v (v)}
                        <line
                          class="plot-grid"
                          x1="0"
                          y1={yOf(v, axis)}
                          x2={CH_W}
                          y2={yOf(v, axis)}
                        />
                      {/each}
                      {#each xTicks(arrears.series.households) as tick (tick.year)}
                        <line
                          class="plot-year"
                          x1={yearX(tick.at)}
                          y1="0"
                          x2={yearX(tick.at)}
                          y2={CH_H}
                        />
                      {/each}
                      <path class="plot-line second" d={path(arrears.series.corporations, axis)} />
                      <path class="plot-line" d={path(arrears.series.households, axis)} />
                      {@render lastPoint(arrears.series.corporations, axis, CH_H, "second")}
                      {@render lastPoint(arrears.series.households, axis)}
                      <line
                        class="plot-axis"
                        x1="0"
                        y1={yOf(0, axis)}
                        x2={CH_W}
                        y2={yOf(0, axis)}
                      />
                      {#each arrears.series.households.points as p, i (p.period)}
                        <rect
                          class="plot-hit"
                          x={xOf(i, arrears.series.households.points.length) - 4}
                          y="0"
                          width="8"
                          height={CH_H}
                        >
                          <title>{periodLong(p.period, $lang)}: {number(p.value, 2, $lang)}%</title>
                        </rect>
                      {/each}
                    </svg>
                    {@render xYears(xTicks(arrears.series.households))}
                  </div>
                  <figcaption>
                    <span class="key housing">{t(COPY.crdKeyHouseholds, $lang)}</span>
                    <span class="key consumer">{t(COPY.crdKeyFirms, $lang)}</span>
                  </figcaption>
                </figure>
              {/if}
              <div class="read-body">
                <p>
                  <span class="l-bg">
                    В новините обикновено излиза числото за всички кредити заедно. Данните тук
                    излизат около пет месеца след края на тримесечието, затова са по-стари от
                    лихвите горе. БНБ има и свое число, смятано по друг начин.
                  </span>
                  <span class="l-en">
                    The news usually quotes the figure for every loan together. The figures here
                    come out about five months after the end of the quarter, so they are older than
                    the rates above. BNB has a figure of its own, worked out another way.
                  </span>
                </p>
              </div>
            </details>
          </section>
        {/if}
      </div>
    </details>
  </section>

  <NextQuestions from="credit" />
</main>

<!-- The two snippets both charts share. The tick VALUES come out of `plot.js`
     and these place them: HTML in a gutter beside the box, because inside an SVG
     scaled to the viewport an 11px label reaches a phone at 6.2px. `chart.css`
     carries the grid that makes a percentage `top` land on its own gridline. -->
<!--
  The newest reading, marked.

  Every figure on this page is the last point of some series, and on a plot 230
  quarters wide that point is a stub at the right edge with nothing to say it is
  the one the paragraph above just quoted. `chart.css#.plot-last` paints the
  ground around it so it reads as a point rather than as the line thickening.
-->
{#snippet lastPoint(series, axis, h = CH_H, cls = "")}
  {@const p = series?.points?.[series.points.length - 1]}
  {#if p}
    <circle class="plot-last {cls}" cx={CH_W} cy={yOf(p.value, axis, h)} aria-hidden="true" />
  {/if}
{/snippet}

{#snippet yAxis(ticks)}
  <!-- Keyed by place and each label printed once: on a loan of a few euro
       several gridlines round to the same «0 €», and a repeated key throws. -->
  <div class="yaxis" aria-hidden="true">
    {#each ticks.filter((tick, i) => ticks.findIndex((o) => o.label === tick.label) === i) as tick (tick.at)}
      <span class="plot-tick" style="top:{tick.at.toFixed(2)}%">{tick.label}</span>
    {/each}
  </div>
{/snippet}

{#snippet xYears(ticks)}
  <div class="xyears" aria-hidden="true">
    {#each ticks as tick (tick.year)}
      <span
        class="plot-tick"
        style="left:{tick.at.toFixed(2)}%; transform:translateX({tick.at < 5
          ? '0'
          : tick.at > 95
            ? '-100%'
            : '-50%'})"
      >
        {tick.year}
      </span>
    {/each}
  </div>
{/snippet}

<SiteFooter page="credit" />

<style>
  .credit {
    padding-bottom: 64px;
    /* The skip link's target: a bare `#main` jump parks the h1 under what
       `--masthead-h` says is stuck. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* The page's own sections and their headings, and only those: the loan
     tool's cards wear `card.css`'s labels, and a bare `h2` here would outrank
     them by coming later in the cascade. */
  main > section {
    margin-top: 40px;
    /* A link to a section lands it under the stuck masthead, not behind it. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .fold h2,
  .say > h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    letter-spacing: -0.012em;
    margin: 0 0 10px;
    color: var(--ink);
  }
  p {
    max-width: var(--measure);
    margin: 0 0 12px;
  }
  .note {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .note a {
    color: inherit;
  }
  .src {
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  /* A figure on a phone is a line: what it is on the left, how much on the
     right, so five of them read as a list and not as five screens. */
  .stats {
    margin: 4px 0 14px;
  }
  .stat {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 16px;
    row-gap: 3px;
    padding: 11px 0;
    border-top: 1px solid var(--line);
  }
  .stats > .stat:last-child:not(.wide) {
    border-bottom: 1px solid var(--line);
  }
  .stat strong {
    grid-column: 2;
    grid-row: 1 / span 4;
    font-size: var(--fs-h2);
    line-height: 1.1;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }
  .stat .lbl {
    grid-column: 1;
    font-size: var(--fs-meta);
    color: var(--ink-2);
    line-height: 1.35;
  }
  .stat :is(.qty, .src, .soon) {
    grid-column: 1;
  }
  .stat :is(.src, .soon) {
    margin-top: calc(-1 * var(--over-link));
  }
  .stat .soon {
    justify-self: start;
    font-size: var(--fs-meta);
    font-weight: 600;
    line-height: 1.35;
    color: var(--ink);
  }
  @media (pointer: coarse) {
    .stat .soon {
      margin-bottom: 4px;
    }
  }
  .stat .qty {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* Where one figure is the section, it is hung from a rule at its full size:
     `docs/design.md` §"A figure is hung from a rule, not drawn in a box". */
  .stat.wide {
    display: flex;
    flex-direction: column;
    gap: 4px;
    border: 0;
    border-top: 2px solid var(--ink);
    padding: 11px 0 0;
  }
  .stat.wide strong {
    font-size: var(--fs-figure);
    line-height: 1.02;
    letter-spacing: -0.025em;
  }
  /* What the bank pays the reader, in the colour of money coming to them. */
  .stat.pays strong {
    color: var(--real-ink);
  }
  /* Six in a row on a phone are a list again, under their own rule. */
  @media (max-width: 47.99em) {
    .bits .stat.wide {
      display: grid;
      column-gap: 16px;
      padding-bottom: 4px;
    }
    .bits .stat.wide strong {
      font-size: var(--fs-h2);
      line-height: 1.1;
    }
  }
  @media screen and (min-width: 48em) {
    /* Room for the figures of one section side by side, each hung like the
       single one. A list beside a chart stays a list. */
    .stats:not(.rows) {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: 22px;
    }
    .stats:not(.rows) > .stat:not(.wide) {
      display: flex;
      flex-direction: column;
      gap: 4px;
      border: 0;
      border-top: 2px solid var(--ink);
      padding: 11px 0 0;
    }
    .stats:not(.rows) > .stat strong {
      font-size: var(--fs-figure);
      line-height: 1.02;
      letter-spacing: -0.025em;
    }
  }
  .chart + .note {
    margin-top: 6px;
  }
  /* What a chart shows, over it and in words. */
  .point {
    margin: 0 0 8px;
    font-weight: 600;
    font-size: var(--fs-meta);
    color: var(--ink);
  }
  /* The one figure on this page nobody published, led by its number like the
     published ones beside it and dated by both sides of the division. */
  .ours {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 16px;
    border-top: 2px solid var(--ink);
    padding-top: 11px;
    margin-bottom: 0;
    font-size: var(--fs-meta);
    line-height: 1.35;
    color: var(--ink-2);
  }
  .ours > * {
    grid-column: 1;
  }
  .ours strong {
    grid-column: 2;
    grid-row: 1 / span 3;
    font-size: var(--fs-h2);
    line-height: 1.1;
    letter-spacing: -0.02em;
    color: var(--ink);
  }
  @media screen and (min-width: 48em) {
    .ours {
      display: block;
    }
    .ours strong {
      display: block;
      font-size: var(--fs-figure);
      line-height: 1.02;
      letter-spacing: -0.025em;
      margin-bottom: 4px;
    }
  }
  .ours .src {
    display: block;
    margin-top: 4px;
  }
  .ours .src a {
    color: inherit;
  }

  /* The figures about the country: six of one weight, as many abreast as the
     screen holds, each with its chart folded under it. */
  .bits {
    margin-top: 20px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: 28px 3rem;
    align-items: start;
  }
  .bits > section {
    min-width: 0;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .bits h3 {
    margin: 0 0 8px;
    font-size: var(--fs-strong);
    line-height: 1.3;
  }

  /* The debt total is context for the two lines that cross over it, so it is
     the quiet one — a third saturated stroke would make the picture a contest
     between three series when the reading is housing against consumer, with
     their sum behind it. */
  :global(.plot-line.total) {
    stroke: var(--ink-2);
    stroke-width: 1;
    stroke-dasharray: none;
    opacity: 0.55;
  }
  /* The third line on the price chart. The neutral ink at full strength and
     undashed, so it is told from the dashed second line by pattern rather than
     by weight — and `.total` may not serve, because it fades to 55% on the
     argument that a sum behind two components is context. This line is one of
     the three being compared. */
  :global(.plot-line.floor) {
    stroke: var(--ink-2);
    stroke-width: 1.5;
  }
  /* The end markers for the two lines that are not `--real` or `--series-2`.
     Each takes the stroke of its own line, or the mark at the end of a series
     names a colour the series is not drawn in. */
  :global(.plot-last.total) {
    fill: var(--ink-2);
    opacity: 0.55;
  }
  :global(.plot-last.floor) {
    fill: var(--ink-2);
  }
  /* The ring on a series' own record reading, and its key. `--real` here rather
     than the index chart's `--series-2`, for the reason every other mark on
     these plots takes its line's colour: a ring drawn in a hue the line is not
     names a series that is not there. */
  :global(.plot-peak) {
    r: 4.2;
    fill: none;
    stroke: var(--real);
    stroke-width: 2;
  }
  .chart figcaption .key.peak::before {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    border: 2px solid var(--real);
    vertical-align: -1px;
  }
  /* The legend. Each key carries the stroke of the line it names, drawn as a
     short rule before the word rather than a swatch, so the mark in the caption
     is the same mark as in the plot. */
  .chart figcaption .key::before {
    content: "";
    display: inline-block;
    width: 14px;
    height: 0;
    margin-right: 5px;
    vertical-align: 0.22em;
    border-top: 2px solid var(--real);
  }
  .chart figcaption .key.consumer::before {
    height: 2px;
    border-top: 0;
    background: var(--key-second);
  }
  .chart figcaption .key.total::before {
    border-top-width: 1px;
    border-top-color: var(--ink-2);
    opacity: 0.55;
  }
  .chart figcaption .key.floor::before {
    border-top-color: var(--ink-2);
  }
  /* The four rows and their chart stand abreast, which a measure has no room for. */
  #fixation .read {
    max-width: none;
  }
  /* A sentence where the other rows print a rate, so it may take two lines. */
  #fixation td.words {
    white-space: normal;
  }
  /* Three columns do not want the whole measure, for the reason
     `.fig-table.afford` gives on /market/. The provenance cell is set in the
     cards' own source register, so the table and the card agree. */
  .fig-table.glance {
    max-width: 40rem;
  }
  /* Four short rows beside a chart: the heads wrap so the figures fit. */
  #fixation .fig-table thead th {
    white-space: normal;
  }
  /* A period broken before its «г.» reads as two things. A phone has no room
     for the line, and there the wrap beats a table that scrolls sideways. */
  @media (min-width: 640px) {
    .glance .src {
      white-space: nowrap;
    }
  }
  /* The horizontal scroll box the tables sit in, and the focus ring that makes
     it reachable by keyboard. `fig-table.css` styles the table; the box around
     it is the page's. */
  .scroll {
    overflow-x: auto;
    margin: 0 0 10px;
  }

  /* ---- the loan tool ------------------------------------------------------ */
  /* Deal's grid, at this page's column: ask and its refinements on the left,
     the answer on the right, and on a phone the answer between the two, since
     the amount, the term and the rate decide it and the rest only measure it
     (`card.css` §".m-col" is why `display: contents`). */
  .loan-grid {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    gap: 18px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
    align-items: start;
    margin-top: 14px;
  }
  .loan-col {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  /* On a desk the answer is two columns of its own, so the receipt and what a
     higher rate does to it are on one screen with the boxes. */
  @media screen and (min-width: 72em) {
    .loan-grid {
      grid-template-columns: minmax(0, 20rem) minmax(0, 1fr);
    }
    .answer {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 2.5rem;
      align-items: start;
    }
    .answer > .empty {
      grid-column: 1 / -1;
    }
  }
  @media (max-width: 820px) {
    .loan-grid {
      grid-template-columns: minmax(0, 1fr);
    }
    .loan-col {
      display: contents;
    }
    .ask {
      order: 1;
    }
    .answer {
      order: 2;
    }
    .more {
      order: 3;
    }
  }
  .wait {
    min-height: 100vh;
    min-height: 100svh;
  }
  .wait .m-card {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .shape {
    display: block;
    background: var(--paper-2);
    border-radius: var(--radius);
  }
  .seg-shape {
    width: 220px;
    height: 34px;
  }
  .label {
    width: 140px;
    height: 14px;
  }
  .box {
    height: 40px;
  }
  .nojs {
    margin: 0;
    color: var(--ink-2);
  }
  /* Two halves in a 20rem card as well, where the shared minimum stacks them. */
  .ask .side {
    margin-bottom: 16px;
    grid-template-columns: repeat(auto-fit, minmax(min(7.5rem, 100%), 1fr));
  }
  .ask > :global(.field),
  .more > :global(.field) {
    margin-bottom: 14px;
  }
  /* The term and the rate on one row while both fit, each on its own once the
     text is large enough that they do not. */
  .two {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .two > :global(.field) {
    flex: 1 1 8rem;
    min-width: 0;
  }
  .rate-src {
    margin: 8px 0 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .rate-src .src {
    margin-left: 4px;
    color: var(--muted);
  }
  .back {
    margin-top: 10px;
    font: inherit;
    font-size: var(--fs-small);
    color: var(--ink-2);
    background: transparent;
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    padding: 6px 12px;
    min-height: 44px;
    cursor: pointer;
  }
  .back:hover {
    border-color: var(--real);
    color: var(--real-ink);
  }
  .more > :global(.field:last-child) {
    margin-bottom: 0;
  }
  .why,
  .instead {
    margin-bottom: 14px;
  }

  .answer {
    min-width: 0;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .empty {
    margin: 0 0 12px;
    color: var(--muted);
    font-size: var(--fs-meta);
  }
  .figure {
    display: flex;
    flex-direction: column;
    gap: 2px;
    border-top: 2px solid var(--ink);
    padding-top: 10px;
    margin-bottom: 14px;
  }
  .figure strong {
    font-size: min(var(--fs-hero), 13vw);
    line-height: 1.05;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .figure .k {
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .said {
    margin: 0 0 10px;
    color: var(--ink-2);
    font-size: var(--fs-meta);
  }
  .said .over {
    color: var(--erode-ink);
  }
  .said .under {
    color: var(--real-ink);
  }
  .answer h3.sub {
    margin: 0 0 8px;
  }
  .part + .part,
  .col + .col {
    margin-top: 26px;
  }
  @media screen and (min-width: 72em) {
    .col + .col {
      margin-top: 0;
    }
  }
  .eg {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    margin-bottom: 14px;
  }
  .eg b {
    color: var(--ink);
  }
  .eg > a {
    color: inherit;
  }
  .which {
    margin-top: 10px;
  }
  .which > p {
    margin: 10px 0 0;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .sum > .print {
    margin: 14px 0 4px;
  }
  .bank,
  .bank + .note {
    margin: 10px 0 0;
  }
  .soon-note :global(.limits-note) {
    margin: 14px 0;
    padding-left: 12px;
    border-left: 3px solid var(--control-line);
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .soon-note :global(.limits-note b) {
    color: var(--ink);
  }

  /* The receipt is `/sdelka/`'s, line for line, so a reader who goes on to
     the deal page reads its sums the same way. */
  .receipt {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-meta);
  }
  .receipt caption {
    text-align: left;
    font-size: var(--fs-small);
    color: var(--muted);
    padding-bottom: 6px;
  }
  .receipt thead th {
    font-size: var(--fs-fine);
    font-weight: 600;
    color: var(--muted);
    text-align: left;
    border-bottom: 1px solid var(--line);
    padding: 0 0 4px;
  }
  .receipt th,
  .receipt td {
    vertical-align: top;
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  .receipt tbody th {
    font-weight: 400;
    text-align: left;
    padding-right: 12px;
  }
  .receipt .num {
    text-align: right;
    white-space: nowrap;
  }
  /* Words rather than an amount, and at 200% text wider than a phone's card. */
  .receipt .term .num {
    white-space: normal;
  }
  .receipt .sum th,
  .receipt .sum td {
    font-weight: 600;
  }
  .receipt .grand th,
  .receipt .grand td {
    border-top: 2px solid var(--ink);
    border-bottom: 0;
  }
  /* A line that wraps on screen, as the deal page's do: at 200% text on a
     phone a label and its amount do not fit side by side. */
  @media screen {
    .receipt thead,
    .receipt tbody {
      display: block;
    }
    .receipt tr {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      column-gap: 12px;
      border-bottom: 1px solid var(--line);
    }
    .receipt th,
    .receipt td,
    .receipt thead th,
    .receipt .grand th,
    .receipt .grand td {
      border: 0;
    }
    .receipt th:first-child {
      flex: 1 1 0;
    }
    .receipt .num {
      margin-left: auto;
    }
    .receipt tr.grand {
      border-top: 2px solid var(--ink);
      border-bottom: 0;
    }
  }

  /* The amortisation picture: interest in the second series' blue, the
     principal in `--real`, and the column the readout is on at full strength
     while the rest step back. */
  .split-pane .i {
    fill: var(--series-2);
  }
  .split-pane .p {
    fill: var(--real);
  }
  .split-pane:has(:global(.is-read)) .yr:not(:global(.is-read)) {
    opacity: 0.45;
  }
  .split-x {
    grid-column: 2;
    min-width: 0;
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 4px;
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  .split-x > span {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .split-x > span:last-child:not(:only-child) {
    text-align: right;
  }
  .split-x b {
    font-weight: 500;
    color: var(--ink-2);
  }
  .split-fig {
    margin-top: 0;
  }
  .chart.split-fig figcaption .key::before {
    width: 10px;
    height: 10px;
    border-top: 0;
    border-radius: 2px;
    vertical-align: -1px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .chart.split-fig figcaption .key.i::before {
    background: var(--series-2);
  }
  .chart.split-fig figcaption .key.p::before {
    background: var(--real);
  }

  /* The share of pay on one scale with both lines on it: this site's above the
     bar, БНБ's below, so their labels never meet whatever the scale. */
  .meter {
    position: relative;
    margin: 6px 0 12px;
    padding: 1.6em 0;
    font-size: var(--fs-fine);
  }
  .meter .track {
    display: block;
    height: 10px;
    background: var(--paper-2);
    border: 1px solid var(--line);
    border-radius: 999px;
    overflow: hidden;
  }
  .meter .fill {
    display: block;
    height: 100%;
    background: var(--real);
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .meter .fill.over {
    background: var(--erode);
  }
  .meter .mark {
    position: absolute;
    top: 1.6em;
    height: 12px;
    margin-top: -1px;
    border-left: 2px solid var(--ink);
    transform: translateX(-1px);
  }
  .meter .mark.ceil {
    border-left-style: dashed;
    border-left-color: var(--ink-2);
  }
  .meter .ml {
    position: absolute;
    left: 0;
    transform: translateX(-50%);
    white-space: nowrap;
    font-family: var(--mono);
    color: var(--ink-2);
  }
  .meter .line .ml {
    bottom: calc(100% + 3px);
  }
  .meter .ceil .ml {
    top: calc(100% + 3px);
  }

  /* The payment at each rate, on one scale: today's in the ink every bar
     shares, and what the higher rate adds to it in the colour of a cost. */
  .rise {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .rise ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .rise li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 5px 12px;
    padding: 9px 0;
    border-top: 1px solid var(--line);
  }
  .rise .at {
    font-family: var(--mono);
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .rise .at i {
    font-style: normal;
    color: var(--muted);
  }
  .rise .bar {
    grid-column: 1 / -1;
    display: flex;
    height: 10px;
    background: var(--paper-2);
  }
  .rise .bar span {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .rise .base {
    background: var(--muted);
  }
  .rise .plus {
    background: var(--erode);
  }
  .rise .extra {
    grid-column: 1 / -1;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .print {
    font: inherit;
    font-size: var(--fs-meta);
    color: var(--ink-2);
    background: var(--paper-2);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    padding: 8px 14px;
    min-height: 44px;
    cursor: pointer;
  }

  /* A section's working, and in the country's figures its chart too. */
  .read {
    margin: 10px 0 0;
    max-width: var(--measure);
  }
  /* Clear of the chip's 44px hit area, so a tap beside it opens nothing else. */
  .read > :global(summary + *) {
    margin-top: 12px;
  }
  .read-body,
  .read > .scroll {
    margin-top: 12px;
    padding-left: 12px;
    border-left: 1px solid var(--line-2);
  }
  .read > :global(.chart) {
    margin-top: 14px;
  }
  .read-body > :global(p) {
    margin: 0 0 10px;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }

  /* On paper the sums, not the boxes: the figure, the receipt, the split and
     what it means print, and the controls that only produced them do not. */
  @media print {
    .ask,
    .more,
    .empty,
    /* Its only lines were the prompts, which are not printed. */
    .you:not(:has(.said)) > .sub {
      display: none !important;
    }
    .loan-grid {
      display: block;
    }
    .m-card {
      border: 0;
      padding: 0;
    }
    .figure strong {
      font-size: var(--fs-h2);
    }
    /* A line's end marker and the hit band round its last point sit half past
       the plot's right edge: on screen in the gutter, on a sheet cut off. */
    .chart {
      padding-right: 8px;
    }
  }
</style>
