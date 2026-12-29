<script>
  import { gameStore } from '../stores/gameStore.js';
  import CampIcon from './CampIcon.svelte';
  import { config } from '../../../js/core/config.js';
  import { isEraUnlocked } from '../../../js/core/data/eras.js';
  import {
    formatNumber,
    formatResourceName,
    getRelevantResources,
    getResourceIcon,
  } from '../utils/gameFormatting.js';

  function resourceIn(cost, key) { return Object.hasOwn(cost || {}, key); }

  let relevantResources = $derived(getRelevantResources($gameStore.currentEra, $gameStore.completedBranches));

  function balanceView(key, value) {
    return {
      key,
      value: Math.floor(value),
      icon: getResourceIcon(key, '?'),
      name: formatResourceName(key),
      capped: ($gameStore.resourceSoftCapMultipliers[key] ?? 1) < 1,
    };
  }

  let visibleResources = $derived(
    [...new Set([
      ...Object.keys($gameStore.resources).filter(key => key !== 'population'),
      ...$gameStore.advancementRequirements.map(req => req.resource),
      ...$gameStore.actions.flatMap(action => Object.keys(action.consumes || {})),
      ...$gameStore.workerViews.filter(worker => worker.count > 0).flatMap(worker => Object.keys(worker.consumes || {})),
    ])].map(key => [key, $gameStore.resources[key] || 0])
      .filter(([key, value]) => {
        if (key === 'population') return false;
        if (value <= 0) {
          const needed = $gameStore.workerViews.some(worker => worker.count > 0 && (resourceIn(worker.consumes, key) || resourceIn(worker.cost, key)))
            || $gameStore.advancementRequirements.some(req => req.resource === key)
            || $gameStore.actions.some(action => resourceIn(action.consumes, key));
          if (!needed) return false;
        }
        return relevantResources.has(key);
      })
      .map(([key, value]) => balanceView(key, value))
  );

  let visibleCurrencies = $derived(
    Object.entries(config.currenciesByEra)
      .filter(([era]) => isEraUnlocked($gameStore.currentEra, era, $gameStore.completedBranches))
      .map(([, { id }]) => balanceView(id, $gameStore.resources[id] ?? 0))
  );

  let population = $derived($gameStore.populationView);
</script>

<section aria-labelledby="stock-title">
  <h2 id="stock-title" class="section-label mb-2">Stockpile</h2>
  <div class="flex items-center justify-between gap-2 px-2 py-2 mb-2 rounded-lg bg-surface-2">
    <span class="flex items-center gap-2 text-sm text-ink-soft">
      {#if $gameStore.currentEra === 'paleolithic'}<CampIcon name="population" />{:else}<span aria-hidden="true">👥</span>{/if}
      Population
    </span>
    <span class="text-right leading-tight">
      <span class="block font-bold text-paper tabular-nums">{formatNumber(population.pop)}<span class="text-ink-muted font-normal"> / {formatNumber(population.cap)}</span></span>
      <span class="block text-xs text-ink-muted tabular-nums">{$gameStore.availablePopulation} free</span>
    </span>
  </div>

  {#if visibleCurrencies.length}
    <section aria-labelledby="currencies-title" class="mb-2 rounded-lg bg-surface-2">
      <h3 id="currencies-title" class="section-label px-2 pt-2">Currencies</h3>
      {@render balances(visibleCurrencies)}
    </section>
  {/if}

  {#if visibleResources.length}
    {@render balances(visibleResources)}
  {:else}
    <p class="text-sm text-ink-muted px-2">Nothing gathered yet.</p>
  {/if}
</section>

{#snippet balances(entries)}
  <ul class="divide-y divide-ink/5">
    {#each entries as res (res.key)}
      <li class="flex items-center justify-between gap-2 px-2 py-1.5">
        <span class="flex items-center gap-2 min-w-0 text-sm text-ink-soft">
          {#if $gameStore.currentEra === 'paleolithic'}
            <CampIcon name={res.key} />
          {:else}
            <span aria-hidden="true" class="w-5 text-center">{res.icon}</span>
          {/if}
          <span class="truncate">{res.name}</span>
          {#if res.capped}
            <span class="text-[0.65rem] px-1 rounded bg-warning/20 text-warning" title="Above the soft cap, production is reduced">cap</span>
          {/if}
        </span>
        <span class="font-semibold text-paper tabular-nums">{formatNumber(res.value)}</span>
      </li>
    {/each}
  </ul>
{/snippet}
