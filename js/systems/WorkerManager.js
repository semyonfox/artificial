/**
 * Worker Manager - Handles automated worker systems
 * Manages hiring, feeding, and production of workers
 *
 * Balance changes:
 * - Cost scaling comes from config.balance.workerCostScaling
 * - Diminishing returns: each duplicate worker -5% efficiency
 * - Food: 1 per 3 work cycles, not 1 per cycle
 * - Efficiency: wellFed 100%, hungry 60%, starving 20%
 * - Workers never hard-stop; efficiency degrades gracefully
 */

import { config } from "../core/config.js";
import { getEraIndex, scaleCost } from "../core/resourceUtils.js";

export class WorkerManager {
  #diminishingReturns = new Map();

  constructor(gameState) {
    this.gameState = gameState;
    this.gameManager = null;
    // elapsed time towards the next cycle per hired worker type, advanced by
    // GameManager.update rather than a timer of its own
    this.workerTimers = new Map();

    // accumulate fractional production so small yields add up
    this.productionRemainders = {};

    // track work cycles per worker type for food consumption pacing
    this.workCycleCounts = {};

    // track last known food status per worker type for UI
    this.lastFoodStatusByWorker = {};

    // track input availability per worker type for UI ('ok' | 'partialInputs' | 'idleNoInputs')
    this.inputStatusByWorker = {};
  }

  setGameManager(gameManager) {
    this.gameManager = gameManager;
  }

  notify(message, type = "info", duration = 2000) {
    this.gameManager?.showNotification(message, type, duration);
  }

  /**
   * Hire a new worker
   */
  hireWorker(workerType) {
    const gameData = this.gameState.getState();

    if (!this.gameManager) {
      this.notify("GameManager not available", "error");
      return false;
    }

    const currentEraData = this.gameManager.getCurrentEraData();
    if (!currentEraData || !currentEraData.workers) {
      this.notify("No workers available in this era", "error");
      return false;
    }

    const workerData = currentEraData.workers.find((w) => w.id === workerType);
    if (!workerData) {
      this.notify("Worker type not found", "error");
      return false;
    }

    // check upgrade requirements
    if (
      workerData.requiresUpgrade &&
      !gameData.upgrades[workerData.requiresUpgrade]
    ) {
      this.notify(
        `${workerData.name} requires the ${workerData.requiresUpgrade} upgrade!`,
        "error",
      );
      return false;
    }

    if (this.gameState.getAvailablePopulation() < 1) {
      this.notify(`Need more population for ${workerData.name}`, "warning");
      return false;
    }

    // calculate cost with configured scaling and prestige discount
    const currentCount = gameData.workers[workerType] || 0;
    const cost = this.calculateWorkerCost(workerData.cost, currentCount);

    if (!this.gameState.canAfford(cost)) {
      this.notify(`Cannot afford ${workerData.name}`, "error");
      return false;
    }

    if (this.gameState.spendResources(cost)) {
      if (!this.gameState.addWorker(workerType, 1)) {
        Object.entries(cost).forEach(([resource, amount]) => {
          this.gameState.addResource(resource, amount);
        });
        this.notify(`Need more population for ${workerData.name}`, "warning");
        return false;
      }
      this.startWorkerAutomation(workerType, workerData);
      this.notify(`Hired ${workerData.name}!`, "success");
      return true;
    }

    return false;
  }

  /**
   * Calculate worker cost with config-driven scaling (workerCostScaling, 1.22)
   * Also applies prestige masterCrafter perk discount
   */
  calculateWorkerCost(baseCost, workerCount) {
    const scalingBase = config.balance?.workerCostScaling || 1.22;
    const multiplier = Math.pow(scalingBase, workerCount);

    // prestige perk discount
    const perkMult =
      this.gameManager?.systems?.prestigeManager?.getWorkerCostMultiplier() ||
      1;

    return scaleCost(baseCost, multiplier * perkMult);
  }

  /**
   * Get diminishing returns multiplier for a worker type
   * Each successive worker of same type is 5% less efficient
   * 1st: 100%, 2nd: 95%, 3rd: 90%, etc.
   */
  getDiminishingReturnsFactor(workerType) {
    const count = this.gameState.getWorkerCount(workerType);
    if (count <= 1) return 1.0;

    const diminish = config.balance?.workerDiminishingReturns || 0.05;
    const cached = this.#diminishingReturns.get(workerType);
    if (cached?.count === count && cached.diminish === diminish) {
      return cached.factor;
    }

    // average efficiency across all workers of this type
    // sum of (1 - i*diminish) for i=0..count-1, divided by count
    let totalEfficiency = 0;
    for (let i = 0; i < count; i++) {
      totalEfficiency += Math.max(0.2, 1 - i * diminish); // floor at 20%
    }
    const factor = totalEfficiency / count;
    this.#diminishingReturns.set(workerType, { count, diminish, factor });
    return factor;
  }

