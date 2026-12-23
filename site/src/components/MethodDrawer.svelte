<!--
  The method drawer under the results: what each figure on the card was worked
  out from, in the reader's own numbers, plus the source links for every
  upstream the page uses.

  It is prose and worked examples, deliberately: the algebra is published once,
  at the end of the explainer band, and repeating it here put a maths prompt
  between the reader and their own explanation.
-->
<script>
  import { lang } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { scrollCue } from "$lib/scrollCue.js";
  import { bnbRelease, httpUrl, integer, percentSigned } from "$lib/format.js";
  import { rateFor } from "$lib/mirror.js";
  import { anchorKind } from "$lib/view/basket.js";

  let {
    /** Bound: the drawer's own open state, which App persists. */
    open = $bindable(false),
    /** Anchor year for every rate quoted below ("y1" or a calendar year). */
    anchor = "y1",
    /** Published divisions and the reader's shares of them. */
    categories = [],
    openDivisions = new Set(),
    /** Deposit share (%), quoted in the mortgage worked example. */
    downPayPct = 0,
    /** The reader's within-division split, and helpers over it. */
    splitFor,
    divisionSharePct,
    rateForDivision,
    /** Which index eroded the savings figure; the prose branches on it. */
    cashEroded = { basis: "all_items" },
    /** БНБ's release for the limits in force on the reader's day. */
    limitsUrl = null,
    /** Builds a category's Eurostat verify link. */
    estatCatUrl,
  } = $props();

  const signedPct = (x) => percentSigned(x, 1, $lang);
  const fmt0 = (x) => integer(x, $lang);
</script>

