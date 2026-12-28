<script>
  /**
   * `/obezshteteniya/`: how much comes when somebody cannot work, from whom and
   * for how long, against the pay they take home now.
   *
   * THE CALCULATOR IS THE PAGE, as on `/sdelka/`: what happened, the pay, what
   * else the sum turns on, and the answer with its days drawn as a strip. The
   * law behind it folds under «Как е сметнато» with its links.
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
  import Keep from "./lib/Keep.svelte";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import Send from "./lib/Send.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import ExampleLine from "./components/ExampleLine.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import PrivacyLine from "./components/PrivacyLine.svelte";
  import RememberInputs from "./components/RememberInputs.svelte";
  import Unloaded from "./components/Unloaded.svelte";
  import { COPY, t } from "./lib/content.js";
  import { payloadsFor } from "./lib/payloads.js";
  import {
    benefitsAssumed,
    benefitsSent,
    benefitsSheet,
    outMonths,
    sickEmployer,
    sickNoi,
    sickSays,
  } from "./lib/sheets/benefits.js";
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
    maternityPanel,
    serviceBands,
    sickPanel,
    unemploymentPanel,
  } from "./lib/view/benefits.js";
  import {
    amountText,
    euro,
    httpUrl,
    integer,
    moneyExact,
    number,
    parseAmount,
    periodLong,
    provisionText,
    rateText,
    yearText,
  } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  const data = $state(payloads ?? {});
  const notice = $derived(
    dataNotice({ age: dataAge(data, payloadsFor("benefits")), ready: !prerender })
  );
  // The build has no reader: it prints the law of its own day (`lawDay`).
  const today = prerender ? "" : sofiaDay(Date.now());

  let kind = $state("sick");
  let basis = $state("net");
  let typed = $state("");
  let days = $state(EXAMPLE_DAYS);
  let ended = $state("not-mine");
  let repeat = $state(false);
  let band = $state("");

  const amount = $derived(parseAmount(typed));
  const example = $derived(!(amount > 0));
  const pay = $derived(example ? EXAMPLE_PAY : { basis, amounts: [amount] });
  const payNote = $derived(amount === 0 ? COPY.fieldPayZero : amountNote(typed));
  const daysFit = $derived(Number.isInteger(days) && days >= 1 && days <= SICK_DAYS_MAX);
  /** The example's own days until the box holds some, which its note says. */
  const daysOff = $derived(daysFit ? days : EXAMPLE_DAYS);

  const now = $derived({
    benefits: data.benefits ?? null,
    payroll: data.payroll ?? null,
    today,
    pay,
  });
  const paid = $derived(benefitsPay(now));
  const law = $derived(benefitsRules(now));
  const lag = $derived(benefitsLag(now.benefits, today));
  const bands = $derived(serviceBands(now));
  const sick = $derived(kind === "sick" ? sickPanel({ ...now, daysOff }) : null);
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
  const CARRIED = {
    basis: (x) => x === "net" || x === "gross",
    typed: (x) => typeof x === "string" && x.length <= 40,
  };
  const carried = prerender ? null : takeCarriedFor("benefits", CARRIED);
  if (carried) ({ basis, typed } = carried);
  else if (!prerender) recall(keptPay());
  $effect(() => offerToLanguageSwitch(() => (typed.trim() ? { basis, typed } : null), "benefits"));
  $effect(() => whenInputsChange((saved) => recall(keptPay(saved))));
  // A lost job is the one case that says nothing of anybody's health, so it is
  // the one that can be kept on the device, and the one a kept result opens.
  const KEPT = {
    ...CARRIED,
    ended: (x) => x === "mine" || x === "not-mine",
    repeat: (x) => typeof x === "boolean",
    band: (x) => typeof x === "string" && x.length <= 2,
  };
  const held = $derived(
    kind === "unemployment" && typed.trim() ? { basis, typed, ended, repeat, band } : null
  );
  function reopen(held) {
    kind = "unemployment";
    ({ basis, typed, ended, repeat, band } = held);
  }
  const keep = () => keepPay({ basis, amount }, (pay) => convertPay(pay, data.payroll ?? null));

  const step = (by) => (days = Math.min(SICK_DAYS_MAX, Math.max(1, daysOff + by)));

  const cents = (x, l = $lang) => euro(x, l, 2);
  const whole = (x, l = $lang) => euro(x, l);
  /** An amount the act prints: cents only where it has them. */
  const sum = (x, l = $lang) => moneyExact(x, l);
  const say = (copy, args = {}) => t(copy, $lang, args);

  const CASE_COPY = {
    sick: COPY.benCaseSick,
    maternity: COPY.benCaseMaternity,
    unemployment: COPY.benCaseUnemployment,
  };
  const AGAINST_COPY = { same: COPY.benSame, less: COPY.benLess, more: COPY.benMore };
  const against = (panel) =>
    say(AGAINST_COPY[panel.direction], { gap: whole(panel.gap), net: whole(panel.net) });

  function bandText(b, l = $lang) {
    if (b.from === null) return t(COPY.benYearsTo, l, { to: b.to });
    if (b.to === null) return t(COPY.benYearsOver, l, { from: b.from });
    return t(COPY.benYearsBetween, l, { from: b.from, to: b.to });
  }
  const sheetOf = (l) => {
    const chosen = ended === "not-mine" && !repeat && bands.find((b) => String(b.index) === band);
    return benefitsSheet(
      {
        ...{ kind, panel: sick ?? mother ?? out, law, paid, basis: pay.basis, example },
        ...{ ended, repeat: ended === "not-mine" && repeat, years: chosen && bandText(chosen, l) },
      },
      l
    );
  };

  /** The working days of a sick note, a week to a row of five. */
  const weeks = $derived.by(() => {
    if (!sick) return [];
    const all = Array.from({ length: sick.employerDays + sick.noiDays }, (_, i) =>
      i < sick.employerDays ? "boss" : "noi"
    );
    return Array.from({ length: Math.ceil(all.length / 5) }, (_, w) => all.slice(5 * w, 5 * w + 5));
  });
  const assumed = $derived(law && benefitsAssumed(law, kind, $lang));
  /** Whether what was earned before this month's pay moves the sum shown. */
  const byAverage = $derived((sick ?? mother ?? out)?.byAverage);
