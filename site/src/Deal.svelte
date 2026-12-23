<script>
  /**
   * `/sdelka/` — what a property deal costs the buyer and leaves the seller,
   * line by line, with what each line is for under it and its act a tap away.
   *
   * THE CALCULATOR IS THE PAGE. The price and the side are the first two
   * controls, the answer sits under them and moves as the reader types, and
   * everything longer than a sentence folds behind «Как е сметнато». A reader
   * here has a deal in front of them, not an afternoon to read about one.
   *
   * Every figure is the reader's own arithmetic, done in this tab: the price,
   * the dates and the pay never leave it, nothing is written to the URL, and
   * storage holds them only across a language switch, deleted by the page
   * that reads them (`stores.js#carryAcrossLanguage`).
   * So the calculator region is the build's to hold and not to fill
   * (`scripts/prerender.mjs` §"What may be prerendered"), while the method
   * under it is the law's and is prerendered in full.
   *
   * Which number feeds which formula is `view/deal.js`; the words are here.
   */
  import { onMount } from "svelte";
  import { lang, offerToLanguageSwitch, takeCarriedFor } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import LimitsNote from "./lib/LimitsNote.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import KeptIncome from "./components/KeptIncome.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import { scrollCue } from "./lib/scrollCue.js";
  import { typing } from "./lib/typing.js";
  import { COPY, HOME, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import {
    DEAL_ACTS,
    DEAL_EXAMPLE_PRICE,
    buyerPanel,
    dayOf,
    dealExample,
    dealLawInForce,
    dealTariffTable,
    priceAsked,
    sellerExample,
    sellerPanel,
  } from "./lib/view/deal.js";
  import { rateIsUsable } from "./lib/view/loan.js";
  import {
    bgWith,
    dateShort,
    decimalText,
    ecbPage,
    euro,
    httpUrl,
    integer,
    number,
    parseAmount,
    parsePercent,
    periodLong,
    unreadable,
  } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  let notice = $state(null);
  // The reader's day in Sofia, and "" at build: the build has no deal to date.
  const today = prerender ? "" : sofiaDay(Date.now());
  const [todayY, todayM, todayD] = today ? today.split("-") : ["", "", ""];

  onMount(async () => {
    if (!payloads) data = await loadAll("deal");
    notice = dataNotice({ age: dataAge(data, payloadsFor("deal")), ready: true });
  });

  // The receipt the deal tile quotes, in words, for the build: the calculator
  // opens on the same one drawn in full (`view/deal.js#priceAsked`).
  const example = dealExample(today);
  const exampleLine = (l) =>
    t(COPY.dealExampleLine, l, {
      price: euro(DEAL_EXAMPLE_PRICE, l),
      costs: euro(example.costsCents / 100, l, 2),
      pct: decimalText(example.transfer.pct, l),
    });

  // ---- what the reader typed ------------------------------------------------
  let side = $state("buy");
  let priceText = $state("");
  const deal = $state({
    y: todayY,
    m: String(Number(todayM) || ""),
    d: String(Number(todayD) || ""),
  });

  let withLoan = $state(false);
  let netText = $state("");
  let term = $state(HOME.termDefaultYears);
  let valuationText = $state("");
  let transferText = $state(decimalText(dealLawInForce("").transfer.maxPct));
  let notaryDrafts = $state(false);
  let reliefClaimed = $state(false);
  let buyCommissionText = $state("");

  let how = $state("bought");
  let acquisitionText = $state("");
  const acq = $state({ y: "", m: "", d: "" });
  let home = $state(true);
  let homesUsed = $state(0);
  let anyUsed = $state(0);
  let sellCommissionText = $state("");

  // What the other language's page held a moment ago, field by field, and
  // nothing unless every field is one this page could have written.
  const text = (x) => typeof x === "string" && x.length <= 40;
  const flag = (x) => typeof x === "boolean";
  const count = (x) => Number.isInteger(x) && x >= 0 && x <= 100;
  // A number box reads back `null` while empty, and the reader may type 2.5.
  const loanYears = (x) => x === null || (Number.isFinite(x) && x >= 0 && x <= 100);
  const date = (x) => Boolean(x) && ["y", "m", "d"].every((k) => text(x[k]));
  const CARRIED = {
    side: (x) => x === "buy" || x === "sell",
    priceText: text,
    deal: date,
    withLoan: flag,
    netText: text,
    term: loanYears,
    valuationText: text,
    transferText: text,
    notaryDrafts: flag,
    reliefClaimed: flag,
    buyCommissionText: text,
    how: (x) => x === "bought" || x === "inherited" || x === "other",
    acquisitionText: text,
    acq: date,
    home: flag,
    homesUsed: count,
    anyUsed: count,
    sellCommissionText: text,
  };
  const carried = prerender ? null : takeCarriedFor("deal", CARRIED);
  if (carried) {
    side = carried.side;
    priceText = carried.priceText;
    withLoan = carried.withLoan;
    netText = carried.netText;
    term = carried.term;
    valuationText = carried.valuationText;
    transferText = carried.transferText;
    notaryDrafts = carried.notaryDrafts;
    reliefClaimed = carried.reliefClaimed;
    buyCommissionText = carried.buyCommissionText;
    how = carried.how;
    acquisitionText = carried.acquisitionText;
    home = carried.home;
    homesUsed = carried.homesUsed;
    anyUsed = carried.anyUsed;
    sellCommissionText = carried.sellCommissionText;
    Object.assign(deal, carried.deal);
    Object.assign(acq, carried.acq);
  }
  $effect(() =>
    offerToLanguageSwitch(
      () =>
        [priceText, netText, valuationText, buyCommissionText]
          .concat(acquisitionText, sellCommissionText)
          .some((x) => x.trim())
          ? {
              side,
              priceText,
              deal: { y: deal.y, m: deal.m, d: deal.d },
              withLoan,
              netText,
              term,
              valuationText,
              transferText,
              notaryDrafts,
              reliefClaimed,
              buyCommissionText,
              how,
              acquisitionText,
              acq: { y: acq.y, m: acq.m, d: acq.d },
              home,
              homesUsed,
              anyUsed,
              sellCommissionText,
            }
          : null,
      "deal"
    )
  );

  // ---- what the page makes of it --------------------------------------------
  const picked = $derived(dayOf(deal));
  const day = $derived(picked || today);
  const law = $derived(dealLawInForce(day));
  const table = dealTariffTable();
  const asked = $derived(priceAsked(priceText, parseAmount(priceText)));
  const mortgage = $derived(data.mortgage ?? null);

  const buyer = $derived(
    side === "buy"
      ? buyerPanel({
          price: asked.price,
          taxValuation: parseAmount(valuationText),
          transferPct: parsePercent(transferText),
          reliefClaimed,
          notaryDrafts,
          commissionPct: parsePercent(buyCommissionText),
          withLoan,
          netSalary: parseAmount(netText),
          termYears: term,
          mortgage,
          day,
        })
      : null
  );
  const sale = $derived.by(() => {
    const typed = {
      price: asked.price,
      how,
      acquisitionPrice: parseAmount(acquisitionText),
      home,
      acquired: dayOf(acq),
      sold: day,
      homesUsed: Number(homesUsed),
      anyUsed: Number(anyUsed),
      commissionPct: parsePercent(sellCommissionText),
    };
    return asked.example ? sellerExample(typed) : typed;
  });
  const seller = $derived(side === "sell" ? sellerPanel(sale) : null);
  const loan = $derived(buyer?.mortgage ?? null);
  const lines = $derived(buyer?.lines ?? (seller?.covered ? seller.lines : []));
  // The acts this receipt cites, once each, for the list a printed sheet keeps.
  const cited = $derived([...new Set(lines.flatMap((line) => line.sources))]);

  // ---- the words ------------------------------------------------------------
  // Each line's name, what it is for, and the article it comes from.
  const LINE = {
    notary: [COPY.dealLnNotary, COPY.dealForNotary, COPY.dealCiteNotary],
    notaryDraft: [COPY.dealLnNotaryDraft, COPY.dealForNotaryDraft, COPY.dealCiteNotaryDraft],
    notaryVat: [COPY.dealLnNotaryVat, COPY.dealForVat, COPY.dealCiteVat],
    registry: [COPY.dealLnRegistry, COPY.dealForRegistry, COPY.dealCiteRegistry],
    transferTax: [COPY.dealLnTransferTax, COPY.dealForTransferTax, COPY.dealCiteTransferTax],
    transferRelief: [
      COPY.dealLnTransferRelief,
      COPY.dealForTransferRelief,
      COPY.dealCiteTransferRelief,
    ],
    commission: [COPY.dealLnCommission, COPY.dealForCommission, COPY.dealCiteCommission],
    mortgageNotary: [
      COPY.dealLnMortgageNotary,
      COPY.dealForMortgageNotary,
      COPY.dealCiteMortgageNotary,
    ],
    mortgageNotaryVat: [COPY.dealLnMortgageNotaryVat, COPY.dealForVat, COPY.dealCiteVat],
    mortgageRegistry: [
      COPY.dealLnMortgageRegistry,
      COPY.dealForMortgageRegistry,
      COPY.dealCiteRegistry,
    ],
    incomeTax: [COPY.dealLnIncomeTax, COPY.dealForIncomeTax, COPY.dealCiteIncomeTax],
    inheritedTax: [COPY.dealLnIncomeTax, COPY.dealForInherited, COPY.dealCiteInherited],
  };
  /** What a line is for. The municipal tax says which amount it was charged on. */
  const purpose = (key, l) => {
    if (key === "transferTax" && buyer?.baseIsValuation)
      return t(COPY.dealForTransferTaxValuation, l, { pct: pct(buyer.transfer.pct, l) });
    const rate = key === "transferTax" ? (buyer?.transfer.pct ?? 0) : law.vatPct;
    return t(LINE[key][1], l, { pct: pct(rate, l) });
  };
  const ACT = {
    notaryTariff: COPY.dealActNotaryTariff,
    notaryAct: COPY.dealActNotaryAct,
    registryTariff: COPY.dealActRegistryTariff,
    euroAct: COPY.dealActEuroAct,
    vat: COPY.dealActVat,
    localTax: COPY.dealActLocalTax,
    sofia: COPY.dealActSofia,
    relief: COPY.dealActRelief,
    incomeTax: COPY.dealActIncomeTax,
    incomeTax2009: COPY.dealActIncomeTax2009,
    incomeTaxRate: COPY.dealActIncomeTaxRate,
  };

  // Whole euros say so in a sentence; the receipt keeps both decimals so its
  // column lines up on the cent.
  const cents = (c, l) => number(c / 100, c % 100 ? 2 : 0, l);
  const money = (c, l) => euro(c / 100, l, 2);
  const pct = (x, l) => decimalText(x, l);
  const registryArgs = (l) => ({
    rate: pct(law.registry.rateMilli / 10, l),
    min: cents(law.registry.minCents, l),
  });

  /** The sentence under a line's citation, with the law's own figures in it. */
  function why(key, l) {
    const args = {
      notary: [COPY.dealWhyNotary, {}],
      notaryDraft: [COPY.dealWhyNotaryDraft, {}],
      notaryVat: [COPY.dealWhyVat, { pct: pct(law.vatPct, l) }],
      mortgageNotaryVat: [COPY.dealWhyVat, { pct: pct(law.vatPct, l) }],
      registry: [COPY.dealWhyRegistry, registryArgs(l)],
      mortgageRegistry: [COPY.dealWhyMortgageRegistry, registryArgs(l)],
      transferTax: [
        COPY.dealWhyTransferTax,
        {
          min: pct(law.transfer.minPct, l),
          max: pct(law.transfer.maxPct, l),
          sofia: pct(law.transfer.sofia.pct, l),
        },
      ],
      transferRelief: [COPY.dealWhyTransferRelief, reliefArgs(l)],
      commission: [COPY.dealWhyCommission, {}],
      mortgageNotary: [COPY.dealWhyMortgageNotary, {}],
      incomeTax: [
        COPY.dealWhyIncomeTax,
        { rate: pct(law.sale.ratePct, l), exp: pct(law.sale.expensesPct, l) },
      ],
    }[key];
    return args ? t(args[0], l, args[1]) : "";
  }

  function reliefArgs(l) {
    const relief = dealLawInForce(law.reliefFrom).relief;
    return {
      pct: pct(relief.pct, l),
      cap: integer(relief.maxBaseCents / 100, l),
    };
  }
  const reliefSaid = (l) =>
    [
      today < law.reliefFrom
        ? t(COPY.dealReliefFrom, l, { from: dateShort(law.reliefFrom, l) })
        : "",
      t(COPY.dealWhyTransferRelief, l, reliefArgs(l)),
    ]
      .join(" ")
      .trim();

  // ---- the notes under the boxes --------------------------------------------
  const transferNote = $derived(
    unreadable(transferText, parsePercent)
      ? COPY.dealPctUnread
      : buyer?.transfer.clamped
        ? COPY.dealPctClamped
        : null
  );
  const transferArgs = $derived({
    pct: buyer ? pct(buyer.transfer.pct, $lang) : pct(law.transfer.maxPct, $lang),
    min: pct(law.transfer.minPct, $lang),
    max: pct(law.transfer.maxPct, $lang),
  });
  const commissionNote = (text) =>
    unreadable(text, (x) => (rateIsUsable(parsePercent(x)) ? 1 : null))
      ? COPY.commissionUnread
      : null;
  const dealDayNote = $derived(deal.y && deal.m && deal.d && !picked ? COPY.dealNoSuchDay : null);
  const acqDayNote = $derived(acq.y && acq.m && acq.d && !dayOf(acq) ? COPY.dealNoSuchDay : null);

  // ---- the pickers ----------------------------------------------------------
  const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));
  const monthName = (i, l) =>
    new Date(Date.UTC(2000, i, 1)).toLocaleDateString(l === "bg" ? "bg-BG" : "en-GB", {
      month: "long",
      timeZone: "UTC",
    });
  // A deal is this year or the next two: the rows the page holds start in
  // 2026, the year the tariffs became euro, and a deal further out would be
  // priced by law nobody has written yet.
  const dealYears = todayY ? [0, 1, 2].map((k) => String(Number(todayY) + k)) : [];
  const acqYears = todayY
    ? Array.from({ length: Number(todayY) - 1949 }, (_, k) => String(Number(todayY) - k))
    : [];

  const RATE_SOURCE = {
    new_business: COPY.dealRateNew,
    outstanding_stock: COPY.dealRateStock,
  };