  /**
   * Get effective worker interval, accounting for prestige perks
   */
  getEffectiveInterval(workerData) {
    let interval = workerData.interval || 10000;

    // prestige perk interval reduction
    const pm = this.gameManager?.systems?.prestigeManager;
    if (pm) {
      interval *= pm.getWorkerIntervalMultiplier();
    }

    // robotic age specialization: -20% intervals
    const specs = this.gameState.data.eraSpecializations;
    if (specs?.industrial === "roboticAge") {
      interval *= 0.8;
    }

    return Math.max(500, Math.round(interval)); // floor at 500ms
  }

  /**
   * Start automated worker production
   */
  startWorkerAutomation(
    workerType,
    workerData,
    { runImmediately = true } = {},
  ) {
    this.stopWorkerAutomation(workerType);
    const timer = { workerData, elapsed: 0 };
    this.workerTimers.set(workerType, timer);

    // Hiring should feel responsive, but restoring a save must not award a
    // free production cycle every time the page is refreshed.
    if (runImmediately) this.performWorkerWork(workerType, workerData);
  }

  stopWorkerAutomation(workerType) {
    this.workerTimers.delete(workerType);
  }

  /**
   * Run every worker cycle that came due in deltaTime ms
   */
  update(deltaTime) {
    for (const [workerType, timer] of [...this.workerTimers]) {
      timer.elapsed += deltaTime;
      const interval = this.getEffectiveInterval(timer.workerData);
      // performWorkerWork stops the timer when the last worker is gone
      while (
        timer.elapsed >= interval &&
        this.workerTimers.get(workerType) === timer
      ) {
        timer.elapsed -= interval;
        this.performWorkerWork(workerType, timer.workerData, interval);
      }
    }
  }

  /**
   * Perform work for a specific worker type
   * - Food consumed every 3 work cycles (not every cycle)
   * - Diminishing returns applied per worker type
   * - Specialization bonuses applied to production
   */
  performWorkerWork(workerType, workerData, elapsed = 0) {
    if (this.gameState.getWorkerCount(workerType) === 0) {
      this.stopWorkerAutomation(workerType);
      return;
    }

    const cycle = this.calculateWorkerCycle(workerType, workerData);
    this.workCycleCounts[workerType] = (this.workCycleCounts[workerType] || 0) + 1;
    for (const [resource, amount] of Object.entries(cycle.food)) {
      this.gameState.addResource(resource, -amount);
    }
    this.lastFoodStatusByWorker[workerType] = cycle.foodStatus;
    this.inputStatusByWorker[workerType] = cycle.inputStatus;
    this.recordAchievementProgress(workerType, workerData, cycle.checkedFood, elapsed);

    for (const [resource, amount] of Object.entries(cycle.inputs)) {
      this.gameState.addResource(resource, -amount);
    }
    for (const [resource, output] of Object.entries(cycle.production)) {
      this.productionRemainders[resource] = output.remainder;
      if (output.whole !== 0) this.gameState.addResource(resource, output.whole);
    }
  }

  getFoodCycleInterval() {
    return config.gameVariables?.workerFoodCycleInterval || 3;
  }

  getCyclesUntilFeeding(workerType) {
    const interval = this.getFoodCycleInterval();
    return interval - (this.workCycleCounts[workerType] || 0) % interval;
  }

