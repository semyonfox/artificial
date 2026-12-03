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
   * Split offline time in milliseconds into the full and reduced tiers.
   */
  splitOfflineDuration(offlineMs, offlineCfg) {
    const fullMs = Math.min(offlineMs, offlineCfg.fullHours * 3600 * 1000);
    const remainder = Math.max(0, offlineMs - fullMs);
    const reducedMs = Math.min(
      remainder,
      (offlineCfg.reducedHours - offlineCfg.fullHours) * 3600 * 1000,
    );
    return { fullMs, reducedMs };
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

    const { fullMs, reducedMs } = this.splitOfflineDuration(
      offlineMs,
      offlineCfg,
    );
    const produced = {};
    const workerManager = gameManager.systems.workerManager;
    const timers = (gameManager.getCurrentEraData()?.workers || [])
      .filter(({ id }) => this.gameState.getWorkerCount(id) > 0)
      .map((worker) => {
        const interval = workerManager.getEffectiveInterval(worker);
        return { worker, interval, nextCycleAt: interval };
      });
    const rateMult = offlineCfg.rateMult || 1;
    let workerElapsedMs = 0;
    const produce = (effectiveMs) => {
      if (effectiveMs <= 0) return;
      workerElapsedMs += effectiveMs * rateMult;
      this.produce(workerManager, timers, workerElapsedMs, produced);
      this.applyOfflinePopulation(gameManager, effectiveMs / 1000);
    };
    if (eventManager && (this.gameState.data.events.pending || this.gameState.data.events.active)) {
      eventManager.advanceTime(fullMs, produce);
      eventManager.advanceTime(reducedMs, (elapsed) => {
        produce(elapsed * offlineCfg.reducedRate);
      });
      eventManager.advanceTime(Math.max(0, offlineMs - fullMs - reducedMs));
    } else {
      eventManager?.advanceTime(offlineMs);
      produce(fullMs + reducedMs * offlineCfg.reducedRate);
    }

    return { offlineMinutes: Math.floor(offlineMs / 60000), produced };
  }

  produce(workerManager, timers, workerElapsedMs, produced) {
    // keep the working balances in memory until this event slice ends
    const { getStock, stocks } = workerManager.createCycleResources();
    const populationCap = this.gameState.getPopulationCapacity();
    const foodInterval = workerManager.getFoodCycleInterval();
    const producingStocks = [];
    const invalid = new Set();
    const active = [];
    for (const timer of timers) {
      const { worker } = timer;
      const { id } = worker;
      if (timer.nextCycleAt > workerElapsedMs || this.gameState.getWorkerCount(id) === 0) continue;
      active.push({
        timer,
        cycle: workerManager.prepareWorkerCycle(id, worker, getStock),
        cyclesUntilFeeding: workerManager.getCyclesUntilFeeding(id),
        count: workerManager.workCycleCounts[id] || 0,
      });
    }
    for (const stock of stocks.values()) {
      stock.lifetime = this.gameState.getLifetimeProduced(stock.resource);
      stock.produced = null;
    }

    // keep due cycles in order so workers can use food and inputs from earlier cycles
    while (true) {
      let due = null;
      let nextCycleAt = Infinity;
      for (const entry of active) {
        const next = entry.timer.nextCycleAt;
        if (next >= nextCycleAt) continue;
        due = entry;
        nextCycleAt = next;
      }
      if (!due || nextCycleAt > workerElapsedMs) break;

      const { timer, cycle } = due;
      timer.nextCycleAt += timer.interval;
      due.count++;
      const checkFood = --due.cyclesUntilFeeding === 0;
      if (checkFood) due.cyclesUntilFeeding = foodInterval;
      workerManager.calculatePreparedWorkerCycle(cycle, checkFood, cycle.foodStatus);
      if (checkFood) {
        for (let i = 0; i < cycle.foodPaidCount; i++) {
          const { stock, remaining } = cycle.foodPaid[i];
          stock.amount = remaining;
        }
      }
      for (const { stock, remaining } of cycle.inputs) stock.amount = remaining;
      if (cycle.workersAbleToWork <= 0) continue;

      for (const { stock, whole, remainder } of cycle.outputs) {
        if (!Number.isFinite(whole)) {
          // a corrupt multiplier would otherwise warn on every replayed cycle
          if (!invalid.has(stock.resource)) {
            invalid.add(stock.resource);
            console.warn(`Invalid offline production for resource ${stock.resource}:`, whole);
          }
          continue;
        }
        stock.remainder = remainder;
        if (whole === 0) continue;

        const before = stock.amount;
        const grant = stock === cycle.population.stock
          ? Math.min(whole, Math.max(0, populationCap - before))
          : whole;
        stock.amount += grant;
        if (grant > 0) {
          if (stock.produced === null) {
            stock.produced = produced[stock.resource] || 0;
            producingStocks.push(stock);
          }
          stock.produced += grant;
          stock.lifetime += grant;
        }
      }
    }

    for (const { timer: { worker: { id } }, cycle, count } of active) {
      workerManager.workCycleCounts[id] = count;
      workerManager.lastFoodStatusByWorker[id] = cycle.foodStatus;
      workerManager.inputStatusByWorker[id] = cycle.inputStatus;
    }
    // the welcome-back summary lists resources in the order they were first produced
    for (const stock of producingStocks) produced[stock.resource] = stock.produced;
    for (const { resource, amount, remainder, lifetime } of stocks.values()) {
      if (remainder !== (workerManager.productionRemainders[resource] || 0)) {
        workerManager.productionRemainders[resource] = remainder;
      }
      this.gameState.applyOfflineResourceTotal(resource, amount, lifetime);
    }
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
