<script>
  /**
   * The answer card: what the same life costs a month more, and which groups
   * make it. It stays in view beside the pay field and the basket on a wide
   * screen (`card.css`), so it holds what those two change and nothing else;
   * every other answer sits with the question it needs (`MoreAnswers.svelte`).
   */
  import { rankedSplit } from "../lib/view/results.js";
  import RankedContributions from "./RankedContributions.svelte";
  import ResultsSummary from "./ResultsSummary.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();
</script>

<div class="m-card m-results">
  <ResultsSummary {calc} />

  <RankedContributions
    ranked={calc.ranked}
    {rankedSplit}
    enteredTotal={calc.enteredTotal}
    householdNet={calc.householdNet}
    housing={calc.housingCost > 0}
    pi={calc.pi}
    estatCatUrl={calc.estatCatUrl}
  />
</div>
