<script>
  import { gameStore } from '../stores/gameStore.js';
  import { getEraProgressPercent } from '../utils/gameFormatting.js';
  import { getMenu } from '../utils/menu.js';
  import { scenes } from '../scenes.js';
  import CampIcon from './CampIcon.svelte';

  let { onOpen } = $props();

  let scene = $derived(scenes[$gameStore.currentEra]);
  let eraData = $derived($gameStore.currentEraData);
  let progress = $derived(getEraProgressPercent(eraData?.advancementCost, $gameStore.resources));
</script>

<header class="topbar">
  <div class="flex items-center gap-3 min-w-0">
    <img src="/logo.png" alt="" class="w-9 h-9 rounded-lg border border-accent/50 shrink-0" />
    <div class="min-w-0">
      <h1 class="text-sm font-bold uppercase tracking-wide text-paper leading-tight">Artificial</h1>
      <p class="text-xs text-ink-muted leading-tight truncate">
        Era {$gameStore.eraNumber} of {$gameStore.eraCount}{#if !scene}{' · '}{eraData?.name}{/if}
      </p>
    </div>
  </div>

  <div class="flex-1 max-w-sm mx-4">
    <div class="progress-bar" role="progressbar" aria-label="Era progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress)}>
      <div class="progress-fill" style="width: {progress.toFixed(1)}%"></div>
    </div>
  </div>

  <nav aria-label="Menus">
    {#each getMenu($gameStore) as item (item.id)}
      <button class="menu-btn" onclick={() => onOpen(item.id)} aria-label={item.name ?? item.label}>
        <CampIcon name={item.id} />
        <span class="menu-label">{item.label}</span>
        {#if item.dot}<span class="menu-dot" role="img" aria-label="needs attention"></span>{/if}
      </button>
    {/each}
  </nav>
</header>
