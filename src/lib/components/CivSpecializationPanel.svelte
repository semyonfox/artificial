<script>
  import { config } from '../../../js/core/config.js';
  import { gameStore } from '../stores/gameStore.js';
  import {
    formatEraName,
    getChoiceButtonClasses,
  } from '../utils/gameFormatting.js';

  let civSpecs = $derived($gameStore.civSpecializationChoices.map((civ) => ({
    ...civ,
    unlocks: [
      ...Object.values(config.tradeRoutes).filter((route) => route.unlockCivs?.includes(civ.id)),
      ...Object.values(config.wonders).filter((wonder) => wonder.civilization === civ.id),
    ].map(({ name }) => name),
  })));
  let chosenCiv = $derived($gameStore.currentCivSpecialization);
  let nextCivSpecialization = $derived($gameStore.nextCivSpecialization);
  let hasCivContent = $derived(civSpecs.length > 0 || Boolean(chosenCiv) || $gameStore.hasCivSpecialization);

  // era specializations moved here from PrestigePanel: they are mid-run
  // choices, not prestige mechanics
  let eraSpecs = $derived($gameStore.eraSpecializationChoices);
  let chosenSpec = $derived($gameStore.currentEraSpecialization);

  function chooseCiv(civId) {
    gameStore.chooseCivSpecialization(civId);
  }

  function chooseSpec(specId) {
    gameStore.chooseSpecialization(specId);
  }

  let lockedLine = $derived(
    nextCivSpecialization
      ? `unlock in ${nextCivSpecialization.name}`
      : 'nothing to choose in this run',
  );
</script>

<div class="space-y-3">
  {#if !hasCivContent && eraSpecs.length === 0}
    <div class="py-2">
      <p class="text-xs text-ink-muted leading-tight">
        🔒 Paths &amp; Specializations: {lockedLine}
      </p>
    </div>
  {:else}
    <div>
      <h2 class="panel-title">Paths &amp; Specializations</h2>

      {#if civSpecs.length > 0}
        <p class="text-xs text-ink-muted mt-1 mb-3 leading-tight">
          Choose one civilisation for this era. Your choice lasts until prestige.
        </p>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {#each civSpecs as civ (civ.id)}
            {@const isChosen = chosenCiv === civ.id}
            {@const isLocked = chosenCiv && !isChosen}
            <div
              class="item-card flex flex-col"
              class:purchased={isChosen}
              class:locked={isLocked}
            >
              <h3 class="text-sm font-bold text-paper mb-1">{civ.name}</h3>
              {#if civ.historical}
                <p class="text-xs text-ink-muted mb-2 leading-relaxed">{civ.historical}</p>
              {/if}
              <p class="text-xs text-ink mb-2 leading-relaxed">{civ.description}</p>
              {#if civ.unlocks.length > 0}
                <p class="text-xs text-ink mb-3 leading-relaxed">
                  <span class="font-semibold">Unlocks</span> {civ.unlocks.join(', ')}
                </p>
              {/if}

              <div class="mt-auto">
                <button
                  class="btn btn-sm w-full {getChoiceButtonClasses(isChosen, isLocked)}"
                  disabled={isChosen || isLocked}
                  onclick={() => chooseCiv(civ.id)}
                >
                  {isChosen ? '✓ Active' : isLocked ? 'Locked' : `Choose ${civ.name}`}
                </button>
              </div>
            </div>
          {/each}
        </div>
      {:else if nextCivSpecialization}
        <p class="text-xs text-ink-muted mt-1">🔒 Civilization path: unlocks in {nextCivSpecialization.name}</p>
      {/if}

      {#if eraSpecs.length > 0}
        <div class="pt-4 mt-1 border-t border-ink/10">
          <h3 class="section-label mb-2">Era Specialization (choose one)</h3>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {#each eraSpecs as spec (spec.id)}
              {@const isChosen = chosenSpec === spec.id}
              {@const isLocked = chosenSpec && !isChosen}
              <div
                class="item-card"
                class:purchased={isChosen}
                class:locked={isLocked}
              >
                <span class="block text-xs font-semibold text-ink mb-1">{spec.name}</span>
                <span class="block text-xs text-ink-muted mb-2 leading-tight">{spec.description}</span>
                <button
                  class="btn btn-sm w-full {getChoiceButtonClasses(isChosen, isLocked)}"
                  disabled={isChosen || isLocked}
                  onclick={() => chooseSpec(spec.id)}
                >
                  {isChosen ? '✓ Active' : isLocked ? 'Locked' : `Choose ${spec.name}`}
                </button>
              </div>
            {/each}
          </div>
        </div>
      {:else if chosenSpec}
        <p class="text-xs text-success pt-3">✓ Era specialization locked for the {formatEraName($gameStore.currentEra)}</p>
      {/if}
    </div>
  {/if}
</div>
