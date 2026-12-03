/**
 * Offline Manager - calculates resource production while the player was away.
 *
 * Tiered rates (default; offlineMaster perk extends them):
 *   0 → fullHours:        full rate
 *   fullHours → reducedHours: reducedRate (default 0.5)
 *   beyond reducedHours:  capped (no more accrual past reducedHours)
 *
 * Click actions never run offline; only workers and population growth do.
 */

import { config } from "../core/config.js";
import { getEraIndex } from "../core/data/eras.js";

export class OfflineManager {
  constructor(gameState, persistence = gameState.persistence) {
    this.gameState = gameState;
    this.persistence = persistence;
    this.browserWindow = typeof window === "undefined" ? null : window;
    this.beforeUnloadHandler = () => this.recordLastActive();
    // pagehide also covers mobile browsers and bfcache, which skip beforeunload
    for (const event of ["beforeunload", "pagehide"]) {
      this.browserWindow?.addEventListener(event, this.beforeUnloadHandler);
    }
  }

  recordLastActive() {
    this.persistence.writeLastActive(Date.now());
  }

  /**
   * Compute effective offline seconds based on tier configuration.
   * Returns { fullSec, reducedSec } — the duration in each tier (so we can
   * apply different production rates).
   */
  splitOfflineDuration(offlineMs, offlineCfg) {
    const fullSec = Math.min(offlineMs, offlineCfg.fullHours * 3600 * 1000);
    const remainder = Math.max(0, offlineMs - fullSec);
    const reducedSec = Math.min(
      remainder,
      (offlineCfg.reducedHours - offlineCfg.fullHours) * 3600 * 1000,
    );
    return {
      fullSec: fullSec / 1000,
      reducedSec: reducedSec / 1000,
    };
  }

  /**
   * Apply offline production. Returns summary or null if nothing happened.
   */
  applyOfflineProduction(gameManager) {
    const now = Date.now();
    const savedLastActive = this.persistence.readLastActive();
    if (!savedLastActive) {
      this.persistence.writeLastActive(now);
      return null;
    }

    const lastActive = Number(savedLastActive);
    if (!Number.isFinite(lastActive) || lastActive <= 0 || lastActive > now) {
      this.persistence.writeLastActive(now);
      return null;
    }

    const savedAt = this.gameState.data.lastSave || lastActive;
    const productionStart = Math.max(lastActive, savedAt);
    const offlineMs = now - productionStart;
    this.persistence.writeLastActive(now);
    const eventManager = gameManager.systems?.eventManager;
    // a close timestamp can be newer than the save that supplied the event timers
    eventManager?.advanceTime(productionStart - savedAt);
    if (offlineMs < 60000) {
      eventManager?.advanceTime(offlineMs);
      return null;
    }

    const pm = gameManager.systems?.prestigeManager;
    const offlineCfg = pm?.getOfflineConfig() || {
      fullHours: 8,
      reducedHours: 24,
      reducedRate: 0.5,
      rateMult: 1.0,
    };

    const { fullSec, reducedSec } = this.splitOfflineDuration(
      offlineMs,
      offlineCfg,
    );
    const produced = {};
    if (eventManager && (this.gameState.data.events.pending || this.gameState.data.events.active)) {
      eventManager.advanceTime(fullSec * 1000, (elapsed) => {
        this.produce(gameManager, elapsed / 1000, offlineCfg, produced);
      });
      eventManager.advanceTime(reducedSec * 1000, (elapsed) => {
        this.produce(gameManager, elapsed / 1000 * offlineCfg.reducedRate, offlineCfg, produced);
      });
      eventManager.advanceTime(Math.max(0, offlineMs - (fullSec + reducedSec) * 1000));
    } else {
      eventManager?.advanceTime(offlineMs);
      this.produce(gameManager, fullSec + reducedSec * offlineCfg.reducedRate, offlineCfg, produced);
    }

    return { offlineMinutes: Math.floor(offlineMs / 60000), produced };
  }

