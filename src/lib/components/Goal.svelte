<script module>
  let chosen = $state('');
</script>

<script>
  import { gameStore } from '../stores/gameStore.js';
  import { formatNumber, formatResourceName } from '../utils/gameFormatting.js';
  import { getGoals, suggestGoal } from '../utils/goal.js';
  import CampIcon from './CampIcon.svelte';
  import ResourceIcon from './ResourceIcon.svelte';

  let goals = $derived(getGoals($gameStore));
  let goal = $derived(goals.find(({ id }) => id === chosen) ?? suggestGoal(goals));
  let canAdvance = $derived($gameStore.canAdvance);

  $effect(() => {
    if (canAdvance) chosen = '';
  });

  // the next goal lands under the pointer, so a double click must not take it too
  function reach(event) {
    if (!goal.ready || event.detail > 1) return;
    if (goal.id === 'era' ? gameStore.advanceEra() : gameStore.buyUpgrade(goal.id)) chosen = '';
  }
</script>

<section class="goal" aria-labelledby="goal-title">
  {#if goal}
    <div class="goal-choice">
      <label id="goal-title" for="goal-picker"><CampIcon name="pin" /> What now?</label>
      <span class="goal-picker">
        <select id="goal-picker" value={goal.id} onchange={(event) => (chosen = event.currentTarget.value)}>
          {#each goals as option (option.id)}
            <option value={option.id}>{option.name}</option>
          {/each}
        </select>
        <CampIcon name="chevron" />
      </span>
    </div>
    <p id="goal-hint">{goal.hint}</p>
    <ul class="materials" aria-label="In stock and required">
      {#each goal.needs as { resource, current, required, complete } (resource)}
        <li class:complete>
          <ResourceIcon name={resource} />
          <span class="material-name">{formatResourceName(resource)}</span>
          <span class="tabular-nums"><strong>{formatNumber(current)}</strong> / {formatNumber(required)}</span>
          <progress aria-label={formatResourceName(resource)} max={required} value={Math.min(current, required)}></progress>
        </li>
      {/each}
    </ul>
    <button
      class="btn goal-button"
      aria-disabled={!goal.ready}
      aria-describedby="goal-hint"
      onclick={reach}
      onkeydown={(event) => { if (event.repeat && event.key === 'Enter') event.preventDefault(); }}
    >
      {goal.verb} <span class="goal-name">{goal.id === 'era' ? `to ${goal.name}` : goal.name}</span>
    </button>
    <p role="status" class="sr-only">{goal.name}{goal.ready ? ' is ready' : ' is your next goal'}</p>
  {:else}
    <h2 id="goal-title">Every upgrade is bought and this is the final era.</h2>
  {/if}
</section>
