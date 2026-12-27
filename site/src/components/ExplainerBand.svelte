<!--
  The explainer at the foot of the page: what an index is, where the numbers
  come from, what happens to what the visitor typed, and — in the closed block
  at the end — every formula the calculator uses, published once.

  It is almost entirely prose. The props are the figures the formulas
  quote back, so the algebra shown matches the numbers above it.
-->
<script>
  import { lang, langHref } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { SUPPORT_COPY } from "$lib/support.js";
  import { integer, periodLong } from "$lib/format.js";
  import { monthsSplit as monthsAreSplit } from "$lib/view/results.js";
  import { anchorKind } from "$lib/view/basket.js";

  const {
    /** "y1" for the rolling 12 months, or a year — the formula names it. */
    anchor = "y1",
    /** Deposit share, quoted inside the annuity formula. */
    downPayPct = 0,
    /** Which index the savings figure was eroded by; the prose branches on it. */
    cashEroded = { basis: "all_items" },
    /** The month the strip's all-items headline describes, as "YYYY-MM". */
    headlineMonth = "",
    /** The month the per-group figures describe. Equal to the above, except
     *  during Eurostat's flash — see COPY.explainSplitMonth. */
    basketMonth = "",
  } = $props();

  const fmt0 = (x) => integer(x, $lang);
  // `/how/` §инфлацията branches the same claim over the same two months, and a
  // comparison written out in each place is one that goes stale in one of them.
  // `view/results.js#monthsSplit` carries why the fallback is the reassuring sentence.
  const monthsSplit = $derived(monthsAreSplit({ headlineMonth, basketMonth }));

  // Whether the formula block has the figures it quotes.
  //
  // `savingsSince2020` returns `basis: "none"` only when NEITHER the headline
  // payload nor the divisions are in hand, and that is the one state in which
  // the block would misdescribe the page: the `{:else}` branch below says the
  // rise since 2020 is the 13 groups summed at their official weights, which
  // is the fallback method rather than the one the reader's page used. With
  // either payload loaded the branch follows what was actually computed.
  //
  // The gate is the FIGURES, never which build is rendering. A build-time flag
  // answers a different question and misses the state that matters: the
  // reader's own first paint, before the fetch resolves, where this block
  // would describe a method their page has not used. The build has the
  // payloads (scripts/prerender.mjs), so it is not the case worth guarding.
  const quotesRealFigures = $derived(cashEroded.basis !== "none");
</script>

