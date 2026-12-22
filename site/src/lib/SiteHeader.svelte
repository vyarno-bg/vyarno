<!--
  The masthead: the wordmark, the way to every tool, the theme and language
  controls, the skip link ahead of them, and the row that moves between the
  pages under one tab.

  Shared by every page because it is a CONTROL BAR, and a control that behaves
  differently on one page than on another is one a reader learns twice. Two
  props, the two things a page knows about itself:

    page     the Bulgarian path, which decides what is current, where the
             language link points and where the wordmark goes. `null` on
             /404.html, which has no counterpart in the other tree.
    tagline  the {bg, en} pair under the wordmark.

  The entries are `nav.js#BAR`, and this file draws them twice over from ONE
  list of links: as a row of words on a wide screen, and as a tab bar fixed to
  the bottom of a phone, where a thumb is. One DOM for both, so a crawler and a
  screen reader meet each destination once.

  **EVERY DESTINATION IS A WORD, and nothing is folded behind a `☰`.** The tap
  a disclosure costs is not the objection; `☰` has to be recognised before it
  can be used and a word does not, and this site is read by people who came for
  one number. The tab bar's icons sit above their words, never instead of them.
  The disclosures are the wide screen's entries with several pages: each a
  labelled button over them, and where a phone has a tab for the entry they are
  also the row under the bar on each of them.

  EVERY TARGET IS AT LEAST 44x44 CSS PX, on both layouts.