  produce(gameManager, totalEffectiveSec, offlineCfg, produced) {
    const eraData = gameManager.getCurrentEraData();
    if (!eraData?.workers || totalEffectiveSec <= 0) return;

    const gameData = this.gameState.getState();
    const pm = gameManager.systems?.prestigeManager;
    const prestigeMult = pm?.getMultiplier() || 1;
    const rateMult = offlineCfg.rateMult || 1.0;

    eraData.workers.forEach((workerData) => {
      const count = gameData.workers[workerData.id] || 0;
      if (count <= 0 || !workerData.produces) return;

      const wm = gameManager.systems?.workerManager;
      const interval =
        wm?.getEffectiveInterval(workerData) || workerData.interval || 10000;
      const cyclesPerSec = 1000 / interval;
      // Offline rate perks speed up complete work cycles, including their
      // input use; treating the boost as output-only would create free yield.
      let totalCycles = totalEffectiveSec * cyclesPerSec * rateMult;

      // Chain workers must have their inputs just as they do while online.
      // Cap the simulated cycles before producing anything; the old flow
      // produced a full offline haul first and only then consumed whatever
      // inputs happened to be available, allowing output from nothing.
      if (workerData.consumes) {
        for (const [resource, perWorkerCycle] of Object.entries(
          workerData.consumes,
        )) {
          const available = this.gameState.getResource(resource);
          const requiredPerCycle = perWorkerCycle * count;
          if (requiredPerCycle > 0) {
            totalCycles = Math.min(totalCycles, available / requiredPerCycle);
          }
        }
      }
      // A fleet may run a partial interval when only some workers have inputs,
      // but an individual worker cannot perform a fractional work cycle.
      const workerCycles = Math.floor(totalCycles * count);
      totalCycles = workerCycles / count;
      if (totalCycles <= 0) return;

      const workerSpecMult =
        gameManager?.getWorkerSpecializationMultiplier(workerData.id) || 1;
      const diminishMult = wm?.getDiminishingReturnsFactor(workerData.id) || 1;
      const chainMult = pm?.getChainBonusMultiplier(workerData) || 1;
      Object.entries(workerData.produces).forEach(
        ([resource, basePerWorker]) => {
          const masteryMult = pm?.getMasteryMultiplier(resource) || 1;
          const specializationMult =
            gameManager?.getSpecializationMultiplier(resource) || 1;
          // same upgrade efficiency stack live workers get (WorkerManager parity)
          const efficiencyMult =
            this.gameState.getEfficiencyMultiplier(resource);
          const grainMult =
            resource === "grain" ? pm?.getGrainMultiplier() || 1 : 1;
          const nominalAmount =
            basePerWorker *
            count *
            totalCycles *
            prestigeMult *
            workerSpecMult *
            diminishMult *
            specializationMult *
            masteryMult *
            efficiencyMult *
            grainMult *
            chainMult;
          const effectiveCap = wm?.getEffectiveSoftCap?.(resource);
          let cappedAmount = nominalAmount;
          if (Number.isFinite(effectiveCap)) {
            const current = this.gameState.getResource(resource);
            const penalty = config.softCaps?.capPenalty || 0.25;
            const fullRateRoom = Math.max(0, effectiveCap - current);
            const fullRateAmount = Math.min(nominalAmount, fullRateRoom);
            cappedAmount =
              fullRateAmount + (nominalAmount - fullRateAmount) * penalty;
          } else {
            cappedAmount *= wm?.getSoftCapMultiplier(resource) ?? 1;
          }
          const amount = Math.floor(cappedAmount);
          if (amount > 0) {
            const before = this.gameState.getResource(resource);
            this.gameState.addResource(resource, amount);
            const actual = this.gameState.getResource(resource) - before;
            if (actual > 0) {
              produced[resource] = (produced[resource] || 0) + actual;
            }
          }
        },
      );

      // Consume exactly the inputs for the cycles that were actually possible.
      if (workerData.consumes) {
        for (const [resource, perCycle] of Object.entries(
          workerData.consumes,
        )) {
          const total = perCycle * count * totalCycles;
          if (total > 0) {
            this.gameState.addResource(resource, -total);
          }
        }
      }
    });

    // population growth while offline (up to cap)
    this.applyOfflinePopulation(gameManager, totalEffectiveSec);
  }

  /**
   * Grow population over the offline duration, clamped to era cap.
   */
  applyOfflinePopulation(gameManager, seconds) {
    const data = this.gameState.data;
    const currentEra = data.currentEra;
    const eraIdx = getEraIndex(currentEra);
    const maxPop =
      gameManager.getPopulationCapacity?.(currentEra) ||
      config.balance?.maxPopulationPerEra?.[currentEra] ||
      50;
    const currentPop = this.gameState.getResource("population");
    if (currentPop <= 0) {
      this.gameState.addResource("population", 1);
      return;
    }
    if (currentPop >= maxPop) return;

    const growthCfg = config.balance.populationGrowth;
    const baseRate = growthCfg.baseRate || 0.025;
    const perCapitaRate = growthCfg.perCapitaRate || 0.003;
    const eraScaling = growthCfg.eraScaling || 0.18;
    const perSec =
      (baseRate + currentPop * perCapitaRate) * (1 + eraIdx * eraScaling);

    let mult = 1.0;
    if (this.gameState.hasUpgrade("clothing")) mult *= growthCfg.clothingBonus;
    if (this.gameState.hasUpgrade("shelterBuilding"))
      mult *= growthCfg.shelterBonus;
    if (this.gameState.hasUpgrade("civilEngineering") && eraIdx >= 4)
      mult *= growthCfg.aqueductBonus;
    if (this.gameState.hasUpgrade("classicalMedicine") && eraIdx >= 4)
      mult *= growthCfg.medicineBonus;
    const pm = gameManager.systems?.prestigeManager;
    if (pm) mult *= pm.getPopulationGrowthMultiplier();

    const capacityPressure = Math.max(0, 1 - currentPop / maxPop);
    const foodFactor =
      gameManager.getPopulationFoodFactor?.(currentPop, eraIdx) ?? 1;
    const workerLoadFactor =
      gameManager.getPopulationWorkerLoadFactor?.(currentPop) ?? 1;
    const growth =
      perSec *
      capacityPressure *
      foodFactor *
      workerLoadFactor *
      mult *
      this.gameState.getEventProductionMultiplier("population") *
      seconds;
    const newPop = Math.min(currentPop + growth, maxPop);
    const actualGrowth = newPop - currentPop;
    if (actualGrowth > 0)
      this.gameState.addResource("population", actualGrowth);
  }

  destroy() {
    for (const event of ["beforeunload", "pagehide"]) {
      this.browserWindow?.removeEventListener(event, this.beforeUnloadHandler);
    }
  }
}
