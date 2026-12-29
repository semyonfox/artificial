
import { GameState } from "./core/GameState.js";
import { BrowserSaveAdapter } from "./core/BrowserSaveAdapter.js";
import { ResourceManager } from "./systems/ResourceManager.js";
import { WorkerManager } from "./systems/WorkerManager.js";
import { EventManager } from "./systems/EventManager.js";
import { OfflineManager } from "./systems/OfflineManager.js";
import { AchievementManager } from "./systems/AchievementManager.js";
import { PrestigeManager } from "./systems/PrestigeManager.js";
import { ProgressionValidator } from "./systems/ProgressionValidator.js";
import { TradeRouteManager } from "./systems/TradeRouteManager.js";
import { WonderManager } from "./systems/WonderManager.js";
import { performPrestige } from "./systems/performPrestige.js";
import { calculatePopulationGrowth } from "./systems/populationGrowth.js";
import { exportSave, importSave, restoreImportBackup } from "./systems/saveTransfer.js";
import {
  chooseCivSpecialization,
  chooseSpecialization,
  getSpecializationMultiplier,
} from "./systems/specializations.js";
import { config } from "./core/config.js";
import { getNextEra } from "./core/data/eras.js";
import { ERA_STARTER_PACKS } from "./core/data/starterPacks.js";
import { upgradeMessages } from "./core/data/upgradeMessages.js";
import {
  formatResourceList,
  getPopulationSupportResources,
  getUpgradeCost,
} from "./core/resourceUtils.js";

export class GameManager {
  constructor(persistence = new BrowserSaveAdapter()) {
    this.persistence = persistence;
    this.initialized = false;
    this.systems = {};
    this.gameLoopId = null;
    this.lastUpdateTime = performance.now();
    this.gameState = null;

    this.eraCheckAccum = 0;
    this.validateAccum = 0;

    this.eraAdvanceNotified = false;

    this.store = null;
    this.pendingNotifications = [];
    this.pendingLogEntries = [];

    this.actionCooldowns = new Map();
    this.actionCooldownTimers = new Map();

    this.initPromise = this.initialize();
  }

  async initialize() {
    try {
      try {
        new ProgressionValidator().runAndReport();
      } catch (e) {
        console.warn("progression validator threw:", e);
      }

      this.gameState = new GameState(this.persistence);

      // rejected saves must stay untouched until the player chooses recovery
      let rawSave;
      try {
        rawSave = this.persistence.readSave();
      } catch {
        this.startupIssue = 'storage';
        throw new Error('Save storage is unavailable');
      }
      if (rawSave !== null && rawSave !== undefined) {
        this.rejectedSave = rawSave;
        try {
          this.gameState.loadParsedSave(JSON.parse(rawSave));
        } catch {
          this.startupIssue = 'save';
          throw new Error('Stored save could not be loaded');
        }
        this.rejectedSave = null;
      }

      this.initializeSystems();

      this.connectSystems();

      this.setupEventListeners();

      this.startGameLoop();

      const offlineResult =
        this.systems.offlineManager.applyOfflineProduction(this);
      if (offlineResult) {
        const resourceText = formatResourceList(offlineResult.produced, undefined, Math.round);
        this.logGameEvent({ name: 'Offline production', description: `Away ${offlineResult.offlineMinutes} minutes. Workers produced: ${resourceText || 'nothing; check support and inputs'}.` });
        this.showNotification(
          `Welcome back! (${offlineResult.offlineMinutes}m away) Workers produced: ${resourceText}`,
          "success",
          6000,
        );
      }

      this.restartWorkerAutomation();

      this.initialized = true;
    } catch (error) {
      console.error("Failed to initialize game:", error);
      throw error;
    }
  }

