<script>
  /**
   * `/naem-ili-pokupka/` — renting and buying side by side, on the reader's
   * own numbers.
   *
   * What decides the answer is what prices and rents will do, and nobody knows
   * that. So it is the page's main control, it starts at "the same", and what
   * really happened stands beside it as a published past and never as a
   * forecast (P5). The page states two sums and what moves them, and never
   * which path to take (P6).
   *
   * Every sum is the reader's own arithmetic, done in this tab and posted
   * nowhere, so the build holds the tool's place and does not fill it
   * (`scripts/prerender.mjs` §"What may be prerendered"), as on `/credit/`.
   * Which figure goes into which path is `view/rentbuy.js`; until the rent,
   * the price and the reader's money are typed it works a named example, and
   * the boxes stay empty (P7).
   */
  import { onMount } from "svelte";
  import { lang, langHref, offerToLanguageSwitch, takeCarriedFor } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import { COPY, HOME, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { downPaymentAhead } from "./lib/view/home.js";
  import { loanRate, rateIsUsable } from "./lib/view/loan.js";
  import { newestHousing } from "./lib/view/market.js";
  import {
    YEARS_DEFAULT,
    YEARS_MAX,
    changeRange,
    rentBuyBasis,
    rentBuyExample,
    rentBuyLeast,
    rentBuyPanel,
    rentBuyPast,
  } from "./lib/view/rentbuy.js";
  import {
    bgWith,
    dateLong,
    decimalText,
    ecbPage,
    euro,
    httpUrl,
    integer,
    number,
    parseAmount,
    parsePercent,
    percentSigned,
    periodLong,
    periodMonths,
    unreadable,
  } from "./lib/format.js";
  import { direction } from "./lib/words.js";
  import { hitW, hitX, niceTicks, pathOf, plotY, tickAt } from "./lib/plot.js";
  import Plot from "./lib/Plot.svelte";
  import { scrollCue } from "./lib/scrollCue.js";
  import { typing } from "./lib/typing.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  let notice = $state(null);
  // Empty at build, which has no reader: which БНБ limits bind is a function of
  // it (`view/home.js#mortgageInForce`).
  const today = prerender ? "" : sofiaDay(Date.now());

  onMount(async () => {
    if (!payloads) data = await loadAll("rentbuy");
    notice = dataNotice({ age: dataAge(data, payloadsFor("rentbuy")), ready: true });
  });

  // ---- the boxes ------------------------------------------------------------
  let rentText = $state("");
  let priceText = $state("");
  let ownText = $state("");
  let years = $state(YEARS_DEFAULT);
  // Refilled from the published rate until the reader types over it, the
  // contract `Credit.svelte` keeps for the same box.
  let rateText = $state("");
  let rateOwn = $state(false);
  let term = $state(HOME.termDefaultYears);
  let upkeepText = $state("");
  let saveText = $state("");
  let brokerText = $state("");
  // The reader's assumption, percent a year. "The same" until they move it.
  let pricePct = $state(0);
  let rentPct = $state(0);

  // What the other language's page held a moment ago, and nothing unless every
  // field is one this page could have written.
  const text = (x) => typeof x === "string" && x.length <= 40;
  const count = (x) => x === null || (Number.isFinite(x) && x >= 0 && x <= 100);
  const CARRIED = {
    rentText: text,
    priceText: text,
    ownText: text,
    years: count,
    rateText: text,
    rateOwn: (x) => typeof x === "boolean",
    term: count,
    upkeepText: text,
    saveText: text,
    brokerText: text,
    pricePct: Number.isFinite,
    rentPct: Number.isFinite,
  };
  const carried = prerender ? null : takeCarriedFor("rentbuy", CARRIED);
  if (carried) {
    ({ rentText, priceText, ownText, years, rateText, rateOwn } = carried);
    ({ term, upkeepText, saveText, brokerText, pricePct, rentPct } = carried);
  }
  $effect(() =>
    offerToLanguageSwitch(
      () => ({
        rentText,
        priceText,
        ownText,
        years,
        rateText,
        rateOwn,
        term,
        upkeepText,
        saveText,
        brokerText,
        pricePct,
        rentPct,
      }),
      "rentbuy"
    )
  );

  // ---- the two paths --------------------------------------------------------
  const basis = $derived(rentBuyBasis(data.mortgage ?? null, data.credit ?? null, today));
  $effect(() => {
    if (!rateOwn) rateText = basis.rate ? decimalText(basis.rate.value, $lang) : "";
  });
  const rate = $derived(
    loanRate(rateOwn ? parsePercent(rateText) : null, basis.rate?.value ?? null)
  );
  const price = $derived(parseAmount(priceText));
  const asked = $derived({
    rent: rentText.trim() ? parseAmount(rentText) : null,
    price,
    own: ownText.trim() ? parseAmount(ownText) : null,
    rate,
    termYears: term,
    years,
    pricePct,
    rentPct,
    upkeep: upkeepText.trim() ? parseAmount(upkeepText) : null,
    savePct: saveText.trim() ? parsePercent(saveText) : null,
    commissionPct: brokerText.trim() ? parsePercent(brokerText) : null,
    limits: basis.limits,
    day: today,
  });
  const mine = $derived(rentBuyPanel(asked));
  /** The sales and prices `/market/` quotes, on to НСИ's newest quarter. */
  const housing = $derived(newestHousing(data.houseMarket ?? null, data.nsiHousing ?? null));
  const example = $derived(
    mine.missing.length ? rentBuyExample(housing, basis, rateOwn ? rate : null, term) : null
  );
  const shown = $derived(
    example
      ? rentBuyPanel({
          ...asked,
          ...example,
          years: mine.missing.includes("years") ? YEARS_DEFAULT : years,
        })
      : mine
  );
  const egSoon = $derived(example ? downPaymentAhead(example.price, basis.limitsAhead) : null);
  const touched = $derived(Boolean(rentText.trim() || priceText.trim() || ownText.trim()));
  const least = $derived(rentBuyLeast(price, asked.own, basis));

  const past = $derived(rentBuyPast(housing, data.hicpCategories ?? null));
  const priceRange = $derived(changeRange([...past.prices, past.fall], -10, 15));
  const rentRange = $derived(changeRange(past.rents, -5, 10));

  /** A button that goes away as it fills its box leaves the focus there. */
  const focusOn = (id) => document.getElementById(id).focus();

  // ---- the notes under the boxes --------------------------------------------
  const percentNote = (value, copy = COPY.crdRateUnread) =>
    unreadable(value, (x) => (rateIsUsable(parsePercent(x)) ? 1 : null)) ? copy : null;
  const rateNote = $derived(
    rateOwn && percentNote(rateText) ? (basis.rate ? COPY.fieldRateKept : COPY.crdRateUnread) : null
  );
  const WAITS = {
    rent: ["rbRent", COPY.rbNeedRent],
    price: ["rbPrice", COPY.rbNeedPrice],
    own: ["rbOwn", COPY.rbNeedOwn],
    term: ["rbTerm", COPY.rbNeedTerm],
    rate: ["rbRate", COPY.rbNeedRate],
    years: ["rbYears", COPY.rbNeedYears],
  };

  // ---- the words ------------------------------------------------------------
  const pct = (x, l) => number(x, 2, l);
  /** «с 3%», «със 7%», in the word the figure is read with. */
  const by = (x, digits, l) =>
    `${l === "bg" ? bgWith(number(x, digits, l)) : "by"} ${number(x, digits, l)}%`;
  const digitsOf = (x) => (Number.isInteger(x) ? 0 : 1);
  /** Whether it is printed as nought. */
  const stays = (x) => direction(x, digitsOf(x)) === "flat";
  /** An assumption as a clause: «растат с 3%», or that nothing moves. */
  const moves = (x, l, still = COPY.rbStaying) =>
    stays(x)
      ? t(still, l)
      : `${t(x > 0 ? COPY.rbUp : COPY.rbDown, l)} ${by(Math.abs(x), digitsOf(x), l)}`;
  const movesAYear = (x, l, still) =>
    stays(x) ? moves(x, l, still) : `${moves(x, l)} ${t(COPY.rbAYear, l)}`;
  const assumed = (p, l) =>
    stays(p.pricePct) && stays(p.rentPct)
      ? t(COPY.rbIfBoth, l)
      : `${t(COPY.rbIfPrices, l)} ${movesAYear(p.pricePct, l, COPY.rbStay)}, ` +
        `${t(COPY.rbAndRents, l)} ${movesAYear(p.rentPct, l, COPY.rbStay)}.`;
  const evenAt = (p, l) => {
    const first = p.crossings[0];
    if (!first) return t(COPY.rbEvenNever, l, { max: YEARS_MAX });
    return first.year === 1 ? t(COPY.rbEvenFirst, l) : t(COPY.rbEven, l, { n: first.year });
  };
  const stepAt = (first, l) => {
    if (!first) return t(COPY.rbStepNever, l, { max: YEARS_MAX });
    return first.year === 1 ? t(COPY.rbStepFirst, l) : t(COPY.rbStepIn, l, { n: first.year });
  };
  const afterYears = (n, l) => (n === 1 ? t(COPY.rbAfterOne, l) : t(COPY.rbAfter, l, { n }));
  /** A signed amount for the column that adds up to the difference. */
  const signedEuro = (x, l) => (x > 0 ? "+" : "") + euro(x, l);
  /** The scroll box in a section, told from the section by more than its name. */
  const tableOf = (heading) => t(COPY.tableOf, $lang, { h: t(heading, $lang) });
  const span = (row) => `${row.from.slice(0, 4)}–${row.to.slice(0, 4)}`;

  const WHY = {
    rent: COPY.rbWhyRent,
    home: COPY.rbWhyHome,
    interest: COPY.rbWhyInterest,
    costs: COPY.rbWhyCosts,
    upkeep: COPY.rbUpkeepK,
    earned: COPY.rbWhyEarned,
  };
  const WHY_SUM = {
    buying: COPY.rbWhyBuy,
    renting: COPY.rbWhyRentWins,
    level: COPY.rbWhyLevel,
  };

  // ---- the picture ----------------------------------------------------------
  const W = 600,
    H = 420;
  const chart = $derived.by(() => {
    if (shown.missing.length) return null;
    const rows = shown.months;
    const lines = {
      rent: rows.map((m) => ({ value: m.renterHas })),
      buy: rows.map((m) => ({ value: m.buyerHas })),
    };
    const all = [...lines.rent, ...lines.buy].map((p) => p.value);
    const axis = niceTicks(Math.min(0, ...all), Math.max(0, ...all), 4);
    const until = (rows.length - 1) / 12;
    const step = [1, 2, 5, 10].find((s) => until / s <= 6) ?? 10;
    const ticks = Array.from({ length: Math.floor(until / step) + 1 }, (_, i) => i * step);
    const across = (month) => (100 * month) / (rows.length - 1);
    const meet = shown.crossings
      .filter((c) => c.month <= rows.length - 1)
      .map((c) => ({ x: across(c.month), y: tickAt(c.has, axis), up: c.buyerAhead }));
    // A name is written over the last quarter of the plot, so it stands clear of
    // its line's highest or lowest point there and not only of its end.
    const upper = rows.at(-1).gap >= 0 ? "buy" : "rent";
    const ends = Object.entries(lines).map(([key, points]) => {
      const end = tickAt(points.at(-1).value, axis);
      const before = tickAt(points[Math.floor((points.length - 1) * 0.75)].value, axis);
      const drawn = { key, path: pathOf({ points, ...axis }, W, H), end };
      return {
        ...drawn,
        climbs: before - end,
        high: Math.min(end, before),
        low: Math.max(end, before),
      };
    });
    const room = Math.max(...ends.map((l) => l.high)) - Math.min(...ends.map((l) => l.low)) > 16;
    const named = ends.map((line) => {
      // Between the two lines only where there is room and the line leaves it.
      const outer = line.key === upper;
      const leaves = Math.abs(line.climbs) > 3 ? line.climbs > 0 : outer;
      const over = room ? leaves || line.low > 84 : outer;
      return { ...line, over, at: over ? line.high : line.low };
    });
    return {
      axis,
      until,
      ticks: ticks.map((n) => ({ n, at: across(n * 12) })),
      lines: named,
      meet,
      asked: until > shown.years ? across(shown.years * 12) : null,
      yearly: Array.from({ length: until + 1 }, (_, i) => rows[i * 12]),
    };
  });
  const readYear = (i) => {
    const row = chart.yearly[i];
    const line = (key, cls, value) => ({
      name: t(key, $lang),
      cls,
      text: euro(value, $lang),
      y: tickAt(value, chart.axis),
    });
    return {
      when: i === 0 ? t(COPY.rbReadNow, $lang) : t(COPY.rbReadAt, $lang, { n: i }),
      values: [
        line(COPY.rbLineRent, "rent", row.renterHas),
        line(COPY.rbLineBuy, "buy", row.buyerHas),
      ],
    };
  };
</script>

{#snippet field(f)}
  {@const note = f.percent ? percentNote(f.value, f.unread) : amountNote(f.value, f.needed)}
  <div class="field">
    <label for={f.id}>
      {t(f.label, $lang)}
      {#if f.hint}<span class="hint">{t(f.hint, $lang)}</span>{/if}
    </label>
    <span class="unit" data-u={f.percent ? "%" : "€"}>
      <input
        id={f.id}
        type="text"
        inputmode="decimal"
        autocomplete="off"
        value={f.value}
        oninput={(e) => f.set(e.currentTarget.value)}
        aria-invalid={note ? "true" : undefined}
        aria-describedby={note ? `${f.id}-note` : undefined}
      />
    </span>
    <FieldNote id="{f.id}-note" copy={note} />
  </div>
{/snippet}

{#snippet yearsField(id, label, value, max, set)}
  <div class="field">
    <label for={id}>{t(label, $lang)}</label>
    <span class="unit" data-u={$lang === "bg" ? "г." : "yrs"}>
      <input
        {id}
        type="number"
        inputmode="numeric"
        min="1"
        {max}
        step="1"
        {value}
        oninput={(e) => set(e.currentTarget.valueAsNumber)}
      />
    </span>
  </div>
{/snippet}

<!-- One assumption: the words it amounts to, the slider, and what the published
     series did, each a button that puts the slider there. -->
{#snippet assumption(a)}
  <div
    class="assume"
    role="group"
    aria-labelledby="{a.id}-k"
    style="--pos:{-a.range.min / (a.range.max - a.range.min)}"
  >
    <p class="said">
      <span id="{a.id}-k">{t(a.label, $lang)}</span>
      <output for={a.id}>{movesAYear(a.value, $lang)}</output>
    </p>
    <input
      id={a.id}
      type="range"
      min={a.range.min}
      max={a.range.max}
      step="0.5"
      value={a.value}
      oninput={(e) => a.set(e.currentTarget.valueAsNumber)}
      aria-label={t(a.label, $lang)}
      aria-valuetext={movesAYear(a.value, $lang)}
    />
    <!-- Under the slider: its two ends, and the way back to where it starts. -->
    <div class="ends">
      <span>{percentSigned(a.range.min, 0, $lang)}</span>
      <button
        type="button"
        class="chip tap"
        aria-pressed={a.value === 0}
        aria-label="{t(a.label, $lang)}: {t(COPY.rbSame, $lang)}"
        onclick={() => a.set(0)}
      >
        {t(COPY.rbSame, $lang)}
      </button>
      <span>{percentSigned(a.range.max, 0, $lang)}</span>
    </div>
    {#if a.past.length}
      <p class="src was" id="{a.id}-was">
        {t(COPY.rbWas, $lang)}
        <!-- To the table of these below, or to the publisher where it is not drawn. -->
        <a href={past.prices.length ? "#past" : httpUrl(a.source)}>{t(COPY.rbEurostat, $lang)}</a>
      </p>
      <div class="chips" role="group" aria-labelledby="{a.id}-was">
        {#each a.past as row (row.from + row.to)}
          {@const v = Math.round(row.pct)}
          {@const did = `${span(row)} ${percentSigned(v, 0, $lang)}`}
          <button
            type="button"
            class="chip"
            aria-pressed={a.value === v}
            aria-label="{t(a.label, $lang)}: {did} {t(COPY.rbAYear, $lang)}"
            onclick={() => a.set(v)}
          >
            <span>{span(row)}</span>
            <b>{percentSigned(v, 0, $lang)}</b>
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/snippet}

<!-- A table in a box that scrolls, so at doubled text it is the table that runs
     on and not the page. -->
{#snippet boxed(table, name)}
  <div class="scroll" use:scrollCue role="region" tabindex="0" aria-label={name}>
    {@render table()}
  </div>
{/snippet}

{#snippet pathRow(label, rent, buy, cls = "")}
  <tr class={cls}>
    <th scope="row">{t(label, $lang)}</th>
    <td class="num">{rent}</td>
    <td class="num">{buy}</td>
  </tr>
{/snippet}

<SiteHeader page="/naem-ili-pokupka/" tagline={COPY.rbTagline} />

<main id="main" class="rentbuy wrap">
  <h1>
    <span class="l-bg">Наем или покупка на жилище</span>
    <span class="l-en">Renting or buying a home</span>
  </h1>
  <p class="lede">
    <span class="l-bg">Кое ти оставя повече пари с годините.</span>
    <span class="l-en">Which leaves you with more money over time.</span>
  </p>

  <DataLate {notice} inset />

  {#if prerender}
    <!-- The tool's place, held by the build. A window tall, so nothing a reader
         is looking at moves when the bundle mounts. -->
    <div class="ask-grid wait" id="rise">
      <div class="m-card">
        <span class="shape label" aria-hidden="true"></span>
        <span class="shape box" aria-hidden="true"></span>
        <span class="shape box" aria-hidden="true"></span>
        <noscript>
          <p class="nojs">
            <span class="l-bg">
              Сметката се прави в браузъра ти и без JavaScript не работи. Как са се променяли цените
              и наемите досега, е по-долу.
            </span>
            <span class="l-en">
              The sums are done in your browser and cannot start without JavaScript. What prices and
              rents have done so far is below.
            </span>
          </p>
        </noscript>
      </div>
    </div>
  {:else}
    <div class="ask-grid" id="paths" use:typing={".answer"}>
      <!-- ASK: the figures the answer turns on. -->
      <div class="m-card ask">
        <div class="two">
          {@render field({
            id: "rbRent",
            needed: true,
            label: COPY.rbRentK,
            value: rentText,
            set: (v) => (rentText = v),
          })}
          {@render field({
            id: "rbPrice",
            needed: true,
            label: COPY.rbPriceK,
            value: priceText,
            set: (v) => (priceText = v),
          })}
        </div>
        <div class="two">
          {@render field({
            id: "rbOwn",
            label: COPY.rbOwnK,
            hint: COPY.rbOwnHint,
            value: ownText,
            set: (v) => (ownText = v),
          })}
          {@render yearsField("rbYears", COPY.rbYearsK, years, YEARS_MAX, (v) => (years = v))}
        </div>
        {#if least.length}
          <div class="offer">
            {#each least as row (row.from)}
              <!-- Today's rule is said only to somebody under it; the next
                     one to everybody it moves, since the day it starts is what
                     the reader cannot see from the sum. -->
              {#if row.from}
                <p class="note soon">
                  {t(COPY.rbOwnSoon, $lang, {
                    date: dateLong(row.from, $lang),
                    ltv: integer(100 - row.pct, $lang),
                    m: euro(row.eur, $lang),
                  })}
                </p>
              {:else if asked.own !== null}
                <p class="note" role="status">
                  {t(COPY.rbOwnShort, $lang, {
                    ltv: integer(100 - row.pct, $lang),
                    m: euro(row.eur, $lang),
                  })}
                </p>
              {/if}
            {/each}
            {#each least as row (row.from)}
              <button type="button" class="act tap put" onclick={() => (ownText = String(row.eur))}>
                {t(COPY.rbOwnLeast, $lang, {
                  pct: integer(row.pct, $lang),
                  m: euro(row.eur, $lang),
                })}
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <!-- ANSWER: when the two are even, what each leaves, the picture of it,
           and the assumption it all rests on. -->
      <section class="m-card answer" aria-labelledby="rbAnswerHead">
        <h2 id="rbAnswerHead" class="sr">
          <span class="l-bg">Резултат</span>
          <span class="l-en">Result</span>
        </h2>
        {#if shown.missing.length}
          <p class="empty">
            <JumpTo to={WAITS[shown.missing[0]][0]}>{t(COPY.rbNoExample, $lang)}</JumpTo>
          </p>
        {:else}
          {#if example}
            <!-- Once a box is typed in, what is still missing comes before the
                 example it leaves standing: read after it, the big answer
                 under them passes for the reader's own. -->
            {#if touched}
              <p class="need">
                {t(COPY.rbNeed, $lang)}
                {#each mine.missing as key, i (key)}
                  {i ? ", " : ""}<JumpTo to={WAITS[key][0]}>{t(WAITS[key][1], $lang)}</JumpTo>
                {/each}
              </p>
            {/if}
            <p class="eg">
              <b>{t(COPY.rbEgK, $lang)}</b>
              {t(COPY.rbEg, $lang, {
                price: euro(example.price, $lang),
                rent: euro(example.rent, $lang),
              })}
              {#if !touched}
                <JumpTo to="rbRent">{t(COPY.rbEgYours, $lang)}</JumpTo>
              {/if}
            </p>
          {/if}
          <div class="verdict" aria-live="polite" aria-atomic="true">
            <p class="head" id="rbAnswerLine">
              <strong>{evenAt(shown, $lang)}</strong>
              {assumed(shown, $lang)}
            </p>
            <p class="then">
              {t(shown.crossings.length ? COPY.rbThen : COPY.rbThenRent, $lang)}
              {#if shown.crossings[1]}
                {t(COPY.rbBackRent, $lang, { n: shown.crossings[1].year })}
              {/if}
            </p>
          </div>
          <!-- Beside the answer and not under the table: left out, both lean
               the answer towards buying. -->
          <p class="note lacks">
            {#if !shown.hasUpkeep}
              {t(COPY.rbNoUpkeep, $lang)}
              <JumpTo to="rbUpkeep">{t(COPY.rbNoUpkeepAdd, $lang)}</JumpTo>.
            {/if}
            {t(COPY.rbNoSelling, $lang)}
          </p>

          <div class="steps" role="group" aria-labelledby="rbSteps">
            <p class="k" id="rbSteps">{t(COPY.rbStepsK, $lang)}</p>
            {#each shown.steps as step (step.pct)}
              <button
                type="button"
                class="chip step"
                aria-pressed={pricePct === step.pct}
                onclick={() => (pricePct = step.pct)}
              >
                <span>{moves(step.pct, $lang)}</span>
                <b>{stepAt(step.first, $lang)}</b>
              </button>
            {/each}
          </div>

          <div class="duo">
            {#snippet sums()}
              <table class="two-paths">
                <thead>
                  <tr>
                    <th scope="col">{afterYears(shown.years, $lang)}</th>
                    <th scope="col" class="num rent">{t(COPY.rbRenting, $lang)}</th>
                    <th scope="col" class="num buy">{t(COPY.rbBuying, $lang)}</th>
                  </tr>
                </thead>
                <tbody>
                  {@render pathRow(
                    COPY.rbHas,
                    euro(shown.renting.has, $lang),
                    euro(shown.buying.has, $lang),
                    "has"
                  )}
                  {@render pathRow(COPY.rbHome, "–", euro(shown.buying.home, $lang))}
                  {@render pathRow(
                    COPY.rbOwed,
                    "–",
                    shown.buying.owed ? euro(-shown.buying.owed, $lang) : euro(0, $lang)
                  )}
                  {@render pathRow(
                    COPY.rbKeeps,
                    euro(shown.renting.has, $lang),
                    euro(shown.buying.keeps, $lang)
                  )}
                  {@render pathRow(
                    COPY.rbPaid,
                    euro(shown.renting.paid, $lang),
                    euro(shown.buying.paid, $lang),
                    "paid"
                  )}
                </tbody>
              </table>
            {/snippet}
            {@render boxed(sums, afterYears(shown.years, $lang))}

            <figure class="chart">
              <p class="point" id="rbChartK">{t(COPY.rbChartK, $lang)}</p>
              <Plot n={chart.yearly.length} start={shown.years} read={readYear}>
                <div class="yaxis" aria-hidden="true">
                  {#each chart.axis.values as v (v)}
                    <span class="plot-tick" style="top:{tickAt(v, chart.axis)}%">
                      {euro(v, $lang)}
                    </span>
                  {/each}
                </div>
                <svg
                  class="pane"
                  viewBox="0 0 {W} {H}"
                  role="img"
                  aria-labelledby="rbChartK rbAnswerLine"
                >
                  {#each chart.axis.values as v (v)}
                    <line
                      class={v === 0 ? "plot-axis" : "plot-grid"}
                      x1="0"
                      x2={W}
                      y1={plotY(v, chart.axis, H)}
                      y2={plotY(v, chart.axis, H)}
                    />
                  {/each}
                  {#if chart.asked !== null}
                    <line
                      class="plot-base"
                      x1={(chart.asked / 100) * W}
                      x2={(chart.asked / 100) * W}
                      y1="0"
                      y2={H}
                    />
                  {/if}
                  {#each chart.lines as line (line.key)}
                    <path class="plot-line {line.key}" d={line.path} />
                    <circle class="plot-last {line.key}" cx={W} cy={(line.end / 100) * H} />
                  {/each}
                  {#each chart.meet as at (at.x)}
                    <circle class="meet" cx={(at.x / 100) * W} cy={(at.y / 100) * H} r="11" />
                  {/each}
                  {#each chart.yearly as _, i (i)}
                    <rect
                      class="plot-hit"
                      x={hitX(i, chart.yearly.length, W)}
                      y="0"
                      width={hitW(chart.yearly.length, W)}
                      height={H}
                    />
                  {/each}
                </svg>
                <!-- The names, on the lines and over the box, for the reason
                     `chart.css` gives: text inside it shrinks with it. -->
                <div class="names" aria-hidden="true">
                  {#each chart.lines as line (line.key)}
                    <span class="name {line.key}" class:over={line.over} style="top:{line.at}%">
                      {t(line.key === "buy" ? COPY.rbLineBuy : COPY.rbLineRent, $lang)}
                    </span>
                  {/each}
                  {#if chart.asked !== null}
                    <span class="name asked" style="left:{chart.asked}%">
                      {t(COPY.rbReadAt, $lang, { n: shown.years })}
                    </span>
                  {/if}
                  {#each chart.meet.filter((at) => at.x < 82) as at (at.x)}
                    <span
                      class="name even"
                      class:right={at.x < 30}
                      class:back={!at.up}
                      class:lift={at.x < 30 && at.y > 84}
                      style="top:{at.y}%;left:{at.x}%"
                    >
                      {t(COPY.rbLineEven, $lang)}
                    </span>
                  {/each}
                </div>
                <div class="xyears" aria-hidden="true">
                  {#each chart.ticks as tick (tick.n)}
                    <span
                      class="plot-tick"
                      style="left:{tick.at}%;transform:translateX({tick.at === 0
                        ? 0
                        : tick.at > 97
                          ? -100
                          : -50}%)"
                    >
                      {tick.n}
                    </span>
                  {/each}
                </div>
              </Plot>
              <p class="xname" aria-hidden="true">{t(COPY.rbChartX, $lang)}</p>
            </figure>
          </div>

          <div class="assumes">
            <p class="k">{t(COPY.rbPickK, $lang)}</p>
            {@render assumption({
              id: "rbPrices",
              label: COPY.rbPricesK,
              value: pricePct,
              range: priceRange,
              past: past.fall ? [...past.prices, past.fall] : past.prices,
              source: past.pricesUrl,
              set: (v) => (pricePct = v),
            })}
            {@render assumption({
              id: "rbRents",
              label: COPY.rbRentsK,
              value: rentPct,
              range: rentRange,
              past: past.rents,
              source: past.rentsUrl,
              set: (v) => (rentPct = v),
            })}
          </div>

          <div class="made">
            <p class="note">
              {#if example}
                {t(COPY.rbEgWhence, $lang, {
                  p: periodMonths(example.period, $lang),
                  own: euro(example.own, $lang),
                })}
                {#if egSoon}
                  {t(COPY.rbEgSoon, $lang, {
                    date: dateLong(egSoon.from, $lang),
                    own: euro(egSoon.eur, $lang),
                  })}
                {/if}
              {/if}
              {#if shown.loan > 0}
                {t(COPY.rbPayment, $lang, {
                  rate: pct((example?.rate ?? rate).pct, $lang),
                  term: integer(shown.term, $lang),
                  pay: euro(shown.payment, $lang),
                })}
                {#if shown.termCut}
                  {t(COPY.crdTermCut, $lang, { max: integer(shown.term, $lang) })}
                {/if}
                <JumpTo to="rbRate">{t(COPY.rbLoanEdit, $lang)}</JumpTo>
              {:else}
                {t(COPY.rbNoLoan, $lang)}
              {/if}
            </p>
            <p class="note">
              {t(COPY.rbDeal, $lang, {
                cash: euro(shown.cash, $lang),
                costs: euro(shown.costs, $lang),
              })}
            </p>
          </div>

          <details class="years">
            <summary class="disclose">
              <span class="dc-caret" aria-hidden="true">›</span>
              {t(COPY.rbTableK, $lang)}
            </summary>
            {#snippet yearly()}
              <table class="fig-table">
                <thead>
                  <tr>
                    <th scope="col">{t(COPY.rbColYear, $lang)}</th>
                    <th scope="col" class="num">{t(COPY.rbRenting, $lang)}</th>
                    <th scope="col" class="num">{t(COPY.rbBuying, $lang)}</th>
                  </tr>
                </thead>
                <tbody>
                  {#each chart.yearly as row, i (i)}
                    <tr>
                      <th scope="row">{i === 0 ? t(COPY.rbReadNow, $lang) : i}</th>
                      <td class="num">{euro(row.renterHas, $lang)}</td>
                      <td class="num">{euro(row.buyerHas, $lang)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            {/snippet}
            {@render boxed(yearly, t(COPY.rbTableK, $lang))}
          </details>
        {/if}
      </section>

      <div class="more">
        <!-- LOAN: filled before the reader gets here, so on a phone it comes
             after the answer. -->
        <div class="m-card loan">
          <h2>{t(COPY.rbLoanK, $lang)}</h2>
          <div class="two">
            <div class="field">
              <label for="rbRate">{t(COPY.rbRateK, $lang)}</label>
              <span class="unit" data-u="%">
                <input
                  id="rbRate"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  value={rateText}
                  oninput={(e) => {
                    rateText = e.currentTarget.value;
                    rateOwn = true;
                  }}
                  aria-invalid={rateNote ? "true" : undefined}
                  aria-describedby={rateNote ? "rbRate-note" : rate.own ? undefined : "rbRate-src"}
                />
              </span>
              <FieldNote
                id="rbRate-note"
                copy={rateNote}
                args={{ rate: basis.rate ? pct(basis.rate.value, $lang) : "" }}
              />
            </div>
            {@render yearsField(
              "rbTerm",
              COPY.rbTermK,
              term,
              basis.limits.maturityMaxYears,
              (v) => (term = v)
            )}
          </div>
          {#if !rate.own}
            <p class="note" id="rbRate-src">
              {#if basis.rate}
                {t(COPY.rbRateSrc, $lang, { p: periodLong(basis.rate.refPeriod, $lang) })}
                <a
                  class="go"
                  href={httpUrl(ecbPage(basis.rate.sourceUrl))}
                  rel="noopener"
                  aria-label={t(COPY.dealRateSrcK, $lang)}
                >
                  <span class="src-mark"></span>
                </a>
              {:else}
                {t(COPY.crdRateNone, $lang)}
              {/if}
            </p>
          {/if}
          {#if rateOwn && basis.rate}
            <button
              type="button"
              class="act tap put"
              onclick={() => {
                rateOwn = false;
                focusOn("rbRate");
              }}
            >
              {t(COPY.crdRateBack, $lang, { pct: pct(basis.rate.value, $lang) })}
            </button>
          {/if}
        </div>

        <!-- MORE: what the page has no figure for, so it is out of the sums
             until the reader types one, and said to be (P7). -->
        <div class="m-card finer">
          <h2>{t(COPY.rbMoreK, $lang)}</h2>
          {@render field({
            id: "rbUpkeep",
            label: COPY.rbUpkeepK,
            hint: COPY.rbUpkeepHint,
            value: upkeepText,
            set: (v) => (upkeepText = v),
          })}
          {@render field({
            id: "rbSave",
            label: COPY.rbSaveK,
            hint: COPY.rbSaveHint,
            percent: true,
            value: saveText,
            set: (v) => (saveText = v),
          })}
          {#if basis.deposit && !saveText.trim()}
            <div class="offer">
              <button
                type="button"
                class="act tap put"
                onclick={() => {
                  saveText = decimalText(basis.deposit.value, $lang);
                  focusOn("rbSave");
                }}
              >
                {t(COPY.rbSaveOffer, $lang, {
                  pct: pct(basis.deposit.value, $lang),
                  p: periodLong(basis.deposit.refPeriod, $lang),
                })}
              </button>
              <a
                class="go"
                href={httpUrl(ecbPage(basis.deposit.sourceUrl))}
                rel="noopener"
                aria-label={t(COPY.rbSaveSrcK, $lang)}
              >
                <span class="src-mark"></span>
              </a>
            </div>
          {/if}
          {@render field({
            id: "rbBroker",
            label: COPY.rbBrokerK,
            hint: COPY.rbBrokerHint,
            percent: true,
            unread: COPY.commissionUnread,
            value: brokerText,
            set: (v) => (brokerText = v),
          })}
          <PrivacyLine />
        </div>
      </div>
    </div>

    {#if !shown.missing.length}
      <section class="desk" aria-labelledby="rbFlipHead">
        <div class="say">
          <h2 id="rbFlipHead">{t(COPY.rbFlipHead, $lang)}</h2>
          <p>
            {shown.years === 1
              ? t(COPY.rbFlipSayOne, $lang)
              : t(COPY.rbFlipSay, $lang, { n: shown.years })}
          </p>
        </div>
        <div class="show">
          {#snippet flips()}
            <table class="fig-table">
              <thead>
                <tr>
                  <th scope="col">{t(COPY.rbColWhat, $lang)}</th>
                  <th scope="col" class="num">{t(COPY.rbColNow, $lang)}</th>
                  <th scope="col" class="num">{t(COPY.rbColEven, $lang)}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t(COPY.rbRentK, $lang)}</th>
                  <td class="num">
                    {euro(asked.rent !== null && !example ? asked.rent : example?.rent, $lang)}
                  </td>
                  <td class="num">
                    <b>
                      {shown.level.rent === null
                        ? t(COPY.rbNone, $lang)
                        : euro(shown.level.rent, $lang)}
                    </b>
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t(COPY.rbPricesK, $lang)}, {t(COPY.rbAYear, $lang)}</th>
                  <td class="num">
                    {stays(shown.pricePct)
                      ? t(COPY.rbSame, $lang)
                      : percentSigned(shown.pricePct, digitsOf(shown.pricePct), $lang)}
                  </td>
                  <td class="num">
                    <b>
                      {shown.level.pricePct === null
                        ? t(COPY.rbNone, $lang)
                        : percentSigned(shown.level.pricePct, 1, $lang)}
                    </b>
                  </td>
                </tr>
                <tr>
                  <th scope="row">{t(COPY.rbUpkeepK, $lang)}</th>
                  <td class="num">
                    {shown.hasUpkeep ? euro(asked.upkeep, $lang) : t(COPY.rbNotCounted, $lang)}
                  </td>
                  <td class="num">
                    <b>
                      {shown.level.upkeep === null
                        ? t(COPY.rbNone, $lang)
                        : euro(shown.level.upkeep, $lang)}
                    </b>
                  </td>
                </tr>
              </tbody>
            </table>
          {/snippet}
          {@render boxed(flips, tableOf(COPY.rbFlipHead))}
        </div>
      </section>

      <details class="fold" id="why">
        <summary>
          <span class="dc-caret" aria-hidden="true">›</span>
          <h2>{t(COPY.rbWhyHead, $lang)}</h2>
        </summary>
        <p>
          <span class="l-bg">
            С плюс е това, което печелиш от покупката, а с минус това, което губиш от нея.
          </span>
          <span class="l-en">Plus is what buying gains you, minus is what it costs you.</span>
        </p>
        {#snippet why()}
          <table class="fig-table">
            <tbody>
              {#each shown.lines as line (line.key)}
                <tr>
                  <th scope="row">{t(WHY[line.key], $lang)}</th>
                  <td class="num">{signedEuro(line.eur, $lang)}</td>
                </tr>
              {/each}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{t(WHY_SUM[shown.ahead], $lang)}</th>
                <td class="num"><b>{euro(Math.abs(shown.gap), $lang)}</b></td>
              </tr>
            </tfoot>
          </table>
        {/snippet}
        {@render boxed(why, tableOf(COPY.rbWhyHead))}
      </details>
    {/if}
  {/if}

  <!-- Closed, since the last 5, 10 and 15 years already stand under each
       slider as something to press. -->
  {#if past.prices.length}
    <details class="fold" id="past">
      <summary>
        <span class="dc-caret" aria-hidden="true">›</span>
        <h2>{t(COPY.rbPastHead, $lang)}</h2>
      </summary>
      <div class="desk">
        <div class="say">
          <p>
            <span class="l-bg">
              С толкова се променяха средно на година. Това вече се е случило и не казва какво
              предстои.
            </span>
            <span class="l-en">
              This is how much they changed a year, on average. It has already happened and does not
              tell you what comes next.
            </span>
          </p>
        </div>
        <div class="show">
          {#snippet history()}
            <table class="fig-table past">
              <thead>
                <tr>
                  <th scope="col">
                    <span class="l-bg">За колко време</span>
                    <span class="l-en">Over how long</span>
                  </th>
                  <th scope="col" class="num">
                    <span class="l-bg">Жилища</span>
                    <span class="l-en">Homes</span>
                  </th>
                  {#if past.rents.length}
                    <th scope="col" class="num">
                      <span class="l-bg">Наеми</span>
                      <span class="l-en">Rents</span>
                    </th>
                  {/if}
                </tr>
              </thead>
              <tbody>
                {#each past.prices as row, i (row.years)}
                  {@const rents = past.rents[i]?.years === row.years ? past.rents[i] : null}
                  <tr>
                    <th scope="row">
                      <span class="l-bg">последните {row.years} години</span>
                      <span class="l-en">the last {row.years} years</span>
                    </th>
                    <td class="num">
                      <b>{percentSigned(row.pct, 0, $lang)}</b>
                      <small>{span(row)}</small>
                    </td>
                    {#if past.rents.length}
                      <td class="num">
                        {#if rents}
                          <b>{percentSigned(rents.pct, 0, $lang)}</b>
                          <small>{span(rents)}</small>
                        {:else}
                          –
                        {/if}
                      </td>
                    {/if}
                  </tr>
                {/each}
              </tbody>
            </table>
          {/snippet}
          {@render boxed(history, tableOf(COPY.rbPastHead))}
          {#if past.fall}
            <p class="fell">
              <span class="l-bg">
                Най-големият спад: от {periodMonths(past.fall.from, "bg")} до {periodMonths(
                  past.fall.to,
                  "bg"
                )} цените паднаха {by(Math.abs(past.fall.totalPct), 0, "bg")}, средно {by(
                  Math.abs(past.fall.pct),
                  0,
                  "bg"
                )} на година.
              </span>
              <span class="l-en">
                The deepest fall in prices: {number(Math.abs(past.fall.totalPct), 0, "en")}% from
                {periodMonths(past.fall.from, "en")} to {periodMonths(past.fall.to, "en")}, on
                average
                {number(Math.abs(past.fall.pct), 0, "en")}% a year.
              </span>
            </p>
          {/if}
        </div>
        <div class="more-say more">
          <p class="note">
            <span class="l-bg">
              Наша сметка по данни на Евростат и НСИ: <a
                href={httpUrl(past.pricesUrl)}
                rel="noopener"
              >
                цените на жилищата
              </a>
              сравняваме за едно и също тримесечие на двете години{#if past.rents.length}, а
                <a href={httpUrl(past.rentsUrl)} rel="noopener">наемите</a> за един и същ месец. Наемите
                са тези, които хората плащат, а не тези в обявите{/if}.
            </span>
            <span class="l-en">
              Our calculation from Eurostat and NSI data: <a
                href={httpUrl(past.pricesUrl)}
                rel="noopener"
              >
                home prices
              </a>
              are compared for the same quarter of the two years{#if past.rents.length}, and
                <a href={httpUrl(past.rentsUrl)} rel="noopener">rents</a> for the same month. The rents
                are the ones people pay, not the ones in adverts{/if}.
            </span>
          </p>
        </div>
      </div>
    </details>
  {/if}

  <section id="counted" class="desk" aria-labelledby="countedHead">
    <div class="say">
      <h2 id="countedHead">
        <span class="l-bg">Какво е в сметката и какво не е</span>
        <span class="l-en">What is counted and what is not</span>
      </h2>
    </div>
    <div class="show">
      <ul class="plain">
        <li>
          <span class="l-bg">
            Смятаме, че и в двата случая отделяш една и съща сума на месец. Който плаща по-малко,
            слага разликата настрана.
          </span>
          <span class="l-en">
            We assume you put in the same amount each month either way. Whoever pays less sets the
            difference aside.
          </span>
        </li>
        <li>
          <span class="l-bg">
            Който е под наем, пази парите, които при покупка отиват в деня на сделката.
          </span>
          <span class="l-en">
            A renter keeps the money they would otherwise pay on the day of the deal.
          </span>
        </li>
        <li>
          <span class="l-bg">
            Лихвата по кредита остава една и съща до края. Наемът се променя веднъж в годината.
          </span>
          <span class="l-en">
            The rate on the loan stays the same to the end. The rent changes once a year.
          </span>
        </li>
        <li>
          <span class="l-bg">
            Местният данък при покупката е по най-високия процент, колкото е и в София.
            <a href={langHref("/sdelka/", "bg")}>Таксите при покупка ред по ред</a>.
          </span>
          <span class="l-en">
            The local tax on the purchase is at the highest rate, which is also Sofia's.
            <a href={langHref("/sdelka/", "en")}>The purchase costs line by line</a>.
          </span>
        </li>
        <li>
          <span class="l-bg">
            <b>Не са в сметката:</b> таксите на банката, застраховката по кредита, данъкът върху лихвите,
            обзавеждането, преместването и депозитът за хазяина.
          </span>
          <span class="l-en">
            <b>Not counted:</b> the bank's own fees, the loan's insurance, the tax on interest, furnishing,
            moving and the landlord's deposit.
          </span>
        </li>
      </ul>
      <details>
        <summary class="disclose">
          <span class="dc-caret" aria-hidden="true">›</span>
          <span class="l-bg">Как е сметнато</span>
          <span class="l-en">How it is worked out</span>
        </summary>
        <div class="how-said">
          <p>
            <span class="l-bg">
              <b>С наем имаш</b> парите, които при покупка отиват в деня на сделката. Към тях се добавя
              разликата от всеки месец, в който наемът е по-малък от вноската и разходите на собственика,
              взети заедно, и лихвата по тези пари, ако си избереш такава.
            </span>
            <span class="l-en">
              <b>If you rent, you have</b> the money you would otherwise have paid on the day of the deal.
              Added to it is the difference from every month in which the rent is lower than the loan
              payment and the owner's costs together, and the interest on that money if you choose a rate.
            </span>
          </p>
          <p>
            <span class="l-bg">
              <b>С покупка имаш</b> толкова, колкото струва жилището тогава, минус това, което още дължиш.
              Към това се добавя разликата от всеки месец, в който наемът е по-голям от вноската и разходите
              на собственика, взети заедно.
            </span>
            <span class="l-en">
              <b>If you buy, you have</b> what the home is worth at that time, less what you still owe.
              Added to it is the difference from every month in which the rent is higher than the loan
              payment and the owner's costs together.
            </span>
          </p>
          <p>
            <span class="l-bg">
              <b>Наравно</b> излизат в първата година, в края на която с покупка имаш поне колкото с
              наем. Търсим я до {YEARS_MAX} години напред.
            </span>
            <span class="l-en">
              <b>They come out even</b> in the first year at the end of which buying leaves you with
              at least as much as renting. We look for it up to {YEARS_MAX} years ahead.
            </span>
          </p>
          <p>
            <span class="l-bg">
              Вноската е сметната както в
              <a href={langHref("/credit/", "bg")}>кредитния калкулатор</a>.
            </span>
            <span class="l-en">
              The payment is worked out as in the
              <a href={langHref("/credit/", "en")}>loan calculator</a>.
            </span>
          </p>
        </div>
      </details>
    </div>
  </section>

  <NextQuestions from="rentbuy" />
</main>

<SiteFooter page="rentbuy" />

<style>
  p {
    max-width: var(--measure);
    margin: 0 0 12px;
  }
  main > section,
  .fold {
    margin-top: 40px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  main > section h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    letter-spacing: -0.012em;
    margin: 0 0 10px;
    color: var(--ink);
  }

  /* ---- the tool ---------------------------------------------------------- */
  .ask-grid,
  .more > .m-card {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* The boxes that only refine the answer: the loan, filled in advance, then what
     the page has no figure for. */
  .more {
    display: grid;
    gap: 14px;
    min-width: 0;
  }
  /* The card's own width decides whether the sums and the picture stand side
     by side: at 1024px it is narrower than on a tablet held upright. */
  .answer {
    min-width: 0;
    container-type: inline-size;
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
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* Two boxes abreast while both labels fit, on the desk's narrow card and on
     a phone alike; one under the other once the text is raised. */
  .two {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 12px;
    margin-bottom: 14px;
  }
  /* The note under one box takes its own column and not the other's place. */
  .two:has([aria-invalid="true"]) {
    align-items: flex-start;
  }
  .two:last-child,
  .offer:last-child {
    margin-bottom: 0;
  }
  .two > :global(.field) {
    flex: 1 1 7rem;
    min-width: 0;
  }
  /* Its labels are longer: abreast on a phone, one to a row in a desk's card. */
  .ask .two > :global(.field) {
    flex-basis: 8.5rem;
  }
  .finer > :global(.field) {
    margin-bottom: 14px;
  }
  .go {
    color: inherit;
    text-decoration: none;
    padding-inline: 4px;
  }
  /* Alone beside its button it is a target of its own, so it is a thumb wide. */
  .offer .go {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
  }
  .offer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    /* Any closer, a button standing first in it takes taps meant for the box. */
    margin: 0 0 14px;
  }
  .offer .put {
    flex: 0 1 auto;
    max-width: calc(100% - 52px);
  }
  .offer .note {
    flex: 1 1 100%;
  }
  .loan > .note {
    margin: 0;
  }
  .loan > .put {
    margin-top: 10px;
  }

  /* ---- the answer -------------------------------------------------------- */
  .need {
    max-width: none;
    margin: 0 0 8px;
    font-weight: 600;
  }
  .empty {
    margin: 0;
    font-size: var(--fs-meta);
  }
  /* Hung from the rule every answer hangs from; here it is a sentence. */
  .verdict {
    margin-bottom: 4px;
    border-top: 2px solid var(--ink);
    padding-top: 10px;
  }
  .lacks {
    max-width: none;
    margin: 0;
  }
  .head {
    max-width: 46rem;
    margin: 0 0 4px;
    font-family: var(--serif);
    font-size: var(--fs-h2);
    /* The face every title has; the figure is told apart by ink. */
    font-weight: 700;
    line-height: 1.25;
    letter-spacing: -0.012em;
    text-wrap: balance;
    color: var(--ink-2);
  }
  .head strong {
    color: var(--ink);
  }
  .then {
    max-width: none;
    margin: 0;
    color: var(--ink-2);
  }
  .k {
    max-width: none;
    margin: 0;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
  }

  /* The same household at four prices, each a button. */
  .steps {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin: 16px 0 20px;
  }
  .steps > .k {
    grid-column: 1 / -1;
  }
  .step {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 8px 10px;
    text-align: left;
    line-height: 1.35;
    color: var(--ink-2);
  }
  .step b {
    font-size: var(--fs-strong);
    color: var(--ink);
  }

  /* The two sums and their picture. */
  .duo {
    display: grid;
    grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
    gap: 28px;
    align-items: start;
  }
  .duo > :global(.scroll) {
    margin-top: 0;
  }
  .two-paths {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-meta);
    font-variant-numeric: tabular-nums;
  }
  .two-paths th,
  .two-paths td {
    padding: 6px 0 6px 10px;
    border-bottom: 1px solid var(--line-2);
    text-align: right;
    vertical-align: baseline;
    font-weight: 400;
    color: var(--ink-2);
  }
  .two-paths td {
    white-space: nowrap;
  }
  .two-paths th:first-child {
    padding-left: 0;
    text-align: left;
  }
  .two-paths thead th {
    font-weight: 600;
    color: var(--ink);
    border-bottom: 1px solid var(--line);
  }
  /* The key: each head carries the stroke its line is drawn with. */
  .two-paths thead .rent::before,
  .two-paths thead .buy::before {
    content: "";
    display: block;
    width: 28px;
    height: 0;
    margin: 0 0 6px auto;
    border-top: 3px solid var(--ink);
  }
  .two-paths thead .rent::before {
    height: 3px;
    border: 0;
    background: repeating-linear-gradient(90deg, var(--series-2) 0 5px, transparent 5px 8px);
  }
  .two-paths .has td {
    padding-left: 18px;
    font-size: var(--fs-h2);
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--ink);
  }
  .two-paths .has th {
    font-weight: 600;
    color: var(--ink);
  }
  .two-paths .paid th,
  .two-paths .paid td {
    border-bottom: 0;
    border-top: 1px solid var(--line);
  }

  .chart {
    margin: 0;
  }
  .point {
    margin: 0 0 8px;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink);
  }
  .chart .pane {
    grid-row: 1;
  }
  /* The box is drawn at under half its declared width beside the table, and a
     stroke that shrank with it was a hairline. */
  .plot-line,
  .meet {
    vector-effect: non-scaling-stroke;
  }
  /* Neither line in a colour that judges: green is "good" on this site and red
     "costs you", and the page takes no side. The dash and the name tell them
     apart where the hue does not. */
  .plot-line {
    stroke-width: 2.5;
  }
  :global(:is(.plot-line, .plot-last, .dot, .stroke).buy) {
    --mark: var(--ink);
  }
  :global(:is(.plot-line, .plot-last, .dot, .stroke).rent) {
    --mark: var(--series-2);
    --dash: 6 4;
    --painted: repeating-linear-gradient(90deg, var(--mark) 0 5px, transparent 5px 8px);
  }
  .meet {
    fill: var(--surface);
    stroke: var(--ink);
    stroke-width: 2.5;
  }
  .xname {
    max-width: none;
    margin: 2px 0 0;
    font-size: var(--fs-fine);
    text-align: right;
    color: var(--muted);
  }
  .names {
    grid-area: 1 / 2;
    position: relative;
    pointer-events: none;
  }
  .name {
    position: absolute;
    right: 0;
    transform: translateY(8px);
    font-size: var(--fs-small);
    font-weight: 600;
    line-height: 1.2;
    color: var(--ink);
    white-space: nowrap;
    /* The line may pass behind its own name. */
    text-shadow:
      0 0 3px var(--surface),
      0 0 3px var(--surface),
      0 0 3px var(--surface);
  }
  .name.over {
    transform: translateY(calc(-100% - 8px));
  }
  .name.rent {
    color: var(--series-2);
  }
  .name.even {
    right: auto;
    transform: translate(calc(-100% - 6px), calc(-100% - 6px));
  }
  .name.even.back {
    transform: translate(calc(-100% - 6px), 8px);
  }
  .name.even.right {
    transform: translate(8px, 8px);
  }
  /* Down on the axis there is only its own row of years to land on. */
  .name.even.lift {
    transform: translate(-8px, calc(-100% - 26px));
  }
  .name.asked {
    right: auto;
    bottom: 4px;
    transform: translateX(calc(-100% - 5px));
    font-weight: 400;
    color: var(--muted);
  }

  /* ---- the assumption ---------------------------------------------------- */
  .made {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 28px;
    margin-top: 18px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  .made p {
    max-width: none;
  }
  .years {
    margin-top: 14px;
  }
  .years .fig-table {
    max-width: 34rem;
  }
  .assumes {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 28px;
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  .assumes > .k {
    grid-column: 1 / -1;
  }
  .assume {
    min-width: 0;
  }
  .said {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 12px;
    max-width: none;
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .said output {
    margin-left: auto;
    font-weight: 600;
    color: var(--ink);
  }
  .assume input[type="range"] {
    display: block;
    width: 100%;
    height: 28px;
    margin: 0;
    appearance: none;
    -webkit-appearance: none;
    background:
      linear-gradient(var(--muted) 0 0) calc(11px + (100% - 22px) * var(--pos, 0)) 50% / 2px 14px
        no-repeat,
      transparent;
    cursor: pointer;
  }
  .assume input[type="range"]::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: var(--control-line);
  }
  .assume input[type="range"]::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: var(--control-line);
  }
  .assume input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    box-sizing: border-box;
    width: 22px;
    height: 22px;
    margin-top: -9px;
    border-radius: 50%;
    background: var(--surface);
    border: 3px solid var(--ink);
  }
  .assume input[type="range"]::-moz-range-thumb {
    box-sizing: border-box;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--surface);
    border: 3px solid var(--ink);
  }
  .ends {
    position: relative;
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: 22px;
    margin: 0 0 8px;
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  /* Under the slider's own zero: the thumb is 22px, so its middle runs from
     11px inside one end to 11px inside the other. */
  .ends .chip {
    position: absolute;
    left: calc(11px + (100% - 22px) * var(--pos));
    transform: translateX(-50%);
    min-height: 24px;
    padding: 0 8px;
    font-size: var(--fs-fine);
  }
  .was {
    max-width: none;
    margin: 0 0 6px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chips .chip {
    display: flex;
    flex-direction: column;
    flex: 1 1 calc(50% - 3px);
    gap: 1px;
    align-items: center;
    padding: 5px 2px;
    line-height: 1.35;
    white-space: nowrap;
  }
  .chips span {
    font-size: var(--fs-fine);
    font-weight: 400;
    color: var(--muted);
  }

  /* ---- under the tool ---------------------------------------------------- */
  .fig-table small {
    display: block;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .fig-table tfoot th,
  .fig-table tfoot td {
    border-top: 1px solid var(--line);
    border-bottom: 0;
    color: var(--ink);
    font-weight: 600;
  }
  .fold > .scroll {
    max-width: 40rem;
  }
  .past b {
    font-size: var(--fs-strong);
    color: var(--ink);
  }
  .past {
    max-width: 40rem;
  }
  .fell {
    margin: 14px 0 12px;
  }
  .note {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .plain {
    max-width: var(--measure);
    margin: 0 0 16px;
    padding: 0;
    list-style: none;
  }
  .plain li {
    padding: 8px 0;
    border-bottom: 1px solid var(--rule);
  }
  .how-said {
    margin-top: 12px;
  }

  @container (max-width: 40rem) {
    .duo,
    .made {
      grid-template-columns: minmax(0, 1fr);
    }
    .assumes {
      grid-template-columns: minmax(0, 1fr);
      row-gap: 22px;
    }
  }
  /* Doubled text on a phone: the ring says it, and its name would sit on the
     line's. */
  @container (max-width: 13rem) {
    .name.even {
      display: none;
    }
  }
  @media (max-width: 560px) {
    .steps {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .step b {
      font-size: var(--fs-lead);
    }
    .head {
      font-size: var(--fs-h3);
    }
    .two-paths .has td {
      padding-left: 12px;
      font-size: var(--fs-h3);
    }
  }
  @media (max-width: 359.98px) {
    .two-paths {
      font-size: var(--fs-small);
    }
    .two-paths .has td {
      padding-left: 8px;
      font-size: var(--fs-strong);
    }
  }
  @media (pointer: coarse) {
    .assume input[type="range"] {
      height: 44px;
    }
    .ends {
      min-height: 44px;
    }
  }
</style>
