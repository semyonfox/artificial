<script>
  import { gameStore } from '../stores/gameStore.js';
  import ActionButtons from './ActionButtons.svelte';
  import EventPanel from './EventPanel.svelte';
  import Scene from './Scene.svelte';

  let { picture = true } = $props();
</script>

{#if picture}
  <div class="valley">
    <Scene />
    <h2 id="era-title">{$gameStore.currentEraData.name}</h2>
  </div>
{:else}
  <h2 id="era-title" class="scene-title">{$gameStore.currentEraData.name}</h2>
{/if}
<ActionButtons />
<EventPanel />
