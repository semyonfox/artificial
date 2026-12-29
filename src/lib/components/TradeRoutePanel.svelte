<script>
  import { gameStore } from '../stores/gameStore.js';
  import CampIcon from './CampIcon.svelte';
  import { formatNamedCost, formatEraName, formatResourceName, getPurchaseButtonClasses } from '../utils/gameFormatting.js';

  let availableRoutes = $derived($gameStore.availableRoutes);
  let activeRoutes = $derived($gameStore.tradeRoutes?.activeRoutes || []);
  let nextTradeRoute = $derived($gameStore.nextTradeRoute);
  let activeRouteViews = $derived(availableRoutes.filter((route) => activeRoutes.includes(route.id)));
  let hasContent = $derived(availableRoutes.length > 0 || activeRoutes.length > 0);
  let lockedLine = $derived(
    nextTradeRoute
      ? `unlock in ${nextTradeRoute.eraName}`
      : 'none available for your civilization choices',
  );

  function establishRoute(routeId) {
    gameStore.establishTradeRoute(routeId);
  }
</script>

<div class="space-y-3">
  {#if !hasContent}
    <p class="text-xs text-ink-muted py-2 leading-tight">
      Trade Routes: {lockedLine}
    </p>
  {:else}
    <div>
      <h2 class="panel-title">Trade Routes</h2>
      <p class="text-xs text-ink-muted mt-1 mb-3 leading-tight">Establish trade routes to boost resource production. Routes reset on prestige.</p>
    </div>

  {#if availableRoutes.length > 0}
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {#each availableRoutes as route (route.id)}
        {@const isActive = route.isActive}
        <div
          class="item-card flex flex-col"
          class:purchased={isActive}
          class:affordable={route.canUnlock && !isActive}
        >
          <div class="flex items-center gap-2 mb-1">
            <span class="text-lg">{route.icon || '🛤️'}</span>
            <h3 class="text-sm font-bold text-paper">{route.name || route.id}</h3>
          </div>
          <p class="text-xs text-ink-muted mb-2">{route.description}</p>

          <p class="text-xs text-ink-muted mb-2"><span class="font-semibold">Era:</span> {formatEraName(route.unlockEra)}</p>

          <div class="space-y-1 text-xs text-ink-muted mb-3 leading-tight">
            <p><span class="font-semibold">Cost:</span> {formatNamedCost(route.cost)}</p>
            <div>
              <span class="font-semibold">Bonuses:</span>
              {#each Object.entries(route.bonuses || {}) as [resource, mult]}
                <span class="inline-block bg-paper/10 rounded px-1 mr-1">
                  <CampIcon name={resource} /> {formatResourceName(resource)} ×{mult}
                </span>
              {/each}
            </div>
          </div>

          {#if route.historical}
            <p class="text-xs text-ink-muted italic mb-2 leading-relaxed">{route.historical}</p>
          {/if}

          {#if !isActive && !route.canUnlock && route.reason}
            <p class="text-xs text-warning leading-tight mb-2">{route.reason}</p>
          {/if}

          <div class="mt-auto">
            <button
              class="btn btn-sm w-full {getPurchaseButtonClasses(isActive, route.canUnlock)}"
              disabled={isActive || !route.canUnlock}
              onclick={() => establishRoute(route.id)}
            >
              {isActive ? '✓ Established' : `Establish ${route.name || route.id}`}
            </button>
          </div>
        </div>
      {/each}
    </div>

    {#if activeRoutes.length > 0}
      <div class="stat-box">
        <span class="section-label">Active Routes</span>
        <div class="flex flex-wrap gap-2 mt-1">
          {#each activeRouteViews as route (route.id)}
            <span class="inline-flex items-center gap-1 bg-success/20 text-success text-xs px-2 py-1 rounded">
              {route.icon || '🛤️'} {route.name || route.id}
            </span>
          {/each}
        </div>
      </div>
    {/if}
  {/if}
  {/if}
</div>
