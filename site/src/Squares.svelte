<script>
  /**
   * `/kvadrati/`: an amount in, the square metres it buys in every city out.
   *
   * One box and one map. The page opens on a round example, so it shows what it
   * does before anybody types and reads whole with no script, and the example is
   * called one until a figure of the reader's own replaces it.
   *
   * The sum never leaves the tab: it is in no address, no request and no
   * picture, and is written down only to cross to the other language
   * (`stores.js#carryAcrossLanguage`; P1, P2). Which figure is which is
   * `view/squares.js`; the words are here.
   */
  import { onMount } from "svelte";
  import { lang, langHref, offerToLanguageSwitch, region, takeCarriedFor } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import BulgariaMap from "./lib/BulgariaMap.svelte";
  import Keep from "./lib/Keep.svelte";
  import Send from "./lib/Send.svelte";
  import DataLate from "./components/DataLate.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import Unloaded from "./components/Unloaded.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { typing } from "./lib/typing.js";
  import { inCity, sizeOf, squaresSent, squaresSheet } from "./lib/sheets/squares.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import {
    QUICK_SUMS,
    SQUARES_MAX,
    m2Digits,
    pictureRows,
    printedM2,
    squaresPage,
  } from "./lib/view/squares.js";
  import { dateShort, euro, httpUrl, integer, number, parseAmount } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  const notice = $derived(
    dataNotice({ age: dataAge(data, payloadsFor("squares")), ready: !prerender })
  );

  onMount(async () => {
    if (!payloads) data = await loadAll("squares");
  });

  let sumText = $state("");
  const CARRIED = { sumText: (x) => typeof x === "string" && x.length <= 40 };
  const carried = prerender ? null : takeCarriedFor("squares", CARRIED);
  const reopen = (held) => (sumText = held.sumText);
  if (carried) reopen(carried);
  const held = $derived(sumText.trim() ? { sumText } : null);
  $effect(() => offerToLanguageSwitch(() => held, "squares"));
  /** A phone's list stops here until it is asked for the rest. */
  const FIRST_TOWNS = 10;
  let everyTown = $state(false);
  const sum = $derived(parseAmount(sumText));
  const note = $derived(
    sum > SQUARES_MAX
      ? { bg: "Сметката стига до {max}.", en: "This works for sums up to {max}." }
      : amountNote(sumText, true)
  );
  // The city chosen here is the one chosen on the calculator, so a reader who
  // has told the site where they live meets it already outlined.
  const mine = $derived($region);
  const page = $derived(squaresPage(data, sum, mine));
  const picture = $derived(pictureRows(data));

  const eur = (x) => euro(x, $lang);
  const nameOf = (row) => ($lang === "en" ? row.enName : row.bgName);
  const inOf = (row) => inCity(row, $lang);
  const figure = (m2) => number(printedM2(m2), m2Digits(m2), $lang);
  const size = (m2) => sizeOf(m2, $lang);

  const MAP_OF = { bg: "кв. м за {e}", en: "m² for {e}" };
  const MAP_ENDS = { bg: "по-малко|повече", en: "fewer|more" };
  const noTown = (row) => t(row.code === "sofia-oblast" ? COPY.mapNoTown : COPY.mapNoPrice, $lang);

  const byName = $derived([...page.list].sort((a, b) => nameOf(a).localeCompare(nameOf(b), $lang)));
  const standing = (more, less) => {
    if (more === 0) return { bg: "Никъде не е повече.", en: "No other city gives you more." };
    if (less === 0) return { bg: "Никъде не е по-малко.", en: "No other city gives you less." };
    return more === 1
      ? { bg: "Повече е само в 1 град.", en: "You get more in only 1 city." }
      : {
          bg: "Повече е в {more} града, по-малко в {less}.",
          en: "You get more in {more} cities and less in {less}.",
        };
  };

  // Which cities the page is told to be careful with, by the city pages' rule.
  const few = $derived(page.list.filter((row) => row.few).map(nameOf));
  const listed = (names) =>
    names.length < 2
      ? names.join("")
      : `${names.slice(0, -1).join(", ")} ${$lang === "en" ? "and" : "и"} ${names.at(-1)}`;
