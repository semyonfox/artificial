
import { config } from "./config.js";
import { getEraAdvancementCost, getMainEra } from "./data/eras.js";
import { eventRules, getEventChoice } from "./data/events.js";
import { isRecord } from "./isRecord.js";
import { migrateLegacySave } from "./legacySave.js";
import { loadAchievementProgress, loadEventState } from "./loadRunProgress.js";
import { loadTradeRoutes } from "./loadTradeRoutes.js";
import { parseAchievements, parseWonders } from "./saveUnlocks.js";
import { validateState } from "./validateState.js";
import { BrowserSaveAdapter } from "./BrowserSaveAdapter.js";

export class GameState {
  constructor(persistence = new BrowserSaveAdapter()) {
    this.persistence = persistence;
    this.data = this.createInitialState();
    this.listeners = new Map();
  }

  createInitialState() {
    return {
      schemaVersion: 2,
      currentEra: "paleolithic",
      completedBranches: [],
      gameStartTime: Date.now(),
      totalPlayTime: 0,

      resources: this.createInitialResources(),

      // ADR-0004
      lifetimeProduced: {},

      workers: {},

      upgrades: this.createInitialUpgrades(),

      progression: {
        eraProgress: 0,
        totalClicks: 0,
        totalResources: 0,
        totalWorkers: 0,
        totalUpgrades: 0,
        achievements: [],
      },

      achievementProgress: {
        workersUsed: false,
        longestFedChainMs: null,
        starvationRecovered: false,
        workers: {},
      },

      settings: {
        autoSave: true,
        notifications: true,
        soundEnabled: true,
        fastMode: false,
      },

      eraSpecializations: {},

      civSpecializations: {},

      tradeRoutes: {
        activeRoutes: [],
        routeProgress: {},
      },

      events: {
        pending: null,
        active: null,
        boons: [],
        history: [],
        checkInMs: eventRules.checkIntervalMs,
      },

      wonders: {
        built: [],
      },
    };
  }

  createInitialResources() {
    return {
      sticks: 10,
      stones: 5,
      population: 1,
    };
  }

  createInitialUpgrades() {
    const upgrades = Object.values(config.eraData).flatMap((era) => era.upgrades);
    return {
      settlement: false, // retained for older saves
      ...Object.fromEntries(upgrades.map(({ id }) => [id, false])),
    };
  }

  getState() {
    return { ...this.data };
  }

  getResource(resourceType) {
    return this.data.resources[resourceType] || 0;
  }

  // active simulation, offline replay and prestige grants use the same population cap
  getPopulationCapacity(eraKey = this.data.currentEra) {
    const caps = config.balance.maxPopulationPerEra;
    let maxPop = caps[eraKey] ?? caps[getMainEra(eraKey)] ?? 50;
    if (this.data.eraSpecializations?.industrial === "roboticAge") {
      maxPop = Math.floor(maxPop * 0.7);
    }
    return Math.max(1, maxPop);
  }

  addResource(resourceType, amount) {
    if (typeof amount !== "number" || isNaN(amount)) {
      console.warn(`Invalid amount for resource ${resourceType}:`, amount);
      return false;
    }

    const oldValue = this.data.resources[resourceType] || 0;
    let actualAmount = amount;

    if (resourceType === "population" && amount > 0) {
      const populationRoom = this.getPopulationCapacity() - oldValue;
      actualAmount = Math.min(amount, Math.max(0, populationRoom));
    }

    const newValue = Math.max(0, oldValue + actualAmount);
    if (newValue === oldValue) {
      return false;
    }

    const lifetime = actualAmount > 0
      ? this.getLifetimeProduced(resourceType) + actualAmount
      : undefined;
    return this.#applyResourceChange(resourceType, oldValue, newValue, actualAmount, lifetime);
  }

  applyOfflineResourceTotal(resourceType, newValue, lifetime) {
    if (!Number.isFinite(newValue) || !Number.isFinite(lifetime)) {
      console.warn(`Invalid offline totals for resource ${resourceType}:`, newValue, lifetime);
      return false;
    }

    const oldValue = this.getResource(resourceType);
    const produced = lifetime > this.getLifetimeProduced(resourceType) ? lifetime : undefined;
    return this.#applyResourceChange(resourceType, oldValue, newValue, newValue - oldValue, produced);
  }

  #applyResourceChange(resourceType, oldValue, newValue, amount, lifetime) {
    // production counts even when later cycles spent everything the worker made
    if (lifetime !== undefined) {
      if (!this.data.lifetimeProduced) this.data.lifetimeProduced = {};
      this.data.lifetimeProduced[resourceType] = lifetime;
    }
    if (newValue === oldValue) return false;