-->
<script>
  import { onMount } from "svelte";
  import {
    theme,
    lang,
    chooseLang,
    carryAcrossLanguage,
    langHref,
    toggleTheme,
  } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { BAR, currentness, FIGURED, rowAt, toolsIn } from "$lib/nav.js";
  import { loadAll } from "$lib/data.js";
  import { sofiaDay } from "$lib/view/freshness.js";
  import Icon from "$lib/Icon.svelte";

  /**
   * `query` is the part of this page's address that says what it shows, where
   * the page keeps one (`/ceni/?g=cp07`). Given, it is on the language link's
   * own href, so a new tab or a middle click lands on the same view; left out,
   * a plain click carries whatever the address holds.
   */
  const { page = null, tagline = COPY.brandSmall, query = null } = $props();

  /**
   * Where the layout changes, measured rather than picked off a device list: the
   * width at which the wordmark, the five words and the two controls fit one row
   * at 44px in BOTH languages, English being the wider. Below it the words are
   * the tab bar. The CSS below repeats it, and has to.
   */
  const WIDE = "(min-width: 960px)";

  /**
   * Where the language control points, and it is this page's own address.
   *
   * `/404.html` is the exception and passes `null`: it is served for whatever
   * path did not match, so there is no counterpart of it in the other tree to
   * offer. The other tree's root is the honest destination — a reader who
   * switches language from a page that does not exist gets a page that does.
   */
  const here = $derived(page ?? "/");

  /**
   * The wordmark's target, and the two answers are the same intent. On the
   * calculator, home is the page the reader is already on, so the wordmark is
   * an in-page jump past the bar. Everywhere else it is the route home.
   */
  const brandHref = $derived(page === "/" ? "#main" : langHref("/", $lang));

  const shared = $derived(rowAt(page));

  /**
   * The section the reader is looking at, or "" near the top of the page.
   *
   * The language control is a navigation to another document, so the browser
   * lands them at the top of it — and `/legal/` is 24 screens, `/market/` 16.
   * A fragment is what can carry a place across two documents without storing
   * anything: both trees are the same components, so the id under the reader
   * here exists there.
   *
   * Three things are skipped, and each of them lands the reader at the top
   * while claiming not to:
   *
   *   - the top of the page, where a fragment would only make the URL longer;
   *   - anything with no box of its own. An id inside an `<svg>` is usually a
   *     `<pattern>` or a `<clipPath>`, which reports a top of 0 and therefore
   *     beat every real section on `/how/` — a fragment naming a gradient;
   *   - the calculator. Its cards are mounted by the bundle, so the browser
   *     resolves the fragment before the element exists and does not come back
   *     to it. Its figures go across another way: `stores.js#carryAcrossLanguage`.
   *
   * Form controls are skipped too: landing on a text box is not landing on a
   * section. And a place a link named whose start is still on screen goes
   * across as named: `/ceni/` lands a row under the masthead, below the line
   * read here, so the row above it would be carried instead.
   */
  function nearestSectionId() {
    if (typeof document === "undefined" || page === "/") return "";
    const reading = scrollY + 80;
    if (reading < 240) return "";
    const named = location.hash && document.getElementById(location.hash.slice(1));
    const box = named?.parentElement?.closest("main") && named.getBoundingClientRect();
    if (box && box.height && box.top >= 0 && box.top < innerHeight) return named.id;
    let found = "";
    for (const el of document.querySelectorAll("main [id]")) {
      if (/^(input|select|textarea|button)$/i.test(el.tagName)) continue;
      if (el.closest("svg") || !el.getClientRects().length) continue;
      if (el.getBoundingClientRect().top + scrollY <= reading) found = el.id;
    }
    return found;
  }

  /**
   * Record the choice, and keep the reader's place if there is one to keep:
   * where they are on the page, and on a page that passes no `query`, whatever
   * query its address carries.
   *
   * The default action is only taken over for a plain left click: a modified
   * one is the reader asking for a new tab. With JavaScript off none of this
   * runs and the anchor's own href still goes to the counterpart page, which
   * is the property the control is a link for.
   */
  function switchLang(event, to, href) {
    chooseLang(to);
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    carryAcrossLanguage();
    const spot = nearestSectionId();
    const carried = query === null ? location.search : "";
    if (!spot && !carried) return;
    event.preventDefault();
    location.assign(`${href}${carried}${spot ? `#${spot}` : ""}`);
  }

  /**
   * What stays on screen while the page scrolls, and `--masthead-h` is its
   * height: the one property every sticky offset and landing margin on the
   * site reads (`BasketReadout.svelte`, the pages' `scroll-margin-top`). The
   * CSS below states it for a page whose bundle has not run.
   *
   * A wide screen keeps the bar, and the row of pages under it; a phone keeps
   * only that row, because its bar scrolls away and the tab bar is at
   * the other edge. **Over a fifth of the window nothing sticks** (200% text, a
   * phone on its side): what was there to be reachable would cover what it is
   * there for. The row goes first, then the bar.
   */
  let bar = $state();
  let sub = $state();
  let barLoose = $state(false);
  let subLoose = $state(false);

  $effect(() => {
    const el = bar;
    const row = sub;
    if (!el) return;
    const wide = matchMedia(WIDE);
    const root = document.documentElement;
    const measure = () => {
      const room = innerHeight / 5;
      const barH = wide.matches ? el.offsetHeight : 0;
      const subH = row ? row.offsetHeight : 0;
      barLoose = barH > room;
      subLoose = barLoose || barH + subH > room;
      const stuck = barLoose ? 0 : barH;
      if (row) row.style.top = `${stuck}px`;
      root.style.setProperty("--masthead-h", `${stuck + (subLoose ? 0 : subH)}px`);
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    if (row) sizes.observe(row);
    addEventListener("resize", measure);
    wide.addEventListener("change", measure);
    return () => {
      sizes.disconnect();
      removeEventListener("resize", measure);
      wide.removeEventListener("change", measure);
    };
  });

  /**
   * A group on a wide screen («Жилище», «Числата»): a button that opens its
   * pages, `nav.js#BAR`'s `menu` entries with `toolsIn` for the panel.
   *
   * A REAL DISCLOSURE, because it hides destinations: it opens on a click and
   * on Enter or Space, says so in `aria-expanded`, and closes on Escape, on a
   * press anywhere else and when focus leaves it, so one is open at a time.
   * Hover does not open it: a panel that opens under a passing pointer and
   * closes on the click meant for it is a control that fights the reader.
   *
   * Built only once the bundle runs. Served, the entry is the group's own link
   * (`nav.js#GROUPS` says where each goes), so a reader without JavaScript
   * loses one click and nothing else. Both are drawn the same size, so the
   * swap moves nothing.
   *
   * The panels' figures are fetched on the first open and not before, and so
   * is the arithmetic behind them: a third of the site's, which nobody needs
   * until they ask. A fetch that fails costs a line of figures rather than the
   * menu.
   */
  let mounted = $state(false);
  let open = $state(null);
  let figures = $state(null);
  let asked = false;
  const menus = $state({});
  const menuButtons = $state({});
  onMount(() => (mounted = true));

  function toggle(id) {
    open = open === id ? null : id;
    if (!open || asked) return;
    asked = true;
    Promise.all([import("$lib/view/nav.js"), loadAll("menu")]).then(
      ([{ toolFigures }, payloads]) => (figures = toolFigures(payloads, sofiaDay(Date.now()))),
      () => (asked = false)
    );
  }

  /**
   * An open panel is centred under its button and moved in as far as it takes
   * to keep inside the bar's margins: centred, the last word's panel runs past
   * the right edge of a 960px window.
   */
  function place(panel) {
    const row = bar?.querySelector(".wrap");
    if (!panel || !row) return;
    panel.style.setProperty("--nudge", "0px");
    const pad = parseFloat(getComputedStyle(row).paddingLeft);
    const edge = row.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const nudge =
      Math.min(0, edge.right - pad - box.right) || Math.max(0, edge.left + pad - box.left);
    panel.style.setProperty("--nudge", `${nudge}px`);
  }

  $effect(() => {
    const id = open;
    if (!id) return;
    const panel = menus[id]?.querySelector(".panel");
    const fit = () => place(panel);
    const away = (event) => {
      if (!menus[id]?.contains(event.target)) open = null;
    };
    const key = (event) => {
      if (event.key !== "Escape") return;
      open = null;
      menuButtons[id]?.focus();
    };
    fit();
    addEventListener("resize", fit);
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", key);
    return () => {
      removeEventListener("resize", fit);
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", key);
    };
  });
</script>

<!-- The skip link. The first Tab stop would otherwise be the wordmark, which
     announces itself as the logo and on every page but one navigates away. It
     is the one control under the 44px floor, because a target that is
     off-screen until focused has no size to hold. -->
<a class="skip" href="#main">
  <span class="l-bg">{COPY.skipK.bg}</span>
  <span class="l-en">{COPY.skipK.en}</span>
</a>
<header class="site" class:loose={barLoose} bind:this={bar}>
  <div class="wrap bar">
    <a class="brand" href={brandHref}>
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <rect x="2" y="6" width="4" height="14" rx="1" fill="var(--muted)" />
        <rect x="16" y="2" width="4" height="18" rx="1" fill="var(--real)" />
        <!-- One unbroken rule, matching favicon.svg and the bitmaps
             `scripts/make_og_image.py` draws. Solid because the Facebook
             profile picture is solid, and that copy of the mark is not ours
             to re-render. -->
        <path d="M6 19.25 L16 19.25" stroke="var(--real)" stroke-width="1.5" fill="none" />
      </svg>
      <span class="wm">
        <span class="l-bg">Вярно</span>
        <span class="l-en">Vyarno</span>
        <small>
          <span class="l-bg">{tagline.bg}</span>
          <span class="l-en">{tagline.en}</span>
        </small>
      </span>
    </a>
    <!-- One anchor per language, because the href differs and a pair is how
         this codebase writes anything that does: an English reader sent to the
         Bulgarian page would arrive at a document that declares `bg`. -->
    <nav class="routes" aria-label={t(COPY.routesNavK, $lang)}>
      <ul>
        {#each BAR as item (item.id)}
          {@const now = currentness(item, page)}
          <li class="item {item.on}" class:built={item.menu && mounted}>
            {#each ["bg", "en"] as l (l)}
              <a class="route l-{l}" href={langHref(item.href, l)} aria-current={now ?? undefined}>
                <span class="glyph"><Icon name={item.icon} /></span>
                <span class="word">{item.label[l]}</span>
                {#if item.menu}<span class="chev"><Icon name="chevron" size={16} /></span>{/if}
              </a>
            {/each}
            {#if item.menu && mounted}
              <div class="disclosure" bind:this={menus[item.id]}>
                <button
                  class="route"
                  aria-expanded={open === item.id}
                  aria-controls="{item.id}-panel"
                  aria-current={now ?? undefined}
                  bind:this={menuButtons[item.id]}
                  onclick={() => toggle(item.id)}
                >
                  <span class="word">{t(item.label, $lang)}</span>
                  <span class="chev"><Icon name="chevron" size={16} /></span>
                </button>
                <div class="panel" id="{item.id}-panel" hidden={open !== item.id}>
                  <ul>
                    {#each toolsIn(item.id) as tool (tool.id)}
                      {@const fig = figures?.[tool.id]}
                      <li>
                        <a
                          class="entry"
                          href={langHref(tool.href, $lang)}
                          aria-current={currentness(tool, page) ?? undefined}
                        >
                          <span class="badge"><Icon name={tool.icon} /></span>
                          <span class="text">
                            <span class="name">{t(tool.label, $lang)}</span>
                            <span class="asks">{t(tool.asks, $lang)}</span>
                            {#if FIGURED.includes(tool.id)}
                              <span class="fig">
                                {#if fig}
                                  <b>{fig.value[$lang]}</b>
                                  {fig.what[$lang]}
                                  {#if fig.assumes}
                                    <span class="assumes">{fig.assumes[$lang]}</span>
                                  {/if}
                                  <small>{fig.source[$lang]}</small>
                                {/if}
                              </span>
                            {/if}
                          </span>
                        </a>
                      </li>
                    {/each}
                  </ul>
                </div>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </nav>
    <div class="controls">
      <button class="pill" onclick={toggleTheme} aria-label={t(COPY.themeToggle, $lang)}>
        <Icon name={$theme === "dark" ? "sun" : "moon"} size={20} />
      </button>
      <!-- The language control, and it is a LINK rather than a button: the two
           languages are two URLs, and a handler that flipped a store would be
           unreachable with JavaScript off. -->
      <a
        class="pill l-bg"
        href={langHref(here, "en") + (query ?? "")}
        hreflang="en"
        aria-label={COPY.langToggle.bg}
        onclick={(e) => switchLang(e, "en", langHref(here, "en") + (query ?? ""))}
      >
        EN
      </a>
      <a
        class="pill l-en"
        href={langHref(here, "bg") + (query ?? "")}
        hreflang="bg"
        aria-label={COPY.langToggle.en}
        onclick={(e) => switchLang(e, "bg", langHref(here, "bg") + (query ?? ""))}
      >
        BG
      </a>
    </div>
  </div>
</header>
{#if shared}
  <!-- The pages under one tab, one tap apart: a buyer moves between the market,
       a city, the deal and the loan and back. Not the hub's own section chips,
       which move within `/market/`. A sibling of the header rather than inside
       it, so it sticks on a phone, where the bar above it scrolls away. -->
  <nav
    class="sub"
    class:loose={subLoose}
    aria-label={t(COPY.rowNavK, $lang, { entry: t(shared.label, $lang) })}
    bind:this={sub}
  >
    <div class="wrap">
      <ul class="seg" class:pairs={toolsIn(shared.id).length % 3 !== 0}>
        {#each toolsIn(shared.id) as tool (tool.id)}
          {@const now = currentness(tool, page)}
          <li>
            {#each ["bg", "en"] as l (l)}
              <a
                class="part tap l-{l}"
                href={langHref(tool.href, l)}
                aria-current={now ?? undefined}
              >
                <span class="glyph"><Icon name={tool.icon} size={18} /></span>
                <span>{tool.label[l]}</span>
              </a>
            {/each}
          </li>
        {/each}
      </ul>
    </div>
  </nav>
{/if}

<style>
  /**
   * `display` is set on single-class selectors only, and that is a rule
   * rather than a habit. Half of every link here is a `.l-bg` / `.l-en` pair,
   * hidden by `html[data-lang] .l-en` in `tokens.css`, which is (0,2,1). One
   * class plus Svelte's scoping class is (0,2,0) and loses to it; two classes
   * win, and the hidden language is drawn beside the other.
   */
  header.site {
    position: relative;
    z-index: 50;
    background: var(--hdr);
    /* `--control-line` and not `--line`: the bar's edge is the boundary between
       two surfaces a reader has to tell apart while one slides under the other,
       and `--line` on `--paper` is 1.40:1, a rule that is not there. */
    border-bottom: 1px solid var(--control-line);
  }
  /* Wraps rather than overflowing: at 200% text the wordmark alone is a
     phone's width, and the two switches take a row under it. */
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 16px;
    min-height: 60px;
  }
  /* The floor reaches the wordmark too: it is the target that goes home. */
  .brand {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 9px;
    min-height: 44px;
    font-weight: 700;
    font-size: var(--fs-h3);
    letter-spacing: -0.01em;
    text-decoration: none;
  }
  .brand .wm {
    display: flex;
    flex-direction: column;
    line-height: 1;
  }
  /* The tagline names the page on every entry but two, and on a phone it is
     the only thing at the top that does: the tab bar names the section. */
  .brand small {
    display: block;
    margin-top: 3px;
    font-family: var(--mono);
    font-weight: 400;
    font-size: var(--fs-micro);
    color: var(--muted);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  /* Room for the longest page name, so the menu stands in one place from page
     to page. A width and not a least one: the name may still be in a wider
     stand-in for its font, and then it runs into the gap. */
  @media (min-width: 960px) {
    .brand {
      flex: none;
      width: 11.1rem;
      white-space: nowrap;
    }
    :global(html[lang="en"]) .brand {
      width: 12.9rem;
    }
  }
  .routes ul,
  .seg {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .item {
    display: flex;
  }
  .route {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink-2);
    text-decoration: none;
    white-space: nowrap;
    font: inherit;
    background: none;
    border: 0;
    cursor: pointer;
  }
  .glyph,
  .chev {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .controls {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-left: auto;
  }
  /* The two switches, round so they read as switches beside the words, and
     edged at 3:1 because a reader finds them by their edge. */
  .pill {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    font-size: var(--fs-small);
    font-weight: 600;
    border: 1px solid var(--control-line);
    border-radius: var(--radius-pill);
    background: var(--surface);
    color: var(--ink-2);
    cursor: pointer;
    text-decoration: none;
  }
  .pill:hover {
    border-color: var(--ink-2);
    color: var(--ink);
  }

  /* ---- The phone: a top bar that scrolls away, the tab bar at the bottom -- */
  /**
   * `--tabbar-h` is the tab bar's height and the ONE property the page reserves
   * it through: the bar is drawn that tall, the body is padded by it so the
   * last line of every page clears it, and the scroll padding is set from it so
   * a control tabbed to or a field scrolled to is never under it. In px, with
   * the label capped at 13px, so five words still fit a 360px phone at 200%
   * text rather than pushing the page sideways; below 360px, at 12px.
   */
  @media screen and (max-width: 959.98px) {
    :global(:root) {
      --tabbar-h: calc(62px + env(safe-area-inset-bottom, 0px));
    }
    :global(:root:has(nav.sub)) {
      --masthead-h: 59px;
    }
    :global(body) {
      padding-bottom: var(--tabbar-h);
    }
    :global(html) {
      scroll-padding-bottom: var(--tabbar-h);
    }
    .routes {
      position: fixed;
      inset: auto 0 0;
      z-index: 60;
      height: var(--tabbar-h);
      padding: 0 var(--gutter) env(safe-area-inset-bottom, 0px);
      background: var(--surface);
      border-top: 1px solid var(--control-line);
      transition:
        transform 0.18s ease-out,
        visibility 0.18s;
    }
    /* Out of the keyboard's way. A tab bar riding on the on-screen keyboard
       covers the field being typed into on a short phone, and a reader typing
       a salary is not about to change page. Boxes, radios and sliders raise no
       keyboard and keep the bar. */
    :global(
        html:has(
          :is(
            input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"]),
            textarea
          ):focus
        )
      )
      .routes {
      transform: translateY(100%);
      visibility: hidden;
    }
    .routes ul {
      display: flex;
      justify-content: space-between;
      height: 61px;
    }
    .item {
      flex: 1 1 auto;
      min-width: 44px;
    }
    .wide {
      display: none;
    }
    .route {
      flex: 1;
      flex-direction: column;
      justify-content: flex-start;
      gap: 3px;
      padding-top: 7px;
      font-size: min(var(--fs-fine), 13px);
      line-height: 16px;
      font-weight: 500;
    }
    /* The current tab is marked three ways, so no one of them carries it alone:
       a filled shape behind the icon, a heavier word, and the accent. The shape
       gives way to a narrow tab rather than widening it at the long words' cost. */
    .route .glyph {
      width: 100%;
      max-width: 52px;
      height: 30px;
      border-radius: var(--radius-pill);
    }
    .route[aria-current] {
      color: var(--real-ink);
      font-weight: 700;
    }
    .route[aria-current] .glyph {
      background: var(--real-soft);
    }
    .route .chev,
    .disclosure {
      display: none;
    }
  }
  /* Below 360px five words at 13px between 16px edges met: «Заплата» ran
     into «Жилище». */
  @media screen and (max-width: 359.98px) {
    .routes {
      padding-inline: 8px;
    }
    .route {
      font-size: min(var(--fs-fine), 12px);
    }
  }

  /* ---- A wide screen: one sticky row of words ---------------------------- */
  @media screen and (min-width: 960px) {
    :global(:root) {
      --masthead-h: 65px;
    }
    :global(:root:has(nav.sub)) {
      --masthead-h: 124px;
    }
    header.site {
      position: sticky;
      top: 0;
      backdrop-filter: blur(10px);
    }
    header.site.loose {
      position: static;
    }
    .bar {
      min-height: 64px;
    }
    .routes {
      margin-left: clamp(8px, 2.5vw, 40px);
    }
    .routes ul {
      display: flex;
      align-items: center;
      gap: 2px;
    }
    .phone,
    .route .glyph {
      display: none;
    }
    .route {
      gap: 4px;
      height: 44px;
      padding: 0 16px;
      border-radius: var(--radius-pill);
      font-size: var(--fs-body);
      font-weight: 500;
    }
    .route:hover {
      color: var(--ink);
      background: var(--wash);
    }
    /* The page a reader is on, as a filled shape: unmistakable from across the
       room, and nothing like the hover, which only tints. */
    .route[aria-current] {
      color: var(--surface);
      background: var(--ink);
    }
    .built > .route {
      display: none;
    }
    .disclosure {
      position: relative;
    }
    .route[aria-expanded="true"]:not([aria-current]) {
      color: var(--real-ink);
      background: var(--real-soft);
    }
    .route[aria-expanded="true"] .chev {
      transform: rotate(180deg);
    }
    .chev {
      margin-right: -6px;
      transition: transform 0.15s ease-out;
    }
    .panel {
      position: absolute;
      top: calc(100% + 10px);
      left: 50%;
      translate: calc(-50% + var(--nudge, 0px)) 0;
      width: min(46rem, calc(100vw - 2 * var(--gutter)));
      padding: 8px;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius-card);
      box-shadow: var(--lift);
    }
    .panel[hidden] {
      display: none;
    }
    /* Top-aligned, each entry the height of its row: the bar's own list
       centres its items, and an entry with a longer figure beside a shorter
       one would leave the shorter floating halfway down. */
    .panel ul {
      display: grid;
      grid-template-columns: 1fr 1fr;
      align-items: stretch;
      gap: 4px;
    }
    .panel li {
      display: flex;
    }
    /* An odd count ends on one entry across both columns, not beside a hole. */
    .panel li:last-child:nth-child(odd) {
      grid-column: 1 / -1;
    }
    .entry {
      display: flex;
      flex: 1;
      gap: 14px;
      align-items: flex-start;
      padding: 14px;
      border-radius: var(--radius-tile);
      color: var(--ink);
      text-decoration: none;
    }
    .entry:hover,
    .entry[aria-current] {
      background: var(--wash);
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
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .name {
      font-weight: 600;
      font-size: var(--fs-lead);
      line-height: 1.3;
    }
    .asks {
      font-size: var(--fs-meta);
      line-height: 1.4;
      color: var(--ink-2);
    }
    .fig {
      min-height: 2.6em;
      margin-top: 4px;
      font-size: var(--fs-small);
      line-height: 1.3;
      color: var(--ink-2);
    }
    .fig b {
      font-family: var(--mono);
      font-weight: 600;
      color: var(--ink);
    }
    .fig small,
    .assumes {
      display: block;
    }
    .fig small {
      font-size: var(--fs-fine);
      color: var(--muted);
    }
  }

  /* ---- The row of one tab's pages ----------------------------------------- */
  .sub {
    position: sticky;
    top: 0;
    z-index: 45;
    padding-block: 6px;
    background: var(--hdr);
    border-bottom: 1px solid var(--line);
  }
  .sub.loose {
    position: static;
  }
  /* Each segment as wide as its word, so six fit a 360px phone, and a second
     line where enlarged text leaves them no room on one. */
  .seg {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    padding: 2px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 23px;
  }
  .seg li {
    display: flex;
    flex: 1 1 auto;
  }
  .part {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 44px;
    min-height: 40px;
    padding: 0 4px;
    border-radius: var(--radius-pill);
    color: var(--ink-2);
    font-size: min(var(--fs-meta), 16px);
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
  }
  .part:hover {
    color: var(--ink);
    background: var(--wash);
  }
  .part[aria-current] {
    color: var(--surface);
    background: var(--ink);
    font-weight: 600;
  }
  /* The icons once a segment has room for one beside its word. */
  .part .glyph {
    display: none;
  }
  @media screen and (min-width: 600px) {
    .part .glyph {
      display: flex;
    }
  }
  /* Six words at 14px are wider than a 390px phone, and at 13px than a 360px
     one. Each step is the largest that keeps the row one line, and under them
     the row is two lines of three rather than five words and a stray. */
  @media screen and (max-width: 411.98px) {
    .part {
      padding: 0 3px;
      font-size: min(var(--fs-small), 16px);
    }
  }
  @media screen and (max-width: 371.98px) {
    .part {
      font-size: min(var(--fs-fine), 16px);
    }
  }
  @media screen and (max-width: 353.98px) {
    .seg {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    /* A group of two or four, where three to a row leave a hole. */
    .seg.pairs {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .part {
      font-size: min(var(--fs-small), 16px);
    }
  }
  @media screen and (min-width: 960px) {
    .sub {
      top: 65px;
    }
    .seg {
      display: inline-flex;
    }
    .part {
      padding: 0 18px;
    }
  }

  /* Off-screen until focused. `left` rather than `display: none` or
     `visibility: hidden`, because both take the link out of the tab order and
     it exists to BE the first tab stop. */
  .skip {
    position: absolute;
    left: -999px;
  }
  .skip:focus {
    left: 16px;
    top: 10px;
    z-index: 99;
    background: var(--surface);
    padding: 8px 12px;
    border: 1px solid var(--ink);
    border-radius: 6px;
    color: var(--ink);
    text-decoration: none;
  }
</style>
