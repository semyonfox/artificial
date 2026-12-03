import { config } from "../../../js/core/config.js";
import { getEraAdvancementCost, getNextEra, isEraUnlocked } from "../../../js/core/data/eras.js";
import { getPopulationSupportResources } from "../../../js/core/resourceUtils.js";
import { ROUTE_INTERVAL_MS } from "../../../js/systems/TradeRouteManager.js";
import { formatCivName, formatResourceName, getRelevantResources } from "./gameFormatting.js";

function getSuggestions(manager, resource, workers) {
  const state = manager.gameState;
  const { currentEra, upgrades, eraSpecializations, civSpecializations, wonders } = state.data;
  const era = manager.getCurrentEraData();
  const suggestions = new Set();
  const producers = era.workers.filter((worker) => worker.produces?.[resource] > 0);
  const actions = era.actions.filter(
    (action) => action.produces?.[resource] > 0 || action.bonusChance?.[resource]?.amount > 0,
  );
  const upgradeById = new Map(era.upgrades.map((upgrade) => [upgrade.id, upgrade]));
  const addSource = (verb, source) => {
    const required = upgradeById.get(source.requiresUpgrade);
    const prerequisite = required && !state.hasUpgrade(required.id) ? ` (requires ${required.name})` : "";
    suggestions.add(`${verb} ${source.name}${prerequisite}`);
  };

  for (const worker of producers) {
    const current = workers.find(({ id }) => id === worker.id);
    if (!current.count || (!current.limitingInputs.length && current.foodStatus === "wellFed")) {
      addSource("Hire", worker);
    }
  }
  for (const action of actions) addSource("Use", action);

  const hasProducer = producers.length > 0 || actions.length > 0;
  const boostsOutput = (bonuses) => hasProducer && bonuses?.[resource] > 1;
  const currentEfficiency = state.getEfficiencyMultiplier(resource);
  const populationGrowth = resource === "population" ? manager.calculatePopulationGrowth(1000) : 0;
  for (const upgrade of era.upgrades) {
    if (state.hasUpgrade(upgrade.id)) continue;
    const candidate = { ...upgrades, [upgrade.id]: true };
    const improvesOutput = hasProducer &&
      state.getEfficiencyMultiplier(resource, candidate) > currentEfficiency;
    const improvesGrowth = resource === "population" &&
      manager.calculatePopulationGrowth(1000, candidate) > populationGrowth;
    if (improvesOutput || improvesGrowth) addSource("Buy", upgrade);
  }

  for (const route of manager.getAvailableTradeRoutes()) {
    if (route.isActive || !(route.produces?.[resource] > 0 || boostsOutput(route.bonuses))) continue;
    const requirement = route.reason?.startsWith("Requires")
      ? ` (requires ${(route.unlockCivs || []).map(formatCivName).join(" or ")})`
      : "";
    suggestions.add(`Establish ${route.name}${requirement}`);
  }
  const builtWonderEras = new Set(wonders.built.map((id) => config.wonders[id]?.era));
  for (const wonder of manager.getAvailableWonders()) {
    if (!builtWonderEras.has(wonder.era) && boostsOutput(wonder.bonuses)) {
      suggestions.add(`Build ${wonder.name}`);
    }
  }
  for (const [chosen, options] of [
    [eraSpecializations, config.eraSpecializations],
    [civSpecializations, config.civSpecializations],
  ]) {
    if (chosen[currentEra]) continue;
    for (const option of options[currentEra] || []) {
      if (boostsOutput(option.bonuses) || producers.some((worker) => option.bonuses?.[worker.id] > 1)) {
        suggestions.add(`Choose ${option.name}`);
      }
    }
  }
  return [...suggestions];
}

