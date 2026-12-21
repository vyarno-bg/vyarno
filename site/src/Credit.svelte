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
   * Under it the country's figures, built like `/market/`: prerendered in both
   * languages, every figure carrying its publisher, its period and a link to the
   * table it came from. A phone reader meets headings and figures; the prose
   * that explains them waits one tap down, behind «Как се чете».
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
  import { lang, langHref, offerToLanguageSwitch, takeCarriedFor } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote from "./components/FieldNote.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import { COPY, HOME, t } from "./lib/content.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import LimitsNote from "./lib/LimitsNote.svelte";
  import WhenNext from "./lib/WhenNext.svelte";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { lendingLimitsAhead, mortgageInForce } from "./lib/view/home.js";
  import { loanPanel, loanRate, rateIsUsable } from "./lib/view/loan.js";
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
    dateShort,
    decimalText,
    euro,
    httpUrl,
    integer,
    number,
    parseAmount,
    parsePercent,
    periodLong,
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

  const basis = $derived(creditLoanBasis(mortgage, today));
  $effect(() => {
    if (!rateOwn) rateText = basis.rate ? decimalText(basis.rate.value, $lang) : "";
  });
  const rate = $derived(
    loanRate(rateOwn ? parsePercent(rateText) : null, basis.rate?.value ?? null)
  );
  const loan = $derived(
    loanPanel({
      ask,
      amount: parseAmount(amountText),
      payment: parseAmount(paymentText),
      rate,
      termYears: term,
      netIncome: parseAmount(netText),
      price: parseAmount(priceText),
      limits: basis.limits,
    })
  );
  // The box each sentence waits on, for `JumpTo`, and the sentence.
  const WAITS_ON = { amount: "crAmount", payment: "crPayment", term: "crYears", rate: "crRate" };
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

  const amountNote = (value) => (unreadable(value, parseAmount) ? COPY.fieldNotNumber : null);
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
  const products = $derived(creditProducts(data.credit ?? null));
  const glance = $derived(creditGlance(mortgage, data.credit ?? null));
  // The five a reader comes for, as figures; the table under them has them all.
  const TILE_KEYS = ["aar", "aprc", "outstanding", "consumer", "deposit_term"];
  const tiles = $derived(glance.rows.filter((row) => TILE_KEYS.includes(row.key)));
  const productHistory = $derived(creditProductHistory(data.credit ?? null, mortgage));
  const owed = $derived(creditOutstanding(data.credit ?? null));
  const savings = $derived(creditSavings(data.credit ?? null));
  const arrears = $derived(creditArrears(data.credit ?? null));
  const spread = $derived(creditBusinessSpread(data.credit ?? null, mortgage));
  // A lookup rather than arithmetic: §9's explanation names what a current
  // account pays, and the figure is the one §8 already prints.
  const overnight = $derived(
    products.find((product) => product.key === "deposit_overnight")?.rate.value ?? null
  );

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
    aprc: COPY.howKAprc,
    outstanding: COPY.howKStock,
    consumer: COPY.crdPConsumer,
    consumer_aprc: COPY.crdGlanceConsumerAprc,
    overdraft: COPY.crdPOverdraft,
    card: COPY.crdPCard,
    deposit_term: COPY.crdPDepositTerm,
    deposit_overnight: COPY.crdPDepositOvernight,
  };
  const WHOSE = { ecb: COPY.crdWhoseEcb, bnb: COPY.crdWhoseBnb };

  const BLOCK_LABEL = {
    consumer: COPY.crdBlockConsumer,
    housing: COPY.crdBlockHousing,
    other: COPY.crdBlockOther,
    overdraft: COPY.crdBlockOverdraft,
  };
</script>

