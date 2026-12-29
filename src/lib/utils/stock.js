import { config } from '../../../js/core/config.js';
import { isEraUnlocked } from '../../../js/core/data/eras.js';
import { formatResourceName, getRelevantResources } from './gameFormatting.js';

const has = (cost, key) => Object.hasOwn(cost || {}, key);

export function getStock(state) {
  const { resources, actions, advancementRequirements, currentEra, completedBranches } = state;
  const hired = state.workerViews.filter((worker) => worker.count > 0);
  const relevant = getRelevantResources(currentEra, completedBranches);
  const view = (key) => ({
    key,
    value: Math.floor(resources[key] || 0),
    name: formatResourceName(key),
    capped: (state.resourceSoftCapMultipliers[key] ?? 1) < 1,
  });
  const needed = (key) => hired.some((worker) => has(worker.consumes, key) || has(worker.cost, key))
    || advancementRequirements.some((req) => req.resource === key)
    || actions.some((action) => has(action.consumes, key));
  const keys = new Set([
    ...Object.keys(resources),
    ...advancementRequirements.map((req) => req.resource),
    ...actions.flatMap((action) => Object.keys(action.consumes || {})),
    ...hired.flatMap((worker) => Object.keys(worker.consumes || {})),
  ]);
  return {
    resources: [...keys]
      .filter((key) => key !== 'population' && relevant.has(key) && (resources[key] > 0 || needed(key)))
      .sort((a, b) => (config.resourceEra[b] ?? 0) - (config.resourceEra[a] ?? 0))
      .map(view),
    currencies: Object.entries(config.currenciesByEra)
      .filter(([era]) => isEraUnlocked(currentEra, era, completedBranches))
      .map(([, { id }]) => view(id)),
  };
}
