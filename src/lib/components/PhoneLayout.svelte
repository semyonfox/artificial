<script>
  import { gameStore } from '../stores/gameStore.js';
  import { formatNumber, getEraProgressPercent } from '../utils/gameFormatting.js';
  import { getMenu } from '../utils/menu.js';
  import { getStock } from '../utils/stock.js';
  import CampIcon from './CampIcon.svelte';
  import Goal from './Goal.svelte';
  import Objective from './Objective.svelte';
  import ResourceIcon from './ResourceIcon.svelte';
  import ResourcePanel from './ResourcePanel.svelte';
  import Stage from './Stage.svelte';
  import UpgradeGrid from './UpgradeGrid.svelte';
  import WorkerPanel from './WorkerPanel.svelte';

  let { onOpen } = $props();
  let tab = $state('play');
  let menu = $derived(getMenu($gameStore));
  let stock = $derived(getStock($gameStore));
  let population = $derived($gameStore.populationView);
  let progress = $derived(getEraProgressPercent($gameStore.currentEraData?.advancementCost, $gameStore.resources));
  let affordable = $derived(
    $gameStore.upgradeViews.filter((upgrade) => upgrade.canBuy).length + $gameStore.workerViews.filter((worker) => worker.canHire).length,
  );
  let tabs = $derived([
    { id: 'play', icon: 'gather', label: 'Play', dot: Boolean($gameStore.events?.pending) },
    { id: 'store', icon: 'store', label: 'Store', count: affordable },
    { id: 'stock', icon: 'stock', label: 'Stock' },
    { id: 'more', icon: 'more', label: 'More', dot: menu.some((item) => item.dot) },
  ]);

  function show(id) {
    tab = id;
    window.scrollTo(0, 0);
  }
</script>

<div class="phone">
  <header>
    <h1 class="sr-only">Artificial, era {$gameStore.eraNumber} of {$gameStore.eraCount}</h1>
    <button class="stock-strip" aria-label="Open stockpile" onclick={() => show('stock')}>
      <span><ResourceIcon name="population" /> {formatNumber(population.pop)}/{formatNumber(population.cap)}</span>
      {#each [...stock.resources, ...stock.currencies] as entry (entry.key)}
        <span><ResourceIcon name={entry.key} fallback="?" /> {formatNumber(entry.value)}</span>
      {/each}
    </button>
    <div class="progress-bar" role="progressbar" aria-label="Era progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress)}>
      <div class="progress-fill" style="width: {progress.toFixed(1)}%"></div>
    </div>
  </header>

  <main>
    <section class="panel stage" aria-labelledby="era-title" hidden={tab !== 'play'}><Stage /></section>
    <section class="panel store" aria-label="Store" hidden={tab !== 'store'}>
      <UpgradeGrid />
      <WorkerPanel />
    </section>
    <section class="panel stock" aria-label="Stockpile and next era" hidden={tab !== 'stock'}>
      <ResourcePanel />
      <Objective onObjectives={() => onOpen('achievements', 'lateGame')} />
    </section>
    <section class="panel more" aria-label="More" hidden={tab !== 'more'}>
      {#each menu as item (item.id)}
        <button class="menu-btn" onclick={() => onOpen(item.id)}>
          <CampIcon name={item.id} />
          {item.name ?? item.label}
          {#if item.dot}<span class="menu-dot" role="img" aria-label="needs attention"></span>{/if}
        </button>
      {/each}
    </section>
  </main>

  <footer>
    <Goal />
    <nav aria-label="Game">
      {#each tabs as { id, icon, label, count, dot } (id)}
        <button aria-current={tab === id ? 'page' : undefined} onclick={() => show(id)}>
          <CampIcon name={icon} />
          {label}
          {#if count}<span class="count">{count}<span class="sr-only"> affordable</span></span>{/if}
          {#if dot}<span class="menu-dot" role="img" aria-label="needs attention"></span>{/if}
        </button>
      {/each}
    </nav>
  </footer>
</div>
