<script>
  import { gameStore } from '../stores/gameStore.js';
  import { scenes } from '../scenes.js';
  import { getResourceIcon } from '../utils/gameFormatting.js';
  import CampIcon from './CampIcon.svelte';

  let { name, fallback = '' } = $props();
</script>

{#if scenes[$gameStore.currentEra]}
  <CampIcon {name} />
{:else}
  <span class="emoji" aria-hidden="true">{name === 'population' ? '👥' : getResourceIcon(name, fallback)}</span>
{/if}
