<script>
  /**
   * `/inflacia/` — one sum, one year, and what that is in today's money.
   *
   * The answer is worked in this tab from Eurostat's published index, and the
   * sum the reader types is posted nowhere. Which December goes under which
   * month, and why the first year is 2000, is `view/oldmoney.js`.
   *
   * The page opens answered, for a round 100 € and a year twenty back: both are
   * the payload's to decide, so the build may serve them. The box stays empty
   * (P7), and what is sent is always the round sum's and never the reader's (P2).
   */
  import { onMount } from "svelte";
  import { lang, langHref, offerToLanguageSwitch, region, takeCarriedFor } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import ExampleLine from "./components/ExampleLine.svelte";
  import OldMoneyShare from "./components/OldMoneyShare.svelte";
  import Unloaded from "./components/Unloaded.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { divisionRateState } from "./lib/view/basket.js";
  import { dataAge, dataNotice } from "./lib/view/freshness.js";
  import {
    LEVA_PER_EURO,
    ROUND_SUM,
    moneyDigits,
    oldMoney,
    oldMoneyPath,
    oldMoneyShare,
    oldMoneyYears,
    openingYear,
    payYears,
    priceDigits,
    rememberedFor,
    yearOf,
  } from "./lib/view/oldmoney.js";
  import {
    amountText,
    dateShort,
    euro,
    httpUrl,
    integer,
    number,
    parseAmount,
    periodLong,
    periodMonths,
    yearText,
  } from "./lib/format.js";
  import { columnW, columnX, niceTicks, plotY, tickAt } from "./lib/plot.js";
  import { pick, placeOf } from "./lib/readout.js";
  import { typing } from "./lib/typing.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  let notice = $state(null);

  onMount(async () => {
    if (!payloads) data = await loadAll("oldmoney");
    notice = dataNotice({ age: dataAge(data, payloadsFor("oldmoney")), ready: true });
  });

  // ---- what the reader asks -------------------------------------------------
  const text = (x) => typeof x === "string";
  const carried = prerender
    ? null
    : takeCarriedFor("oldmoney", {
        sumText: text,
        picked: (x) => x === null || Number.isInteger(x),
        cityPicked: text,
      });
  let sumText = $state(carried?.sumText ?? "");
  // Null until the reader picks one, so a payload that arrives late still opens
  // on its own year.
  let picked = $state(carried?.picked ?? null);
  let cityPicked = $state(carried?.cityPicked ?? "");
  $effect(() => offerToLanguageSwitch(() => ({ sumText, picked, cityPicked }), "oldmoney"));

  const headline = $derived(data.hicpHeadline ?? null);
  const years = $derived(oldMoneyYears(headline));
  // `toReversed` is newer than phones still in use, and there the page is blank.
  const newestFirst = $derived([...years].reverse());
  const linked = $derived(prerender ? null : yearOf(location.hash, years));
  const year = $derived(years.includes(picked) ? picked : (linked ?? openingYear(years)));

  // ---- the answer -----------------------------------------------------------
  const typed = $derived(sumText.trim() ? parseAmount(sumText) : null);
  const mine = $derived(oldMoney(headline, typed, year));
  const shown = $derived(mine ?? oldMoney(headline, ROUND_SUM, year));
  const note = $derived(amountNote(sumText, true));
  // A month into a year the two readings can print one index.
  const MOVED = { up: COPY.omUp, down: COPY.omDown, flat: COPY.omFlat };

  const money = (x, l) => euro(x, l, moneyDigits(x));
  /** The sum as it was typed: «300», «12,50». */
  const asTyped = (x, l) => (Number.isInteger(x) ? integer(x, l) : amountText(x, l));

  // ---- the picture ----------------------------------------------------------
  const W = 600,
    H = 300;
  const chart = $derived.by(() => {
    const path = oldMoneyPath(headline);
    if (!path.length) return null;
    const n = path.length;
    const axis = niceTicks(0, Math.max(...path.map((p) => p.value)), 3);
    const at = path.findIndex((p) => p.year === year);
    const across = (i) => 100 * placeOf(i, n, "column");
    return {
      n,
      axis,
      at,
      x: across(at),
      // Over the two bars on each side, which its words are wide enough to hide.
      y: tickAt(Math.max(...path.slice(Math.max(0, at - 2), at + 3).map((p) => p.value)), axis),
      value: path[at].value,
      bars: path.map((p, i) => ({ ...p, x: columnX(i, n, W), y: plotY(p.value, axis, H) })),
      // Every fifth year, and none under the chosen one's own label.
      ticks: path
        .map((p, i) => ({ year: p.year, i, at: across(i) }))
        .filter((p) => p.year % 5 === 0 && Math.abs(p.i - at) > 4),
    };
  });
  const shift = (at) => (at < 6 ? 0 : at > 94 ? -100 : -50);
  /** A year stands under its bar: the axis' own gutter takes the first one's half. */
  const under = (at) => (at > 94 ? -75 : -50);

  /**
   * A tap or a sideways drag on the picture picks the year under it. Not on the
   * way down: a thumb that starts a scroll on the bars would change the answer.
   * The list above is the same choice by keyboard, so the picture is no tab stop.
   */
  function picks(node) {
    let from = null;
    const choose = (e) => {
      const box = node.getBoundingClientRect();
      const i = pick((e.clientX - box.left) / box.width, chart.n, "column");
      picked = chart.bars[i].year;
    };
    const down = (e) => (from = e.clientX);
    const move = (e) => {
      if (from !== null && e.buttons && Math.abs(e.clientX - from) > 6) choose(e);
    };
    const up = () => (from = null);
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", move);
    node.addEventListener("click", choose);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    return {
      destroy() {
        removeEventListener("pointerup", up);
        removeEventListener("pointercancel", up);
      },
    };
  }

  // ---- what stood beside it -------------------------------------------------
  const beside = $derived(
    rememberedFor(data, year, cityPicked || (prerender ? "" : $region), $lang)
  );
  const EVERYDAY = { bread: COPY.omBreadK, fuel: COPY.omFuelK };
  const cityName = (c, l) => (l === "bg" ? c.bgName : c.enName);
  const payUrl = (p, l) => httpUrl((l === "bg" && p.sourceUrlBg) || p.sourceUrl);
  const spans = $derived(payYears(data.euCompare, data.sectorSalary));
  const share = $derived(oldMoneyShare(headline, year));

  const index = (value, l) => number(value, 2, l);
