<script>
  /**
   * `/obezshteteniya/`: how much comes when somebody cannot work, from whom and
   * for how long, against the pay they take home now.
   *
   * THE CALCULATOR IS THE PAGE, as on `/sdelka/`: what happened, the pay, the
   * answer with its days drawn as a strip, one condition and one assumption.
   * The law behind it folds under «Как е сметнато» with its links.
   *
   * Nothing is filled in for the reader. Until they type a pay the answer is
   * worked on a round one and says so (`docs/principles.md` P7), which is also
   * what the build serves. What they type stays in this component, except the
   * pay: of a reader who ticks the box under it (`stores.js#keepPay`), and
   * across a language switch.
   *
   * Which law and which months feed a sum is `view/benefits.js`; the arithmetic
   * is `lib/benefits.js`; the words are here and in COPY.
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
  import FieldNote from "./components/FieldNote.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import RememberInputs from "./components/RememberInputs.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { typing } from "./lib/typing.js";
  import { convertPay } from "./lib/view/payroll.js";
  import {
    CASES,
    EXAMPLE_DAYS,
    EXAMPLE_PAY,
    SICK_DAYS_MAX,
    benefitsLag,
    benefitsPay,
    benefitsRules,
    caseDay,
    maternityPanel,
    provisionText,
    serviceBands,
    sickPanel,
    unemploymentPanel,
  } from "./lib/view/benefits.js";
  import {
    amountText,
    dateLong,
    euro,
    httpUrl,
    integer,
    number,
    parseAmount,
    periodLong,
    unreadable,
    yearText,
  } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  let notice = $state(null);
  // The build has no reader and so no day: it prints the law as published.
  const today = prerender ? "" : sofiaDay(Date.now());

  onMount(async () => {
    if (!payloads) data = await loadAll("benefits");
    notice = dataNotice({ age: dataAge(data, payloadsFor("benefits")), ready: true });
  });

  let kind = $state("sick");
  let basis = $state("net");
  let typed = $state("");
  let days = $state(EXAMPLE_DAYS);
  let start = $state("next");
  let ended = $state("not-mine");
  let repeat = $state(false);
  let band = $state("");

  const amount = $derived(parseAmount(typed));
  const example = $derived(!(amount > 0));
  const pay = $derived(example ? EXAMPLE_PAY : { basis, amounts: [amount] });
  const payNote = $derived(
    unreadable(typed, parseAmount) ? COPY.fieldNotNumber : amount === 0 ? COPY.fieldPayZero : null
  );
  const daysFit = $derived(Number.isInteger(days) && days >= 1 && days <= SICK_DAYS_MAX);

  const now = $derived({
    benefits: data.benefits ?? null,
    payroll: data.payroll ?? null,
    today,
    start,
    pay,
  });
  const paid = $derived(benefitsPay(now));
  const law = $derived(benefitsRules(now));
  const at = $derived(caseDay(now));
  const lag = $derived(benefitsLag(now.benefits, today));
  const bands = $derived(serviceBands(now));
  const sick = $derived(
    kind === "sick" ? sickPanel({ ...now, daysOff: daysFit ? days : NaN }) : null
  );
  const mother = $derived(kind === "maternity" ? maternityPanel(now) : null);
  const out = $derived(
    kind === "unemployment"
      ? unemploymentPanel({
          ...now,
          ownWill: ended === "mine",
          repeat,
          band: band === "" ? null : Number(band),
        })
      : null
  );

  /** The same person if they leave of their own will: said under the sum that
      assumes they did not, for as long as nobody has said which it is. */
  const resigned = $derived(
    out && !out.reduced ? unemploymentPanel({ ...now, ownWill: true, repeat, band: null }) : null
  );

  /** The switch converts in place, so the answer beside it does not move. */
  function setBasis(to) {
    if (to === basis) return;
    if (!example && paid) typed = amountText(to === "net" ? paid.net : paid.gross, $lang);
    basis = to;
  }

  /** The pay this device was asked to keep, on the side it was typed on. */
  function recall(kept) {
    if (!kept) return;
    basis = kept.basis;
    typed = amountText(kept.amounts[0], $lang);
  }
  // Which benefit and how many days off sick say something about their health,
  // so a language switch hands over the pay and they set those again.
  const carried = prerender
    ? null
    : takeCarriedFor("benefits", {
        basis: (x) => x === "net" || x === "gross",
        typed: (x) => typeof x === "string" && x.length <= 40,
      });
  if (carried) ({ basis, typed } = carried);
  else if (!prerender) recall(keptPay());
  $effect(() => offerToLanguageSwitch(() => (typed.trim() ? { basis, typed } : null), "benefits"));
  $effect(() => whenInputsChange((saved) => recall(keptPay(saved))));
  const keep = () => keepPay({ basis, amount }, (pay) => convertPay(pay, data.payroll ?? null));

  const step = (by) => (days = Math.min(SICK_DAYS_MAX, Math.max(1, (daysFit ? days : 5) + by)));

  const cents = (x, l = $lang) => euro(x, l, 2);
  const whole = (x, l = $lang) => euro(x, l);
  const say = (copy, args = {}) => t(copy, $lang, args);

  const WHEN_COPY = {
    sick: COPY.benWhenSick,
    maternity: COPY.benWhenMaternity,
    unemployment: COPY.benWhenOut,
  };
  const CASE_COPY = {
    sick: COPY.benCaseSick,
    maternity: COPY.benCaseMaternity,
    unemployment: COPY.benCaseUnemployment,
  };
  const START_COPY = {
    sick: COPY.benStartSick,
    maternity: COPY.benStartMaternity,
    unemployment: COPY.benStartOut,
  };
  const AGAINST_COPY = { same: COPY.benSame, less: COPY.benLess, more: COPY.benMore };
  const against = (panel) =>
    say(AGAINST_COPY[panel.direction], { gap: whole(panel.gap), net: whole(panel.net) });

  function bandText(b) {
    if (b.from === null) return say(COPY.benYearsTo, { to: b.to });
    if (b.to === null) return say(COPY.benYearsOver, { from: b.from });
    return say(COPY.benYearsBetween, { from: b.from, to: b.to });
  }

  /** The working days of a sick note, a week to a row of five. */
  const weeks = $derived.by(() => {
    if (!sick) return [];
    const all = Array.from({ length: sick.employerDays + sick.noiDays }, (_, i) =>
      i < sick.employerDays ? "boss" : "noi"
    );
    return Array.from({ length: Math.ceil(all.length / 5) }, (_, w) => all.slice(5 * w, 5 * w + 5));
  });
  /** Whether the case asks anything besides the pay. */
  const asksMore = $derived(!prerender && (kind !== "maternity" || at.ahead !== null));
  const assumed = $derived(
    law &&
      say(COPY.benAssume, {
        start: say(START_COPY[kind], { month: periodLong(law.month, $lang) }),
        n: law[kind].average_months,
      })
  );
