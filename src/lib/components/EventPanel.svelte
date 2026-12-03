<script>
  import { tick } from 'svelte';
  import { gameStore } from '../stores/gameStore.js';
  import { formatNamedCost, formatResourceName, getMissingCost } from '../utils/gameFormatting.js';

  let events = $derived($gameStore.events);
  let effectsHeading = $state(null);

  async function choose(event, eventId, choiceId) {
    if (gameStore.chooseEvent(eventId, choiceId) && event.detail === 0) {
      await tick();
      effectsHeading?.focus();
    }
  }

  function formatTime(ms) {
    const seconds = Math.ceil(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const remainder = seconds % 60;
    return `${Math.floor(seconds / 60)}m${remainder ? ` ${remainder}s` : ''}`;
  }

  function formatModifier(multiplier, label) {
    const percent = Math.round((multiplier - 1) * 100);
    return `${percent > 0 ? '+' : ''}${percent}% ${label}`;
  }

  function formatModifiers(modifiers) {
    return Object.entries(modifiers)
      .map(([resource, multiplier]) => formatModifier(
        multiplier,
        resource === 'population' ? 'population growth' : formatResourceName(resource),
      ))
      .join(', ');
  }

  function formatEffects(choice) {
    const effects = [formatModifiers(choice.modifiers)];
    if (choice.routeMultiplier) {
      effects.push(formatModifier(choice.routeMultiplier, 'trade route payouts'));
    }
    return effects.filter(Boolean).join(', ');
  }
</script>

{#if events && (events.pending || events.active || events.boons.length || events.history.length)}
  <section class="mx-auto mt-6 max-w-xl space-y-4 border-t border-ink/15 pt-4" aria-label="Historical events">
    {#if events.pending}
      {@const pending = events.pending}
      <div class="space-y-3 rounded-card border border-accent/40 bg-surface-2 p-3 sm:p-4">
        <div>
          <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 class="text-lg font-bold text-paper">{pending.name}</h3>
            <span class="text-sm tabular-nums text-warning">{formatTime(pending.remainingMs)} to choose</span>
          </div>
          <p class="mt-1 text-sm text-ink-soft">{pending.description}</p>
        </div>

        <div class="grid gap-2 sm:grid-cols-2">
          {#each pending.choices as choice (choice.id)}
            <button type="button"
              class="min-w-0 space-y-1 rounded-button border border-ink/15 bg-surface-1 p-3 text-left enabled:hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-surface-2"
              disabled={!choice.canAfford}
              onclick={(event) => choose(event, pending.id, choice.id)}
            >
              <span class="block text-sm font-semibold text-paper">{choice.name}</span>
              <span class="block text-xs text-ink-muted">
                {formatNamedCost(choice.cost) || 'Free'}
                {#if choice.id === pending.defaultChoice} · Default{/if}
              </span>
              {#if !choice.canAfford}
                <span class="block text-xs text-warning">Need {getMissingCost(choice.cost, $gameStore.resources)}</span>
              {/if}
              <span class="block text-sm text-ink-soft">{formatEffects(choice)} for {formatTime(choice.durationMs)}</span>
              {#if choice.populationLoss}
                <span class="block text-xs text-ink-soft">Lose up to {Math.round(choice.populationLoss * 100)}% population</span>
              {/if}
              {#if choice.boon}
                <span class="block text-xs text-success">Afterwards {formatModifiers(choice.boon)} for this run</span>
              {/if}
            </button>
          {/each}
        </div>
      </div>
    {/if}

    {#if events.active || events.boons.length}
      <div class="space-y-2">
        <h3 class="text-sm font-semibold text-paper" tabindex="-1" bind:this={effectsHeading}>Active effects</h3>
        {#if events.active}
          {@const active = events.active}
          <div class="rounded-button bg-surface-2 p-3 text-sm text-ink-soft">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3">
              <strong class="text-paper">{active.name}</strong>
              <span class="tabular-nums text-ink-muted">{formatTime(active.remainingMs)} left</span>
            </div>
            <p class="mt-1">{formatEffects(active.choice)}</p>
            {#if active.choice.boon}
              <p class="mt-1 text-xs text-success">Afterwards {formatModifiers(active.choice.boon)} for this run</p>
            {/if}
          </div>
        {/if}
        {#each events.boons as boon (boon.eventId)}
          <p class="text-sm text-ink-soft">{boon.name} · {formatModifiers(boon.choice.boon)} for this run</p>
        {/each}
      </div>
    {/if}

    {#if events.history.length}
      <div class="space-y-2">
        <h3 class="text-sm font-semibold text-paper">Recent events</h3>
        <ol class="divide-y divide-ink/10 text-sm text-ink-soft">
          {#each events.history as outcome}
            <li class="py-2">
              <strong class="text-paper">{outcome.name}</strong>
              <span> · {outcome.choice.name}{outcome.automatic ? ' (automatic)' : ''}</span>
              {#if outcome.populationLost}
                <span class="block text-xs text-ink-muted">{outcome.populationLost} population lost</span>
              {/if}
            </li>
          {/each}
        </ol>
      </div>
    {/if}
  </section>
{/if}
