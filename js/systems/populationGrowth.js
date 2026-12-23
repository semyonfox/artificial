import { config } from "../core/config.js";
import { getEraIndex } from "../core/data/eras.js";

function getFoodFactor(manager, currentPop) {
  const growthCfg = config.balance.populationGrowth;
  const availableFood = manager.getPopulationSupportResources().reduce(
    (total, resource) => total + manager.gameState.getResource(resource),
    0,
  );
  const targetBuffer = Math.max(1, currentPop * growthCfg.foodBufferPerCapita);
  const foodRatio = availableFood / targetBuffer;
  return Math.max(growthCfg.minFoodFactor, Math.min(1, foodRatio));
}

function getWorkerLoadFactor(manager, currentPop) {
  const growthCfg = config.balance.populationGrowth;
  const totalWorkers = manager.gameState.getTotalWorkers();
  if (currentPop <= 0 || totalWorkers <= 0) return 1;

  const load = totalWorkers / currentPop;
  if (load <= growthCfg.workerLoadSoftCap) return 1;

  const penalty = (load - growthCfg.workerLoadSoftCap) * growthCfg.workerLoadPenalty;
  return Math.max(growthCfg.minWorkerLoadFactor, 1 - penalty);
}

export function calculatePopulationGrowth(manager, deltaTime, upgrades = manager.gameState.data.upgrades) {
  const currentPop = manager.gameState.getResource("population");
  const currentEra = manager.gameState.data.currentEra;
  const eraIdx = getEraIndex(currentEra);
  const maxPop = manager.gameState.getPopulationCapacity();

  if (currentPop <= 0) return 1;

  const capacityPressure = Math.max(0, 1 - currentPop / maxPop);
  if (capacityPressure <= 0) return 0;

  const growthCfg = config.balance.populationGrowth;
  const baseGrowthPerSecond =
    (growthCfg.baseRate + currentPop * growthCfg.perCapitaRate) *
    (1 + eraIdx * growthCfg.eraScaling);

  let growthMultiplier = 1.0;

  if (upgrades.clothing === true) {
    growthMultiplier *= growthCfg.clothingBonus;
  }
  if (upgrades.shelterBuilding === true) {
    growthMultiplier *= growthCfg.shelterBonus;
  }
  if (upgrades.civilEngineering === true && eraIdx >= 4) {
    growthMultiplier *= growthCfg.aqueductBonus;
  }
  if (upgrades.classicalMedicine === true && eraIdx >= 4) {
    growthMultiplier *= growthCfg.medicineBonus;
  }

  const pm = manager.systems.prestigeManager;
  if (pm) {
    growthMultiplier *= pm.getPopulationGrowthMultiplier();
  }

  const foodFactor = getFoodFactor(manager, currentPop);
  const workerLoadFactor = getWorkerLoadFactor(manager, currentPop);
  const growth =
    baseGrowthPerSecond *
    capacityPressure *
    foodFactor *
    workerLoadFactor *
    growthMultiplier *
    manager.gameState.getEventProductionMultiplier("population") *
    (deltaTime / 1000);
  const newPop = Math.min(currentPop + growth, maxPop);
  return newPop - currentPop;
}