</script>

<SiteHeader page="/kvadrati/" tagline={COPY.taglineSquares} />

<main id="main" class="wrap squares">
  <h1>
    {t(
      {
        bg: "За колко квадрата стигат парите ти?",
        en: "How many square metres does your money buy?",
      },
      $lang
    )}
  </h1>

  <DataLate {notice} inset />

  <div class="ask-grid front">
    <div class="m-card ask">
      <div class="field money" use:typing>
        <label for="sqrSum">
          {t({ bg: "Колко можеш да дадеш", en: "How much you can spend" }, $lang)}
          <span class="hint">
            {t({ bg: "свои пари плюс кредит", en: "your own money plus the loan" }, $lang)}
          </span>
        </label>
        <span class="unit first" data-u="€">
          <input
            id="sqrSum"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            value={sumText}
            oninput={(e) => (sumText = e.currentTarget.value)}
            aria-invalid={note ? "true" : undefined}
            aria-describedby={note ? "sqrSum-note" : undefined}
          />
        </span>
        <FieldNote id="sqrSum-note" copy={note} args={{ max: eur(SQUARES_MAX) }} />
        {#if prerender}<Unloaded />{/if}
      </div>
      <div
        class="quick"
        role="group"
        aria-label={t({ bg: "Или натисни сума", en: "Or press a sum" }, $lang)}
      >
        {#each QUICK_SUMS as each (each)}
          <button
            type="button"
            class="chip"
            disabled={prerender}
            aria-pressed={sum === each}
            aria-label={t({ bg: "Сума {v}", en: "A sum of {v}" }, $lang, { v: eur(each) })}
            onclick={() => (sumText = integer(each, $lang))}
          >
            {eur(each)}
          </button>
        {/each}
      </div>
    </div>

    <div class="show">
      <p class="nojs">
        {t(
          {
            bg: "Сметката с твоята сума се прави в браузъра ти и има нужда от JavaScript.",
            en: "The sum with your own amount is done in your browser and needs JavaScript.",
          },
          $lang
        )}
      </p>

      {#if page.least && page.most}
        <p class="said" aria-live="polite" aria-atomic="true">
          {#if page.example}
            {@const [word, rest] = t({ bg: "Пример за", en: "An example for" }, $lang).split(
              / (?=\S+$)/
            )}
            <b>{word}</b>
            {rest}
          {:else}
            {t({ bg: "За", en: "For" }, $lang)}
          {/if}
          {eur(page.amount)}:
          {t({ bg: "от", en: "from" }, $lang)}
          <b>{size(page.least.value)}</b>
          {inOf(page.least)}
          {t({ bg: "до", en: "to" }, $lang)}
          <b>{size(page.most.value)}</b>
          {inOf(page.most)}.
          {#if page.example}
            <JumpTo to="sqrSum">{t(COPY.crdEgYours, $lang)}</JumpTo>
          {/if}
        </p>
      {/if}

      <BulgariaMap
        rows={page.rows}
        towns
        marked={page.mine ? mine : ""}
        pick={(code) => region.set(code)}
        label={t(
          {
            bg: "Карта: за колко квадратни метра стигат {e} по областни градове",
            en: "Map: the square metres {e} buys by regional capital",
          },
          $lang,
          { e: eur(page.amount) }
        )}
        hint={t(
          {
            bg: "Квадратни метри в областния град. Натисни своя.",
            en: "Square metres in each regional capital. Press yours.",
          },
          $lang
        )}
        of={t(MAP_OF, $lang, { e: eur(page.amount) })}
        cuts={page.cuts}
        ends={t(MAP_ENDS, $lang).split("|")}
        say={(row) =>
          t({ bg: "{m} при {p} на кв. м", en: "{m} at {p} per m²" }, $lang, {
            m: size(row.value),
            p: eur(row.eurPerM2),
          })}
        short={(row) => figure(row.value)}
        none={noTown}
      />
      {#if page.asOf}
        <p class="src">
          <a href={httpUrl(data.cityPrice.source_url)} target="_blank" rel="noopener">
            {t(COPY.howSrcImot, $lang)} · {dateShort(page.asOf, $lang)}
          </a>&nbsp;· {t(COPY.mktOurs, $lang)}
        </p>
      {/if}
      <div class="hand">
        <Send mine={!page.example} sent={(l) => squaresSent(data, l)} served={prerender}>
          {#snippet art()}
            <div class="art">
              <BulgariaMap
                rows={picture.rows}
                towns
                label=""
                hint=""
                say={() => ""}
                short={(row) => figure(row.value)}
                of={t(MAP_OF, $lang, { e: eur(picture.amount) })}
                cuts={picture.cuts}
                ends={t(MAP_ENDS, $lang).split("|")}
                none={noTown}
              />
            </div>
          {/snippet}
        </Send>
        <Keep
          page="squares"
          day={sofiaDay(Date.now())}
          figures={held}
          fields={CARRIED}
          sheet={(l) => squaresSheet(page, l)}
          served={prerender}
          {reopen}
        />
      </div>
    </div>

    <div class="m-card more">
      {#if page.list.length}
        <div class="field town">
          <label for="sqrTown">{t({ bg: "Твоят град", en: "Your city" }, $lang)}</label>
          <select
            id="sqrTown"
            value={page.mine ? mine : ""}
            onchange={(e) => region.set(e.currentTarget.value)}
          >
            <option value="">{t({ bg: "Избери град", en: "Pick a city" }, $lang)}</option>
            {#each byName as row (row.code)}
              <option value={row.code} selected={row.code === mine}>{nameOf(row)}</option>
            {/each}
          </select>
          <p class="mine" aria-live="polite" aria-atomic="true">
            {#if page.mine}
              {@const { row, more, less } = page.mine}
              <b>{size(row.value)}</b>
              {inOf(row)}.
              {t(standing(more, less), $lang, { more, less })}
            {/if}
          </p>
        </div>
      {/if}
      <p class="fine">
        {t(
          {
            bg: "Сметнато е по цените в обявите. Данъкът, нотариусът и комисионата са отделно:",
            en: "Worked out at asking prices. The tax, the notary and the commission are on top:",
          },
          $lang
        )}
        <a href={langHref("/sdelka/", $lang)}>
          {t({ bg: "виж колко са", en: "see what they come to" }, $lang)}
        </a>.
      </p>
    </div>
  </div>

  {#if page.list.length}
    <section id="cities">
      <h2>
        {t(
          {
            bg: "Градовете, подредени по квадрати",
            en: "Every city, the most square metres first",
          },
          $lang
        )}
      </h2>
      <ol class="towns" class:all={everyTown}>
        {#each page.list as row, i (row.code)}
          <li class:own={row.code === mine} class:rest={i >= FIRST_TOWNS}>
            <a href={langHref(row.href, $lang)}>
              <span class="name">{nameOf(row)}</span>
              <span class="bar" aria-hidden="true">
                <i style="width:{(row.width * 100).toFixed(1)}%"></i>
              </span>
              <span class="m2">{size(row.value)}</span>
            </a>
          </li>
        {/each}
      </ol>
      <button
        type="button"
        class="btn wide every"
        disabled={prerender}
        aria-expanded={everyTown}
        onclick={() => (everyTown = !everyTown)}
      >
        {everyTown ? t(COPY.mktLess, $lang) : t(COPY.mktAllCities, $lang, { n: page.list.length })}
      </button>
      <details class="method">
        <summary class="disclose">
          <span class="dc-caret" aria-hidden="true">›</span>
          {t({ bg: "Как е сметнато", en: "How it is worked out" }, $lang)}
        </summary>
        <p>
          {t(
            {
              bg: "Делим сумата на цената на квадратен метър в града. имот.bg публикува средна обявена цена за всеки квартал, а ние взимаме тази на квартала по средата: половината квартали са по-скъпи от него, половината са по-евтини.",
              en: "We divide your sum by the price per square metre in the city. imot.bg publishes an average asking price for each district, and we take the one for the middle district: half the districts are dearer, half cheaper.",
            },
            $lang
          )}
        </p>
        {#if few.length}
          <p>
            {t(
              {
                bg: "Където кварталите са малко, цената не е толкова точна: {c}.",
                en: "The price is less exact where there are few districts: {c}.",
              },
              $lang,
              { c: listed(few) }
            )}
          </p>
        {/if}
      </details>
    </section>
  {/if}

  <NextQuestions from="squares" />
</main>

<SiteFooter page="squares" />

<style>
  section {
    margin-top: 40px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  p:where(:not(.src)) {
    margin: 10px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.5;
    color: var(--ink-2);
  }
  p:where(:not(.src)) a {
    color: var(--real-ink);
  }

  /* The one box, at the size of the thing the page is for. */
  /* No sentence under this title: the box is under it. */
  .front {
    margin-top: 14px;
  }
  /* Four abreast on a phone, two and two on the smallest and in a desk's card.
     In rem, so enlarged text drops to two abreast before it is cut. */
  .quick {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(4.3rem, 1fr));
    gap: 6px;
    margin-top: 10px;
  }
  .quick .chip {
    padding: 0 2px;
    white-space: nowrap;
  }
  @media (max-width: 21.99rem), (min-width: 64em) {
    .quick {
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
  }
  /* The line over the map names what a pointer is on, and a picture has none. */
  .art :global(.now) {
    display: none;
  }
  .art {
    margin: 10px 0 4px;
  }
  .said {
    margin: 0 0 10px;
    line-height: 1.45;
    color: var(--ink);
  }
  /* The link is one thing to press, so it goes to the next line whole. */
  .said :global(.jump) {
    display: inline-block;
  }
  .said b,
  .mine b {
    font-weight: 600;
    white-space: nowrap;
  }
  .mine {
    margin-top: 8px;
    font-size: var(--fs-body);
    color: var(--ink);
  }
  .fine {
    margin-top: 14px;
    font-size: var(--fs-meta);
  }
  /* A box that cannot answer is worse than none: without a script the page is
     its example, and says why. */
  .nojs {
    display: none;
  }
  @media (scripting: none) {
    .nojs {
      display: block;
    }
    .ask,
    .town {
      display: none;
    }
  }

  .towns {
    list-style: none;
    margin: 14px 0 0;
    padding: 0;
    columns: 1;
    column-gap: 40px;
  }
  .every {
    display: none;
  }
  /* The map over it already carries every figure, so on a phone the list is
     the ten that get the most and the reader's own. */
  @media screen and (max-width: 39.99em) and (scripting: enabled) {
    .towns:not(.all) .rest:not(.own) {
      display: none;
    }
    .every {
      display: flex;
    }
  }
  @media (min-width: 40em) {
    .towns {
      columns: 2;
    }
  }
  @media screen and (min-width: 72em) {
    .towns {
      columns: 3;
    }
  }
  .towns li {
    break-inside: avoid;
    container-type: inline-size;
  }
  .towns a {
    display: grid;
    grid-template-columns: 7.5rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding: 0;
    border-bottom: 1px solid var(--rule);
    color: var(--ink);
    font-size: var(--fs-body);
    text-decoration: none;
  }
  .towns a:hover .name {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .towns .bar i {
    display: block;
    height: 10px;
    border-radius: 0 3px 3px 0;
    background: var(--map-3);
  }
  .towns .m2 {
    min-width: 5rem;
    text-align: right;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  /* 200% text on a phone: the name and its figure, and the bar under both. */
  @container (max-width: 15rem) {
    .towns a {
      grid-template-columns: minmax(0, 1fr) auto;
      padding-bottom: 8px;
    }
    .towns .bar {
      grid-area: 2 / 1 / auto / -1;
    }
    .towns .m2 {
      min-width: 0;
    }
  }
  .towns .own a {
    border-bottom-color: var(--ink);
    box-shadow: inset 0 -1px 0 var(--ink);
  }
  .towns .own .name {
    font-weight: 600;
  }
  .towns .own .bar i {
    background: var(--ink);
  }
  .method {
    margin-top: 18px;
  }
  .method p {
    font-size: var(--fs-body);
  }
</style>