  initializeSystems() {
    this.systems.resourceManager = new ResourceManager(this.gameState);
    this.systems.workerManager = new WorkerManager(this.gameState);
    this.systems.eventManager = new EventManager(this.gameState);

    this.systems.offlineManager = new OfflineManager(
      this.gameState,
      this.persistence,
    );
    this.systems.achievementManager = new AchievementManager(this.gameState);
    this.systems.prestigeManager = new PrestigeManager(this.gameState);

    this.systems.tradeRouteManager = new TradeRouteManager(this.gameState);
    this.systems.wonderManager = new WonderManager(this.gameState);
  }

  connectSystems() {
    this.systems.workerManager.setGameManager(this);
    this.systems.resourceManager.setGameManager(this);
    this.systems.eventManager.setGameManager(this);
    this.systems.achievementManager.setGameManager(this);
    this.systems.tradeRouteManager.setGameManager(this);
    this.systems.wonderManager.setGameManager(this);
  }

  setStore(store) {
    this.store = store;
    this.flushPendingPresentation();
  }

  flushPendingPresentation() {
    if (!this.store) return;

    const notifications = this.pendingNotifications.splice(0);
    notifications.forEach(({ message, type, duration }) => {
      this.store.showNotification(message, type, duration);
    });

    const logEntries = this.pendingLogEntries.splice(0);
    logEntries.forEach(({ event, isDisaster }) => {
      if (isDisaster) {
        this.store.logDisaster(event);
      } else {
        this.store.logEvent(event);
      }
    });
  }

  showNotification(message, type = "success", duration = 2000) {
    if (this.store) {
      this.store.showNotification(message, type, duration);
    } else {
      this.pendingNotifications.push({ message, type, duration });
    }
  }

  logGameEvent(event) {
    if (this.store) {
      this.store.logEvent(event);
    } else {
      this.pendingLogEntries.push({ event, isDisaster: false });
    }
  }

  logGameDisaster(event) {
    if (this.store) {
      this.store.logDisaster(event);
    } else {
      this.pendingLogEntries.push({ event, isDisaster: true });
    }
  }

  setupEventListeners() {
    for (const event of ["progressionChange", "eraAdvancement", "tradeRouteEstablished", "wonderBuilt", "prestigeChange"]) {
      this.gameState.addListener(event, () => {
        this.systems.achievementManager?.checkAchievements();
      });
    }

    // ADR-0001
    this.autoSaveInterval = setInterval(() => {
      if (this.gameState && this.gameState.data.settings.autoSave) {
        const saved = this.gameState.save();
        if (!saved && !this.autoSaveFailed) {
          this.showNotification('Autosave failed. Your previous save is unchanged. Export this run to keep a copy.', 'error');
          this.logGameEvent({ name: 'Autosave failed', description: 'Export this run to keep a copy, then check browser storage.' });
        }
        this.autoSaveFailed = !saved;
      }
      this.systems.offlineManager?.recordLastActive();
    }, config.storage.autoSaveInterval);
  }

  startGameLoop() {
    const gameLoop = (currentTime) => {
      const deltaTime = currentTime - this.lastUpdateTime;
      this.lastUpdateTime = currentTime;

      this.update(deltaTime);
      this.gameLoopId = requestAnimationFrame(gameLoop);
    };

    this.gameLoopId = requestAnimationFrame(gameLoop);
  }

  update(deltaTime) {
    if (!this.initialized) return;

    this.gameState.data.totalPlayTime += deltaTime;

    if (this.systems.achievementManager) {
      this.systems.achievementManager.update(deltaTime);
    }

    // modulo rather than subtraction so a long frame after a background tab
    // runs each periodic task once, not once per frame until it catches up
    this.eraCheckAccum += deltaTime;
    if (this.eraCheckAccum >= 10000) {
      this.eraCheckAccum %= 10000;
      this.checkEraAdvancement();
    }

    this.validateAccum += deltaTime;
    if (this.validateAccum >= 5000) {
      this.validateAccum %= 5000;
      this.gameState.validate();
    }

    let remainingProductionMs = Math.min(deltaTime, 5 * 60 * 1000);
    this.systems.eventManager.update(deltaTime, (elapsed) => {
      const productionMs = Math.min(elapsed, remainingProductionMs);
      if (productionMs > 0) {
        this.systems.workerManager?.update(productionMs);
        this.systems.tradeRouteManager?.update(productionMs);
        remainingProductionMs -= productionMs;
      }
      this.updatePopulationGrowth(elapsed);
    });
  }

