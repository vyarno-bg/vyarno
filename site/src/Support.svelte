<script>
  /**
   * `/support/` — how the project is paid for, what that buys and what it
   * does not.
   *
   * **Why this is a page and not a section of `/legal/`.** It carries no legal
   * obligation, it is not versioned with the four documents, and somebody who
   * arrives wanting it should not load ~30 kB of terms of use first. A build
   * entry of its own resolves as a real URL on a static host with no rewrite
   * rules, which is what makes it linkable from a README or a conversation.
   *
   * `support.js` governs what may be said here, and rule 1 governs how many
   * places may say it. This page is the one place any of it is explained at
   * length; the footer line and the explainer item are prose with a link.
   */
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import { COPY } from "./lib/content.js";
  import { lang, langHref } from "./lib/stores.js";
  import { CONTACT, REPO_ISSUES_URL } from "./lib/legal-nav.js";
  import { SUPPORT_COPY, livePlatforms } from "./lib/support.js";

  // Only platforms whose account is actually open. A channel stays `live:
  // false` in `support.js` until someone opens the account, so this renders
  // the honest "not open yet" line rather than links to 404s.
  const SUPPORT_LIVE = livePlatforms();

  const { servedLang = null } = $props();
  // What is no `.l-bg` / `.l-en` pair, a link's tree or an `aria-label`, is
  // written off the store, and the build has no document to read it from
  // (`How.svelte`).
  if (servedLang) lang.set(servedLang);
</script>

<SiteHeader page="/support/" tagline={COPY.taglineSupport} />

<main id="main" class="wrap support">
  <h1>
    <span class="l-bg">{SUPPORT_COPY.head.bg}</span>
    <span class="l-en">{SUPPORT_COPY.head.en}</span>
  </h1>
  <p class="lead">
    <span class="l-bg">{SUPPORT_COPY.body.bg}</span>
    <span class="l-en">{SUPPORT_COPY.body.en}</span>
  </p>

  <div class="pair">
    <div>
      <h2>
        <span class="l-bg">{SUPPORT_COPY.buysK.bg}</span>
        <span class="l-en">{SUPPORT_COPY.buysK.en}</span>
      </h2>
      <p>
        <span class="l-bg">{SUPPORT_COPY.buys.bg}</span>
        <span class="l-en">{SUPPORT_COPY.buys.en}</span>
      </p>

      <h2>
        <span class="l-bg">{SUPPORT_COPY.otherK.bg}</span>
        <span class="l-en">{SUPPORT_COPY.otherK.en}</span>
      </h2>
      <p>
        <span class="l-bg">{SUPPORT_COPY.other.bg}</span>
        <span class="l-en">{SUPPORT_COPY.other.en}</span>
      </p>
      <p class="onward">
        <a href="mailto:{CONTACT.general}">{CONTACT.general}</a>
        <a href={REPO_ISSUES_URL} target="_blank" rel="noopener">
          <span class="l-bg">{SUPPORT_COPY.issuesK.bg} ↗</span>
          <span class="l-en">{SUPPORT_COPY.issuesK.en} ↗</span>
        </a>
      </p>
    </div>

    <div>
      <h2>
        <span class="l-bg">{SUPPORT_COPY.giveK.bg}</span>
        <span class="l-en">{SUPPORT_COPY.giveK.en}</span>
      </h2>
      {#if SUPPORT_LIVE.length > 0}
        <!-- Each entry names the platform and what is different about it, because
             that difference is the whole reason more than one is listed. The link
             prints its own URL: a donate link is exactly the link a person reads
             before deciding to trust it. -->
        <ul class="ways">
          {#each SUPPORT_LIVE as p (p.id)}
            <li>
              <b>{p.label}</b>
              <span class="note">
                <span class="l-bg">{p.note.bg}</span>
                <span class="l-en">{p.note.en}</span>
              </span>
              <a href={p.url} target="_blank" rel="noopener">{p.url}</a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="note">
          <span class="l-bg">{SUPPORT_COPY.pending.bg}</span>
          <span class="l-en">{SUPPORT_COPY.pending.en}</span>
        </p>
      {/if}
      <p>
        <span class="l-bg">{SUPPORT_COPY.offsite.bg}</span>
        <span class="l-en">{SUPPORT_COPY.offsite.en}</span>
      </p>
      <p class="onward">
        <a href="{langHref('/legal/', $lang)}#privacy">
          <span class="l-bg">{SUPPORT_COPY.privacyK.bg}</span>
          <span class="l-en">{SUPPORT_COPY.privacyK.en}</span>
        </a>
      </p>
    </div>
  </div>
</main>

<SiteFooter page="support" />

<style>
  /* The skip link's target, offset by what is stuck at the top (`--masthead-h`)
     plus a little: a bare `#main` jump parks the first heading under it, and a
     reader who is told they arrived somewhere has to arrive there. */
  main.support {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
    /* Block axis only: `How.svelte`'s `main.how` carries why. */
    padding-block: 28px 10px;
  }
  h1 {
    margin: 0;
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.12;
    letter-spacing: -0.018em;
  }
  h2 {
    margin: 28px 0 0;
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    color: var(--ink);
  }
  p {
    margin: 9px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.5;
    color: var(--ink-2);
  }
  .lead {
    margin-top: 10px;
    font-size: var(--fs-strong);
    color: var(--ink);
  }
  .note {
    font-size: var(--fs-meta);
    color: var(--muted);
  }

  /* No filled background and no button: the same rule the footer's donate link
     keeps. A page about donations is where a button would look most reasonable
     and is exactly where support.js rule 1 is aimed. */
  .onward a,
  .ways a {
    margin-right: 18px;
    color: var(--real-ink);
    text-underline-offset: 3px;
    overflow-wrap: anywhere;
  }
  .ways {
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
    border-top: 1px solid var(--line);
  }
  .ways li {
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
  }
  .ways b {
    margin-right: 8px;
    font-size: var(--fs-lead);
    color: var(--ink);
  }
  .ways a {
    display: block;
    width: fit-content;
    margin-top: 4px;
    font-size: var(--fs-body);
  }
  @media (pointer: coarse) {
    .onward a,
    .ways a {
      padding-block: 10px;
    }
  }
</style>
