<script>
  /**
   * `/posetiteli/`: how many people use the site, for the reader and for whoever
   * runs it, off one answer from the counter.
   *
   * Which number is the big one, which days are drawn and what an incomplete one
   * may not claim is `view/visits.js`. The switch at the foot is the opt-out the
   * privacy notice names, and it is here rather than on `/legal/` because this is
   * where a reader learns they are being counted.
   */
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import { COPY, t } from "./lib/content.js";
  import { integer } from "./lib/format.js";
  import { columnW, columnX, plotY, tickAt } from "./lib/plot.js";
  import { placeOf, readout } from "./lib/readout.js";
  import { lang, langHref, notCounted, setNotCounted } from "./lib/stores.js";
  import {
    clockInSofia,
    columnSays,
    dayInFigures,
    dayInWords,
    outOf100,
    people,
    personWord,
    visitsPage,
  } from "./lib/view/visits.js";

  /** @type {{answer?: object|null, servedLang?: "bg"|"en"|null}} */
  const { answer = undefined, servedLang = null } = $props();
  if (servedLang) lang.set(servedLang);

  const LANGS = ["bg", "en"];
  const LEADS = { failed: COPY.visitsFailed, off: COPY.visitsOff, new: COPY.visitsNew };
  const FROM = {
    facebook: COPY.visitsFromFacebook,
    google: COPY.visitsFromGoogle,
    other: COPY.visitsFromOther,
    direct: COPY.visitsFromDirect,
  };

  // The plot's own box; the page scales it (`plot.js`).
  const W = 600;
  const H = 210;

  const view = $derived(visitsPage(answer));
  /** Every seventh column back from today, so the labels are one weekday. */
  const weeks = $derived(
    (view.drawn ?? [])
      .map((day, i, all) => ({ day, i, at: placeOf(i, all.length, "column") * 100 }))
      .filter(({ i }, _, all) => (all.length - 1 - i) % 7 === 0)
  );
</script>