  doClickAction(action) {
    if (!action || this.isActionOnCooldown(action.id)) return null;

    const result = this.systems.resourceManager.performClickAction(action);
    if (result) {
      if (!result.failed) {
        this.recordManualAction(1);
      }
      this.startActionCooldown(action);
    }
    return result;
  }

  getCurrentActionViews() {
    const actions = this.getCurrentEraData()?.actions || [];
    return actions
      .filter(
        (action) =>
          !action.requiresUpgrade ||
          this.gameState.hasUpgrade(action.requiresUpgrade),
      )
      .map((action) => {
        const cooldownRemaining = this.getActionCooldownRemaining(action.id);
        return {
          ...action,
          ...this.systems.resourceManager.getActionGains(action),
          canAfford:
            !action.consumes || this.gameState.canAfford(action.consumes),
          cooldownMs: action.cooldown || 1000,
          cooldownRemaining,
          isOnCooldown: cooldownRemaining > 0,
        };
      });
  }

  getActionCooldownRemaining(actionId) {
    const expiresAt = this.actionCooldowns.get(actionId);
    if (!expiresAt) return 0;

    const remaining = Math.max(0, expiresAt - Date.now());
    if (remaining === 0) {
      this.actionCooldowns.delete(actionId);
      this.clearActionCooldownTimer(actionId);
    }
    return remaining;
  }

  isActionOnCooldown(actionId) {
    return this.getActionCooldownRemaining(actionId) > 0;
  }

  startActionCooldown(action) {
    const cooldownMs = action.cooldown || 1000;
    if (!action.id || cooldownMs <= 0) return;

    const expiresAt = Date.now() + cooldownMs;
    this.actionCooldowns.set(action.id, expiresAt);
    this.clearActionCooldownTimer(action.id);
    this.actionCooldownTimers.set(
      action.id,
      setTimeout(() => {
        if (this.actionCooldowns.get(action.id) !== expiresAt) return;
        this.actionCooldowns.delete(action.id);
        this.actionCooldownTimers.delete(action.id);
        this.gameState?.notifyListeners("actionCooldownChange", {
          actionId: action.id,
        });
      }, cooldownMs),
    );
    this.gameState?.notifyListeners("actionCooldownChange", {
      actionId: action.id,
    });
  }

  clearActionCooldownTimer(actionId) {
    const timer = this.actionCooldownTimers.get(actionId);
    if (timer) clearTimeout(timer);
    this.actionCooldownTimers.delete(actionId);
  }

  clearActionCooldowns() {
    this.actionCooldownTimers.forEach((timer) => clearTimeout(timer));
    this.actionCooldownTimers.clear();
    this.actionCooldowns.clear();
  }

  hireWorker(workerType) {
    return this.systems.workerManager.hireWorker(workerType);
  }

  buyUpgrade(upgradeId) {
    const currentEraData = this.getCurrentEraData();
    const upgrade = currentEraData.upgrades.find((u) => u.id === upgradeId);

    if (!upgrade) {
      this.showNotification("Upgrade not found", "error");
      return false;
    }

    if (this.gameState.hasUpgrade(upgradeId)) {
      this.showNotification("Upgrade already purchased", "info");
      return false;
    }

    if (
      upgrade.requiresUpgrade &&
      !this.gameState.hasUpgrade(upgrade.requiresUpgrade)
    ) {
      this.showNotification(
        `Requires ${upgrade.requiresUpgrade} first`,
        "error",
      );
      return false;
    }

    const adjustedCost = getUpgradeCost(upgrade, this.systems.prestigeManager);

    if (!this.gameState.canAfford(adjustedCost)) {
      this.showNotification("Cannot afford upgrade", "error");
      return false;
    }

    if (this.gameState.spendResources(adjustedCost)) {
      this.gameState.unlockUpgrade(upgradeId);
      const announcement = upgradeMessages[upgradeId];
      if (announcement) this.showNotification(announcement.message, announcement.type, 4000);
      this.showNotification(`Purchased ${upgrade.name}!`, "success");
      return true;
    }

    return false;
  }