</script>

<svelte:head>
  <title>{t(COPY.benTitle, $lang)}</title>
</svelte:head>

{#snippet both(bg, en)}
  <span class="l-bg">{bg}</span>
  <span class="l-en">{en}</span>
{/snippet}

{#snippet copy(c, args = {})}
  {@render both(t(c, "bg", args), t(c, "en", args))}
{/snippet}

<!-- One sum: how big, and in words who pays it and for which days. -->
{#snippet figure(sum, label, about = false, key = null)}
  <div class="figure">
    <strong>
      {#if about}<small>{say(COPY.benAbout)}</small>{/if}
      {sum}
    </strong>
    <span class="k">
      {#if key}<i class="swatch {key}" aria-hidden="true"></i>{/if}{label}
    </span>
  </div>
{/snippet}

<!-- What the sum was worked on, last under every one of them. -->
{#snippet whence()}
  <p class="note">{assumed}</p>
  {#if lag}
    <p class="note lag">
      {say(COPY.benLag, { year: yearText(lag.year), now: yearText(lag.now) })}
    </p>
  {/if}
{/snippet}

<!-- On a phone the question a sum turns on is a screen under it, so the sum is
     the way there. Beside it on a desk, it needs none (`.finer`). -->
{#snippet finer(id, words)}
  {#if !prerender}
    <p class="finer"><JumpTo to={id}>{say(words)}</JumpTo></p>
  {/if}
{/snippet}

{#snippet cite(source, l)}
  {@const href = httpUrl(source.source_url)}
  {#if href}
    <a class="cite" {href} target="_blank" rel="noopener noreferrer">
      {provisionText(source.provision, l)} ↗
    </a>
  {:else}
    <span class="cite">{provisionText(source.provision, l)}</span>
  {/if}
{/snippet}

{#snippet cited(sources)}
  <ul class="cites">
    {#each sources as source (source.provision)}
      <li>
        <span class="l-bg">{@render cite(source, "bg")}</span>
        <span class="l-en">{@render cite(source, "en")}</span>
      </li>
    {/each}
  </ul>
{/snippet}

<SiteHeader page="/obezshteteniya/" tagline={COPY.benTagline} />

<main id="main" class="benefits wrap">
  <h1>
    {@render both(
      "Болнични, майчинство и безработица",
      "Sick pay, maternity and unemployment benefit"
    )}
  </h1>
  <p class="lede">
    {@render both("Колко пари идват, от кого и докога.", "How much, from whom and for how long.")}
  </p>

  <DataLate {notice} inset />

  <div class="ben-grid">
    <div class="left">
      <section class="m-card ask" aria-label={t(COPY.benCaseK, $lang)} use:typing>
        {#if prerender}
          <!-- The controls' place, held by the build at their height: an answer
             to somebody has nobody to be about yet. -->
          <div class="wait" aria-hidden="true">
            <span class="shape seg-shape"></span>
            <span class="shape label"></span>
            <span class="shape box"></span>
            <span class="shape label"></span>
            <span class="shape box"></span>
          </div>
          <noscript>
            <p class="nojs">
              {@render both(
                "Сметката за твоята заплата става в браузъра ти и иска JavaScript. Примерът и правилата се четат и без него.",
                "The sum for your own pay is done in your browser and needs JavaScript. The example and the rules read without it."
              )}
            </p>
          </noscript>
        {:else}
          <div class="seg cases" role="group" aria-label={t(COPY.benCaseK, $lang)}>
            {#each CASES as id (id)}
              <button
                type="button"
                class="segbtn"
                aria-pressed={kind === id}
                onclick={() => (kind = id)}
              >
                {@render copy(CASE_COPY[id])}
              </button>
            {/each}
          </div>

          <div class="field">
            <div class="over">
              <label for="benPay">{@render copy(COPY.benPayK)}</label>
              <div class="seg" role="group" aria-label={t(COPY.basisGroup, $lang)}>
                <button
                  type="button"
                  class="segbtn"
                  aria-pressed={basis === "net"}
                  onclick={() => setBasis("net")}
                >
                  {@render copy(COPY.benPayNet)}
                </button>
                <button
                  type="button"
                  class="segbtn"
                  aria-pressed={basis === "gross"}
                  onclick={() => setBasis("gross")}
                >
                  {@render copy(COPY.benPayGross)}
                </button>
              </div>
            </div>
            <span class="unit first" data-u="€">
              <input
                id="benPay"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                value={typed}
                oninput={(e) => {
                  typed = e.currentTarget.value;
                  keep();
                }}
                aria-invalid={payNote ? "true" : undefined}
                aria-describedby={payNote ? "benPay-note" : undefined}
              />
            </span>
            <FieldNote id="benPay-note" copy={payNote} />
          </div>
        {/if}
      </section>

      {#if !prerender && (typed || $rememberInputs)}
        <div class="m-card kept"><RememberInputs onkeep={keep} /></div>
      {/if}

      <section class="m-card more" class:bare={!asksMore}>
        {#if !prerender}
          {#if kind === "sick"}
            <div class="field">
              <label for="benDays">
                {@render copy(COPY.benDaysK)}
                <span class="hint">
                  {@render both("без събота, неделя и празници", "no weekends, no holidays")}
                </span>
              </label>
              <div class="stepper">
                <button
                  type="button"
                  aria-label={t(COPY.benDaysLess, $lang)}
                  disabled={days <= 1}
                  onclick={() => step(-1)}
                >
                  −
                </button>
                <input
                  id="benDays"
                  type="number"
                  min="1"
                  max={SICK_DAYS_MAX}
                  step="1"
                  inputmode="numeric"
                  autocomplete="off"
                  bind:value={days}
                  aria-invalid={daysFit ? undefined : "true"}
                  aria-describedby={daysFit ? undefined : "benDays-note"}
                />
                <button
                  type="button"
                  aria-label={t(COPY.benDaysMore, $lang)}
                  disabled={days >= SICK_DAYS_MAX}
                  onclick={() => step(1)}
                >
                  +
                </button>
              </div>
              <FieldNote
                id="benDays-note"
                copy={daysFit ? null : COPY.benDaysNote}
                args={{ n: SICK_DAYS_MAX }}
              />
            </div>
          {:else if kind === "unemployment"}
            <fieldset class="field">
              <legend>{@render both("Защо свърши договорът", "Why the contract ended")}</legend>
              <label class="pick tap">
                <input id="benEnd" type="radio" name="benEnd" value="not-mine" bind:group={ended} />
                <span>
                  {@render both(
                    "Съкратиха ме, договорът изтече или друга причина",
                    "I was laid off, the contract ran out, or another reason"
                  )}
                </span>
              </label>
              <label class="pick tap">
                <input type="radio" name="benEnd" value="mine" bind:group={ended} />
                <span>
                  {@render both(
                    "Аз напуснах, разделихме се по взаимно съгласие или срещу обезщетение, или ме уволниха дисциплинарно",
                    "I resigned, we agreed to end it, I was paid to leave, or I was dismissed for misconduct"
                  )}
                </span>
              </label>
            </fieldset>
            <!-- Each is asked only while its answer still changes the sum. -->
            {#if ended === "not-mine"}
              <label class="pick tap alone">
                <input type="checkbox" bind:checked={repeat} />
                <span>
                  {@render both(
                    "Взимах такова обезщетение и през последните 3 години",
                    "I got this benefit in the last 3 years too"
                  )}
                </span>
              </label>
              {#if !repeat}
                <div class="field">
                  <label for="benYears">
                    {@render both("Осигурителен стаж", "Years insured")}
                    <span class="hint">{@render both("от 2002 г. насам", "since 2002")}</span>
                  </label>
                  <select id="benYears" bind:value={band}>
                    <option value="">{t(COPY.benYearsPick, $lang)}</option>
                    {#each bands as b (b.index)}
                      <option value={String(b.index)}>{bandText(b)}</option>
                    {/each}
                  </select>
                </div>
              {/if}
            {/if}
          {/if}

          <!-- For the two weeks a printed law waits for its first day: a case
             that begins before it is paid under this one. -->
          {#if at.ahead}
            <div class="field when">
              <span class="q" id="benWhen">{@render copy(WHEN_COPY[kind])}</span>
              <div class="seg" role="group" aria-labelledby="benWhen">
                {#each [["now", at.today], ["next", at.shown]] as [id, day] (id)}
                  <button
                    type="button"
                    class="segbtn"
                    aria-pressed={start === id}
                    onclick={() => (start = id)}
                  >
                    {periodLong(day.slice(0, 7), $lang)}
                  </button>
                {/each}
              </div>
            </div>
          {/if}
        {/if}
        <PrivacyLine />
      </section>
    </div>

    <div class="tell">
      {#if paid}
        <section class="m-card answer" aria-live="polite">
          {#if example}
            <p class="example">
              {say(COPY.benExample, { pay: whole(paid.net) })}
              {#if !prerender}
                <JumpTo to="benPay">{say(COPY.benExampleGo)}</JumpTo>
              {/if}
            </p>
          {/if}

          {#if paid.from && !paid.low}
            <p class="ahead">{say(COPY.benAhead, { from: dateLong(paid.from, $lang) })}</p>
          {/if}

          {#if paid.low}
            <p class="said">
              {say(COPY.benLow, { gross: cents(paid.minWageNow), net: cents(paid.minWageNowNet) })}
            </p>
          {:else if sick}
            {@const alone = sick.employerDays === 1 ? COPY.benSickAloneOne : COPY.benSickAlone}
            <div class="figures">
              {@render figure(
                cents(sick.total),
                sick.noiDays
                  ? say(COPY.benSickTotal, { n: sick.employerDays + sick.noiDays })
                  : say(alone, { n: sick.employerDays })
              )}
            </div>
            <div
              class="days"
              role="img"
              aria-label={say(COPY.benSickStrip, { e: sick.employerDays, n: sick.noiDays })}
            >
              {#each weeks as week, w (w)}
                <span class="week">
                  {#each week as who, d (d)}<i class={who}></i>{/each}
                </span>
              {/each}
            </div>
            <!-- The strip's key, and what each of the two sums it. -->
            {#if sick.noiDays}
              <ul class="parts">
                <li>
                  <i class="swatch boss" aria-hidden="true"></i>
                  <b>{cents(sick.employerPay)}</b>
                  <span>{say(COPY.benSickEmployer, { n: sick.employerDays })}</span>
                </li>
                <li>
                  <i class="swatch noi" aria-hidden="true"></i>
                  <b>{cents(sick.noiPay)}</b>
                  <span>
                    {say(sick.noiDays === 1 ? COPY.benSickNoiOne : COPY.benSickNoi, {
                      n: sick.noiDays,
                    })}
                  </span>
                </li>
              </ul>
            {/if}
            {@render finer("benDays", COPY.benDaysGo)}
            <div class="why">
              <p class="said">
                {#if sick.noiDays}
                  {say(COPY.benSickMonth, { day: cents(sick.daily), month: whole(sick.benefit) })}
                  {against(sick)}
                {:else}
                  {say(COPY.benSickNoiNone, { n: law.sick.employer_days })}
                {/if}
              </p>
              <p class="need">{say(COPY.benNeedSick, { n: law.sick.insured_months })}</p>
              {@render whence()}
            </div>
          {:else if mother}
            <div class="figures">
              {@render figure(
                whole(mother.benefit),
                say(COPY.benMatFirst, { days: mother.days }),
                true,
                "noi"
              )}
              {@render figure(
                cents(mother.later.childCare),
                mother.later.before && !paid.from
                  ? say(COPY.benMatSecondFrom, {
                      from: dateLong(mother.later.before.from, $lang),
                    })
                  : say(COPY.benMatSecond),
                false,
                "flat"
              )}
            </div>
            <div
              class="span"
              role="img"
              aria-label={say(COPY.benMatStrip, {
                before: mother.daysBefore,
                after: mother.daysAfter,
              })}
            >
              <i class="noi" style="flex-grow: {mother.daysBefore}"></i>
              <i class="noi" style="flex-grow: {mother.daysAfter}"></i>
              <i class="flat" style="flex-grow: {mother.daysAfter}"></i>
            </div>
            <ul class="scale" aria-hidden="true">
              <li>{say(COPY.benMatBefore, { n: mother.daysBefore })}</li>
              <li>{say(COPY.benMatAfter, { n: mother.daysAfter })}</li>
              <li>{say(COPY.benMatTwo)}</li>
            </ul>
            <div class="why">
              <p class="said">
                {against(mother)}
                {#if mother.floored}
                  {say(COPY.benMatFloor, { min: cents(mother.minWage) })}
                {/if}
              </p>
              <p class="said">
                {say(COPY.benMatEverybody, {
                  days: mother.days,
                  year: yearText(mother.later.year),
                })}
                {#if mother.later.before}
                  {say(COPY.benMatOld, {
                    from: dateLong(mother.later.before.from, $lang),
                    old: cents(mother.later.before.childCare),
                  })}
                {/if}
              </p>
              <p class="said">
                {say(COPY.benMatReturn, { pct: integer(mother.later.returnPct, $lang) })}
                {#if mother.later.before && mother.later.before.returnPct !== mother.later.returnPct}
                  {say(COPY.benMatReturnOld, {
                    from: dateLong(mother.later.before.from, $lang),
                    old: integer(mother.later.before.returnPct, $lang),
                  })}
                {/if}
              </p>
              <p class="said">{say(COPY.benMatFather, { n: mother.fatherDays })}</p>
              <p class="need">{say(COPY.benNeedMaternity, { n: law.maternity.insured_months })}</p>
              {@render whence()}
            </div>
          {:else if out}
            {@const range = out.monthsMin !== out.monthsMax}
            {@const months = range
              ? say(COPY.benOutRange, { min: out.monthsMin, max: out.monthsMax })
              : say(COPY.benOutMonths, { n: out.monthsMin })}
            <div class="figures">
              {@render figure(whole(out.benefit), say(COPY.benOutMonth), true, "noi")}
              {@render figure(months, say(range ? COPY.benOutLongRange : COPY.benOutLong))}
            </div>
            <div
              class="days months"
              role="img"
              aria-label={say(COPY.benOutStrip, { months, most: out.longest })}
            >
              {#each { length: out.longest }, i}
                <i class={i < out.monthsMin ? "noi" : i < out.monthsMax ? "maybe" : "none"}></i>
              {/each}
            </div>
            {#if resigned}
              <p class="said">
                {say(COPY.benOutIfLeft, {
                  sum: whole(resigned.benefit),
                  n: resigned.monthsMin,
                })}
              </p>
              {@render finer("benEnd", COPY.benOutWhy)}
            {/if}
            {#if range}{@render finer("benYears", COPY.benYearsGo)}{/if}
            <div class="why">
              <p class="said">
                {#if out.reduced}
                  {say(COPY.benOutReduced, {
                    day: cents(out.daily),
                    year: yearText(out.amountsYear),
                  })}
                {/if}
                {#if out.direction === "less"}
                  {say(COPY.benOutShare, {
                    pct: integer(out.sharePct, $lang),
                    net: whole(out.net),
                    gap: whole(out.gap),
                  })}
                {:else}
                  {against(out)}
                {/if}
                {#if out.limit}
                  {say(out.limit === "max" ? COPY.benOutMax : COPY.benOutMin, {
                    day: cents(out.daily),
                    year: yearText(out.amountsYear),
                  })}
                {/if}
              </p>
              <p class="need">
                {say(COPY.benNeedOut, {
                  n: law.unemployment.insured_months,
                  within: law.unemployment.insured_within_months,
                  days: law.unemployment.register_working_days,
                  months: law.unemployment.apply_months,
                })}
              </p>
              {@render whence()}
            </div>
          {/if}
        </section>
      {/if}

      <NextQuestions from="benefits" />

      {#if law}
        <details class="how" id="method">
          <summary class="tap">
            {@render both("Как е сметнато", "How it is worked out")}
            <span class="plus" aria-hidden="true">+</span>
          </summary>
          <div class="body">
            <h2>{@render both("Болнични", "Sick pay")}</h2>
            <p>{@render methodSick()}</p>
            {@render cited(law.sources.sick)}

            <h2>{@render copy(COPY.benCaseMaternity)}</h2>
            <p>{@render methodMaternity()}</p>
            {@render cited([...law.sources.maternity, law.laterSource])}

            <h2>{@render both("Обезщетение за безработица", "Unemployment benefit")}</h2>
            <p>{@render methodOut()}</p>
            <ul class="bands">
              {#each bands as b (b.index)}
                <li>
                  {bandText(b)}: <b>{say(COPY.benOutMonths, { n: b.months })}</b>
                </li>
              {/each}
            </ul>
            {@render cited([...law.sources.unemployment, law.amounts_source])}

            <h2>{@render both("За кого не е тази сметка", "Who this is not for")}</h2>
            <p>
              {@render both(
                "Държавни служители, самоосигуряващи се, работа на непълен ден или на смени: за тях законът смята по друг начин. Не е и за трудова злополука, нито за второ дете, родено през отпуска за първото. Ако през тези месеци е имало болничен или неплатен отпуск, средното излиза друго. Точната сума я определя НОИ.",
                "Civil servants, the self-employed, part-time and shift work: the law works these out differently. Nor is it for an accident at work, or for a second child born during the first one's leave. Sick leave or unpaid leave inside those months gives another average. The exact sum is set by NOI."
              )}
            </p>
          </div>
        </details>
      {/if}
    </div>
  </div>
</main>

{#snippet methodSick()}
  {@render both(
    `Първите ${law.sick.employer_days} работни дни плаща работодателят: ${integer(100 * law.sick.employer_rate, "bg")}% от брутната заплата за един работен ден в този месец. От тях се удържат осигуровките (${number(law.employeePct, 2, "bg")}%, до тавана за месеца), а данък не се дължи. След това НОИ взема последните ${law.sick.average_months} месеца, всеки до тавана за осигуровки (${euro(law.ceiling, "bg")} бруто през ${periodLong(law.month, "bg")}), и дели сбора на работните дни в тях. Плаща ${integer(100 * law.sick.rate, "bg")}% от този ден, но не повече от заплатата на ръка за него. На ръка остават около ${integer(law.netSharePct, "bg")}% от брутото, затова за повечето заплати излиза точно колкото на ръка. От парите на НОИ не се удържа нищо.`,
    `The employer pays the first ${law.sick.employer_days} working days: ${integer(100 * law.sick.employer_rate, "en")}% of the gross pay for one working day of that month. Contributions come off it (${number(law.employeePct, 2, "en")}%, up to the month's ceiling) and no tax is due. Then NOI take the last ${law.sick.average_months} months, each up to the insurance ceiling (${euro(law.ceiling, "en")} gross in ${periodLong(law.month, "en")}), and divide the total by the working days in them. They pay ${integer(100 * law.sick.rate, "en")}% of that day, but never more than its take-home pay. About ${integer(law.netSharePct, "en")}% of gross is taken home, so for most wages it comes to exactly the take-home pay. Nothing is deducted from what NOI pay.`
  )}
{/snippet}

{#snippet methodMaternity()}
  {@render both(
    `Същата сметка, но за ${law.maternity.average_months} месеца и с ${integer(100 * law.maternity.rate, "bg")}%: не повече от заплатата на ръка и не по-малко от минималната заплата. ${law.maternity.days} са календарни дни, ${law.maternity.days_before_birth} от тях преди раждането. След тях до втория рожден ден на детето сумата е ${euro(law.later.childCare, "bg", 2)} на месец за ${yearText(law.later.year)} г. и всяка година законът я определя наново. По-рано на работа може да се върне майка, на която са изтекли болничните за раждането. Бащата трябва да има ${law.maternity.father_insured_months} месеца осигурителен стаж.`,
    `The same sum, over ${law.maternity.average_months} months and at ${integer(100 * law.maternity.rate, "en")}%: never more than the take-home pay and never less than the minimum wage. The ${law.maternity.days} days are calendar days, ${law.maternity.days_before_birth} of them before the birth. After them, until the child's second birthday, the amount is ${euro(law.later.childCare, "en", 2)} a month for ${yearText(law.later.year)}, and the law sets it again every year. A mother can go back to work early once her sick notes for the birth have run out. The father needs ${law.maternity.father_insured_months} months of insurance.`
  )}
{/snippet}

{#snippet methodOut()}
  {@render both(
    `${integer(100 * law.unemployment.rate, "bg")}% от средния брутен работен ден за последните ${law.unemployment.average_months} месеца, но между ${euro(law.unemployment.day_min_eur, "bg", 2)} и ${euro(law.unemployment.day_max_eur, "bg", 2)} на ден за ${yearText(law.effective_year)} г. Плаща се по работни дни, затова месеците се различават, а тук е средният. Когато договорът свършва със съгласието на човека или по негова вина, или ако е взимал същото обезщетение през последните ${law.unemployment.repeat_within_years} години, се плаща най-малкият размер за ${law.unemployment.reduced_months} месеца. Във всички други случаи срокът зависи от осигурителния стаж от 2002 г. насам:`,
    `${integer(100 * law.unemployment.rate, "en")}% of the average gross working day over the last ${law.unemployment.average_months} months, but between ${euro(law.unemployment.day_min_eur, "en", 2)} and ${euro(law.unemployment.day_max_eur, "en", 2)} a day for ${yearText(law.effective_year)}. It is paid by working day, so months differ, and this is the average one. When the contract ends with the person's consent or through their fault, or they had the same benefit in the last ${law.unemployment.repeat_within_years} years, the smallest amount is paid for ${law.unemployment.reduced_months} months. In every other case the length depends on the years insured since 2002:`
  )}
{/snippet}

<SiteFooter page="benefits" />

<style>
  .benefits {
    padding-bottom: 64px;
    /* The skip link's target: a bare `#main` jump parks the h1 under what
       `--masthead-h` says is stuck. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* The calculator's own order (`card.css`): on a phone ask, answer, refine,
     and on a wide screen the two asking cards are one beside the answer. */
  .ben-grid {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .left,
  .tell {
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
    /* Holds in the margin of the line it may open on. */
    display: flow-root;
  }
  .kept {
    order: 4;
  }
  .tell > :global(.onward) {
    order: 5;
    margin: 14px 0;
  }
  .how {
    order: 6;
  }
  .kept,
  .more.bare {
    padding-block: 0;
    background: none;
    border-color: transparent;
  }
  .more :global(.keeps) {
    margin-bottom: 0;
  }
  .ask .field {
    margin-bottom: 0;
  }
  .kept :global(.remember) {
    margin: 0;
  }
  /* In `em`, as `desk.css` breaks: a reader who raised the font keeps the one
     column for longer. */
  @media screen and (min-width: 52em) {
    .ben-grid {
      display: grid;
      grid-template-columns: minmax(0, 20rem) minmax(0, 1fr);
      gap: 18px;
      align-items: start;
    }
    .left,
    .tell {
      display: block;
      min-width: 0;
    }
    .ask {
      border-bottom: 0;
      border-radius: 6px 6px 0 0;
      padding-bottom: 14px;
    }
    .more,
    .more.bare {
      padding: 0 20px 20px;
      background: var(--surface);
      border-color: var(--line);
      border-top: 0;
      border-radius: 0 0 6px 6px;
    }
    .kept {
      margin-top: -4px;
      padding: 0 20px 14px;
      background: var(--surface);
      border-color: var(--line);
      border-block: 0;
      border-radius: 0;
    }
    .how {
      margin-top: 14px;
    }
    .finer {
      display: none;
    }
  }

  /* On a desk the sum and what it means stand side by side. The words span
     every row the sum has and one that takes what is left over, or a longer
     text would push the rows beside it apart. */
  @media screen and (min-width: 70em) {
    .answer {
      display: grid;
      grid-template: repeat(10, auto) 1fr / minmax(0, 1fr) minmax(0, 19rem);
      column-gap: 2.5rem;
    }
    .answer > :global(*) {
      grid-column: 1;
    }
    .answer > .why {
      grid-area: 1 / 2 / -1;
      padding-left: 2.5rem;
      border-left: 1px solid var(--line);
    }
  }

  /* Three cases in one row while each holds its own word. */
  .cases {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(5rem, 100%), 1fr));
    gap: 1px;
    margin-bottom: 16px;
  }
  .cases .segbtn {
    border-left: 0;
    box-shadow: 0 0 0 1px var(--control-line);
    min-height: 44px;
    padding: 7px 1px;
  }
  .field {
    margin-bottom: 14px;
  }
  .over {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }
  .over label {
    margin: 0;
  }
  .stepper {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 44px;
    gap: 6px;
  }
  .stepper input {
    text-align: center;
    appearance: textfield;
  }
  .stepper input::-webkit-inner-spin-button {
    appearance: none;
  }
  .stepper button {
    min-height: 44px;
    font: inherit;
    font-size: var(--fs-lead);
    color: var(--ink);
    background: var(--paper-2);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .stepper button:disabled {
    color: var(--muted);
    cursor: default;
  }
  fieldset {
    border: 0;
    margin-inline: 0;
    padding: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
    margin-bottom: 2px;
  }
  /* `.field label` is the bold line over a box, and these are the answers. */
  .pick,
  .field .pick {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: baseline;
    gap: 8px;
    margin: 0;
    padding: 6px 0;
    min-height: 34px;
    font-size: var(--fs-meta);
    font-weight: 400;
    line-height: 1.35;
    color: var(--ink);
    cursor: pointer;
  }
  @media (pointer: coarse) {
    .pick,
    .field .pick {
      min-height: 44px;
    }
  }
  .pick input {
    accent-color: var(--real);
    width: 16px;
    height: 16px;
    margin: 0;
    padding: 0;
    transform: translateY(2px);
  }
  .pick.alone {
    margin-bottom: 14px;
  }
  .when .q {
    display: block;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
    margin-bottom: 5px;
  }
  .when .seg {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .when .segbtn {
    min-height: 44px;
    padding: 7px 4px;
  }

  .example {
    margin: 0 0 14px;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .ahead {
    margin: 0 0 12px;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink);
  }
  .figures {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
  }
  /* On a phone the sums first and then the day they start from, or that line
     sends the end of them under the tab bar. */
  @media screen and (max-width: 51.99em) {
    .answer {
      display: flex;
      flex-direction: column;
    }
    .answer > :is(.example, .figures) {
      order: -2;
    }
    .answer > .ahead {
      order: -1;
      margin: 10px 0 0;
    }
  }
  /* Hung from a rule, as every answer on the site is (`docs/site.md` §"A figure
     is hung from a rule, not drawn in a box"). */
  /* Two abreast from 360px, or the second answer is under the tab bar. */
  .figure {
    flex: 1 1 8rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-top: 2px solid var(--ink);
    padding-top: 10px;
  }
  .figure strong {
    font-size: var(--fs-figure);
    line-height: 1.05;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .figure:only-child strong {
    font-size: min(var(--fs-hero), 14vw);
  }
  /* With the room for it the sum leads and how long it is paid stands under. */
  @media screen and (min-width: 52em) {
    .figure:first-child {
      flex-basis: 100%;
    }
    .figure:first-child strong {
      font-size: var(--fs-hero);
    }
  }
  .figure strong small {
    font-size: var(--fs-lead);
    font-weight: 400;
    letter-spacing: 0;
    color: var(--ink-2);
  }
  .figure .k {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    line-height: 1.4;
  }

  /* Who pays which day. НОИ's are solid and the employer's hatched, so the two
     differ without colour; a sum that is one for everybody is a third fill. */
  .swatch {
    display: inline-block;
    width: 12px;
    height: 12px;
    margin-right: 6px;
    border-radius: 2px;
    vertical-align: -1px;
  }
  .noi {
    background: var(--real);
  }
  .boss {
    background:
      repeating-linear-gradient(45deg, var(--real) 0 1px, transparent 1px 5px), var(--real-soft);
    box-shadow: inset 0 0 0 1px var(--real);
  }
  .flat,
  .maybe {
    background: var(--real-soft);
    box-shadow: inset 0 0 0 1px var(--real);
  }
  .none {
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .days {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    margin: 18px 0 14px;
  }
  .week {
    display: flex;
    gap: 4px;
  }
  .days i {
    display: block;
    width: 22px;
    height: 22px;
    border-radius: 3px;
  }
  .days.months {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 4px;
    max-width: 30rem;
  }
  .days.months i {
    width: auto;
  }
  .parts {
    list-style: none;
    margin: 0 0 14px;
    padding: 0;
    font-size: var(--fs-meta);
    line-height: 1.4;
  }
  .parts li {
    display: grid;
    grid-template-columns: 12px minmax(4.75rem, max-content) minmax(0, 1fr);
    column-gap: 8px;
    align-items: baseline;
    padding: 4px 0;
  }
  .parts .swatch {
    margin: 0;
  }
  .parts b {
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
  .parts span {
    color: var(--ink-2);
  }
  .span {
    display: flex;
    gap: 2px;
    height: 22px;
    margin: 18px 0 6px;
  }
  .span i {
    flex-basis: 0;
    min-width: 2px;
    border-radius: 3px;
  }
  .scale {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 2px 8px;
    list-style: none;
    padding: 0;
    margin: 0 0 14px;
    font-size: var(--fs-fine);
    color: var(--ink-2);
  }
  .finer {
    margin: -4px 0 14px;
    font-size: var(--fs-meta);
  }
  .said,
  .need,
  .note {
    max-width: var(--measure);
    margin: 0 0 10px;
  }
  .need {
    color: var(--ink-2);
  }
  .note {
    margin-top: 14px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .note.lag {
    color: var(--ink);
  }
  .note:last-child {
    margin-bottom: 0;
  }

  .body {
    padding: 0 14px 14px;
    font-size: var(--fs-meta);
    color: var(--ink-2);
    line-height: 1.55;
  }
  .body h2 {
    font-size: var(--fs-meta);
    margin: 14px 0 4px;
    color: var(--ink);
  }
  .body p {
    margin: 0 0 6px;
    max-width: var(--measure);
  }
  .bands {
    margin: 0 0 6px;
    padding-left: 1.1em;
  }
  .cites {
    list-style: none;
    margin: 0;
    padding: 0;
    font-size: var(--fs-small);
  }
  .cites a {
    display: inline-block;
    padding: 4px 0;
    color: var(--real-ink);
  }
  #method {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }

  .wait {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .shape {
    display: block;
    height: 40px;
    background: var(--paper-2);
    border-radius: var(--radius);
  }
  .shape.label {
    width: 140px;
    height: 14px;
  }
  .nojs {
    margin: 14px 0 0;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
</style>
