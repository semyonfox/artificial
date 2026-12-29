import { config } from '../../../js/core/config.js';
import { formatResourceName } from './gameFormatting.js';

const makes = (maker, key) => Object.hasOwn(maker.produces, key) || Object.hasOwn(maker.bonusChance ?? {}, key);
const list = new Intl.ListFormat('en-GB');

export function getGrowthHint({ advancementRequirements, populationView }) {
  const requirement = advancementRequirements.find((req) => req.resource === 'population');
  if (!requirement || requirement.complete) return null;
  const growth = config.balance.populationGrowth;
  const { pop, cap, loadRatio, supportAvailable, supportResources } = populationView;
  if (pop >= cap) return 'Population is at this era’s cap.';
  if (loadRatio > growth.workerLoadSoftCap) return 'Most people are working, so growth is slow. Hold off hiring.';
  if (supportAvailable < Math.max(1, pop * growth.foodBufferPerCapita)) {
    return `Growth is slow. Stock up on ${supportResources.map(formatResourceName).join(' or ')}.`;
  }
  return null;
}

function findSource(key, state, ownId) {
  const action = state.actions.find((entry) => makes(entry, key));
  if (action) return { rank: 0, id: action.id, say: (names) => `Use ${action.name} for ${names}.` };
  const worker = state.workerViews.find((entry) => entry.requirementMet && makes(entry, key));
  if (worker) return { rank: 1, id: worker.id, say: (names) => `Hire ${/^[AEIOU]/.test(worker.name) ? 'an' : 'a'} ${worker.name} for ${names}.` };
  if (key === 'population') return { rank: 2, id: key, say: () => getGrowthHint(state) ?? 'Population grows on its own while people are fed.' };
  const { actions, workers } = state.currentEraData;
  const locked = [...actions, ...workers].find((entry) => makes(entry, key));
  const upgrade = locked && state.upgradeViews.find(({ id }) => id === locked.requiresUpgrade && id !== ownId);
  if (upgrade) return { rank: 3, id: upgrade.id, say: (names) => `Buy ${upgrade.name} first to get ${names}.` };
  return { rank: 4, id: '', say: (names) => `Nobody makes ${names} in this era.` };
}

function describe(needs, state, ownId) {
  const missing = needs.filter((need) => !need.complete)
    .map((need) => ({ ...need, source: findSource(need.resource, state, ownId) }))
    .sort((a, b) => a.source.rank - b.source.rank);
  const source = missing[0]?.source;
  if (!source) return { hint: '', reachable: true };
  const names = missing.filter((need) => need.source.id === source.id).map((need) => formatResourceName(need.resource).toLowerCase());
  return { hint: source.say(list.format(names)), reachable: missing.at(-1).source.rank < 3 };
}

function upgradeGoal(upgrade, state) {
  const needs = Object.entries(upgrade.adjustedCost).map(([resource, required]) => {
    const current = Math.floor(state.resources[resource] ?? 0);
    return { resource, current, required, complete: current >= required };
  });
  const { hint, reachable } = describe(needs, state, upgrade.id);
  const goal = { id: upgrade.id, name: upgrade.name, verb: 'Buy', ready: upgrade.canBuy, needs };
  if (upgrade.canBuy) return { ...goal, reachable, hint: upgrade.effect };
  if (!upgrade.hasRequiredUpgrade) {
    const first = state.upgradeViews.find(({ id }) => id === upgrade.requiresUpgrade);
    return { ...goal, reachable: false, hint: `Buy ${first?.name ?? formatResourceName(upgrade.requiresUpgrade)} first.` };
  }
  return { ...goal, reachable, hint };
}

function eraGoal(state, unbought) {
  const needs = state.advancementRequirements;
  const ready = `Everything is ready.${unbought ? ` ${unbought} ${unbought === 1 ? 'upgrade here is' : 'upgrades here are'} still unbought.` : ''}`;
  return { id: 'era', name: state.nextEra.name, verb: 'Advance', ready: state.canAdvance, needs, hint: state.canAdvance ? ready : describe(needs, state).hint };
}

export function getGoals(state) {
  const upgrades = state.upgradeViews.filter((upgrade) => !upgrade.isUnlocked).map((upgrade) => upgradeGoal(upgrade, state));
  return state.nextEra ? [...upgrades, eraGoal(state, upgrades.length)] : upgrades;
}

export function suggestGoal(goals) {
  const era = goals.find(({ id }) => id === 'era');
  if (era?.ready) return era;
  return goals.find(({ ready }) => ready) ?? goals.find(({ reachable }) => reachable) ?? era ?? goals[0];
}
