<script>
  import { tick, untrack } from 'svelte';
  import { gameStore } from '../stores/gameStore.js';
  import { scenes } from '../scenes.js';
  import { formatCost, formatNamedCost, formatResourceName, getMissingCost } from '../utils/gameFormatting.js';

  let upgrades = $derived($gameStore.upgradeViews);
  let held = $state(false);
  let order = $state([]);
  let pending = $derived(
    upgrades.filter((upgrade) => !upgrade.isUnlocked).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
  );
  let affordable = $derived(pending.filter((upgrade) => upgrade.canBuy).length);
  let owned = $derived(upgrades.filter((upgrade) => upgrade.isUnlocked));
  let list = $state(null);

  $effect.pre(() => {
    const next = [...upgrades].sort((a, b) => b.canBuy - a.canBuy).map((upgrade) => upgrade.id);
    if (!held || next.some((id) => !untrack(() => order).includes(id))) order = next;
  });

  // the bought row disappears, so keep keyboard focus in the store
  async function buy(upgradeId) {
    if (!gameStore.buyUpgrade(upgradeId)) return;
    await tick();
    if (!list) held = false;
    (list?.querySelector('button:not(:disabled)') ?? document.getElementById('upgrades-title'))?.focus();
  }
</script>

<section aria-labelledby="upgrades-title">
  <h2 id="upgrades-title" tabindex="-1" class="section-label mb-2">
    Upgrades{#if affordable}<span class="count">{affordable}<span class="sr-only">{' affordable'}</span></span>{/if}
  </h2>

  {#if pending.length === 0}
    <p class="text-xs text-ink-muted px-1">All upgrades for this era bought.</p>
  {:else}
    <ul
      class="space-y-1.5"
      bind:this={list}
      onpointerenter={() => (held = true)}
      onpointerleave={() => (held = false)}
      onfocusin={() => (held = true)}
      onfocusout={() => (held = false)}
    >
      {#each pending as upgrade (upgrade.id)}
        <li>
          <button
            class="store-row"
            class:ready={upgrade.canBuy}
            disabled={!upgrade.canBuy}
            title={upgrade.description}
            onclick={() => buy(upgrade.id)}
          >
            <span class="min-w-0 flex-1">
              <span class="flex items-baseline justify-between gap-2">
                <span class="text-sm font-semibold text-paper">{upgrade.name}</span>
                <span class="text-xs tabular-nums whitespace-nowrap {upgrade.canBuy ? 'text-paper' : 'text-ink-muted'}">
                  {#if !upgrade.hasRequiredUpgrade}
                    after {formatResourceName(upgrade.requiresUpgrade)}
                  {:else if scenes[$gameStore.currentEra]}
                    {formatNamedCost(upgrade.adjustedCost).toLowerCase()}
                  {:else}
                    {formatCost(upgrade.adjustedCost)}
                  {/if}
                </span>
              </span>
              <span class="block text-xs text-ink-muted leading-snug">{upgrade.effect}</span>
              {#if upgrade.hasRequiredUpgrade && !upgrade.canAfford}
                <span class="block text-xs text-ink-soft tabular-nums">Needs {getMissingCost(upgrade.adjustedCost, $gameStore.resources).toLowerCase()}</span>
              {/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if owned.length > 0}
    <p class="mt-2 px-1 text-xs text-ink-muted leading-relaxed">
      <span class="text-success">✓</span> {owned.map((upgrade) => upgrade.name).join(' · ')}
    </p>
  {/if}
</section>