<!-- DRAWER -->
<details class="how" bind:open>
  <summary>
    <span>
      <span class="l-bg">{COPY.drawer.bg}</span>
      <span class="l-en">{COPY.drawer.en}</span>
    </span>
    <span class="plus">+</span>
  </summary>
  <!-- Each item is a plain sentence and a worked example in round numbers. The
       algebra is `COPY.explainMath`, at the end of the explainer band. -->
  <ol>
    <li>
      <span class="l-bg">
        <b>Твоята инфлация.</b> С колко е поскъпнала всяка от 13-те групи, взимаме наготово от
        Евростат. Така намираме колко са стрували преди същите неща, които купуваш сега.
        <i>Пример:</i>
        даваш 300 € на месец за храна, а тя е поскъпнала с 8%. Преди същото е струвало 278 € (300 ÷ 1,08),
        значи плащаш с <b>22 €</b> повече. Така смятаме всяка от 13-те групи и събираме разликите.
      </span>
      <span class="l-en">
        <b>Your inflation.</b> The price rise for each of the 13 groups comes straight from
        Eurostat. We use it to find what the things you buy now used to cost.
        <i>Example:</i>
        you spend €300 a month on food and it is up 8%. The same food used to cost €278 (300 ÷ 1.08),
        so you pay <b>€22</b> more. Each of the 13 groups is worked out that way and the differences are
        added up.
      </span>
    </li>
    <li>
      <!-- WHY IT IS NOT A SUBTRACTION, told as money rather than as
           a rule. The old sentence stated the rule («не се вадят
           едно от друго») and left the reader to work out where the
           missing 0,4 пункта went — so the honest reaction to it was
           "then why is it 7,1 and not 7,5?". The trolley does the
           explaining now: the raise itself is also spent at the new
           prices, so it shrinks with everything else. The arithmetic
           is `pocketReal` (mirror.js) — division, never subtraction —
           and the numbers below are that function's own example. -->
      <span class="l-bg">
        <b>Заплатата спрямо цените.</b> Заплатата ти расте, но заедно с нея растат и цените, а
        увеличението го харчиш по новите цени. <i>Пример:</i> вместо 1000 € получаваш 1127 €. Само
        че същата количка с покупки, която е струвала 1000 €, вече струва 1052 €. Отгоре ти остават
        75 €, но и тях ги харчиш по новите, по-високи цени, затова с тях купуваш толкова, колкото
        преди със 71 €. Така че всъщност купуваш със <b>7,1%</b> повече отпреди, а не със 7,5%.
      </span>
      <span class="l-en">
        <b>Pay against prices.</b> Your pay goes up, but prices go up along with it, and you spend
        the extra money at the new prices. <i>Example:</i> instead of €1,000 you take home €1,127.
        But the same trolley of shopping that used to cost €1,000 now costs €1,052. That leaves €75
        over, but you spend that at the new, higher prices too, so it buys what €71 used to buy. So
        you can really buy <b>7.1%</b> more than before, not 7.5%.
      </span>
    </li>
    <li>
      <span class="l-bg">
        <b>Спестяванията.</b> С пари, пазени от края на 2020 г., днес се купува по-малко.
        <i>Пример:</i>
        ако цените са се вдигнали общо с 30%, с <b>1000 €</b> днес купуваш толкова, колкото тогава
        със <b>769 €</b>. {#if cashEroded.basis === "all_items"}Тук нарочно смятаме с общата
          инфлация за цялата страна по Евростат, а не с твоите разходи.{:else}Общата инфлация на
          Евростат не се зареди, затова събираме 13-те групи според средните разходи в страната.{/if}
      </span>
      <span class="l-en">
        <b>Your savings.</b> Money set aside at the end of 2020 buys less today.
        <i>Example:</i>
        if prices are up 30% overall, <b>€1,000</b> today buys what <b>€769</b> bought back then. {#if cashEroded.basis === "all_items"}Here
          we deliberately use Eurostat's overall inflation for the whole country, not your own
          spending.{:else}Eurostat's all-items index didn't load, so we add up the 13 groups by the
          country's average spending instead.{/if}
      </span>
    </li>
    <li>
      <!-- WHAT THE €/m² ACTUALLY IS. имот.bg publishes one AVERAGE
           asking price per district; we take the MEDIAN ACROSS THOSE
           DISTRICTS. "медианата от обявите" / "the median of the listings"
           was wrong twice: it is not a median over listings, and the
           underlying prices are what sellers ask, not what buyers paid.
           Say both — this is the first thing anyone who knows the market
           will check.

           **Neither the city nor its district count is named here**, and
           that is what keeps this paragraph true. It describes the METHOD,
           which is the same in all 27 cities имот.bg publish, while the
           figures it produces belong to whichever one the reader picked —
           and to nowhere at all until they pick. The count and the place
           are stated where the number is, on the housing card's own source
           line and on `/how/`, so both travel with the figure they
           describe rather than with the explanation of it. -->
      <span class="l-bg">
        <b>Жилището.</b> За всеки квартал в града имот.bg публикува средната цена на квадратен метър
        <b>в обявите</b>, тоест колкото искат продавачите. Подреждаме кварталите от евтин към скъп,
        взимаме този по средата (медианата) и умножаваме цената му по квадратурата. Ако въведеш своя
        цена, смятаме по нея. Показваме и колко години ще ти трябват, ако даваш за жилището цялата
        си заплата, до последното евро. Вноската е за кредит от {fmt0(100 - downPayPct)}% от цената
        (останалите {fmt0(downPayPct)}% са твои пари), при твоята лихва и твоя срок, и е еднаква
        всеки месец, както обикновено е в банките.
      </span>
      <span class="l-en">
        <b>A home.</b> imot.bg publishes one average <b>asking</b> price per square metre for each
        district of a city (what sellers ask, not what buyers paid). We line the districts up from
        cheapest to dearest, take the middle one (the median) and multiply its price by the size you
        picked. If you enter your own price, we use that. We also show how many years it would take
        if your whole pay went on the home, down to the last euro. The payment is for a loan of {fmt0(
          100 - downPayPct
        )}% of the price (the other {fmt0(downPayPct)}% is your own money), at your rate and over
        your term, the same every month.
      </span>
    </li>
  </ol>
  <div class="frm">
    <span class="l-bg">{COPY.drawerPrecision.bg}</span>
    <span class="l-en">{COPY.drawerPrecision.en}</span>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <!-- The table's own scroll box, the pattern /how/ uses for the same five
       columns. `.how` scrolls too, and that is not enough on its own: with only
       the outer box scrolling, reaching the «провери» column drags the prose,
       the source line and the drawer's whole left edge out of the viewport, so
       the reader loses the sentences to see the number. Only the table is wider
       than a phone — the prose above it wraps — so only the table moves.

       `role` and the label are the keyboard half: a scroll container is
       operable with the arrow keys, which needs a tab stop, and a tab stop
       that announces nothing is worse than none. -->
  <div
    class="scroll"
    use:scrollCue
    role="region"
    tabindex="0"
    aria-label={COPY.howTblBasket[$lang] ?? COPY.howTblBasket.en}
  >
    <table>
      <thead>
        <tr>
          <th><span class="l-bg">група</span><span class="l-en">group</span></th>
          <!-- «твое тегло» / «официално» named the columns after the
               statistical term and after nothing at all. They are two
               shares of the same thing — yours and the average
               Bulgarian's — and the headers now say so. -->
          <th><span class="l-bg">твоят дял</span><span class="l-en">your share</span></th>
          <th>
            <span class="l-bg">среден за страната</span><span class="l-en">national average</span>
          </th>
          <th>
            {$lang === "bg" ? "поскъпване" : "rise"} ({anchor === "y1"
              ? $lang === "bg"
                ? "за 1 г."
                : "over 1 yr"
              : anchorKind(anchor) === "euro"
                ? COPY.sinceEuro[$lang]
                : $lang === "bg"
                  ? `от края на ${anchor}`
                  : `since the end of ${anchor}`})
          </th>
          <th><span class="l-bg">провери</span><span class="l-en">verify</span></th>
        </tr>
      </thead>
      <tbody>
        {#each categories as c, i (c.cp_code)}
          <tr>
            <!-- The name and nothing under it. Eurostat's own wording for the
                 code travels on the verify link instead, which is where
                 `BasketEditor` already carries it and what docs/site.md
                 §"Every row stays verifiable" describes: our friendly name is a
                 translation for a reader, the official label is the claim about
                 what the bucket is, and the row that holds the claim is the one
                 that goes to Eurostat.

                 Rendering it under the name put «Housing, water, electricity,
                 gas and other fuels» under «Ток, вода, парно, наеми» for a
                 reader who asked for Bulgarian — four lines of a language they
                 did not choose, thirteen times over, in the column the phone
                 has least room for. -->
            <td>
              <span class="l-bg">{c.bg_name}</span><span class="l-en">{c.en_name}</span>
            </td>
            <td>{fmt0(divisionSharePct(i))}%</td>
            <td>{c.weight_pct.toFixed(3).replace(".", $lang === "bg" ? "," : ".")}%</td>
            <td>{signedPct(rateForDivision(i))}</td>
            <td class="lnk">
              <a
                href={estatCatUrl(c)}
                target="_blank"
                rel="noopener"
                aria-label={t(COPY.detailEstatK, $lang, {
                  d: $lang === "bg" ? c.bg_name : c.en_name,
                })}
                title={$lang === "bg"
                  ? `${c.eurostat_label}: официалните данни на Евростат за точно това число`
                  : `${c.eurostat_label}: Eurostat's own data for exactly this figure`}
              >
                <span class="src-mark"></span>
              </a>
            </td>
          </tr>
          {#if openDivisions.has(i)}
            {#each c.groups ?? [] as g, gi (g.cp_code)}
              {@const sp = splitFor(i)}
              {@const spTotal = sp.reduce((s, x) => s + (x > 0 ? x : 0), 0)}
              <tr class="subrow">
                <td>
                  <span class="l-bg">↳ {g.bg_name}</span><span class="l-en">↳ {g.en_name}</span>
                </td>
                <td>
                  {fmt0(spTotal > 0 ? (divisionSharePct(i) * Math.max(0, sp[gi])) / spTotal : 0)}%
                </td>
                <td>{g.weight_pct.toFixed(3).replace(".", $lang === "bg" ? "," : ".")}%</td>
                <td>{signedPct(rateFor(g, anchor))}</td>
                <td class="lnk">
                  <a
                    href={estatCatUrl(g)}
                    target="_blank"
                    rel="noopener"
                    aria-label={t(COPY.detailEstatK, $lang, {
                      d: $lang === "bg" ? g.bg_name : g.en_name,
                    })}
                    title={g.eurostat_label}
                  >
                    <span class="src-mark"></span>
                  </a>
                </td>
              </tr>
            {/each}
          {/if}
        {/each}
      </tbody>
    </table>
  </div>
  <!-- Exactly the upstreams that feed a number ON THIS PAGE, and
       nothing else. A dataset that sounds like it belongs — `ilc_di01`,
       `namq_10_lp_ulc`, `prc_hpi_q` — is not in a payload and puts no
       figure on the page, and naming one here is the same defect as
       omitting the three that carry the pay ladder, the област wage
       and the €/m². Citing a source we do not use costs exactly what
       failing to cite one we do costs: the claim is that every number
       traces somewhere real, and it is checked one line at a time.
       `test_the_sources_line_names_only_upstreams_this_page_uses`
       holds it. -->
  <div class="src">
    <span class="l-bg">източници:</span>
    <span class="l-en">sources:</span>
    <a
      href="https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table?lang=en"
      target="_blank"
      rel="noopener"
    >
      {t(COPY.srcEuPrices, $lang)}
    </a>
    ·
    <a
      href="https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_iw/default/table?lang=en"
      target="_blank"
      rel="noopener"
    >
      {t(COPY.srcEuBasket, $lang)}
    </a>
    ·
    <a
      href="https://ec.europa.eu/eurostat/databrowser/view/earn_ses_monthly/default/table?lang=en"
      target="_blank"
      rel="noopener"
    >
      {t(COPY.srcEuPay, $lang)}
    </a>
    ·
    <a
      href="https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table?lang=en"
      target="_blank"
      rel="noopener"
    >
      {t(COPY.srcEuJobless, $lang)}
    </a>
    ·
    <a
      href={$lang === "bg"
        ? "https://www.nsi.bg/statistical-data/179/569"
        : "https://www.nsi.bg/en/statistical-data/179/569"}
      target="_blank"
      rel="noopener"
    >
      {COPY.srcNsiWages[$lang] ?? COPY.srcNsiWages.en}
    </a>
    ·
    <a href="https://www.imot.bg/sredni-ceni" target="_blank" rel="noopener">
      <span class="l-bg">имот.bg</span><span class="l-en">imot.bg</span>
    </a>
    ·
    <a
      href="https://data.ecb.europa.eu/data/datasets/MIR/MIR.M.BG.B.A2C.A.R.A.2250.EUR.N"
      target="_blank"
      rel="noopener"
    >
      {COPY.srcEcbMir[$lang] ?? COPY.srcEcbMir.en}
    </a>
    {#if limitsUrl}
      ·
      <a href={httpUrl(bnbRelease(limitsUrl, $lang))} target="_blank" rel="noopener">
        {COPY.srcBnb[$lang] ?? COPY.srcBnb.en}
      </a>
    {/if}
  </div>
</details>

<style>
  .src {
    margin: 0 14px 12px;
  }
  .how table tr.subrow td {
    color: var(--muted);
  }
  /* A block a thumb wide (`tokens.css`'s `td.lnk`), which the text links'
     underline would rule from edge to edge. */
  .how td.lnk a {
    border-bottom: 0;
  }
  /* Five columns do not fit a 360px phone in either language, and what says so
     is the fading edge every scroll box gets from `tokens.css`, plus the focus
     ring: the same affordance /how/ has for the same table. */
  .scroll {
    overflow-x: auto;
  }
  .scroll:focus-visible {
    outline: 2px solid var(--real);
    outline-offset: 2px;
  }
</style>
