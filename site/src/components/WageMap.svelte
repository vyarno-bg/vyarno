<script>
  /**
   * НСИ's average gross wage in each област, on the map.
   *
   * The fill is honest here in a way it cannot be for a price: the figure is the
   * whole област's. A tap goes to the town's row on `/market/`, which divides a
   * home's price there by this same pay, so the hint says that is what opens.
   * The table under it is the same twenty-eight figures as text and carries
   * НСИ's link, so nothing is sourced twice.
   */
  import BulgariaMap from "../lib/BulgariaMap.svelte";
  import { t } from "../lib/content.js";
  import { euro, integer, periodMonths } from "../lib/format.js";
  import { lang } from "../lib/stores.js";
  import { wageMap } from "../lib/view/map.js";

  const { /** data.regionSalary (region_salary.json) */ regionSalary = null } = $props();

  const map = $derived(wageMap(regionSalary));
</script>

{#if map.most !== null}
  <div class="wages">
    <BulgariaMap
      rows={map.rows}
      cuts={map.cuts}
      cut={(x) => integer(x, $lang)}
      label={t(
        {
          bg: "Карта: средна брутна заплата във всяка област",
          en: "Map: average gross wage in each oblast",
        },
        $lang
      )}
      hint={t(
        {
          bg: "Натисни област и виж колко години заплата струва жилище там.",
          en: "Press an oblast to see how many years of pay a home there costs.",
        },
        $lang
      )}
      of={t({ bg: "€ на месец, брутно, {p}", en: "€ a month, gross, {p}" }, $lang, {
        p: periodMonths(map.refPeriod, $lang),
      })}
      say={(row) =>
        t({ bg: "{e} брутно на месец", en: "{e} gross a month" }, $lang, {
          e: euro(row.value, $lang),
        })}
      short={(row) => integer(row.value, $lang)}
      none={() => t({ bg: "в момента няма данни", en: "no figure at the moment" }, $lang)}
    />
  </div>
{/if}

<style>
  .wages {
    max-width: 46rem;
    margin: 0 0 24px;
  }
</style>
