<!--
  Whether this device keeps the reader's figures, and the way to wipe them,
  side by side so "stopped writing" can never leave yesterday's on the disk.
  It closes the inputs card: above the salary field it cost a phone 120px
  before the page's one question. Off is drawn as off (P7), and the delete
  control is drawn only while something is kept, never as a dead button.
-->
<script>
  import { rememberInputs, setRememberInputs, forgetInputs } from "$lib/stores.js";
  import { COPY } from "$lib/content.js";
</script>

<div class="remember">
  <div class="row">
    <label class="tog">
      <input
        type="checkbox"
        checked={$rememberInputs}
        onchange={(e) => setRememberInputs(e.currentTarget.checked)}
      />
      <span class="l-bg">{COPY.rememberToggle.bg}</span>
      <span class="l-en">{COPY.rememberToggle.en}</span>
    </label>
    {#if $rememberInputs}
      <button type="button" class="forget" onclick={forgetInputs}>
        <span class="l-bg">{COPY.rememberForget.bg}</span>
        <span class="l-en">{COPY.rememberForget.en}</span>
      </button>
    {/if}
  </div>
  <p class="hint">
    <span class="l-bg">{COPY.rememberHint.bg}</span>
    <span class="l-en">{COPY.rememberHint.en}</span>
  </p>
</div>

<style>
  /* Ruled off from the basket above it: the thirteen rows describe spending
     and this describes the device. */
  .remember {
    margin: 22px 0 0;
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .tog {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-family: var(--mono);
    font-size: var(--fs-small);
    color: var(--ink-2);
    cursor: pointer;
    user-select: none;
  }
  .tog input {
    accent-color: var(--real);
    width: 15px;
    height: 15px;
    margin: 0;
    cursor: pointer;
  }
  .forget {
    font-family: var(--mono);
    font-size: var(--fs-small);
    color: var(--ink-2);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    padding: 5px 9px;
    cursor: pointer;
  }
  .forget:hover {
    border-color: var(--muted);
  }
  /* Under a thumb both grow their own box: the hint is 6px under the row, so a
     hit area drawn past the button would lie beneath it. */
  @media (pointer: coarse) {
    .tog,
    .forget {
      min-height: 44px;
    }
  }
  .hint {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    line-height: 1.5;
    color: var(--muted);
    max-width: 62ch;
    margin: 6px 0 0;
  }
</style>
