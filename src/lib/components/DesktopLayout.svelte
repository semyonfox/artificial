<script>
  import Goal from './Goal.svelte';
  import Objective from './Objective.svelte';
  import ResourcePanel from './ResourcePanel.svelte';
  import Stage from './Stage.svelte';
  import TopBar from './TopBar.svelte';
  import UpgradeGrid from './UpgradeGrid.svelte';
  import WorkerPanel from './WorkerPanel.svelte';

  let { onOpen } = $props();
</script>

<div class="desk">
  <TopBar {onOpen} />
  <main>
    <div class="play">
      <section class="panel stage" aria-labelledby="era-title"><Stage /></section>
      <div class="panel"><Goal /></div>
    </div>
    <aside class="panel stock" aria-label="Stockpile and next era">
      <ResourcePanel />
      <Objective onObjectives={() => onOpen('achievements', 'lateGame')} />
    </aside>
    <aside class="panel store" aria-label="Store">
      <UpgradeGrid />
      <WorkerPanel />
    </aside>
  </main>
</div>
