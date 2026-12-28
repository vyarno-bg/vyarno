<!--
  The masthead: the wordmark, the way to every tool, the theme and language
  controls, the skip link ahead of them, and the row that moves between the
  pages under one tab.

  Shared by every page because it is a CONTROL BAR, and a control that behaves
  differently on one page than on another is one a reader learns twice. Its
  props are what a page knows about itself:

    page     the Bulgarian path, which decides what is current, where the
             language link points and where the wordmark goes. `null` on
             /404.html, which has no counterpart in the other tree.
    tagline  the {bg, en} pair under the wordmark.
    query    what the page's address says it shows, where it says something.

  The five words are `nav.js#TABS`, and this file draws them twice over from ONE
  list of links: as a row of words on a wide screen, and as a tab bar fixed to
  the bottom of a phone, where a thumb is. One DOM for both, so a crawler and a
  screen reader meet each destination once. Under the bar stands the row of the
  tab's own answers, on both.

  **EVERY DESTINATION IS A WORD, and nothing is folded behind a `☰`.** The tap
  a disclosure costs is not the objection; `☰` has to be recognised before it
  can be used and a word does not, and this site is read by people who came for
  one number. The icons sit above their words, never instead of them. On a wide
  screen each word is a labelled button over its answers and their questions.
  A phone's top bar carries «Всичко», the way to every answer a tab's word did
  not give away.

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
  import { currentness, DIRECTORY, tabAt, TABS, toolsIn } from "$lib/nav.js";
  import { arrival, fragment, isSwitch } from "$lib/fragment.js";
  import { loadAll } from "$lib/data.js";
  import { sofiaDay } from "$lib/view/freshness.js";
  import Icon from "$lib/Icon.svelte";
  import Mark from "$lib/Mark.svelte";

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
   * at 44px in BOTH languages. Below it the words are the tab bar. The CSS below
   * repeats it, and has to.
   */
  const WIDE = "(min-width: 960px)";
  /** Where the row under the bar has room for every answer and not a phone's five or six. */
  const ROOMY = "(min-width: 600px)";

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

  /**
   * The answer the reader is on. The address says which, anchor included:
   * `/#q-rent-h` is «Наем» under «Имоти» and plain `/` is «Моите разходи» under
   * «Цени», and a reader who tapped one word has to find that word marked. The
   * served page has no anchor to read, so it marks the page's own. The word
   * itself and its row are of the address they came by: «Без работа» pressed in
   * the sick pay card is an answer under «Заплата», and the reader has not left.
   */
  let roomy = $state(true);
  onMount(() => {
    const room = matchMedia(ROOMY);
    const measure = () => (roomy = room.matches);
    measure();
    room.addEventListener("change", measure);
    return () => room.removeEventListener("change", measure);
  });
  const mark = $derived((item) => currentness(item, page, $fragment, roomy) ?? undefined);
  const markTab = $derived((tab) => currentness(tab, page, $arrival, roomy) ?? undefined);
  const shared = $derived(tabAt(page, $arrival));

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
   *   - the calculator, whose cards are not in the served page at their place.
   *     Its figures go across another way: `stores.js#carryAcrossLanguage`.
   *
   * Form controls are skipped too: landing on a text box is not landing on a
   * section. And a place a link named goes across as named while its start is
   * on screen: `/ceni/` lands a row under the masthead, below the line read
   * here, so the row above it would be carried instead. One half of the page's
   * switch goes across wherever the reader is, being what the page shows.
   */
  function nearestSectionId() {
    if (typeof document === "undefined") return "";
    const named = document.getElementById(location.hash.slice(1));
    if (isSwitch(named)) return named.id;
    const box = named?.parentElement?.closest("main") && named.getBoundingClientRect();
    const reading = scrollY + 80;
    if (reading < 240) return "";
    if (box && box.height && box.top >= 0 && box.top < innerHeight) return named.id;
    if (page === "/") return "";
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
   * there for. The row goes first, then the bar. On a phone the row and the tab
   * bar hold both edges, and past a quarter of the screen the row lets go.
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
      const tabs = wide.matches ? 0 : el.querySelector(".routes").offsetHeight;
      barLoose = barH > room;
      subLoose = barLoose || barH + subH > room || (tabs && subH + tabs > innerHeight / 4);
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
   * A word on a wide screen: a button that opens its answers.
   *
   * A REAL DISCLOSURE, because it hides destinations: it opens on a click and
   * on Enter or Space, says so in `aria-expanded`, and closes on Escape, on a
   * press anywhere else and when focus leaves it, so one is open at a time.
   * Hover does not open it: a panel that opens under a passing pointer and
   * closes on the click meant for it is a control that fights the reader.
   *
   * Built only once the bundle runs. Served, the word is the link to its first
   * answer, so a reader without JavaScript loses one click and nothing else.
   * Both are drawn the same size, so the swap moves nothing.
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
      <Mark />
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
        {#each TABS as tab (tab.id)}
          <li class="item" class:built={mounted}>
            {#each ["bg", "en"] as l (l)}
              <a class="route l-{l}" href={langHref(tab.href, l)} aria-current={markTab(tab)}>
                <span class="glyph"><Icon name={tab.icon} /></span>
                <span class="word">{tab.label[l]}</span>
                <span class="chev"><Icon name="chevron" size={16} /></span>
              </a>
            {/each}
            {#if mounted}
              <div class="disclosure" bind:this={menus[tab.id]}>
                <button
                  class="route"
                  aria-expanded={open === tab.id}
                  aria-controls="{tab.id}-panel"
                  aria-current={markTab(tab)}
                  bind:this={menuButtons[tab.id]}
                  onclick={() => toggle(tab.id)}
                >
                  <span class="word">{t(tab.label, $lang)}</span>
                  <span class="chev"><Icon name="chevron" size={16} /></span>
                </button>
                <div class="panel" id="{tab.id}-panel" hidden={open !== tab.id}>
                  <ul>
                    {#each toolsIn(tab.id) as tool (tool.id)}
                      {@const fig = figures?.[tool.figure]}
                      <li>
                        <a
                          class="entry"
                          href={langHref(tool.href, $lang)}
                          aria-current={mark(tool)}
                          onclick={() => (open = null)}
                        >
                          <span class="badge"><Icon name={tool.icon} /></span>
                          <span class="text">
                            <span class="name">{t(tool.label, $lang)}</span>
                            <span class="asks">{t(tool.asks, $lang)}</span>
                            {#if tool.figure}
                              <!-- No publisher: the page it opens and
                                   `/vsichko/` both cite it. -->
                              <span class="fig">
                                {#if fig}<b>{fig.value[$lang]}</b> {fig.what[$lang]}{/if}
                              </span>
                            {/if}
                          </span>
                        </a>
                      </li>
                    {/each}
                  </ul>
                  <a
                    class="every tap"
                    href={langHref(DIRECTORY.href, $lang)}
                    onclick={() => (open = null)}
                  >
                    {t(COPY.othersAll, $lang)} →
                  </a>
                </div>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </nav>
    <div class="controls">
      <!-- A phone's one tap to the whole list. A place like the five under the
           thumb, so it is drawn as they are and not as the switches beside it. -->
      {#each ["bg", "en"] as l (l)}
        <a class="all l-{l}" href={langHref(DIRECTORY.href, l)} aria-current={mark(DIRECTORY)}>
          <Icon name={DIRECTORY.icon} size={20} />
          <span>{DIRECTORY.label[l]}</span>
        </a>
      {/each}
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
  <!-- The answers under one tab, one tap apart: a buyer moves between the
       prices, a city, the costs of the deal and back. Not a page's own section
       chips, which move within it. A sibling of the header rather than inside
       it, so it sticks on a phone, where the bar above it scrolls away. -->
  <nav
    class="sub"
    class:loose={subLoose}
    aria-label={t(COPY.rowNavK, $lang, { entry: t(shared.label, $lang) })}
    bind:this={sub}
  >
    <div class="wrap">
      <ul class="seg" class:pairs={toolsIn(shared.id).length === 4}>
        {#each toolsIn(shared.id) as tool (tool.id)}
          <li class:wide={tool.wide}>
            {#each ["bg", "en"] as l (l)}
              <a class="part tap l-{l}" href={langHref(tool.href, l)} aria-current={mark(tool)}>
                <span class="glyph"><Icon name={tool.icon} size={18} /></span>
                <span class:whole={tool.short}>{tool.label[l]}</span>
                {#if tool.short}
                  <span class="brief">{tool.short[l]}</span>
                {/if}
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
  /* Whatever a link names lands under the bars and not behind them. `:where`,
     so a page with something of its own to clear says so in one class; and a
     card's heading brings the edge of its card. */
  :global(:where(main [id])) {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  :global(:where(main .m-card > [id])) {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 1.75rem);
  }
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
  .brand small {
    display: block;
    margin-top: 3px;
    font-weight: 400;
    font-size: var(--fs-fine);
    letter-spacing: 0;
    color: var(--muted);
  }
  /* Raised text grows the row as far as one line of it holds at this width, and
     `--room` is what the window has over the narrowest: on two lines the menu
     touched the name over it and the edge under it. */
  @media (min-width: 960px) {
    header.site,
    .sub {
      --room: max(0px, 100vw - 980px);
    }
    /* Room for the longest page name, so the menu stands in one place from page
       to page. A width and not a least one: the name may still be in a wider
       stand-in for its font, and then it runs into the gap. */
    .brand {
      flex: none;
      width: min(11.1rem, 178px + 0.32 * var(--room));
      white-space: nowrap;
      font-size: min(var(--fs-h3), 20px + 0.036 * var(--room), 32px);
    }
    .brand small {
      font-size: min(var(--fs-fine), 12px + 0.02 * var(--room), 19px);
    }
    :global(html[lang="en"]) .brand {
      width: min(12.9rem, 206px + 0.32 * var(--room));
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
  .all {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-width: 44px;
    height: 44px;
    font-size: min(var(--fs-micro), 13px);
    line-height: 14px;
    font-weight: 400;
    color: var(--ink-2);
    text-decoration: none;
  }
  .all[aria-current] {
    color: var(--real-ink);
    font-weight: 700;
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
    font-size: min(var(--fs-small), 19px);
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
   * the labels capped, so that five words fit a phone at 200% text rather than
   * pushing the page sideways.
   */
  @media screen and (max-width: 959.98px) {
    :global(:root) {
      --tabbar-h: calc(62px + env(safe-area-inset-bottom, 0px));
    }
    :global(:root:has(nav.sub)) {
      --masthead-h: 55px;
    }
    /* Low, both of them: over the page's first answer they are a seventh of a
       740px screen. A long tagline takes a second line before the controls take
       a second row. */
    .bar {
      column-gap: 10px;
      min-height: 54px;
    }
    .brand {
      flex: 1 1 7rem;
    }
    :global(body) {
      padding-bottom: var(--tabbar-h);
    }
    /* Both bars come back once the press that ended the typing is over: under
       the pointer at once, they take the press meant for what stood there.
       `!important` over the reduced-motion reset: it is a wait and no movement. */
    :global(html) {
      --row-stays: sticky;
      --tabs-while-typing: visible;
      --tabs-down: 0%;
      scroll-padding-bottom: var(--tabbar-h);
      transition:
        --row-stays 0.4s step-end allow-discrete,
        --tabs-while-typing 0.4s step-end allow-discrete,
        --tabs-down 0.4s step-end allow-discrete !important;
    }
    .routes {
      position: fixed;
      inset: auto 0 0;
      z-index: 60;
      height: var(--tabbar-h);
      padding: 0 var(--gutter) env(safe-area-inset-bottom, 0px);
      background: var(--surface);
      border-top: 1px solid var(--control-line);
      visibility: var(--tabs-while-typing);
      transform: translateY(var(--tabs-down));
      transition:
        transform 0.18s ease-out,
        visibility 0.18s;
    }
    /* Out of the keyboard's way. A tab bar riding on the on-screen keyboard
       covers the field being typed into on a short phone, and a reader typing
       a salary is not about to change page. The row goes too, or the box
       brought to the top of the window stands a row lower and its answer is
       behind the keyboard. Boxes, radios and sliders raise no keyboard. */
    :global(
      html:has(
        :is(
          input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"]),
          textarea
        ):focus
      )
    ) {
      --masthead-h: 0px !important;
      --row-stays: static;
      transition: none !important;
      --tabs-while-typing: hidden;
      --tabs-down: 100%;
    }
    /* And for the basket's own strip, which carries the answer to the top of
       the window (`BasketReadout.svelte`) and would be behind the row. */
    :global(html[data-pinned]) {
      --row-stays: static;
      transition-property: --tabs-while-typing, --tabs-down !important;
    }
    .routes ul {
      display: flex;
      justify-content: space-between;
      height: 61px;
    }
    /* As much air beside each word as beside every other, so the one of three
       words is held as far from its neighbours as they are from theirs. */
    .item {
      flex: 1 1 auto;
      min-width: 44px;
    }
    .route {
      flex: 1;
      flex-direction: column;
      justify-content: flex-start;
      gap: 3px;
      padding-top: 7px;
      font-size: min(var(--fs-fine), 13px);
      line-height: 16px;
      font-weight: 400;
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
  /* Over a fifth of the window here too (1280px at 400% is 320 by 225): the
     tabs stand under the bar and scroll away with it. A mouse, because a phone's
     keyboard can leave as little and has put the tabs away already. */
  @media screen and (max-width: 959.98px) and (max-height: 310px) and (pointer: fine) {
    :global(:root) {
      --tabbar-h: 0px;
    }
    .routes {
      position: static;
      flex: none;
      order: 1;
      width: calc(100% + 2 * var(--gutter));
      margin-inline: calc(-1 * var(--gutter));
      height: auto;
      visibility: visible;
      transform: none;
    }
  }
  /* With the text raised, five words at 13px meet on a 360px phone. */
  @media screen and (max-width: 374.98px) {
    .route {
      font-size: min(var(--fs-fine), 12px);
    }
  }
  /* And at 12px, on a 320px one, «Болнични и деца» stands 5px from its
     neighbours. */
  @media screen and (max-width: 339.98px) {
    .route {
      font-size: min(var(--fs-micro), 11px);
    }
  }
  @media screen and (max-width: 359.98px) {
    .routes {
      padding-inline: 8px;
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
    .all,
    .route .glyph {
      display: none;
    }
    .route {
      gap: 4px;
      height: 44px;
      padding: 0 14px;
      border-radius: var(--radius-pill);
      font-size: min(var(--fs-body), 15px + 0.027 * var(--room), 24px);
      font-weight: 400;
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
      width: min(50rem, calc(100vw - 2 * var(--gutter)));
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
       centres its items, and an entry with a figure beside one without would
       leave the shorter floating halfway down. */
    .panel ul {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: stretch;
      gap: 4px;
    }
    .panel li {
      display: flex;
      min-width: 0;
    }
    .entry {
      display: flex;
      flex: 1;
      min-width: 0;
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
    /* Its line is held from the first open, so the figures arrive into it. A
       second one breaks in the middle, clear of the day it ends on. */
    .fig {
      text-wrap: balance;
      min-height: 1.4em;
      margin-top: 2px;
      font-size: var(--fs-small);
      line-height: 1.4;
      color: var(--ink-2);
    }
    .fig b {
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }
    .every {
      display: block;
      margin: 8px 6px 0;
      padding: 12px 8px 6px;
      border-top: 1px solid var(--line);
      font-size: var(--fs-body);
      color: var(--real-ink);
      text-decoration: none;
    }
    .every:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  }

  /* ---- The row of one tab's answers --------------------------------------- */
  .sub {
    position: var(--row-stays, sticky);
    top: 0;
    z-index: 45;
    padding-block: 4px;
    background: var(--paper);
    border-bottom: 1px solid var(--line);
  }
  .sub.loose {
    position: static;
  }
  .sub .wrap {
    container-type: inline-size;
  }
  /* Each segment as wide as its word, so five fit a 360px phone. The switches in
     `card.css` share the class and clip; here that would cut the focus ring. */
  .seg {
    display: flex;
    overflow: visible;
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
    font-weight: 400;
    line-height: 1.15;
    text-decoration: none;
    white-space: nowrap;
  }
  .part:hover {
    color: var(--ink);
    background: var(--wash);
  }
  /* Filled and no heavier, or every word after it stands elsewhere on the next
     page of the row. */
  .part[aria-current] {
    color: var(--surface);
    background: var(--ink);
  }
  .part .glyph,
  .brief {
    display: none;
  }
  /* The longest five keep 10px between them at 14px from a 410px phone up, at
     13px from 370px and at 12px from 360px. Of the row and in `rem`, so raised
     text takes the step its words need. */
  @container (max-width: 24.4rem) {
    .part {
      padding: 0 3px;
      font-size: min(var(--fs-small), 16px);
    }
  }
  @container (max-width: 21.8rem) {
    .part {
      font-size: min(var(--fs-fine), 16px);
    }
  }
  /* Under them the row is two lines, three words and two, or two and two,
     rather than four words and a stray. */
  @container (max-width: 21rem) {
    .seg li {
      flex-basis: 30%;
    }
    .seg.pairs li {
      flex-basis: 40%;
    }
    .part {
      font-size: min(var(--fs-small), 16px);
    }
  }
  /* The icons once every segment has room for one beside its word. */
  @container (min-width: 44rem) {
    .part .glyph {
      display: flex;
    }
  }
  /* Its frame stands out into the gutter, so its first word is what lines up
     with the page. */
  @media screen and (max-width: 599.98px) {
    .sub .wrap {
      padding-inline: 10px;
    }
    .seg .wide,
    .whole {
      display: none;
    }
    .brief {
      display: block;
      text-align: center;
      white-space: pre-line;
    }
  }
  @media screen and (min-width: 960px) {
    .sub {
      top: 65px;
      padding-block: 6px;
    }
    .seg {
      width: fit-content;
    }
    .part {
      padding: 0 18px;
      font-size: min(var(--fs-meta), 16px + 0.02 * var(--room), 20px);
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
