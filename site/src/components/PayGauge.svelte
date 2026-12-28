<!--
  A share of the reader's pay on a bar, with our 30% line across it. One drawing
  for the rent and for a payment on a loan, since it is one line.
-->
<script>
  import { RENT_LINE_PCT } from "../lib/view/results.js";

  /** @type {{ share: number, within: boolean, line?: number }} */
  const { share, within, line = RENT_LINE_PCT } = $props();
</script>

<div class="gauge" aria-hidden="true">
  <div class="strain">
    <div class="fill" class:within style="width:{Math.min(100, share)}%"></div>
    <div class="limit" style="left:{line}%"></div>
  </div>
  <!-- Centred on the line, and only as far as the bar's left edge, so a long one
       starts there and stays in the card. -->
  <i
    class="limit-lab"
    style="margin-left:calc({line}% + 1px);transform:translateX(max(-50%, -{line}cqw - 1px))"
  >
    <span class="l-bg">граница {line}%</span>
    <span class="l-en">{line}% line</span>
  </i>
</div>

<style>
  .strain {
    position: relative;
    height: 8px;
    background: var(--track);
    border-radius: 2px;
    margin-top: 9px;
  }
  .strain .fill {
    position: absolute;
    left: 0;
    top: 0;
    height: 100%;
    border-radius: 2px;
    background: var(--erode);
    transition: width 0.25s;
  }
  .strain .fill.within {
    background: var(--real);
  }
  .strain .limit {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 2px;
    background: var(--ink);
  }
  .gauge {
    container-type: inline-size;
  }
  /* Under the bar, since over it it meets the text above, and in the flow, so at
     200% text it has room instead of being drawn over the bar. */
  .limit-lab {
    display: block;
    width: max-content;
    max-width: 100%;
    margin-top: 3px;
    font-style: normal;
    font-size: var(--fs-micro);
    color: var(--muted);
  }
</style>