  calculateWorkerCycle(workerType, workerData, {
    checkFood = this.getCyclesUntilFeeding(workerType) === 1,
    foodStatus = this.getFoodStatus(workerType),
  } = {}) {
    const workerCount = this.gameState.getWorkerCount(workerType);
    const food = {};
    const inputs = {};
    const production = {};
    const limitingInputs = [];

    // upkeep is paid before any inputs or outputs for this cycle
    const getResource = (resource) => Math.max(
      0,
      Math.max(0, this.gameState.getResource(resource) - (food[resource] || 0)) -
        (inputs[resource] || 0),
    );

    if (checkFood) {
      const eraIdx = getEraIndex(this.gameState.data.currentEra);
      const pool = this.gameManager?.getPopulationSupportResources?.(eraIdx) || [
        eraIdx >= 1 ? "grain" : "cookedMeat",
      ];
      const requiredFood = workerCount * (config.gameVariables?.workerFoodConsumption || 1);
      const spare = this.getSpareFood(pool);
      const totalAvailable = Object.values(spare).reduce((a, b) => a + b, 0);
      if (totalAvailable >= requiredFood) {
        foodStatus = "wellFed";
      } else {
        foodStatus = totalAvailable > 0 ? "hungry" : "starving";
      }

      // draw from the most plentiful support resource first
      let remaining = requiredFood;
      for (const resource of [...pool].sort((a, b) => spare[b] - spare[a])) {
        const take = Math.min(spare[resource], remaining);
        if (take > 0) food[resource] = take;
        remaining -= take;
        if (remaining <= 0) break;
      }
    }

    let workersAbleToWork = workerCount;
    const inputEntries = Object.entries(workerData.consumes || {});
    for (const [resource, perWorkerAmount] of inputEntries) {
      const possible = Math.floor(getResource(resource) / perWorkerAmount);
      if (possible < workerCount) limitingInputs.push(resource);
      workersAbleToWork = Math.max(0, Math.min(workersAbleToWork, possible));
    }
    for (const [resource, perWorkerAmount] of inputEntries) {
      const amount = workersAbleToWork * perWorkerAmount;
      if (amount > 0) inputs[resource] = amount;
    }

    const inputStatus = workersAbleToWork >= workerCount
      ? "ok"
      : workersAbleToWork > 0
        ? "partialInputs"
        : "idleNoInputs";
    const cycle = {
      checkedFood: checkFood,
      foodStatus,
      inputStatus,
      limitingInputs,
      workersAbleToWork,
      food,
      inputs,
      production,
    };
    if (workersAbleToWork <= 0 || !workerData.produces) return cycle;

    const efficiency = this.getWorkerEfficiency(foodStatus);
    // compute total production with:
    // - food efficiency
    // - diminishing returns
    // - prestige multiplier
    // - specialization bonuses
    // - grain perk bonus
    // - era-mastery perks (×1.5 per applicable mastery)
    // - chainBonus perk (workers with consumes)
    // - soft cap penalty (yield drops to capPenalty above cap)
    const pm = this.gameManager?.systems?.prestigeManager;
    const prestigeMult = pm?.getMultiplier() || 1;
    const diminishFactor = this.getDiminishingReturnsFactor(workerType);
    const grainMult = pm?.getGrainMultiplier() || 1;
    const chainMult = pm?.getChainBonusMultiplier(workerData) || 1;
    const workerSpecMult =
      this.gameManager?.getWorkerSpecializationMultiplier(workerType) || 1;

    for (const [resource, basePerWorker] of Object.entries(
      workerData.produces,
    )) {
      const specMult =
        this.gameManager?.getSpecializationMultiplier(resource) || 1;
      let resourceMult = 1.0;
      if (resource === "grain") resourceMult *= grainMult;
      const masteryMult = pm?.getMasteryMultiplier(resource) || 1;
      const capMult = this.getSoftCapMultiplier(resource, getResource);

      const total =
        basePerWorker *
        workersAbleToWork *
        efficiency *
        diminishFactor *
        prestigeMult *
        workerSpecMult *
        specMult *
        resourceMult *
        masteryMult *
        chainMult *
        capMult *
        this.gameState.getEfficiencyMultiplier(resource);
      const prevRemainder = this.productionRemainders[resource] || 0;
      const combined = prevRemainder + total;
      const whole = Math.floor(combined);
      production[resource] = { whole, remainder: combined - whole, yield: total };
    }
    return cycle;
  }

  recordAchievementProgress(workerType, workerData, checkedFood, elapsed) {
    const progress = this.gameState.data.achievementProgress;
    const status = this.getFoodStatus(workerType);
    const fullySupplied = workerData.consumes && workerData.produces &&
      status === "wellFed" && this.inputStatusByWorker[workerType] === "ok";
    const justFed = checkedFood && status === "wellFed";
    const tracked = progress.workers[workerType] ?? { fedChainMs: null, starved: false };

    if (checkedFood && status === "starving") tracked.starved = true;
    if (justFed && tracked.starved) {
      progress.starvationRecovered = true;
      tracked.starved = false;
    }

    if (!fullySupplied) {
      tracked.fedChainMs = null;
    } else if (tracked.fedChainMs !== null || justFed) {
      tracked.fedChainMs = tracked.fedChainMs === null ? 0 : tracked.fedChainMs + elapsed;
      progress.longestFedChainMs = Math.max(progress.longestFedChainMs ?? 0, tracked.fedChainMs);
    }

    if (tracked.starved || tracked.fedChainMs !== null) {
      progress.workers[workerType] = tracked;
    } else {
      delete progress.workers[workerType];
    }
  }

  /**
   * Food each support resource can give up. Most pools share resources with
   * the era's advancement cost, so upkeep stops at that amount instead of
   * quietly eating the player's progress towards the next era.
   */
  getSpareFood(pool) {
    const reserved = this.getCurrentEraData()?.advancementCost || {};
    return Object.fromEntries(
      pool.map((res) => [
        res,
        Math.max(0, this.gameState.getResource(res) - (reserved[res] || 0)),
      ]),
    );
  }