export function getProductionPlan(manager) {
  const state = manager.gameState;
  const { currentEra, completedBranches } = state.data;
  const { workerManager, tradeRouteManager } = manager.systems;
  const era = manager.getCurrentEraData();
  const nextEra = getNextEra(currentEra);
  const cost = getEraAdvancementCost(currentEra, nextEra) || {};
  const foodInterval = workerManager.getFoodCycleInterval();
  const net = new Map();
  const addRate = (resource, rate) => net.set(resource, (net.get(resource) || 0) + rate);
  const workers = era.workers.map((worker) => {
    const { id, name } = worker;
    const count = state.getWorkerCount(id);
    const produces = Object.keys(worker.produces || {});
    const consumes = Object.keys(worker.consumes || {});
    if (count === 0) return { id, name, count, produces, consumes };

    const beforeFeeding = workerManager.getCyclesUntilFeeding(id) - 1;
    const cycleRate = 1000 / (workerManager.getEffectiveInterval(worker) * foodInterval);
    const feeding = workerManager.calculateWorkerCycle(id, worker, { checkFood: true });
    const after = workerManager.calculateWorkerCycle(id, worker, {
      checkFood: false,
      foodStatus: feeding.foodStatus,
    });
    const before = beforeFeeding > 0 && workerManager.getFoodStatus(id) !== feeding.foodStatus
      ? workerManager.calculateWorkerCycle(id, worker, { checkFood: false })
      : after;

    // average the cycles before, during and after the next feeding
    for (const [cycle, count] of [[before, beforeFeeding], [feeding, 1], [after, foodInterval - beforeFeeding - 1]]) {
      if (count === 0) continue;
      const rate = cycleRate * count;
      for (const [resource, { yield: amount }] of Object.entries(cycle.production)) {
        addRate(resource, amount * rate);
      }
      for (const consumption of [cycle.inputs, cycle.food]) {
        for (const [resource, amount] of Object.entries(consumption)) {
          addRate(resource, -amount * rate);
        }
      }
    }
    return {
      id, name, count, produces,
      consumes: [...new Set([...consumes, ...Object.keys(feeding.food)])],
      limitingInputs: feeding.limitingInputs,
      workersAbleToWork: feeding.workersAbleToWork,
      foodStatus: beforeFeeding > 0 && before.foodStatus !== "wellFed" ? before.foodStatus : feeding.foodStatus,
    };
  });

  for (const routeId of state.data.tradeRoutes.activeRoutes) {
    for (const [resource, amount] of tradeRouteManager.calculateRouteProduction(routeId)) {
      addRate(resource, amount * (1000 / ROUTE_INTERVAL_MS));
    }
  }
  const populationRoom = Math.max(0, state.getPopulationCapacity() - state.getResource("population"));
  net.set("population", Math.min(populationRoom, (net.get("population") || 0) + manager.calculatePopulationGrowth(1000)));

  const relevant = getRelevantResources(currentEra, completedBranches);
  const currencies = Object.entries(config.currenciesByEra)
    .filter(([eraId]) => isEraUnlocked(currentEra, eraId, completedBranches))
    .map(([, currency]) => currency.id);
  const visible = new Set([
    "population",
    ...currencies,
    ...Object.keys(state.data.resources).filter((resource) => resource !== "fire" && relevant.has(resource)),
    ...Object.keys(cost),
    ...era.actions.filter((action) => !action.requiresUpgrade || state.hasUpgrade(action.requiresUpgrade))
      .flatMap((action) => Object.keys(action.consumes || {})),
    ...workers.filter(({ count }) => count > 0).flatMap(({ produces, consumes }) => [...produces, ...consumes]),
    ...net.keys(),
  ]);
  const resources = [...visible].map((resource) => ({
    resource,
    rate: net.get(resource) || 0,
    capMultiplier: workerManager.getSoftCapMultiplier(resource),
    producers: workers.filter(({ produces }) => produces.includes(resource)).map(({ name }) => name),
    consumers: workers.filter(({ consumes }) => consumes.includes(resource)).map(({ name }) => name),
  }));

  const support = getPopulationSupportResources(currentEra);
  const bottlenecks = [];
  for (const [resource, required] of Object.entries(cost)) {
    const missing = required - state.getResource(resource);
    if (missing <= 0) continue;
    const rate = net.get(resource) || 0;
    const seconds = rate > 0 ? missing / rate : Infinity;
    const producers = workers.filter((worker) => worker.count && worker.produces.includes(resource));
    const limitingInputs = new Set(producers.flatMap((worker) => worker.limitingInputs));
    if (producers.some((worker) => worker.foodStatus !== "wellFed")) {
      for (const food of support) limitingInputs.add(food);
    }
    const suggestions = getSuggestions(manager, resource, workers);
    for (const input of limitingInputs) {
      if (input === resource) continue;
      const sources = getSuggestions(manager, input, workers).map(
        (source) => source[0].toLowerCase() + source.slice(1),
      );
      if (sources.length) {
        suggestions.push(`For more ${formatResourceName(input).toLowerCase()}, ${sources.join(" or ")}`);
      }
    }
    bottlenecks.push({ resource, required, missing, seconds, suggestions });
  }
  bottlenecks.sort((a, b) =>
    (a.seconds === b.seconds ? 0 : a.seconds > b.seconds ? -1 : 1) ||
    b.missing / b.required - a.missing / a.required,
  );

  return { nextEra, bottlenecks, resources, workers, support };
}