  chooseSpecialization(eraKey, specId) {
    return chooseSpecialization(this, eraKey, specId);
  }

  chooseCivSpecialization(eraKey, civId) {
    return chooseCivSpecialization(this, eraKey, civId);
  }

  getSpecializationMultiplier(resource) {
    let mult = getSpecializationMultiplier(this.gameState.data, resource);

    if (this.systems.tradeRouteManager) {
      mult *= this.systems.tradeRouteManager.getRouteMultiplier(resource);
    }

    if (this.systems.wonderManager) {
      mult *= this.systems.wonderManager.getWonderMultiplier(resource);
    }

    return mult;
  }

  getWorkerSpecializationMultiplier(workerType) {
    return getSpecializationMultiplier(this.gameState.data, workerType);
  }

  establishTradeRoute(routeId) {
    return this.systems.tradeRouteManager?.establishRoute(routeId) || false;
  }

  buildWonder(wonderId) {
    return this.systems.wonderManager?.buildWonder(wonderId) || false;
  }

  getAvailableTradeRoutes() {
    return this.systems.tradeRouteManager?.getAvailableRoutes() || [];
  }

  getAvailableWonders() {
    return this.systems.wonderManager?.getAvailableWonders() || [];
  }

  getBuiltWonders() {
    return this.systems.wonderManager.getBuiltWonders();
  }

  recordManualAction(amount = 1) {
    if (this.gameState && this.gameState.data) {
      return this.gameState.recordClickAction(amount);
    }
    return 0;
  }

  getPopulationSupportResources() {
    return getPopulationSupportResources(this.gameState.data.currentEra);
  }

  updatePopulationGrowth(deltaTime) {
    const growth = this.calculatePopulationGrowth(deltaTime);
    if (growth > 0) this.gameState.addResource("population", growth);
  }

  calculatePopulationGrowth(deltaTime, upgrades) {
    return calculatePopulationGrowth(this, deltaTime, upgrades);
  }

  saveGame() {
    try {
      const success = this.gameState.save();
      if (success) {
        this.showNotification("Game saved successfully!", "success");
      } else {
        this.showNotification("Failed to save game", "error");
      }
      return success;
    } catch (error) {
      console.error("Save game error:", error);
      this.showNotification("Error saving game", "error");
      return false;
    }
  }

  loadGame() {
    try {
      const success = this.gameState.load();
      if (success) {
        this.clearActionCooldowns();
        this.systems.workerManager.resetRunState();
        this.showNotification("Game loaded successfully!", "success");
        this.restartWorkerAutomation();
      } else {
        this.showNotification("No saved game found", "warning");
      }
      return success;
    } catch (error) {
      console.error("Load game error:", error);
      this.showNotification("Error loading game", "error");
      return false;
    }
  }

  resetGame() {
    if (
      this.persistence.confirm(
        "Reset all progress, including prestige points and perks, achievements, wonders, paths, trade routes, the local save and pre-import backup? Export first to keep a copy. This cannot be undone.",
      )
    ) {
      try {
        this.systems.workerManager?.resetRunState();
        this.clearActionCooldowns();

        this.gameState.reset({ preserveWonders: false });

        this.persistence.removeSave();
        this.persistence.removeLastActive();
        this.persistence.removeImportBackup();
        this.importBackupAvailable = false;

        this.restartWorkerAutomation();

        this.showNotification("Game reset successfully!", "info");
        return true;
      } catch (error) {
        console.error("Reset game error:", error);
        this.showNotification("Error resetting game", "error");
        return false;
      }
    }
    return false;
  }

  performPrestige() {
    return performPrestige(this);
  }

