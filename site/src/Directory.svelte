<script>
  /**
   * `/vsichko/` — every answer of the site, on one page.
   *
   * For the reader the menu's five words did not answer: the same five words in
   * the same order, each over its answers with the question and the live figure
   * of each, then the answers with no entry of their own, and every city's page
   * by name with its price. The documents and the project's own addresses are
   * the footer's, which this page ends on, so the body does not say them twice.
   *
   * Prerendered like every other entry, so a crawler and a reader without
   * JavaScript get the whole list, and `verify_render_prerender.mjs` holds
   * that every page the build writes is reachable from here or `nav.js`.
   */
  import { onMount } from "svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import Icon from "./lib/Icon.svelte";
  import { COPY } from "./lib/content.js";
  import { euro } from "./lib/format.js";
  import { lang, langHref } from "./lib/stores.js";
  import { loadAll } from "./lib/data.js";
  import { ALSO, TABS, toolsIn } from "./lib/nav.js";
  import { cityRoster } from "./lib/view/city.js";
  import { sofiaDay } from "./lib/view/freshness.js";
  import { toolFigures } from "./lib/view/nav.js";

  const { payloads = null, servedLang = null } = $props();
  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  // The reader's day, empty at build: whether a figure is too old to quote is
  // a question for their clock (`view/nav.js`).
  let today = $state("");

  // `directory-main.js` hands the payloads in; the fetch is for a mount
  // without them.
  onMount(async () => {
    if (!payloads) data = await loadAll("directory");
    today = sofiaDay(Date.now());
  });

  const figures = $derived(toolFigures(data, today));

  /**
   * Every city with a page, by name in each language: a reader looking for
   * theirs reads an alphabet, and the hub already ranks them by price.
   */
  const roster = $derived(cityRoster(data.cityPrice ?? null).rows);
  const byName = (key, locale) => [...roster].sort((a, b) => a[key].localeCompare(b[key], locale));
  const citiesBg = $derived(byName("bgName", "bg"));
  const citiesEn = $derived(byName("enName", "en"));
</script>

<SiteHeader page="/vsichko/" tagline={COPY.taglineAll} />

