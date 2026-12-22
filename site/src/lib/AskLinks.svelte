<!--
  Pages as the questions they answer, one line and one link each, with no figure
  to read first. The list beside the calculator's answer and the two under every
  other answer are this one.
-->
<script>
  import { t } from "./content.js";
  import { lang, langHref } from "./stores.js";
  import Icon from "./Icon.svelte";

  /** `tools`: entries of `nav.js#TOOLS`. */
  const { tools } = $props();
</script>

<ul>
  {#each tools as tool (tool.id)}
    <li>
      <a href={langHref(tool.href, $lang)}>
        <Icon name={tool.icon} size={20} />
        <span>{t(tool.asks, $lang)}</span>
      </a>
    </li>
  {/each}
</ul>

<style>
  /* As many columns as hold a whole question: one beside the basket and on a
     phone, two for two of them, three across the frame while the calculator is
     on its way. */
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    column-gap: 24px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    border-bottom: 1px solid var(--rule);
  }
  a {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 12px;
    min-height: 34px;
    padding: 3px 0;
    font-size: var(--fs-body);
    line-height: 1.3;
    color: var(--ink);
    text-decoration: none;
  }
  a :global(.icon) {
    flex: none;
    color: var(--real);
  }
  a:hover {
    color: var(--real-ink);
    text-decoration: underline;
    text-decoration-color: var(--real);
    text-underline-offset: 3px;
  }
  @media (pointer: coarse) {
    a {
      min-height: 44px;
    }
  }
</style>
