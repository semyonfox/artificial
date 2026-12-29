<script>
  import { gameStore } from '../stores/gameStore.js';
  import { drawnIcons } from '../scenes.js';
  import { getResourceIcon } from '../utils/gameFormatting.js';
  import CampIcon from './CampIcon.svelte';

  let { name, fallback = '' } = $props();
</script>

{#if drawnIcons.has($gameStore.currentEra)}
  <CampIcon {name} />
{:else}
  <span class="emoji" aria-hidden="true">{name === 'population' ? '👥' : getResourceIcon(name, fallback)}</span>
{/if}
