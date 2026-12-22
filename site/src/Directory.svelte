<script>
  /**
   * `/vsichko/` — every page of the site, on one page.
   *
   * The phone's fifth tab, and the answer to "what is on this site" for a
   * reader the masthead's five words did not answer: every tool by its group
   * with the question it answers and its live figure, and every city's page by name
   * with its price. The documents and the project's own addresses are the
   * footer's, which this page ends on, so the body does not say them twice.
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
  import { GROUPS, toolsIn } from "./lib/nav.js";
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

  <div class="groups">
    {#each GROUPS as group (group.id)}
      <section class="group {group.id}" aria-labelledby="g-{group.id}">
        <h2 id="g-{group.id}">
          <span class="l-bg">{group.label.bg}</span>
          <span class="l-en">{group.label.en}</span>
        </h2>
        <ul class="tools">
          {#each toolsIn(group.id) as tool (tool.id)}
            {@const fig = figures[tool.id]}
            <li>
              {#each ["bg", "en"] as l (l)}
                <a class="tile l-{l}" href={langHref(tool.href, l)}>
                  <span class="badge"><Icon name={tool.icon} /></span>
                  <span class="text">
                    <span class="name">{tool.label[l]}</span>
                    <span class="asks">{tool.asks[l]}</span>
                    {#if fig}
                      <span class="fig">
                        <b class="mono">{fig.value[l]}</b>
                        {fig.what[l]}{#if fig.assumes}, {fig.assumes[l]}{/if}
                      </span>
                      <small>{fig.source[l]}</small>
                    {/if}
                  </span>
                </a>
              {/each}
            </li>
          {/each}
        </ul>
        {#if group.id === "housing" && roster.length}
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
                    <!-- The tile above quotes one of these, on the same terms. -->
                    {#if figures.cities}<b class="mono">{euro(city.eurPerM2, l)}</b>{/if}
                  </a>
                </li>
              {/each}
            </ul>
          {/each}
        {/if}
      </section>
    {/each}
  </div>

  <p class="readers">
    <a class="tap l-bg" href={langHref("/posetiteli/", "bg")}>{COPY.visitsH1.bg}</a>
    <a class="tap l-en" href={langHref("/posetiteli/", "en")}>{COPY.visitsH1.en}</a>
  </p>
</main>

<SiteFooter page="all" />

<style>
  .dir {
    padding-block: 28px 10px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h1 {
    margin: 0;
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.12;
    letter-spacing: -0.018em;
  }
  .lede {
    max-width: var(--measure);
    margin: 10px 0 0;
    font-size: var(--fs-strong);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .group {
    margin-top: 28px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h2 {
    margin: 0 0 12px;
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
  }
  h3 {
    margin: 22px 0 6px;
    font-size: var(--fs-strong);
    font-weight: 600;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .readers {
    margin: 28px 0 0;
    font-size: var(--fs-meta);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* One sheet a group, ruled into its pages: a menu rather than a wall of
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
  /* `display` on single classes only: `.tile` and `.cities` are halves of a
     language pair, whose hiding rule outranks one class. */
  .tile {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: 14px;
    padding: 16px;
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
    margin-top: 2px;
    font-size: var(--fs-body);
    line-height: 1.4;
    color: var(--ink-2);
  }
  /* The figure is in the ink, not the accent: the accent says "your number is
     the good one" on this site, and prices rising is nobody's good news. */
  .fig {
    margin-top: 6px;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .fig b {
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink);
  }
  /* A space in the mono face is a whole digit wide. */
  .fig b,
  .city b {
    word-spacing: -0.3em;
  }
  small {
    font-size: var(--fs-fine);
    line-height: 1.4;
    color: var(--muted);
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
    font-weight: 500;
    color: var(--ink-2);
  }
  @media (min-width: 40em) {
    .housing .tools {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    /* An odd count ends on one page across both columns, not beside a hole. */
    .housing .tools li:last-child:nth-child(odd) {
      grid-column: 1 / -1;
    }
  }
  /* Housing holds most of the pages and every city, so it takes a wide screen's
     main column, and the numbers close the page across both. */
  @media (min-width: 64em) {
    .groups {
      display: grid;
      grid-template-columns: minmax(0, 22rem) minmax(0, 1fr);
      column-gap: 3rem;
    }
    .numbers {
      grid-column: 1 / -1;
    }
    .numbers .tools {
      grid-template-columns: repeat(3, minmax(0, 1fr));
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
