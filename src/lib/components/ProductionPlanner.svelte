<script>
  import { onMount } from 'svelte';
  import { gameStore } from '../stores/gameStore.js';
  import { formatEraName, formatNumber, formatResourceName } from '../utils/gameFormatting.js';
  import ResourceIcon from './ResourceIcon.svelte';

  let plan = $state(null);

  const rateFormat = new Intl.NumberFormat('en-GB', {
    notation: 'compact',
    maximumSignificantDigits: 3,
    signDisplay: 'exceptZero',
  });
  const resourceNames = (keys) => keys.map(formatResourceName).join(', ');

  function formatRate(rate) {
    if (rate === 0) return '0/s';
    if (Math.abs(rate) < 0.001) return rate > 0 ? '<+0.001/s' : '>−0.001/s';
    return `${rateFormat.format(rate).replace('-', '−')}/s`;
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return 'Stalled';
    if (seconds < 60) return `~${Math.ceil(seconds)}s`;
    if (seconds < 3600) return `~${Math.ceil(seconds / 60)} min`;
    if (seconds < 86400) return `~${Math.ceil(seconds / 3600)}h`;
    return `~${formatNumber(Math.ceil(seconds / 86400))}d`;
  }

  onMount(() => {
    const refresh = () => { plan = gameStore.getProductionPlan(); };
    refresh();
    const timer = setInterval(refresh, 1000);
    return () => clearInterval(timer);
  });
</script>

{#if plan}
  <div class="space-y-6">
    <section aria-labelledby="planner-advancement">
      <h3 id="planner-advancement" class="font-semibold text-paper">
        {plan.nextEra ? `Advance to ${formatEraName(plan.nextEra)}` : 'Final era reached'}
      </h3>
      {#if plan.nextEra && plan.bottlenecks.length === 0}
        <p class="mt-1 text-sm text-success">All resource requirements met.</p>
      {:else if plan.bottlenecks.length}
        <ul class="mt-2 divide-y divide-ink/10">
          {#each plan.bottlenecks as item (item.resource)}
            <li class="py-2">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-sm font-semibold text-paper">{formatResourceName(item.resource)}</p>
                  <p class="text-xs text-ink-muted tabular-nums">{formatNumber(Math.ceil(item.missing))} of {formatNumber(item.required)} still needed</p>
                </div>
                <span class="shrink-0 text-sm font-semibold tabular-nums" class:text-warning={!Number.isFinite(item.seconds)}>
                  {formatTime(item.seconds)}
                </span>
              </div>
              {#if item.suggestions.length}
                <ul class="mt-1 list-disc ps-4 space-y-0.5 text-xs text-ink-soft">
                  {#each item.suggestions as suggestion}
                    <li>{suggestion}</li>
                  {/each}
                </ul>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <section aria-labelledby="planner-workers">
      <h3 id="planner-workers" class="font-semibold text-paper">Workers</h3>
      <p class="mt-1 text-xs text-ink-muted">Limits include the next feeding. Workers can eat {resourceNames(plan.support)}.</p>
      <ul class="mt-2 divide-y divide-ink/10">
        {#each plan.workers as worker (worker.id)}
          <li class="py-2 text-sm">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3">
              <span class="font-semibold text-paper">{worker.name}<span class="ps-2 text-xs font-normal text-ink-muted tabular-nums">×{formatNumber(worker.count)}</span></span>
              {#if !worker.count}
                <span class="text-xs text-ink-muted">Not hired</span>
              {:else if worker.foodStatus === 'wellFed' && worker.limitingInputs.length === 0}
                <span class="text-xs text-success">Producing</span>
              {/if}
            </div>
            {#if worker.count && worker.limitingInputs.length}
              <p class="text-xs text-warning">Input-limited by {resourceNames(worker.limitingInputs)} · {formatNumber(worker.workersAbleToWork)} of {formatNumber(worker.count)} can work</p>
            {/if}
            {#if worker.count && worker.foodStatus !== 'wellFed'}
              <p class="text-xs text-warning">Food-limited · {worker.foodStatus === 'hungry' ? 'Hungry' : 'Starving'}</p>
            {/if}
          </li>
        {/each}
      </ul>
    </section>

    <section aria-labelledby="planner-rates">
      <h3 id="planner-rates" class="font-semibold text-paper">Net resource rates</h3>
      <p class="mt-1 text-xs text-ink-muted">Estimated automatic production minus upkeep and inputs, at current stocks.</p>
      <ul class="mt-2 divide-y divide-ink/10">
        {#each plan.resources as row (row.resource)}
          <li class="py-2">
            <div class="flex items-start justify-between gap-3 text-sm">
              <div class="min-w-0">
                <ResourceIcon name={row.resource} />
                <span class="font-semibold text-paper">{formatResourceName(row.resource)}</span>
              </div>
              <span class="shrink-0 font-semibold tabular-nums" class:text-success={row.rate > 0} class:text-warning={row.rate < 0}>
                {formatRate(row.rate)}
              </span>
            </div>
            {#if row.capMultiplier < 1}
              <p class="text-xs text-warning">Soft cap · −{Math.round(100 * (1 - row.capMultiplier))}% worker output</p>
            {/if}
            {#if row.producers.length}
              <p class="text-xs text-ink-muted">Produced by {row.producers.join(', ')}</p>
            {/if}
            {#if row.consumers.length}
              <p class="text-xs text-ink-muted">Used by {row.consumers.join(', ')}</p>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  </div>
{/if}
