<script>
  /**
   * `/market/<code>/` — one city's property prices, generated for every city
   * `city_price.json` carries (`scripts/city-pages.mjs`).
   *
   * The first screen is the answer and the way out of it: the price, its move,
   * the rank, the years of pay and the payment, then the other 26 cities and
   * the sections one tap away. Method waits in «Как е сметнато»; a caveat
   * that changes how a figure reads goes before or beside that figure.
   *
   * The one control is the city to compare with, and every option is a city
   * from the payload: nothing a reader types reaches this page (P2). Which
   * figure feeds which line is `view/city.js`.
   */
  import { onMount } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import LimitsNote from "./lib/LimitsNote.svelte";
  import CityMove from "./lib/CityMove.svelte";
  import WhenNext from "./lib/WhenNext.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import {
    cityCompare,
    cityHead,
    cityHref,
    cityPage,
    cityRoster,
    compareDefault,
  } from "./lib/view/city.js";
  import {
    dateShort,
    euro,
    httpUrl,
    integer,
    number,
    percentShare,
    percentSigned,
    periodLong,
  } from "./lib/format.js";
  import { columnW, columnX, niceTicks, plotY, sparkY, tickAt, yearTicks } from "./lib/plot.js";
  import { scrollCue } from "./lib/scrollCue.js";

  const { payloads = null, servedLang = null, code = "" } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  // Both from the reader's clock, so both wait for the mount: the build's day
  // is not theirs (`Credit.svelte` says the same of its limits).
  let notice = $state(null);
  let today = $state("");

  onMount(async () => {
    if (!payloads) data = await loadAll("city");
    notice = dataNotice({ age: dataAge(data, payloadsFor("city")), ready: true });
    today = sofiaDay(Date.now());
  });

  const page = $derived(cityPage(data, code, today));
  const roster = $derived(cityRoster(data.cityPrice ?? null));
  const head = $derived(page ? cityHead(page, $lang) : null);
  const name = $derived(page ? ($lang === "en" ? page.enName : page.bgName) : "");
  const where = $derived(page ? page.in[$lang] : "");
  const nameOf = (row) => ($lang === "en" ? row.enName : row.bgName);
  const href = (path) => langHref(path, $lang);

  // The comparison opens on the capital (or, on the capital's page, the next
  // city), so the prerendered page carries a whole one; picking another is
  // the page's only control.
  let picked = $state("");
  const vsCode = $derived(picked || compareDefault(roster, code));
  const other = $derived(vsCode ? cityPage(data, vsCode, today) : null);
  const compared = $derived(cityCompare(page, other));

  const eur = (x) => euro(x, $lang);
  const pct = (x) => percentSigned(x, 1, $lang);
  const fmt = (x, d = 1) => number(x, d, $lang);
  const share = (x) => percentShare(x, 0, $lang);
  const at = (p) => periodLong(p, $lang);
  // A unit stays on the line of the number it measures: «70 кв. м» broke
  // before its «м» in a tile 150px wide.
  const tight = (s) =>
    String(s).replaceAll(" кв. м", "\u00a0кв.\u00a0м").replaceAll(" m²", "\u00a0m²");

  /** The chart's box, in its own units, and the sparkline's. */
  const CH_W = 600,
    CH_H = 220,
    SP_W = 120,
    SP_H = 34;
  const yOf = (v, s) => plotY(v, s, CH_H);
  const spY = (v, s) => sparkY(v, s, SP_H);
  const sparkPath = (points, s) =>
    points
      .map(
        (p, i) =>
          `${i ? "L" : "M"}${((SP_W * i) / Math.max(1, points.length - 1)).toFixed(2)} ${spY(p.value, s).toFixed(2)}`
      )
      .join(" ");

  const history = $derived(page?.history ?? null);
  const series = $derived(history?.series ?? { points: [], min: 0, max: 0 });
  const axis = $derived(niceTicks(0, series.max, 4));
  // `yearTicks` places a year where a LINE's point is; a column's centre is
  // half a column in from that, so each tick is moved onto its own column.
  const ticks = $derived(
    yearTicks(series, CH_W).map((tick) => {
      const n = series.points.length;
      const i = series.points.findIndex((p) => p.period === tick.year);
      return {
        year: tick.year,
        at: ((columnX(i, n, CH_W) + columnW(n, CH_W) / 2) / CH_W) * 100,
      };
    })
  );
  const paySeries = $derived.by(() => {
    const points = (page?.pay?.points ?? []).map((p) => ({
      period: String(p.year),
      value: p.value,
    }));
    return { points, min: 0, max: Math.max(0, ...points.map((p) => p.value)) };
  });
  // The neighbours' window, and the city at the middle of the ranking when
  // there is one (an odd count); with an even count the median is between two.
  const medianCity = $derived(
    page?.standing ? roster.rows.find((r) => r.eurPerM2 === page.standing.medianEurPerM2) : null
  );

  const CMP = {
    eurPerM2: { label: { bg: "Цена на кв. м", en: "Price per m²" }, show: eur },
    homePrice: {
      label: { bg: "Жилище от 70 кв. м", en: "A 70 m² home" },
      show: eur,
    },
    rank: {
      label: { bg: "Място по цена, от най-скъпия", en: "Rank by price, dearest first" },
      show: (x) => integer(x, $lang),
    },
    // Under the rank row, a bare «промяна» reads as the rank's.
    lastChange: {
      label: { bg: "Промяна в цената за година", en: "Change in the price over a year" },
      show: pct,
    },
    years: {
      label: { bg: "Години заплата за жилището", en: "Years of pay for the home" },
      show: (x) => fmt(x),
    },
    net: {
      label: { bg: "Средна нетна заплата в областта", en: "Average net pay in the oblast" },
      show: eur,
    },
    payment: { label: { bg: "Месечна вноска", en: "Monthly payment" }, show: eur },
    share: {
      label: { bg: "Вноската като дял от заплатата", en: "Payment as a share of pay" },
      show: share,
    },
    nsiPrice: {
      label: { bg: "Цени на сделките по НСИ, за година", en: "NSI sale prices, over a year" },
      show: pct,
    },
  };
