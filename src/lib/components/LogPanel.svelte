<script>
  import { gameStore } from '../stores/gameStore.js';

  let hasEvents = $derived($gameStore.eventLog.length > 0);
  let hasDisasters = $derived($gameStore.disasterLog.length > 0);

  function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString();
  }
</script>

<div class="space-y-3">
  {#if !hasEvents && !hasDisasters}
    <p class="text-sm text-ink-muted">Nothing has happened yet.</p>
  {:else}
    <div class={`grid grid-cols-1 gap-4 ${hasEvents && hasDisasters ? 'md:grid-cols-2' : ''}`}>
      {#if hasEvents}
        {@render log('Events', $gameStore.eventLog, 'text-paper')}
      {/if}

      {#if hasDisasters}
        {@render log('Disasters', $gameStore.disasterLog, 'text-danger')}
      {/if}
    </div>
  {/if}
</div>

{#snippet log(title, entries, nameClass)}
  <div>
    <h3 class="section-label mb-2">{title}</h3>
    <div class="max-h-48 overflow-y-auto rounded-lg bg-surface-2 border border-ink/10 p-3 space-y-3">
      {#each entries as entry (entry.id)}
        <div class="pb-2 border-b border-ink/10 last:border-0 last:pb-0">
          <h4 class="text-sm font-semibold {nameClass}">{entry.name}</h4>
          <p class="text-xs text-ink-muted mt-0.5">{entry.description}</p>
          <span class="text-xs text-ink-muted">{formatTime(entry.timestamp)}</span>
        </div>
      {/each}
    </div>
  </div>
{/snippet}
