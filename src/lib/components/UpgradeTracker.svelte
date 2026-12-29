<script>
  import { tick } from 'svelte';
  import { gameStore } from '../stores/gameStore.js';
  import { formatNamedCost, formatNumber, formatResourceName, getMissingCost } from '../utils/gameFormatting.js';
  import CampIcon from './CampIcon.svelte';

  let chosen = $state('');
  let pending = $derived($gameStore.upgradeViews.filter(upgrade => !upgrade.isUnlocked));
  let goal = $derived(pending.find(upgrade => upgrade.id === chosen) ?? pending[0]);
  let prerequisite = $derived($gameStore.upgradeViews.find(upgrade => upgrade.id === goal?.requiresUpgrade));
  let missing = $derived(goal && getMissingCost(goal.adjustedCost, $gameStore.resources));

  let guidance = $derived.by(() => {
    if (!goal) return '';
    if (!goal.hasRequiredUpgrade) return `Buy ${prerequisite.name} first.`;
    if (goal.id === 'stoneKnapping') return 'Shape stone tools to unlock hunting.';
    if (goal.id === 'fireControl') return 'Learn to cook meat. Forage for sticks and stones to build a fire.';
    if (!$gameStore.upgrades.stoneKnapping) return 'Unlock hunting with Stone Knapping to gather bones and fur.';
    if (goal.id === 'boneTools') return 'Hunt for bones and forage for stones to improve your tools.';
    if (goal.id === 'clothing') return 'Hunt for fur and bones to make warm clothing.';
    return 'Forage and hunt to build shelters for a growing population.';
  });

  async function buy({ currentTarget }) {
    if (!goal?.canBuy || !gameStore.buyUpgrade(goal.id)) return;
    chosen = '';
    await tick();
    if (goal) currentTarget.scrollIntoView({ block: 'nearest' });
    else document.getElementById('objective-title')?.focus();
  }
</script>

<section class="tracker" aria-labelledby="goal-title">
  {#if goal}
    <label id="goal-title" for="goal-picker"><CampIcon name="pin" /> Tracked upgrade</label>
    <div class="goal-choice">
      <select id="goal-picker" value={goal.id} onchange={event => chosen = event.currentTarget.value}>
        {#each pending as upgrade (upgrade.id)}
          <option value={upgrade.id}>{upgrade.name}</option>
        {/each}
      </select>
      <CampIcon name="chevron" />
    </div>
    <p id="goal-hint">{guidance}</p>
    <ul class="materials" aria-label="In stock and required">
      {#each Object.entries(goal.adjustedCost) as [key, required] (key)}
        <li>
          <CampIcon name={key} />
          <span>{formatResourceName(key)}</span>
          <span class="tabular-nums"><strong>{formatNumber($gameStore.resources[key])}</strong> / {formatNumber(required)}</span>
          <progress aria-label={formatResourceName(key)} max={required} value={Math.min($gameStore.resources[key] ?? 0, required)}></progress>
        </li>
      {/each}
    </ul>
    <p role="status" class="sr-only">
      {#if goal.canBuy}
        {goal.name} is ready to buy
      {:else if goal.hasRequiredUpgrade}
        {goal.name} costs {formatNamedCost(goal.adjustedCost).toLowerCase()}
      {:else}
        {goal.name} requires {prerequisite.name}
      {/if}
    </p>
    <div class="goal-purchase">
      <span id="goal-cost">
        {#if goal.canBuy}
          Ready to buy
        {:else if missing}
          Need {missing.toLowerCase()}
        {:else}
          Requires {prerequisite.name}
        {/if}
      </span>
      <button class="btn scroll-mb-4" aria-disabled={!goal.canBuy} aria-describedby="goal-hint goal-cost" onclick={buy} onkeydown={event => { if (event.repeat && event.key === 'Enter') event.preventDefault(); }}>
        Buy {goal.name}
      </button>
    </div>
  {:else}
    <h3 id="goal-title">All Paleolithic upgrades bought</h3>
    <p>Check your stockpile against the next era’s requirements.</p>
  {/if}
</section>