  purchasePrestigePerk(perkId) {
    const purchased =
      this.systems.prestigeManager?.purchasePerk(perkId) || false;
    if (purchased) {
      const perk = this.systems.prestigeManager.getTalentTree().find(perk => perk.id === perkId);
      this.showNotification(`${perk?.name || "Perk"} purchased!`, "success");
    }
    return purchased;
  }

  exportSave() {
    return exportSave(this);
  }

  importSave(encoded) {
    return importSave(this, encoded);
  }

  restoreImportBackup() {
    return restoreImportBackup(this);
  }

  // the store reads this on every sync, so storage is only parsed when the backup changes
  hasImportBackup() {
    this.importBackupAvailable ??= Boolean(this.persistence.readImportBackup()?.saveData);
    return this.importBackupAvailable;
  }

  stopAllSystems() {
    if (this.systems.workerManager) {
      this.systems.workerManager.stopAllWorkers();
    }

    this.systems.offlineManager?.destroy();
    this.clearActionCooldowns();

    if (this.gameLoopId) {
      cancelAnimationFrame(this.gameLoopId);
      this.gameLoopId = null;
    }
  }

  restartWorkerAutomation() {
    if (this.systems.workerManager) {
      this.systems.workerManager.restartAllWorkers();
    }
  }

  getCurrentEraData() {
    const currentEra = this.gameState.data.currentEra;
    return config.eraData[currentEra] || config.eraData.paleolithic;
  }

  checkEraAdvancement() {
    const canAdvance = this.gameState.canAdvanceEra();

    if (canAdvance && !this.eraAdvanceNotified) {
      const currentEra = this.gameState.data.currentEra;
      const nextEra = this.getNextEra(currentEra);

      if (nextEra) {
        this.showNotification(
          `🌟 Ready to advance to ${config.eraData[nextEra]?.name || nextEra}!`,
          "info",
          5000,
        );
        this.eraAdvanceNotified = true;
      }
    } else if (!canAdvance) {
      this.eraAdvanceNotified = false;
    }
  }

  getNextEra(currentEra) {
    return getNextEra(currentEra);
  }

  advanceEra(nextEra = this.getNextEra(this.gameState.data.currentEra)) {
    if (!nextEra) {
      this.showNotification("You are already in the final era!", "warning");
      return false;
    }

    if (!this.gameState.setEra(nextEra)) {
      this.showNotification(
        "Requirements not met for era advancement",
        "error",
      );
      return false;
    }

    this.clearActionCooldowns();

    this.eraAdvanceNotified = false;

    this.onEraTransition(nextEra);
    this.systems.eventManager.resolveDefault();

    const eraInfo = config.eraData[nextEra];
    this.showNotification(
      `Entered the ${eraInfo?.name || nextEra}! ${eraInfo?.description || ""}`,
      "success",
      10000,
    );
    this.logGameEvent({
      name: `Entered ${eraInfo?.name || nextEra}`,
      description:
        eraInfo?.description || "Civilization advanced to a new era.",
    });

    this.restartWorkerAutomation();

    return true;
  }

  onEraTransition(toEra) {
    const starterPack = ERA_STARTER_PACKS[toEra];
    if (!starterPack) return;

    const starterPackMult = config.balance.eraStarterPackMultiplier;
    Object.entries(starterPack).forEach(([resource, amount]) => {
      this.gameState.addResource(
        resource,
        Math.max(1, Math.floor(amount * starterPackMult)),
      );
    });
  }

  destroy() {
    try {
      this.stopAllSystems();

      this.gameState?.removeAllListeners();

      if (this.autoSaveInterval) {
        clearInterval(this.autoSaveInterval);
        this.autoSaveInterval = null;
      }

      this.gameState = null;
      this.systems = {};
      this.store = null;
      this.pendingNotifications = [];
      this.pendingLogEntries = [];
      this.initialized = false;
    } catch (error) {
      console.error("Error destroying GameManager:", error);
    }
  }
}