</script>

{#snippet datePick(id, legend, parts, years, note)}
  <fieldset class="field date" aria-describedby={note ? `${id}-note` : undefined}>
    <legend>
      <span class="l-bg">{legend.bg}</span>
      <span class="l-en">{legend.en}</span>
    </legend>
    <div class="dmy">
      <select id="{id}-d" bind:value={parts.d} aria-label={t(COPY.dealDayK, $lang)}>
        <option value="">{t(COPY.dealDayK, $lang)}</option>
        {#each DAYS as d (d)}<option value={d}>{d}</option>{/each}
      </select>
      <select id="{id}-m" bind:value={parts.m} aria-label={t(COPY.dealMonthK, $lang)}>
        <option value="">{t(COPY.dealMonthK, $lang)}</option>
        {#each DAYS.slice(0, 12) as m, i (m)}<option value={m}>{monthName(i, $lang)}</option>{/each}
      </select>
      <select id="{id}-y" bind:value={parts.y} aria-label={t(COPY.dealYearK, $lang)}>
        <option value="">{t(COPY.dealYearShort, $lang)}</option>
        {#each years as y (y)}<option value={y}>{y}</option>{/each}
      </select>
    </div>
    <FieldNote id="{id}-note" copy={note} />
  </fieldset>
{/snippet}

{#snippet amountField(id, label, hint, value, onInput, unit = "€")}
  {@const note = amountNote(value, id === "dealPrice")}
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
    <span class="unit" class:first={id === "dealPrice"} data-u={unit}>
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

{#snippet basis(line)}
  {@const ask = line.key === "commission" ? COPY.dealByWhom : COPY.dealByLaw}
  <details class="basis">
    <summary class="tap" aria-label="{t(ask, $lang)}: {t(LINE[line.key][0], $lang)}">
      <span class="l-bg">{ask.bg}</span>
      <span class="l-en">{ask.en}</span>
    </summary>
    <p class="cite">
      <span class="l-bg">{LINE[line.key][2].bg}</span>
      <span class="l-en">{LINE[line.key][2].en}</span>
    </p>
    <p class="why">
      <span class="l-bg">{why(line.key, "bg")}</span>
      <span class="l-en">{why(line.key, "en")}</span>
    </p>
    {#if line.sources.length}
      <ul class="acts">
        {#each line.sources as id (id)}
          <li>
            <a href={httpUrl(DEAL_ACTS[id])} target="_blank" rel="noopener noreferrer">
              <span class="l-bg">{ACT[id].bg}</span>
              <span class="l-en">{ACT[id].en}</span> ↗
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </details>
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

<!-- METHOD: the law, which is the same for every reader, so the build writes
     it in full and a crawler reads the tariff the sums come from. The live page
     draws it under the answer, where a wide screen has the room. -->
{#snippet method()}
  <p class="advice">
    <span class="l-bg">
      Това е информация, а не правен или данъчен съвет. Окончателните суми са тези, които начисляват
      нотариусът, Агенцията по вписванията и общината.
    </span>
    <span class="l-en">
      This is information, not legal or tax advice. The final sums are the ones the notary, the
      Registry Agency and the municipality charge.
    </span>
  </p>

  <section class="method" id="method">
    <details class="how" id="how-computed">
      <summary class="tap">
        <span class="l-bg">Как е сметнато</span>
        <span class="l-en">How it is worked out</span>
        <span class="plus" aria-hidden="true">+</span>
      </summary>
      <div class="body">
        <h3>
          <span class="l-bg">Върху каква сума се плаща</span>
          <span class="l-en">What the charges are based on</span>
        </h3>
        <p>
          <span class="l-bg">
            Нотариалната такса, вписването и местният данък се смятат върху по-високата от двете
            суми: цената по договора или данъчната оценка на имота (ЗННД, чл. 96, ал. 3 и чл. 97,
            ал. 3; ЗМДТ, чл. 46, ал. 2, т. 1). Комисионата е процент от цената.
          </span>
          <span class="l-en">
            The notary fee, the registration and the municipal tax are charged on the larger of the
            contract price and the property's tax valuation (Notaries Act, art. 96(3) and 97(3);
            Local Taxes and Fees Act, art. 46(2)(1)). The commission is a share of the price.
          </span>
        </p>

        <h3>
          <span class="l-bg">Нотариалните такси, в евро и в левове</span>
          <span class="l-en">The notary fees, in euro and in leva</span>
        </h3>
        <p>
          <span class="l-bg">
            Тарифата е обнародвана в левове и още няма нова в евро. По Закона за въвеждане на еврото
            всяка сума в левове в действащ закон, наредба или тарифа се превръща в евро по курса {number(
              table.bgnPerEur,
              5,
              "bg"
            )} (чл. 11, ал. 2 и чл. 12) и се закръглява до цент (чл. 13). Така е превърнат всеки ред.
          </span>
          <span class="l-en">
            The tariff was published in leva and there is no new one in euro yet. Under the Euro
            Adoption Act, every lev amount in a law, ordinance or tariff in force is converted to
            euro at the rate of {number(table.bgnPerEur, 5, "en")} (art. 11(2) and 12) and rounded to
            the cent (art. 13). Each row was converted that way.
          </span>
        </p>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          class="scroll"
          role="region"
          tabindex="0"
          aria-label={t(COPY.dealCiteNotary, $lang)}
          use:scrollCue
        >
          <table class="fig-table tariff">
            <thead>
              <tr>
                <th scope="col">
                  <span class="l-bg">Сума над</span>
                  <span class="l-en">Amount over</span>
                </th>
                <th scope="col">
                  <span class="l-bg">Такса</span>
                  <span class="l-en">Fee</span>
                </th>
                <th scope="col">
                  <span class="l-bg">В тарифата, лв.</span>
                  <span class="l-en">In the tariff, leva</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {#each table.rows as r (r.overSt)}
                <tr>
                  <td class="num mono">{euro(r.overCents / 100, $lang, 2)}</td>
                  <td class="mono">
                    {euro(r.fixedCents / 100, $lang, 2)}{r.rateMilli
                      ? ` + ${pct(r.rateMilli / 10, $lang)}%`
                      : ""}
                  </td>
                  <td class="mono">
                    {number(r.overSt / 100, 2, $lang)} · {number(
                      r.fixedSt / 100,
                      2,
                      $lang
                    )}{r.rateMilli ? ` + ${pct(r.rateMilli / 10, $lang)}%` : ""}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <p class="note">
          <span class="l-bg">
            Процентът се смята само върху частта над сумата в първата колона. Таксата е най-много {euro(
              table.capCents / 100,
              "bg",
              2
            )} ({number(table.capSt / 100, 0, "bg")} лв.). Когато нотариусът пише и проекта на акта, за
            него се плаща още веднъж същата такса (т. 20, буква „а“). Нотариус, регистриран по ДДС, добавя
            {pct(law.vatPct, "bg")}%.
          </span>
          <span class="l-en">
            The percentage applies only to the part above the amount in the first column. The fee is
            at most {euro(table.capCents / 100, "en", 2)} ({number(table.capSt / 100, 0, "en")} leva).
            When the notary also writes the draft of the deed, the same fee is paid once more (item 20(a)).
            A notary registered for VAT adds {pct(law.vatPct, "en")}%.
          </span>
        </p>

        <h3>
          <span class="l-bg">Вписването</span>
          <span class="l-en">The registration</span>
        </h3>
        <p>
          <span class="l-bg">
            {pct(law.registry.rateMilli / 10, "bg")}% от сумата, върху която е сметната таксата за
            акта, но не по-малко от {euro(table.registryMinCents / 100, "bg", 2)} ({number(
              table.registryMinSt / 100,
              0,
              "bg"
            )} лв.), по тарифата на Агенцията по вписванията, чл. 2, ал. 1. Таксата за вписване на ипотеката
            се смята по същото правило.
          </span>
          <span class="l-en">
            {pct(law.registry.rateMilli / 10, "en")}% of the amount the deed fee is worked out on,
            but no less than {euro(table.registryMinCents / 100, "en", 2)} ({number(
              table.registryMinSt / 100,
              0,
              "en"
            )} leva), under the Registry Agency's tariff, art. 2(1). The fee for registering a mortgage
            is worked out by the same rule.
          </span>
        </p>

        <h3>
          <span class="l-bg">Местният данък</span>
          <span class="l-en">The municipal tax</span>
        </h3>
        <p>
          <span class="l-bg">
            Всяка община определя процента си между {pct(law.transfer.minPct, "bg")}% и {pct(
              law.transfer.maxPct,
              "bg"
            )}% (ЗМДТ, чл. 47, ал. 2). От {dateShort(law.transfer.sofia.from, "bg")} в София е {pct(
              law.transfer.sofia.pct,
              "bg"
            )}%. Процентът на другите общини пише в наредбата на общинския съвет. Докато не впишеш
            своя, смятаме с най-високия. Купувачът плаща данъка, освен ако не сте се уговорили друго
            или купувачът е в чужбина (чл. 45).
          </span>
          <span class="l-en">
            Each municipality sets its rate between {pct(law.transfer.minPct, "en")}% and {pct(
              law.transfer.maxPct,
              "en"
            )}% (Local Taxes and Fees Act, art. 47(2)). In Sofia it has been {pct(
              law.transfer.sofia.pct,
              "en"
            )}% since {dateShort(law.transfer.sofia.from, "en")}. Other municipalities' rates are in
            their council's ordinance, and the sum uses the highest until you enter your
            municipality's. The buyer pays the tax unless you agreed otherwise or the buyer is
            abroad (art. 45).
          </span>
        </p>
        <p>
          <span class="l-bg">{reliefSaid("bg")}</span>
          <span class="l-en">{reliefSaid("en")}</span>
        </p>

        <h3>
          <span class="l-bg">Кредитът</span>
          <span class="l-en">The loan</span>
        </h3>
        <p>
          <span class="l-bg">
            Смятаме с най-големия кредит, който БНБ позволява на датата на сделката. Вноската е по
            същата формула като в кредитния калкулатор, с годишната лихва по новите жилищни кредити
            в България според ЕЦБ. ГПР (годишният процент на разходите) не влиза във формулата: в
            него са и таксите по кредита и той служи за сравнение на оферти. Таксата за акта за
            ипотека е сметната върху сумата на кредита (ЗННД, чл. 97, ал. 1, т. 7). Ако банката
            впише по-голяма сума, която покрива лихви и разноски, таксите растат.
          </span>
          <span class="l-en">
            The loan is the largest share of the price the central bank (BNB) allows on the date of
            the deal. The payment uses the same formula as the loan calculator, with the annual rate
            on new home loans in Bulgaria according to the ECB. The APRC is not in the formula: it
            includes the loan's charges and is for comparing offers. The fee for the mortgage deed
            is worked out on the amount of the loan (Notaries Act, art. 97(1)(7)). If the bank
            registers a larger sum covering interest and costs, the fees are higher.
          </span>
        </p>

        <h3>
          <span class="l-bg">Данъкът при продажба на имот</span>
          <span class="l-en">The tax on selling a property</span>
        </h3>
        <p>
          <span class="l-bg">
            Доходът от продажбата не се облага (ЗДДФЛ, чл. 13, ал. 1, т. 1), ако през годината
            продаваш едно жилище, което е било твое повече от {law.sale.homeYears} години, или до {law
              .sale.anyPerYear} имота от какъвто и да е вид, които са били твои повече от {law.sale
              .anyYears} години. Срокът трябва да е изтекъл: ако продадеш точно на годишнината, още се
            плаща данък. Ако в месеца, в който изтича срокът, няма такава дата, той изтича в последния
            ден на месеца. Иначе данъкът е {pct(law.sale.ratePct, "bg")}% (чл. 48, ал. 1) върху
            печалбата, намалена {bgWith(pct(law.sale.expensesPct, "bg"))}
            {pct(law.sale.expensesPct, "bg")}% за разходи (чл. 33, ал. 1). Освобождаването не важи
            за доход от стопанска дейност на търговец, включително едноличен. Продавачът не плаща
            местния данък, освен ако не сте се уговорили друго или купувачът е в чужбина (ЗМДТ, чл.
            45). Наследен имот се продава без данък (ЗДДФЛ, чл. 13, ал. 1, т. 26).
          </span>
          <span class="l-en">
            Income from the sale is not taxed (Personal Income Tax Act, art. 13(1)(1)) if during the
            year you sell one home that has been yours for more than {law.sale.homeYears} years, or up
            to
            {law.sale.anyPerYear} properties of any kind that have been yours for more than {law
              .sale.anyYears} years. The full period must have passed: if you sell exactly on the anniversary,
            you still pay the tax. If the month in which the period ends has no such date, it ends on
            the last day of that month. Otherwise the tax is {pct(law.sale.ratePct, "en")}% (art.
            48(1)) of the gain, after the law deducts {pct(law.sale.expensesPct, "en")}% of it as
            expenses (art. 33(1)). The exemption does not cover income from business as a trader,
            sole traders included. The seller does not pay the municipal tax unless you agreed
            otherwise or the buyer is abroad (Local Taxes and Fees Act, art. 45). An inherited
            property is sold without tax (Personal Income Tax Act, art. 13(1)(26)).
          </span>
        </p>
      </div>
    </details>

    <details class="how" id="not-covered">
      <summary class="tap">
        <span class="l-bg">Какво не е сметнато тук</span>
        <span class="l-en">What is not worked out here</span>
        <span class="plus" aria-hidden="true">+</span>
      </summary>
      <ul class="body">
        <li>
          <span class="l-bg">Покупка, при която продавачът начислява ДДС върху цената.</span>
          <span class="l-en">A purchase where the seller charges VAT on the price.</span>
        </li>
        <li>
          <span class="l-bg">
            Таксите по сделката, ако сте се уговорили продавачът да ги плати. Тогава те са негов
            разход, а не на купувача.
          </span>
          <span class="l-en">
            The deal's fees, if you agreed the seller pays them. They are then the seller's cost,
            not the buyer's.
          </span>
        </li>
        <li>
          <span class="l-bg">
            Имот, който е подарен, построен от теб или наследен само отчасти.
          </span>
          <span class="l-en">
            A property that was a gift, that you built, or that you inherited only in part.
          </span>
        </li>
        <li>
          <span class="l-bg">Продажба на част от имот.</span>
          <span class="l-en">The sale of a share of a property.</span>
        </li>
        <li>
          <span class="l-bg">Продавач, който не живее в България.</span>
          <span class="l-en">A seller who does not live in Bulgaria.</span>
        </li>
        <li>
          <span class="l-bg">Продажба като търговец или едноличен търговец.</span>
          <span class="l-en">A sale as a trader or a sole trader.</span>
        </li>
        <li>
          <span class="l-bg">
            Имот, купен преди 1998 г.: по закон цената му се преизчислява с инфлацията.
          </span>
          <span class="l-en">
            A property bought before 1998: by law its purchase price is adjusted for inflation.
          </span>
        </li>
        <li>
          <span class="l-bg">
            Надбавките, когато нотариусът работи извън кантората или в неработно време (т. 23 от
            тарифата).
          </span>
          <span class="l-en">
            The surcharges when the notary works outside the office or out of hours (item 23 of the
            tariff).
          </span>
        </li>
        <li>
          <span class="l-bg">
            Таксите на банката, оценката на имота, удостоверенията от общината и кадастъра и
            застраховките по кредита.
          </span>
          <span class="l-en">
            The bank's fees, the property valuation, the certificates from the municipality and the
            cadastre, and the insurance a loan requires.
          </span>
        </li>
      </ul>
    </details>
  </section>
{/snippet}

<SiteHeader page="/sdelka/" tagline={COPY.dealTagline} />

<main id="main" class="deal wrap">
  <h1>
    <span class="l-bg">Нотариални такси и данъци при сделка с имот</span>
    <span class="l-en">Notary fees and taxes on a property deal</span>
  </h1>
  <p class="lede">
    <span class="l-bg">
      Колко плащаш над цената, ако купуваш, и колко ти остава, ако продаваш.
    </span>
    <span class="l-en">
      What you pay on top of the price if you are buying, and what you keep if you are selling.
    </span>
  </p>

  {#if prerender}
    <!-- The calculator's place, held by the build (the module comment says
         why). A window tall, so the method under it starts below the first
         screen either way and nothing a reader is looking at moves when the
         bundle mounts. -->
    <div class="deal-grid wait">
      <div class="m-card">
        <span class="shape seg-shape" id="sell" aria-hidden="true"></span>
        <span class="shape label" aria-hidden="true"></span>
        <span class="shape box" aria-hidden="true"></span>
        {#if example}
          <p class="nojs">
            <span class="l-bg">{exampleLine("bg")}</span>
            <span class="l-en">{exampleLine("en")}</span>
          </p>
        {/if}
        <noscript>
          <p class="nojs">
            <span class="l-bg">
              Сметката се прави в браузъра ти и без JavaScript не работи. По-долу пише как се смята
              всеки ред.
            </span>
            <span class="l-en">
              The sums are done in your browser and cannot start without JavaScript. How each line
              is worked out is set out below.
            </span>
          </p>
        </noscript>
      </div>
    </div>
    {@render method()}
  {:else}
    <DataLate {notice} inset />
    <div class="deal-grid" use:typing={".answer"}>
      <div class="deal-col">
        <!-- ASK: the side, the price and the day, and what decides the rest. -->
        <div class="m-card ask">
          <div class="seg side" role="group" aria-label={t(COPY.dealSideK, $lang)}>
            <button
              type="button"
              class="segbtn"
              aria-pressed={side === "buy"}
              onclick={() => (side = "buy")}
            >
              <span class="l-bg">Купувам</span>
              <span class="l-en">I am buying</span>
            </button>
            <button
              type="button"
              class="segbtn"
              id="sell"
              aria-pressed={side === "sell"}
              onclick={() => (side = "sell")}
            >
              <span class="l-bg">Продавам</span>
              <span class="l-en">I am selling</span>
            </button>
          </div>

          {@render amountField(
            "dealPrice",
            COPY.dealPriceK,
            null,
            priceText,
            (v) => (priceText = v)
          )}
          {#if side === "sell"}
            <!-- The seller's verdict turns on this day, so it is asked first;
                 the buyer's figures only move with it at a change in the law,
                 so it waits under «Уточнения» with today in it. -->
            {@render datePick("dealDay", COPY.dealDateK, deal, dealYears, dealDayNote)}
          {/if}

          {#if side === "buy"}
            <label class="homeTog tap toggle">
              <input type="checkbox" bind:checked={withLoan} />
              <span class="l-bg">С ипотечен кредит</span>
              <span class="l-en">With a mortgage</span>
            </label>
            {#if withLoan}
              <div class="f-row">
                {@render amountField(
                  "dealNet",
                  COPY.dealNetK,
                  {
                    bg: "по желание: каква част от нея е вноската",
                    en: "optional: how much of it the payment takes",
                  },
                  netText,
                  (v) => (netText = v)
                )}
                <div class="field">
                  <label for="dealTerm">
                    <span class="l-bg">{COPY.dealTermK.bg}</span>
                    <span class="l-en">{COPY.dealTermK.en}</span>
                    <span class="hint">
                      <span class="l-bg">до {buyer?.credit.limits.maturityMaxYears ?? 30} г.</span>
                      <span class="l-en">
                        up to {buyer?.credit.limits.maturityMaxYears ?? 30} years
                      </span>
                    </span>
                  </label>
                  <span class="unit" data-u={$lang === "bg" ? "г." : "yrs"}>
                    <input
                      id="dealTerm"
                      type="number"
                      inputmode="numeric"
                      min="1"
                      max={buyer?.credit.limits.maturityMaxYears ?? 30}
                      step="1"
                      bind:value={term}
                    />
                  </span>
                </div>
              </div>
              <KeptIncome text={netText} fill={(v) => (netText = v)} />
            {/if}
          {:else}
            <fieldset class="field how-got">
              <legend>
                <span class="l-bg">Как имотът стана твой</span>
                <span class="l-en">How you came to own it</span>
              </legend>
              <label class="homeTog tap">
                <input type="radio" name="dealHow" value="bought" bind:group={how} />
                <span class="l-bg">Купих го</span>
                <span class="l-en">I bought it</span>
              </label>
              <label class="homeTog tap">
                <input type="radio" name="dealHow" value="inherited" bind:group={how} />
                <span class="l-bg">Наследих го</span>
                <span class="l-en">I inherited it</span>
              </label>
              <label class="homeTog tap">
                <input type="radio" name="dealHow" value="other" bind:group={how} />
                <span class="l-bg">Подариха ми го или го построих</span>
                <span class="l-en">It was a gift or I built it</span>
              </label>
            </fieldset>
            {#if how === "bought"}
              {@render datePick("dealAcq", COPY.dealAcqDateK, acq, acqYears, acqDayNote)}
              <label class="homeTog tap toggle">
                <input type="checkbox" bind:checked={home} />
                <span class="l-bg">Жилище е, а не парцел, магазин или офис</span>
                <span class="l-en">It is a home, not land, a shop or an office</span>
              </label>
              <!-- Gone once the date alone settles it: somebody who bought in
                   1995 owes nothing whatever the deed says. -->
              {#if !["a", "b"].includes(seller?.exemption) || acquisitionText.trim()}
                {@render amountField(
                  "dealAcqPrice",
                  COPY.dealAcqPriceK,
                  {
                    bg: "в евро, по нотариалния акт. Ако там е в левове, раздели на 1,95583, а ако актът е отпреди 5 юли 1999 г., първо махни три нули",
                    en: "in euro, as in the deed. If the deed is in leva, divide by 1.95583; if it is from before 5 July 1999, take three zeros off first",
                  },
                  acquisitionText,
                  (v) => (acquisitionText = v)
                )}
              {/if}
            {/if}
          {/if}
        </div>

        <!-- MORE: what has a stated default, so a reader who skips it still
             gets a figure and is told which way the default leans. -->
        <div class="m-card more">
          <h2>
            <span class="l-bg">Уточнения</span>
            <span class="l-en">Details</span>
          </h2>
          {#if side === "buy"}
            {@render datePick("dealDay", COPY.dealDateK, deal, dealYears, dealDayNote)}
            {@render amountField(
              "dealValuation",
              COPY.dealValuationK,
              {
                bg: "попълни я само ако е по-висока от цената: тогава таксите и данъкът се смятат върху нея; пише я в удостоверението от общината за годината на сделката",
                en: "fill it in only if it is above the price: the fees and the tax are then charged on it; it is on the municipality's certificate for the year of the deal",
              },
              valuationText,
              (v) => (valuationText = v)
            )}
            <div class="field">
              <label for="dealTransfer">
                <span class="l-bg">{COPY.dealTransferK.bg}</span>
                <span class="l-en">{COPY.dealTransferK.en}</span>
                <span class="hint">
                  <span class="l-bg">
                    всяка община определя своя, от {pct(law.transfer.minPct, "bg")}% до {pct(
                      law.transfer.maxPct,
                      "bg"
                    )}%; попълнен е най-високият, колкото е и в София
                  </span>
                  <span class="l-en">
                    each municipality sets its own, from {pct(law.transfer.minPct, "en")}% and {pct(
                      law.transfer.maxPct,
                      "en"
                    )}%; the highest is filled in, which is also Sofia's
                  </span>
                </span>
              </label>
              <span class="unit" data-u="%">
                <input
                  id="dealTransfer"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  bind:value={transferText}
                  aria-invalid={transferNote ? "true" : undefined}
                  aria-describedby={transferNote ? "dealTransfer-note" : undefined}
                />
              </span>
              <FieldNote id="dealTransfer-note" copy={transferNote} args={transferArgs} />
            </div>
            <div class="field">
              <label for="dealBuyCommission">
                <span class="l-bg">{COPY.dealCommissionK.bg}</span>
                <span class="l-en">{COPY.dealCommissionK.en}</span>
                <span class="hint">
                  <span class="l-bg"> остави празно, ако няма брокер </span>
                  <span class="l-en"> leave blank if there is no broker </span>
                </span>
              </label>
              <span class="unit" data-u="%">
                <input
                  id="dealBuyCommission"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  bind:value={buyCommissionText}
                  aria-invalid={commissionNote(buyCommissionText) ? "true" : undefined}
                  aria-describedby={commissionNote(buyCommissionText)
                    ? "dealBuyCommission-note"
                    : undefined}
                />
              </span>
              <FieldNote id="dealBuyCommission-note" copy={commissionNote(buyCommissionText)} />
            </div>
            <label class="homeTog tap toggle">
              <input type="checkbox" bind:checked={notaryDrafts} />
              <span class="l-bg">Нотариусът пише и проекта на акта</span>
              <span class="l-en">The notary also writes the draft of the deed</span>
            </label>
            <p class="hint after">
              <span class="l-bg">
                Тогава таксата за акта се плаща още веднъж, за проекта. Когато проектът е от
                адвокат, тази втора такса я няма.
              </span>
              <span class="l-en">
                You then pay the deed fee a second time, for the draft. If a lawyer writes the
                draft, there is no second fee.
              </span>
            </p>
            {#if buyer?.reliefOffered}
              <label class="homeTog tap toggle">
                <input type="checkbox" bind:checked={reliefClaimed} />
                <span class="l-bg">
                  Семейни сме, и двамата сме под 30 години, имаме дете и това ще е единственото ни
                  жилище
                </span>
                <span class="l-en">
                  We are married, both under 30, with a child, and this will be our only home
                </span>
              </label>
              <p class="hint after">
                <span class="l-bg">{reliefSaid("bg")}</span>
                <span class="l-en">{reliefSaid("en")}</span>
              </p>
            {/if}
          {:else}
            <div class="field">
              <label for="dealSellCommission">
                <span class="l-bg">{COPY.dealCommissionK.bg}</span>
                <span class="l-en">{COPY.dealCommissionK.en}</span>
                <span class="hint">
                  <span class="l-bg">остави празно, ако няма брокер</span>
                  <span class="l-en">leave blank if there is no broker</span>
                </span>
              </label>
              <span class="unit" data-u="%">
                <input
                  id="dealSellCommission"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  bind:value={sellCommissionText}
                  aria-invalid={commissionNote(sellCommissionText) ? "true" : undefined}
                  aria-describedby={commissionNote(sellCommissionText)
                    ? "dealSellCommission-note"
                    : undefined}
                />
              </span>
              <FieldNote id="dealSellCommission-note" copy={commissionNote(sellCommissionText)} />
            </div>
            {#if how === "bought"}
              <div class="field">
                <label for="dealHomesUsed">
                  <span class="l-bg">
                    {t(COPY.dealHomesUsedK, "bg", { y: day.slice(0, 4), n: law.sale.homeYears })}
                  </span>
                  <span class="l-en">
                    {t(COPY.dealHomesUsedK, "en", { y: day.slice(0, 4), n: law.sale.homeYears })}
                  </span>
                </label>
                <select id="dealHomesUsed" bind:value={homesUsed}>
                  <option value={0}>0</option>
                  <option value={1}>1</option>
                </select>
              </div>
              <div class="field">
                <label for="dealAnyUsed">
                  <span class="l-bg">
                    {t(COPY.dealAnyUsedK, "bg", { y: day.slice(0, 4), n: law.sale.anyYears })}
                  </span>
                  <span class="l-en">
                    {t(COPY.dealAnyUsedK, "en", { y: day.slice(0, 4), n: law.sale.anyYears })}
                  </span>
                </label>
                <select id="dealAnyUsed" bind:value={anyUsed}>
                  <option value={0}>0</option>
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </div>
            {/if}
          {/if}
          <PrivacyLine />
        </div>
      </div>

      <!-- ANSWER: one figure and what it is, then the receipt it adds up from. -->
      <section class="m-card answer" aria-labelledby="dealAnswerHead">
        <h2 id="dealAnswerHead" class="sr">
          <span class="l-bg">Резултат</span>
          <span class="l-en">Result</span>
        </h2>
        <div class="head">
          <!-- Whose deal this is, before its figure: nobody has typed one. -->
          {#if asked.example && (buyer || seller?.covered)}
            <p class="eg">
              <b>{t(COPY.crdEgK, $lang)}</b>
              {buyer
                ? t(COPY.dealEgBuy, $lang, { price: euro(asked.price, $lang) })
                : t(how === "bought" ? COPY.dealEgSell : COPY.dealEgSellAlone, $lang, {
                    from: euro(sale.acquisitionPrice, $lang),
                    to: euro(asked.price, $lang),
                  })}
              <JumpTo to="dealPrice">{t(COPY.dealEgYours, $lang)}</JumpTo>
            </p>
          {/if}
          {#if buyer}
            <div class="figure" aria-live="polite" aria-atomic="true">
              <strong>{money(buyer.costsCents, $lang)}</strong>
              <span class="k">
                {t(COPY.dealBuyOnTopK, $lang, { pct: number(buyer.costsPct, 1, $lang) })}
              </span>
            </div>
            <p class="also">
              <b class="mono">{money(buyer.cashCents, $lang)}</b>
              {t(loan ? COPY.dealBuyOwn : COPY.dealBuyInAll, $lang)}
            </p>
            {#if loan}
              <p class="said">
                {t(COPY.dealBuyWithLoan, $lang, {
                  loan: cents(buyer.loanCents, $lang),
                  ltv: integer(100 - loan.downPaymentPct, $lang),
                  down: cents(buyer.downCents, $lang),
                })}
                {t(COPY.limitsValuation, $lang)}
              </p>
            {/if}
          {:else if seller && !seller.covered}
            <p class="said">
              <span class="l-bg">
                Подарен или построен имот тази страница не смята: за него законът има други правила.
              </span>
              <span class="l-en">
                This page does not work out a property that was a gift or that you built: the law
                has other rules for it.
              </span>
            </p>
          {:else if seller}
            {#if seller.ready}
              <div class="figure" aria-live="polite" aria-atomic="true">
                <strong>{money(seller.keptCents, $lang)}</strong>
                <span class="k">{t(COPY.dealSellKeptK, $lang)}</span>
              </div>
            {/if}
            <p class="said">
              {#if seller.exemption === "inherited"}
                {t(COPY.dealSaleInherited, $lang)}
              {:else if seller.datesReversed}
                {t(COPY.dealSaleReversed, $lang)}
              {:else if seller.needsDates}
                {t(COPY.dealSaleNeedsDates, $lang, {
                  n: seller.taxFreeYears,
                  per: cents(seller.taxPer1000Cents, $lang),
                })}
              {:else if seller.exemption === "a"}
                {t(COPY.dealSaleExemptA, $lang, { n: law.sale.homeYears })}
              {:else if seller.exemption === "b"}
                {t(COPY.dealSaleExemptB, $lang, { n: law.sale.anyYears, k: law.sale.anyPerYear })}
              {:else if seller.needsAcquisition}
                {t(COPY.dealSaleNeedsPrice, $lang)}
              {:else if seller.tax.gainCents <= 0}
                {t(COPY.dealSaleNoGain, $lang)}
              {:else}
                {t(COPY.dealSaleTaxed, $lang, {
                  gain: cents(seller.tax.gainCents, $lang),
                  exp: pct(law.sale.expensesPct, $lang),
                  taxable: cents(seller.tax.taxableCents, $lang),
                  rate: pct(law.sale.ratePct, $lang),
                })}
              {/if}
              {#if asked.example && how === "bought" && !dayOf(acq)}
                {t(COPY.dealEgSellRule, $lang, { n: seller.taxFreeYears })}
              {:else if seller.taxFreeFrom && seller.tax?.taxCents > 0}
                {t(COPY.dealSaleFreeFrom, $lang, { date: dateShort(seller.taxFreeFrom, $lang) })}
              {/if}
            </p>
          {:else}
            <p class="empty">
              <JumpTo to="dealPrice">
                <span class="l-bg">Напиши цената и тук ще видиш сумата, ред по ред.</span>
                <span class="l-en">
                  Type the price and the sum appears here with every line of it.
                </span>
              </JumpTo>
            </p>
          {/if}
        </div>

        {#if buyer || (seller?.covered && seller.ready)}
          <!-- What a printed sheet needs and the screen already shows above:
               the side, the price and the day the receipt was priced for. -->
          <p class="print-only facts">
            {#if buyer}
              <span class="l-bg">Купувач, сделка на {dateShort(day, "bg")}</span>
              <span class="l-en">Buyer, deal dated {dateShort(day, "en")}</span>
            {:else}
              <span class="l-bg">Продавач, сделка на {dateShort(day, "bg")}</span>
              <span class="l-en">Seller, deal dated {dateShort(day, "en")}</span>
            {/if}
          </p>
          <table class="receipt">
            <caption>
              {t(buyer ? COPY.dealReceiptBuy : COPY.dealReceiptSell, $lang)}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t(COPY.dealColLine, $lang)}</th>
                <th scope="col" class="num">{t(COPY.dealColSum, $lang)}</th>
              </tr>
            </thead>
            <tbody>
              {@render row(COPY.dealRowPrice, money(buyer?.priceCents ?? seller.priceCents, $lang))}
              {#each lines as line (line.key)}
                <tr>
                  <th scope="row">
                    <span class="ln">
                      <span class="l-bg">{LINE[line.key][0].bg}</span>
                      <span class="l-en">{LINE[line.key][0].en}</span>
                    </span>
                    <span class="for">
                      <span class="l-bg">{purpose(line.key, "bg")}</span>
                      <span class="l-en">{purpose(line.key, "en")}</span>
                    </span>
                    {@render basis(line)}
                  </th>
                  <td class="num mono">{money(line.cents, $lang)}</td>
                </tr>
              {/each}
              {#if buyer}
                {@render row(COPY.dealRowCosts, money(buyer.costsCents, $lang), "sum")}
                {@render row(
                  COPY.dealRowTotal,
                  money(buyer.totalCents, $lang),
                  loan ? "sum" : "sum grand"
                )}
                {#if loan}
                  {@render row(COPY.dealRowLoan, money(-buyer.loanCents, $lang))}
                  {@render row(COPY.dealRowCash, money(buyer.cashCents, $lang), "sum grand")}
                {/if}
              {:else}
                {@render row(COPY.dealRowKept, money(seller.keptCents, $lang), "sum grand")}
              {/if}
            </tbody>
          </table>
          <button type="button" class="print" onclick={() => window.print()}>
            <span class="l-bg">Отпечатай сметката</span>
            <span class="l-en">Print the breakdown</span>
          </button>
        {/if}

        <div class="rest">
          {#if loan}
            <div class="loan">
              {#if loan.termMissing}
                <p>
                  <span class="l-bg">{COPY.homeNoTerm.bg}</span>
                  <span class="l-en">{COPY.homeNoTerm.en}</span>
                </p>
              {:else}
                <p class="pay">
                  {t(COPY.dealBuyPayment, $lang, {
                    pm: integer(loan.payment, $lang),
                    t: integer(Math.min(term, buyer.credit.limits.maturityMaxYears), $lang),
                    r: pct(buyer.credit.ratePct, $lang),
                  })}
                  {#if RATE_SOURCE[buyer.credit.rateLabel]}
                    {t(RATE_SOURCE[buyer.credit.rateLabel], $lang, {
                      p: periodLong(buyer.credit.rateRefPeriod, $lang),
                    })}
                    {#if buyer.credit.rateUrl}
                      <a
                        class="src"
                        href={httpUrl(ecbPage(buyer.credit.rateUrl))}
                        rel="noopener"
                        aria-label={t(COPY.dealRateSrcK, $lang)}
                      >
                        <span class="src-mark"></span>
                      </a>
                    {/if}
                  {:else}
                    {t(COPY.dealRateOffline, $lang)}
                  {/if}
                </p>
                {#if buyer.hasNet}
                  <p>
                    {t(COPY.dealBuyShare, $lang, {
                      s: integer(loan.capVerdict.shown, $lang),
                      cap: integer(loan.capPct, $lang),
                      dsti: integer(buyer.credit.limits.dstiMaxPct, $lang),
                    })}
                    {#if loan.capVerdict.side === "over"}
                      <b class="over">
                        {t(COPY.dealBuyOver, $lang, { gap: integer(loan.capGap, $lang) })}
                      </b>
                    {:else if loan.capVerdict.side === "under"}
                      <b class="under">
                        {t(COPY.dealBuyUnder, $lang, { gap: integer(-loan.capGap, $lang) })}
                      </b>
                    {:else}
                      <b class="over">{t(COPY.dealBuyAt, $lang)}</b>
                    {/if}
                  </p>
                {:else}
                  <p class="note">{t(COPY.dealBuyNoNet, $lang)}</p>
                {/if}
                <p class="note">
                  {t(COPY.crdBankMore, $lang)}
                </p>
              {/if}
              <LimitsNote ahead={buyer.credit.limitsAhead} />
            </div>
          {/if}

          {#if cited.length}
            <details class="cited">
              <summary class="disclose">
                <span class="dc-caret" aria-hidden="true">›</span>
                <span class="l-bg">
                  Законите, както ги прочетохме на {dateShort(table.read, "bg")}
                </span>
                <span class="l-en">The laws, as read on {dateShort(table.read, "en")}</span>
              </summary>
              <ul>
                {#each cited as id (id)}
                  <li>
                    <a href={httpUrl(DEAL_ACTS[id])} target="_blank" rel="noopener noreferrer">
                      <span class="l-bg">{ACT[id].bg}</span>
                      <span class="l-en">{ACT[id].en}</span>
                    </a>
                    <!-- The address as a reader types it: the euro act's file name
                       is Cyrillic, and percent-encoded it prints as 300
                       characters nobody can copy off a sheet. -->
                    <span class="print-only url">{decodeURI(httpUrl(DEAL_ACTS[id]))}</span>
                  </li>
                {/each}
              </ul>
            </details>
          {/if}
        </div>
      </section>
      <div class="after">
        {@render method()}
      </div>
    </div>
  {/if}

  <NextQuestions from="deal" />
</main>

<SiteFooter page="deal" />

<style>
  .deal {
    padding-bottom: 64px;
    /* The skip link's target and the two disclosures a link can name, offset
       as `Market.svelte`'s are, so neither lands under what is stuck on top. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .method details {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .deal-grid {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    /* The second row takes what the boxes are taller by, so what follows the
       answer sits right under it. */
    grid-template-rows: auto 1fr;
    gap: 18px;
    align-items: start;
  }
  .deal-col {
    grid-row: 1 / span 2;
  }
  .answer,
  .after {
    grid-column: 2;
  }
  /* The boxes at the width `desk.css` gives words, and the answer the rest,
     wide enough that what a line of the receipt is for stands in one row. */
  @media screen and (min-width: 72em) {
    .deal-grid {
      grid-template-columns: 20rem minmax(0, 1fr);
    }
  }
  .deal-col {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  /* One column on a phone, and the answer between the two cards: the price
     and the side decide it, the details only refine it. `display: contents`
     is what lets one DOM order serve both layouts (`card.css` §".m-col"). */
  @media (max-width: 820px) {
    .deal-grid {
      grid-template-columns: minmax(0, 1fr);
    }
    .deal-col {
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
    .after {
      order: 4;
    }
    .answer,
    .after {
      grid-column: 1;
    }
  }
  .wait {
    min-height: 100vh;
    min-height: 100svh;
    align-items: start;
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

  .m-card h2 {
    margin-bottom: 12px;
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
  fieldset {
    border: 0;
    padding: 0;
    margin: 0 0 14px;
    min-width: 0;
  }
  legend {
    padding: 0;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
    margin-bottom: 5px;
  }
  /* Day, month, year on one row while the day and the year fit at their
     widths, which are in rem and grow with the text: at 200% the two alone
     are wider than a phone, so the year goes to a row of its own. In the text
     face, the narrower of the two, so «септември» fits beside them. */
  .dmy {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .dmy > * {
    min-width: 0;
    font-family: var(--sans);
    padding-inline: 8px 4px;
  }
  .dmy > :nth-child(1) {
    flex: 0 1 3.75rem;
  }
  .dmy > :nth-child(2) {
    flex: 1 1 0;
  }
  .dmy > :nth-child(3) {
    flex: 0 1 4.75rem;
  }
  .how-got {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .how-got .homeTog {
    margin: 0;
  }
  .homeTog {
    min-height: 34px;
    font-size: var(--fs-meta);
  }
  /* A label of two lines may not squeeze its box. */
  .homeTog input {
    flex: none;
  }
  /* An answer, where `.field label` would draw it as the question. */
  .how-got .homeTog {
    display: flex;
    font-weight: 400;
  }
  .toggle {
    margin: 2px 0 0;
  }
  @media (pointer: coarse) {
    .homeTog {
      min-height: 44px;
    }
  }
  .hint.after {
    margin: 0 0 12px 22px;
    font-size: var(--fs-small);
    color: var(--muted);
    max-width: var(--measure);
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
    margin: 0;
    color: var(--muted);
  }
  .eg {
    margin: 0 0 10px;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .eg :global([data-jump]) {
    margin-left: 0.4em;
  }
  .also {
    margin: 12px 0 18px;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .also b {
    font-size: var(--fs-strong);
    color: var(--ink);
  }
  .figure {
    display: flex;
    flex-direction: column;
    gap: 2px;
    border-top: 2px solid var(--ink);
    padding-top: 10px;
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
    margin: 10px 0 14px;
    font-size: var(--fs-meta);
    color: var(--ink-2);
    max-width: var(--measure);
  }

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
  .receipt .ln {
    display: block;
    color: var(--ink);
  }
  .receipt .for {
    display: block;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--muted);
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
  /* On screen each row is a line that wraps: at 200% text on a phone a line's longest word
     and its amount do not fit side by side, and as two table columns they
     push the page sideways. The rules go on the row so a wrapped amount sits
     inside them. Paper keeps the table and its own layout below. */
  @media screen {
    .receipt thead,
    .receipt tbody {
      display: block;
    }
    .receipt tr {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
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

  /* The legal basis, one tap under the line: what opens is the article, how
     the line is worked out and the links to the acts. */
  .basis {
    margin-top: 2px;
  }
  .basis summary {
    display: inline;
    cursor: pointer;
    font-size: var(--fs-small);
    color: var(--muted);
    border-bottom: 1px dotted var(--muted);
    list-style: none;
  }
  .basis summary::-webkit-details-marker {
    display: none;
  }
  .basis summary:hover,
  .basis[open] summary {
    color: var(--real-ink);
    border-bottom-color: var(--real);
  }
  .basis .cite {
    margin: 6px 0 0;
    font-size: var(--fs-small);
    color: var(--ink);
  }
  .basis .why {
    margin: 4px 0;
    font-size: var(--fs-small);
    color: var(--ink-2);
    line-height: 1.5;
  }
  .basis .acts,
  .cited ul {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-small);
    line-height: 1.5;
  }
  .basis .acts a,
  .cited a {
    color: var(--real-ink);
  }
  @media (pointer: coarse) {
    .basis .acts li + li,
    .cited li {
      margin-top: 6px;
    }
    .cited ul {
      padding-top: 6px;
    }
  }

  .loan {
    margin-top: 16px;
    font-size: var(--fs-meta);
  }
  .loan p {
    margin: 0 0 10px;
    max-width: var(--measure);
  }
  .loan .over {
    color: var(--erode-ink);
  }
  .loan .under {
    color: var(--real-ink);
  }
  .note {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .src {
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .cited {
    margin-top: 16px;
  }
  .cited ul {
    margin-top: 8px;
  }
  .print {
    display: block;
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
  .print-only {
    display: none;
  }

  .advice {
    margin: 0;
    font-size: var(--fs-small);
    color: var(--muted);
    max-width: var(--measure);
  }
  .method {
    margin-top: 18px;
  }
  .method .body {
    padding: 0 14px 14px;
    font-size: var(--fs-meta);
    color: var(--ink-2);
    line-height: 1.55;
  }
  .method h3 {
    font-size: var(--fs-meta);
    margin: 14px 0 4px;
    color: var(--ink);
  }
  .method p {
    margin: 0 0 10px;
    max-width: var(--measure);
  }
  .method ul.body {
    margin: 0;
    padding-left: 30px;
  }
  .tariff {
    margin: 4px 0 8px;
  }

  /* The receipt on the first sheet: the answer, each line with its citation
     and the texts cited, once each, with the inputs summarised in a line. The
     method follows from the second sheet, because print.css's promise is that
     the working prints, and a reader who wants only the receipt prints page 1. */
  @media print {
    .lede,
    .eg :global([data-jump]),
    .ask,
    .more,
    .print,
    .receipt .for,
    .basis summary,
    .basis .why,
    .basis .acts,
    :global(.limits-note) {
      display: none !important;
    }
    .deal-grid {
      display: block;
    }
    .print-only {
      display: block;
    }
    .m-card {
      border: 0;
      padding: 0;
    }
    .deal {
      padding-bottom: 0;
    }
    h1 {
      font-size: var(--fs-h2);
      margin: 4px 0 6px;
    }
    .figure {
      flex-direction: row;
      align-items: baseline;
      flex-wrap: wrap;
      column-gap: 12px;
    }
    .figure strong {
      font-size: var(--fs-h2);
    }
    .eg,
    .also,
    .said,
    .loan {
      font-size: var(--fs-small);
      line-height: 1.4;
      margin: 4px 0;
    }
    .also b {
      font-size: inherit;
    }
    .said {
      margin: 6px 0;
      max-width: none;
    }
    .facts {
      margin: 0 0 4px;
      font-size: var(--fs-small);
    }
    /* The facts line above names the table on paper and says on which day,
       and a column of euro amounts needs no heading saying so. */
    .receipt caption,
    .receipt thead {
      display: none;
    }
    /* A citation beside its line rather than under it halves the receipt's
       height, and the receipt is most of the sheet. */
    .receipt {
      font-size: var(--fs-small);
      line-height: 1.25;
    }
    .receipt th,
    .receipt td {
      padding: 1px 0;
    }
    .receipt .ln {
      float: left;
      margin-right: 0.75em;
    }
    .basis {
      margin: 0;
      padding-top: 2px;
      font-size: var(--fs-micro);
    }
    .basis .cite {
      margin: 0;
      font-size: inherit;
      color: var(--muted);
    }
    .loan {
      margin-top: 8px;
    }
    .loan p {
      margin-bottom: 4px;
      max-width: none;
    }
    .note {
      font-size: var(--fs-fine);
    }
    .cited {
      margin-top: 8px;
      padding-top: 6px;
    }
    /* Name and address side by side, a reference list rather than prose:
       stacked, the seven texts were a quarter of the sheet. */
    .cited ul {
      font-size: var(--fs-micro);
      line-height: 1.25;
    }
    .cited li {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
      column-gap: 12px;
      margin-bottom: 2px;
    }
    .cited a::after {
      content: none;
    }
    .cited .url {
      display: block;
      font-family: var(--mono);
      color: var(--muted);
      word-break: break-all;
    }
    .advice {
      margin-top: 8px;
      max-width: none;
      font-size: var(--fs-fine);
    }
    .method {
      break-before: page;
      margin-top: 0;
      max-width: none;
    }
    /* print.css drops the marker of a disclosure that is open on paper; this
       one draws its own. */
    .plus {
      display: none;
    }
  }
</style>