</script>

<svelte:head>
  <!-- With no law the entry's own title stands, on this page and on every
       other whose title names a year. -->
  {#if law}
    <title>{t(COPY.benTitle, $lang, { year: yearText(law.effective_year) })}</title>
  {/if}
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
  <p class="note">
    {assumed}
    {#if byAverage}{say(COPY.benAssumeRisen)}{/if}
  </p>
  {@render late()}
{/snippet}

{#snippet hand()}
  <div class="hand">
    <Send
      mine={!example}
      sent={(l) => benefitsSent(now.benefits, now.payroll, kind, today, l)}
      served={prerender}
    />
    <Keep
      page="benefits"
      day={today}
      figures={held}
      fields={KEPT}
      health={kind !== "unemployment"}
      served={prerender}
      sheet={sheetOf}
      {reopen}
    />
  </div>
{/snippet}

{#snippet late()}
  {#if lag}
    <p class="note lag">
      {say(COPY.benLag, { year: yearText(lag.year), now: yearText(lag.now) })}
    </p>
  {/if}
{/snippet}

{#snippet cite(source, l)}
  {@const href = httpUrl(source.source_url)}
  {#if href}
    <a {href} target="_blank" rel="noopener noreferrer">{provisionText(source.provision, l)}</a>
  {:else}
    <span>{provisionText(source.provision, l)}</span>
  {/if}
{/snippet}

{#snippet cited(sources)}
  <ul class="src">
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
      "Колко ще взимаш, докато не работиш?",
      "How much will you get while you are off work?"
    )}
  </h1>

  <DataLate {notice} inset />

  <div class="ask-grid">
    <section class="m-card ask" aria-label={t(COPY.benCaseK, $lang)} use:typing>
      <!-- Each case is an address of its own (`fragment.js`), so its button is
             on the served page too, for the browser to find. -->
      <div class="seg side cases" role="group" aria-label={t(COPY.benCaseK, $lang)}>
        {#each CASES as id (id)}
          <button
            type="button"
            class="segbtn"
            {id}
            disabled={prerender}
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
              disabled={prerender}
              aria-pressed={basis === "net"}
              onclick={() => setBasis("net")}
            >
              {@render copy(COPY.benPayNet)}
            </button>
            <button
              type="button"
              class="segbtn"
              disabled={prerender}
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

      {#if kind === "sick"}
        <div class="field">
          <label for="benDays">{@render copy(COPY.benDaysK)}</label>
          <div class="stepper">
            <button
              type="button"
              class="btn"
              aria-label={t(COPY.benDaysLess, $lang)}
              disabled={prerender || days <= 1}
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
              aria-describedby={daysFit ? "benDays-hint" : "benDays-note benDays-hint"}
            />
            <button
              type="button"
              class="btn"
              aria-label={t(COPY.benDaysMore, $lang)}
              disabled={prerender || days >= SICK_DAYS_MAX}
              onclick={() => step(1)}
            >
              +
            </button>
            <p class="hint" id="benDays-hint">{@render copy(COPY.benDaysHint)}</p>
          </div>
          <FieldNote
            id="benDays-note"
            copy={daysFit ? null : COPY.benDaysNote}
            args={{ n: SICK_DAYS_MAX, d: EXAMPLE_DAYS }}
          />
        </div>
      {:else if kind === "unemployment"}
        <fieldset class="field">
          <legend>
            {@render both("Избери защо си без работа", "Pick why you are out of work")}
          </legend>
          <label class="pick tap">
            <input id="benEnd" type="radio" name="benEnd" value="not-mine" bind:group={ended} />
            <span>
              {@render both(
                "Съкратиха ме, договорът изтече, напуснах заради забавена заплата или има друга причина",
                "I was laid off, the contract ran out, I left because my pay was late, or another reason"
              )}
            </span>
          </label>
          <label class="pick tap">
            <input type="radio" name="benEnd" value="mine" bind:group={ended} />
            <span>
              {@render both(
                "Напуснах с предизвестие, разделихме се по взаимно съгласие или срещу обезщетение, или ме уволниха дисциплинарно",
                "I gave notice, we agreed to end it, I was paid to leave, or I was dismissed for misconduct"
              )}
            </span>
          </label>
        </fieldset>
        <!-- Each is asked only while its answer still changes the sum. -->
        {#if law && ended === "not-mine"}
          <label class="pick tap alone">
            <input type="checkbox" bind:checked={repeat} />
            <span>
              {@render copy(COPY.benRepeat, { n: law.unemployment.repeat_within_years })}
            </span>
          </label>
          {#if !repeat}
            <div class="field">
              <label for="benYears">
                {@render both(
                  "Колко години с осигуровки имаш",
                  "How many years you have been insured"
                )}
                <span class="hint">
                  {@render both("осигурителен стаж от 2002 г. насам", "since 2002")}
                </span>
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
      {#if prerender}
        <Unloaded />
        <noscript>
          <p class="nojs">
            {@render both(
              "За да сметнем с твоята заплата, браузърът ти трябва да пуска JavaScript. Примерът и правилата се виждат и без него.",
              "The sum for your own pay is done in your browser and needs JavaScript. The example and the rules read without it."
            )}
          </p>
        </noscript>
      {/if}
    </section>

    {#if paid}
      <section class="m-card answer" aria-live="polite">
        {#if example}
          <ExampleLine
            said={say(COPY.benExample, { pay: whole(paid.net) })}
            to="benPay"
            yours={say(COPY.benExampleGo)}
            served={prerender}
          />
        {/if}

        {#if paid.low}
          <p class="said">
            {say(COPY.benLow, { gross: sum(paid.minWage), net: cents(paid.minWageNet) })}
          </p>
        {:else if sick}
          {@const oneDay = sick.employerDays === 1}
          <div class="figures">
            {@render figure(cents(sick.total), sickSays(sick, $lang))}
          </div>
          {@render hand()}
          <PayrollNote note={{ ahead: law.ahead }} />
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
                <span>{sickEmployer(sick, $lang)}</span>
              </li>
              <li>
                <i class="swatch noi" aria-hidden="true"></i>
                <b>{cents(sick.noiPay)}</b>
                <span>{sickNoi(sick, $lang)}</span>
              </li>
            </ul>
          {/if}
          <div class="why">
            <p class="said">
              {#if sick.noiDays}
                {#if sick.firstDaysLess}
                  {say(oneDay ? COPY.benSickFirstOne : COPY.benSickFirst, {
                    n: sick.employerDays,
                  })}
                {/if}
                {say(COPY.benSickMonth, {
                  day: cents(sick.daily),
                  month: whole(sick.benefit),
                })}
                {against(sick)}
              {:else}
                {say(law.sick.employer_days === 1 ? COPY.benSickNoiNoneOne : COPY.benSickNoiNone, {
                  n: law.sick.employer_days,
                })}
              {/if}
            </p>
            <p class="need">
              {say(COPY.benNeed, { n: law.sick.insured_months })}
              {say(COPY.benNeedYoung)}
            </p>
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
            {@render figure(sum(mother.childCare), say(COPY.benMatSecond), false, "flat")}
          </div>
          {@render hand()}
          <PayrollNote note={{ ahead: law.ahead }} />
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
                {say(COPY.benMatFloor, { min: sum(mother.minWage) })}
              {/if}
            </p>
            <p class="said">
              {say(COPY.benMatEverybody, {
                days: mother.days,
                sum: sum(mother.childCare),
                year: yearText(mother.amountsYear),
              })}
            </p>
            <p class="said">
              {say(COPY.benMatReturn, { pct: rateText(mother.returnRate, $lang) })}
            </p>
            <p class="said">{say(COPY.benMatFather, { n: mother.fatherDays })}</p>
            <p class="need">{say(COPY.benNeed, { n: law.maternity.insured_months })}</p>
            {@render whence()}
          </div>
        {:else if out}
          {@const range = out.monthsMin !== out.monthsMax}
          {@const months = outMonths(out, $lang)}
          <div class="figures">
            {@render figure(whole(out.benefit), say(COPY.benOutMonth), true, "noi")}
            {@render figure(months, say(range ? COPY.benOutLongRange : COPY.benOutLong))}
          </div>
          {@render hand()}
          <PayrollNote note={{ ahead: law.ahead }} />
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
          {/if}
          <div class="why">
            <p class="said">
              {#if out.reduced}
                {say(COPY.benOutReduced, {
                  day: cents(out.daily),
                  year: yearText(out.amountsYear),
                })}
              {/if}
              {against(out)}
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
            <p class="said">{say(COPY.benOutEmployer)}</p>
            <p class="said">
              <a href={langHref("/how/", $lang) + "#work"}>{say(COPY.benToHowK)} →</a>
            </p>
            {@render whence()}
          </div>
        {:else if lag}
          {@render late()}
        {/if}
      </section>
    {/if}

    <div class="more kept">
      {#if !prerender && (typed || $rememberInputs)}<RememberInputs onkeep={keep} />{/if}
      <PrivacyLine />
    </div>
  </div>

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
        {@render cited([...law.sources.maternity, law.amounts_source])}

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

        <h2>{@render both("За кого не важи тази сметка", "Who this is not for")}</h2>
        <p>
          {@render both(
            "За държавните служители, самоосигуряващите се и хората на непълен ден или на смени законът смята по друг начин. Сметката не важи и за трудова злополука, нито за второ дете, родено през отпуска за първото. Ако през тези месеци е имало болничен или неплатен отпуск, средната заплата излиза друга. Точната сума я определя НОИ.",
            "Civil servants, the self-employed, part-time and shift work: the law works these out differently. Nor is it for an accident at work, or for a second child born during the first one's leave. If you had sick leave or unpaid leave during those months, your average pay comes out different. The exact sum is set by NOI."
          )}
        </p>
      </div>
    </details>
  {/if}

  <NextQuestions from="benefits" />
</main>

{#snippet methodSick()}
  {@render both(
    `За ${law.sick.employer_days === 1 ? "първия работен ден" : `първите ${law.sick.employer_days} работни дни`} плаща работодателят: ${rateText(law.sick.employer_rate, "bg")}% от брутната заплата за един работен ден в този месец. От тези пари се удържат осигуровки (${number(law.employeePct, 2, "bg")}%, до тавана за месеца), но не и данък. След това НОИ събира брутните ти заплати за последните ${law.sick.average_months} месеца, всяка до тавана за осигуровки (${euro(law.ceiling, "bg")} бруто през ${periodLong(law.ceilingMonth, "bg")}), и дели сбора на работните дни в тези месеци. Така излиза заплатата ти за един ден. НОИ плаща ${rateText(law.sick.rate, "bg")}% от нея, но не повече, отколкото ти остава от нея на ръка. На ръка остават около ${integer(law.netSharePct, "bg")}% от брутото${law.sickKeepsNet ? ", затова повечето хора получават точно колкото взимат на ръка и сега" : ""}. От парите на НОИ не се удържа нищо.`,
    `The employer pays the first ${law.sick.employer_days === 1 ? "working day" : `${law.sick.employer_days} working days`}: ${rateText(law.sick.employer_rate, "en")}% of the gross pay for one working day of that month. Contributions come off it (${number(law.employeePct, 2, "en")}%, up to the month's ceiling) and no tax is due. Then NOI takes the last ${law.sick.average_months} months, each up to the insurance ceiling (${euro(law.ceiling, "en")} gross in ${periodLong(law.ceilingMonth, "en")}), and divides the total by the working days in them. It pays ${rateText(law.sick.rate, "en")}% of the pay for one such day, but never more than the take-home part of it. About ${integer(law.netSharePct, "en")}% of gross is taken home${law.sickKeepsNet ? ", so most people get exactly their take-home pay" : ""}. Nothing is deducted from what NOI pays.`
  )}
{/snippet}

{#snippet methodMaternity()}
  {@render both(
    `Сметката е същата, но със заплатите за последните ${law.maternity.average_months} месеца, и НОИ плаща ${rateText(law.maternity.rate, "bg")}%: не повече от заплатата на ръка и не по-малко от минималната заплата. Плащат се ${law.maternity.days} календарни дни, ${law.maternity.days_before_birth} от тях преди раждането. После, докато детето навърши две години, се плащат по ${sum(law.maternity.child_care_month_eur, "bg")} на месец за ${yearText(law.effective_year)} г. Майката може да се върне на работа и по-рано, щом ѝ изтекат болничните за раждането. За ${law.maternity.father_days}-те дни при раждането бащата трябва да има ${law.maternity.father_insured_months} месеца работа с осигуровки, а за да поеме отпуска на майката, ${law.maternity.insured_months}.`,
    `The same calculation, but over ${law.maternity.average_months} months and at ${rateText(law.maternity.rate, "en")}%: never more than the take-home pay and never less than the minimum wage. The ${law.maternity.days} days are calendar days, ${law.maternity.days_before_birth} of them before the birth. After them ${sum(law.maternity.child_care_month_eur, "en")} a month is paid for ${yearText(law.effective_year)}, until the child's second birthday. A mother can go back to work early once her sick notes for the birth have run out. For the ${law.maternity.father_days} days at the birth the father needs ${law.maternity.father_insured_months} months of contributions, and to take over the mother's leave, ${law.maternity.insured_months}.`
  )}
{/snippet}

{#snippet methodOut()}
  {@render both(
    `${rateText(law.unemployment.rate, "bg")}% от средната брутна заплата за един работен ден през последните ${law.unemployment.average_months} месеца, но между ${sum(law.unemployment.day_min_eur, "bg")} и ${sum(law.unemployment.day_max_eur, "bg")} на ден за ${yearText(law.effective_year)} г. Плаща се за работните дни, затова сумата се мени от месец на месец. Тук показваме средната. Ако напуснеш по свое желание, договорът свърши по взаимно съгласие или те уволнят по твоя вина, или ако през последните ${law.unemployment.repeat_within_years} години вече ти е плащано такова обезщетение, взимаш най-ниската сума, и то само ${law.unemployment.reduced_months} месеца. Ако напуснеш без предизвестие заради забавена заплата (Кодекс на труда, чл. 327, ал. 1, т. 2), това не важи за теб. Във всички останали случаи срокът зависи от годините с осигуровки (осигурителния стаж) от 2002 г. насам:`,
    `${rateText(law.unemployment.rate, "en")}% of the average gross pay for a working day over the last ${law.unemployment.average_months} months, but between ${sum(law.unemployment.day_min_eur, "en")} and ${sum(law.unemployment.day_max_eur, "en")} a day for ${yearText(law.effective_year)}. It is paid by the working day, so the sum changes from month to month. The one shown here is the average. If the contract ends at your request, with your consent or through your fault, or you were paid this benefit in the last ${law.unemployment.repeat_within_years} years, you get the lowest amount for ${law.unemployment.reduced_months} months. Leaving without notice over late pay (Labour Code art. 327, para. 1, item 2) is not one of these cases. In every other case the length depends on the years insured since 2002:`
  )}
{/snippet}

<SiteFooter page="benefits" />

<style>
  /* No sentence under this title: the box is under it. */
  .ask-grid {
    margin-top: 14px;
  }
  .ask .field:is(:last-child, :has(+ :global([role="status"]))) {
    margin-bottom: 0;
  }
  .kept > :global(.keeps) {
    margin-block: 0;
  }
  /* A phone opens on the days and the sum they come to, both over its bar. */
  @media screen and (max-width: 63.99em) {
    .ask .cases,
    .ask .field {
      margin-bottom: 12px;
    }
  }

  /* On a desk the sum and what it means stand side by side. The words span
     every row the sum has and one that takes what is left over, or a longer
     text would push the rows beside it apart. */
  @media screen and (min-width: 70em) {
    .answer {
      display: grid;
      grid-template: repeat(10, auto) 1fr / minmax(0, 1fr) minmax(0, 1fr);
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
    /* Under both: what the buttons open is wider than half the card. */
    .answer > .hand {
      grid-area: 12 / 1 / auto / -1;
    }
  }

  /* Three cases in one row while each holds its own word. */
  .cases {
    grid-template-columns: repeat(auto-fit, minmax(min(5rem, 100%), 1fr));
    margin-bottom: 16px;
  }
  .cases .segbtn {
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
  /* What the number means stands beside it, and under it once the text is too
     large for the two. */
  .stepper {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  /* Days nobody can change are no question. */
  @media (scripting: none) {
    .field:has(.stepper) {
      display: none;
    }
  }
  .stepper .hint {
    flex: 1 1 6.75rem;
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.35;
  }
  .stepper input {
    flex: none;
    width: 4rem;
    text-align: center;
    appearance: textfield;
  }
  .stepper input::-webkit-inner-spin-button {
    appearance: none;
  }
  .stepper .btn {
    flex: none;
    width: 44px;
    min-height: 44px;
    padding: 0;
    font-size: var(--fs-lead);
  }
  /* Room before the words where they stand beside it, and no indent under it. */
  .stepper .btn:last-of-type {
    margin-right: 6px;
  }
  .stepper .btn:disabled {
    color: var(--muted);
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
  .figures {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
  }
  /* Two abreast from 360px, or the second answer is under the tab bar. */
  .figure {
    flex: 1 1 8rem;
    min-width: 0;
  }
  .figure:not(:only-child) strong {
    font-size: var(--fs-figure);
  }
  /* With the room for it the sum leads and how long it is paid stands under. */
  @media screen and (min-width: 64em) {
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

  .bands {
    margin: 0 0 6px;
    padding-left: 1.1em;
  }
  .body .src {
    list-style: none;
    padding: 0;
  }
  .body .src a {
    display: inline-block;
    padding: 4px 0;
  }
  #method {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }

  .nojs {
    margin: 14px 0 0;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
</style>
