<script>
  /**
   * `/ceni/`, the price list: every item Bulgaria's basket weights, and what
   * its price did since the euro, over twelve months and since 2020.
   *
   * It opens on the everyday items, a fixed choice (`view/prices.js`), and the
   * menu of divisions is the way into the other three hundred. Every row is in
   * the served HTML, so a crawler and a reader without JavaScript get the whole
   * list; the bundle adds the menu's narrowing, the search, the orders and each
   * row's story in money. The wiring is `view/prices.js`.
   */
  import { flushSync, onMount, tick } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SendFigure from "./lib/SendFigure.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import Unloaded from "./components/Unloaded.svelte";
  import { COPY, PRICE_GROUP_NAMES, t } from "./lib/content.js";
  import { PRICE_NAMES } from "./lib/price-names.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { REUSE, citation, csvText, downloadCsv } from "./lib/reuse.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { dataAge, dataNotice } from "./lib/view/freshness.js";
  import { statusLettersUsed } from "./lib/view/flags.js";
  import {
    EVERYDAY,
    MOVER_MIN_WEIGHT_PCT,
    WINDOWS,
    barLength,
    barScale,
    crossesSeasons,
    eurostatCode,
    groupQuery,
    headlineMovers,
    inGroup,
    listCut,
    longList,
    moneyAfter,
    ofHundred,
    priceGroups,
    priceList,
    priceOf,
    priceSheet,
    priceStory,
    queryTerms,
    rowId,
    rowMatches,
    rowParts,
    rowUrl,
    servedParts,
    sortedRows,
    startGroup,
    startSort,
    yearOfChange,
  } from "./lib/view/prices.js";
  import {
    euro,
    httpUrl,
    integer,
    monthShort,
    number,
    percentSigned,
    periodLong,
  } from "./lib/format.js";
  import { direction } from "./lib/words.js";

  const {
    payloads = null,
    servedLang = null,
    fragment = "",
    group: asked = "",
    prerender = false,
  } = $props();

  if (servedLang) lang.set(servedLang);

  const data = $state(payloads ?? {});
  let notice = $state(null);
  let menu = $state();

  onMount(() => {
    notice = dataNotice({ age: dataAge(data, payloadsFor("prices")), ready: true });
    // A division far along the row is off a phone's screen until brought in.
    const chosen = menu?.querySelector("[aria-current]");
    if (chosen && chosen.offsetLeft + chosen.offsetWidth > menu.clientWidth)
      menu.scrollLeft = chosen.offsetLeft - (menu.clientWidth - chosen.offsetWidth) / 2;
  });

  const list = $derived(priceList(data, PRICE_NAMES));
  const total = $derived(list.splits.total);
  const groups = $derived(priceGroups(list.rows));
  // The menu's entry, the window and the order are the reader's; the page
  // opens on whatever the address asked for (`view/prices.js#startGroup`,
  // `#startSort`) and on the first window.
  const served = priceList(payloads ?? {}, PRICE_NAMES).rows;
  let group = $state(startGroup(served, asked, fragment));
  let win = $state(WINDOWS[0]);
  let sort = $state(startSort(served, fragment, group));
  let priceQuery = $state("");
  let field = $state();
  // The row a link named. `:target` alone cannot say it: the browser fixed
  // its target in the served HTML, and the mount replaced that row.
  let mark = $state(fragment.toLowerCase());
  // The one row whose story is open, by code.
  let open = $state(null);
  // Whether the reader opened the whole list past its first rows.
  let whole = $state(false);

  const terms = $derived(queryTerms(priceQuery));
  const everyday = $derived(group === EVERYDAY);
  const division = $derived(everyday ? null : group);
  const entry = $derived(list.rows.filter((r) => inGroup(r, group)));
  const scope = $derived(prerender ? list.rows : entry);
  // Counted off the rows, so it is what the list holds when an item leaves it.
  const boughtDaily = $derived(list.rows.filter((r) => inGroup(r, EVERYDAY)).length);
  // Whether this list has a search and an order (`view/prices.js#longList`).
  // A tablet and a desk draw the box over a short one too: they have the room
  // beside the windows, and there the box looks through the whole list.
  const tools = $derived(longList(list.rows, group));
  const ordered = $derived(sortedRows(list.rows, sort, win));
  const parts = $derived(
    prerender
      ? servedParts(list.rows)
      : everyday
        ? [{ key: "everyday", rows: sortedRows(scope, sort, win) }]
        : rowParts(ordered, sort)
  );
  const windows = $derived(WINDOWS.filter((w) => list.windows[w]));
  const shown = $derived(new Set(scope.filter((r) => rowMatches(r, terms)).map((r) => r.code)));
  // The served page draws every row: a crawler and a link have only that one.
  const cut = $derived(
    prerender
      ? null
      : listCut(parts, { narrowed: everyday || Boolean(division) || terms.length > 0, whole, mark })
  );
  const cutAway = (row) => cut !== null && !cut.has(row.code);
  // What the search finds in the other divisions, offered when this one has none.
  const elsewhere = $derived(
    division && terms.length ? list.rows.filter((r) => rowMatches(r, terms)).length : 0
  );
  // Named over twelve months alone: from a December the two ends are a season's
  // or one year's (`view/prices.js#crossesSeasons`, `#yearOfChange`).
  const top = $derived(win === "y1" ? headlineMovers(list.rows, win) : {});
  const scale = $derived(barScale(list.rows, win));
  const flags = $derived(statusLettersUsed(list.rows.map((r) => ({ f: r.flags.join("") }))));
  const law = $derived(httpUrl(list.law));
  // The rows whose Bulgarian name is our translation, the all-items one first.
  const ours = $derived([total, ...list.rows].filter((r) => r?.ours));
  const weightYear = $derived(String(list.weightYear ?? ""));

  const pct = (x) => percentSigned(x, 1, $lang);
  const MONEY_BASE = 100;
  const share = (w) => ofHundred(w, $lang);
  const month = (m) => monthShort(m, $lang);
  const line = $derived(share(MOVER_MIN_WEIGHT_PCT));

  const WINDOW_NAME = { euro: COPY.prcWinEuro, y1: COPY.prcWinY1, long: COPY.prcWinLong };
  const SORT_NAME = {
    rise: COPY.prcSortRise,
    fall: COPY.prcSortFall,
    weight: COPY.prcSortWeight,
    tree: COPY.prcSortTree,
  };
  const PART_HEAD = {
    everyday: COPY.prcPartEveryday,
    rest: COPY.prcPartRest,
    movers: COPY.prcPartMovers,
    small: COPY.prcPartSmall,
    groups: COPY.prcPartGroups,
  };
  const FLAG = { b: COPY.mktFlagB, e: COPY.mktFlagE, p: COPY.mktFlagP, d: COPY.mktFlagD };
  const MONEY = { euro: COPY.prcMoneyEuro, long: COPY.prcMoneyLong };

  // One drawing per entry of the menu, to `Icon.svelte`'s rules: 24 units, a 1.75
  // stroke, round ends and no fill. Here rather than there because no other
  // page draws a division.
  const SEARCH = ["M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z", "M15.2 15.2 20 20"];
  const ICON = {
    everyday: [
      "M5.6 8.5h12.8l1 9.9a1.5 1.5 0 0 1-1.5 1.6H6.1a1.5 1.5 0 0 1-1.5-1.6z",
      "M8.5 11.5V7.5a3.5 3.5 0 0 1 7 0v4",
    ],
    all: [
      "M5.5 4h3A1.5 1.5 0 0 1 10 5.5v3A1.5 1.5 0 0 1 8.5 10h-3A1.5 1.5 0 0 1 4 8.5v-3A1.5 1.5 0 0 1 5.5 4z",
      "M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 14 8.5v-3A1.5 1.5 0 0 1 15.5 4z",
      "M5.5 14h3a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3A1.5 1.5 0 0 1 5.5 14z",
      "M15.5 14h3a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-3a1.5 1.5 0 0 1-1.5-1.5v-3a1.5 1.5 0 0 1 1.5-1.5z",
    ],
    CP01: [
      "M4 13.5C4 9.4 7.6 6.5 12 6.5s8 2.9 8 7V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18z",
      "M9 9.5 7.8 12.5M12.6 9l-1.2 3M16.2 9.5 15 12.5",
    ],
    CP02: [
      "M7.5 3.5h9c.4 1.6.6 3 .6 4.3 0 2.7-2.1 4.7-5.1 4.7s-5.1-2-5.1-4.7c0-1.3.2-2.7.6-4.3z",
      "M7 7.5h10M12 12.5V20M8.5 20.5h7",
    ],
    CP03: ["M9 4 4.5 6.3l1.7 4 2.3-1V20h7V9.3l2.3 1 1.7-4L15 4c-.4 1.4-1.6 2.3-3 2.3S9.4 5.4 9 4z"],
    CP04: ["M3.5 11 12 4l8.5 7M6 9.2V20h12V9.2", "M12.8 11.5 10.5 15h3l-2.3 3.5"],
    CP05: [
      "M5.5 11V8.5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2V11",
      "M3 13a2 2 0 0 1 4 0v1.5h10V13a2 2 0 0 1 4 0v4.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
      "M5.5 18.5V20M18.5 18.5V20",
    ],
    CP06: ["M9.5 4.5h5v5h5v5h-5v5h-5v-5h-5v-5h5z"],
    CP07: [
      "M5 17H3.8a.8.8 0 0 1-.8-.8V13l2.1-4.6a2 2 0 0 1 1.8-1.2h10.2a2 2 0 0 1 1.8 1.2L21 13v3.2a.8.8 0 0 1-.8.8H19",
      "M9 17h6M3.5 12.5h17",
      "M5 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM15 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0z",
    ],
    CP08: [
      "M8.5 3h7A1.5 1.5 0 0 1 17 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3z",
      "M11 18h2",
    ],
    CP09: [
      "M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z",
      "M14.5 6.5V8M14.5 11v2M14.5 16v1.5",
    ],
    CP10: [
      "M12 6.5C10.4 5.2 8 4.5 3.5 4.5v13c4.5 0 6.9.7 8.5 2 1.6-1.3 4-2 8.5-2v-13c-4.5 0-6.9.7-8.5 2z",
      "M12 6.5v13",
    ],
    CP11: ["M6.5 3.5V8a2.5 2.5 0 0 0 5 0V3.5M9 3.5v17", "M17.5 20.5v-17c-1.9 1.3-3 3.8-3 7v3.5h3"],
    CP12: ["M3.5 9.5 12 4.5l8.5 5z", "M6 12v5.5M10 12v5.5M14 12v5.5M18 12v5.5M3.5 20h17"],
    CP13: [
      "M4 17.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0zM15 17.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0z",
      "M8.3 15.7 18 4M15.7 15.7 6 4",
    ],
  };

  /** Eurostat's order stands each row under what holds it; a search leaves gaps. */
  const nested = (part) => part.key === "rest" || (part.key === "tree" && !terms.length);

  const windowName = (w) => t(WINDOW_NAME[w], $lang, { y: list.windows.long?.year ?? "" });
  const span = (w) => {
    const at = list.windows[w];
    return {
      from: at?.from ? periodLong(at.from, $lang) : "",
      to: at?.to ? periodLong(at.to, $lang) : "",
    };
  };
  /** A menu entry's name; a division by the calculator's, or Eurostat's where it has none. */
  const groupName = (code) => {
    if (code === null) return t(COPY.prcGroupAll, $lang);
    if (code === EVERYDAY) return t(COPY.prcGroupEveryday, $lang);
    return PRICE_GROUP_NAMES[code]
      ? t(PRICE_GROUP_NAMES[code], $lang)
      : (list.rows.find((r) => r.depth === 0 && r.division === code)?.name[$lang] ?? "");
  };
  /** What stands under a name: the change in money, or the share it is sorted by. */
  const under = (row) => {
    const v = moneyAfter(row, win);
    const said =
      (sort === "weight" && row.weight < 100) || v === null
        ? t(COPY.prcShare, $lang, { w: share(row.weight) })
        : t(COPY.prcRowMoney, $lang, { base: euro(MONEY_BASE, $lang), v: euro(v, $lang, 2) });
    const y = win === "long" ? yearOfChange(row, list.windows) : null;
    return [
      said,
      y && t(COPY.prcRowYear, $lang, { y }),
      row.within?.[$lang] && t(COPY.prcRowIn, $lang, { g: row.within[$lang] }),
    ]
      .filter(Boolean)
      .join(" · ");
  };

  /**
   * Open one entry of the menu. The address follows, replaced rather than
   * pushed: a reader trying the menu out is not making history, and a pushed
   * address would count each tap as a visit.
   */
  function choose(code) {
    group = code;
    // On a phone a short list draws no box, and an unseen search hides rows.
    if (!longList(list.rows, code)) forget();
    sort = code === null ? "rise" : "tree";
    mark = "";
    history.replaceState(history.state, "", `${location.pathname}${groupQuery(code)}`);
  }
  /** A search over a list too short to need one is for something not on it. */
  function searchAll() {
    if (terms.length && !tools) choose(null);
  }
  /**
   * The box from the menu, on a phone, where a short list draws none. Flushed
   * and not awaited: Safari opens the keyboard only for a focus the tap makes.
   */
  function seek() {
    if (!tools) flushSync(() => choose(null));
    field.focus();
  }
  /** A plain click narrows in place; a modified one opens the address it names. */
  function pick(event, code) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    choose(code);
    toTop();
  }
  /**
   * Back to the head of the list where the reader is past it: the menu stays
   * beside a list on a desk, and the button to the whole list is under its last
   * row, so either would leave them in the middle of rows they never saw.
   */
  async function toTop() {
    await tick();
    const at = document.getElementById("list");
    if (at && at.getBoundingClientRect().top < 0) at.scrollIntoView();
  }
  /** The whole list from the foot of the everyday one, and the keyboard with it. */
  async function seeAll() {
    choose(null);
    await toTop();
    menu?.querySelector("[aria-current]")?.focus({ preventScroll: true });
  }
  /**
   * A sentence that names a row has to show it, so whatever hid it goes. Marked
   * before the browser follows the link, so `listCut` has drawn it by then.
   */
  function reveal(row) {
    if (!shown.has(row.code)) {
      if (!inGroup(row, group)) choose(null);
      forget();
    }
    mark = rowId(row.code);
  }
  /** A row named in the address of an open page: the list may not be drawing it. */
  async function follow() {
    const id = location.hash.slice(1).toLowerCase();
    const row = list.rows.find((r) => r.ids.includes(id));
    if (row && (!shown.has(row.code) || cutAway(row))) {
      reveal(row);
      history.replaceState(history.state, "", `#${id}`);
      await tick();
      document.getElementById(id)?.scrollIntoView();
    }
    mark = id;
  }
  /** The rest of the list, and the keyboard on the first row it adds. */
  async function openWhole() {
    const next = parts.flatMap((part) => part.rows).find(cutAway);
    whole = true;
    await tick();
    if (next) document.getElementById(rowId(next.code))?.querySelector("button, a")?.focus();
  }
  const forget = () => (priceQuery = "");

  /** What a change cell prints, and what it prints where there is no change. */
  function cell(row, w) {
    const v = row.change[w];
    if (Number.isFinite(v)) return pct(v);
    if (w === "y1") return t(COPY.prcNoRate, $lang);
    return row.firstDecember ? t(COPY.prcStartsLate, $lang, { m: month(row.firstDecember) }) : "—";
  }
  /** By the figure as printed: «0,0%» in the colour of a fall says two things. */
  function tone(v) {
    return { up: "up", down: "down", flat: "", unsaid: "gap" }[direction(v)];
  }
  const bar = (row, w) =>
    w === win ? (barLength(row.change[w], scale)?.toFixed(3) ?? null) : null;

  /**
   * A sentence and the figure in it, apart, so the figure can be set in bold
   * with no markup in the copy: the template is filled with a marker where the
   * figure goes and cut there, and each language keeps its own word order.
   */
  const CUT = "\u2063";
  function around(copy, subs) {
    const [before, after = ""] = t(copy, $lang, { ...subs, v: CUT }).split(CUT);
    return { before, after };
  }
  /** A bar's name under it: the year of a December, the month of the latest. */
  const when = (at) => (at.endsWith("-12") ? at.slice(0, 4) : month(at));

  /**
   * The list as the reader has it, as a file: the division, the search and the
   * order on screen, the all-items row first (`view/prices.js#priceSheet`).
   * Every figure is Eurostat's, whose terms let a column of ours travel when
   * the file says which, with their clause (`lib/reuse.js`). Built on the press.
   */
  function download() {
    const l = $lang;
    const drawn = parts.flatMap((part) => part.rows).filter((r) => shown.has(r.code));
    const rows = [total, ...drawn].filter(Boolean);
    const sheet = priceSheet(rows, list.windows, l);
    // Cited by its official name, the one a reader checking will find.
    const cited = division ? list.rows.find((r) => r.depth === 0 && r.division === division) : null;
    const change = (w, to) =>
      t(COPY.prcCsvChange, to, {
        w: t(WINDOW_NAME[w], to, { y: list.windows.long?.year ?? "" }),
      });
    const sums = (to) =>
      t(COPY.prcCsvOurs, to, {
        cols: sheet.ours
          .map((w) => (to === "bg" ? `„${change(w, to)}“` : `“${change(w, to)}”`))
          .join(", "),
      });
    // The file carries the names of the language it is taken in.
    const codes = l === "bg" ? rows.filter((r) => r.ours).map((r) => eurostatCode(r.code)) : [];
    const changed = (to) =>
      [
        sheet.ours.length && sums(to),
        codes.length && t(COPY.prcCsvOursNames, to, { codes: codes.join(", ") }),
      ]
        .filter(Boolean)
        .join(" ");
    const cite = citation(
      {
        what: cited ? t(COPY.prcCsvWhatIn, l, { g: cited.official[l] }) : t(COPY.prcCsvWhat, l),
        period: periodLong(list.refPeriod, l),
        publisher: REUSE.eurostat.name[l],
        dataset: list.datasets,
        read: list.read,
        ours: sheet.ours.map((w) => change(w, l)),
        path: `/ceni/${groupQuery(group)}`,
        anchor: "list",
      },
      l
    );
    const text = csvText(
      {
        publisher: "eurostat",
        dataset: list.datasets,
        read: list.read,
        source: list.source,
        cite,
        changed: changed(l) ? { bg: changed("bg"), en: changed("en") } : null,
        columns: [
          t(COPY.prcCsvCode, l),
          t(COPY.prcColItem, l),
          t(COPY.prcCsvWeight, l, { y: weightYear }),
          t(COPY.prcCsvBase, l),
          ...sheet.at.map((m) => t(COPY.prcCsvIndex, l, { m })),
          ...sheet.windows.map((w) => change(w, l)),
        ],
        rows: sheet.rows,
      },
      l
    );
    const narrowed = everyday ? EVERYDAY : division && rowId(division);
    if (text) downloadCsv(["vyarno-prices", narrowed].filter(Boolean).join("-"), text);
  }