<main id="main" class="wrap dir">
  <h1>
    <span class="l-bg">{COPY.dirH1.bg}</span>
    <span class="l-en">{COPY.dirH1.en}</span>
  </h1>
  <p class="lede">
    <span class="l-bg">{COPY.dirLede.bg}</span>
    <span class="l-en">{COPY.dirLede.en}</span>
  </p>

  {#each TABS as tab (tab.id)}
    <section aria-labelledby="g-{tab.id}">
      <h2 id="g-{tab.id}">
        <Icon name={tab.icon} />
        <span class="l-bg">{tab.label.bg}</span>
        <span class="l-en">{tab.label.en}</span>
      </h2>
      <ul class="tools">
        {#each toolsIn(tab.id) as tool (tool.id)}
          {@const fig = figures[tool.figure]}
          <li>
            {#each ["bg", "en"] as l (l)}
              <a class="tile l-{l}" href={langHref(tool.href, l)}>
                <span class="badge"><Icon name={tool.icon} /></span>
                <span class="text">
                  <span class="name">{tool.label[l]}</span>
                  <span class="asks">{tool.asks[l]}</span>
                  {#if fig}
                    <span class="fig">
                      <b>{fig.value[l]}</b>
                      {fig.what[l]}{#if fig.assumes}, {fig.assumes[l]}{/if}
                      <small>{fig.source[l]}</small>
                    </span>
                  {/if}
                </span>
              </a>
            {/each}
          </li>
        {/each}
      </ul>
      {#if ALSO[tab.id].length}
        {#each ["bg", "en"] as l (l)}
          <ul class="also onward l-{l}">
            {#each ALSO[tab.id] as link (link.href)}
              <li>
                <a href={langHref(link.href, l)}>
                  {link.label[l]}
                </a>
              </li>
            {/each}
          </ul>
        {/each}
      {/if}
      {#if tab.id === "homes" && roster.length}
        <h3 id="cities">
          <span class="l-bg">{COPY.dirCitiesK.bg}</span>
          <span class="l-en">{COPY.dirCitiesK.en}</span>
        </h3>
        {#each [["bg", citiesBg, "bgName"], ["en", citiesEn, "enName"]] as [l, cities, name] (l)}
          <ul class="cities l-{l}">
            {#each cities as city (city.code)}
              <li>
                <a class="city" href={langHref(city.href, l)}>
                  {city[name]}
                  {#if figures.cities}<b>{euro(city.eurPerM2, l)}</b>{/if}
                </a>
              </li>
            {/each}
          </ul>
        {/each}
      {/if}
    </section>
  {/each}

  <p class="readers onward">
    <a class="l-bg" href={langHref("/posetiteli/", "bg")}>{COPY.visitsH1.bg}</a>
    <a class="l-en" href={langHref("/posetiteli/", "en")}>{COPY.visitsH1.en}</a>
  </p>
</main>

<SiteFooter page="all" />

<style>
  section {
    margin-top: 40px;
  }
  .lede + section {
    margin-top: 24px;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  h2 :global(.icon) {
    flex: none;
    color: var(--real);
  }
  h3 {
    margin: 22px 0 6px;
    font-size: var(--fs-strong);
    font-weight: 600;
    line-height: 1.35;
  }
  :is(h2, h3) {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .readers {
    margin: 28px 0 0;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* One sheet a tab, ruled into its answers: a menu rather than a wall of
     cards. The rules are the gaps of the grid showing the line behind it, so
     they fall between rows and columns alike. */
  .tools {
    display: grid;
    gap: 1px;
    overflow: hidden;
    background: var(--line);
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
  }
  .tools li {
    display: flex;
    background: var(--surface);
  }
  /* `display` on single classes only: `.tile`, `.also` and `.cities` are halves
     of a language pair, whose hiding rule outranks one class. */
  .tile {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: 12px;
    padding: 12px 14px;
    color: var(--ink);
    text-decoration: none;
  }
  .tile:hover,
  .city:hover {
    background: var(--wash);
  }
  /* The sheet clips its corners, so the ring is drawn inside them. */
  .tile:focus-visible {
    outline-offset: -3px;
  }
  .badge {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: var(--radius-tile);
    background: var(--real-soft);
    color: var(--real-ink);
  }
  .text {
    display: flex;
    flex: 1 1 10rem;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    font-size: var(--fs-strong);
    font-weight: 600;
    line-height: 1.25;
  }
  .asks {
    margin-top: 1px;
    font-size: var(--fs-body);
    line-height: 1.35;
    color: var(--ink-2);
  }
  /* The figure is in the ink, not the accent: the accent says "your number is
     the good one" on this site, and prices rising is nobody's good news. */
  .fig {
    margin-top: 4px;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .fig b {
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink);
  }
  .fig b,
  .city b {
    font-variant-numeric: tabular-nums;
  }
  small {
    display: block;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  /* What a page answers beside its entry, said in a line. */
  .also {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
    padding-top: 12px;
    line-height: 1.4;
  }
  .also a {
    text-wrap: balance;
  }
  /* Each link is a thumb tall by itself there. */
  @media (pointer: coarse) {
    .also {
      row-gap: 0;
      padding-top: 4px;
    }
  }
  /* A price list to read down: the name, and what is asked there. In `rem`, so
     enlarged text takes fewer columns rather than running over. */
  .cities {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 6rem), 1fr));
    column-gap: 12px;
  }
  .cities li {
    display: flex;
    border-bottom: 1px solid var(--line);
  }
  .city {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    min-height: 44px;
    padding: 6px 0;
    color: var(--ink);
    font-size: var(--fs-meta);
    line-height: 1.35;
    text-decoration: none;
  }
  .city b {
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  /* Two across, and every tab has an even number of answers. */
  @media (min-width: 40em) {
    .tools {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  /* A wide screen takes the words to the left of what they are over, so all
     five can be read down the margin. */
  @media (min-width: 64em) {
    section {
      display: grid;
      grid-template-columns: 15rem minmax(0, 1fr);
      grid-template-rows: auto 1fr;
      column-gap: 2.5rem;
    }
    :is(h2, h3, .also) {
      grid-column: 1;
    }
    :is(.tools, .cities) {
      grid-column: 2;
    }
    .tools {
      grid-row: 1 / span 2;
    }
    .also {
      flex-direction: column;
      grid-row: 2;
      align-self: start;
      padding-top: 4px;
    }
    h3,
    .cities {
      grid-row: 3;
      margin-top: 26px;
    }
    h3 {
      padding-top: 10px;
    }
    .cities {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      column-gap: 32px;
    }
    .city {
      flex-flow: row wrap;
      align-items: baseline;
      align-content: center;
      justify-content: space-between;
      column-gap: 8px;
    }
  }
</style>