</script>

{#snippet move(then, now, live = false)}
  <p class="move" aria-live={live ? "polite" : undefined} aria-atomic={live ? "true" : undefined}>
    <span class="was">
      <span class="when">{t(COPY.omThenK, $lang)}</span>
      <b>{then}</b>
    </span>
    <span class="to" aria-hidden="true">→</span>
    <span class="is">
      <span class="when">{t(COPY.omNowK, $lang)}</span>
      <b>{now}</b>
    </span>
  </p>
{/snippet}

<SiteHeader page="/inflacia/" tagline={COPY.omTagline} />

<main id="main" class="old wrap">
  <h1>
    <span class="l-bg">
      Калкулатор за инфлация: <span class="whole">
        на колко се равняват днес парите отпреди години
      </span>
    </span>
    <span class="l-en">
      Inflation calculator: <span class="whole">what money from years ago is worth today</span>
    </span>
  </h1>
  <p class="lede">
    <span class="l-bg">Напиши сума и година и виж на колко се равнява днес.</span>
    <span class="l-en">Type a sum and a year and see what the same costs today.</span>
    <!-- The other question the menu's word may have meant. -->
    <span class="onward"><a href={langHref("/", $lang)}>{t(COPY.omMine, $lang)}</a></span>
  </p>

  <DataLate {notice} inset />

  {#if shown && chart}
    <section class="ask-grid tool" aria-labelledby="omSaid">
      <div class="m-card ask" use:typing>
        {#if prerender}
          <!-- The boxes' places: what goes in them is the reader's. -->
          <div class="waits" aria-hidden="true">
            <span class="shape label"></span><span class="shape box"></span>
          </div>
          <div class="waits" aria-hidden="true">
            <span class="shape label"></span><span class="shape box"></span>
          </div>
          <noscript>
            <p class="nojs">
              <span class="l-bg">
                За да сметнеш своя сума, трябва JavaScript. Без него виж таблицата.
              </span>
              <span class="l-en">Your own sum needs JavaScript. Without it, see the table.</span>
            </p>
          </noscript>
          <Unloaded />
        {:else}
          <div class="field">
            <label for="omSum">{t(COPY.omSumK, $lang)}</label>
            <span class="unit first" data-u="€">
              <input
                id="omSum"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                bind:value={sumText}
                aria-invalid={note ? "true" : undefined}
                aria-describedby={note ? "omSum-note" : undefined}
              />
            </span>
            <FieldNote id="omSum-note" copy={note} />
          </div>
          <div class="field">
            <label for="omYear">{t(COPY.omYearK, $lang)}</label>
            <span class="first">
              <select
                id="omYear"
                value={year}
                onchange={(e) => (picked = Number(e.currentTarget.value))}
              >
                {#each newestFirst as y (y)}
                  <option value={y}>{t(COPY.omYear, $lang, { y: yearText(y) })}</option>
                {/each}
              </select>
            </span>
          </div>
        {/if}
      </div>

      <div class="m-card answer">
        {#if !mine}
          <ExampleLine
            said={t(COPY.omEg, $lang, { sum: ROUND_SUM })}
            to="omSum"
            yours={t(COPY.omEgYours, $lang)}
            served={prerender}
          />
        {/if}
        <div aria-live="polite" aria-atomic="true">
          <!-- The sentence ends in the figure, so it stands over it. -->
          <div class="figure">
            <span class="k" id="omSaid">
              {t(COPY.omThen, $lang, { sum: asTyped(shown.sum, $lang), y: yearText(shown.year) })}
            </span>
            <strong style:--long={money(shown.now, $lang).length}>{money(shown.now, $lang)}</strong>
          </div>
          <p>
            {t(COPY.omBack, $lang, {
              sum: asTyped(shown.sum, $lang),
              v: money(shown.then, $lang),
            })}
          </p>
          <p>
            {t(MOVED[divisionRateState(shown.pct)], $lang, {
              p: number(Math.abs(shown.pct), priceDigits(shown.pct), $lang),
            })}
          </p>
        </div>
        <p class="src">
          {t(COPY.omWhen, $lang, { y: yearText(shown.year), m: periodLong(shown.month, $lang) })}
          <a href={httpUrl(headline.api_url_index)} target="_blank" rel="noopener">
            <span class="l-bg">Евростат</span><span class="l-en">Eurostat</span>
          </a>
        </p>

        <figure class="chart path">
          <p class="ctitle" id="omPath">{t(COPY.omPathK, $lang, { sum: ROUND_SUM })}</p>
          <div class="plot">
            <div class="yaxis" aria-hidden="true">
              {#each chart.axis.values as v (v)}
                <span class="plot-tick" style="top:{tickAt(v, chart.axis)}%">{euro(v, $lang)}</span>
              {/each}
            </div>
            <svg class="pane" viewBox="0 0 {W} {H}" role="img" aria-labelledby="omPath" use:picks>
              {#each chart.axis.values as v (v)}
                <line
                  class={v === 0 ? "plot-axis" : "plot-grid"}
                  x1="0"
                  x2={W}
                  y1={plotY(v, chart.axis, H)}
                  y2={plotY(v, chart.axis, H)}
                />
              {/each}
              {#each chart.bars as bar (bar.year)}
                <rect
                  class="bar"
                  class:on={bar.year === year}
                  x={bar.x}
                  y={bar.y}
                  width={columnW(chart.n, W)}
                  height={H - bar.y}
                />
              {/each}
              <line
                class="stem"
                x1={(chart.x / 100) * W}
                x2={(chart.x / 100) * W}
                y1={(chart.y / 100) * H}
                y2={chart.bars[chart.at].y}
              />
              <rect class="plot-hit" x="0" y="0" width={W} height={H} />
            </svg>
            <div class="over" aria-hidden="true">
              <span
                class="tip"
                style="left:{chart.x}%;top:{chart.y}%;transform:translate({shift(chart.x)}%,-100%)"
              >
                {euro(chart.value, $lang)}
              </span>
            </div>
            <div class="xyears" aria-hidden="true">
              {#each chart.ticks as tick (tick.year)}
                <span
                  class="plot-tick"
                  style="left:{tick.at}%;transform:translateX({under(tick.at)}%)"
                >
                  {yearText(tick.year)}
                </span>
              {/each}
              <span
                class="plot-tick chosen"
                style="left:{chart.x}%;transform:translateX({under(chart.x)}%)"
              >
                {yearText(year)}
              </span>
            </div>
          </div>
          {#if !prerender}<p class="hint">{t(COPY.omPathHint, $lang)}</p>{/if}
        </figure>
      </div>
    </section>

    <section id="beside">
      <h2>{t(COPY.omBesideK, $lang, { y: yearText(year) })}</h2>
      <div class="things">
        {#if beside.pay}
          {@const { then, now } = beside.pay}
          <article>
            <div>
              <h3>{t(COPY.omPayK, $lang)}</h3>
              <p class="sub">{t(COPY.omPaySub, $lang)}</p>
            </div>
            {@render move(euro(then.eur, $lang), euro(now.eur, $lang))}
            <p class="src">
              <a href={payUrl(then, $lang)} target="_blank" rel="noopener">
                {#if then.eurostat}
                  <span class="l-bg">Евростат</span><span class="l-en">Eurostat</span>
                {:else}
                  <span class="l-bg">НСИ</span><span class="l-en">NSI</span>
                {/if}
              </a>, {then.eurostat
                ? t(COPY.omYearAverage, $lang, { y: then.period })
                : periodMonths(then.period, $lang)};
              <a href={payUrl(now, $lang)} target="_blank" rel="noopener">
                <span class="l-bg">НСИ</span><span class="l-en">NSI</span>
              </a>, {periodMonths(now.period, $lang)}{now.preliminary
                ? t(COPY.srcPrelim, $lang)
                : ""}
            </p>
          </article>
        {/if}
        {#if beside.home}
          {@const home = beside.home}
          <article>
            <div>
              <h3>{t(COPY.omHomeK, $lang)}</h3>
              <div class="where">
                {#if beside.cities.length > 1 && !prerender}
                  <select
                    aria-label={t(COPY.omHomeCity, $lang)}
                    value={home.code}
                    onchange={(e) => (cityPicked = e.currentTarget.value)}
                  >
                    {#each beside.cities as c (c.code)}
                      <option value={c.code}>{cityName(c, $lang)}</option>
                    {/each}
                  </select>
                {:else}
                  <span class="only">{cityName(home, $lang)}</span>
                {/if}
                <span class="sub">{t(COPY.omHomeSub, $lang)}</span>
              </div>
            </div>
            {@render move(euro(home.then, $lang), euro(home.now, $lang), true)}
            <p class="src">
              <a href={httpUrl(home.sourceUrl)} target="_blank" rel="noopener">
                <span class="l-bg">имот.bg</span><span class="l-en">imot.bg</span>
              </a>, {t(COPY.omYear, $lang, { y: yearText(year) })}; {dateShort(
                home.pageDate,
                $lang
              )}
            </p>
          </article>
        {/if}
        {#each beside.everyday as thing (thing.key)}
          <article>
            <div>
              <h3>{t(EVERYDAY[thing.key], $lang)}</h3>
              <p class="sub">{t(COPY.omPerEuro, $lang, { v: euro(1, $lang) })}</p>
            </div>
            {@render move(euro(1, $lang), euro(thing.now, $lang, 2))}
            <p class="src">
              <a href={httpUrl(thing.apiUrl)} target="_blank" rel="noopener">
                <span class="l-bg">Евростат</span><span class="l-en">Eurostat</span>
              </a>, {periodLong(`${year}-12`, $lang)}; {periodLong(thing.month, $lang)}
            </p>
          </article>
        {/each}
      </div>
    </section>

    <OldMoneyShare {share} remembered={beside} {prerender} />

    <section id="how">
      <h2>{t(COPY.omHowK, $lang)}</h2>
      <details>
        <summary class="disclose">
          <span class="dc-caret" aria-hidden="true">›</span>{t(COPY.omTableK, $lang)}
        </summary>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="scroll" role="region" tabindex="0" aria-label={t(COPY.omTableK, $lang)}>
          <table class="fig-table">
            <thead>
              <tr>
                <th scope="col">{t(COPY.omTableYear, $lang)}</th>
                <th scope="col" class="num">{t(COPY.omTableNow, $lang, { sum: ROUND_SUM })}</th>
                <th scope="col" class="num">{t(COPY.omTableThen, $lang, { sum: ROUND_SUM })}</th>
              </tr>
            </thead>
            <tbody>
              {#each newestFirst as y (y)}
                {@const row = oldMoney(headline, ROUND_SUM, y)}
                <tr class:mark={y === year}>
                  <th scope="row">{yearText(y)}</th>
                  <td class="num">{euro(row.now, $lang, 2)}</td>
                  <td class="num">{euro(row.then, $lang, 2)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </details>
      <details id="method">
        <summary class="disclose">
          <span class="dc-caret" aria-hidden="true">›</span>
          <span class="l-bg">Откъде са числата</span>
          <span class="l-en">Where the figures come from</span>
        </summary>
        <ul>
          <li>
            <span class="l-bg">
              <b>Цените.</b> Евростат следи всеки месец колко струва това, което купуват
              домакинствата в България, и го записва с едно число, наречено индекс. За декември
              {yearText(year)} г. то е {index(headline.index_by_year[year], "bg")}, за {periodLong(
                shown.month,
                "bg"
              )} е {index(headline.latest_index.value, "bg")}. Делим второто на първото и умножаваме
              по сумата. Това е средното за всички, а твоите покупки са други. Сметката е наша и
              Евростат не отговаря за нея.
              <a href={httpUrl(headline.api_url_index)} target="_blank" rel="noopener">провери</a>
            </span>
            <span class="l-en">
              <b>Prices.</b> Every month Eurostat tracks the cost of what households in Bulgaria buy
              and records it as a single number, called an index. For December {yearText(year)} it is
              {index(headline.index_by_year[year], "en")}, and for {periodLong(shown.month, "en")} it
              is {index(headline.latest_index.value, "en")}. We divide the second by the first and
              multiply by the sum. It is the average for everyone, and what you buy is different.
              The arithmetic is ours and Eurostat bears no responsibility for it.
              <a href={httpUrl(headline.api_url_index)} target="_blank" rel="noopener">check it</a>
            </span>
          </li>
          <li>
            <span class="l-bg">
              <b>Защо от {yearText(years[0])} г.</b> На 5&nbsp;юли 1999&nbsp;г. 1000 стари лева станаха
              1 нов, а две години по-рано цените скачаха в пъти. При сума отпреди това лесно можеш да
              сбъркаш с три нули.
            </span>
            <span class="l-en">
              <b>Why from {yearText(years[0])}.</b> On 5&nbsp;July 1999, 1,000 old leva became 1 new lev,
              and two years earlier prices were rising several times over. With a sum from before then,
              it is easy to be out by three zeros.
            </span>
          </li>
          <li>
            <span class="l-bg">
              <b>Всичко е в евро,</b> и за годините, когато плащахме в левове: 1&nbsp;€ е {number(
                LEVA_PER_EURO,
                5,
                "bg"
              )} лева.
            </span>
            <span class="l-en">
              <b>Everything is in euros,</b> including the years when Bulgaria paid in leva: €1 is {number(
                LEVA_PER_EURO,
                5,
                "en"
              )} leva.
            </span>
          </li>
          {#if spans}
            <li>
              <span class="l-bg">
                <b>Заплатата.</b> До {yearText(spans.full)} г. е средната на Евростат за пълен работен
                ден, от {yearText(spans.from)} до {yearText(spans.to)} г. е тази, с която Евростат сравнява
                заплатите в ЕС, а от {yearText(spans.nsi)} г. е на НСИ. Трите се смятат малко различно,
                затова малка промяна около {yearText(spans.from)} и {yearText(spans.nsi)} г. може да идва
                само от това.
              </span>
              <span class="l-en">
                <b>Pay.</b> Up to {yearText(spans.full)} it is Eurostat's average for full-time work.
                From {yearText(spans.from)} to {yearText(spans.to)} it is the average Eurostat uses to
                compare pay across the EU, and from {yearText(spans.nsi)} it is the one from the National
                Statistical Institute (NSI). The three are worked out slightly differently, so a small
                change around {yearText(spans.from)} or {yearText(spans.nsi)} may come from that alone.
              </span>
            </li>
          {/if}
          <li>
            <span class="l-bg">
              <b>Жилището.</b> Цените са от обявите в имот.bg, а не от сделките. Подреждаме кварталите
              по средната им цена и взимаме този по средата.
            </span>
            <span class="l-en">
              <b>The home.</b> Asking prices from the listings on imot.bg, not what homes sold for. We
              take the middle one of the districts' averages.
            </span>
          </li>
          <li>
            <span class="l-bg">
              <b>Хлябът и горивото.</b> Нямаме официална цена на един хляб за {yearText(year)} г. Знаем
              само с колко се е променила цената му, затова тръгваме от 1&nbsp;€.
            </span>
            <span class="l-en">
              <b>Bread and fuel.</b> We have no official price of a loaf for {yearText(year)}. We
              know only how much its price has changed, so we start from €1.
            </span>
          </li>
        </ul>
      </details>
    </section>
  {/if}

  <NextQuestions from="oldmoney" />
</main>

<SiteFooter page="oldmoney" />

<style>
  #beside,
  #how {
    margin-top: 40px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }

  /* The question keeps to its own line rather than break after its first word. */
  .whole {
    display: inline-block;
  }
  .lede {
    max-width: 46rem;
  }
  /* In a line of the sentence and not on one of its own. */
  .lede .onward a {
    display: inline-block;
    padding-bottom: 0;
    font-size: inherit;
  }

  /* ---- the tool ---------------------------------------------------------- */
  /* Half a phone each; the ask column of a desk is too narrow for the pair. */
  .ask {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    align-items: start;
  }
  .answer {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
  }
  .answer p {
    margin: 0 0 8px;
    line-height: 1.5;
    color: var(--ink-2);
  }
  .answer .figure {
    container-type: inline-size;
    margin-bottom: 10px;
  }
  /* On one line whatever was typed: past the card's width a million's «€» stood
     on a line of its own. 0.55em is the widest a character of a sum comes to.
     Asked for first, because a declaration that holds a var() is refused too
     late for the size above it: Safari 15 drew the answer as body text. */
  @supports (width: 1cqi) {
    .answer .figure strong {
      font-size: min(var(--fs-hero), calc(100cqi / (0.55 * var(--long))));
      white-space: nowrap;
    }
  }
  .answer .src {
    margin: 0;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .path {
    min-width: 0;
    margin: 22px 0 0;
  }
  .chart .ctitle {
    margin-bottom: 26px;
    font-size: var(--fs-meta);
    font-weight: 600;
  }
  .path .pane {
    grid-row: 1;
    /* A thumb still scrolls the page from here; only sideways is the year's. */
    touch-action: pan-y;
    cursor: pointer;
  }
  .bar {
    fill: var(--control-line);
    opacity: 0.7;
  }
  .bar.on {
    fill: var(--ink);
    opacity: 1;
  }
  .stem {
    stroke: var(--ink);
    vector-effect: non-scaling-stroke;
  }
  .over {
    grid-area: 1 / 2;
    position: relative;
    pointer-events: none;
  }
  .tip {
    position: absolute;
    padding-bottom: 4px;
    font-size: var(--fs-meta);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
    white-space: nowrap;
    color: var(--ink);
  }
  .xyears .chosen {
    font-weight: 600;
    color: var(--ink);
  }
  .hint {
    margin: 8px 0 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* The answer's words and its picture beside each other, in its own card. */
  @media screen and (min-width: 64em) {
    .ask {
      grid-template-columns: minmax(0, 1fr);
    }
    .answer {
      grid-template-columns: minmax(0, 17rem) minmax(0, 1fr);
      grid-template-rows: auto auto 1fr;
      column-gap: 32px;
    }
    .answer > * {
      grid-column: 1;
    }
    .answer > .path {
      grid-area: 1 / 2 / span 3;
      margin-top: 0;
    }
  }

  /* ---- what stood beside it ---------------------------------------------- */
  /* On a phone the names stand left and the figures right, a row a thing; with
     room for two or four abreast each is a tile. */
  .things {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0 28px;
    border-bottom: 1px solid var(--line);
  }
  /* Wrapping, so that at twice the text size the figures go under the name. */
  article {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    min-width: 0;
    padding: 12px 0;
    border-top: 1px solid var(--line);
  }
  article > div {
    flex: 1 1 8rem;
    min-width: 0;
  }
  article .src {
    margin: 0;
    flex: 1 0 100%;
  }
  @media screen and (min-width: 40em) {
    .things {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      row-gap: 26px;
      border-bottom: 0;
    }
    article {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      /* One row for every tile's name, so the figures stand level under them. */
      grid-row: span 3;
      grid-template-rows: auto auto 1fr;
      grid-template-rows: subgrid;
      row-gap: 10px;
      padding-bottom: 0;
      border-top: 2px solid var(--ink);
    }
  }
  @media screen and (min-width: 70em) {
    .things {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  h3 {
    margin: 0;
    font-size: var(--fs-lead);
    font-weight: 600;
    line-height: 1.35;
    color: var(--ink);
  }
  .sub {
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.5;
    color: var(--muted);
  }
  .where {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
  }
  .where select {
    max-width: 100%;
    min-height: 28px;
    padding: 2px 6px;
    font: inherit;
    font-size: var(--fs-lead);
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
  }
  .only {
    font-size: var(--fs-small);
    color: var(--ink);
  }
  @media (pointer: coarse) {
    .where select {
      min-height: 44px;
    }
  }
  .move {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0 12px;
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  .was,
  .is {
    display: flex;
    flex-direction: column;
  }
  .when {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .move b {
    font-size: var(--fs-h3);
    line-height: 1.2;
    white-space: nowrap;
    color: var(--ink-2);
  }
  .move .is b {
    color: var(--ink);
  }
  /* Level with the figures, one line under the words over them. */
  .to {
    margin-top: 1.5rem;
    color: var(--muted);
  }

  /* ---- how --------------------------------------------------------------- */
  details {
    max-width: var(--col);
    margin: 0 0 12px;
  }
  details[open] {
    margin-bottom: 22px;
  }
  details ul {
    max-width: var(--measure);
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
  }
  details li {
    padding: 9px 0;
    border-bottom: 1px solid var(--rule);
    font-size: var(--fs-meta);
    line-height: 1.55;
    color: var(--ink-2);
  }
  li b {
    color: var(--ink);
  }
  .fig-table {
    max-width: 34rem;
  }
  .fig-table thead .num {
    white-space: normal;
  }

  /* ---- the build's placeholders ------------------------------------------ */
  .shape {
    display: block;
    background: var(--paper-2);
    border-radius: var(--radius);
  }
  .label {
    width: 5rem;
    height: 15px;
    margin: 3px 0 9px;
  }
  .box {
    height: 54px;
  }
  .nojs {
    grid-column: 1 / -1;
    margin: 6px 0 0;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
</style>