  /**
   * Soft cap multiplier for a resource. Returns 1 when below cap, capPenalty
   * (default 0.25) above cap. Cap scales with pop and workers-in-era.
   */
  getSoftCapMultiplier(resource, getResource = (key) => this.gameState.getResource(key)) {
    const effectiveCap = this.getEffectiveSoftCap(resource, getResource("population"));
    if (effectiveCap === null) return 1.0;

    const current = getResource(resource) || 0;
    if (current >= effectiveCap) return config.softCaps.capPenalty || 0.25;
    return 1.0;
  }

  /**
   * Current soft-cap threshold for a resource, or null when uncapped.
   */
  getEffectiveSoftCap(resource, population = this.gameState.getResource("population")) {
    const cfg = config.softCaps;
    if (!cfg?.enabled) return null;

    const eraIdx = config.resourceEra?.[resource];
    if (eraIdx === undefined) return null;

    const baseCap = cfg.base?.[eraIdx];
    if (!baseCap) return null;

    const pop = population || 1;
    const popMult = 1 + Math.log10(1 + pop) * (cfg.popFactor || 0);

    // count workers in the era of THIS resource (so resources scale with
    // their own era's labor force)
    let workersInEra = 0;
    const eraKey = config.eraOrder[eraIdx];
    const eraData = config.eraData?.[eraKey];
    if (eraData?.workers) {
      for (const w of eraData.workers) {
        workersInEra += this.gameState.getWorkerCount(w.id) || 0;
      }
    }
    const workerMult = 1 + workersInEra * (cfg.workerFactor || 0);

    return baseCap * popMult * workerMult;
  }

  getFoodStatus(workerType) {
    return this.lastFoodStatusByWorker[workerType] || "wellFed";
  }

  startAllWorkerAutomations() {
    const gameData = this.gameState.getState();
    const currentEraData = this.getCurrentEraData();
    if (!currentEraData || !currentEraData.workers) return;

    currentEraData.workers.forEach((workerData) => {
      const workerCount = gameData.workers[workerData.id] || 0;
      if (workerCount > 0) {
        this.startWorkerAutomation(workerData.id, workerData);
      }
    });
  }

  stopAllWorkers() {
    this.workerTimers.clear();
  }

  resetRunState() {
    this.stopAllWorkers();
    this.productionRemainders = {};
    this.workCycleCounts = {};
    this.lastFoodStatusByWorker = {};
  }

  restartAllWorkers() {
    const gameData = this.gameState.getState();

    if (!this.gameManager) {
      console.warn("Cannot restart workers: GameManager not available");
      return;
    }

    const currentEraData = this.gameManager.getCurrentEraData();
    if (!currentEraData || !currentEraData.workers) return;

    this.stopAllWorkers();

    Object.entries(gameData.workers).forEach(([workerType, count]) => {
      if (count > 0) {
        const workerData = currentEraData.workers.find(
          (w) => w.id === workerType,
        );
        if (workerData) {
          this.startWorkerAutomation(workerType, workerData, {
            runImmediately: false,
          });
        }
      }
    });
  }

  getCurrentEraData() {
    if (this.gameManager && this.gameManager.getCurrentEraData) {
      return this.gameManager.getCurrentEraData();
    }
    const gameData = this.gameState.getState();
    const currentEra = gameData.currentEra;
    return config.eraData?.[currentEra] || config.eraData?.paleolithic || null;
  }

  getWorkerEfficiency(foodStatus = "wellFed") {
    const efficiencyRates = config.balance?.workerEfficiency;
    if (!efficiencyRates) return 1.0;
    return efficiencyRates[foodStatus] || 1.0;
  }

  getWorkerInfo(workerType) {
    if (!this.gameManager) return null;

    const currentEraData = this.gameManager.getCurrentEraData();
    const workerData = currentEraData?.workers?.find(
      (w) => w.id === workerType,
    );
    const gameData = this.gameState.getState();
    const count = gameData.workers[workerType] || 0;

    if (!workerData) return null;

    const diminishPct = Math.round(
      this.getDiminishingReturnsFactor(workerType) * 100,
    );

    return {
      ...workerData,
      count,
      cost: this.calculateWorkerCost(workerData.cost, count),
      canHire:
        this.gameState.canAfford(
          this.calculateWorkerCost(workerData.cost, count),
        ) && this.gameState.getAvailablePopulation() >= 1,
      availablePopulation: this.gameState.getAvailablePopulation(),
      hasAvailablePopulation: this.gameState.getAvailablePopulation() >= 1,
      requirementMet:
        !workerData.requiresUpgrade ||
        gameData.upgrades[workerData.requiresUpgrade],
      efficiencyPct: diminishPct,
      foodStatus: this.getFoodStatus(workerType),
      inputStatus: this.inputStatusByWorker[workerType] || "ok",
    };
  }

  destroy() {
    this.resetRunState();
  }
}
