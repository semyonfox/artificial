<script>
  import { achievementCategories } from '../../../js/core/data/achievements.js';
  import { gameStore } from '../stores/gameStore.js';

  let { initialCategory = 'all' } = $props();
  let selectedCategory = $state(null);
  let category = $derived(selectedCategory ?? initialCategory);
  let achievements = $derived($gameStore.achievements);
  let unlockedCount = $derived(achievements.filter((achievement) => achievement.unlocked).length);
  let groups = $derived(
    Object.entries(achievementCategories).map(([id, label]) => ({
      id,
      label,
      items: achievements.filter((achievement) => achievement.category === id),
    })).filter((group) => group.items.length > 0),
  );
  let visibleGroups = $derived(groups.filter((group) => category === 'all' || group.id === category));
</script>

<div class="mb-5 flex flex-wrap items-end justify-between gap-3">
  <p class="text-sm text-ink-muted tabular-nums">{unlockedCount} of {achievements.length} unlocked</p>
  <label class="flex flex-col gap-1 text-sm text-ink-soft">
    Category
    <select
      class="rounded-button border border-ink/25 bg-surface-2 px-3 text-base text-ink"
      value={category}
      onchange={(event) => (selectedCategory = event.currentTarget.value)}
    >
      <option value="all">All achievements</option>
      {#each groups as group (group.id)}
        <option value={group.id}>{group.label}</option>
      {/each}
    </select>
  </label>
</div>

<div class="space-y-5">
  {#each visibleGroups as group (group.id)}
    <section aria-labelledby={`achievements-${group.id}`}>
      <h3 id={`achievements-${group.id}`} class="mb-2 text-sm font-semibold text-paper">{group.label}</h3>
      <ul class="grid gap-2 sm:grid-cols-2">
        {#each group.items as achievement (achievement.id)}
          <li class="flex items-start gap-3 rounded-lg border border-ink/10 bg-surface-2 p-3">
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-ink/5 text-lg" aria-hidden="true">
              {achievement.icon}
            </span>
            <div class="min-w-0">
              <h4 class="text-sm font-semibold text-ink">{achievement.name}</h4>
              <p class="mt-1 text-sm leading-snug text-ink-soft">{achievement.description}</p>
              <p class="mt-1 text-xs text-ink-muted">{achievement.unlocked ? 'Unlocked' : 'Locked'}</p>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>
