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
        <div>
          <h3 class="section-label mb-2">Events</h3>
          <div class="max-h-48 overflow-y-auto rounded-lg bg-surface-2 border border-ink/10 p-3 space-y-3">
            {#each $gameStore.eventLog as event (event.id)}
              <div class="pb-2 border-b border-ink/10 last:border-0 last:pb-0">
                <h4 class="text-sm font-semibold text-paper">{event.name}</h4>
                <p class="text-xs text-ink-muted mt-0.5">{event.description}</p>
                <span class="text-xs text-ink-muted">{formatTime(event.timestamp)}</span>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      {#if hasDisasters}
        <div>
          <h3 class="section-label mb-2">Disasters</h3>
          <div class="max-h-48 overflow-y-auto rounded-lg bg-surface-2 border border-ink/10 p-3 space-y-3">
            {#each $gameStore.disasterLog as disaster (disaster.id)}
              <div class="pb-2 border-b border-ink/10 last:border-0 last:pb-0">
                <h4 class="text-sm font-semibold text-danger">{disaster.name}</h4>
                <p class="text-xs text-ink-muted mt-0.5">{disaster.description}</p>
                <span class="text-xs text-ink-muted">{formatTime(disaster.timestamp)}</span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>
