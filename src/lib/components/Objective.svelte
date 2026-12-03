<script>
  import { gameStore } from '../stores/gameStore.js';
  import { config } from '../../../js/core/config.js';
  import { isEraUnlocked } from '../../../js/core/resourceUtils.js';
  import { formatNumber, formatResourceName, getResourceIcon } from '../utils/gameFormatting.js';

  let { onObjectives } = $props();
  let canAdvance = $derived($gameStore.canAdvance);
  let nextEra = $derived($gameStore.nextEra);
  let requirements = $derived($gameStore.advancementRequirements);
  let showPostUniversal = $derived(
    isEraUnlocked($gameStore.currentEra, 'universal') ||
      $gameStore.prestige?.completedEras.includes('universal'),
  );

  // one hint at a time: the tutorial early on, then whatever is holding
  // population back
  let hint = $derived.by(() => {
    const upgrades = $gameStore.upgrades;
    if ($gameStore.currentEra === 'paleolithic') {
      if (!upgrades.stoneKnapping) return 'Forage for sticks and stones, then buy Stone Knapping to unlock hunting.';
      if (!upgrades.fireControl) return 'Hunt for meat and fur, then buy Fire Control to unlock cooking.';
    }
    const popReq = requirements.find((req) => req.resource === 'population');
    if (!popReq || popReq.complete) return null;
    const growth = config.balance?.populationGrowth || {};
    const { pop, cap, loadRatio, supportAvailable, supportResources } = $gameStore.populationView;
    if (pop >= cap) return 'Population is at this era’s cap.';
    if (loadRatio > (growth.workerLoadSoftCap || 0.65)) return 'Most people are working, so growth is slow. Hold off hiring.';
    if (supportAvailable < Math.max(1, pop * (growth.foodBufferPerCapita || 0.6))) {
      return `Growth is slow. Stock up on ${supportResources.map(formatResourceName).join(' or ')}.`;
    }
    return null;
  });

  function advance(target) {
    if (gameStore.advanceEra(target)) document.getElementById('objective-title')?.focus();
  }
</script>

{#snippet requirement(req, showCost = false)}
  <div class="flex items-center justify-between gap-2 text-xs">
    <span class="flex items-center gap-1.5 {req.complete ? 'text-success' : 'text-ink-soft'}">
      <span aria-hidden="true">{getResourceIcon(req.resource, '')}</span>{formatResourceName(req.resource)}
    </span>
    <span class="tabular-nums {req.complete ? 'text-success' : 'text-ink-muted'}">
      {#if req.complete && !showCost}
        <span aria-label="Complete">✓</span>
      {:else}
        {formatNumber(Math.min(req.current, req.required))} / {formatNumber(req.required)}
      {/if}
    </span>
  </div>
{/snippet}

<section aria-labelledby="objective-title">
  <h2 id="objective-title" tabindex="-1" class="section-label mb-2">
    {nextEra ? `Next: ${nextEra.name}` : 'Final era reached'}
  </h2>

  {#if requirements.length > 0}
    <ul class="space-y-2">
      {#each requirements as req (req.resource)}
        {@const pct = Math.min(100, (req.current / req.required) * 100)}
        <li>
          {@render requirement(req)}
          <div class="mini-bar mt-1" aria-hidden="true">
            <div class="mini-fill {req.complete ? 'bg-success' : 'bg-accent'}" style="width: {pct.toFixed(1)}%"></div>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  {#if hint}
    <p class="mt-3 text-xs leading-relaxed text-warning">{hint}</p>
  {/if}

  {#if nextEra}
    <button class="btn w-full mt-3 {canAdvance ? 'btn-primary advance-ready' : 'btn-secondary'}" disabled={!canAdvance} onclick={() => advance()}>
      {canAdvance ? `Advance to ${nextEra.name}` : 'Keep gathering'}
    </button>
  {/if}

  {#each $gameStore.eraBranches as branch (branch.id)}
    <section class="mt-4 rounded-lg border border-accent/30 bg-surface-2 p-3" aria-labelledby="branch-{branch.id}">
      <p class="text-xs text-ink-muted">Optional detour before {nextEra?.name}</p>
      <h3 id="branch-{branch.id}" class="mt-1 text-sm font-bold text-paper">{branch.name}</h3>
      <p class="mt-1 text-xs leading-relaxed text-ink-soft">{branch.description}</p>
      <ul class="mt-3 space-y-1.5">
        {#each branch.requirements as req (req.resource)}
          <li>{@render requirement(req, true)}</li>
        {/each}
      </ul>
      <button class="btn btn-secondary w-full mt-3" disabled={!branch.canEnter} onclick={() => advance(branch.id)}>
        Enter the {branch.name}
      </button>
    </section>
  {/each}
  {#if showPostUniversal}
    <button class="btn btn-ghost w-full mt-3" onclick={onObjectives}>
      Post-Universal objectives
    </button>
  {/if}
</section>