</script>

<svelte:head>
  {#if head}<title>{head.title}</title>{/if}
</svelte:head>

<SiteHeader page={cityHref(code)} tagline={COPY.taglineMarket} />

<!-- A figure and what it is, hung from a rule like the tiles on /market/. -->
{#snippet tile(label, value, sub = null, source = null, of = null)}
  <div class="tile">
    <dt>{tight(label)}</dt>
    <dd class="tv">
      <span class="mono">{value}</span>{#if of}<span class="of">{of}</span>{/if}
    </dd>
    {#if sub}<dd class="ts">{tight(sub)}</dd>{/if}
    {#if source}
      <dd class="ss">
        <a href={httpUrl(source.href)} target="_blank" rel="noopener">{source.text}</a>
      </dd>
    {/if}
  </div>
{/snippet}

{#snippet spark(points, max, label)}
  {#if points.length > 2}
    {@const s = { min: 0, max }}
    <svg class="spark" viewBox="0 0 {SP_W} {SP_H}" role="img" aria-label={label}>
      <path class="plot-line" d={sparkPath(points, s)} />
      <circle
        class="plot-last"
        cx={SP_W}
        cy={spY(points[points.length - 1].value, s)}
        aria-hidden="true"
      />
    </svg>
  {/if}
{/snippet}

<main id="main" class="wrap city">
  {#if page}
    <nav class="crumbs" aria-label={t({ bg: "Къде си", en: "Where you are" }, $lang)}>
      <a class="tap" href={href("/")}>{t({ bg: "Вярно", en: "Vyarno" }, $lang)}</a>
      <span aria-hidden="true">›</span>
      <a class="tap" href={href("/market/")}>{t({ bg: "Имоти", en: "Property" }, $lang)}</a>
      <span aria-hidden="true">›</span>
      <span aria-current="page">{name}</span>
    </nav>

    <h1>{head.heading}</h1>

    <!-- The way to move, before any figure: another city in one tap from a
         list that works without scripts, and every section in one more. -->
    <CityMove
      label={t({ bg: "Градовете и разделите", en: "The cities and the sections" }, $lang)}
      pick={t({ bg: "Друг град", en: "Another city" }, $lang)}
      rows={roster.rows}
      current={code}
      links={[
        { href: "#history", label: t({ bg: "История", en: "History" }, $lang) },
        { href: "#compare", label: t({ bg: "Сравни", en: "Compare" }, $lang) },
        { href: "#pay", label: t({ bg: "Заплата", en: "Pay" }, $lang) },
        ...(page.loan ? [{ href: "#loan", label: t({ bg: "Кредит", en: "Loan" }, $lang) }] : []),
        ...(page.nsi ? [{ href: "#nsi", label: t({ bg: "Сделки", en: "Sales" }, $lang) }] : []),
        {
          href: "#method",
          label: t({ bg: "Как е сметнато", en: "How it is worked out" }, $lang),
          opens: "method",
        },
      ]}
    />

    <DataLate {notice} inset />

    <section id="now" class="now" aria-labelledby="now-h">
      <h2 id="now-h" class="vh">{t({ bg: "Накратко", en: "At a glance" }, $lang)}</h2>
      <!-- The one qualification that changes how the headline reads, so it is
           read before the figure rather than after five of them: a price in a
           listing taken for a price paid is the misreading this page invites. -->
      <p class="caveat">
        {t(
          {
            bg: "Обявената цена е тази, която продавачът иска, а не платената. Тук е цената на средния квартал, а не средна за целия град.",
            en: "An asking price is what the seller wants, not what was paid. This is the middle district's price, not an average for the whole city.",
          },
          $lang
        )}
      </p>
      <dl class="tiles">
        <div class="tile lead-tile">
          <dt>{tight(t({ bg: "Обявена цена на кв. м", en: "Asking price per m²" }, $lang))}</dt>
          <dd class="tv"><span class="mono">{eur(page.price.eurPerM2)}</span></dd>
          <dd class="ts">
            {#if history.lastChange}
              {t({ bg: "{p} спрямо {y} г.", en: "{p} on {y}" }, $lang, {
                p: pct(history.lastChange.pct),
                y: history.lastChange.year - 1,
              })}
            {:else}
              <!-- Not «без промяна»: the price did move, and a page too young
                   for a trend says it shows none rather than that there is none. -->
              {t(
                {
                  bg: "промяната не е показана: данните започват от {y} г.",
                  en: "change not shown: the data start in {y}",
                },
                $lang,
                { y: history.years[0]?.year ?? "" }
              )}
            {/if}
          </dd>
          <dd class="sp">
            {@render spark(
              series.points,
              series.max,
              t(
                {
                  bg: "Цената на кв. м по години, от {a} до {b}",
                  en: "The price per m² year by year, from {a} to {b}",
                },
                $lang,
                { a: series.from ?? "", b: series.to ?? "" }
              )
            )}
          </dd>
          <dd class="ss">
            <a href={httpUrl(page.price.sourceUrl)} target="_blank" rel="noopener">
              {t(COPY.howSrc, $lang, {
                s: $lang === "en" ? "imot.bg" : "имот.bg",
                p: dateShort(page.price.pageDate, $lang),
              })}
            </a>
          </dd>
        </div>
        {#if page.standing}
          <!-- Which end is first, said in the label: «1 от 27» alone reads as
               best as easily as dearest. The gap to the middle in words, since
               a signed «+89,9%» under a price reads as a rise. -->
          {@const vs = page.standing.vsMedianPct}
          {@render tile(
            t(
              {
                bg: "Място по цена на кв. м, от най-скъпия",
                en: "Rank by price per m², dearest first",
              },
              $lang
            ),
            integer(page.standing.rank, $lang),
            vs === null
              ? null
              : t(
                  Math.round(Math.abs(vs) * 10) === 0
                    ? { bg: "по средата на класацията", en: "mid-table" }
                    : vs > 0
                      ? {
                          bg: "с {p} по-скъпо от града по средата на класацията",
                          en: "{p} dearer than the mid-table city",
                        }
                      : {
                          bg: "с {p} по-евтино от града по средата на класацията",
                          en: "{p} cheaper than the mid-table city",
                        },
                  $lang,
                  { p: percentShare(Math.abs(vs), 1, $lang) }
                ),
            null,
            t({ bg: " от {n}", en: " of {n}" }, $lang, { n: page.standing.count })
          )}
        {/if}
        {#if page.pay}
          <div class="tile">
            <dt>
              {tight(
                t({ bg: "Години заплата за {m} кв. м", en: "Years of pay for {m} m²" }, $lang, {
                  m: page.pay.m2,
                })
              )}
            </dt>
            <dd class="tv"><span class="mono">{fmt(page.pay.years)}</span></dd>
            <!-- What the years assume (all of the pay, nothing spent) and whose pay
                 it is; the scope and the place apart, as on the people tile below. -->
            <dd class="ts">
              {t(
                {
                  bg: "всяко евро от средната нетна заплата в цялата област · {r}",
                  en: "every euro of the average net pay for the whole oblast · {r}",
                },
                $lang,
                { r: $lang === "en" ? page.pay.regionEn : page.pay.regionBg }
              )}
            </dd>
            <dd class="sp">
              {@render spark(
                paySeries.points,
                paySeries.max,
                t(
                  {
                    bg: "Години заплата за жилището, от {a} до {b}",
                    en: "Years of pay for the home, from {a} to {b}",
                  },
                  $lang,
                  { a: paySeries.points[0]?.period ?? "", b: paySeries.points.at(-1)?.period ?? "" }
                )
              )}
            </dd>
            <dd class="ss">
              <a
                href={httpUrl($lang === "en" ? page.pay.wageUrl : page.pay.wageUrlBg)}
                target="_blank"
                rel="noopener"
              >
                {t(COPY.howSrc, $lang, { s: t(COPY.srcNsi, $lang), p: at(page.pay.refPeriod) })}
              </a>
            </dd>
          </div>
        {/if}
        {#if page.loan}
          <!-- Nobody's loan: an example, and the pay it is measured against is
               the област's average. «Поносима» is `/credit/`'s word for the line. -->
          {@render tile(
            t({ bg: "Вноска по примерен кредит", en: "Payment on an example loan" }, $lang),
            eur(page.loan.payment),
            page.loan.afford
              ? t(
                  {
                    bg: "{s} от средната нетна заплата; поносима е до {c}",
                    en: "{s} of the average net pay; bearable up to {c}",
                  },
                  $lang,
                  { s: share(page.loan.afford.sharePct), c: share(page.loan.afford.capPct) }
                )
              : null,
            {
              href: page.loan.rate.sourceUrl,
              text: t(COPY.howSrc, $lang, {
                s: t({ bg: "ЕЦБ", en: "ECB" }, $lang),
                p: at(page.loan.rate.refPeriod),
              }),
            }
          )}
        {/if}
        {#if page.people}
          {@const p = page.people}
          <!-- The област's people, never the city's: the scope in the label and
               the place in its own slot, as `COPY.statRegionSrc` argues, since
               "Sofia oblast" is what this site calls Софийска област. -->
          <div class="tile">
            <dt>
              {t(
                { bg: "Хора в цялата област · {r}", en: "People in the whole oblast · {r}" },
                $lang,
                { r: $lang === "en" ? p.regionEn : p.regionBg }
              )}
            </dt>
            <dd class="tv"><span class="mono">{integer(p.population, $lang)}</span></dd>
            <dd class="ts">
              {t({ bg: "на 1 януари {y} г.", en: "on 1 January {y}" }, $lang, {
                y: p.year,
              })}{#if p.changePct !== null}{t(
                  { bg: ", {c} спрямо {f} г.", en: ", {c} on {f}" },
                  $lang,
                  { c: pct(p.changePct), f: p.from }
                )}{/if}
            </dd>
            <dd class="ss">
              <a href={httpUrl(p.sourceUrl)} target="_blank" rel="noopener">
                {t(COPY.howSrc, $lang, { s: t(COPY.srcEurostat, $lang), p: at(p.year) })}
              </a>
              {#if p.apiUrl}
                <a href={httpUrl(p.apiUrl)} target="_blank" rel="noopener">
                  {t(COPY.mktSrcQuery, $lang)} ↗
                </a>
              {/if}
            </dd>
            <dd class="to">
              <a href="{href('/market/')}#people">
                {t({ bg: "Всички области →", en: "Every oblast →" }, $lang)}
              </a>
            </dd>
          </div>
        {/if}
      </dl>
      {#if page.nsi && Number.isFinite(page.nsi.pricePct)}
        <!-- The six cities НСИ publish get the paid price's move beside the
             asked one, on the first screen; the section has the rest. -->
        <p class="nsi-line">
          <a href="#nsi">
            {t(
              {
                bg: "По НСИ цените на продадените жилища {w}: {p} за година ({q})",
                en: "By NSI, the prices homes sold at {w}: {p} over a year ({q})",
              },
              $lang,
              { w: where, p: pct(page.nsi.pricePct), q: at(page.nsi.pricePeriod) }
            )}
          </a>
        </p>
      {/if}
    </section>

    <section id="history">
      <h2>{t({ bg: "Цената по години", en: "The price year by year" }, $lang)}</h2>
      {#if !history.trendPublishable && history.years.length}
        <p class="note">
          {t(
            {
              bg: "Данните за {c} започват от {y} г. Промяна показваме само при поне пет поредни години, затова тук са само цените.",
              en: "The data for {c} start in {y}. We show a change only once there are five years in a row, so here are the prices alone.",
            },
            $lang,
            { c: name, y: history.years[0].year }
          )}
        </p>
      {/if}
      {#if series.points.length > 1}
        <figure class="chart">
          <div class="plot">
            <div class="yaxis" aria-hidden="true">
              {#each axis.values as v (v)}
                <span class="plot-tick" style="top:{tickAt(v, axis).toFixed(2)}%">
                  {v === 0 ? "0" : eur(v)}
                </span>
              {/each}
            </div>
            <svg
              class="pane"
              viewBox="0 0 {CH_W} {CH_H}"
              role="img"
              aria-label={t(
                {
                  bg: "Обявената цена на кв. м {w}, по години от {a} до {b}: от {lo} до {hi}, последно {last}.",
                  en: "The asking price per m² {w}, year by year from {a} to {b}: from {lo} to {hi}, latest {last}.",
                },
                $lang,
                {
                  w: where,
                  a: series.from,
                  b: series.to,
                  lo: eur(series.trough?.value),
                  hi: eur(series.peak?.value),
                  last: eur(series.latest?.value),
                }
              )}
            >
              {#each axis.values as v (v)}
                {#if v !== 0}
                  <line class="plot-grid" x1="0" y1={yOf(v, axis)} x2={CH_W} y2={yOf(v, axis)} />
                {/if}
              {/each}
              {#each series.points as p, i (p.period)}
                <rect
                  class="plot-bar"
                  class:newest={i === series.points.length - 1}
                  x={columnX(i, series.points.length, CH_W)}
                  y={yOf(p.value, axis)}
                  width={columnW(series.points.length, CH_W)}
                  height={Math.max(0.8, yOf(0, axis) - yOf(p.value, axis))}
                >
                  <title>{p.period}: {eur(p.value)}</title>
                </rect>
              {/each}
              <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
            </svg>
            <div class="xyears" aria-hidden="true">
              {#each ticks as tick (tick.year)}
                <span
                  class="plot-tick"
                  style="left:{tick.at.toFixed(2)}%; transform: translateX({tick.at <= 3
                    ? '0'
                    : tick.at >= 90
                      ? '-100%'
                      : '-50%'})"
                >
                  {tick.year}
                </span>
              {/each}
            </div>
          </div>
        </figure>
      {/if}
      <p class="ss tsrc">
        <a href={httpUrl(page.price.sourceUrl)} target="_blank" rel="noopener">
          {t(COPY.howSrc, $lang, {
            s: $lang === "en" ? "imot.bg" : "имот.bg",
            p: `${series.from ?? ""}–${series.to ?? ""}`,
          })}
        </a>
      </p>
      <details class="numbers">
        <summary>
          {t({ bg: "Всички {n} години в таблица", en: "All {n} years as a table" }, $lang, {
            n: history.years.length,
          })}
        </summary>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          class="scroll"
          role="region"
          tabindex="0"
          aria-label={t({ bg: "Цената по години", en: "The price year by year" }, $lang)}
          use:scrollCue
        >
          <table class="fig-table">
            <caption>
              {t(
                {
                  bg: "Обявена цена на кв. м {w}, среден квартал, по години",
                  en: "Asking price per m² {w}, middle district, by year",
                },
                $lang,
                { w: where }
              )}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t({ bg: "Година", en: "Year" }, $lang)}</th>
                <th scope="col" class="num">
                  {t({ bg: "Цена на кв. м", en: "Price per m²" }, $lang)}
                </th>
                {#if history.trendPublishable}
                  <th scope="col" class="num">
                    {t({ bg: "За година", en: "Over a year" }, $lang)}
                  </th>
                {/if}
                <th scope="col" class="num">{t({ bg: "Квартали", en: "Districts" }, $lang)}</th>
              </tr>
            </thead>
            <tbody>
              {#each [...history.years].reverse() as y (y.year)}
                <tr>
                  <th scope="row" class="mono">{y.year}</th>
                  <td class="num mono">{eur(y.eurPerM2)}</td>
                  {#if history.trendPublishable}
                    <td class="num mono">{y.changePct === null ? "" : pct(y.changePct)}</td>
                  {/if}
                  <td class="num mono">{y.districts ?? ""}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </details>
    </section>

    {#if page.standing}
      {@const s = page.standing}
      <section id="compare">
        <h2>{t({ bg: "Сравни с другите градове", en: "Against the other cities" }, $lang)}</h2>
        <p class="lead">
          {t(
            {
              bg: "Най-скъп е квадратният метър {top}: {topP}. Най-евтин е {low}: {lowP}.",
              en: "The dearest square metre is {top}: {topP}. The cheapest is {low}: {lowP}.",
            },
            $lang,
            {
              top: cityPage(data, s.dearest.code)?.in[$lang] ?? nameOf(s.dearest),
              topP: eur(s.dearest.eurPerM2),
              low: cityPage(data, s.cheapest.code)?.in[$lang] ?? nameOf(s.cheapest),
              lowP: eur(s.cheapest.eurPerM2),
            }
          )}
          {#if medianCity}
            {t(
              {
                bg: "По средата на класацията е {m} с {mP}.",
                en: "Mid-table is {m}, at {mP}.",
              },
              $lang,
              { m: nameOf(medianCity), mP: eur(medianCity.eurPerM2) }
            )}
          {/if}
        </p>

        {#if other && compared.length}
          <div class="pick">
            <label for="vs-city">
              {t({ bg: "Сравни {c} с", en: "Compare {c} with" }, $lang, { c: name })}
            </label>
            <select id="vs-city" value={vsCode} onchange={(e) => (picked = e.currentTarget.value)}>
              {#each roster.rows.filter((r) => r.code !== code) as row (row.code)}
                <option value={row.code} selected={row.code === vsCode}>{nameOf(row)}</option>
              {/each}
            </select>
          </div>
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div
            class="scroll"
            role="region"
            tabindex="0"
            aria-label={t({ bg: "Двата града", en: "The two cities" }, $lang)}
            use:scrollCue
          >
            <table class="fig-table vs">
              <caption>
                {t({ bg: "{a} и {b}, едно до друго", en: "{a} and {b}, side by side" }, $lang, {
                  a: name,
                  b: $lang === "en" ? other.enName : other.bgName,
                })}
              </caption>
              <thead>
                <tr>
                  <td></td>
                  <th scope="col" class="num">{name}</th>
                  <th scope="col" class="num">
                    <a href={href(cityHref(other.code))}>
                      {$lang === "en" ? other.enName : other.bgName}
                    </a>
                  </th>
                </tr>
              </thead>
              <tbody>
                {#each compared as row (row.key)}
                  <tr>
                    <th scope="row">{t(CMP[row.key].label, $lang)}</th>
                    <td class="num mono">{CMP[row.key].show(row.a)}</td>
                    <td class="num mono">{CMP[row.key].show(row.b)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          class="scroll"
          role="region"
          tabindex="0"
          aria-label={t({ bg: "Съседите по цена", en: "The nearest by price" }, $lang)}
          use:scrollCue
        >
          <table class="fig-table near">
            <caption>
              {t(
                {
                  bg: "Съседните по цена на кв. м градове, по имот.bg, свалени на {d}",
                  en: "The nearest cities by price per m², from imot.bg, fetched on {d}",
                },
                $lang,
                { d: dateShort(page.price.asOf, $lang) }
              )}
              <br />
              <WhenNext lang={$lang} />
            </caption>
            <thead>
              <tr>
                <th scope="col" class="num">№</th>
                <th scope="col">{t(COPY.mktColCity, $lang)}</th>
                <th scope="col" class="num">
                  {t({ bg: "Цена на кв. м", en: "Price per m²" }, $lang)}
                </th>
                <th scope="col" class="num">
                  {t({ bg: "Спрямо {c}", en: "Against {c}" }, $lang, { c: name })}
                </th>
              </tr>
            </thead>
            <tbody>
              {#each s.neighbours as row (row.code)}
                <tr class:mark={row.code === code}>
                  <td class="num mono">{row.rank}</td>
                  <th scope="row">
                    {#if row.code === code}
                      {nameOf(row)}
                    {:else}
                      <a href={href(row.href)}>{nameOf(row)}</a>
                    {/if}
                  </th>
                  <td class="num mono">{eur(row.eurPerM2)}</td>
                  <td class="num mono">{row.vsPct === null ? "" : pct(row.vsPct)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        <p class="more">
          <a href="{href('/market/')}#m2">
            {t({ bg: "Всички градове в една таблица →", en: "Every city in one table →" }, $lang)}
          </a>
        </p>
      </section>
    {/if}

    <section id="pay">
      <h2>{t({ bg: "Заплата и жилище", en: "Pay and a home" }, $lang)}</h2>
      {#if page.pay}
        {@const p = page.pay}
        <dl class="tiles">
          {@render tile(
            t(
              { bg: "Средна нетна заплата в областта", en: "Average net pay in the oblast" },
              $lang
            ),
            eur(p.net),
            t({ bg: "бруто {g}, {q}{pre}", en: "gross {g}, {q}{pre}" }, $lang, {
              g: eur(p.gross),
              q: at(p.refPeriod),
              pre: p.preliminary
                ? t(
                    {
                      bg: ", предварителни данни, които още може да се променят",
                      en: ", preliminary figures that may still change",
                    },
                    $lang
                  )
                : "",
            }),
            {
              href: $lang === "en" ? p.wageUrl : p.wageUrlBg,
              text: t(COPY.howSrc, $lang, { s: t(COPY.srcNsi, $lang), p: at(p.refPeriod) }),
            }
          )}
          <!-- The base year's own figure rather than a percentage of a ratio:
               «+10,2% от 2020 г.» under a price reads as the price's rise. -->
          {@render tile(
            t({ bg: "Години заплата за {m} кв. м", en: "Years of pay for {m} m²" }, $lang, {
              m: p.m2,
            }),
            fmt(p.years),
            p.baseYears === null
              ? null
              : t({ bg: "{b} през {y} г.", en: "{b} in {y}" }, $lang, {
                  b: fmt(p.baseYears),
                  y: p.baseYear,
                })
          )}
          {#if p.rank}
            {@render tile(
              t({ bg: "Място по години заплата", en: "Rank by years of pay" }, $lang),
              integer(p.rank, $lang),
              t({ bg: "първо е най-трудното", en: "first is the hardest" }, $lang),
              null,
              t({ bg: " от {n}", en: " of {n}" }, $lang, { n: p.ranked })
            )}
          {/if}
        </dl>
        <details class="numbers">
          <summary>
            {t({ bg: "По години в таблица", en: "Year by year as a table" }, $lang)}
          </summary>
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div
            class="scroll"
            role="region"
            tabindex="0"
            aria-label={t({ bg: "Години заплата по години", en: "Years of pay by year" }, $lang)}
            use:scrollCue
          >
            <table class="fig-table">
              <caption>
                {t(
                  {
                    bg: "Жилище от {m} кв. м {w} в години нетна заплата за цялата област · {r}",
                    en: "A {m} m² home {w} in years of net pay for the whole oblast · {r}",
                  },
                  $lang,
                  { m: p.m2, w: where, r: $lang === "en" ? p.regionEn : p.regionBg }
                )}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{t({ bg: "Тримесечие", en: "Quarter" }, $lang)}</th>
                  <th scope="col" class="num">{t({ bg: "Бруто", en: "Gross" }, $lang)}</th>
                  <th scope="col" class="num">{t({ bg: "Нето", en: "Net" }, $lang)}</th>
                  <th scope="col" class="num">
                    {t({ bg: "Цена на кв. м", en: "Price per m²" }, $lang)}
                  </th>
                  <th scope="col" class="num">{t({ bg: "Години", en: "Years" }, $lang)}</th>
                </tr>
              </thead>
              <tbody>
                {#each [...p.points].reverse() as row (row.year)}
                  <tr>
                    <th scope="row" class="mono">{at(`${row.year}-${p.refPeriod.slice(5)}`)}</th>
                    <td class="num mono">{eur(row.gross)}</td>
                    <td class="num mono">{eur(row.net)}</td>
                    <td class="num mono">{eur(row.eurPerM2)}</td>
                    <td class="num mono">{fmt(row.value)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </details>
      {:else}
        <p class="note">
          {t(
            {
              bg: "НСИ не публикува заплата за областта на този град, затова тук няма години заплата.",
              en: "NSI publish no pay for this city's oblast, so there are no years of pay here.",
            },
            $lang
          )}
        </p>
      {/if}
    </section>

    {#if page.loan}
      {@const l = page.loan}
      <section id="loan">
        <h2>
          {t(
            {
              bg: "Примерен кредит за жилище от {m} кв. м",
              en: "An example loan for a {m} m² home",
            },
            $lang,
            { m: l.m2 }
          )}
        </h2>
        {#if l.afford}
          <p class="lead verdict" class:over={l.afford.verdict.side === "over"}>
            {t(
              {
                bg: "Вноската е {s} от средната нетна заплата в областта. Този сайт смята за поносима вноска до {c} от заплатата.",
                en: "The payment is {s} of the average net pay in the oblast. This site counts a payment as bearable up to {c} of pay.",
              },
              $lang,
              { s: share(l.afford.sharePct), c: share(l.afford.capPct) }
            )}
          </p>
        {/if}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          class="scroll"
          role="region"
          tabindex="0"
          aria-label={t({ bg: "Сметката на кредита", en: "The loan, worked out" }, $lang)}
          use:scrollCue
        >
          <table class="fig-table loan">
            <caption>
              {t(
                {
                  bg: "{m} кв. м по цената на средния квартал, за {y} години, при {r} средна лихва по новите жилищни кредити",
                  en: "{m} m² at the middle district's price, over {y} years, at {r}, the average rate on new home loans",
                },
                $lang,
                {
                  m: l.m2,
                  r: `${number(l.rate.value, 2, $lang)}%`,
                  y: l.termYears,
                }
              )}
            </caption>
            <tbody>
              <tr>
                <th scope="row">{t({ bg: "Цена на жилището", en: "Price of the home" }, $lang)}</th>
                <td class="num mono">{eur(l.price)}</td>
              </tr>
              <tr>
                <th scope="row">
                  {t({ bg: "Самоучастие, {p}", en: "Down payment, {p}" }, $lang, {
                    p: share(l.downPaymentPct),
                  })}
                </th>
                <td class="num mono">{eur(l.downPayment)}</td>
              </tr>
              <tr>
                <th scope="row">{t({ bg: "Кредит", en: "Loan" }, $lang)}</th>
                <td class="num mono">{eur(l.loan)}</td>
              </tr>
              <tr class="mark">
                <th scope="row">{t({ bg: "Месечна вноска", en: "Monthly payment" }, $lang)}</th>
                <td class="num mono">{eur(l.payment)}</td>
              </tr>
              {#if l.afford}
                <tr>
                  <th scope="row">
                    {t(
                      { bg: "{c} от средната нетна заплата", en: "{c} of the average net pay" },
                      $lang,
                      { c: share(l.afford.capPct) }
                    )}
                  </th>
                  <td class="num mono">{eur(l.afford.capEur)}</td>
                </tr>
                <tr>
                  <th scope="row">
                    {t(
                      {
                        bg: "Най-скъпото жилище с вноска до {c}",
                        en: "The dearest home with a payment up to {c}",
                      },
                      $lang,
                      { c: share(l.afford.capPct) }
                    )}
                  </th>
                  <td class="num mono">
                    {eur(l.afford.maxPrice)}
                    <span class="sub">
                      {t({ bg: "{m} кв. м", en: "{m} m²" }, $lang, {
                        m: integer(l.afford.maxM2, $lang),
                      })}
                    </span>
                  </td>
                </tr>
              {/if}
            </tbody>
          </table>
        </div>
        <!-- The figure a reader holds this one against is a bank's quote, which
             is bigger: `COPY.homeMortExcludes` says why, for the calculator's row. -->
        <p class="note">
          {t(
            {
              bg: "Това е само вноската по кредита. В банката месечната сума обикновено е по-голяма, заради застраховките и таксите.",
              en: "This is the loan instalment alone. A bank's monthly figure is usually bigger, with insurance and fees on top.",
            },
            $lang
          )}
        </p>
        <p class="ss tsrc">
          <a href={httpUrl(l.rate.sourceUrl)} target="_blank" rel="noopener">
            {t(COPY.howSrc, $lang, { s: t(COPY.srcEcbMir, $lang), p: at(l.rate.refPeriod) })}
          </a>
          {#if l.limits.sourceUrl}
            <span class="sep">·</span>
            <a href={httpUrl(l.limits.sourceUrl)} target="_blank" rel="noopener">
              {t({ bg: "правилата на БНБ", en: "BNB's rules" }, $lang)}
            </a>
          {/if}
        </p>
        <LimitsNote ahead={l.ahead} />
        <p class="cta">
          <a href="{href('/')}?city={code}">
            {t(
              {
                bg: "Сметни със своята заплата и своето жилище {w} →",
                en: "Work it out with your own pay and home {w} →",
              },
              $lang,
              { w: where }
            )}
          </a>
        </p>
      </section>
    {/if}

    {#if page.nsi}
      {@const n = page.nsi}
      <section id="nsi">
        <h2>{t({ bg: "Сделките по НСИ", en: "Sales, by NSI" }, $lang)}</h2>
        <dl class="tiles">
          {#if Number.isFinite(n.pricePct)}
            {@render tile(t(COPY.mktColPrice, $lang), pct(n.pricePct), at(n.pricePeriod), {
              href: n.priceUrl,
              text: t(COPY.howSrc, $lang, { s: t(COPY.srcNsi, $lang), p: at(n.pricePeriod) }),
            })}
          {/if}
          {#if Number.isFinite(n.dealsPct)}
            {@render tile(t(COPY.mktColDeals, $lang), pct(n.dealsPct), at(n.dealsPeriod), {
              href: n.dealsUrl,
              text: t(COPY.howSrc, $lang, { s: t(COPY.srcNsi, $lang), p: at(n.dealsPeriod) }),
            })}
          {/if}
          {#if Number.isFinite(n.nationalPct)}
            {@render tile(
              t(
                {
                  bg: "Цени на сделките в цялата страна, спрямо година по-рано",
                  en: "Transaction prices, whole country, against a year earlier",
                },
                $lang
              ),
              pct(n.nationalPct),
              at(n.nationalPeriod),
              {
                href: n.nationalUrl,
                text: t(COPY.howSrc, $lang, {
                  s: t(COPY.srcNsi, $lang),
                  p: at(n.nationalPeriod),
                }),
              }
            )}
          {/if}
        </dl>
        <p class="caveat">
          {t(
            {
              bg: "НСИ мери цените, на които жилищата са продадени, а имот.bg цените, които продавачите искат, затова двете могат да се движат различно.",
              en: "NSI measure the prices homes sold at and imot.bg the prices sellers ask, so the two can move differently.",
            },
            $lang
          )}
        </p>
      </section>
    {/if}

    <details class="method" id="method">
      <summary>{t({ bg: "Как е сметнато", en: "How it is worked out" }, $lang)}</summary>
      <ul>
        <li>
          {t(
            {
              bg: "Цена на кв. м: имот.bg публикува средна обявена цена за всеки квартал. Ние показваме средния квартал: половината са по-скъпи, половината по-евтини, и всеки тежи еднакво, колкото и обяви да има. Сега това са {n} квартала, от {min} до {max} на кв. м.",
              en: "Price per m²: imot.bg publish an average asking price for each district. We show the middle district: half are dearer and half cheaper, and each counts once however many listings it has. That is {n} districts now, from {min} to {max} per m².",
            },
            $lang,
            {
              n: page.price.districts ?? "",
              min: eur(page.price.min),
              max: eur(page.price.max),
            }
          )}
        </li>
        <li>
          {t(
            {
              bg: "Промяната за година е наша сметка: средният квартал тази година срещу миналата. Показваме я само където имот.bg има поне пет поредни години сравними данни за града.",
              en: "The change over a year is our arithmetic: the middle district this year against last year. We show it only where imot.bg have at least five years in a row of comparable data for the city.",
            },
            $lang
          )}
        </li>
        <li>
          {t(
            {
              bg: "Години заплата: цената на жилище от {m} кв. м, делена на годишната нетна заплата в областта, цялата, до последното евро. Никой не дава цялата си заплата за жилище, така че числото е за сравнение между градовете. Заплатата е средната месечна брутна по НСИ в едно тримесечие, след осигуровките и данъка по закона за годината. Същото число е в таблицата на страницата за имотите.",
              en: "Years of pay: the price of a {m} m² home divided by a year's net pay in the oblast, all of it, down to the last euro. Nobody spends a whole wage on a home, so the figure is for comparing cities. The pay is NSI's average monthly gross in one quarter, after contributions and tax under that year's law. The same figure is in the table on the property page.",
            },
            $lang,
            { m: page.price.m2 }
          )}
        </li>
        {#if page.people}
          <li>
            {t(
              {
                bg: "Хора: обичайно пребиваващите в цялата област на 1 януари {y} г., както ги публикува Евростат. Областта е тази с център в града, а за София това е столичната област, не Софийска област. Промяната спрямо {f} г. е наша сметка от двата броя на Евростат и Евростат не отговаря за нея.",
                en: "People: the usual residents of the whole oblast on 1 January {y}, as Eurostat publish them. The oblast is the one the city is the centre of, and for Sofia that is the capital's oblast, not Sofia oblast. The change since {f} is our arithmetic on Eurostat's two counts, and Eurostat are not responsible for it.",
              },
              $lang,
              { y: page.people.year, f: page.people.from }
            )}
          </li>
        {/if}
        {#if page.loan}
          <li>
            {t(
              {
                bg: "Кредит: {d} самоучастие, най-малкото по правилата на БНБ, срок {y} години и средната лихва по новите жилищни кредити според ЕЦБ, без таксите на банката. Границата от {c} от нетната заплата е по-строга от тавана от {b}, който БНБ допуска.",
                en: "Loan: a {d} down payment, the least BNB's rules allow, {y} years, and the ECB's average rate on new home loans, without the bank's fees. The line at {c} of net pay is stricter than the {b} ceiling BNB allow.",
              },
              $lang,
              {
                d: share(page.loan.downPaymentPct),
                y: page.loan.termYears,
                c: share(page.loan.limits.prudentDstiPct),
                b: share(page.loan.limits.dstiMaxPct),
              }
            )}
          </li>
        {/if}
        {#if !page.nsi}
          <li>
            {t(
              {
                bg: "Промяната в цените и в броя на сделките НСИ публикува само за шестте града с над 120 000 жители.",
                en: "NSI publish the change in sale prices and in the number of sales only for the six cities over 120,000 people.",
              },
              $lang
            )}
            <a href="{href('/market/')}#m2">
              {t({ bg: "Към тях →", en: "See them →" }, $lang)}
            </a>
          </li>
        {/if}
      </ul>
    </details>
  {:else}
    <h1>{t({ bg: "Няма такъв град", en: "No such city" }, $lang)}</h1>
    <p>
      <a href="{href('/market/')}#m2">
        {t({ bg: "Всички градове →", en: "Every city →" }, $lang)}
      </a>
    </p>
  {/if}
</main>

<SiteFooter />

<style>
  main.city {
    padding-block: 24px 10px;
    max-width: var(--col-box);
    scroll-margin-top: calc(var(--masthead-h, 0px) + var(--move-h, 0px) + 0.75rem);
  }
  .crumbs {
    font-size: var(--fs-meta);
    color: var(--muted);
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .crumbs a {
    color: var(--ink-2);
  }
  h1 {
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.12;
    letter-spacing: -0.018em;
    margin: 8px 0 0;
  }
  h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    margin: 0 0 10px;
    color: var(--ink);
  }
  section {
    margin-top: 34px;
    padding-top: 18px;
    border-top: 1px solid var(--line);
    scroll-margin-top: calc(var(--masthead-h, 0px) + var(--move-h, 0px) + 0.75rem);
  }
  section.now {
    margin-top: 16px;
    padding-top: 0;
    border-top: 0;
  }
  p {
    margin: 10px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.55;
    color: var(--ink-2);
  }
  .vh {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* The answer row: one figure per tile, hung from a rule, two up on a phone. */
  .tiles {
    display: flex;
    flex-wrap: wrap;
    gap: 22px;
    margin: 14px 0 0;
  }
  .tile {
    flex: 1 1 9.375rem;
    min-width: 0;
    border-top: 2px solid var(--ink);
    padding-top: 10px;
    display: flex;
    flex-direction: column;
  }
  .tile.lead-tile {
    border-top-color: var(--real);
  }
  .tile dt {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    line-height: 1.35;
  }
  .tile dd {
    margin: 0;
  }
  .tile .tv {
    order: -1;
    font-size: var(--fs-figure);
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1;
    margin-bottom: 8px;
    font-variant-numeric: tabular-nums;
  }
  .tile .tv .of {
    font-size: var(--fs-meta);
    font-weight: 400;
    letter-spacing: 0;
    color: var(--ink-2);
  }
  .nsi-line {
    margin-top: 16px;
    font-size: var(--fs-meta);
  }
  .nsi-line a {
    color: var(--ink);
  }
  .tile .ts {
    font-size: var(--fs-meta);
    color: var(--muted);
    margin-top: 4px;
    line-height: 1.35;
  }
  .tile .sp {
    margin-top: 8px;
  }
  .tile .ss {
    margin-top: auto;
    padding-top: 10px;
  }
  .tile .to {
    margin-top: 6px;
    font-size: var(--fs-meta);
  }
  .tile .to a {
    color: var(--ink);
  }
  .spark {
    width: 100%;
    max-width: 160px;
    height: auto;
    display: block;
    overflow: visible;
  }
  .ss {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    line-height: 1.5;
    color: var(--muted);
  }
  p.ss {
    max-width: none;
  }
  .ss a {
    color: inherit;
    text-decoration: none;
    border-bottom: 1px dotted var(--muted);
  }
  .ss a:hover {
    color: var(--real-ink);
  }
  .tsrc {
    margin-top: 8px;
  }
  .tsrc .sep {
    margin: 0 6px;
  }
  .caveat,
  .note {
    font-size: var(--fs-meta);
    color: var(--muted);
    line-height: 1.5;
  }
  .caveat {
    margin-top: 16px;
  }
  .lead {
    color: var(--ink);
  }
  .verdict {
    padding-left: 12px;
    border-left: 3px solid var(--real);
  }
  .verdict.over {
    border-left-color: var(--erode);
  }
  .more,
  .cta {
    font-size: var(--fs-meta);
  }
  .cta a {
    font-weight: 600;
    color: var(--real-ink);
  }

  .plot-bar {
    fill: var(--real);
    opacity: 0.55;
  }
  .plot-bar.newest {
    opacity: 1;
  }

  .fig-table th[scope="row"] {
    font-weight: 400;
  }
  .fig-table tr.mark th,
  .fig-table tr.mark td {
    font-weight: 600;
  }
  .fig-table .sub {
    display: block;
    color: var(--muted);
    font-size: var(--fs-micro);
  }
  .scroll {
    margin-top: 12px;
  }
  .pick {
    margin-top: 20px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    font-size: var(--fs-meta);
  }
  .pick select {
    font: inherit;
    padding: 6px 10px;
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
  }
  .numbers,
  .method {
    margin-top: 10px;
  }
  .numbers > summary,
  .method > summary {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--real-ink);
    cursor: pointer;
    padding: 4px 0;
  }
  .method {
    margin-top: 34px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .method > summary {
    font-size: var(--fs-meta);
    font-family: inherit;
    font-weight: 600;
  }
  /* Alone on their line, so under a thumb they grow their own box, and so
     does the comparison's select. */
  @media (pointer: coarse) {
    .numbers > summary,
    .method > summary,
    .pick select {
      min-height: 44px;
      box-sizing: border-box;
    }
    .numbers > summary,
    .method > summary {
      padding-block: 12px;
    }
  }
  .method ul {
    margin: 10px 0 0;
    padding-left: 18px;
    max-width: var(--measure);
    font-size: var(--fs-meta);
    color: var(--ink-2);
    line-height: 1.55;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>
