<script>
  import { gameStore } from '../stores/gameStore.js';
  import CampIcon from './CampIcon.svelte';
  import { formatNamedCost, getMissingCost } from '../utils/gameFormatting.js';

  let actions = $derived($gameStore.actions);
  let resultMessage = $state('');
  // bumps every result so identical messages are still announced
  let resultNumber = $state(0);

  function performAction(action) {
    if (!action.canAfford || action.isOnCooldown) return;
    const result = gameStore.performAction(action.id);
    if (!result) return;
    resultNumber++;
    if (result.failed) {
      resultMessage = `${action.name}: nothing gained.`;
      return;
    }
    resultMessage = Object.entries(result)
      .map(([key, amount]) => `+${named({ [key]: amount })}`)
      .join(', ');
  }

  const named = (goods) => formatNamedCost(goods).toLowerCase();

  function terms({ consumes, bonuses }) {
    const unbroken = (goods) => named(goods).replace(/(\d) /g, '$1\u00a0');
    const chances = bonuses.map(
      ({ probability, goods }, index) => `${Math.round(probability * 100)}% ${index ? 'of' : 'chance of'} ${unbroken(goods)}`,
    );
    return [consumes && `for ${unbroken(consumes)}`, ...chances].filter(Boolean).join(', ');
  }

  // timing is fixed when the overlay mounts. snapshots arrive many times a
  // second and rewriting the duration mid-animation makes the sweep jump
  function sweep(node, { remaining, total }) {
    node.style.setProperty('--cooldown-duration', `${remaining}ms`);
    node.style.setProperty('--cooldown-progress', `${remaining / total}`);
  }

  function handleKeydown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (!/^[1-9]$/.test(event.key)) return;
    if (event.target.closest?.('input, textarea, select, dialog, [contenteditable="true"]')) return;
    const action = actions[Number(event.key) - 1];
    if (action) {
      event.preventDefault();
      performAction(action);
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<section aria-labelledby="actions-title">
  <h2 id="actions-title" class="sr-only">Actions</h2>
  <div class="action-grid">
    {#each actions as action, index (action.id)}
      {@const blocked = !action.canAfford}
      <button
        class="action-tile"
        class:blocked
        class:cooling={action.isOnCooldown}
        aria-disabled={action.isOnCooldown || blocked}
        aria-keyshortcuts={`${index + 1}`}
        aria-describedby={`action-state-${action.id}`}
        onclick={() => performAction(action)}
      >
        {#if action.isOnCooldown}
          <span
            class="cooldown-sweep"
            aria-hidden="true"
            use:sweep={{ remaining: action.cooldownRemaining, total: action.cooldownMs }}
          ></span>
        {/if}
        <span class="action-key" aria-hidden="true">{index + 1}</span>
        <span class="action-icon" aria-hidden="true">
          <CampIcon name={`${$gameStore.currentEra}-${action.id}`} />
        </span>
        <span class="action-name">{action.name}</span>
        <span id={`action-state-${action.id}`} class="action-yield" class:text-warning={blocked}>
          {#if blocked}
            Needs {getMissingCost(action.consumes, $gameStore.resources)}
          {:else}
            <span class="action-gain">+{named(action.produces)}</span>
            {terms(action)}
          {/if}
        </span>
      </button>
    {/each}
  </div>
  <p role="status" aria-live="polite" class="haul">
    {#if resultNumber > 0}
      <span class="sr-only">Result {resultNumber}: </span>
      Last haul {resultMessage}
    {:else}
      Gather by hand or hire workers to gather for you.
    {/if}
  </p>
</section>
