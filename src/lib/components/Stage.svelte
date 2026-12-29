<script>
  import { gameStore } from '../stores/gameStore.js';
  import ActionButtons from './ActionButtons.svelte';
  import EventPanel from './EventPanel.svelte';
</script>

{#if $gameStore.currentEra === 'paleolithic'}
  <div class="valley">
    <img src="/mammoth-valley.svg" width="900" height="354" alt="" />
    <h2 id="era-title">{$gameStore.currentEraData.name}</h2>
  </div>
{:else}
  <div class="era-heading">
    <h2 id="era-title">{$gameStore.currentEraData?.name}</h2>
    <p>{$gameStore.currentEraData?.description}</p>
  </div>
{/if}
<ActionButtons />
<EventPanel />
