<!--
  Whether this device keeps the reader's figures, and the way to wipe them,
  side by side so "stopped writing" can never leave yesterday's on the disk.
  A page draws it under the pay box once there is a pay to keep: over an empty
  one it costs a phone 80px of the screen the answer opens on. Off is drawn as
  off (P7), and the delete control only while something is kept.
-->
<script>
  import { rememberInputs, setRememberInputs, forgetInputs } from "$lib/stores.js";
  import { COPY } from "$lib/content.js";

  /**
   * `onkeep` writes the pay on a page that has no write-through of its own.
   *
   * @type {{ ruled?: boolean, onkeep?: () => void }}
   */
  const { ruled = false, onkeep } = $props();

  let box;

  // The button goes with what it deleted, and the focus with it.
  function forget() {
    forgetInputs();
    box.focus();
  }

  function set(on) {
    setRememberInputs(on);
    if (on) onkeep?.();
  }
</script>

<div class="remember" class:ruled>
  <div class="row">
    <label class="tog">
      <input
        bind:this={box}
        type="checkbox"
        checked={$rememberInputs}
        onchange={(e) => set(e.currentTarget.checked)}
      />
      <span class="l-bg">{COPY.rememberToggle.bg}</span>
      <span class="l-en">{COPY.rememberToggle.en}</span>
    </label>
    {#if $rememberInputs}
      <button type="button" class="forget" onclick={forget}>
        <span class="l-bg">{COPY.rememberForget.bg}</span>
        <span class="l-en">{COPY.rememberForget.en}</span>
      </button>
    {/if}
  </div>
  <!-- What saying yes costs, for as long as it is a question. -->
  {#if !$rememberInputs}
    <p class="hint">
      <span class="l-bg">{COPY.rememberHint.bg}</span>
      <span class="l-en">{COPY.rememberHint.en}</span>
    </p>
  {/if}
</div>

<style>
  .remember {
    margin: 10px 0 0;
  }
  /* Ruled off from the basket above it: the thirteen rows describe spending
     and this describes the device. */
  .ruled {
    margin-top: 22px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 4px 12px;
    flex-wrap: wrap;
  }
  .tog {
    margin: 0;
    font-weight: 400;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: var(--fs-meta);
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
    font-size: var(--fs-small);
    line-height: 1.5;
    color: var(--muted);
    max-width: 62ch;
    margin: 2px 0 0;
  }
</style>
