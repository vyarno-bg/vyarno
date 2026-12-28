<script>
  /**
   * `/market/<code>/` — one city's property prices, generated for every city
   * `city_price.json` carries (`scripts/city-pages.mjs`).
   *
   * The first screen is the answer and the tool: what a square metre is asked
   * at, how that moved and against how many cities, beside a home whose size
   * the reader slides, with its price, down payment, payment and years of pay.
   * Every other section is one figure, one picture and its source, and how it
   * was worked out waits in one closed disclosure per section.
   *
   * The page's two controls are the home's size and the city to compare with.
   * Neither reaches the address or the network (P2), and one size runs through
   * every whole-home figure here. Which figure feeds which line is
   * `view/city.js`.
   */
  import { onMount } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import SeriesChart from "./lib/SeriesChart.svelte";
  import DataLate from "./components/DataLate.svelte";
  import FieldNote from "./components/FieldNote.svelte";
  import LimitsNote from "./lib/LimitsNote.svelte";
  import CityMove from "./lib/CityMove.svelte";
  import WhenNext from "./lib/WhenNext.svelte";
  import { COPY, HOME, t } from "./lib/content.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import {
    HOME_SIZES,
    TYPED_SIZES,
    cityCards,
    cityCompare,
    cityGap,
    cityHead,
    cityHref,
    cityIn,
    cityPage,
    cityQuarters,
    cityRoster,
    compareDefault,
    homeSize,
  } from "./lib/view/city.js";
  import { bankInText, bankOf } from "./lib/view/lending.js";
  import {
    bnbRelease,
    dateLong,
    dateShort,
    ecbPage,
    euro,
    httpUrl,
    integer,
    number,
    ordinalDay,
    parseAmount,
    percentShare,
    percentSigned,
    periodMonths,
  } from "./lib/format.js";
  import { columnW, columnX, niceTicks, plotY, tickAt, yearTicks } from "./lib/plot.js";
  import Plot from "./lib/Plot.svelte";
  import Reading from "./lib/Reading.svelte";
  import SendFigure from "./lib/SendFigure.svelte";
  import { readingAt } from "./lib/view/reading.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { listed } from "./lib/words.js";

  const { prerender = false, payloads = null, servedLang = null, code = "" } = $props();

  if (servedLang) lang.set(servedLang);

  const data = $state(payloads ?? {});
  // Both from the reader's clock: the build's day is not theirs (`Credit.svelte`
  // says the same of its limits).
  const notice = $derived(
    dataNotice({ age: dataAge(data, payloadsFor("city")), ready: !prerender })
  );
  let today = $state("");

  onMount(() => {
    today = sofiaDay(Date.now());
  });

  /** The home every sum on the page is for, in m². */
  let m2 = $state(HOME.m2Default);
  /** What stands in its box while that is being typed; else the size itself. */
  let sizeText = $state(null);
  // Said once the box is left: the «8» of 83 is a size half typed.
  let sizeUnread = $state(false);

  const page = $derived(cityPage(data, code, today, m2));
  const roster = $derived(cityRoster(data.cityPrice ?? null));
  const head = $derived(page ? cityHead(page, $lang) : null);
  const name = $derived(page ? ($lang === "en" ? page.enName : page.bgName) : "");
  const where = $derived(page ? page.in[$lang] : "");
  const nameOf = (row) => ($lang === "en" ? row.enName : row.bgName);
  const href = (path) => langHref(path, $lang);

  // The comparison opens on the capital (or, on the capital's page, the next
  // city), so the prerendered page carries a whole one.
  let picked = $state("");
  const vsCode = $derived(picked || compareDefault(roster, code));
  const other = $derived(vsCode ? cityPage(data, vsCode, today, m2) : null);
  const compared = $derived(cityCompare(page, other));
  const gap = $derived(cityGap(page, other));

  const eur = (x) => euro(x, $lang);
  const pct = (x) => percentSigned(x, 1, $lang);
  const fmt = (x, d = 1) => number(x, d, $lang);
  const share = (x) => percentShare(x, 0, $lang);
  const at = (p) => periodMonths(p, $lang);
  const imot = $derived($lang === "en" ? "imot.bg" : "имот.bg");
  /** НСИ on a source line, and that they may still correct the figure over it. */
  const nsiSaid = (preliminary) =>
    t(COPY.srcNsi, $lang) + (preliminary ? t(COPY.srcPrelim, $lang) : "");
  /** A string's two halves with their slots filled, each language's own way. */
  const filled = (key, slots) => ({
    bg: t(key, "bg", slots("bg")),
    en: t(key, "en", slots("en")),
  });
  // A unit stays on the line of the number it measures: «70 кв. м» breaks
  // before its «м» in a box 150px wide, and «2025 г.» before its «г.».
  const tight = (s) =>
    String(s)
      .replaceAll(" кв. м", "\u00a0кв.\u00a0м")
      .replaceAll(" m²", "\u00a0m²")
      .replace(/(\d{4}) г\./g, "$1\u00a0г.");
  const size = (x) => tight(t({ bg: "{m} кв. м", en: "{m} m²" }, $lang, { m: integer(x, $lang) }));

  /** The chart's box, in its own units. */
  const CH_W = 600,
    CH_H = 300;
  const yOf = (v, s) => plotY(v, s, CH_H);
  /** The ranking's box, and its scale: from zero, so a column is its price. */
  const RK_W = 320,
    RK_H = 64;
  const rankScale = $derived({ min: 0, max: page?.standing?.dearest.eurPerM2 ?? 1 });

  const history = $derived(page?.history ?? null);
  /** Six cities: НСИ publish sales and prices paid for the ones over 120 000 people. */
  const sales = $derived(Number.isFinite(page?.nsi?.dealsPct) ? page.nsi : null);
  const paid = $derived(Number.isFinite(page?.nsi?.pricePct) ? page.nsi : null);
  const past = $derived(cityQuarters(page?.nsi ?? null));
  const cards = $derived(page && cityCards(page, code));
  /** The two rises beside each other, or НСИ's down in its own section. */
  const beside = $derived(Boolean(paid && history?.move?.yearApart));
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
  /** A year's price alone: a change is said only where `history.move` may be. */
  const readYear = (i) =>
    readingAt(i, { lines: [series], axis, show: eur, lang: $lang, aside: null });
  /** Where the line of yearly prices began, and its top where that is behind it. */
  const sinceThen = $derived.by(() => {
    const [first] = series.points;
    const { peak, latest } = series;
    const line = (key, point) =>
      filled(key, (l) => ({ w: page.in[l], y: point.period, v: euro(point.value, l) }));
    const began = line(SAID.since, first);
    if (!peak || Math.round(peak.value) <= Math.round(latest.value)) return began;
    const most = line(SAID.peak, peak);
    return { bg: `${began.bg} ${most.bg}`, en: `${began.en} ${most.en}` };
  });
  /** The asking price against last year's, in euro. */
  const moved = $derived(
    history?.move
      ? t(SAID.move, $lang, {
          e: (history.move.eur > 0 ? "+" : "") + eur(history.move.eur),
          y: history.move.year,
        })
      : ""
  );
  /** How long a year's bar is beside the years of pay, over the longest. */
  const payScale = $derived({
    min: 0,
    max: Math.max(1, ...(page?.pay?.points ?? []).map((p) => p.value)),
  });

  const CMP = {
    eurPerM2: { label: { bg: "Цена на кв. м", en: "Price per m²" }, show: eur },
    lastChange: {
      label: { bg: "Спрямо цената през {y} г.", en: "Against the {y} price" },
      show: pct,
    },
    homePrice: { label: { bg: "Жилище от {m}", en: "A {m} home" }, show: eur },
    payment: {
      label: { bg: "Вноска на месец по кредит", en: "Monthly payment on a loan" },
      show: eur,
    },
    net: {
      label: { bg: "Средна заплата на ръка в областта", en: "Average take-home pay, region" },
      show: eur,
    },
    years: {
      label: { bg: "Години заплата за жилището", en: "Years of pay for the home" },
      show: (x) => fmt(x),
    },
    people: {
      label: { bg: "Хора в цялата област, {p} г.", en: "People in the whole region, {p}" },
      show: (x) => integer(x, $lang),
    },
  };

  /** What each figure on the page is, and the one line under it. */
  const SAID = {
    asked: {
      bg: "искат за кв.\u00a0м {w}",
      en: "is the asking price per\u00a0m² {w}",
    },
    range: {
      bg: "От {min} до {max} според квартала.",
      en: "From {min} to {max}, depending on the district.",
    },
    move: { bg: "{e} спрямо {y}\u00a0г.", en: "{e} on {y}" },
    since: {
      bg: "През {y}\u00a0г. са искали {v} по тогавашни цени.",
      en: "In {y} it was {v}, in the prices of the time.",
    },
    peak: {
      bg: "Най-много са искали през {y}\u00a0г.: {v}.",
      en: "The most was {v}, in {y}.",
    },
    home: {
      bg: "искат за жилище от {m}\u00a0кв.\u00a0м {w}",
      en: "is the asking price of a {m}\u00a0m² home {w}",
    },
    // In words and with no sign: a gap between two places is no rise or fall.
    gap: {
      more: { bg: "{e} повече, отколкото {w}.", en: "{e} more than {w}." },
      less: { bg: "{e} по-малко, отколкото {w}.", en: "{e} less than {w}." },
      same: { bg: "Толкова е и {w}.", en: "It is the same {w}." },
    },
    pay: {
      bg: "средна заплата на ръка струва жилище от {m}\u00a0кв.\u00a0м {w}",
      en: "of average take-home pay for a {m}\u00a0m² home {w}",
    },
    sales: { bg: "продадени жилища спрямо година по-рано", en: "homes sold, on a year earlier" },
    paid: { bg: "платени цени спрямо година по-рано", en: "prices paid, on a year earlier" },
  };
