<script>
  import { gameStore } from '../stores/gameStore.js';
  import { formatNumber, getEraProgressPercent } from '../utils/gameFormatting.js';
  import { scenes } from '../scenes.js';
  import { getMenu } from '../utils/menu.js';
  import { getStock } from '../utils/stock.js';
  import CampIcon from './CampIcon.svelte';
  import Objective from './Objective.svelte';
  import ResourceIcon from './ResourceIcon.svelte';
  import ResourcePanel from './ResourcePanel.svelte';
  import Stage from './Stage.svelte';
  import UpgradeGrid from './UpgradeGrid.svelte';
  import WorkerPanel from './WorkerPanel.svelte';

  let { onOpen } = $props();
  let tab = $state('play');
  let scene = $derived(scenes[$gameStore.currentEra]);
  let menu = $derived(getMenu($gameStore));
  let stock = $derived(getStock($gameStore));
  let population = $derived($gameStore.populationView);
  let progress = $derived(getEraProgressPercent($gameStore.currentEraData?.advancementCost, $gameStore.resources));
  let affordable = $derived(
    $gameStore.upgradeViews.filter((upgrade) => upgrade.canBuy).length + $gameStore.workerViews.filter((worker) => worker.canHire).length,
  );
  let advances = $derived(Number($gameStore.canAdvance) + $gameStore.eraBranches.filter((branch) => branch.canEnter).length);
  let tabs = $derived([
    { id: 'play', icon: 'gather', label: 'Play', dot: Boolean($gameStore.events?.pending) },
    { id: 'store', icon: 'store', label: 'Store', count: affordable, counted: 'affordable' },
    { id: 'stock', icon: 'stock', label: 'Stock', count: advances, counted: 'ready to advance' },
    { id: 'more', icon: 'more', label: 'More', dot: menu.some((item) => item.dot) },
  ]);

  function show(id) {
    tab = id;
    window.scrollTo(0, 0);
  }
</script>

<div class="phone">
  {#if scene}<img class="backdrop" src={scene} width="900" height="354" alt="" />{/if}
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
    <section class="panel stage" aria-labelledby="era-title" hidden={tab !== 'play'}><Stage picture={false} /></section>
    <section class="panel store" aria-label="Store" hidden={tab !== 'store'}>
      <UpgradeGrid />
      <WorkerPanel />
    </section>
    <section class="panel stock" aria-label="Next era and stockpile" hidden={tab !== 'stock'}>
      <Objective onObjectives={() => onOpen('achievements', 'lateGame')} />
      <ResourcePanel />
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
    <nav aria-label="Game">
      {#each tabs as { id, icon, label, count, counted, dot } (id)}
        <button aria-current={tab === id ? 'page' : undefined} onclick={() => show(id)}>
          <CampIcon name={icon} />
          {label}
          {#if count}<span class="count">{count}<span class="sr-only">{` ${counted}`}</span></span>{/if}
          {#if dot}<span class="menu-dot" role="img" aria-label="needs attention"></span>{/if}
        </button>
      {/each}
    </nav>
  </footer>
</div>