<!-- НСИ's own table of one of the two, a year's change for every month: we
     publish the second only, so theirs is where a reader sees which is higher. -->
{#snippet nsiTable(path, name)}<a href="https://www.nsi.bg/{path}" target="_blank" rel="noopener">
    {name}
  </a>{/snippet}

<!-- An `aside`, which is a landmark with no name to keep: the band comes after
     `main`, and a bare `section` there is outside every landmark, so a reader
     moving by region steps from the calculator straight to the footer. -->
<aside class="explain-band">
  <div class="wrap">
    <details class="how explain">
      <summary>
        <span>
          <span class="l-bg">{COPY.explainK.bg}</span>
          <span class="l-en">{COPY.explainK.en}</span>
        </span>
        <span class="plus">+</span>
      </summary>

      <p class="ex-lead">
        <span class="l-bg">{COPY.explainLead.bg}</span>
        <span class="l-en">{COPY.explainLead.en}</span>
      </p>

      <div class="ex-body">
        <h3>
          <span class="l-bg">Какво е Евростат?</span><span class="l-en">What is Eurostat?</span>
        </h3>
        <p>
          <span class="l-bg">
            Евростат е официалната статистическа служба на Европейския съюз. Цените в България
            (хляб, ток, наеми, гориво, лекарства) ги събира всеки месец НСИ, българската статистика,
            и НСИ сглобява от тях българския индекс. Единните европейски правила и проверката дали
            са спазени са на Евростат, който публикува резултата безплатно за всички. До всяко число
            има връзка (иконата <span class="src-mark"></span>) към точната таблица на източника му.
          </span>
          <span class="l-en">
            Eurostat is the official statistics office of the European Union. The prices in Bulgaria
            (bread, electricity, rent, fuel, medicine) are collected every month by NSI, the
            Bulgarian statistics office, which builds Bulgaria's index from them. The one common
            European method, and the check that it was followed, are Eurostat's, and Eurostat
            publishes the result free for everyone. The link beside every figure (the
            <span class="src-mark"></span> icon) opens the exact table at its source.
          </span>
        </p>

        <!-- The one route from the calculator to `/how/`, and it belongs in
             this paragraph rather than in the header or the footer: a reader
             who has opened «Как работи това?» is already asking where the
             numbers come from, and that page is the long answer with all of
             them on it. One place, because a second link to the same page from
             a page this size is navigation noise rather than a route. -->
        <p class="onward">
          <a class="l-bg" href="/how/">{COPY.howMoreK.bg} →</a>
          <a class="l-en" href={langHref("/how/", "en")}>{COPY.howMoreK.en} →</a>
        </p>

        <!-- Round numbers and no group named: a pair near a published index is
             read as that index, and the next month's makes it a wrong one. -->
        <h3>
          <span class="l-bg">Какво е „индекс“?</span><span class="l-en">What is an “index”?</span>
        </h3>
        <p>
          <span class="l-bg">
            Индексът е число, с което Евростат следи цените. Пример с измислени числа: ако е бил
            100, а сега е 120, цените са се вдигнали с <b>20%</b> (120 ÷ 100 = 1,2). Точно това
            сравнение правим за периода, който избереш. Връзката
            <span class="src-mark"></span> до реда отваря истинските числа в Евростат.
          </span>
          <span class="l-en">
            An index is a number Eurostat uses to follow prices. An invented example: if it was 100
            and is 120 now, prices have gone up by <b>20%</b> (120 ÷ 100 = 1.2). That is the
            comparison we make for the period you pick. The link
            <span class="src-mark"></span> beside a row opens the real numbers at Eurostat.
          </span>
        </p>

        <!-- `ResultsSummary` opens this band and scrolls to the id. -->
        <h3 id="official-figure">
          <span class="l-bg">Защо твоето число е различно от официалната инфлация?</span><span
            class="l-en"
          >
            Why is your number different from the official inflation?
          </span>
        </h3>
        <p>
          <span class="l-bg">
            Официалната инфлация показва с колко са поскъпнали средно нещата, за които хората в
            България дават парите си. Твоето число е по твоите разходи. Ако повече от парите ти
            отиват за неща, които поскъпват бързо, то е по-високо, и обратното. {monthsSplit
              ? t(COPY.explainSplitMonth, "bg", {
                  headline: periodLong(headlineMonth, "bg"),
                  basket: periodLong(basketMonth, "bg"),
                })
              : ""}
          </span>
          <span class="l-en">
            Official inflation is how much, on average, the things people in Bulgaria spend their
            money on have gone up. Your number goes by what you spend. If more of your money goes on
            things that rise fast, it is higher, and the other way round.
            {monthsSplit
              ? t(COPY.explainSplitMonth, "en", {
                  headline: periodLong(headlineMonth, "en"),
                  basket: periodLong(basketMonth, "en"),
                })
              : ""}
          </span>
        </p>

        <!-- What parts the two indices is НСИ's own sentence in every monthly
             release: one basket, the same prices, different weights. -->
        <h3>
          <span class="l-bg">Защо по новините чуваш друго число?</span><span class="l-en">
            Why does the news quote a different number?
          </span>
        </h3>
        <p>
          <span class="l-bg">
            НСИ обявява две инфлации с едни и същи стоки и цени. По новините обикновено чуваш
            първата ({@render nsiTable("statistical-data/117/382", "ИПЦ")}). Тя брои само разходите
            на българските домакинства. Тук е втората, <b>хармонизираната</b>
            ({@render nsiTable("statistical-data/116/376", "ХИПЦ")}). Тя брои и разходите на
            чужденците у нас и се смята еднакво в целия Европейски съюз.
          </span>
          <span class="l-en">
            Bulgaria's statistics office, NSI, announces two inflation rates from the same goods and
            prices. The news usually quotes the first ({@render nsiTable(
              "en/statistical-data/117/382",
              "CPI"
            )}). It counts only what Bulgarian households spend. This page uses the second, the
            <b>harmonised</b>
            one ({@render nsiTable("en/statistical-data/116/376", "HICP")}). It counts foreigners'
            spending here too and is worked out the same way across the European Union.
          </span>
        </p>

        <h3><span class="l-bg">А моите данни?</span><span class="l-en">And your data?</span></h3>
        <p>
          <span class="l-bg">
            Заплатата и разходите ти остават <b>само</b> на това устройство. Сметката се прави изцяло
            в браузъра ти. Ние не виждаме и не пазим нищо лично.
          </span>
          <span class="l-en">
            Your salary and spending stay <b>only</b> on this device. The whole sum is done in your browser.
            We never see or keep anything personal.
          </span>
        </p>

        <!-- The second of the two surfaces `support.js` rule 1 allows, and it
             sits here rather than anywhere nearer the figures because of what
             it is: an answer to a question, next to the other answer of that
             kind. «А моите данни?» above it is the same shape — a reader who
             has just been told what their groceries cost wants to know what it
             cost them to be told, and who benefited from the sentence.

             It states a fact and offers a link. It does not appeal, it names
             no sum, and nothing about it changes between a first visit and a
             hundredth. If this becomes a call to action, or acquires a second
             copy anywhere on the page, the rule it is permitted by has been
             broken by the code it permits. -->
        <h3>
          <span class="l-bg">{SUPPORT_COPY.explainK.bg}</span><span class="l-en">
            {SUPPORT_COPY.explainK.en}
          </span>
        </h3>
        <p>
          <span class="l-bg">
            {SUPPORT_COPY.explainBody.bg}
            <a class="act" href="/support/">{SUPPORT_COPY.moreK.bg} →</a>
          </span>
          <span class="l-en">
            {SUPPORT_COPY.explainBody.en}
            <a class="act" href={langHref("/support/", "en")}>{SUPPORT_COPY.moreK.en} →</a>
          </span>
        </p>

        <!-- Every formula behind the figures, once, closed, at the end: an
             unpublished one is a figure nobody else can re-derive. Each follows
             a sentence that reads it out loud, and both languages branch on
             `anchor`, so the block names the method this reader's page used. -->
        {#if quotesRealFigures}
          <details class="fx">
            <summary class="disclose">
              <span class="dc-caret" aria-hidden="true">›</span>
              <span class="l-bg">{COPY.explainMath.bg}</span>
              <span class="l-en">{COPY.explainMath.en}</span>
            </summary>
            <span class="l-bg">
              <b>Твоята инфлация.</b> Всяка от 13-те групи си има свое официално поскъпване. По него
              намираме колко е струвало преди всичко, което купуваш сега, и сравняваме двете сметки.
              <code>π = Σ w<sub>i</sub> ÷ Σ (w<sub>i</sub> ÷ (1 + r<sub>i</sub>)) − 1</code>. Тук w<sub>
                i
              </sub>
              е колко даваш за група i, а r<sub>i</sub> е официалното поскъпване на групата:
              {#if anchor === "y1"}
                годишният темп (Евростат, prc_hicp_minr, RCH_A).
              {:else}
                r<sub>i</sub> = I<sub>i</sub>(сега) ÷ I<sub>i</sub>({anchor}) − 1, където I<sub>
                  i
                </sub>
                е ценовият индекс на групата така, както го публикува Евростат (prc_hicp_minr). Базата
                на индекса се съкращава при делението, затова не я пипаме.
                {#if anchorKind(anchor) === "euro"}
                  При „от еврото насам“ I<sub>i</sub>({anchor}) е индексът за декември {anchor} г., последния
                  месец преди еврото. Сметката показва с колко са се променили цените оттогава. Индексът
                  не показва каква част от промяната е заради еврото.
                {/if}
              {/if}
              <br /><b>Средното за България.</b> Докато не промениш разходите, показваме общото
              число на Евростат за всички групи (prc_hicp_minr, TOTAL), както е публикувано.
              <br /><b>Заплатата спрямо цените.</b> От увеличението не вадим поскъпването, а делим
              на него, защото и новите пари се харчат по новите цени.
              <code>реално = (1 + увеличение) ÷ (1 + π) − 1</code>
              <br /><b>Спестяванията.</b> Сумата, пазена от края на 2020 г., делим на поскъпването
              оттогава и излиза на колко пари от тогава се равнява днес.
              <code>равнява се на = сума ÷ (1 + поскъпване от 2020)</code>, където поскъпването е {#if cashEroded.basis === "all_items"}<code>
                  I(сега) ÷ I(2020) − 1
                </code> по общия индекс на Евростат (prc_hicp_minr, TOTAL), както е публикуван{:else}сборът
                на 13-те групи с официалните им тегла{/if}
              <br /><b>Жилището.</b> Цената му е квадратурата по цената на квадратен метър, а
              „години“ е тази цена, разделена на цялата ти годишна заплата.
              <code>цена = €/м² × квадратура</code> ·
              <code>години = цена ÷ (12 × заплата)</code>. Вноската е една и съща всеки месец до
              края на срока, обичайният банков анюитет.
              <code>P = L × m ÷ (1 − (1 + m)<sup>−n</sup>)</code>, където L = {fmt0(
                100 - downPayPct
              )}% от цената ({fmt0(downPayPct)}% свои пари), n = срокът × 12 и
              <code>m = (1 + i)<sup>1/12</sup> − 1</code>, където i е публикуваната годишна лихва,
              така че m е месечната лихва, която за 12 месеца се натрупва до i. Напишеш ли своя
              лихва, m е една дванадесета от нея, както смята банката.
            </span>
            <span class="l-en">
              <b>Your inflation.</b> Each of the 13 groups has its own official price rise. We use
              it to find what everything you buy now used to cost, and compare the two bills.
              <code>π = Σ w<sub>i</sub> ÷ Σ (w<sub>i</sub> ÷ (1 + r<sub>i</sub>)) − 1</code>. Here w<sub>
                i
              </sub>
              is what you spend on group i and r<sub>i</sub>
              is the group's official price rise:
              {#if anchor === "y1"}
                the annual rate (Eurostat, prc_hicp_minr, RCH_A).
              {:else}
                <code>r<sub>i</sub> = I<sub>i</sub>(now) ÷ I<sub>i</sub>({anchor}) − 1</code>, where
                I<sub>i</sub> is the group's price index exactly as Eurostat publishes it
                (prc_hicp_minr). The index base cancels in the division, so we leave it alone.
                {#if anchorKind(anchor) === "euro"}
                  For “since the euro”, I<sub>i</sub>({anchor}) is the index for December {anchor},
                  the last month before the euro. The sum shows how much prices have changed since
                  then. The index does not show how much of that change is because of the euro.
                {/if}
              {/if}
              <br /><b>The average for Bulgaria.</b> Until you change the spending, the figure is
              Eurostat's own for all the groups together (prc_hicp_minr, TOTAL), as published.
              <br /><b>Pay against prices.</b> We do not subtract the rise in prices from the raise,
              we divide by it, because the new money is spent at the new prices too.
              <code>real = (1 + raise) ÷ (1 + π) − 1</code>
              <br /><b>Your savings.</b> Money kept since the end of 2020 is divided by the rise
              since then, which gives the sum it equals in the money of that time.
              <code>equals = amount ÷ (1 + the rise since 2020)</code>, where the rise is {#if cashEroded.basis === "all_items"}<code>
                  I(now) ÷ I(2020) − 1
                </code> on Eurostat's all-items index (prc_hicp_minr, TOTAL) as published{:else}the
                13 groups summed at their official weights{/if}
              <br /><b>A home.</b> The price is the size times the price per square metre, and
              “years” is that price divided by a whole year of your pay.
              <code>price = €/m² × size</code> ·
              <code>years = price ÷ (12 × pay)</code>. The payment is the same every month to the
              end of the term, the ordinary bank annuity.
              <code>P = L × m ÷ (1 − (1 + m)<sup>−n</sup>)</code>, where L = {fmt0(
                100 - downPayPct
              )}% of the price ({fmt0(downPayPct)}% down), n = term × 12 and
              <code>m = (1 + i)<sup>1/12</sup> − 1</code>, where i is the published annual rate, so
              m is the monthly rate that compounds over 12 months to i. Type a rate of your own and
              m is a twelfth of it, as the bank works it.
            </span>
          </details>
        {/if}
      </div>
    </details>
  </div>
</aside>

<style>
  /* "How does this work / what is Eurostat" explainer */
  .explain-band {
    border-top: 1px solid var(--line-2);
    background: var(--paper);
    padding: 22px 0 6px;
  }
  .how.explain {
    margin-top: 0;
  }
  .how.explain summary {
    font-size: var(--fs-body);
    color: var(--ink);
  }
  .ex-lead {
    margin: 0 14px 4px;
    padding-top: 4px;
    font-size: var(--fs-body);
    line-height: 1.6;
    color: var(--ink-2);
  }
  .ex-body {
    padding: 4px 14px 14px;
  }
  .ex-body h3 {
    margin: 16px 0 4px;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink);
  }
  .ex-body h3:first-child {
    margin-top: 6px;
  }
  .ex-body p {
    margin: 0;
    font-size: var(--fs-meta);
    line-height: 1.62;
    color: var(--ink-2);
  }
  /* An underline and the link colour, at the size of the prose it ends. No
     fill, no padding box, no arrow button — the same specification the
     footer's donate link keeps, for the same reason (support.js rule 1). */
  /* The route to `/how/`, drawn exactly like the support link beside it: an
     underline and the link colour at the size of the prose it ends. No fill
     and no padding box — a button here would read as a call to action inside
     a paragraph that is answering a question. */
  .ex-body .onward {
    margin-top: 8px;
    font-size: var(--fs-small);
  }
</style>
