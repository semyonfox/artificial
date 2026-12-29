<script>
  import { gameStore } from '../stores/gameStore.js';
  import { formatNumber } from '../utils/gameFormatting.js';
  import { getGrowthHint } from '../utils/goal.js';
  import { getStock } from '../utils/stock.js';
  import ResourceIcon from './ResourceIcon.svelte';

  let stock = $derived(getStock($gameStore));
  let population = $derived($gameStore.populationView);
  let hint = $derived(getGrowthHint($gameStore));
</script>

<section aria-labelledby="stock-title">
  <h2 id="stock-title" class="section-label mb-2">Stockpile</h2>
  <div class="flex flex-wrap items-center justify-between gap-x-2 px-2 py-2 mb-2 rounded-lg bg-surface-2">
    <span class="flex items-center gap-2 text-sm text-ink-soft">
      <ResourceIcon name="population" />
      Population
    </span>
    <span class="ml-auto text-right leading-tight">
      <span class="block font-bold text-paper tabular-nums whitespace-nowrap">{formatNumber(population.pop)}<span class="text-ink-muted font-normal">{' / '}{formatNumber(population.cap)}</span></span>
      <span class="block text-xs text-ink-muted tabular-nums">{$gameStore.availablePopulation} free</span>
    </span>
    {#if hint}<p class="mt-1 w-full text-xs leading-relaxed text-warning">{hint}</p>{/if}
  </div>

  {#if stock.currencies.length}
    <section aria-labelledby="currencies-title" class="mb-2 rounded-lg bg-surface-2">
      <h3 id="currencies-title" class="section-label px-2 pt-2">Currencies</h3>
      {@render balances(stock.currencies)}
    </section>
  {/if}

  {#if stock.resources.length}
    {@render balances(stock.resources)}
  {:else}
    <p class="text-sm text-ink-muted px-2">Nothing gathered yet.</p>
  {/if}
</section>

{#snippet balances(entries)}
  <ul class="divide-y divide-ink/5">
    {#each entries as res (res.key)}
      <li class="flex items-center justify-between gap-2 px-2 py-1.5">
        <span class="flex items-center gap-2 min-w-0 text-sm text-ink-soft">
          <ResourceIcon name={res.key} fallback="?" />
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