<!-- One piece of text, in both languages. -->
{#snippet say(copy, subs = {})}
  <span class="l-bg">{t(copy, "bg", subs)}</span>
  <span class="l-en">{t(copy, "en", subs)}</span>
{/snippet}

<!-- One line of a list out of 100: a name, its number, and the number drawn. -->
{#snippet share(row, name)}
  <li>
    <span class="name">{@render name()}</span>
    <span class="of mono">
      {#each LANGS as l (l)}<span class="l-{l}">{outOf100(row.share, l)}</span>{/each}
    </span>
    <span class="track" aria-hidden="true"><i style="width: {row.share}%"></i></span>
  </li>
{/snippet}

<SiteHeader page="/posetiteli/" tagline={COPY.taglineVisits} />

<main id="main" class="wrap visits">
  <h1>{@render say(COPY.visitsH1)}</h1>
  <p class="lede">{@render say(COPY.visitsLede)}</p>

  {#if view.state === "wait"}
    <p class="lead waits">{@render say(COPY.visitsWait)}</p>
  {:else if LEADS[view.state]}
    <p class="lead">{@render say(LEADS[view.state])}</p>
  {/if}

  {#if view.last || view.today}
    <section class="numbers desk">
      <div class="say">
        {#if view.last}
          <p class="big">
            {#each LANGS as l (l)}
              <span class="l-{l}">
                {#if view.last.short}<span class="least">{t(COPY.visitsAtLeast, l)}</span>{/if}
                <b>{integer(view.last.people, l)}</b>
                <span class="when">
                  {personWord(view.last.people, l)}
                  {t(view.lastIsYesterday ? COPY.visitsYesterday : COPY.visitsOn, l, {
                    d: dayInWords(view.last.day, l),
                  })}
                </span>
              </span>
            {/each}
          </p>
          <p class="with">
            {#each LANGS as l (l)}
              <span class="l-{l}">
                {t(COPY.visitsOpened, l, { n: integer(view.last.opened, l) })}
              </span>
            {/each}
          </p>
        {/if}
        {#if view.today}
          <p class="now">
            {#each LANGS as l (l)}
              <span class="l-{l}">
                {t(COPY.visitsToday, l, {
                  time: clockInSofia(view.today.at),
                  p: people(view.today, l),
                })}
              </span>
            {/each}
          </p>
        {/if}
      </div>

      {#if view.last}
        <div class="show">
          <h2 id="days">{@render say(COPY.visitsChartH)}</h2>
          <figure class="chart">
            <div
              class="plot"
              use:readout={{
                n: view.drawn.length,
                kind: "column",
                text: (i) => columnSays(view.drawn[i], $lang),
                hint: t(COPY.readoutHint, $lang),
              }}
            >
              <div class="yaxis" aria-hidden="true">
                {#each view.axis.values as v (v)}
                  <span class="plot-tick" style="top: {tickAt(v, view.axis)}%">
                    {integer(v, $lang)}
                  </span>
                {/each}
              </div>
              <svg
                class="pane"
                viewBox="0 0 {W} {H}"
                role="img"
                aria-label={t(COPY.visitsChartSays, $lang, {
                  a: dayInWords(view.drawn[0].day, $lang),
                  b: dayInWords(view.last.day, $lang),
                  p: people(view.summary?.best ?? view.last, $lang),
                  d: dayInWords((view.summary?.best ?? view.last).day, $lang),
                })}
              >
                {#each view.axis.values as v (v)}
                  {@const y = plotY(v, view.axis, H)}
                  <line class={v ? "plot-grid" : "plot-axis"} x1="0" y1={y} x2={W} y2={y} />
                {/each}
                {#each view.drawn as day, i (day.day)}
                  {@const y = plotY(day.people ?? 0, view.axis, H)}
                  <rect
                    class="plot-bar"
                    class:short={day.short && !day.running}
                    class:running={day.running}
                    x={columnX(i, view.drawn.length, W)}
                    width={columnW(view.drawn.length, W)}
                    {y}
                    height={H - y}
                  />
                {/each}
              </svg>
              <div class="xyears" aria-hidden="true">
                {#each weeks as { day, at } (day.day)}
                  <span
                    class="plot-tick"
                    class:last={day.running}
                    style:left={day.running ? null : `${at}%`}
                  >
                    {day.running ? t(COPY.visitsTodayShort, $lang) : dayInFigures(day.day, $lang)}
                  </span>
                {/each}
              </div>
            </div>
            <figcaption>
              <span class="key running">{@render say(COPY.visitsKeyToday)}</span>
              {#if view.hasShort}
                <span class="key short">{@render say(COPY.visitsKeyShort)}</span>
              {/if}
            </figcaption>
          </figure>
          <details class="days">
            <summary>{@render say(COPY.visitsTable)}</summary>
            <table class="fig-table">
              <thead>
                <tr>
                  <th scope="col">{@render say(COPY.visitsColDay)}</th>
                  <th scope="col" class="num">{@render say(COPY.visitsColPeople)}</th>
                  <th scope="col" class="num">{@render say(COPY.visitsColOpened)}</th>
                </tr>
              </thead>
              <tbody>
                {#each [...view.drawn].reverse().filter((day) => !day.running) as day (day.day)}
                  <tr>
                    <th scope="row">
                      {#each LANGS as l (l)}<span class="l-{l}">
                          {dayInWords(day.day, l)}
                        </span>{/each}
                    </th>
                    {#if day.people === null}
                      <td class="num" colspan="2">{@render say(COPY.visitsGap)}</td>
                    {:else}
                      <td class="num mono">
                        {#if day.short}{@render say(COPY.visitsAtLeast)}{/if}
                        {integer(day.people, $lang)}
                      </td>
                      <td class="num mono">{integer(day.opened, $lang)}</td>
                    {/if}
                  </tr>
                {/each}
              </tbody>
            </table>
          </details>
        </div>
      {/if}

      {#if view.summary}
        <dl class="more sums">
          {#if view.summary.average !== null}
            <div>
              <dt>{@render say(COPY.visitsAvg)}</dt>
              <dd>
                {#each LANGS as l (l)}
                  <span class="l-{l}">
                    <b>{integer(view.summary.average, l)}</b>
                    {personWord(view.summary.average, l)}
                  </span>
                {/each}
              </dd>
            </div>
          {/if}
          <div>
            <dt>{@render say(COPY.visitsBest)}</dt>
            <dd>
              {#each LANGS as l (l)}
                <span class="l-{l}">
                  {#if view.summary.best.short}{t(COPY.visitsAtLeast, l)}{/if}
                  <b>{integer(view.summary.best.people, l)}</b>
                  {personWord(view.summary.best.people, l)}, {dayInWords(view.summary.best.day, l)}
                </span>
              {/each}
            </dd>
          </div>
          <div>
            <dt>
              {#each LANGS as l (l)}
                <span class="l-{l}">
                  {t(COPY.visitsTotal, l, {
                    a: dayInWords(view.summary.from, l),
                    b: dayInWords(view.summary.to, l),
                  })}
                </span>
              {/each}
            </dt>
            <dd>
              {#each LANGS as l (l)}
                <span class="l-{l}">
                  {#if view.summary.short}{t(COPY.visitsAtLeast, l)}{/if}
                  <b>{integer(view.summary.opened, l)}</b>
                </span>
              {/each}
            </dd>
          </div>
        </dl>
      {/if}
    </section>
  {/if}

  <div class="lists" class:pair={view.last}>
    {#if view.last}
      <section aria-labelledby="pages">
        <h2 id="pages">{@render say(COPY.visitsPagesH)}</h2>
        <p class="per">{@render say(COPY.visitsPer100)}</p>
        <ol class="shares">
          {#each view.pages as page (page.id)}
            {#snippet name()}
              {#each LANGS as l (l)}
                <a class="tap l-{l}" href={langHref(page.href, l)}>{page.label[l]}</a>
              {/each}
            {/snippet}
            {@render share(page, name)}
          {/each}
        </ol>
      </section>
    {/if}
    <div>
      {#if view.last}
        <section aria-labelledby="from">
          <h2 id="from">{@render say(COPY.visitsFromH)}</h2>
          <p class="per">{@render say(COPY.visitsPer100)}</p>
          <ol class="shares">
            {#each view.arrivals as way (way.id)}
              {#snippet name()}
                {@render say(FROM[way.id])}
                {#if way.id === "direct"}
                  <small>{@render say(COPY.visitsFromDirectSays)}</small>
                {/if}
              {/snippet}
              {@render share(way, name)}
            {/each}
          </ol>
        </section>
      {/if}
      <section class="how" aria-labelledby="how">
        <h2 id="how">{@render say(COPY.visitsHowH)}</h2>
        <p>{@render say(COPY.visitsHow)}</p>
        <p>{@render say(COPY.visitsRough)}</p>
        <p>
          {#each LANGS as l (l)}
            <a class="tap l-{l}" href={langHref("/legal/#privacy", l)}>{t(COPY.visitsNotice, l)}</a>
          {/each}
        </p>
        <label class="tog">
          <input
            type="checkbox"
            checked={$notCounted}
            onchange={(e) => {
              setNotCounted(e.currentTarget.checked);
              e.currentTarget.checked = $notCounted;
            }}
          />
          {@render say(COPY.visitsNoCount)}
        </label>
        <p class="says">{@render say(COPY.visitsNoCountSays)}</p>
      </section>
    </div>
  </div>
</main>

<SiteFooter page="visits" />

<style>
  .visits {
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
  h2 {
    margin: 0;
    font-family: var(--serif);
    font-size: var(--fs-h3);
    line-height: 1.25;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .lead {
    margin: 28px 0 0;
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.3;
  }
  /* The room the number and its chart take, so what is under them starts where
     it will stay. */
  .waits {
    min-height: 30rem;
    color: var(--muted);
  }
  .numbers {
    margin-top: 28px;
  }
  .big,
  .with,
  .now {
    margin: 0;
  }
  .big b {
    display: block;
    font-family: var(--serif);
    font-size: calc(var(--fs-hero) * 1.6);
    font-weight: 700;
    line-height: 0.95;
    letter-spacing: -0.02em;
    color: var(--real-ink);
  }
  .least {
    font-size: var(--fs-lead);
    color: var(--ink-2);
  }
  .when {
    display: block;
    margin-top: 6px;
    font-size: var(--fs-h3);
    font-weight: 600;
  }
  .with {
    margin-top: 4px;
    color: var(--ink-2);
  }
  .now {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
    color: var(--ink-2);
  }
  .show {
    margin-top: 30px;
  }
  .plot-bar {
    fill: var(--real);
  }
  .plot-bar.short,
  .key.short::before {
    opacity: 0.45;
  }
  .plot-bar.running {
    fill: var(--real-soft);
    stroke: var(--real);
    stroke-width: 1;
    stroke-dasharray: 3 2;
  }
  .xyears .plot-tick {
    transform: translateX(-50%);
  }
  /* Centred on its own column it would run past the page's edge. */
  .xyears .plot-tick.last {
    justify-self: end;
    transform: none;
  }
  .key::before {
    content: "";
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 5px;
    background: var(--real);
  }
  .key.running::before {
    background: var(--real-soft);
    box-shadow: inset 0 0 0 1px var(--real);
  }
  .sums {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
    gap: 14px 20px;
    margin: 24px 0 0;
  }
  .sums dt {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .sums dd {
    margin: 2px 0 0;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .sums b {
    font-size: var(--fs-h3);
    color: var(--ink);
  }
  .lists {
    display: grid;
    row-gap: 36px;
    margin-top: 40px;
  }
  .per {
    margin: 2px 0 10px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .shares {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .shares li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 2px 12px;
    padding: 9px 0;
  }
  .shares a,
  .how a {
    color: var(--ink);
    text-decoration-color: var(--control-line);
    text-underline-offset: 0.2em;
  }
  .shares a:hover,
  .how a:hover {
    color: var(--real-ink);
  }
  .shares small {
    color: var(--muted);
    font-size: var(--fs-small);
  }
  .of {
    font-weight: 600;
  }
  .track {
    grid-column: 1 / -1;
    height: 5px;
    background: var(--grid);
  }
  .track i {
    display: block;
    height: 100%;
    background: var(--real);
  }
  .days {
    margin-top: 22px;
  }
  .days > summary {
    width: fit-content;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--real-ink);
    cursor: pointer;
  }
  .days table {
    max-width: 30rem;
    margin-top: 8px;
  }
  .how {
    max-width: var(--measure);
  }
  section + .how {
    margin-top: 36px;
  }
  .how p {
    margin: 10px 0 0;
    color: var(--ink-2);
  }
  .tog {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    margin-top: 20px;
    font-weight: 600;
    cursor: pointer;
  }
  .tog input {
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--real);
    cursor: pointer;
  }
  .how .says {
    margin-top: 2px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  @media (pointer: coarse) {
    .tog,
    .days > summary {
      min-height: 44px;
    }
    .days > summary {
      padding-block: 10px;
      box-sizing: border-box;
    }
  }
  @media screen and (min-width: 64em) {
    .numbers {
      margin-top: 36px;
    }
    .show {
      margin-top: 0;
    }
    .sums {
      grid-template-columns: 1fr;
      align-content: start;
      padding-top: 18px;
      border-top: 1px solid var(--line);
    }
  }
</style>
