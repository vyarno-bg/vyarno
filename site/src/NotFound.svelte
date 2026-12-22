<script>
  /**
   * The 404 page: what happened, the calculator, and the list of everything
   * else, because whatever the reader came for is most likely still on it.
   *
   * No data fetch, no calculator bundle: a 404 should not cost nine JSON
   * requests.
   */
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import { COPY } from "./lib/content.js";
  import { langHref } from "./lib/stores.js";
  import { CONTACT } from "./lib/legal-nav.js";
</script>

<SiteHeader page={null} tagline={COPY.brandSmall} />

<main id="main" class="wrap nf">
  <h1>
    <span class="l-bg">Тази страница я няма</span>
    <span class="l-en">This page isn't here</span>
  </h1>
  <p class="lead">
    <span class="l-bg">
      Адресът е сгрешен или страницата е махната. Всичко друго си е на мястото.
    </span>
    <span class="l-en">
      The address is wrong or the page was taken down. Everything else is where it was.
    </span>
  </p>
  <div class="actions">
    <a class="cta l-bg" href="/">Към калкулатора</a>
    <a class="cta l-en" href={langHref("/", "en")}>To the calculator</a>
    <a class="alt l-bg" href="/vsichko/">Всички страници</a>
    <a class="alt l-en" href={langHref("/vsichko/", "en")}>All pages</a>
  </div>
  <p class="tell">
    <span class="l-bg">
      Ако те доведе връзка от нашия сайт, пиши ни на
      <a href="mailto:{CONTACT.general}">{CONTACT.general}</a> и ще я оправим.
    </span>
    <span class="l-en">
      If a link on our own site brought you here, write to
      <a href="mailto:{CONTACT.general}">{CONTACT.general}</a> and we'll fix it.
    </span>
  </p>
</main>

<SiteFooter />

<style>
  /* The skip link's target, offset by the height of the sticky header plus a
     little: a bare `#main` jump parks the first heading underneath it, and a
     reader who is told they arrived somewhere has to arrive there. No
     `max-width` here: on `.wrap` it centres, and the first line leaves the
     edge the wordmark and the footer share. The words carry their own. */
  .nf {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
    /* `padding-block`, not the shorthand, which would zero `.wrap`'s gutter. */
    padding-block: 8vh;
  }
  h1 {
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.1;
    letter-spacing: -0.02em;
    margin: 0;
  }
  .lead {
    font-size: var(--fs-lead);
    line-height: 1.6;
    color: var(--ink-2);
    margin: 12px 0 0;
    max-width: var(--measure);
  }
  .actions {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 24px;
  }
  .cta {
    background: var(--real);
    color: var(--surface);
    padding: 10px 18px;
    border-radius: var(--radius-pill);
    font-weight: 600;
    font-size: var(--fs-lead);
    text-decoration: none;
  }
  .cta:hover {
    background: var(--real-ink);
  }
  .alt {
    padding: 10px 16px;
    border: 1px solid var(--control-line);
    border-radius: var(--radius-pill);
    font-size: var(--fs-lead);
    color: var(--ink-2);
    text-decoration: none;
  }
  .alt:hover {
    border-color: var(--muted);
    color: var(--ink);
  }
  .tell {
    margin: 28px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-body);
    line-height: 1.6;
    color: var(--ink-2);
  }
  .tell a {
    color: var(--real-ink);
  }
</style>
