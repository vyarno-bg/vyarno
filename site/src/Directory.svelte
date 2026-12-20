<script>
  /**
   * `/vsichko/` — every page of the site, on one page.
   *
   * The phone's fifth tab, and the answer to "what is on this site" for a
   * reader the masthead's five words did not answer: every tool by its group
   * with what it promises and its live figure, every city's page by name, the
   * legal documents and where the project lives. Prerendered like every other
   * entry, so a crawler and a reader without JavaScript get the whole list,
   * and `verify_render_prerender.mjs` holds that every page the build writes
   * is reachable from here or from `nav.js`.
   *
   * `/support/` is reached from this page's footer and is not listed in its
   * body: `support.js` rule 1 counts the places that render the funding copy,
   * and a directory entry would be a third.
   */
  import { onMount } from "svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import ToolTiles from "./lib/ToolTiles.svelte";
  import Icon from "./lib/Icon.svelte";
  import { COPY } from "./lib/content.js";
  import { lang, langHref } from "./lib/stores.js";
  import { loadAll } from "./lib/data.js";
  import { CONTACT, FACEBOOK_URL, LEGAL_NAV, REPO_URL } from "./lib/legal-nav.js";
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

  const ELSEWHERE = [
    { id: "code", icon: "code", href: REPO_URL, label: COPY.dirProjectCode, rel: "noopener" },
    {
      id: "fb",
      icon: "talk",
      href: FACEBOOK_URL,
      label: COPY.dirProjectFacebook,
      rel: "me noopener",
    },
  ];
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

  {#each GROUPS as group (group.id)}
    <section aria-labelledby="g-{group.id}">
      <h2 id="g-{group.id}">
        <span class="l-bg">{group.label.bg}</span>
        <span class="l-en">{group.label.en}</span>
      </h2>
      <ToolTiles rows tools={toolsIn(group.id)} {figures} />
      {#if group.id === "housing" && roster.length}
        <h3 id="cities">
          <span class="l-bg">{COPY.dirCitiesK.bg}</span>
          <span class="l-en">{COPY.dirCitiesK.en}</span>
        </h3>
        <ul class="cities l-bg">
          {#each citiesBg as city (city.code)}
            <li><a class="city" href={langHref(city.href, "bg")}>{city.bgName}</a></li>
          {/each}
        </ul>
        <ul class="cities l-en">
          {#each citiesEn as city (city.code)}
            <li><a class="city" href={langHref(city.href, "en")}>{city.enName}</a></li>
          {/each}
        </ul>
      {/if}
    </section>
  {/each}

  <section aria-labelledby="g-docs">
    <h2 id="g-docs">
      <span class="l-bg">{COPY.footerGroupLegalK.bg}</span>
      <span class="l-en">{COPY.footerGroupLegalK.en}</span>
    </h2>
    <ul class="links">
      {#each LEGAL_NAV as doc (doc.id)}
        <li>
          {#each ["bg", "en"] as l (l)}
            <a class="link l-{l}" href={langHref(`/legal/#${doc.id}`, l)}>
              <Icon name="doc" size={20} />
              {doc.nav[l]}
            </a>
          {/each}
        </li>
      {/each}
    </ul>
  </section>

  <section aria-labelledby="g-project">
    <h2 id="g-project">
      <span class="l-bg">{COPY.footerGroupProjectK.bg}</span>
      <span class="l-en">{COPY.footerGroupProjectK.en}</span>
    </h2>
    <ul class="links">
      {#each ELSEWHERE as place (place.id)}
        <li>
          <a class="link" href={place.href} target="_blank" rel={place.rel}>
            <Icon name={place.icon} size={20} />
            <span class="l-bg">{place.label.bg}</span>
            <span class="l-en">{place.label.en}</span>
          </a>
        </li>
      {/each}
      <li>
        <a class="link" href="mailto:{CONTACT.general}">
          <Icon name="mail" size={20} />
          <span class="l-bg">{COPY.dirProjectMail.bg}</span>
          <span class="l-en">{COPY.dirProjectMail.en}</span>
        </a>
      </li>
    </ul>
  </section>
</main>

<SiteFooter page="all" />

<style>
  .dir {
    max-width: var(--maxw);
    padding-block: 30px 10px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h1 {
    margin: 0 0 10px;
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.15;
  }
  .lede {
    max-width: var(--measure);
    margin: 0;
    font-size: var(--fs-lead);
    color: var(--ink-2);
  }
  section {
    margin-top: 36px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* The footer's register for a group's name, larger: here the group is the
     page's own structure rather than a column head. */
  h2 {
    margin: 0 0 14px;
    font-size: var(--fs-body);
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  h3 {
    margin: 22px 0 10px;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* A city is a word to tap, 44px tall, so the list wraps into rows a thumb
     can tell apart. `display` on single classes only: `.cities` and `.link`
     are halves of a language pair. */
  .cities,
  .links {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .cities {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .city {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 16px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    color: var(--ink);
    font-size: var(--fs-meta);
    text-decoration: none;
  }
  .city:hover,
  .link:hover {
    border-color: var(--control-line);
  }
  .links {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    gap: 8px;
  }
  .links li {
    display: flex;
  }
  .link {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 12px;
    min-height: 52px;
    padding: 0 16px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-tile);
    color: var(--ink);
    text-decoration: none;
    /* «Идентификация» at 200% text is wider than a 320px phone leaves it. */
    overflow-wrap: anywhere;
    hyphens: auto;
  }
  .link :global(.icon) {
    color: var(--real-ink);
  }
</style>
