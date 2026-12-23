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
  import DataLate from "./components/DataLate.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import FieldNote, { amountNote } from "./components/FieldNote.svelte";
  import SquaresPicture from "./components/SquaresPicture.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { typing } from "./lib/typing.js";
  import { dataAge, dataNotice } from "./lib/view/freshness.js";
  import {
    QUICK_SUMS,
    SQUARES_MAX,
    m2Digits,
    pictureRows,
    printedM2,
    squaresPage,
  } from "./lib/view/squares.js";
  import { bgIn, dateShort, euro, httpUrl, integer, number, parseAmount } from "./lib/format.js";

  const { prerender = false, payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  let notice = $state(null);

  onMount(async () => {
    if (!payloads) data = await loadAll("squares");
    notice = dataNotice({ age: dataAge(data, payloadsFor("squares")), ready: true });
  });

  let sumText = $state("");
  const carried = prerender
    ? null
    : takeCarriedFor("squares", { sumText: (x) => typeof x === "string" && x.length <= 40 });
  if (carried) sumText = carried.sumText;
  $effect(() => offerToLanguageSwitch(() => (sumText.trim() ? { sumText } : null), "squares"));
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
  const inOf = (row) => ($lang === "en" ? `in ${row.enName}` : `${bgIn(row.bgName)} ${row.bgName}`);
  const figure = (m2) => number(printedM2(m2), m2Digits(m2), $lang);
  const size = (m2) =>
    t({ bg: "{m}\u00a0кв.\u00a0м", en: "{m}\u00a0m²" }, $lang, { m: figure(m2) });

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
  <div class="desk front">
    <div class="say">
      <h1>
        {t(
          {
            bg: "За колко квадрата стигат парите ти?",
            en: "How many square metres does your money buy?",
          },
          $lang
        )}
      </h1>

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
      </div>
      <div
        class="quick"
        role="group"
        aria-label={t({ bg: "Или натисни сума", en: "Or press a sum" }, $lang)}
      >
        {#each QUICK_SUMS as each (each)}
          <button
            type="button"
            aria-pressed={sum === each}
            aria-label={t({ bg: "Сума {v}", en: "A sum of {v}" }, $lang, { v: eur(each) })}
            onclick={() => (sumText = integer(each, $lang))}
          >
            {eur(each)}
          </button>
        {/each}
      </div>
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
        <p class="said" aria-live="polite">
          {page.example
            ? t({ bg: "Пример за", en: "An example for" }, $lang)
            : t({ bg: "За", en: "For" }, $lang)}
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
      <DataLate {notice} inset />
    </div>

    <div class="show">
      <BulgariaMap
        rows={page.rows}
        towns
        marked={page.mine ? mine : ""}
        label={t(
          {
            bg: "Карта: за колко квадратни метра стигат {e} във всеки областен град",
            en: "Map: the square metres {e} buys in each regional capital",
          },
          $lang,
          { e: eur(page.amount) }
        )}
        hint={t(
          {
            bg: "Числата са квадратни метри в областния град. Натисни своя, за да видиш всичко за него.",
            en: "Square metres in each regional capital. Press yours to see everything about it.",
          },
          $lang
        )}
        of={t({ bg: "кв. м за {e}", en: "m² for {e}" }, $lang, { e: eur(page.amount) })}
        cuts={page.cuts}
        ends={$lang === "en" ? ["fewer", "more"] : ["по-малко", "повече"]}
        say={(row) =>
          t({ bg: "{m} при {p} на кв. м", en: "{m} at {p} per m²" }, $lang, {
            m: size(row.value),
            p: eur(row.eurPerM2),
          })}
        short={(row) => figure(row.value)}
        none={(row) => t(row.code === "sofia-oblast" ? COPY.mapNoTown : COPY.mapNoPrice, $lang)}
      />
      <p class="ss">
        <a href={httpUrl(data.cityPrice?.source_url)} target="_blank" rel="noopener">
          {t(COPY.howSrcImot, $lang)} · {dateShort(page.asOf, $lang)}
        </a>
        <span class="ours">{t(COPY.mktOurs, $lang)}</span>
      </p>
    </div>

    <div class="more">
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
          <p class="mine" aria-live="polite">
            {#if page.mine}
              {@const { row, more, less } = page.mine}
              <b>{size(row.value)}</b>
              {inOf(row)}.
              {t(standing(more, less), $lang, { more, less })}
            {:else}
              {t(
                {
                  bg: "Ще видиш за колко квадрата стигат парите там и къде стигат за повече.",
                  en: "See how many you get there, and where you get more.",
                },
                $lang
              )}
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
              <span class="mono m2">{size(row.value)}</span>
            </a>
          </li>
        {/each}
      </ol>
      <button
        type="button"
        class="every"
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

    {#if !prerender}
      <section id="send" class="desk">
        <div class="say">
          <h2>{t({ bg: "Изпрати на някого", en: "Send it to someone" }, $lang)}</h2>
          <p>
            {t(
              {
                bg: "Картинката е за {e} и е еднаква за всички. Твоята сума не се вижда на нея.",
                en: "The picture is for {e} and is the same for everybody. Your own sum is not on it.",
              },
              $lang,
              { e: eur(picture.amount) }
            )}
          </p>
        </div>
        <div class="show"><SquaresPicture {picture} /></div>
      </section>
    {/if}
  {/if}

  <NextQuestions from="squares" />
</main>

<SiteFooter page="squares" />

<style>
  main.squares {
    padding-block: 20px 10px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h1 {
    margin: 0;
  }
  h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    margin: 0;
  }
  section {
    margin-top: 34px;
    padding-top: 22px;
    border-top: 1px solid var(--line);
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  p {
    margin: 10px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.5;
    color: var(--ink-2);
  }
  p a {
    color: var(--ink);
  }

  /* The one box, at the size of the thing the page is for. */
  .money {
    margin-top: 16px;
  }
  .money label {
    font-size: var(--fs-body);
  }
  .quick {
    display: grid;
    /* In rem, so enlarged text drops to two abreast before it is cut. */
    grid-template-columns: repeat(auto-fit, minmax(4.6rem, 1fr));
    gap: 8px;
    margin-top: 8px;
  }
  /* Two and two on the smallest phones, where three fit and leave one over. */
  @media (max-width: 21.99rem) {
    .quick {
      grid-template-columns: 1fr 1fr;
    }
  }
  .quick button {
    min-height: 40px;
    padding: 0 4px;
    font-family: inherit;
    font-size: var(--fs-small);
    white-space: nowrap;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius-pill);
    cursor: pointer;
  }
  .quick button[aria-pressed="true"] {
    color: var(--paper);
    background: var(--ink);
    border-color: var(--ink);
  }
  @media (pointer: coarse) {
    .quick button {
      min-height: 44px;
    }
  }
  .said {
    margin-top: 14px;
    font-size: var(--fs-strong);
    line-height: 1.45;
    color: var(--ink);
  }
  .said b,
  .mine b {
    font-weight: 600;
    white-space: nowrap;
  }
  .show {
    margin-top: 14px;
  }
  .more {
    margin-top: 18px;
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
  .ss {
    margin-top: 8px;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .ss a {
    color: inherit;
    text-decoration: none;
    border-bottom: 1px dotted var(--muted);
  }
  .ss a:hover {
    color: var(--real-ink);
  }
  .ss .ours {
    margin-left: 14px;
    color: var(--ink);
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
    .money,
    .quick,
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
      display: block;
      width: 100%;
      min-height: 44px;
      margin-top: 12px;
      font: 600 var(--fs-small) / 1.3 var(--sans);
      color: var(--ink);
      background: none;
      border: 1px solid var(--control-line);
      border-radius: var(--radius);
      cursor: pointer;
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
    word-spacing: -0.3em;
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
  @media screen and (min-width: 64em) {
    .show,
    .more {
      margin-top: 0;
    }
    .more {
      padding-top: 18px;
    }
  }
</style>
