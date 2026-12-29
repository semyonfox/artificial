<script>
  import { gameStore } from '../stores/gameStore.js';
  import { scenes } from '../scenes.js';
  import ActionButtons from './ActionButtons.svelte';
  import EventPanel from './EventPanel.svelte';

  let { picture = true } = $props();
  let scene = $derived(scenes[$gameStore.currentEra]);
</script>

{#if scene && !picture}
  <h2 id="era-title" class="scene-title">{$gameStore.currentEraData.name}</h2>
{:else if scene}
  <div class="valley">
    <img src={scene} width="900" height="354" alt="" />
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
