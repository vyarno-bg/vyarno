<!--
  The mark, as `favicon.svg` draws it and every picture of ours is drawn from.
  One unbroken rule at its foot, solid because the Facebook profile picture is
  solid and that copy is not ours to re-render.
-->
<script>
  const { size = 22 } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true">
  <rect x="2" y="6" width="4" height="14" rx="1" fill="var(--muted)" />
  <rect x="16" y="2" width="4" height="18" rx="1" fill="var(--real)" />
  <path d="M6 19.25 L16 19.25" stroke="var(--real)" stroke-width="1.5" fill="none" />
</svg>

<style>
  svg {
    flex: none;
  }
</style>
