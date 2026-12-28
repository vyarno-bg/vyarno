<!--
  What `SendFigure.svelte`'s button opens: `Send.svelte` with the card's words
  and its picture, the one `/kalendar/` draws for the same figure.
-->
<script>
  import FigureRun from "./FigureRun.svelte";
  import Send from "./Send.svelte";
  import { figureSent } from "./sheets/figure.js";

  const { card } = $props();
</script>

{#snippet art()}<FigureRun {card} sheet />{/snippet}

<Send line art={card.form && art} sent={(l) => figureSent(card, l)} />