{#snippet amountField(id, label, hint, value, onInput)}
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
    <span class="unit" data-u="€">
      <input
        {id}
        type="text"
        inputmode="decimal"
        autocomplete="off"
        {value}
        oninput={(e) => onInput(e.currentTarget.value)}
        aria-invalid={amountNote(value) ? "true" : undefined}
        aria-describedby={amountNote(value) ? `${id}-note` : undefined}
      />
    </span>
    <FieldNote id="{id}-note" copy={amountNote(value)} />
  </div>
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

<!-- The one control every section's explanation hides behind, so a phone
     reader scrolls through headings and figures and opens the prose they want. -->
{#snippet readHead()}
  <summary class="disclose">
    <span class="dc-caret" aria-hidden="true">›</span>
    <span class="l-bg">Как се чете</span>
    <span class="l-en">How to read it</span>
  </summary>
{/snippet}

<SiteHeader page="/credit/" tagline={COPY.creditTagline ?? COPY.brandSmall} />

<main id="main" class="credit wrap">
  <h1>
    <span class="l-bg">Кредитен калкулатор и лихвите по кредити в България</span>
    <span class="l-en">Loan calculator and interest rates in Bulgaria</span>
  </h1>
  <p class="lede">
    <span class="l-bg">
      Колко ще плащаш и колко можеш да вземеш, сметнато в браузъра ти. Под сметката са лихвите в
      България, всяка от БНБ или ЕЦБ, с период и връзка към източника.
    </span>
    <span class="l-en">
      What you will pay and how much you can borrow, worked out in your browser. Under it are
      Bulgaria's rates, each from BNB or the ECB, with its period and a link to the source.
    </span>
  </p>

  <DataLate {notice} inset />

  {#if prerender}
    <!-- The calculator's place, held by the build (the module comment says
         why). A window tall, so nothing a reader is looking at moves when the
         bundle mounts. -->
    <div class="loan-grid wait">
      <div class="m-card">
        <span class="shape seg-shape" aria-hidden="true"></span>
        <span class="shape label" aria-hidden="true"></span>
        <span class="shape box" aria-hidden="true"></span>
        <noscript>
          <p class="nojs">
            <span class="l-bg">
              Сметката се прави в браузъра ти и без JavaScript не може да тръгне. Лихвите, от които
              тръгва, са по-долу.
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
    <div class="loan-grid" id="loan">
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
              (v) => (amountText = v)
            )}
          {:else}
            {@render amountField(
              "crPayment",
              COPY.crdPaymentK,
              { bg: "на месец", en: "a month" },
              paymentText,
              (v) => (paymentText = v)
            )}
          {/if}

          <div class="pair">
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
                    : rate.pct === null
                      ? "crRate-src"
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
          <!-- Whose rate the sums are at, beside the box that holds it: the
               published one with its month and its table, or the reader's own,
               one tap from the published one again. -->
          <p class="rate-src" id="crRate-src">
            {#if rate.own}
              {t(COPY.crdRateOwn, $lang)}
            {:else if basis.rate}
              {t(COPY.dealRateNew, $lang, { p: periodLong(basis.rate.refPeriod, $lang) })}
              <a
                class="src"
                href={httpUrl(basis.rate.sourceUrl)}
                rel="noopener"
                aria-label={t(COPY.dealRateSrcK, $lang)}
              >
                ↗
              </a>
            {:else}
              {t(COPY.crdRateNone, $lang)}
            {/if}
          </p>
          <!-- Which kind of rate that is, since the two are worked differently;
               the view says which (`view/loan.js#loanRate`). -->
          {#if rate.pct !== null}
            <p class="rate-src" id="crRate-kind">
              {rate.basis === "nominal"
                ? t(COPY.crdRateNominal, $lang)
                : t(COPY.crdRateEffective, $lang, {
                    aar: pct(rate.pct, $lang),
                    nom: pct(rate.contractPct, $lang),
                  })}
            </p>
          {/if}
          {#if rateOwn && basis.rate}
            <button type="button" class="back" onclick={() => (rateOwn = false)}>
              {t(COPY.crdRateBack, $lang, { pct: pct(basis.rate.value, $lang) })}
            </button>
          {:else if basis.aprc}
            <!-- The cost of the same credit with the bank's charges in it, so
                 the cheaper figure is never the only one beside the box. For
                 comparing; the sums are never worked out at it. -->
            <p class="rate-src">
              {t(COPY.crdRateAprc, $lang, {
                pct: pct(basis.aprc.value, $lang),
                p: periodLong(basis.aprc.refPeriod, $lang),
              })}
            </p>
          {/if}
        </div>

        <!-- MORE: two figures that do not change the loan, only what it is
             measured against. -->
        <div class="m-card more">
          <h2>
            <span class="l-bg">За да видиш какво значи за теб</span>
            <span class="l-en">To see what it means for you</span>
          </h2>
          {@render amountField(
            "crNet",
            COPY.crdNetK,
            { bg: "по желание, за границата от 30%", en: "optional, for the 30% line" },
            netText,
            (v) => (netText = v)
          )}
          {@render amountField(
            "crPrice",
            COPY.crdPriceK,
            {
              bg: "по желание, за самоучастието, което иска БНБ",
              en: "optional, for the down payment BNB requires",
            },
            priceText,
            (v) => (priceText = v)
          )}
        </div>
      </div>

      <!-- ANSWER: one figure, the receipt under it, and what it means. -->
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
          <div class="figure" aria-live="polite" aria-atomic="true">
            <strong class="mono">{money(ask === "pay" ? loan.payment : loan.loan, $lang)}</strong>
            <span class="k">{t(ask === "pay" ? COPY.crdPayK : COPY.crdBorrowK, $lang)}</span>
          </div>
          {#if loan.termCut}
            <p class="note">{t(COPY.crdTermCut, $lang, { max: integer(loan.term, $lang) })}</p>
          {/if}
          <table class="receipt">
            <caption>{t(COPY.crdReceipt, $lang)}</caption>
            <thead>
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

          <!-- How each year's payments divide, on a scale in euros: every
               column is the same twelve payments, interest stands on the floor
               so its shrinking reads as a height from zero, and the readout
               names any year under a pointer, a finger or the arrow keys. -->
          <h3 class="sub">
            <span class="l-bg">Колко от всяка година отива за лихва</span>
            <span class="l-en">How much of each year goes to interest</span>
          </h3>
          {@const n = loan.years.length}
          {@const yearAxis = niceTicks(0, loan.payment * 12, 4)}
          <figure class="chart split-fig">
            <div
              class="plot"
              use:readout={{
                n,
                kind: "column",
                hint: t(COPY.readoutHint, $lang),
                text: (i) =>
                  t(COPY.crdSplitYear, $lang, {
                    y: loan.years[i].year,
                    i: whole(loan.years[i].interest, $lang),
                    p: whole(loan.years[i].principal, $lang),
                  }),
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
                aria-label={t(COPY.crdChartSplit, $lang, {
                  i1: whole(loan.years[0].interest, $lang),
                  p1: whole(loan.years[0].principal, $lang),
                  tN: integer(loan.term, $lang),
                  iN: whole(loan.years.at(-1).interest, $lang),
                  pN: whole(loan.years.at(-1).principal, $lang),
                })}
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
                    <title>
                      {t(COPY.crdSplitYear, $lang, {
                        y: y.year,
                        i: whole(y.interest, $lang),
                        p: whole(y.principal, $lang),
                      })}
                    </title>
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
                {#each [loan.years[0], loan.years.at(-1)] as y (y.year)}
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

          <h3 class="sub">
            <span class="l-bg">Какво значи за теб</span>
            <span class="l-en">What it means for you</span>
          </h3>
          {#if loan.share}
            {@const share = loan.share}
            {@const gap = Math.abs(loan.payment - share.lineEur)}
            <p class="said">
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
              {:else}
                <b class="over">{t(COPY.dealBuyAt, $lang)}</b>
              {/if}
              {#if share.overCeiling}
                {t(COPY.crdOverCeiling, $lang, { dsti: integer(share.ceilingPct, $lang) })}
              {/if}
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
                  class:over={share.side !== "under"}
                  style="width:{Math.min(100, (100 * share.pct) / share.scaleMax).toFixed(2)}%"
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
            <p class="note">
              <span class="l-bg">{COPY.homeMortExcludes.bg}</span>
              <span class="l-en">{COPY.homeMortExcludes.en}</span>
            </p>
          {:else}
            <p class="empty">
              <JumpTo to="crNet">
                <span class="l-bg">
                  Напиши нетния си доход и тук излиза каква част от него е вноската.
                </span>
                <span class="l-en">
                  Type your net income and the share of it the payment takes appears here.
                </span>
              </JumpTo>
            </p>
          {/if}
          {#if loan.price}
            {@const p = loan.price}
            <p class="said">
              {t(COPY.crdLtv, $lang, {
                ltv: number(p.ltvPct, p.ltvDigits, $lang),
                down: whole(Math.max(0, p.downPayment), $lang),
                max: integer(p.maxLtvPct, $lang),
                min: whole(p.minDown, $lang),
              })}
              {#if p.side === "over"}
                <b class="over">{t(COPY.crdLtvOver, $lang, { gap: whole(p.short, $lang) })}</b>
              {:else if p.side === "at"}
                <b>{t(COPY.crdLtvAt, $lang)}</b>
              {/if}
            </p>
          {:else}
            <p class="empty">
              <JumpTo to="crPrice">
                <span class="l-bg">
                  Напиши цената на жилището и тук излиза колко от нея е кредитът и колко самоучастие
                  иска БНБ.
                </span>
                <span class="l-en">
                  Type the home's price and how much of it the loan is, and the down payment BNB
                  requires, appear here.
                </span>
              </JumpTo>
            </p>
          {/if}
          <LimitsNote ahead={basis.limitsAhead} />

          <!-- Fixed steps on the reader's own loan, said to be arithmetic. No
               step is likelier than another and none is a forecast (P5). -->
          <h3 class="sub">
            <span class="l-bg">Ако лихвата се промени</span>
            <span class="l-en">If the rate changes</span>
          </h3>
          <p class="note">
            <span class="l-bg">
              Същият кредит, сметнат с по-висока лихва за целия срок. Това е аритметика, а не
              прогноза за лихвите.
            </span>
            <span class="l-en">
              The same loan, worked out at a higher rate for the whole term. This is arithmetic, not
              a forecast of rates.
            </span>
          </p>
          <table class="receipt steps">
            <caption class="sr">{t(COPY.crdStepsK, $lang)}</caption>
            <thead>
              <tr>
                <th scope="col">{t(COPY.crdGlanceColRate, $lang)}</th>
                <th scope="col" class="num">{t(COPY.crdColPayment, $lang)}</th>
                <th scope="col" class="num">{t(COPY.crdColMore, $lang)}</th>
              </tr>
            </thead>
            <tbody>
              {#each loan.steps as step (step.plus)}
                <tr>
                  <th scope="row">{pct(step.ratePct, $lang)}% (+{step.plus})</th>
                  <td class="num mono">{money(step.payment, $lang)}</td>
                  <td class="num mono">+{money(step.more, $lang)}</td>
                </tr>
              {/each}
            </tbody>
          </table>

          <p class="onward">
            <a href={langHref("/sdelka/", $lang)}>
              <span class="l-bg">Сметни и разходите по сделката: нотариус, данък, вписване →</span>
              <span class="l-en">Work out the deal's costs too: notary, tax, registration →</span>
            </a>
          </p>
          <button type="button" class="print" onclick={() => window.print()}>
            <span class="l-bg">Отпечатай сметката</span>
            <span class="l-en">Print the sums</span>
          </button>
        {/if}
      </section>
    </div>
  {/if}

  <!-- Every rate on the page, the five a reader comes for as figures and all
       of them in one table a tap down: a reader who searched for a rate gets
       it first, and the table's caption carries the day we fetched it. -->
  {#if glance.rows.length}
    <section id="glance">
      <h2>
        <span class="l-bg">{COPY.crdGlanceHead.bg}</span>
        <span class="l-en">{COPY.crdGlanceHead.en}</span>
      </h2>
      <!-- `#rates` is the address the three home-loan rates have always had. -->
      <div class="stats" id="rates">
        {#each tiles as row (row.key)}
          <div class="stat" class:pays={row.key.startsWith("deposit")}>
            <strong>{number(row.value, 2, $lang)}%</strong>
            <span class="lbl">{t(GLANCE_LABEL[row.key], $lang)}</span>
            <a class="src" href={row.sourceUrl} rel="noopener">
              {WHOSE[row.publisher] ? `${t(WHOSE[row.publisher], $lang)} · ` : ""}{periodLong(
                row.refPeriod,
                $lang
              )}
            </a>
          </div>
        {/each}
      </div>
      <details class="read">
        {@render readHead()}
        <div class="read-body">
          <p>
            <span class="l-bg">
              Първата е лихвата, от която се смята вноската. Втората е ГПР, тоест годишен процент на
              разходите: същите кредити, но с таксите, които банката изисква, за да ти отпусне
              заема. Затова е по-висока, и не с нея се смята вноската. Третата не е за нов кредит: в
              нея влизат и договори отпреди години.
            </span>
            <span class="l-en">
              The first is the rate the monthly payment is worked out from. The second is the APRC,
              the annual percentage rate of charge: the same loans with the fees the bank requires
              in order to lend, so it is higher, and it is not the one the payment is worked out
              from. The third is not for a new loan at all: agreements signed years ago are in it
              too.
            </span>
          </p>
        </div>
      </details>
      <details class="read">
        <summary class="disclose">
          <span class="dc-caret" aria-hidden="true">›</span>
          <span class="l-bg">Всички лихви в една таблица</span>
          <span class="l-en">Every rate in one table</span>
        </summary>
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
                <th scope="col" class="num">{t(COPY.crdColRate, $lang)}</th>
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
    </section>
  {/if}

  <!-- 2 ------------------------------------------------------------------ -->
  {#if stockHistory}
    {@const line = stockHistory.series}
    {@const axis = niceTicks(0, line.max, 5)}
    <section id="stock-history">
      <h2>
        <span class="l-bg">Как се е движила лихвата по изплащаните кредити</span>
        <span class="l-en">How the rate on loans being repaid has moved</span>
      </h2>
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
              <line class="plot-year" x1={yearX(tick.at)} y1="0" x2={yearX(tick.at)} y2={CH_H} />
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
        · {periodLong(line.from, $lang)} – {periodLong(line.to, $lang)} ·
        <span class="l-bg">
          лихвите в евро преди 2026 г. са възстановени от БНБ от отчетите в лева и в евро, а не
          наблюдавани по онова време
        </span>
        <span class="l-en">
          euro rates before 2026 were reconstructed by BNB from the lev and euro reporting, not
          observed at the time
        </span>
      </p>
      <details class="read">
        {@render readHead()}
        <div class="read-body">
          <p>
            <span class="l-bg">
              Това е третата лихва отгоре, месец по месец. Мени се бавно, защото е средно по целия
              остатък от стари и нови договори: спадне ли пазарът, тук се вижда чак когато старите
              кредити се изплатят или се предоговорят.
            </span>
            <span class="l-en">
              This is the third rate above, month by month. It moves slowly because it averages the
              whole outstanding book of old and new agreements: when the market falls, it shows here
              only as the older loans are repaid or repriced.
            </span>
          </p>
        </div>
      </details>
    </section>
  {/if}

  <!-- 3 ------------------------------------------------------------------ -->
  <section id="fixation">
    <h2>
      <span class="l-bg">Колко дълго е фиксирана лихвата</span>
      <span class="l-en">How long the rate is fixed for</span>
    </h2>
    <div class="stats">
      <div class="stat wide">
        <strong>
          {fixation.floating.value === null ? "—" : `${number(fixation.floating.value, 1, $lang)}%`}
        </strong>
        <span class="lbl">{t(COPY.crdKFloating, $lang)}</span>
        {#if fixation.floating.sourceUrl}
          <a class="src" href={fixation.floating.sourceUrl} rel="noopener">
            {t(COPY.crdWhoseBnb, $lang)} · {periodLong(fixation.period, $lang)}
          </a>
        {/if}
      </div>
    </div>
    {#if fixationHistory}
      {@const line = fixationHistory.series}
      {@const axis = niceTicks(0, line.max, 4)}
      <figure class="chart">
        <div class="plot" use:readout={readAt(line.points, [[null, null, pct2]])}>
          {@render yAxis(
            axis.values.map((v) => ({ at: tickAt(v, axis), label: `${number(v, 0, $lang)}%` }))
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
              <line class="plot-grid" x1="0" y1={yOf(v, axis)} x2={CH_W} y2={yOf(v, axis)} />
            {/each}
            {#each xTicks(line) as tick (tick.year)}
              <line class="plot-year" x1={yearX(tick.at)} y1="0" x2={yearX(tick.at)} y2={CH_H} />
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
              {@const i = line.points.findIndex((p) => p.period === fixationHistory.trough.period)}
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
        <span class="l-bg">
          делът е от обема на новото кредитиране, а не от броя на договорите, а данните в евро преди
          2026 г. са възстановени от БНБ от отчетите в лева и в евро
        </span>
        <span class="l-en">
          the share is of the volume of new lending, not of the number of agreements, and the euro
          figures before 2026 were reconstructed by BNB from the lev and euro reporting
        </span>
      </p>
    {/if}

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
              <th scope="row">{t(BUCKET_LABEL[bucket.bucket] ?? COPY.crdFixUpTo1y, $lang)}</th>
              <td class="num">
                {bucket.sharePct === null ? "—" : `${number(bucket.sharePct, 2, $lang)}%`}
              </td>
              <td class="num">
                {bucket.ratePct === null
                  ? t(COPY.crdNoLending, $lang)
                  : `${number(bucket.ratePct, 2, $lang)}%`}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <details class="read">
      {@render readHead()}
      <div class="read-body">
        <p>
          <span class="l-bg">
            БНБ брои заедно кредитите с плаваща лихва и тези, фиксирани за до една година, и го
            казва в бележка под таблицата. Затова първият ред на таблицата не значи, че лихвата е
            фиксирана за година, а че банката може да я промени в рамките на година.
          </span>
          <span class="l-en">
            BNB count variable-rate loans and loans fixed for up to a year as one bucket, and say so
            in a footnote under the table. So the table's first row does not mean the rate is fixed
            for a year, but that the bank may change it within a year.
          </span>
        </p>
        {#if fixationHistory}
          <!-- WHY the dip happened, and only where the dip is history: the
               explanation goes false the month a fresh low arrives as the latest
               reading, with every printed figure in the sentence still correct —
               the failure the chart's own trough marker already refuses, so the
               prose refuses it on the same test.

               That the share came back up afterwards is the line's own shape, next
               to a marker labelled «най-ниското ниво досега» and the sentence
               saying it has never been lower. -->
          <p>
            <!-- The BG sentence takes no stop of its own after «{месец} {година} г.»
                 — the abbreviation's dot ends it, and a second renders «г..». The
                 follow-on sentence opens with an explicit {" "}: Svelte strips the
                 whitespace at the block boundary, which rendered «г..Тогава» and
                 "2022.Rates" fused. -->
            <span class="l-bg">
              Делът не е падал под {number(fixationHistory.trough.value, 1, $lang)}% нито веднъж
              през периода, който БНБ публикува, а най-ниската му стойност е през {periodLong(
                fixationHistory.trough.period,
                $lang
              )}{#if troughWorthNaming(fixationHistory.series)}&nbsp;Тогава лихвите в Европа се
                вдигаха и част от хората избраха фиксирана лихва.{/if}
            </span>
            <span class="l-en">
              The share has never once fallen below {number(
                fixationHistory.trough.value,
                1,
                $lang
              )}% in the period BNB publish, and its lowest reading is {periodLong(
                fixationHistory.trough.period,
                $lang
              )}.{#if troughWorthNaming(fixationHistory.series)}&nbsp;Rates across Europe were
                rising then and some borrowers did fix.{/if}
            </span>
          </p>
        {/if}
      </div>
    </details>
  </section>

  <!-- 4 ------------------------------------------------------------------ -->
  <section id="renegotiation">
    <h2>
      <span class="l-bg">Колко от новото жилищно кредитиране е стар кредит</span>
      <span class="l-en">How much of new home lending is an old loan</span>
    </h2>
    <div class="stats">
      <div class="stat wide">
        <strong>
          {renegotiation.share.value === null
            ? "—"
            : `${number(renegotiation.share.value, 1, $lang)}%`}
        </strong>
        <span class="lbl">{t(COPY.crdKReneg, $lang)}</span>
        {#if renegotiation.share.sourceUrl}
          <a class="src" href={renegotiation.share.sourceUrl} rel="noopener">
            {t(COPY.crdWhoseEcb, $lang)} · {periodLong(renegotiation.share.refPeriod, $lang)}
          </a>
        {/if}
      </div>
    </div>
    <details class="read">
      {@render readHead()}
      <div class="read-body">
        <p>
          <span class="l-bg">
            „Нов бизнес“ в статистиката значи всяко ново споразумение с банка. Предоговарянето на
            стар кредит също е споразумение, затова се брои като нов бизнес. ЕЦБ отчита двете
            поотделно, а заглавията за рекорден месец по жилищно кредитиране ги събират в едно
            число.
          </span>
          <span class="l-en">
            In the statistics, new business means any new agreement, and repricing an existing loan
            is an agreement too. The ECB report the two apart, while headlines about a record month
            of home lending do not.
          </span>
        </p>
      </div>
    </details>
  </section>

  <!-- 5 ------------------------------------------------------------------ -->
  {#if limits}
    <section id="limits">
      <h2>
        <span class="l-bg">Докъде може да стигне един кредит</span>
        <span class="l-en">How far a loan is allowed to go</span>
      </h2>
      <div class="stats">
        {@render limitStat(
          `${number(limits.minDownPaymentPct, 0, $lang)}%`,
          COPY.howKLtv,
          null,
          null
        )}
        {@render limitStat(`${number(limits.dstiMaxPct, 0, $lang)}%`, COPY.howKDsti, null, null)}
        {@render limitStat(`${limits.maturityMaxYears}`, COPY.howKMaturity, null, null)}
        <!-- The one measurement among three legal limits, so it is the one that
             carries a period: the banking-system column of БНБ's macroprudential
             review, years behind every ЕЦБ figure beside it (P4). It also has a
             source of its own — the limits press release does not contain it. -->
        {@render limitStat(
          `${number(limits.observedDstiPct, 1, $lang)}%`,
          COPY.howKObserved,
          limits.observedSourceUrl,
          limits.observedDstiPeriod
        )}
      </div>
      {#snippet limitStat(value, label, href, period)}
        <div class="stat">
          <strong>{value}</strong>
          <span class="lbl">{t(label, $lang)}</span>
          <a class="src" href={href ?? limits.sourceUrl} rel="noopener">
            {t(COPY.crdWhoseBnb, $lang)}{period ? ` · ${periodLong(period, $lang)}` : ""}
          </a>
        </div>
      {/snippet}
      <p>
        <span class="l-bg">
          Първите три са в сила от {dateShort(limits.effectiveFrom, $lang)} и важат за всяка банка в страната.
        </span>
        <span class="l-en">
          The first three have been in force since {dateShort(limits.effectiveFrom, $lang)} and bind every
          bank in the country.
        </span>
      </p>
      <LimitsNote ahead={limitsAhead} />
      <details class="read">
        {@render readHead()}
        <div class="read-body">
          <p>
            <span class="l-bg">
              Последната не е изискване, а измерване: толкова от дохода си отделят за вноска хората,
              които са теглили кредит наскоро. Сметката горе спира да нарича вноската поносима над {number(
                limits.prudentDstiPct,
                0,
                $lang
              )}% от нетния доход, по-строго и от тавана на БНБ, и от това, което тези хора носят.
              Тази граница не се мести.
            </span>
            <span class="l-en">
              The last is not a requirement but a measurement: that is how much of their income
              people who borrowed recently put towards the payment. The sums above stop calling a
              payment bearable above {number(limits.prudentDstiPct, 0, $lang)}% of net income,
              stricter than the BNB ceiling and than what those borrowers carry. That line does not
              move.
            </span>
          </p>
          <p class="cap">
            <span class="l-bg">
              Колко пари ти трябват в деня на сделката, със самоучастието и таксите по кредита,
              смята
              <a href="/sdelka/">страницата за сделката</a>.
            </span>
            <span class="l-en">
              How much cash the day of the deal takes, with the down payment and the loan's fees, is
              worked out on <a href={langHref("/sdelka/", "en")}>the deal page</a>.
            </span>
          </p>
        </div>
      </details>
      <p class="note">
        <a href={limits.sourceUrl} rel="noopener">{t(COPY.crdWhoseBnb, $lang)}</a>
        ·
        <a href={limits.observedSourceUrl} rel="noopener">
          <span class="l-bg">наблюдаваното съотношение</span>
          <span class="l-en">the observed ratio</span>
        </a>
      </p>
    </section>
  {/if}

  <!-- 6 ------------------------------------------------------------------ -->
  {#if owed}
    {@const stock = owed.series}
    <section id="owed">
      <h2>
        <span class="l-bg">Колко дължат домакинствата</span>
        <span class="l-en">How much households owe</span>
      </h2>
      <div class="stats">
        <div class="stat wide">
          <strong>
            {owed.totalEurM === null ? "—" : `${bn(owed.totalEurM)} ${t(COPY.crdBn, $lang)}`}
          </strong>
          <span class="lbl">{t(COPY.crdKOwed, $lang)}</span>
          <a class="src" href={owed.sourceUrl} rel="noopener">
            {t(COPY.crdWhoseBnb, $lang)} · {periodLong(owed.refPeriod, $lang)}
          </a>
        </div>
        <div class="stat">
          <strong>
            {owed.rate.value === null ? "—" : `${number(owed.rate.value, 2, $lang)}%`}
          </strong>
          <span class="lbl">{t(COPY.crdKOwedRate, $lang)}</span>
          <a class="src" href={owed.rate.sourceUrl} rel="noopener">
            {t(COPY.crdWhoseEcb, $lang)} · {periodLong(owed.rate.refPeriod, $lang)}
          </a>
        </div>
      </div>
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
              axis.values.map((v) => ({ at: tickAt(v, axis), label: v === 0 ? "0" : bn(v, 0) }))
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
        <p class="note">
          <a href={owed.sourceUrl} rel="noopener">{t(COPY.crdWhoseBnb, $lang)}</a>
          · {periodLong(stock.total.from, $lang)} – {periodLong(stock.total.to, $lang)} ·
          <span class="l-bg">
            сумите в евро преди 2026 г. са възстановени от БНБ от отчетите в лева и в евро, а не
            наблюдавани по онова време
          </span>
          <span class="l-en">
            euro amounts before 2026 were reconstructed by BNB from the lev and euro reporting, not
            observed at the time
          </span>
        </p>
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
                <th scope="row">{t(BLOCK_LABEL[row.block] ?? COPY.crdBlockOther, $lang)}</th>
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
      <details class="read">
        {@render readHead()}
        <div class="read-body">
          <p>
            <span class="l-bg">
              ЕЦБ публикува колко струва дългът, но не и колко е голям. Затова лихвата е на ЕЦБ, а
              сумата до нея е на БНБ. Че двете описват едни и същи кредити, се проверява при всяко
              обновяване.
            </span>
            <span class="l-en">
              The ECB publish what the debt costs but not how large it is. So the rate is theirs and
              the amount beside it is BNB's. That the two describe the same loans is checked on
              every refresh.
            </span>
          </p>
          <p>
            <span class="l-bg">
              Овърдрафтът включва и кредитните карти, защото БНБ ги отчита вътре в него, а не
              отделно, така че четирите реда се събират до общото отгоре без нищо да се брои два
              пъти. Колко точно се дължи по карти е по-долу, при цената на картата.
            </span>
            <span class="l-en">
              The overdraft row includes credit cards, because BNB report them inside it rather than
              beside it, so the four rows add up to the total above with nothing counted twice. How
              much is owed on cards specifically is below, beside what a card costs.
            </span>
          </p>
        </div>
      </details>
    </section>
  {/if}

  <!-- 7 ------------------------------------------------------------------ -->
  {#if savings}
    {@const held = savings.series}
    <section id="savings">
      <h2>
        <span class="l-bg">Какво имат домакинствата и какво дължат</span>
        <span class="l-en">What households have and what they owe</span>
      </h2>
      <!-- No lede. Which of the two grows faster is what the ratio under the
           cards already says, in figures that move with the payload; what the
           two cards ARE is the heading over them, in the same words. -->
      <div class="stats">
        <div class="stat">
          <strong>
            {savings.depositsEurM === null
              ? "—"
              : `${bn(savings.depositsEurM)} ${t(COPY.crdBn, $lang)}`}
          </strong>
          <span class="lbl">{t(COPY.crdKHeld, $lang)}</span>
          <a class="src" href={savings.depositsSourceUrl} rel="noopener">
            {t(COPY.crdWhoseEcb, $lang)} · {periodLong(savings.refPeriod, $lang)}
          </a>
        </div>
        <div class="stat">
          <strong>
            {savings.loansEurM === null ? "—" : `${bn(savings.loansEurM)} ${t(COPY.crdBn, $lang)}`}
          </strong>
          <span class="lbl">{t(COPY.crdKHeldOwed, $lang)}</span>
          <a class="src" href={savings.loansSourceUrl} rel="noopener">
            {t(COPY.crdWhoseEcb, $lang)} · {periodLong(savings.refPeriod, $lang)}
          </a>
        </div>
      </div>
      <!-- The ratio is ours, so it is not a card: every `.stat` on this page is
           a publisher's figure with a link out to it, and a derived number in
           that row would be the one card a reader could not check. Disclosed
           directly under the two figures it divides, with both of them linked,
           which is the shape `/market/` gives its own derived figures. -->
      <p class="note ours">
        <strong>{savings.ratio === null ? "—" : euro(savings.ratio, $lang, 2)}</strong>
        <!-- Said as one euro against the other, because a bare «1,79» beside two
             billion-euro figures reads as a third amount rather than as the
             relation between them. The two operands carry the links. -->
        <span class="l-bg">
          в банката на всяко евро дълг. През {periodLong(savings.from, $lang)} са били {number(
            savings.ratioFirst,
            2,
            $lang
          )} €. Наша сметка:
          <a href={savings.depositsSourceUrl} rel="noopener">парите в банката</a>, разделени на
          <a href={savings.loansSourceUrl} rel="noopener">дълга</a>, за един и същи месец.
        </span>
        <span class="l-en">
          in the bank for every euro owed. In {periodLong(savings.from, $lang)} it was {euro(
            savings.ratioFirst,
            "en",
            2
          )}. Ours: <a href={savings.depositsSourceUrl} rel="noopener">the money in the bank</a>
          divided by <a href={savings.loansSourceUrl} rel="noopener">the debt</a>, for the same
          month.
        </span>
      </p>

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
              axis.values.map((v) => ({ at: tickAt(v, axis), label: v === 0 ? "0" : bn(v, 0) }))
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
                <line class="plot-grid" x1="0" y1={yOf(v, axis)} x2={CH_W} y2={yOf(v, axis)} />
              {/each}
              {#each xTicks(held.deposits) as tick (tick.year)}
                <line class="plot-year" x1={yearX(tick.at)} y1="0" x2={yearX(tick.at)} y2={CH_H} />
              {/each}
              <path class="plot-line" d={path(held.deposits, axis)} />
              <path class="plot-line second" d={path(held.loans, axis)} />
              {@render lastPoint(held.loans, axis, CH_H, "second")}
              {@render lastPoint(held.deposits, axis)}
              <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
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
        <p class="note">
          <a href={savings.depositsSourceUrl} rel="noopener">{t(COPY.crdWhoseEcb, $lang)}</a>
          · {periodLong(savings.from, $lang)} – {periodLong(savings.to, $lang)} ·
          <span class="l-bg">
            ЕЦБ има тези две числа за България само от {periodLong(savings.startsAt, $lang)} насам. Дългът
            го има и от по-рано, но графиката го спира тук: две линии, които тръгват от различни години,
            не се сравняват
          </span>
          <span class="l-en">
            the ECB only have these two figures for Bulgaria from {periodLong(
              savings.startsAt,
              $lang
            )} onward. The debt goes back further, but the chart stops it here: two lines that start in
            different years cannot be compared
          </span>
        </p>
      {/if}

      <details class="read">
        {@render readHead()}
        <div class="read-body">
          <p>
            <span class="l-bg">
              Дългът тук е с {number(savings.crossCheckPct, 1, $lang)}% по-голям от общото в
              таблицата по-горе и двете числа са верни. БНБ и ЕЦБ броят малко различни неща: БНБ
              брои само домакинствата, а ЕЦБ брои с тях и сдруженията с нестопанска цел, тоест
              читалища, църкви, синдикати. Затова и двете суми тук са на ЕЦБ: така се дели едно и
              също.
            </span>
            <span class="l-en">
              The debt here is {number(savings.crossCheckPct, 1, $lang)}% larger than the total in
              the table above, and both figures are right. BNB and the ECB count slightly different
              things: BNB count households alone, while the ECB count the non-profits that serve
              them too, meaning community centres, churches and trade unions. So both amounts here
              are the ECB's, and the ratio divides like by like.
            </span>
          </p>
        </div>
      </details>
    </section>
  {/if}

  <!-- 8 ------------------------------------------------------------------ -->
  <section id="other">
    <h2>
      <span class="l-bg">Какво плащаш за пари, и какво ти плащат</span>
      <span class="l-en">What you pay for money, and what you are paid</span>
    </h2>
    <!-- The REASON, never the ordering. Which of these is dearest is a fact
         about this month's payload; that a secured loan is priced below an
         unsecured one is not, and only the second survives a month the four
         cards below change places. -->
    <p>
      <span class="l-bg">
        Зад жилищния кредит стои самото жилище, затова той обикновено е най-евтиният начин да вземеш
        пари назаем.
      </span>
      <span class="l-en">
        The home itself stands behind a home loan, which is why it is usually the cheapest way to
        borrow.
      </span>
    </p>
    <div class="stats">
      {#each products as product (product.key)}
        <div class="stat" class:pays={product.isDeposit}>
          <strong>{number(product.rate.value, 2, $lang)}%</strong>
          <span class="lbl">{t(PRODUCT_LABEL[product.key], $lang)}</span>
          <a class="src" href={product.rate.sourceUrl} rel="noopener">
            {t(COPY.crdWhoseEcb, $lang)} · {periodLong(product.rate.refPeriod, $lang)}
          </a>
          <!-- The quantity, and it is a second publisher's figure: ЕЦБ MIR
               carries no outstanding volume for BG at all, so the amount is
               БНБ's while the rate above it is the ЕЦБ's. Hence its own source
               line rather than a share of the one above. -->
          {#if product.stockEurM !== null}
            <span class="qty">
              <strong>{integer(product.stockEurM, $lang)}</strong>
              {t(COPY.crdStockUnit, $lang)}
              {t(COPY.crdStockOf, $lang)}
            </span>
            <a class="src" href={product.stockSourceUrl} rel="noopener">
              {t(COPY.crdWhoseBnb, $lang)} · {periodLong(product.stockRefPeriod, $lang)}
            </a>
          {/if}
          <!-- The deposit contrast: what a new deposit is quoted against what
               the money already in one earns. Both are the ЕЦБ's own, so this
               pair shares the source line above rather than adding one. -->
          {#if product.monthlyVolumeEurM !== null && product.isDeposit}
            <span class="qty">
              <strong>{integer(product.monthlyVolumeEurM, $lang)}</strong>
              {t(COPY.crdStockUnit, $lang)}
              {t(COPY.crdDepositNew, $lang)}
            </span>
          {/if}
          {#if product.stockRatePct !== null && product.isDeposit}
            <span class="qty">
              {t(COPY.crdDepositStock, $lang)}
              <strong>{number(product.stockRatePct, 2, $lang)}%</strong>
            </span>
            <a class="src" href={product.stockSourceUrl} rel="noopener">
              {t(COPY.crdWhoseEcb, $lang)} · {periodLong(product.stockRefPeriod, $lang)}
            </a>
          {/if}
        </div>
      {/each}
    </div>
    <details class="read">
      {@render readHead()}
      <div class="read-body">
        <p>
          <span class="l-bg">
            При картите сумата е само това, върху което наистина текат лихви: парите, останали
            неплатени след гратисния период. С карти се харчи много повече, но по-голямата част се
            връща навреме и не струва нищо. При овърдрафта извадихме картите: лихвата над сумата е
            на ЕЦБ и не важи за карти.
          </span>
          <span class="l-en">
            For cards, the amount is only what interest actually runs on: the money left unpaid
            after the interest-free period. Far more than that is spent on cards, but most of it is
            paid back in time and costs nothing. For overdrafts we took the cards out: the rate
            above the amount is the ECB's and does not cover cards.
          </span>
        </p>
      </div>
    </details>

    {#if productHistory}
      {@const axis = niceTicks(0, productHistory.scaleMax, 5)}
      {@const card = productHistory.series.card}
      {@const consumer = productHistory.series.consumer}
      {@const mortgageLine = productHistory.series.mortgage}
      <h3>
        <span class="l-bg">Кои от тези цени се промениха</span>
        <span class="l-en">Which of these prices changed</span>
      </h3>
      <!-- No sentence over this chart: its two ends, and the consumer loan's
           peak where one is worth naming, are what its accessible name says,
           and on a phone the same figures written out again push the plot a
           screen down. -->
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
              <line class="plot-year" x1={yearX(tick.at)} y1="0" x2={yearX(tick.at)} y2={CH_TALL} />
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
        <span class="l-bg">
          това са лихвите по договорите, подписани през съответния месец, а не по това, което вече
          изплащаш; до 2026 г. са по кредитите в лева, а оттогава по кредитите в евро. Овърдрафтът и
          депозитите не са на графиката: овърдрафтът се движи като жилищния кредит, а депозитните
          лихви се публикуват едва от януари 2026 г.
        </span>
        <span class="l-en">
          these are the rates on agreements signed in each month, not on what you are already
          repaying; through 2025 they are the lev lending and from 2026 the euro lending. The
          overdraft and the deposits are not on the chart: the overdraft moves with the home loan,
          and the deposit rates are only published from January 2026
        </span>
      </p>
    {/if}
  </section>

  <!-- 9 ------------------------------------------------------------------ -->
  {#if spread}
    {@const axis = niceTicks(0, spread.scaleMax, 5)}
    {@const business = spread.series.business}
    {@const home = spread.series.home}
    <section id="business">
      <h2>
        <span class="l-bg">Какво плаща фирмата, и какво плаща купувачът на жилище</span>
        <span class="l-en">What a company pays, and what a homebuyer pays</span>
      </h2>
      <p class="lede">
        <span class="l-bg">
          Двете лихви се определят по различен начин и не са длъжни да се движат заедно.
        </span>
        <span class="l-en">
          The two rates are set in different ways, and are under no obligation to move together.
        </span>
      </p>
      <div class="stats">
        {#each [[spread.business, COPY.crdKBusiness], [spread.home, COPY.crdKHomeBuyer]] as [figure, label] (label.bg)}
          <div class="stat">
            <strong>{figure.value === null ? "—" : `${number(figure.value, 2, $lang)}%`}</strong>
            <span class="lbl">{t(label, $lang)}</span>
            {#if figure.sourceUrl}
              <a class="src" href={figure.sourceUrl} rel="noopener">
                {t(COPY.crdWhoseEcb, $lang)} · {periodLong(figure.refPeriod, $lang)}
              </a>
            {/if}
          </div>
        {/each}
      </div>
      <!-- The difference is ours, so it is not a `.stat`: the two cards above
           are publishers' figures with links out, and a subtraction sitting in
           that row would be the one a reader could not check. Same shape §7
           gives its own derived ratio. -->
      <p class="note ours">
        <strong>{signed(spread.gap.latest.value, 2, $lang)}</strong>
        <span class="l-bg">
          пункта разлика през {periodLong(spread.gap.latest.period, $lang)} Наша сметка:
          <a href={spread.business.sourceUrl} rel="noopener">лихвата за фирма</a>
          минус <a href={spread.home.sourceUrl} rel="noopener">лихвата за жилище</a>, за един и същи
          месец. {#if spread.gap.latestIsWidest}Това е най-голямата разлика в целия период, а
            най-малката е {signed(spread.gap.narrowest.value, 2, $lang)} пункта ({periodLong(
              spread.gap.narrowest.period,
              $lang
            )}).{:else}В целия период разликата се движи между {signed(
              spread.gap.narrowest.value,
              2,
              $lang
            )} пункта ({periodLong(spread.gap.narrowest.period, $lang)}) и {signed(
              spread.gap.widest.value,
              2,
              $lang
            )} пункта ({periodLong(spread.gap.widest.period, $lang)}).{/if}
        </span>
        <span class="l-en">
          points apart in {periodLong(spread.gap.latest.period, $lang)}. Ours:
          <a href={spread.business.sourceUrl} rel="noopener">the company rate</a>
          minus <a href={spread.home.sourceUrl} rel="noopener">the home loan rate</a>, for the same
          month. {#if spread.gap.latestIsWidest}That is the widest the gap has been over the whole
            period, and the narrowest was {signed(spread.gap.narrowest.value, 2, $lang)} points in {periodLong(
              spread.gap.narrowest.period,
              $lang
            )}.{:else}Across the whole period it runs between {signed(
              spread.gap.narrowest.value,
              2,
              $lang
            )} points in {periodLong(spread.gap.narrowest.period, $lang)} and {signed(
              spread.gap.widest.value,
              2,
              $lang
            )} points in {periodLong(spread.gap.widest.period, $lang)}.{/if}
        </span>
      </p>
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
              <line class="plot-grid" x1="0" y1={yOf(v, axis)} x2={CH_W} y2={yOf(v, axis)} />
            {/each}
            {#each xTicks(home) as tick (tick.year)}
              <line class="plot-year" x1={yearX(tick.at)} y1="0" x2={yearX(tick.at)} y2={CH_H} />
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
                  {periodLong(p.period, $lang)}: {number(business.points[i]?.value, 2, $lang)}% ·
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
      <p class="note">
        <a href={spread.business.sourceUrl} rel="noopener">{t(COPY.crdWhoseEcb, $lang)}</a>
        · {periodLong(spread.from, $lang)} – {periodLong(spread.to, $lang)} ·
        <span class="l-bg">
          лихвите по договорите, подписани през съответния месец. И двете следват валутата на деня:
          в лева преди приемането на еврото и в евро след него. Кредитът за фирма е за всякаква цел,
          докато жилищният е само за покупка на жилище, защото ЕЦБ не разделя фирмените кредити по
          цел. Графиката започва от {periodLong(spread.from, $lang)}, защото това е първият месец,
          за който тук има и двете лихви.
        </span>
        <span class="l-en">
          the rates on agreements signed in each month. Both follow the currency of the day: the lev
          before the euro was adopted and the euro after it. A loan to a company is for any purpose
          where a home loan is only for buying a home, because the ECB publish no purpose split for
          company lending. The chart starts at {periodLong(spread.from, $lang)} because that is the first
          month both rates are here for.
        </span>
      </p>
      <details class="read">
        {@render readHead()}
        <div class="read-body">
          <!-- WHY they can come apart, never which is dearer today: the ordering is
               this month's payload and would outlive the month it inverts, while
               the funding is structural. The deposit claim is §7's own, household
               against household — the payload carries no figure for what the banks
               lend companies, so a sentence about every loan they make would be
               one this page cannot show. -->
          <p>
            <span class="l-bg">
              Разделят се заради това откъде идват парите. ЕЦБ определя цената на парите в
              еврозоната. Но българските банки нямат нужда да заемат скъпо: домакинствата държат в
              тях повече, отколкото им дължат, а по разплащателна сметка получават {overnight ===
              null
                ? "—"
                : number(overnight, 2, $lang)}%. Затова промяна в лихвата на ЕЦБ стига по-бързо до
              кредита за фирма, отколкото до жилищния.
            </span>
            <span class="l-en">
              They come apart because of where the money comes from. The ECB sets the price of money
              in the euro area. But Bulgarian banks have no need to borrow dear: households hold
              more in them than they owe them, and a current account pays {overnight === null
                ? "—"
                : number(overnight, 2, $lang)}%. So a change in the ECB's rate reaches a loan to a
              company sooner than it reaches a home loan.
            </span>
          </p>
          <!-- The caveat against reading the gap as a scandal, and nothing after
               it: the chart and the figure over it are what say how big the gap is
               and which way it is going, so a sentence announcing them as the
               question is a closing line restating its own section. -->
          <p>
            <span class="l-bg">
              Двата кредита не са едно и също и разлика между тях е нормална.
            </span>
            <span class="l-en">
              The two loans are not the same thing, and a gap between them is normal.
            </span>
          </p>
        </div>
      </details>
    </section>
  {/if}

  <!-- 10 ----------------------------------------------------------------- -->
  {#if arrears}
    <section id="arrears">
      <h2>
        <span class="l-bg">Колко от кредитите не се обслужват редовно</span>
        <span class="l-en">How much of it is not being repaid on time</span>
      </h2>
      <div class="stats">
        <div class="stat wide">
          <strong>
            {arrears.households === null ? "—" : `${number(arrears.households, 2, $lang)}%`}
          </strong>
          <span class="lbl">{t(COPY.crdKArrears, $lang)}</span>
          <a class="src" href={arrears.scopeSourceUrls.households} rel="noopener">
            {t(COPY.crdWhoseEcb, $lang)} · {periodLong(arrears.refPeriod, $lang)}
          </a>
        </div>
        <div class="stat">
          <strong>
            {arrears.corporations === null ? "—" : `${number(arrears.corporations, 2, $lang)}%`}
          </strong>
          <span class="lbl">{t(COPY.crdKArrearsFirms, $lang)}</span>
          <a class="src" href={arrears.scopeSourceUrls.corporations} rel="noopener">
            {t(COPY.crdWhoseEcb, $lang)} · {periodLong(arrears.refPeriod, $lang)}
          </a>
        </div>
        <div class="stat">
          <strong>
            {arrears.allCounterparties === null
              ? "—"
              : `${number(arrears.allCounterparties, 2, $lang)}%`}
          </strong>
          <span class="lbl">{t(COPY.crdKArrearsAll, $lang)}</span>
          <a class="src" href={arrears.scopeSourceUrls.all} rel="noopener">
            {t(COPY.crdWhoseEcb, $lang)} · {periodLong(arrears.refPeriod, $lang)}
          </a>
        </div>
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
                <line class="plot-grid" x1="0" y1={yOf(v, axis)} x2={CH_W} y2={yOf(v, axis)} />
              {/each}
              {#each xTicks(arrears.series.households) as tick (tick.year)}
                <line class="plot-year" x1={yearX(tick.at)} y1="0" x2={yearX(tick.at)} y2={CH_H} />
              {/each}
              <path class="plot-line second" d={path(arrears.series.corporations, axis)} />
              <path class="plot-line" d={path(arrears.series.households, axis)} />
              {@render lastPoint(arrears.series.corporations, axis, CH_H, "second")}
              {@render lastPoint(arrears.series.households, axis)}
              <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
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
        <p class="note">
          <a href={arrears.sourceUrl} rel="noopener">{t(COPY.crdWhoseEcb, $lang)}</a>
          · {periodLong(arrears.series.households.from, $lang)} – {periodLong(
            arrears.series.households.to,
            $lang
          )}
        </p>
      {/if}
      <details class="read">
        {@render readHead()}
        <div class="read-body">
          <p>
            <span class="l-bg">
              Когато в новините излезе едно число за необслужваните кредити, то обикновено е за
              всички кредити на банките наведнъж. Това е третото число тук, а не първото. То събира
              кредитите на фирмите и на домакинствата, а трите числа горе показват коя част каква е.
            </span>
            <span class="l-en">
              When a single figure for bad loans turns up in the news, it is usually for all the
              banks' lending at once. That is the third figure here, not the first. It puts company
              and household lending together, and the three figures above say which part is which.
            </span>
          </p>
          <p>
            <span class="l-bg">
              Числата са на тримесечие и излизат около пет месеца след тримесечието, което описват,
              затова са по-стари от всяка лихва на тази страница. Процентът се смята върху всички
              кредити към същите клиенти. БНБ публикува свой процент в надзорния си доклад, който се
              смята по друг начин и не съвпада с тези.
            </span>
            <span class="l-en">
              These are quarterly and land about five months after the quarter they describe, so
              they are older than every rate on this page. The percentage is taken over every loan
              to those same borrowers. BNB publish a figure of their own in their supervisory
              report; it is worked out differently and does not match these.
            </span>
          </p>
        </div>
      </details>
    </section>
  {/if}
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
  /* The column `/how/` and `/market/` take, through the same token, so a reader
     moving between three sibling documents meets one chart at one width. */
  .credit {
    padding-bottom: 64px;
    max-width: var(--col-box);
    /* The skip link's target: a bare `#main` jump parks the h1 under what
       `--masthead-h` says is stuck. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* The same lockup `/how/` and `/market/` give their titles — three content
     pages that a reader arrives at from each other should not each announce
     themselves in a different voice. */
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
  /* The page's own sections and their headings, and only those: the loan
     tool's cards wear `card.css`'s labels, and a bare `h2` here would outrank
     them by coming later in the cascade. */
  main > section {
    margin-top: 40px;
    /* A link to a section lands it under the stuck masthead, not behind it. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  main > section > h2 {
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
  /* The one figure on this page nobody published. It sits under the two levels
     it divides rather than beside them, and it leads with the number so the
     disclosure reads as a caption on a figure rather than as a footnote. */
  .ours strong {
    font-size: var(--fs-h3);
    color: var(--ink);
    margin-right: 4px;
  }
  .ours a {
    white-space: nowrap;
  }
  .stats {
    display: flex;
    flex-wrap: wrap;
    /* Wide enough that two tiles' labels do not read as one paragraph now that
       nothing but the gap separates them. */
    gap: 22px;
    /* Air above the tiles' rules. A single wide tile directly under its `h2`
       otherwise reads as a heading with an underline rather than as the top of a
       figure, which is the one place this treatment is ambiguous. */
    margin: 8px 0 14px;
  }
  /* Hung from a rule rather than drawn as a box — `docs/site.md` §"A figure is
     hung from a rule, not drawn in a box" is the argument, and it covers the
     same tile on `/market/` and in the calculator's strip. */
  .stat {
    flex: 1 1 12.5rem;
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-top: 2px solid var(--ink);
    padding-top: 11px;
  }
  .stat.wide {
    flex-basis: 100%;
  }
  /* `--fs-figure` and not `--fs-h2`: thirteen of these sit under four section
     headings, and a card's number has to outrank the heading over it. */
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
  /* Five products read as one ladder, dearest to cheapest. At the shared 200px
     basis the fifth falls past the row and grows to a full-width bar, which
     reads as a different kind of thing rather than the last rung of the same
     one. */
  #other .stat {
    flex-basis: 10.625rem;
  }
  /* What the bank pays you, drawn as the other direction. `--real` is this
     app's "your number is the good one" colour and the deposit rows are the
     only figures on this page that are money coming towards the reader. */
  .stat.pays strong {
    color: var(--real-ink);
  }
  .stat .src {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
    /* The provenance is a third register under the figure and its label, so it
       gets more air than the 4px between those two — at the flex gap it read as
       a second line of the label. */
    margin-top: 4px;
  }
  /* The quantity under a price. Set at the label's size rather than the
     figure's: it is a second number on a card whose headline is the rate, and
     drawn at the rate's weight the card would have two headlines and say
     neither. */
  .stat .qty {
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .stat .qty strong {
    font-size: inherit;
    letter-spacing: 0;
  }
  .cap {
    font-size: var(--fs-small);
    color: var(--muted);
    max-width: var(--measure);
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
  /* Three columns do not want the whole measure, for the reason
     `.fig-table.afford` gives on /market/. The provenance cell is set in the
     cards' own source register, so the table and the card agree. */
  .fig-table.glance {
    max-width: 40rem;
  }
  .glance .src {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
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
    align-items: start;
    margin-top: 14px;
  }
  .loan-col {
    display: flex;
    flex-direction: column;
    gap: 18px;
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
  .side {
    margin-bottom: 16px;
  }
  .ask > :global(.field),
  .more > :global(.field) {
    margin-bottom: 14px;
  }
  /* The term and the rate on one row while both fit, each on its own once the
     text is large enough that they do not. */
  .pair {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .pair > :global(.field) {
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
    font-size: var(--fs-figure);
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
    margin: 26px 0 10px;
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
  .split-pane:has(.is-read) .yr:not(.is-read) {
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
  .split-x > span:last-child {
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

  .steps th:first-child {
    font-family: var(--mono);
  }
  .onward {
    margin: 22px 0 0;
    font-size: var(--fs-meta);
  }
  .onward a {
    color: var(--real-ink);
  }
  .print {
    margin-top: 14px;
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

  /* «Как се чете»: the prose a section explains itself with, a tap under its
     figures. */
  .read {
    margin: 4px 0 14px;
    max-width: var(--measure);
  }
  /* Clear of the chip's 44px hit area, so a tap beside it opens nothing else. */
  .read-body,
  .read > .scroll {
    margin-top: 12px;
    padding-left: 12px;
    border-left: 1px solid var(--line-2);
  }
  .read-body > :global(p) {
    margin: 0 0 10px;
  }
  #glance .read + .read {
    margin-top: 0;
  }

  /* On paper the sums, not the boxes: the figure, the receipt, the split and
     what it means print, and the controls that only produced them do not. */
  @media print {
    .ask,
    .more,
    .empty,
    .onward {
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
