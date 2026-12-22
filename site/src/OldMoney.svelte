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
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote from "./components/FieldNote.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import OldMoneyShare from "./components/OldMoneyShare.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice } from "./lib/view/freshness.js";
  import {
    ROUND_SUM,
    moneyDigits,
    oldMoney,
    oldMoneyPath,
    oldMoneyShare,
    oldMoneyYears,
    openingYear,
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
    unreadable,
    yearText,
  } from "./lib/format.js";
  import { columnW, columnX, niceTicks, plotY, tickAt } from "./lib/plot.js";
  import { pick, placeOf } from "./lib/readout.js";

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
  const linked = $derived(prerender ? null : yearOf(location.hash, years));
  const year = $derived(years.includes(picked) ? picked : (linked ?? openingYear(years)));

  // ---- the answer -----------------------------------------------------------
  const typed = $derived(sumText.trim() ? parseAmount(sumText) : null);
  const mine = $derived(oldMoney(headline, typed, year));
  const shown = $derived(mine ?? oldMoney(headline, ROUND_SUM, year));
  const note = $derived(unreadable(sumText, parseAmount) ? COPY.fieldNotNumber : null);

  const money = (x, l) => euro(x, l, moneyDigits(x));
  /** The other way round, with the leva of a year that paid in them. */
  const back = (a, l) => {
    const then = t(COPY.omBack, l, { sum: asTyped(a.sum, l), v: money(a.then, l) });
    if (!a.thenLeva) return `${then}.`;
    const v = number(a.thenLeva, moneyDigits(a.thenLeva), l);
    return `${then} (${t(COPY.omLevaIn, l, { v })}).`;
  };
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
  const share = $derived(oldMoneyShare(headline, year));

  const index = (value, l) => number(value, 2, l);
</script>