    if (newValue > 0) {
      this.data.resources[resourceType] = newValue;
    } else {
      delete this.data.resources[resourceType];
    }

    if (resourceType === "population" && amount < 0) {
      this.clampWorkersToPopulation();
    }

    this.notifyListeners("resourceChange", {
      resourceType,
      oldValue,
      newValue,
      amount,
    });

    return true;
  }

  getLifetimeProduced(resourceType) {
    return this.data.lifetimeProduced?.[resourceType] || 0;
  }

  canAfford(costs) {
    if (!costs || typeof costs !== "object") return true;

    return Object.entries(costs).every(([resource, amount]) => {
      return this.getResource(resource) >= amount;
    });
  }

  spendResources(costs) {
    if (!this.canAfford(costs)) return false;

    Object.entries(costs).forEach(([resource, amount]) => {
      if (resource === "population") return;
      this.addResource(resource, -amount);
    });

    return true;
  }

  getWorkerCount(workerType) {
    return this.data.workers[workerType] || 0;
  }

  getTotalWorkers() {
    return Object.values(this.data.workers).reduce(
      (sum, count) => sum + count,
      0,
    );
  }

  getAvailablePopulation() {
    return Math.max(0, Math.floor(this.getResource("population")) - this.getTotalWorkers());
  }

  ensurePopulationForWorkers() {
    const totalWorkers = this.getTotalWorkers();
    if (totalWorkers > this.getResource("population")) {
      this.addResource("population", totalWorkers - this.getResource("population"));
    }
  }

  // ADR-0003
  clampWorkersToPopulation() {
    const oldTotalWorkers = this.getTotalWorkers();
    let overflow = oldTotalWorkers - Math.floor(this.getResource("population"));
    if (overflow <= 0) return 0;

    const workerEntries = Object.entries(this.data.workers).reverse();
    let removed = 0;
    for (const [workerType, count] of workerEntries) {
      if (overflow <= 0) break;
      const reduction = Math.min(count, overflow);
      const newCount = count - reduction;
      if (newCount > 0) {
        this.data.workers[workerType] = newCount;
      } else {
        this.removeWorkerAssignment(workerType);
      }
      overflow -= reduction;
      removed += reduction;
    }

    if (removed > 0) {
      this.notifyListeners("workerChange", {
        workerType: "populationClamp",
        oldCount: oldTotalWorkers,
        newCount: oldTotalWorkers - removed,
        count: -removed,
      });
    }

    return removed;
  }

  releaseWorkersOutsideEra(eraKey = this.data.currentEra, options = {}) {
    const allowedWorkers = new Set(
      (config.eraData?.[eraKey]?.workers || []).map((worker) => worker.id),
    );
    const oldTotalWorkers = this.getTotalWorkers();
    let removed = 0;

    Object.entries(this.data.workers || {}).forEach(([workerType, count]) => {
      if (!allowedWorkers.has(workerType)) {
        removed += count;
        this.removeWorkerAssignment(workerType);
      }
    });

    if (removed > 0 && options.notify !== false) {
      this.notifyListeners("workerChange", {
        workerType: "eraTransition",
        oldCount: oldTotalWorkers,
        newCount: oldTotalWorkers - removed,
        count: -removed,
      });
    }

    return removed;
  }

  addWorker(workerType, count = 1, options = {}) {
    const oldCount = this.data.workers[workerType] || 0;
    const assignableLimit = options.allowPopulationGrant
      ? Math.max(0, this.getPopulationCapacity() - this.getTotalWorkers())
      : this.getAvailablePopulation();
    const assignableCount = count > 0
      ? Math.min(count, assignableLimit)
      : count;
    const newCount = Math.max(0, oldCount + assignableCount);
    if (newCount > 0) {
      this.data.workers[workerType] = newCount;
    } else {
      this.removeWorkerAssignment(workerType);
    }
    if (options.allowPopulationGrant) {
      this.ensurePopulationForWorkers();
    }
    const storedNewCount = this.data.workers[workerType] || 0;
    if (storedNewCount === oldCount) return false;
    if (storedNewCount > oldCount) this.data.achievementProgress.workersUsed = true;

    this.notifyListeners("workerChange", {
      workerType,
      oldCount,
      newCount: storedNewCount,
      count: storedNewCount - oldCount,
    });
    return true;
  }

  removeWorkerAssignment(workerType) {
    delete this.data.workers[workerType];
    delete this.data.achievementProgress.workers[workerType];
  }

  hasUpgrade(upgradeId) {
    return this.data.upgrades[upgradeId] === true;
  }

  unlockUpgrade(upgradeId) {
    if (Object.hasOwn(this.data.upgrades, upgradeId)) {
      const wasUnlocked = this.data.upgrades[upgradeId];
      this.data.upgrades[upgradeId] = true;

      if (!wasUnlocked) {
        this.notifyListeners("upgradeUnlocked", { upgradeId });
      }

      return true;
    }
    return false;
  }

  getEfficiencyMultiplier(resourceType, upgrades = this.data.upgrades) {
    let multiplier = 1.0;

    if (upgrades.boneTools) {
      multiplier *= 2.0;
    }

    if (upgrades.efficiency) {
      multiplier *= 1 + upgrades.efficiency * 0.1;
    }

    const resourceMults = config.efficiencyMultipliers?.[resourceType];
    if (resourceMults && typeof resourceMults === "object") {
      Object.entries(resourceMults).forEach(([upgradeId, mult]) => {
        if (upgrades[upgradeId]) {
          multiplier *= mult;
        }
      });
    }

    return multiplier * this.getEventProductionMultiplier(resourceType);
  }

  getEventProductionMultiplier(resourceType) {
    const { active, boons } = this.data.events;
    let multiplier = active ? (getEventChoice(active).modifiers[resourceType] ?? 1) : 1;
    for (const boon of boons) {
      multiplier *= getEventChoice(boon).boon[resourceType] ?? 1;
    }
    return multiplier;
  }

  canAdvanceEra(target) {
    const cost = getEraAdvancementCost(this.data.currentEra, target);
    return cost !== null && this.canAfford(cost);
  }

  setEra(newEra) {
    const oldEra = this.data.currentEra;
    const cost = getEraAdvancementCost(oldEra, newEra);
    if (!newEra || !cost || !this.spendResources(cost)) return false;

    if (getMainEra(oldEra) !== oldEra) this.data.completedBranches.push(oldEra);
    this.data.currentEra = newEra;
    this.data.progression.eraProgress = 0;
    const releasedWorkers = this.releaseWorkersOutsideEra(newEra);
    this.notifyListeners("eraAdvancement", { oldEra, newEra, releasedWorkers });
    return true;
  }

  recordClickAction(amount = 1) {
    const clickAmount = Number.isFinite(amount) ? amount : 1;
    const oldValue = this.data.progression.totalClicks || 0;
    const newValue = oldValue + clickAmount;

    this.data.progression = {
      ...this.data.progression,
      totalClicks: newValue,
    };

    this.notifyListeners("progressionChange", {
      field: "totalClicks",
      oldValue,
      newValue,
      amount: clickAmount,
    });

    return newValue;
  }

  addListener(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
  }

  removeListener(event, callback) {
    if (this.listeners.has(event)) {
      const callbacks = this.listeners.get(event);
      const index = callbacks.indexOf(callback);
      if (index > -1) {
        callbacks.splice(index, 1);
      }
    }
  }

  removeAllListeners() {
    this.listeners.clear();
  }

  notifyListeners(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach((callback) => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in ${event} listener:`, error);
        }
      });
    }
  }

  validate() {
    return validateState(this);
  }

  getSaveData() {
    this.compactRunState();
    return {
      ...this.data,
      lastSave: Date.now(),
    };
  }

  save() {
    try {
      const saveData = this.getSaveData();

      this.persistence.writeSave(saveData);
      return true;
    } catch (error) {
      console.error("Failed to save game:", error);
      return false;
    }
  }

  load() {
    try {
      const saveData = this.persistence.readSave();
      if (!saveData) return false;

      const parsedData = JSON.parse(saveData);
      return this.loadParsedSave(parsedData);
    } catch (error) {
      console.error("Failed to load game:", error);
      return false;
    }
  }

  loadParsedSave(parsedData) {
    if (!isRecord(parsedData)) {
      throw new Error("Save data must be an object");
    }

    const initial = this.createInitialState();
    const importedSchemaVersion = Number(parsedData.schemaVersion);
    if (Number.isFinite(importedSchemaVersion) && importedSchemaVersion > initial.schemaVersion) {
      throw new Error(`Unsupported save schema version: ${parsedData.schemaVersion}`);
    }

    this.data = {
      ...initial,
      schemaVersion: parsedData.schemaVersion,
      currentEra: parsedData.currentEra,
      completedBranches: parsedData.completedBranches,
      gameStartTime: parsedData.gameStartTime,
      totalPlayTime: parsedData.totalPlayTime,
      lastSave: parsedData.lastSave,
    };

    // ADR-0002
    this.data.resources = isRecord(parsedData.resources)
      ? { ...parsedData.resources }
      : { ...initial.resources };
    this.data.workers = isRecord(parsedData.workers)
      ? { ...initial.workers, ...parsedData.workers }
      : { ...initial.workers };
    this.data.upgrades = { ...initial.upgrades };
    if (isRecord(parsedData.upgrades)) {
      for (const upgradeId of Object.keys(initial.upgrades)) {
        this.data.upgrades[upgradeId] = parsedData.upgrades[upgradeId] === true;
      }
    }
    this.data.progression = isRecord(parsedData.progression)
      ? { ...initial.progression, ...parsedData.progression }
      : { ...initial.progression };
    this.data.progression.achievements = parseAchievements(this.data.progression.achievements);
    this.data.settings = isRecord(parsedData.settings)
      ? { ...initial.settings, ...parsedData.settings }
      : { ...initial.settings };

    this.data.lifetimeProduced = isRecord(parsedData.lifetimeProduced)
      ? { ...parsedData.lifetimeProduced }
      : {};
    if (!parsedData.lifetimeProduced) {
      Object.entries(this.data.resources).forEach(([r, v]) => {
        if (v > 0 && (this.data.lifetimeProduced[r] || 0) < v) {
          this.data.lifetimeProduced[r] = v;
        }
      });
    }
    if (isRecord(parsedData.prestige)) {
      this.data.prestige = {
        ...parsedData.prestige,
        // saves from before lifetime EP was tracked only have the spendable balance
        lifetimeEP: Number.isFinite(parsedData.prestige.lifetimeEP)
          ? parsedData.prestige.lifetimeEP
          : parsedData.prestige.evolutionPoints,
        purchasedPerks: Array.isArray(parsedData.prestige.purchasedPerks)
          ? parsedData.prestige.purchasedPerks.filter((id) => typeof id === "string")
          : [],
        completedEras: Array.isArray(parsedData.prestige.completedEras)
          ? parsedData.prestige.completedEras.filter((era) => typeof era === "string")
          : [],
        achievementProduction: {},
      };
      for (const { resource, lifetimeTarget } of config.achievements) {
        if (lifetimeTarget === undefined) continue;
        const amount = parsedData.prestige.achievementProduction?.[resource];
        if (Number.isFinite(amount) && amount > 0) {
          this.data.prestige.achievementProduction[resource] = Math.min(amount, lifetimeTarget);
        }
      }
    }
    if (isRecord(parsedData.eraSpecializations)) {
      this.data.eraSpecializations = { ...parsedData.eraSpecializations };
    }
    if (isRecord(parsedData.civSpecializations)) {
      this.data.civSpecializations = { ...parsedData.civSpecializations };
    }
    if (isRecord(parsedData.tradeRoutes)) {
      this.data.tradeRoutes = loadTradeRoutes(parsedData.tradeRoutes);
    }
    this.data.wonders.built = parseWonders(parsedData.wonders?.built);

    migrateLegacySave(this.data, parsedData);
    this.releaseWorkersOutsideEra(this.data.currentEra, { notify: false });

    this.validate();
    loadAchievementProgress(this, parsedData.achievementProgress);
    loadEventState(this.data.events, parsedData.events);
    this.compactRunState();

    this.notifyListeners("gameLoaded", this.data);

    return true;
  }

  reset(options = {}) {
    const { preserveWonders = true } = options;
    const preservedWonders = preserveWonders && this.data.wonders
      ? { built: [...(this.data.wonders.built || [])] }
      : { built: [] };

    this.data = this.createInitialState();
    this.data.wonders = preservedWonders;

    this.notifyListeners("gameReset", this.data);
  }

  compactRunState() {
    Object.entries(this.data.resources || {}).forEach(([resource, value]) => {
      if (!Number.isFinite(value) || value <= 0) {
        delete this.data.resources[resource];
      }
    });

    Object.entries(this.data.workers || {}).forEach(([worker, count]) => {
      if (!Number.isFinite(count) || count <= 0) {
        this.removeWorkerAssignment(worker);
      }
    });

    Object.entries(this.data.lifetimeProduced || {}).forEach(([resource, value]) => {
      if (!Number.isFinite(value) || value <= 0) {
        delete this.data.lifetimeProduced[resource];
      }
    });
  }
}