</script>

<!-- A row's name and its share, and with the bundle the button that opens
     its story: the served page has nothing to open it with. -->
{#snippet heading(row, meta)}
  {#if prerender}
    <span class="nm">{row.name[$lang]}</span>
    <span class="meta">{meta}</span>
  {:else}
    <button
      type="button"
      class="opens tap"
      data-prints
      aria-expanded={open === row.code}
      aria-controls={open === row.code ? `story-${rowId(row.code)}` : undefined}
      onclick={() => (open = open === row.code ? null : row.code)}
    >
      <span class="nm">
        {row.name[$lang]}<span class="chev" aria-hidden="true"></span>
      </span>
      <span class="meta">{meta}</span>
    </button>
  {/if}
{/snippet}

<!-- What the row's change means in money, its Decembers since the long
     window's start, and the readings both are worked out from. -->
{#snippet tale(row)}
  {@const story = priceStory(row, list.windows)}
  <div class="tale">
    {#each story.money as m (m.window)}
      {@const said = around(MONEY[m.window], {
        from: periodLong(m.from, $lang),
        to: periodLong(m.to, $lang),
      })}
      <p class="money">{said.before}<b>{euro(m.value, $lang, 2)}</b>{said.after}</p>
    {/each}
    {#if story.history}
      <figure class="hist">
        <figcaption>
          {t(COPY.prcHistHead, $lang, { from: periodLong(story.history[0].at, $lang) })}
        </figcaption>
        <div
          class="bars"
          role="img"
          aria-label={story.history.map((h) => `${when(h.at)}: ${euro(h.value, $lang)}`).join("; ")}
        >
          {#each story.history as h (h.at)}
            <span class="at">{when(h.at)}</span>
            <span class="track">
              <span class="bar {h.latest ? tone(h.value - 100) : ''}" style:--v={h.share.toFixed(4)}
              ></span>
            </span>
            <span class="v">{euro(h.value, $lang)}</span>
          {/each}
        </div>
      </figure>
    {:else if story.late && list.windows.long}
      <p class="late">
        {t(COPY.prcHistLate, $lang, { m: month(story.late), y: list.windows.long.year })}
      </p>
    {/if}
    <p class="foot"><SendFigure card={priceOf(row, list.windows, win)} /></p>
    {#if Number.isFinite(row.weight) && row.weight < 100}
      <p>{t(COPY.prcStoryShare, $lang, { w: share(row.weight) })}</p>
    {/if}
    {#if row.ours && $lang === "bg"}
      <p>{t(COPY.prcStoryOurs, $lang, { name: row.official.en })}</p>
    {:else if row.official[$lang] !== row.name[$lang]}
      <p>{t(COPY.prcStoryOfficial, $lang, { name: row.official[$lang] })}</p>
    {/if}
    <p class="src">
      {t(COPY.prcStoryInputs, $lang, {
        b: month(row.readings.base),
        list: story.inputs
          .map((i) =>
            t(COPY.prcStoryReading, $lang, { v: number(i.value, 2, $lang), m: month(i.at) })
          )
          .join(", "),
      })}
      <a href={row.url.index} rel="noopener">{t(COPY.prcStoryCheck, $lang)}</a>
    </p>
  </div>
{/snippet}

<!-- A row named in a sentence, as the link that shows it. -->
{#snippet mover(row)}
  <a href="#{rowId(row.code)}" onclick={() => reveal(row)}>{row.name[$lang]}</a>
  <b class={tone(row.change[win])}>{pct(row.change[win])}</b>.
{/snippet}

{#snippet drawing(paths)}
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
    {#each paths as d (d)}<path {d} />{/each}
  </svg>
{/snippet}

<svelte:window onhashchange={follow} />

<SiteHeader page="/ceni/" tagline={COPY.prcTagline} query={groupQuery(group)} />

<main id="main" class="prices wrap">
  <h1>{t(COPY.prcH1, $lang)}</h1>
  {#if moneyAfter(total, win) !== null && list.windows[win]}
    {@const said = around(win === "euro" ? COPY.prcLedeEuro : COPY.prcLede, {
      from: periodLong(list.windows[win].from, $lang),
      to: periodLong(list.windows[win].to, $lang),
    })}
    <p class="lede" aria-live="polite">
      {said.before}<b>{euro(moneyAfter(total, win), $lang, 2)}</b>{said.after}
      <span>{t(COPY.prcLedeNote, $lang)}</span>
    </p>
  {/if}

  <DataLate {notice} inset />

  <div class="browse">
    <!-- Links rather than buttons: each entry is an address, which opens in a
         new tab and can be sent. One row that scrolls on a phone, where fifteen
         wrapped would push the list off the first screen; on a desk a column
         that stays beside the list. -->
    {#if groups.length}
      <div
        class="groups scroll"
        role="region"
        aria-label={t(COPY.prcGroupsLabel, $lang)}
        tabindex="0"
        bind:this={menu}
        use:scrollCue
      >
        <ul>
          <li class="seek">
            <button type="button" disabled={prerender} onclick={seek}>
              {@render drawing(SEARCH)}
              <span>{t(COPY.prcSearchLabel, $lang)}</span>
            </button>
          </li>
          {#each [EVERYDAY, null, ...groups.map((g) => g.code)] as code (code ?? "all")}
            <li>
              <a
                href={langHref(`/ceni/${groupQuery(code)}`, $lang)}
                aria-current={group === code ? "page" : undefined}
                onclick={(event) => pick(event, code)}
              >
                {@render drawing(ICON[code ?? "all"] ?? [])}
                <span>{groupName(code)}</span>
              </a>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    <div class="list">
      <div class="bar">
        <div class="seg" role="group" aria-label={t(COPY.prcWinLabel, $lang)}>
          {#each windows as w (w)}
            <button
              type="button"
              class="segbtn"
              aria-pressed={win === w}
              disabled={prerender}
              onclick={() => (win = w)}
            >
              {windowName(w)}
            </button>
          {/each}
        </div>
        {#if prerender}
          <noscript>
            <p class="note">{t(COPY.prcNoScript, $lang)}</p>
          </noscript>
          <Unloaded copy={COPY.prcUnloaded} />
        {:else}
          <!-- `blank` takes the box off paper: an empty one prints its hint, which
             is a prompt and not what the sheet was filtered by. -->
          <div class="finder" class:blank={!terms.length} class:beside={!tools}>
            <label for="prc-q">{t(COPY.prcSearchLabel, $lang)}</label>
            <span class="box">
              <input
                id="prc-q"
                type="search"
                bind:this={field}
                bind:value={priceQuery}
                oninput={searchAll}
                placeholder={t(COPY.prcSearchHint, $lang)}
                autocomplete="off"
                spellcheck="false"
                enterkeyhint="search"
              />
              <!-- Ours rather than the browser's: that «×» is a few pixels wide and
                 a screen reader is given no name for it. -->
              {#if terms.length}
                <button
                  type="button"
                  class="clear"
                  aria-label={t(COPY.prcClear, $lang)}
                  onclick={() => ((priceQuery = ""), field.focus())}
                >
                  ×
                </button>
              {/if}
            </span>
          </div>
        {/if}
        <!-- Said and not drawn over a short list, which is counted at a glance. -->
        <p class={tools ? "count" : "sr"} aria-live="polite">
          {#if everyday}
            {t(COPY.prcCountEveryday, $lang, { n: integer(entry.length, $lang) })}
          {:else if !terms.length && division}
            {t(COPY.prcCountGroup, $lang, {
              n: integer(scope.length, $lang),
              g: groupName(division),
            })}
          {:else if !terms.length}
            {t(COPY.prcCountAll, $lang, { n: integer(list.rows.length, $lang) })}
          {:else if shown.size && division}
            {t(COPY.prcCountIn, $lang, {
              k: integer(shown.size, $lang),
              n: integer(scope.length, $lang),
              g: groupName(division),
            })}
          {:else if shown.size}
            {t(COPY.prcCount, $lang, {
              k: integer(shown.size, $lang),
              n: integer(list.rows.length, $lang),
            })}
          {:else if elsewhere}
            {t(COPY.prcNoneIn, $lang, { g: groupName(division) })}
            <button type="button" class="act tap" onclick={() => choose(null)}>
              {t(COPY.prcNoneAll, $lang)}
            </button>
          {:else}
            {t(COPY.prcNone, $lang)}
            <JumpTo to="prc-q">{t(COPY.prcNoneTry, $lang)}</JumpTo>
          {/if}
        </p>
        <!-- A list rather than four buttons: the order is one choice of four, and
             on a phone four buttons are a row of the first screen the list needs.
             A search that found nothing has nothing to put in order. -->
        {#if tools && shown.size}
          <label class="sorter">
            {t(COPY.prcSortLabel, $lang)}
            <select bind:value={sort}>
              {#each Object.keys(SORT_NAME) as s (s)}
                <option value={s}>{t(SORT_NAME[s], $lang)}</option>
              {/each}
            </select>
          </label>
        {/if}
      </div>

      {#if crossesSeasons(list.windows[win])}
        <p class="extremes">{t(COPY.prcSeason, $lang)}</p>
      {:else if everyday && (top.riser || top.faller)}
        <p class="extremes">
          {#if top.riser}
            {t(COPY.prcExtremesY1, $lang)}
            {@render mover(top.riser)}
          {/if}
          {#if top.faller}
            {t(COPY.prcExtremesFall, $lang)}
            {@render mover(top.faller)}
          {/if}
        </p>
      {/if}

      {#if list.rows.length}
        <table
          class="fig-table figs plist"
          id="list"
          data-w={win}
          data-sort={sort}
          style:--zero={scale?.zero.toFixed(3)}
        >
          <caption>
            {division
              ? t(COPY.prcCaptionIn, $lang, {
                  g: groupName(division),
                  to: periodLong(list.refPeriod, $lang),
                })
              : t(COPY.prcCaption, $lang, { to: periodLong(list.refPeriod, $lang) })}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t(COPY.prcColItem, $lang)}</th>
              {#each windows as w (w)}
                <th
                  scope="col"
                  class="num"
                  class:chosen={w === win}
                  data-w={w}
                  aria-sort={w === win && sort === "rise"
                    ? "descending"
                    : w === win && sort === "fall"
                      ? "ascending"
                      : undefined}
                >
                  {windowName(w)}
                </th>
              {/each}
              <th scope="col" class="lnk"><span class="sr">{t(COPY.prcColCheck, $lang)}</span></th>
            </tr>
          </thead>
          {#if total}
            <tbody class="ref">
              <tr id="cp00" class:mark={mark === "cp00"}>
                <th scope="row">{@render heading(total, under(total))}</th>
                {#each windows as w (w)}
                  <td class="num {tone(total.change[w])}" data-w={w}>{pct(total.change[w])}</td>
                {/each}
                <td class="lnk">
                  <a
                    class="tap"
                    href={rowUrl(total, win)}
                    rel="noopener"
                    aria-label={t(COPY.prcCheck, $lang)}
                  >
                    <span class="src-mark"></span>
                  </a>
                </td>
              </tr>
              {#if open === total.code}
                <tr class="story" id="story-{rowId(total.code)}">
                  <td colspan={windows.length + 2}>{@render tale(total)}</td>
                </tr>
              {/if}
            </tbody>
          {/if}
          {#each parts as part (part.key)}
            <tbody>
              {#if part.key !== "tree" && (prerender || part.key !== "everyday")}
                <tr
                  class="part"
                  class:cut={part.rows.every((r) => !shown.has(r.code) || cutAway(r))}
                  hidden={!part.rows.some((r) => shown.has(r.code))}
                >
                  <th colspan={windows.length + 2} scope="colgroup">
                    {t(PART_HEAD[part.key], $lang, { w: line })}
                  </th>
                </tr>
              {/if}
              {#each part.rows as row (row.code)}
                <tr
                  id={rowId(row.code)}
                  hidden={!shown.has(row.code)}
                  class:cut={cutAway(row)}
                  class:mark={row.ids.includes(mark)}
                  style:--d={nested(part) ? row.depth : null}
                >
                  <th scope="row">
                    {#each row.ids.filter((id) => id !== rowId(row.code)) as id (id)}<span {id}
                      ></span>{/each}{@render heading(row, under(row))}
                  </th>
                  {#each windows as w (w)}
                    <td class="num {tone(row.change[w])}" data-w={w} style:--m={bar(row, w)}>
                      {cell(row, w)}{#if row.flags.length && w === win}<sup class="flag">
                          {row.flags.join("")}
                        </sup>{/if}
                    </td>
                  {/each}
                  <td class="lnk">
                    <a
                      class="tap"
                      href={rowUrl(row, win) ?? rowUrl(row, "euro")}
                      rel="noopener"
                      aria-label={t(COPY.prcCheck, $lang)}
                    >
                      <span class="src-mark"></span>
                    </a>
                  </td>
                </tr>
                {#if open === row.code}
                  <tr
                    class="story"
                    id="story-{rowId(row.code)}"
                    hidden={!shown.has(row.code)}
                    style:--d={nested(part) ? row.depth : null}
                  >
                    <td colspan={windows.length + 2}>{@render tale(row)}</td>
                  </tr>
                {/if}
              {/each}
            </tbody>
          {/each}
        </table>
        {#if everyday && !prerender}
          {#if top.riser || top.faller}
            <p class="note floor">{t(COPY.prcExtremesLine, $lang, { w: line })}</p>
          {/if}
          <p class="whole">
            <button type="button" class="btn wide" onclick={seeAll}>
              {t(COPY.prcSeeAll, $lang, { n: integer(list.rows.length, $lang) })}
            </button>
          </p>
        {:else if cut}
          <p class="whole">
            <button type="button" class="btn wide" onclick={openWhole}>
              {t(COPY.prcShowAll, $lang, { n: integer(list.rows.length, $lang) })}
            </button>
          </p>
        {/if}
        {#if flags.length}
          <p class="note">
            {t(COPY.mktFlagsLead, $lang)}
            {flags.map((letter) => t(FLAG[letter], $lang)).join("; ")}.
          </p>
        {/if}
        <!-- Not served: without the bundle nothing builds the file. -->
        {#if !prerender}
          <p class="take">
            <button type="button" class="act tap" onclick={download}>
              {t(COPY.takeTable, $lang)}
            </button>
          </p>
        {/if}
        <!-- Whose the names are, last: a condition of reusing them, and nothing a
             reader came for. -->
        <p class="note">
          {t($lang === "bg" && ours.length ? COPY.prcOurs : COPY.prcShortened, $lang)}
        </p>
      {/if}
    </div>
  </div>

  {#if list.splits.pairs.length}
    <section id="split" class="desk">
      <div class="say">
        <h2>{t(COPY.prcSplitHead, $lang)}</h2>
        <p>{t(COPY.prcSplitLede, $lang)}</p>
      </div>
      <div class="show">
        <table class="fig-table figs split" data-w={win}>
          <caption>
            {t(COPY.prcSplitCaption, $lang, { to: periodLong(list.refPeriod, $lang) })}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t(COPY.prcSplitColPart, $lang)}</th>
              {#each windows as w (w)}
                <th scope="col" class="num" data-w={w}>{windowName(w)}</th>
              {/each}
              <th scope="col" class="lnk"><span class="sr">{t(COPY.prcColCheck, $lang)}</span></th>
            </tr>
          </thead>
          {#each list.splits.pairs as pair (pair.left.code)}
            <tbody>
              {#each [pair.left, pair.right] as half (half.code)}
                <tr>
                  <th scope="row">
                    <span class="nm">{half.name[$lang]}</span>
                    <span class="meta">{t(COPY.prcShare, $lang, { w: share(half.weight) })}</span>
                  </th>
                  {#each windows as w (w)}
                    <td
                      class="num {tone(half.change[w])}"
                      class:most={pair.most[w] === half.code}
                      data-w={w}
                    >
                      {cell(half, w)}
                    </td>
                  {/each}
                  <td class="lnk">
                    <a
                      class="tap"
                      href={rowUrl(half, win)}
                      rel="noopener"
                      aria-label={t(COPY.prcCheck, $lang)}
                    >
                      <span class="src-mark"></span>
                    </a>
                  </td>
                </tr>
              {/each}
            </tbody>
          {/each}
        </table>
        {#if $lang === "bg" && list.splits.pairs.some((p) => p.left.ours || p.right.ours)}
          <p class="note">{t(COPY.prcSplitOurs, $lang)}</p>
        {/if}
      </div>
    </section>
  {/if}

  <details class="how" id="method">
    <summary class="tap">
      {t(COPY.prcHowHead, $lang)}<span class="plus" aria-hidden="true">+</span>
    </summary>
    <ol>
      <li>
        {t(COPY.prcHowEveryday, $lang, { n: integer(boughtDaily, $lang) })}
      </li>
      {#if list.windows.euro}
        <li>{t(COPY.prcHowEuro, $lang, span("euro"))}</li>
      {/if}
      {#if list.windows.y1}
        <li>{t(COPY.prcHowY1, $lang, span("y1"))}</li>
      {/if}
      {#if list.windows.long}
        <li>{t(COPY.prcHowLong, $lang, { ...span("long"), y: list.windows.long.year })}</li>
      {/if}
      {#if weightYear}
        <li>{t(COPY.prcHowWeight, $lang, { wy: weightYear })}</li>
      {/if}
      <li>{t(COPY.prcHowAverage, $lang)}</li>
      <li>{t(COPY.prcHowOne, $lang)}</li>
      <li>{t(COPY.prcHowAp, $lang)}</li>
      <li>
        {t(COPY.prcHowNames, $lang)}
        {#if $lang === "bg" && ours.length}
          {t(COPY.prcHowOurs, $lang, {
            names: ours.map((r) => `„${r.name[$lang]}“`).join(", "),
          })}
        {/if}
        {#if law}<a href={law} rel="noopener">{t(COPY.prcHowLaw, $lang)}</a>{/if}
      </li>
      <li>{t(COPY.prcHowSource, $lang)}</li>
    </ol>
  </details>

  <NextQuestions from="prices" />
</main>

<SiteFooter page="prices" />

<style>
  /* Here the sentence is the answer. */
  .lede {
    color: var(--ink);
  }
  .lede b {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .lede span {
    color: var(--muted);
  }
  /* The entries as pills, an icon beside a name of two lines at most. On a
     phone one row of them, 44px tall, that scrolls under a thumb and fades at
     the edge it hides pills behind (`scrollCue.js`); wider, they wrap. Round,
     with the current one filled and hover a tint, because they are a way to go
     (`docs/design.md` §"Two corners"): the masthead's family. */
  .groups {
    margin: 0 0 12px;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }
  /* Inside the pill: drawn outside it, the box would clip the ring. */
  .groups :is(a, button):focus-visible {
    outline-offset: -4px;
  }
  .groups ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    gap: 6px;
    width: max-content;
  }
  .groups li {
    display: flex;
  }
  .groups :is(a, button) {
    display: flex;
    align-items: center;
    gap: 7px;
    max-width: 13rem;
    min-height: 44px;
    box-sizing: border-box;
    padding: 4px 14px 4px 12px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    color: var(--ink-2);
    font: inherit;
    font-size: var(--fs-fine);
    line-height: 1.2;
    text-decoration: none;
    cursor: pointer;
  }
  .groups :is(a, button):hover {
    color: var(--ink);
    background: var(--wash);
    border-color: var(--control-line);
  }
  .groups a[aria-current] {
    color: var(--real-ink);
    background: var(--real-soft);
    border-color: var(--real);
    font-weight: 600;
  }
  .groups svg {
    flex: none;
    width: 24px;
    height: 24px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.75;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  @media (min-width: 640px) {
    .groups ul {
      flex-wrap: wrap;
      width: auto;
    }
  }
  /* A desk has room for the menu beside what it opens, so it stands as a
     column that stays put while the list goes by. At `desk.css`'s own width,
     and narrower than its 20rem: names, not sentences. The `vw` holds at 200%
     text, where 15rem is half of a small desk. */
  @media screen and (min-width: 64em) {
    .browse {
      display: grid;
      grid-template-columns: min(15rem, 24vw) minmax(0, 1fr);
      column-gap: min(3rem, 4vw);
      align-items: start;
    }
    .groups {
      position: sticky;
      top: calc(var(--masthead-h, 0px) + 12px);
      max-height: calc(100vh - var(--masthead-h, 0px) - 24px);
      overflow: hidden auto;
      margin: 0;
    }
    .groups ul {
      flex-flow: column;
      gap: 2px;
    }
    .groups a {
      flex: 1;
      max-width: none;
      min-height: 40px;
      padding: 4px 10px;
      background: none;
      border-color: transparent;
      border-radius: var(--radius-tile);
      font-size: var(--fs-small);
    }
    .groups a[aria-current] {
      background: var(--real-soft);
      border-color: var(--real);
    }
  }
  .finder {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--fs-small);
  }
  .finder label {
    font-weight: 600;
  }
  /* Over a short list, only where it stands beside the windows: on a phone it
     is a row of its own, and what it pushes off the screen is the first price.
     There the menu opens with a way to it. */
  .finder.beside {
    display: none;
  }
  @media screen and (min-width: 48em) {
    .finder.beside {
      display: flex;
    }
    .groups .seek {
      display: none;
    }
  }
  .finder .box {
    position: relative;
    display: flex;
    flex: 1;
    min-width: 0;
  }
  .finder input {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    box-sizing: border-box;
    padding: 8px 44px 8px 12px;
    font: inherit;
    font-size: var(--fs-lead);
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
  }
  .finder input::-webkit-search-cancel-button {
    appearance: none;
  }
  .clear {
    position: absolute;
    inset: 0 0 0 auto;
    width: 44px;
    padding: 0;
    font: inherit;
    font-size: var(--fs-lead);
    line-height: 1;
    color: var(--muted);
    background: transparent;
    border: 0;
    cursor: pointer;
  }
  .clear:hover {
    color: var(--ink);
  }
  /* The windows, the box, then what is on the list and its order. A phone
     gives each pair a row; a wide screen the first pair one row and the second
     another. What does not fit, as at 200% text, wraps rather than widen the
     page. */
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin: 0 0 6px;
  }
  .bar .seg,
  .bar .finder {
    flex: 1 1 100%;
    min-width: 0;
  }
  .bar .count {
    flex: 1 1 8em;
  }
  /* One row at a phone's own text size, each name over two lines if it must; at
     200% the third takes a row of its own and not the page's margin. */
  .bar .seg {
    flex-wrap: wrap;
  }
  .bar .segbtn {
    flex: 1 1 5.5em;
    min-height: 44px;
    line-height: 1.2;
  }
  @media (min-width: 640px) {
    .bar .seg {
      flex: 0 1 auto;
    }
    /* Beside the windows on the narrowest desk, in either language: a row of
       its own there comes with the script and pushes the list down. */
    .bar .finder {
      flex: 1 1 17rem;
      max-width: 19rem;
    }
    /* Too wide for the row above, so the count and the order take the next. */
    .bar .count {
      flex-basis: calc(100% - 16rem);
    }
  }
  .count {
    margin: 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .sorter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .sorter select {
    min-height: 44px;
    padding: 0 8px;
    font: inherit;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
  }
  .plist {
    margin-top: 12px;
    font-variant-numeric: tabular-nums;
  }
  /* Row cells are styled from the table down rather than by class: 300 rows
     carrying a scoping class each is a fifth of the page's HTML. */
  .plist :global(tbody th) {
    padding-left: calc(var(--d, 0) * 14px);
  }
  .figs :global(.nm) {
    display: block;
  }
  /* The answer to the section's question, in each pair. */
  .split .most {
    font-weight: 700;
  }
  .split tbody + tbody :global(tr:first-child > *) {
    border-top: 1px solid var(--control-line);
  }
  /* A word longer than its column breaks rather than push the figure off a
     phone at 200% text: the figure is what the row is for. */
  .figs :global(.nm),
  .figs :global(.meta) {
    overflow-wrap: anywhere;
  }
  .figs :global(.meta) {
    display: block;
    font-size: var(--fs-fine);
    font-weight: 400;
    color: var(--muted);
  }
  .figs :global(td.up) {
    color: var(--erode-ink);
  }
  .figs :global(td.down) {
    color: var(--real-ink);
  }
  .plist :global(td.gap) {
    color: var(--muted);
    font-size: var(--fs-fine);
  }
  /* The chosen window's change as a bar between the name and the figure, where
     a desk has the room: rises to the right of one line down the list and falls
     to the left of it. A phone has the figure and its colour. */
  @media screen and (min-width: 64em) {
    .plist :global(td[style]) {
      position: relative;
    }
    .plist :global(td[style]::before),
    .plist :global(td[style]::after) {
      content: "";
      position: absolute;
      --track: calc(100% - 6.5em);
    }
    .plist :global(td[style]::after) {
      inset-block: 0;
      left: calc(var(--track) * var(--zero));
      width: 1px;
      background: var(--control-line);
    }
    .plist :global(td[style]::before) {
      /* Level with the figure and the name's first line. */
      top: calc(7px + 0.8em - 5px);
      height: 10px;
      width: calc(var(--track) * var(--m));
      left: calc(var(--track) * var(--zero));
      background: var(--erode);
      border-radius: 0 2px 2px 0;
    }
    .plist :global(td.down[style]::before) {
      left: calc(var(--track) * (var(--zero) - var(--m)));
      background: var(--real);
      border-radius: 2px 0 0 2px;
    }
  }
  /* Set from the head, or every row that arrives late widens a column under the
     rows already read. In em, so that with bigger text the figures set them. */
  @media screen and (min-width: 40em) {
    .plist {
      table-layout: fixed;
    }
    .plist thead .num {
      width: 13%;
    }
    .plist thead .lnk {
      width: 44px;
    }
  }
  @media screen and (min-width: 64em) {
    .plist thead .num.chosen {
      width: 15rem;
    }
  }
  .plist :global(tr.part th) {
    padding-top: 6px;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--muted);
  }
  .plist :global(tbody.ref tr:not(.mark) > *) {
    background: var(--paper-2);
  }
  /* `tr.mark` is fig-table.css's tint; these carry it to a reader with no
     JavaScript, whose rows the browser's own jump does name. */
  .plist :global(tr:target),
  .plist :global(tr:has(:target)) {
    background: var(--real-soft);
  }
  /* The skip link's target and every row a link names clear the sticky
     masthead, as it measures itself. Until it has, and with no JavaScript,
     as if it were a phone's two rows: low on a desktop, never under the bar. */
  main.prices,
  .plist,
  .plist :global(tr),
  .plist :global(th > span[id]) {
    scroll-margin-top: calc(var(--masthead-h, 100px) + 8px);
  }
  /* A column's name may take two lines and break inside a long word: held
     whole, «разходите» or a window's name is what widens the split table
     past a phone at 200% text. */
  .figs :global(thead th) {
    white-space: normal;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }
  /* A thumb wide (`tokens.css`'s `td.lnk`), and in the middle of its row, so
     the hit area a thumb gets stays inside it. */
  .figs :global(.lnk) {
    vertical-align: middle;
  }
  .figs :global(.lnk a) {
    color: var(--real);
  }
  /* The name is the button that opens the row's story: the whole cell,
     looking like the name it was, with a chevron to say it opens. */
  .plist :global(.opens) {
    display: block;
    width: 100%;
    margin: 0;
    padding: 0;
    font: inherit;
    color: inherit;
    text-align: inherit;
    background: none;
    border: 0;
    cursor: pointer;
  }
  .plist :global(.opens:hover .nm) {
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 2px;
  }
  /* No width of its own, the room for it held on the right of the name: a box
     in the line lands on a line by itself under a name that just fits. */
  .plist :global(.opens .nm) {
    padding-right: 1.05em;
  }
  .plist :global(.chev) {
    position: relative;
  }
  .plist :global(.chev::after) {
    content: "";
    position: absolute;
    top: 50%;
    left: 0.45em;
    width: 0.4em;
    height: 0.4em;
    border-right: 1.5px solid var(--muted);
    border-bottom: 1.5px solid var(--muted);
    transform: translateY(-75%) rotate(45deg);
  }
  .plist :global([aria-expanded="true"] .chev::after) {
    transform: translateY(-25%) rotate(-135deg);
  }
  .plist :global(tr:has(> th > [aria-expanded="true"]) > *) {
    border-bottom-color: transparent;
  }
  .plist :global(tr.story td) {
    padding: 0 0 14px calc(var(--d, 0) * 14px);
  }
  .tale {
    max-width: 34rem;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .tale p {
    margin: 0 0 6px;
  }
  .tale .money b {
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }
  /* Bars from zero, each period's name to the left and its figure to the
     right, in HTML: the sizes follow the reader's text, not a box scaled to
     fit. The latest bar takes the direction's colour, the Decembers one quiet
     tone, because the latest is the figure the sentences above name. */
  .hist {
    margin: 8px 0 10px;
  }
  .hist figcaption {
    margin-bottom: 4px;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .bars {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 3px 8px;
    font-size: var(--fs-fine);
    font-variant-numeric: tabular-nums;
  }
  .bars .track {
    display: block;
  }
  .bars .bar {
    display: block;
    margin: 0;
    width: calc(var(--v) * 100%);
    height: 10px;
    background: var(--control-line);
    border-radius: 0 2px 2px 0;
  }
  .bars .bar.up {
    background: var(--erode);
  }
  .bars .bar.down {
    background: var(--real);
  }
  .bars .v {
    text-align: right;
    color: var(--ink);
  }
  /* The rows past the first thirty. Off the screen only: paper carries the
     list the reader's own choices left, and the cut was not one of them. */
  @media screen {
    .plist :global(tr.cut) {
      display: none;
    }
  }
  .plist :global(sup.flag) {
    margin-left: 2px;
    color: var(--muted);
  }
  /* A phone shows the chosen window and nothing else; every window's figure is
     still in the cell, for a crawler and for the wider screens. So does paper,
     where the one address a row prints is the chosen window's. */
  @media (max-width: 639.98px), print {
    .figs[data-w="euro"] :global([data-w]:not([data-w="euro"])),
    .figs[data-w="y1"] :global([data-w]:not([data-w="y1"])),
    .figs[data-w="long"] :global([data-w]:not([data-w="long"])) {
      display: none;
    }
  }
  .figs th.num {
    vertical-align: bottom;
  }
  @media (max-width: 639.98px) {
    /* One column of figures, named by the pressed button right above it; the
       header row stays for a screen reader. */
    .plist :global(thead) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .note {
    max-width: var(--measure);
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  table + .note {
    margin-top: 8px;
  }
  .extremes {
    max-width: var(--measure);
    margin: 6px 0;
    font-size: var(--fs-small);
    line-height: 1.6;
    color: var(--ink-2);
  }
  .extremes a {
    color: var(--ink);
  }
  .extremes b {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .extremes b.up {
    color: var(--erode-ink);
  }
  .extremes b.down {
    color: var(--real-ink);
  }
  #split {
    margin-top: 40px;
  }
  #split p {
    max-width: var(--measure);
    margin: 0 0 12px;
    color: var(--ink-2);
  }
  /* Drawn as `/market/`'s file buttons are: a way to take the figures further. */

  /* On paper the list is the one the reader left: the rows the search kept,
     in the order and the window chosen. A row's address goes on a line of its
     own under it, because its link column is a thumb wide and an address set
     there is a ribbon over the rows below. A row the search hid keeps
     `hidden`, which a `display` here would undo. */
  @media print {
    .finder.blank,
    .groups,
    .take,
    .plist :global(.chev) {
      display: none;
    }
    .figs :global(tr.story td) {
      grid-column: 1 / -1;
    }
    .figs,
    .figs :global(caption),
    .figs :global(thead),
    .figs :global(tbody) {
      display: block;
    }
    .figs :global(tr:not([hidden])) {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 7rem;
      align-items: baseline;
      border-bottom: 1px solid var(--rule);
    }
    .figs :global(th),
    .figs :global(td) {
      width: auto;
      border-bottom: 0;
    }
    .figs :global(tr.part th),
    .figs :global(td.lnk) {
      grid-column: 1 / -1;
    }
    .figs :global(td.lnk) {
      width: auto;
      padding: 0 0 6px;
      text-align: left;
    }
    .figs :global(th.lnk) {
      display: none;
    }
    .figs :global(.lnk a) {
      width: auto;
      font-size: 0;
    }
    .figs :global(.lnk a::after) {
      position: static;
      z-index: auto;
    }
  }
</style>