{#snippet move(then, now)}
  <p class="move">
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
    <span class="l-bg">Колко струват днес онези пари</span>
    <span class="l-en">What that money is worth today</span>
  </h1>
  <p class="lede">
    <span class="l-bg">
      Калкулатор за инфлация: сума от {years.length ? yearText(years[0]) : "–"} г. насам, в днешни пари.
    </span>
    <span class="l-en">
      An inflation calculator: a sum from any year since {years.length ? yearText(years[0]) : "–"},
      in today's money.
    </span>
  </p>

  <DataLate {notice} inset />

  {#if shown && chart}
    <section class="m-card tool" aria-labelledby="omSaid">
      <div class="ask">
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
              <span class="l-bg">Своя сума се смята с JavaScript. Без него виж таблицата.</span>
              <span class="l-en">Your own sum needs JavaScript. Without it, see the table.</span>
            </p>
          </noscript>
        {:else}
          <div class="field">
            <label for="omSum">{t(COPY.omSumK, $lang)}</label>
            <span class="unit" data-u="€">
              <input
                id="omSum"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                bind:value={sumText}
                aria-invalid={note ? "true" : undefined}
                aria-describedby={note ? "omSum-note" : mine ? "omLeva" : undefined}
              />
            </span>
            <FieldNote id="omSum-note" copy={note} />
          </div>
          <div class="field">
            <label for="omYear">{t(COPY.omYearK, $lang)}</label>
            <select
              id="omYear"
              value={year}
              onchange={(e) => (picked = Number(e.currentTarget.value))}
            >
              {#each years.toReversed() as y (y)}
                <option value={y}>{t(COPY.omYear, $lang, { y: yearText(y) })}</option>
              {/each}
            </select>
          </div>
        {/if}
        <!-- One line, and always there: the leva come and go with the sum. -->
        <p class="aid" id="omLeva">
          {#if !mine}
            <b>{t(COPY.omEg, $lang, { sum: ROUND_SUM })}</b>
            {#if !prerender}<JumpTo to="omSum">{t(COPY.omEgYours, $lang)}</JumpTo>{/if}
          {:else if mine.sumLeva}
            {t(COPY.omLeva, $lang, { v: number(mine.sumLeva, 2, $lang) })}
          {/if}
        </p>
      </div>

      <div class="answer">
        <div aria-live="polite" aria-atomic="true">
          <p class="said" id="omSaid">
            {t(COPY.omThen, $lang, { sum: asTyped(shown.sum, $lang), y: yearText(shown.year) })}
          </p>
          <p class="big">{money(shown.now, $lang)}</p>
          <p>
            {back(shown, $lang)}
          </p>
          <p>
            {t(shown.pct < 0 ? COPY.omDown : COPY.omUp, $lang, {
              p: number(Math.abs(shown.pct), priceDigits(shown.pct), $lang),
            })}
          </p>
        </div>
        <p class="src-line">
          {t(COPY.omWhen, $lang, { y: yearText(shown.year), m: periodLong(shown.month, $lang) })}
          <a href={httpUrl(headline.source_url)} target="_blank" rel="noopener">
            <span class="l-bg">Евростат</span><span class="l-en">Eurostat</span>
          </a>
        </p>
      </div>

      <figure class="chart path">
        <p class="ctitle" id="omPath">{t(COPY.omPathK, $lang, { sum: ROUND_SUM })}</p>
        <div class="plot">
          <div class="yaxis" aria-hidden="true">
            {#each chart.axis.values as v (v)}
              <span class="plot-tick" style="top:{tickAt(v, chart.axis)}%">{euro(v, $lang)}</span>
            {/each}
          </div>
          {#if !prerender}
            <!-- The picture is this control's face: the arrows move the year for
                 a reader with no pointer, and `picks` below is the pointer's half. -->
            <input
              class="slide"
              type="range"
              min="0"
              max={chart.n - 1}
              step="1"
              value={chart.at}
              oninput={(e) => (picked = chart.bars[e.currentTarget.valueAsNumber].year)}
              aria-label={t(COPY.omYearK, $lang)}
              aria-valuetext={t(COPY.omPathAt, $lang, {
                y: yearText(year),
                v: euro(chart.value, $lang),
              })}
            />
          {/if}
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
            <p class="src-line">
              <a href={payUrl(then, $lang)} target="_blank" rel="noopener">
                {#if then.apiUrl}
                  <span class="l-bg">Евростат</span><span class="l-en">Eurostat</span>
                {:else}
                  <span class="l-bg">НСИ</span><span class="l-en">NSI</span>
                {/if}
              </a>, {then.apiUrl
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
            {@render move(euro(home.then, $lang), euro(home.now, $lang))}
            <p class="src-line">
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
            <p class="src-line">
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
              {#each years.toReversed() as y (y)}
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
              домакинствата в България. За декември {yearText(year)} г. числото им е {index(
                headline.index_by_year[year],
                "bg"
              )}, за {periodLong(shown.month, "bg")} е {index(headline.latest_index.value, "bg")}.
              Делим второто на първото и умножаваме по сумата. Сметката е наша и Евростат не
              отговаря за нея.
              <a href={httpUrl(headline.api_url_index)} target="_blank" rel="noopener">провери</a>
            </span>
            <span class="l-en">
              <b>Prices.</b> Every month Eurostat follows the cost of what households in Bulgaria
              buy. Their figure for December {yearText(year)} is {index(
                headline.index_by_year[year],
                "en"
              )}, and for {periodLong(shown.month, "en")} it is {index(
                headline.latest_index.value,
                "en"
              )}. We divide the second by the first and multiply by the sum. The arithmetic is ours
              and Eurostat bears no responsibility for it.
              <a href={httpUrl(headline.api_url_index)} target="_blank" rel="noopener">check it</a>
            </span>
          </li>
          <li>
            <span class="l-bg">
              <b>Защо от {yearText(years[0])} г.</b> На 5 юли 1999 г. 1000 стари лева станаха 1 нов, а
              две години по-рано цените скачаха в пъти. При сума отпреди това е лесно да сбъркаш хиляда
              пъти.
            </span>
            <span class="l-en">
              <b>Why from {yearText(years[0])}.</b> On 5 July 1999, 1,000 old leva became 1 new lev, and
              two years earlier prices were multiplying. A sum from before that is easily wrong a thousandfold.
            </span>
          </li>
          <li>
            <span class="l-bg">
              <b>Заплатата.</b> До 2007 г. е средната на Евростат за пълен работен ден, от 2008 до 2019
              г. е тази, с която Евростат сравнява заплатите в ЕС, а от 2020 г. е на НСИ. Мерят почти
              едно и също, затова малка разлика около 2008 и 2020 г. не е непременно истинска.
            </span>
            <span class="l-en">
              <b>Pay.</b> To 2007 it is Eurostat's average for full-time work, from 2008 to 2019 the one
              Eurostat compares pay across the EU with, and from 2020 NSI's. They measure almost the same
              thing, so a small step around 2008 or 2020 need not be a real one.
            </span>
          </li>
          <li>
            <span class="l-bg">
              <b>Жилището.</b> Искани цени от обявите в имот.bg, а не цени по сделки. Взимаме средата
              между средните цени на кварталите.
            </span>
            <span class="l-en">
              <b>The home.</b> Asking prices from the listings on imot.bg, not what homes sold for. We
              take the middle one of the neighbourhoods' averages.
            </span>
          </li>
          <li>
            <span class="l-bg">
              <b>Хлябът и горивото.</b> Никой не публикува колко е струвал един хляб през {yearText(
                year
              )} г. Знае се само колко е поскъпнал, затова тръгваме от 1&nbsp;€.
            </span>
            <span class="l-en">
              <b>Bread and fuel.</b> Nobody publishes what a loaf cost in {yearText(year)}. What is
              known is how much dearer it has become, so we start from €1.
            </span>
          </li>
        </ul>
      </details>
    </section>

    <p class="onward">
      <span class="l-bg">Това е средното за всички. Твоите покупки са други.</span>
      <span class="l-en">This is the average for everyone. What you buy is different.</span>
      <a class="tap" href={langHref("/", $lang)}>
        <span class="l-bg">Сметни своята инфлация →</span>
        <span class="l-en">Work out your own inflation →</span>
      </a>
    </p>
  {/if}
</main>

<SiteFooter page="oldmoney" />

<style>
  .old {
    padding-bottom: 48px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h1 {
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.12;
    letter-spacing: -0.018em;
    margin: 28px 0 8px;
  }
  .lede {
    font-size: var(--fs-lead);
    color: var(--ink-2);
    max-width: var(--measure);
    margin: 0 0 16px;
  }
  h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    letter-spacing: -0.012em;
    margin: 0 0 14px;
    color: var(--ink);
  }
  #beside,
  #how {
    margin-top: 40px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }

  /* ---- the tool ---------------------------------------------------------- */
  /* On a desk the picture stands beside the question and its answer; on a phone
     it comes after both. */
  .tool {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: 18px;
  }
  .ask {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 12px;
    align-items: start;
  }
  .ask :is(input, select) {
    min-height: max(2.625rem, 44px);
  }
  .aid {
    grid-column: 1 / -1;
    min-height: 1.4em;
    margin: 8px 0 0;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--muted);
  }
  .aid b {
    color: var(--ink);
  }
  .answer p {
    margin: 0 0 8px;
    line-height: 1.5;
    color: var(--ink-2);
  }
  .answer .said {
    margin-bottom: 0;
    font-size: var(--fs-strong);
    line-height: 1.4;
    color: var(--ink);
  }
  .answer .big {
    margin: 2px 0 10px;
    font-size: var(--fs-hero);
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
    color: var(--ink);
  }
  .src-line,
  .answer .src-line {
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.5;
    color: var(--muted);
  }
  .path {
    min-width: 0;
    margin: 0;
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
  .slide {
    grid-area: 1 / 2;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    pointer-events: none;
  }
  .slide:focus-visible + .pane {
    outline: 2px solid var(--real);
    outline-offset: 4px;
  }
  .over {
    grid-area: 1 / 2;
    position: relative;
    pointer-events: none;
  }
  .tip {
    position: absolute;
    padding-bottom: 4px;
    font-family: var(--mono);
    font-size: var(--fs-meta);
    font-weight: 600;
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
  @media screen and (min-width: 56em) {
    .tool {
      grid-template-columns: minmax(0, 24rem) minmax(0, 1fr);
      grid-template-rows: auto 1fr;
      column-gap: 40px;
      padding: 24px;
    }
    .path {
      grid-area: 1 / 2 / span 2;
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
  article .src-line {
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
  .onward {
    margin: 30px 0 0;
    color: var(--ink-2);
  }
  .onward a,
  .src-line a,
  li a {
    color: var(--real-ink);
    text-decoration: none;
    border-bottom: 1px solid var(--real-soft);
  }
  /* A line that breaks inside the link would stretch its tap area past the page. */
  .onward a {
    display: inline-block;
  }
  .onward a:hover,
  .src-line a:hover,
  li a:hover {
    border-bottom-color: var(--real);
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
    margin: 3px 0 6px;
  }
  .box {
    height: 42px;
  }
  .nojs {
    grid-column: 1 / -1;
    margin: 6px 0 0;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
</style>
