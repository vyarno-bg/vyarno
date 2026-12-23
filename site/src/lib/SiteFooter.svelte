<script>
  /**
   * The site footer. Shared by the calculator, the legal page and the 404 —
   * one place, so the upstream attribution and the legal links cannot exist
   * on one page and be missing from another.
   *
   * Six things live here and they are not interchangeable:
   *
   * 1. **Upstream attribution** (`COPY.footerNote`) — a licence condition of
   *    several publishers and the product's credibility claim. Never shorten
   *    it. Guarded by `verify_legal.mjs` §"the footer credits every upstream
   *    the pipeline pulls from".
   * 2. **The legal links** — ЗЕТ чл. 4 requires the provider's identifying
   *    information to be permanently and directly accessible, which means a
   *    link from every page rather than a page you have to know about.
   *    Guarded by `verify_legal.mjs` §"the footer links every legal document,
   *    and the page renders every one".
   * 3. **The build stamp** — so a support conversation can start with "which
   *    build are you on" instead of guessing. Discreet on purpose.
   * 4. **The two marked links** — the source and the Facebook page. Neither
   *    is inside the legal nav, because that landmark is labelled "legal" and
   *    holds what discharges ЗЕТ чл. 4; both are here so that a reader who met
   *    this project somewhere else can check it against its own domain.
   * 5. **The site's own pages** — every tool in `nav.js`, by its group, and
   *    `/vsichko/`, the page a reader is on marked rather than left out. Read
   *    from the manifest, so a page added there reaches every footer with no
   *    edit here.
   * 6. **The support line** — one quiet sentence and one link, because the
   *    project is donation-funded and a person is entitled to know that
   *    without being interrupted by it. The rules governing how this may be
   *    asked (no modal, no amounts, nothing conditioned on use, nothing given
   *    in return) are in `support.js` and they are not style preferences.
   */
  // `legal-nav.js`, not `legal.js`: the footer needs four ids and four labels,
  // and importing the module that carries the documents' full text would put
  // ~30 kB of terms of use on the calculator's critical path. `support.js` is
  // tiny and safe to pull in here for the same reason.
  import { COPY, t } from "./content.js";
  import { lang, langHref } from "./stores.js";
  import { CONTACT, FACEBOOK_URL, LEGAL_NAV, REPO_URL } from "./legal-nav.js";
  import { SUPPORT_COPY, footerDonateLink } from "./support.js";
  import { BUILD_ID } from "./build.js";
  import { currentness, DIRECTORY, TABS, TOOLS, toolsIn } from "./nav.js";
  import { fragment } from "./fragment.js";
  import { sofiaDay } from "./view/freshness.js";
  import VisitsLine from "./VisitsLine.svelte";

  /**
   * Which page this footer is on: a tool's id in `nav.js` (`"all"` for
   * `/vsichko/`), `"legal"`, `"support"`, or `""` — which is `/404.html` and a
   * city's page, neither of them an entry in the list.
   *
   * It marks the answer the reader is on as the masthead marks it, anchor
   * included, with `aria-current`, rather than dropping it: a list that loses a
   * different entry on every page is one a reader cannot learn, and on `/legal/`
   * the document links become in-page fragments. One name rather than a boolean
   * per page: several booleans make "on the legal page AND the support page"
   * expressible, which means nothing, and anything expressible eventually
   * gets written.
   */
  const { page = "" } = $props();

  /**
   * The one open channel, or `null` while there are none or several.
   *
   * Read once at module scope because `SUPPORT_PLATFORMS` is a build-time
   * constant — a channel opens in a commit, never in a session.
   */
  const DONATE = footerDonateLink();

  const path = $derived([DIRECTORY, ...TOOLS].find((each) => each.id === page)?.href ?? null);
  const here = $derived((item) => currentness(item, path, $fragment) ?? undefined);

  /**
   * The year in the attribution line: the reader's clock, on Sofia's day as
   * every other date on the page is.
   *
   * Read at render rather than baked at build: `prerender.mjs` freezes this
   * component into every page's HTML, so a build-time constant would keep
   * saying the build's year until somebody happened to deploy — which on a site
   * that republishes when the DATA moves could be a long time after January.
   * The client mounts over the prerendered shell and corrects it either way.
   */
  const YEAR = sofiaDay(Date.now()).slice(0, 4);
</script>