</script>

<svelte:head>
  {#if head}<title>{head.title}</title>{/if}
</svelte:head>

<SiteHeader page={cityHref(code)} tagline={COPY.taglineMarket} />

{#snippet src(link, text)}
  <a href={httpUrl(link)} target="_blank" rel="noopener">{text}</a>
{/snippet}

<!-- One figure of the home the slider stands at: what it is, the sum, and the
     few words without which the sum is a riddle. `next` is the sum a dated
     rule makes of it, beside today's until its day. -->
<!-- `way` is a page of ours that works the line out: its address, and the words
     that lead there with the rest of their sentence, or none for the label. -->
{#snippet sum(label, value, says, next = null, way = null)}
  <div class="sum">
    <dt>
      {#if way && !way.words}
        <a class="act" href={href(way.path)}>{tight(label)}</a>
      {:else}
        {tight(label)}
      {/if}
    </dt>
    <dd class="v">{value}</dd>
    {#if says}
      <dd class="says">
        {tight(says)}
        {#if way?.words}<a class="act" href={href(way.path)}>{way.words}</a> {way.rest}{/if}
      </dd>
    {/if}
    {#if next}
      <dd class="next"><span>{tight(next.says)}</span> <b>{next.value}</b></dd>
    {/if}
  </div>
{/snippet}

{#snippet yearsTable()}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="scroll"
    role="region"
    tabindex="0"
    aria-label={t({ bg: "Цената през годините", en: "The price over the years" }, $lang)}
    use:scrollCue
  >
    <table class="fig-table">
      <caption>
        {t(
          {
            bg: "Обявена цена на кв. м {w}, в квартала по средата",
            en: "Asking price per m² {w}, in the middle district",
          },
          $lang,
          { w: where }
        )}
      </caption>
      <thead>
        <tr>
          <th scope="col">{t({ bg: "Година", en: "Year" }, $lang)}</th>
          <th scope="col" class="num">
            {t({ bg: "На кв. м", en: "Per m²" }, $lang)}
          </th>
          {#if history.trendPublishable}
            <th scope="col" class="num">
              {t({ bg: "Спрямо предишната година", en: "Against the year before" }, $lang)}
            </th>
          {/if}
          <th scope="col" class="num">{t({ bg: "Квартали", en: "Districts" }, $lang)}</th>
        </tr>
      </thead>
      <tbody>
        {#each [...history.years].reverse() as y (y.year)}
          <tr>
            <th scope="row">{y.year}</th>
            <td class="num">{eur(y.eurPerM2)}</td>
            {#if history.trendPublishable}
              <td class="num">{y.changePct === null ? "" : pct(y.changePct)}</td>
            {/if}
            <td class="num">{y.districts ?? ""}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/snippet}

<main id="main" class="wrap city">
  {#if page}
    {@const s = page.standing}
    <h1>{head.heading}</h1>

    <!-- The way to move, before any figure: another city in one tap from a
         list that works without scripts, and every section in one more. -->
    <CityMove
      label={t({ bg: "Градовете и разделите", en: "The cities and the sections" }, $lang)}
      pick={t({ bg: "Друг град", en: "Another city" }, $lang)}
      rows={roster.rows}
      current={code}
      links={[
        { href: "#history", label: t({ bg: "По години", en: "By year" }, $lang) },
        { href: "#compare", label: t({ bg: "Сравни", en: "Compare" }, $lang) },
        ...(page.pay ? [{ href: "#pay", label: t({ bg: "Заплати", en: "Pay" }, $lang) }] : []),
        ...(sales || paid
          ? [{ href: "#nsi", label: t({ bg: "Сделки", en: "Sales" }, $lang) }]
          : []),
      ]}
    />

    <DataLate {notice} inset />

    <section id="now" class="now desk" aria-labelledby="now-h">
      <div class="say">
        <h2 id="now-h" class="vh">{t({ bg: "Накратко", en: "At a glance" }, $lang)}</h2>
        <!-- «Искат», never «струва»: an asking price taken for a price paid is
             the misreading this page invites, and the source line says it too. -->
        <Reading
          said={{ values: [{ text: eur(page.price.eurPerM2) }] }}
          what={filled(SAID.asked, (l) => ({ w: page.in[l] }))}
          told={page.price.min && page.price.max
            ? filled(SAID.range, (l) => ({
                min: euro(page.price.min, l),
                max: euro(page.price.max, l),
              }))
            : null}
        />
        {#if beside}
          {@const n = paid}
          <!-- Two rises that are not each other's correction, side by side and
               each under whose it is: apart on the page, the smaller one reads
               as a mistake in the larger. -->
          <dl class="facts two">
            <div>
              <dt>{t({ bg: "цените в обявите", en: "asking prices" }, $lang)}</dt>
              <dd class="v">{pct(history.move.pct)}</dd>
              <dd class="says">{moved}</dd>
            </div>
            <div>
              <dt>{t({ bg: "платените цени", en: "prices paid" }, $lang)}</dt>
              <dd class="v">{pct(n.pricePct)}</dd>
              <dd class="says">
                {tight(
                  t(
                    { bg: "{p} спрямо година по-рано,", en: "{p} against a year earlier," },
                    $lang,
                    { p: at(n.pricePeriod) }
                  )
                )}
                {@render src(n.priceUrl, nsiSaid(n.pricePreliminary))}
              </dd>
            </div>
          </dl>
        {:else if moved}
          <p class="move">{moved} ({pct(history.move.pct)})</p>
        {/if}
        <!-- Why this page has no change beside its price, which every larger
             city's has: `view/city.js#ENOUGH_DISTRICTS`. -->
        {#if page.price.few}
          <p class="few">
            {t(
              {
                bg: "Цената е само от {n} квартала. Твърде малко са, за да се каже и промяната за година.",
                en: "The price comes from only {n} districts. That is too few to say how it changed over a year.",
              },
              $lang,
              { n: page.price.districts }
            )}
          </p>
        {/if}
      </div>

      <div class="show m-card tool" id="home">
        <div class="size">
          <div class="field">
            <label for="home-size">{t({ bg: "Жилище от", en: "A home of" }, $lang)}</label>
            <span class="unit long" data-u={t({ bg: "кв.\u00a0м", en: "m²" }, $lang)}>
              <input
                id="home-size"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                value={sizeText ?? m2}
                oninput={(e) => {
                  sizeText = e.currentTarget.value;
                  sizeUnread = false;
                  m2 = homeSize(parseAmount(sizeText)) ?? m2;
                }}
                onblur={() => {
                  sizeUnread = sizeText !== null && homeSize(parseAmount(sizeText)) === null;
                  if (!sizeUnread) sizeText = null;
                }}
                aria-invalid={sizeUnread ? "true" : undefined}
                aria-describedby={sizeUnread ? "home-size-note" : undefined}
              />
            </span>
          </div>
          <FieldNote
            id="home-size-note"
            copy={sizeUnread
              ? { bg: "Напиши число от {min} до {max}.", en: "Type a number from {min} to {max}." }
              : null}
            args={TYPED_SIZES}
          />
          <input
            id="home-m2"
            type="range"
            min={HOME_SIZES.min}
            max={HOME_SIZES.max}
            step={HOME_SIZES.step}
            value={m2}
            aria-label={t(COPY.cityM2Name, $lang)}
            aria-valuetext={size(m2)}
            style="--f:{((m2 - HOME_SIZES.min) / (HOME_SIZES.max - HOME_SIZES.min)) * 100}%"
            oninput={(e) => {
              m2 = Number(e.currentTarget.value);
              sizeText = null;
              sizeUnread = false;
            }}
          />
          <p class="ends" aria-hidden="true">
            <span>{size(HOME_SIZES.min)}</span><span>{size(HOME_SIZES.max)}</span>
          </p>
        </div>

        <dl class="sums">
          {@render sum(
            t({ bg: "Цена", en: "Price" }, $lang),
            eur(page.price.homePrice),
            page.price.homeMin &&
              t(
                {
                  bg: "{a} в най-евтиния квартал, {b} в най-скъпия",
                  en: "{a} in the cheapest district, {b} in the most expensive",
                },
                $lang,
                { a: eur(page.price.homeMin), b: eur(page.price.homeMax) }
              )
          )}
          {#if page.loan}
            {@const soon = page.loan.downAhead}
            {@render sum(
              t({ bg: "Свои пари за цената", en: "Your own money towards the price" }, $lang),
              eur(page.loan.downPayment),
              t(
                {
                  bg: "поне {p} от цената; останалото може да е с кредит.",
                  en: "at least {p} of the price; the rest can be a loan.",
                },
                $lang,
                { p: share(page.loan.downPaymentPct) }
              ),
              soon && {
                says: t({ bg: "от {d} поне {p}", en: "from {d}, at least {p}" }, $lang, {
                  d: dateLong(soon.from, $lang),
                  p: share(soon.pct),
                }),
                value: eur(soon.eur),
              },
              {
                path: "/sdelka/",
                words: t({ bg: "Данъкът и нотариусът", en: "The tax and the notary" }, $lang),
                rest: t({ bg: "се плащат отделно", en: "come on top" }, $lang),
              }
            )}
            {@render sum(
              t({ bg: "Вноска на месец", en: "Monthly payment" }, $lang),
              eur(page.loan.payment),
              t(
                {
                  bg: "за {y} години при {r} лихва, без застраховки и такси",
                  en: "over {y} years at {r} interest, without insurance and fees",
                },
                $lang,
                { y: page.loan.termYears, r: `${fmt(page.loan.rate.value, 2)}%` }
              ),
              null,
              { path: "/credit/" }
            )}
          {/if}
          {#if page.pay}
            {@render sum(
              t({ bg: "Години заплата", en: "Years of pay" }, $lang),
              fmt(page.pay.years),
              t(
                {
                  bg: "ако цялата средна заплата в областта, {n} на ръка, отива за жилището",
                  en: "if the whole average pay in the region, {n} take-home, goes on the home",
                },
                $lang,
                { n: eur(page.pay.net) }
              )
            )}
          {/if}
        </dl>

        {#if page.loan?.afford}
          {@const a = page.loan.afford}
          {@const line = a.covers
            ? {
                bg: "Вноската взима {s} от всеки 100 € от тази заплата. Нашата граница е {c}: стига за {m} кв. м {w}.",
                en: "The payment takes {s} of every €100 of that wage. Our line is {c}, enough for {m} m² {w}.",
              }
            : {
                bg: "Тази заплата не стига за вноската. Нашата граница е {c} от всеки 100 €: стига за {m} кв. м {w}.",
                en: "That wage does not cover the payment. Our line is {c} of every €100, enough for {m} m² {w}.",
              }}
          <!-- The line is this site's and stricter than the БНБ's, so it is
               named as ours; what fits under it is the sum a reader can use. -->
          <p class="line">
            {tight(
              t(line, $lang, {
                s: eur(a.sharePct),
                c: eur(a.capPct),
                m: integer(Math.floor(a.maxM2), $lang),
                w: where,
              })
            )}
          </p>
        {/if}

        <p class="cta">
          <a class="btn go" href="{href('/')}?city={code}#q-home-h">
            {t({ bg: "Сметни със своята заплата →", en: "Work it out with your own pay →" }, $lang)}
          </a>
        </p>

        <details class="method">
          <summary class="disclose">
            <span class="dc-caret" aria-hidden="true">›</span>
            {t({ bg: "Как е сметнато", en: "How it is worked out" }, $lang)}
          </summary>
          <p>
            {t(
              {
                bg: "Имот.bg дава средна обявена цена за всеки квартал. Подреждаме кварталите по цена и взимаме този по средата, колкото и обяви да има в него. Сега кварталите са {n}. Цената за града и промяната спрямо миналата година са наша сметка.",
                en: "Imot.bg gives an average asking price for each district. We put the districts in order of price and take the middle one, however many listings it has. There are {n} districts now. The price for the city and the change on last year are our sums.",
              },
              $lang,
              { n: page.price.districts ?? "" }
            )}
          </p>
          {#if page.loan}
            {@const l = page.loan}
            <p>
              {t(
                {
                  bg: "Кредитът е за {k}. С по-малко от {d} свои пари банките рядко дават кредит. Лихвата е средната по новите жилищни кредити според {bank}. Застраховките и таксите са отделно, затова в банката сумата обикновено е по-голяма.",
                  en: "The loan is for {k}. Banks rarely lend with a down payment under {d}. The interest is the average on new home loans, from {bank}. Insurance and fees are extra, so a bank's figure is usually bigger.",
                },
                $lang,
                {
                  k: eur(l.loan),
                  d: share(l.downPaymentPct),
                  bank: t(bankInText(l.rate.source), $lang),
                }
              )}
              {#if l.afford}
                {t(
                  {
                    bg: "Нашата граница от {c} на всеки 100 € заплата е по-строга от тази на БНБ, която е {b}.",
                    en: "Our line of {c} in every €100 of pay is stricter than the central bank's, which is {b}.",
                  },
                  $lang,
                  { c: eur(l.limits.prudentDstiPct), b: eur(l.limits.dstiMaxPct) }
                )}
              {/if}
            </p>
            <LimitsNote ahead={l.ahead} />
            <p class="src">
              {@render src(
                ecbPage(l.rate.sourceUrl),
                t(COPY.howSrc, $lang, {
                  s: t({ bg: "Лихва: {bank}", en: "Interest: {bank}" }, $lang, {
                    bank: t(bankOf(l.rate.source), $lang),
                  }),
                  p: at(l.rate.refPeriod),
                })
              )}
              {#if l.limits.sourceUrl}
                <br />
                {@render src(
                  bnbRelease(l.limits.sourceUrl, $lang),
                  t({ bg: "Правилата на БНБ", en: "The central bank's rules" }, $lang)
                )}
              {/if}
            </p>
          {/if}
        </details>
      </div>

      <div class="more">
        {#if s}
          <!-- Where the city stands, said and drawn: every city's price a
               column, this one coloured. -->
          <figure class="chart rank">
            <figcaption>
              {t(
                s.above === 0
                  ? {
                      bg: "От всички {n} града най-много искат {w}.",
                      en: "Of all {n} cities, sellers ask the most {w}.",
                    }
                  : s.below === 0
                    ? {
                        bg: "От всички {n} града най-малко искат {w}.",
                        en: "Of all {n} cities, sellers ask the least {w}.",
                      }
                    : s.above === 1
                      ? { bg: "По-скъпо е само {d}.", en: "It is more expensive only {d}." }
                      : {
                          bg: "По-скъпо е в {a} от останалите {r} града.",
                          en: "It is more expensive in {a} of the other {r} cities.",
                        },
                $lang,
                { a: s.above, r: s.count - 1, n: s.count, w: where, d: cityIn(s.dearest)[$lang] }
              )}
            </figcaption>
            <Plot
              n={s.rows.length}
              kind="column"
              start={s.rows.findIndex((row) => row.code === code)}
              read={(i) => ({
                when: nameOf(s.rows[i]),
                values: [{ text: eur(s.rows[i].eurPerM2) }],
              })}
            >
              <svg
                class="pane"
                viewBox="0 0 {RK_W} {RK_H}"
                role="img"
                aria-label={t(
                  {
                    bg: "Цената на кв. м в {n} града, от най-скъпия към най-евтиния. {c} е на {k} място.",
                    en: "The price per m² in {n} cities, most expensive to cheapest. {c} is {k}.",
                  },
                  $lang,
                  { n: s.count, c: name, k: ordinalDay(s.rank, $lang) }
                )}
              >
                {#each s.rows as row, i (row.code)}
                  <rect
                    class="plot-bar"
                    class:newest={row.code === code}
                    x={columnX(i, s.rows.length, RK_W)}
                    y={plotY(row.eurPerM2, rankScale, RK_H)}
                    width={columnW(s.rows.length, RK_W)}
                    height={RK_H - plotY(row.eurPerM2, rankScale, RK_H)}
                  />
                {/each}
              </svg>
            </Plot>
            <p class="ends">
              <span>{nameOf(s.dearest)}</span><span>{nameOf(s.cheapest)}</span>
            </p>
          </figure>
        {/if}
        <p class="src">
          {@render src(
            page.price.sourceUrl,
            t({ bg: "Цени от обяви · {s} · {d}", en: "Asking prices · {s} · {d}" }, $lang, {
              s: imot,
              d: dateShort(page.price.pageDate, $lang),
            })
          )}
          <SendFigure card={cards.asked} />
          <br />
          <WhenNext lang={$lang} />
        </p>
      </div>
    </section>

    <section id="history" class="desk">
      <div class="say">
        <h2>{t({ bg: "Цената през годините", en: "The price over the years" }, $lang)}</h2>
        {#if series.points.length <= 2}
          <p>
            {t(
              {
                bg: "Данните за {c} започват от {y}\u00a0г.",
                en: "The data for {c} start in {y}.",
              },
              $lang,
              { c: name, y: history.years[0]?.year ?? "" }
            )}
          </p>
        {/if}
      </div>
      <div class="show">
        {#if series.points.length > 2}
          <figure class="chart">
            <Plot
              n={series.points.length}
              kind="column"
              read={readYear}
              what={filled(SAID.asked, (l) => ({ w: page.in[l] }))}
              told={sinceThen}
            >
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
                    bg: "Обявената цена на кв. м {w}, по години от {a} до {b}. Най-ниска: {lo}, най-висока: {hi}, последна: {last}.",
                    en: "The asking price per m² {w}, year by year from {a} to {b}. Lowest {lo}, highest {hi}, latest {last}.",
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
                  />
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
            </Plot>
          </figure>
        {:else}
          {@render yearsTable()}
        {/if}
        <p class="src">{@render src(page.price.sourceUrl, imot)}</p>
      </div>
      <div class="more">
        {#if series.points.length > 2}
          <details class="method">
            <summary class="disclose">
              <span class="dc-caret" aria-hidden="true">›</span>
              {t({ bg: "Всички години в таблица", en: "Every year as a table" }, $lang)}
            </summary>
            {@render yearsTable()}
          </details>
        {/if}
      </div>
    </section>

    {#if s}
      <section id="compare" class="desk">
        <div class="say">
          <h2>{t({ bg: "Колко е в друг град", en: "Prices in another city" }, $lang)}</h2>
          {#if other && compared.length}
            <div class="pick">
              <label for="vs-city">
                {t({ bg: "Избери град", en: "Pick a city" }, $lang)}
              </label>
              <select
                id="vs-city"
                value={vsCode}
                onchange={(e) => (picked = e.currentTarget.value)}
              >
                {#each roster.rows.filter((r) => r.code !== code) as row (row.code)}
                  <option value={row.code} selected={row.code === vsCode}>{nameOf(row)}</option>
                {/each}
              </select>
            </div>
            <div class="said" aria-live="polite">
              <Reading
                said={{ values: [{ text: eur(other.price.homePrice) }] }}
                what={filled(SAID.home, (l) => ({ m: integer(m2, l), w: other.in[l] }))}
                told={filled(SAID.gap[gap.state], (l) => ({
                  e: euro(gap.eur, l),
                  w: page.in[l],
                }))}
              />
            </div>
          {/if}
        </div>
        <div class="show">
          {#if other && compared.length}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div
              class="scroll"
              role="region"
              tabindex="0"
              aria-label={t({ bg: "Двата града", en: "The two cities" }, $lang)}
              use:scrollCue
            >
              <table class="fig-table vs">
                <!-- For a screen reader, which takes a table by its name: the two
                     cities stand over their columns. -->
                <caption class="vh">
                  {t({ bg: "{a} и {b}", en: "{a} and {b}" }, $lang, {
                    a: name,
                    b: nameOf(other),
                  })}
                </caption>
                <thead>
                  <tr>
                    <td></td>
                    <th scope="col" class="num">{name}</th>
                    <th scope="col" class="num">
                      <a href={href(cityHref(other.code))}>{nameOf(other)}</a>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {#each compared as row (row.key)}
                    <tr>
                      <th scope="row">
                        {tight(
                          t(CMP[row.key].label, $lang, {
                            m: size(m2),
                            y: history.move?.year ?? "",
                            p: page.people?.year ?? "",
                          })
                        )}
                      </th>
                      <td class="num">{CMP[row.key].show(row.a)}</td>
                      <td class="num">{CMP[row.key].show(row.b)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        </div>
        <div class="more">
          <p id="near-k">
            {t({ bg: "С най-близка цена на кв. м:", en: "Nearest in price per m²:" }, $lang)}
          </p>
          <ul class="near" aria-labelledby="near-k">
            {#each s.nearest as row (row.code)}
              <li>
                <a class="tap" href={href(row.href)}>
                  {nameOf(row)} <span>{eur(row.eurPerM2)}</span>
                </a>
              </li>
            {/each}
          </ul>
          <p class="onward">
            <a href="{href('/market/')}#m2">
              {t(
                { bg: "Всички {n} града в една таблица →", en: "All {n} cities in one table →" },
                $lang,
                { n: s.count }
              )}
            </a>
          </p>
          {#if page.people}
            {@const f = page.people}
            <p class="src">
              {@render src(
                f.sourceUrl,
                t(COPY.howSrc, $lang, {
                  s: t({ bg: "Население: Евростат", en: "Population: Eurostat" }, $lang),
                  p: t({ bg: "1\u00a0януари {y} г.", en: "1\u00a0January {y}" }, $lang, {
                    y: f.year,
                  }),
                })
              )}
              {#if f.apiUrl}
                · {@render src(f.apiUrl, t(COPY.mktSrcQuery, $lang))}
              {/if}
            </p>
          {/if}
        </div>
      </section>
    {/if}

    {#if page.pay}
      {@const p = page.pay}
      {@const region = $lang === "en" ? p.regionEn : p.regionBg}
      <section id="pay" class="desk">
        <div class="say">
          <h2>
            {t(
              {
                bg: "Колко годишни заплати струва жилището",
                en: "How many years of pay a home costs",
              },
              $lang
            )}
          </h2>
          <Reading
            said={{ values: [{ text: t(COPY.mktYears, $lang, { n: fmt(p.years) }) }] }}
            what={filled(SAID.pay, (l) => ({ m: integer(m2, l), w: page.in[l] }))}
            told={p.first &&
              filled(COPY.mktAffordTold, (l) => ({
                year: p.first.year,
                v: number(p.first.years, 1, l),
              }))}
          />
        </div>
        <div class="show">
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div
            class="scroll"
            role="region"
            tabindex="0"
            aria-label={t({ bg: "Години заплата", en: "Years of pay" }, $lang)}
            use:scrollCue
          >
            <!-- The place after a colon, as `COPY.statRegionSrc` argues: «област
                 София» is a step from «Софийска област», which is another one. -->
            <table class="fig-table years">
              <caption>
                {t(
                  {
                    bg: "Заплатата е средната за областта: {r}",
                    en: "The pay is the region's average: {r}",
                  },
                  $lang,
                  { r: region }
                )}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{t({ bg: "Година", en: "Year" }, $lang)}</th>
                  <th scope="col" colspan="2">
                    {t({ bg: "Години заплата", en: "Years of pay" }, $lang)}
                  </th>
                  <th scope="col" class="num">
                    {t({ bg: "Заплата на ръка", en: "Take-home pay" }, $lang)}
                  </th>
                </tr>
              </thead>
              <tbody>
                {#each [...p.points].reverse() as row (row.year)}
                  <tr>
                    <th scope="row">{row.year}</th>
                    <td class="num yr">{fmt(row.value)}</td>
                    <td class="barcell" aria-hidden="true">
                      <span style="width:{(100 - tickAt(row.value, payScale)).toFixed(1)}%"></span>
                    </td>
                    <td class="num">{eur(row.net)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </div>
        <div class="more">
          <p class="src">
            {@render src(
              $lang === "en" ? p.wageUrl : p.wageUrlBg,
              t(COPY.howSrc, $lang, {
                s: t({ bg: "Заплати: НСИ", en: "Pay: NSI" }, $lang),
                p: at(p.refPeriod) + (p.preliminary ? t(COPY.srcPrelim, $lang) : ""),
              })
            )}
            · {t(COPY.mktOurs, $lang)}
          </p>
          <details class="method">
            <summary class="disclose">
              <span class="dc-caret" aria-hidden="true">›</span>
              {t({ bg: "Как е сметнато", en: "How it is worked out" }, $lang)}
            </summary>
            <p>
              {t(
                {
                  bg: "Цената на жилището, разделена на средната заплата на ръка за дванайсет месеца. Никой не дава цялата си заплата за жилище, затова числото е за сравнение между години и градове.",
                  en: "The price of the home divided by twelve months of average take-home pay. Nobody spends a whole wage on a home, so the figure is for comparing years and cities.",
                },
                $lang
              )}
            </p>
            <p>
              {t(
                {
                  bg: "По данни на НСИ средната брутна заплата в областта за {q} е {g}. Ние махаме осигуровките и данъка и взимаме едни и същи месеци от всяка година.",
                  en: "The region's average gross pay for {q} is {g}, according to the national statistics institute (NSI). We take off contributions and tax, and use the same months of every year.",
                },
                $lang,
                { g: eur(p.gross), q: at(p.refPeriod) }
              )}
              {#if p.openYears.length}
                {t(COPY.nsiOpenYears, $lang, { years: listed(p.openYears, $lang) })}
              {/if}
            </p>
          </details>
        </div>
      </section>
    {/if}

    {#if sales || paid}
      <section id="nsi">
        <h2>{t({ bg: "Сделките с жилища {w}", en: "Home sales {w}" }, $lang, { w: where })}</h2>
        <div class="pair">
          {#if sales}
            {@render quarters(
              past?.sales,
              { value: sales.dealsPct, period: sales.dealsPeriod },
              SAID.sales,
              cards.sales,
              sales.dealsUrl,
              sales.dealsPreliminary
            )}
          {/if}
          {#if paid}
            {@render quarters(
              past?.paid,
              { value: paid.pricePct, period: paid.pricePeriod },
              SAID.paid,
              cards.paid,
              paid.priceUrl,
              paid.pricePreliminary
            )}
          {/if}
        </div>
      </section>
    {/if}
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

<!-- One of НСИ's two figures for the city, over its quarters where there are
     enough of them to draw. -->
{#snippet quarters(series, now, what, card, url, preliminary)}
  <div>
    {#if series}
      <SeriesChart
        series={{ ...series, what }}
        w={540}
        h={270}
        years={5}
        aria={t(COPY.newAria, $lang, {
          name: what[$lang],
          from: at(series.points[0].period),
          to: at(now.period),
          value: pct(now.value),
        })}
      />
    {:else}
      <Reading said={{ values: [{ text: pct(now.value) }], when: at(now.period) }} {what} />
    {/if}
    <p class="src">
      {@render src(url, nsiSaid(preliminary))}
      <SendFigure {card} />
    </p>
  </div>
{/snippet}

<style>
  main.city {
    scroll-margin-top: calc(var(--masthead-h, 0px) + var(--move-h, 0px) + 0.75rem);
  }
  section {
    margin-top: 40px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + var(--move-h, 0px) + 0.75rem);
  }
  section.now {
    margin-top: 20px;
  }
  #nsi .pair > div {
    margin-top: 18px;
  }
  p:where(:not(.src)) {
    margin: 10px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.5;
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
  .move {
    font-weight: 600;
    color: var(--ink);
  }
  /* The page's own answer, a step over the figure each section opens on. */
  .now > .say > :global(.figure b) {
    font-size: var(--fs-hero);
    line-height: 1.1;
  }
  .few {
    padding-left: 12px;
    border-left: 3px solid var(--control-line);
    font-size: var(--fs-body);
  }

  /* The tool, on its own sheet: one home, and the four sums of it. */
  .tool {
    margin-top: 22px;
  }
  .size .field {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0;
  }
  .size label {
    margin: 0;
    font-family: var(--serif);
    font-size: var(--fs-h3);
    font-weight: 700;
    line-height: 1.25;
    color: var(--ink);
  }
  .size .unit {
    flex: 0 1 9rem;
  }
  /* The groove and the handle are the basket's (`BasketEditor.svelte` argues
     them), at a size a thumb finds without looking. */
  .size input[type="range"] {
    display: block;
    width: 100%;
    height: 44px;
    margin: 6px 0 0;
    appearance: none;
    -webkit-appearance: none;
    background: transparent;
    cursor: pointer;
  }
  .size input[type="range"]::-webkit-slider-runnable-track {
    height: 8px;
    border-radius: 4px;
    background: linear-gradient(
      to right,
      var(--real) 0 var(--f, 50%),
      var(--track) var(--f, 50%) 100%
    );
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .size input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    margin-top: -10px;
    border-radius: 100px;
    background: var(--surface);
    border: 3px solid var(--real);
  }
  .size input[type="range"]::-moz-range-track {
    height: 8px;
    border-radius: 4px;
    background: var(--track);
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .size input[type="range"]::-moz-range-progress {
    height: 8px;
    border-radius: 4px;
    background: var(--real);
  }
  .size input[type="range"]::-moz-range-thumb {
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    border-radius: 100px;
    background: var(--surface);
    border: 3px solid var(--real);
  }
  .ends {
    display: flex;
    justify-content: space-between;
    max-width: none;
    margin: 0;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .sums {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: 0 32px;
    margin: 14px 0 0;
  }
  /* The heads open a box that clips, and the link among them is reached over
     its words (`tokens.css#--over-link`). */
  .vs thead th {
    padding-top: 10px;
  }
  /* The amount drops under its name where enlarged text leaves no room. */
  .sum {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    align-content: flex-start;
    column-gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--rule);
  }
  .sum dt {
    flex: 1 1 7rem;
    font-size: var(--fs-body);
    color: var(--ink);
  }
  .sum .act {
    font-size: inherit;
  }
  .sum dd {
    margin: 0;
  }
  .sum .v,
  .facts .v {
    font-family: var(--sans);
    font-size: var(--fs-figure);
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.1;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }
  .sum .says,
  .sum .next {
    flex: 0 0 100%;
    margin-top: 2px;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--muted);
  }
  .sum .next {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    column-gap: 12px;
    margin-top: 6px;
    font-size: var(--fs-body);
    color: var(--ink);
  }
  .sum .next b {
    margin-left: auto;
    font-size: var(--fs-strong);
  }
  .tool .line {
    max-width: none;
    margin-top: 6px;
    padding-top: 12px;
    border-top: 1px solid var(--rule);
    font-size: var(--fs-body);
  }
  @media (pointer: coarse) {
    .src:has(> :global(a ~ a)) {
      line-height: 2.2;
    }
  }
  p:not(.src, .onward, .cta) a {
    color: var(--real-ink);
  }

  .plot-bar {
    fill: var(--tone);
    opacity: 0.55;
  }
  .plot-bar.newest {
    opacity: 1;
  }
  /* No axis and no gutter for one: the columns are read against each other. */
  .rank {
    margin-top: 18px;
  }
  .rank :global(.plot) {
    grid-template-columns: 0 minmax(0, 1fr);
    column-gap: 0;
  }
  .rank .plot-bar {
    opacity: 0.3;
  }
  .rank .plot-bar.newest {
    opacity: 1;
  }
  .rank .ends {
    margin-top: 4px;
  }
  .rank figcaption {
    margin: 0 0 6px;
    font-size: var(--fs-body);
    color: var(--ink);
  }

  /* The bar is the year's figure drawn beside it, so the table is the chart. */
  .years .yr {
    width: 1%;
    font-weight: 600;
    color: var(--ink);
  }
  .years th:first-child {
    width: 4.5rem;
  }
  .years .barcell {
    width: 60%;
    min-width: 56px;
  }
  .barcell span {
    display: block;
    height: 12px;
    border-radius: 2px;
    background: var(--tone);
    opacity: 0.55;
  }
  .years tbody tr:first-child .barcell span {
    opacity: 1;
  }
  .near {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
  }
  .near a {
    display: inline-block;
    padding: 4px 11px;
    border: 1px solid var(--control-line);
    border-radius: var(--radius-pill);
    color: var(--ink);
    font-size: var(--fs-small);
    line-height: 1.4;
    text-decoration: none;
  }
  .near span {
    color: var(--muted);
  }
  .pick {
    margin-top: 12px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    font-size: var(--fs-lead);
  }
  .pick select {
    font: inherit;
    padding: 8px 12px;
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
  }

  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
    gap: 20px 32px;
    margin: 16px 0 0;
    align-content: start;
  }
  .facts > div {
    display: flex;
    flex-direction: column;
    border-top: 2px solid var(--ink);
    padding-top: 10px;
  }
  .facts dt {
    order: 1;
    margin-top: 6px;
    font-size: var(--fs-meta);
    line-height: 1.35;
    color: var(--ink-2);
  }
  .facts dd {
    margin: 0;
  }
  .facts dd.says {
    order: 2;
    margin-top: 6px;
  }
  /* Named over the figure and not under it: which of the two this is comes
     before how much. */
  .facts.two {
    margin-top: 16px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
    gap: 14px 20px;
    max-width: var(--measure);
  }
  /* One row for the names, one for the figures and one for the words, across
     both columns, so a name that wraps does not push its figure down. */
  .two > div {
    display: grid;
    grid-row: span 3;
    grid-template-rows: subgrid;
    row-gap: 0;
  }
  .two dt {
    order: 0;
    align-self: end;
    margin: 0 0 4px;
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--ink);
  }
  .two dd.v {
    order: 1;
  }
  .two dd.says {
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--muted);
  }
  .two dd.says a {
    color: inherit;
  }

  details.method {
    margin-top: 12px;
  }
  .method p:not(.src) {
    font-size: var(--fs-meta);
  }
  @media (pointer: coarse) {
    .near {
      row-gap: 16px;
    }
    .pick select {
      min-height: 44px;
      box-sizing: border-box;
    }
  }
  @media screen and (min-width: 64em) {
    .tool {
      align-self: start;
      margin-top: 0;
    }
  }
</style>