<footer class="site">
  <!--
    TWO ZONES, AND THE ORDER IS THE POINT: where a reader can go, then whose the
    data is and who pays for it. In one row the licence-condition credit competes
    for space with a build hash. The first zone is groups, each under its name,
    or thirty links are read for one: rows on a phone, columns on a desk. The
    site's own are one landmark, a subgrid so all the names stand level.
  -->
  <div class="wrap foot">
    <!--
      The pages of published figures. A `nav` landmark of its own rather than
      items in the legal one: that landmark is labelled "legal" and holds what
      discharges ЗЕТ чл. 4, and a page of figures is not that — the same
      distinction the marked links below are kept out of it for.
    -->
    <nav class="pages" aria-label={t(COPY.footerRoutesK, $lang)}>
      <a class="every tap" href={langHref(DIRECTORY.href, $lang)} aria-current={here(DIRECTORY)}>
        <span class="l-bg">{COPY.othersAll.bg}</span>
        <span class="l-en">{COPY.othersAll.en}</span>
      </a>
      {#each TABS as tab (tab.id)}
        <p class="glabel">
          <span class="l-bg">{tab.label.bg}</span>
          <span class="l-en">{tab.label.en}</span>
        </p>
        <div class="routes">
          {#each toolsIn(tab.id) as tool (tool.id)}
            <a class="route-link tap" href={langHref(tool.href, $lang)} aria-current={here(tool)}>
              <span class="l-bg">{tool.label.bg}</span>
              <span class="l-en">{tool.label.en}</span>
            </a>
          {/each}
        </div>
      {/each}
    </nav>

    <p class="glabel">
      <span class="l-bg">{COPY.footerGroupLegalK.bg}</span>
      <span class="l-en">{COPY.footerGroupLegalK.en}</span>
    </p>
    <nav class="legal-links" aria-label={t(COPY.legalNavK, $lang)}>
      {#each LEGAL_NAV as doc (doc.id)}
        <a
          class="tap"
          href={page === "legal" ? `#${doc.id}` : langHref(`/legal/#${doc.id}`, $lang)}
        >
          <span class="l-bg">{doc.nav.bg}</span>
          <span class="l-en">{doc.nav.en}</span>
        </a>
      {/each}
      <a
        class="tap"
        href={langHref("/support/", $lang)}
        aria-current={page === "support" ? "page" : undefined}
      >
        <span class="l-bg">{SUPPORT_COPY.navK.bg}</span>
        <span class="l-en">{SUPPORT_COPY.navK.en}</span>
      </a>
      <a class="tap" href="mailto:{CONTACT.general}">
        <span class="l-bg">{COPY.contactK.bg}</span>
        <span class="l-en">{COPY.contactK.en}</span>
      </a>
    </nav>

    <p class="glabel">
      <span class="l-bg">{COPY.footerGroupProjectK.bg}</span>
      <span class="l-en">{COPY.footerGroupProjectK.en}</span>
    </p>

    <!--
      The two links that carry a mark: the source, and the Facebook page. Both
      answer the same question for a reader who met this project somewhere else
      — is this really them — and neither belongs in the `legal-links` nav,
      because that landmark is labelled "legal" and holds what discharges
      ЗЕТ чл. 4. A repository and a social page are not that.

      Both marks are inline SVG in `currentColor` — GitHub's own Octicon and
      Facebook's own "f". Not an <img>, not a webfont, not a CDN sprite: the CSP
      admits script and images from our own origin and nothing else, and an
      icon is not a reason to spend that. Each is used to
      point at our own page on that service, which is what a brand mark is for;
      nothing here is co-branded and no endorsement is implied.

      `aria-hidden` on each SVG with the label in a real text span, rather than
      an `aria-label` on the anchor: the label is also what a reader sees when
      the viewport has room, so the sighted and the announced name are the same
      string instead of two that can drift.

      They sit in ONE flex item rather than two, because `justify-content:
      space-between` places every item independently: as two, the row count
      decided where each landed, and at 1100px the source finished one line
      while the Facebook page opened the next alone at the left edge beside the
      build stamp — a stray rather than the pair it is. Grouped, they break
      between themselves and nowhere else, which is the only break that reads as
      deliberate. `verify_render_layout.mjs` §"the two marked links in the
      footer stay on one row" holds it at the width where the row is tight.
    -->
    <span class="marks">
      <a class="marked tap" href={REPO_URL} target="_blank" rel="noopener">
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path
            fill="currentColor"
            d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38
               0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13
               -.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66
               .07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15
               -.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27
               .68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12
               .51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48
               0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
          />
        </svg>
        <span class="l-bg">{COPY.repoK.bg}</span>
        <span class="l-en">{COPY.repoK.en}</span>
      </a>

      <!--
        Why this link exists at all: a page posting about the economy under this
        name cannot be verified from Facebook's side, and the check a reader can
        actually run is whether the site links back. So this line is the
        evidence, `legal-nav.js#FACEBOOK_URL` is the single address it and the
        `sameAs` in `index.html` are both read from, and `verify_legal.mjs`
        fails if the two ever name different accounts.

        `rel="me"` beside `noopener` states in markup what the label states in
        words — that the far end is this same identity. It is not a contact
        route, and `FACEBOOK_URL` records why it is not published as one.
      -->
      <a class="marked tap" href={FACEBOOK_URL} target="_blank" rel="me noopener">
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            fill="currentColor"
            d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978
               .401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0
               0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686
               1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386
               2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373
               -12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"
          />
        </svg>
        <span class="l-bg">{COPY.facebookK.bg}</span>
        <span class="l-en">{COPY.facebookK.en}</span>
      </a>
    </span>
  </div>

  <!--
    The upstream attribution, and it opens the imprint zone rather than trailing
    the navigation. «Данни от Евростат / ЕЦБ / НСИ / БНБ / имот.bg» is a licence
    condition of several of those five publishers rather than decoration, and in
    one flex row it was the first thing a build hash squeezed. The rule above it
    is what makes the zone a zone: below the rule are statements about the
    project, above it are places to go, and the stamp that had been sitting
    between the two is now the last thing on the page, which is the value it has.
    Never shorten it, and never move it out of `footer.site` —
    `verify_render_shell.mjs` checks it is DRAWN and not merely present, because
    `display: none` leaves every text-level guard green while the credit reaches
    nobody.
  -->
  <div class="wrap">
    <div class="credits">
      <span class="l-bg">{t(COPY.footerNote, "bg", { year: YEAR })}</span>
      <span class="l-en">{t(COPY.footerNote, "en", { year: YEAR })}</span>
    </div>
  </div>

  <!--
    The support line sits BELOW the credits row, on its own, muted. It is a
    statement of how the project is funded, not a call to action: one
    sentence, no amount, no button styling, no colour that competes with the
    calculator. See support.js for why it may never become more than this.

    The link that follows it carries the same underline as the legal links
    beside it and names where it goes. It is the line's own link rather than
    an addition to it — `footerDonateLink()` returns something only while
    exactly one channel is open, so this stays one sentence and one link
    whatever else is declared in support.js.
  -->
  <div class="wrap support">
    <span class="line">
      <span class="l-bg">{SUPPORT_COPY.line.bg}</span>
      <span class="l-en">{SUPPORT_COPY.line.en}</span>
      {#if DONATE}
        <a class="donate" href={DONATE.url} target="_blank" rel="noopener">
          <span class="l-bg">{SUPPORT_COPY.donateK.bg} {DONATE.label}</span>
          <span class="l-en">{SUPPORT_COPY.donateK.en} {DONATE.label}</span>
        </a>
      {/if}
    </span>
    <span class="build" title={t(COPY.buildK, $lang)}>{BUILD_ID}</span>
  </div>
  <VisitsLine {page} />
</footer>

<style>
  footer.site {
    margin-top: clamp(28px, 4vw, 44px);
    border-top: 1px solid var(--line);
    background: var(--paper-2);
  }
  /* A page shorter than the window ends at its bottom edge: stuck under it, the
     footer goes as far down as the page allows. */
  @media screen {
    :global(#app) {
      min-height: calc(100vh - var(--tabbar-h, 0px));
      min-height: calc(100svh - var(--tabbar-h, 0px));
    }
    footer.site {
      position: sticky;
      top: 100vh;
    }
  }
  /* **A label column and a links column, so a group announces its kind before a
     reader reads its items.** `minmax(min-content, auto)` on the first track and
     not a fixed width: the label is one word in each language and «Документи» is
     wider than "Documents", so a number picked for one is loose or clipped in the
     other.

     `row-gap` is larger than `column-gap` because the rows are what a reader
     scans down and the items inside one are read across. */
  .foot {
    /* Block axis only, here and on `.support` below: each outranks `.wrap`,
       so a shorthand's inline `0` deletes the gutter and the links meet the
       screen edge. */
    padding-block: 20px 14px;
    font-size: var(--fs-small);
    color: var(--muted);
    display: grid;
    grid-template-columns: minmax(min-content, auto) 1fr;
    align-items: baseline;
    gap: 12px 26px;
    line-height: 1.6;
  }
  /* Below the width where a label and its links share a line without the links
     column becoming a two-word ribbon. One column, label above its own group,
     which is the same reading order with the axis turned. */
  @media (max-width: 560px) {
    .foot {
      grid-template-columns: 1fr;
      gap: 4px;
    }
    .glabel {
      margin-top: 16px;
    }
    .glabel:first-child {
      margin-top: 0;
    }
  }
  .glabel {
    margin: 0;
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
  }
  /* The imprint: the licence-condition attribution, the funding sentence and the
     build stamp, ruled off from the places to go above. `--line-2` because the
     footer's own top border is `--line`, and two rules of one weight read as a
     box nobody drew. Inside a `.wrap` rather than one, so the rule spans the
     text and not the gutter either side of it. */
  .credits {
    padding-top: 14px;
    border-top: 1px solid var(--line-2);
    font-size: var(--fs-fine);
    color: var(--muted);
    line-height: 1.6;
  }
  /* One landmark on the footer's own grid. */
  .pages {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    align-items: baseline;
    row-gap: inherit;
  }
  @media (max-width: 560px) {
    .pages {
      grid-template-columns: 1fr;
      row-gap: 4px;
    }
  }
  .every {
    grid-column: 1 / -1;
    justify-self: start;
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--ink);
    text-underline-offset: 3px;
  }
  /* A phone has the menu under the thumb on every line of the page, so the
     whole of it again is a screen of links between a reader and the documents.
     They stay in the markup, and the page that lists them is one tap. */
  @media screen and (max-width: 959.98px) {
    .pages > :not(.every) {
      display: none;
    }
  }
  /* Each group wraps inside its own cell, so a group never interleaves with
     another one — which is what `space-between` over ten loose items did at every
     width between 900 and 1300px. */
  .routes,
  .legal-links {
    display: flex;
    gap: 8px 16px;
    flex-wrap: wrap;
  }
  /* Every link here takes taps over 44px (`.tap`), so wrapped rows need that
     much pitch or each answers for part of the row above it, and a word as
     short as «Deal» needs the same room beside it. The label then stands
     further off, so a group still ends before the next one starts. */
  @media (pointer: coarse) {
    .routes,
    .legal-links {
      gap: 24px;
    }
  }
  @media (pointer: coarse) and (max-width: 560px) {
    .glabel:not(:first-child) {
      margin-top: 22px;
    }
  }
  /* A desk has room for every group side by side, each a column under its name,
     as the masthead's menus draw them. Down the page they are seven rows in the
     left half and nothing in the right. In `em`, like the pages' own columns. */
  @media (min-width: 64em) {
    .foot {
      grid-template-rows: repeat(3, auto);
      grid-template-columns: repeat(7, auto);
      grid-auto-flow: column;
      justify-content: space-between;
      align-items: start;
      gap: 0 20px;
      padding-bottom: 20px;
    }
    .pages {
      grid-row: 1 / -1;
      grid-column: span 5;
      grid-template-rows: subgrid;
      grid-auto-flow: column;
      align-items: start;
    }
    .every {
      margin-bottom: 14px;
    }
    .glabel {
      grid-row: 2;
      margin-bottom: 6px;
    }
    .routes,
    .legal-links,
    .marks {
      grid-row: 3;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }
  }
  /* A mouse needs no more than the row it points at, and 44px round each would
     answer for the link above. */
  @media (min-width: 64em) and (pointer: fine) {
    .foot :is(.routes, .legal-links, .marks) a::after {
      inset-block: -2px;
    }
  }
  @media (min-width: 64em) and (pointer: coarse) {
    .routes,
    .legal-links,
    .marks {
      gap: 22px;
    }
  }
  .legal-links a {
    color: var(--ink-2);
    text-decoration: none;
    border-bottom: 1px solid var(--line);
  }
  .legal-links a:hover {
    color: var(--real-ink);
    border-bottom-color: var(--real);
  }
  /* Drawn exactly like the links in the nav beside it: they sit in the same row
     of small type, and being a different landmark is a fact about the
     accessibility tree rather than something a reader should be able to see.
     Free to break, as they are: the row wraps between links first, and a label
     breaks only where it alone is wider than the row, which «Разходите по
     сделка с имот» is at 200% text on a phone. Held to one line, it pushes the
     page sideways. */
  .route-link {
    color: var(--ink-2);
    text-decoration: none;
    border-bottom: 1px solid var(--line);
  }
  .route-link:hover {
    color: var(--real-ink);
    border-bottom-color: var(--real);
  }
  /* The page a reader is on: the heavier word and the ink rule, never the
     accent, which is what a hover says. */
  .foot a[aria-current] {
    color: var(--ink);
    font-weight: 600;
    border-bottom-color: var(--ink);
  }
  /* The two links that carry a mark — the source and the Facebook page. The
     legal links' treatment plus the glyph, so each sits in the same row of
     small type rather than announcing itself. One selector rather than one per
     destination: the marks differ, nothing about the treatment does, and a
     parallel rule is a second place for a hover colour to go stale.

     The icon is baseline-aligned to the label by `vertical-align`, not by flex
     centring: this is one line of text inside a `baseline`-aligned footer row,
     and a flex container here would take the anchor's own baseline off the row
     and drop it a pixel below the links beside it. */
  /* The pair, as one item in the row. NOT `display: flex` — `.foot` aligns on
     baselines, and a nested flex container publishes its own baseline and drops
     the pair a pixel below the links beside it, which is the trap the
     `vertical-align` note below already records for the anchors themselves.
     Left as a block of inline anchors, the two break between each other when
     the row runs out and each keeps its icon welded to its label by the
     `white-space: nowrap` they carry.

     `min-width: 0` for what `flex: 0 1 auto` bought while this row was a flex
     container, and the failure is the same: "The code on GitHub" and "Vyarno on
     Facebook" are the longer pair, and a cell that cannot shrink below its
     content carries them past a 320px viewport instead of breaking between them
     — which widens the document and fails `verify_render_layout.mjs` §"the
     header fits a 320px phone" on all five `/en/` routes. */
  .marks {
    min-width: 0;
  }
  .marks .marked + .marked {
    margin-left: 14px;
  }
  @media (min-width: 64em) {
    .marks .marked + .marked {
      margin-left: 0;
    }
  }
  .marked {
    color: var(--ink-2);
    text-decoration: none;
    border-bottom: 1px solid var(--line);
    /* One line, until the label alone is wider than a phone at large text. */
    flex: 0 0 auto;
    max-width: 100%;
  }
  .marked svg {
    vertical-align: -2px;
    margin-right: 5px;
  }
  .marked:hover {
    color: var(--real-ink);
    border-bottom-color: var(--real);
  }
  /* The build stamp is already the quietest thing in the row, `--muted` at the
     smallest size. It carries no `opacity` for the reason
     `.support` below spells out: a fade on `--muted` is arithmetic on a
     contrast ratio, and 0.75 here composites to 3.34:1 on `--paper-2` in the
     light theme and 3.93:1 in the dark one. */
  .build {
    flex: 0 0 auto;
    margin-left: auto;
  }
  /* Quieter than the credits above it, and no link styling of its own — the
     link is the "Подкрепа" item in the nav row. This is a fact about the
     project, printed at the size of a fact.

     **No `opacity` on this rule, and none on anything inside it.** `--muted`
     carries about a fifth of headroom over WCAG AA on `--paper-2` (5.72:1
     light, 5.98:1 dark — `tokens.css`, `verify_contrast.mjs`), and a fade eats
     it fast: nothing under 0.89 in the light theme or 0.83 in the dark one
     still clears 4.5:1, so the alphas anyone reaches for are all below the
     floor — 0.85 computes to 4.12:1 light. The token check cannot see that,
     because it reads `tokens.css` and the fade would be here;
     `verify_contrast.mjs` therefore parses this rule and recomputes the ratio
     it actually renders at. Quiet is a size and a colour, and the colour is
     already the quietest one that stays readable — going further makes the one
     line the project has unreadable to the people most likely to be squinting
     at a footer. */
  .support {
    padding-block-end: 30px;
    font-size: var(--fs-fine);
    color: var(--muted);
    line-height: 1.6;
    /* The funding sentence and the build stamp share a line, the stamp pushed to
       the end by its own `margin-left: auto`. It had a line of its own between the
       navigation and the attribution, which is the footer's most prominent
       position given to its least useful item. `baseline` and not `center`: they
       are two runs of the same small type and a centred stamp sits a pixel off the
       sentence beside it. */
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 18px;
  }
  /* The sentence takes the row and the stamp takes what is left, so a wrap
     happens inside the sentence rather than between the sentence and its own
     donate link. */
  .support .line {
    flex: 1 1 auto;
  }
  /* The legal links' treatment exactly, and that is the whole specification:
     no background, no padding box, no accent fill. A donate link that reads
     as a button is the ask growing into a component, which support.js rule 1
     forbids by name. */
  .donate {
    margin-left: 0.5em;
    color: var(--ink-2);
    text-decoration: none;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }
  .donate:hover {
    color: var(--real-ink);
    border-bottom-color: var(--real);
  }
</style>
