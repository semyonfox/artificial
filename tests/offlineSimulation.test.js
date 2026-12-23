import assert from "node:assert/strict";
import test from "node:test";

import { GameState } from "../js/core/GameState.js";
import { config } from "../js/core/config.js";
import { OfflineManager } from "../js/systems/OfflineManager.js";
import { PrestigeManager } from "../js/systems/PrestigeManager.js";
import { WorkerManager } from "../js/systems/WorkerManager.js";
import { getProductionPlan } from "../src/lib/utils/productionPlanner.js";
import { createManager, withGameBrowser } from "./helpers/gameBrowser.js";

function offlineHarness(
  eraKey,
  workerId,
  { workerCount = 3, cycleStock = null, durationMs = 65_000 },
) {
  const state = new GameState();
  state.data.currentEra = eraKey;
  state.data.workers = { [workerId]: workerCount };
  state.data.resources = { population: 1 };
  const workerData = config.eraData[eraKey].workers.find(
    (w) => w.id === workerId,
  );
  if (cycleStock !== null) {
    for (const [resource, perCycle] of Object.entries(
      workerData.consumes || {},
    )) {
      state.data.resources[resource] = perCycle * workerCount * cycleStock;
    }
  }
  const persistence = {
    readLastActive: () => String(Date.now() - durationMs),
    writeLastActive: () => {},
  };
  const offline = new OfflineManager(state, persistence);
  const prestige = new PrestigeManager(state);
  const workers = new WorkerManager(state);
  const gameManager = {
    systems: { prestigeManager: prestige, workerManager: workers },
    getCurrentEraData: () => config.eraData[eraKey],
    updatePopulationGrowth: () => {},
    getSpecializationMultiplier: () => 1,
    getWorkerSpecializationMultiplier: () => 1,
  };
  return { state, offline, gameManager, workerData };
}

const OFFLINE_DURATIONS_MS = [65_000, 3 * 3_600_000, 30 * 3_600_000];

test("offline simulation never yields negative resources for any era, worker, duration, and input state", () => {
  let cases = 0;
  for (const era of config.eraOrder) {
    for (const worker of config.eraData[era].workers || []) {
      if (!worker.consumes) continue;
      for (const cycleStock of [null, 1e7]) {
        for (const durationMs of OFFLINE_DURATIONS_MS) {
          cases++;
          const label = `${era}/${worker.id}/stock=${cycleStock ?? 0}/${durationMs / 3_600_000}h`;
          const { state, offline, gameManager, workerData } = offlineHarness(
            era,
            worker.id,
            { cycleStock, durationMs },
          );

          const result = offline.applyOfflineProduction(gameManager);

          for (const [resource, value] of Object.entries(
            state.data.resources,
          )) {
            assert.ok(
              Number.isFinite(value),
              `${label}: ${resource} became non-finite`,
            );
            assert.ok(
              value >= 0,
              `${label}: ${resource} went negative (${value})`,
            );
          }
          assert.ok(
            Number.isFinite(state.getTotalWorkers()),
            `${label}: worker count non-finite`,
          );

          if (result) {
            assert.ok(
              result.offlineMinutes >= 1,
              `${label}: offline minutes below the floor`,
            );
            for (const [resource, value] of Object.entries(result.produced)) {
              assert.ok(
                Number.isFinite(value) && value >= 0,
                `${label}: reported ${resource}=${value}`,
              );
            }
          }

          if (cycleStock === null) {
            for (const resource of Object.keys(workerData.produces || {})) {
              assert.ok(
                !result || !(resource in result.produced),
                `${label}: produced ${resource} despite having zero inputs`,
              );
            }
          }
        }
      }
    }
  }
  assert.ok(cases > 0, "expected the sweep to cover consuming workers");
});

test("offline chain capping holds for every consuming worker in config", () => {
  const cycleBudget = 37;
  let checked = 0;
  for (const era of config.eraOrder) {
    for (const worker of config.eraData[era].workers || []) {
      if (!worker.consumes) continue;
      checked++;
      const label = `${era}/${worker.id}`;

      {
        const { state, offline, gameManager, workerData } = offlineHarness(
          era,
          worker.id,
          {
            cycleStock: null,
            durationMs: 10 * 3_600_000,
          },
        );
        const result = offline.applyOfflineProduction(gameManager);
        for (const resource of Object.keys(workerData.produces || {})) {
          assert.ok(
            !result || !(resource in result.produced),
            `${label}: produced ${resource} with zero inputs`,
          );
        }
        for (const resource of Object.keys(workerData.consumes || {})) {
          assert.equal(
            state.getResource(resource),
            0,
            `${label}: zero input ${resource} changed`,
          );
        }
      }

      {
        const { state, offline, gameManager, workerData } = offlineHarness(
          era,
          worker.id,
          {
            cycleStock: cycleBudget,
            durationMs: 10 * 3_600_000,
          },
        );
        for (const [input, perCycle] of Object.entries(
          workerData.consumes || {},
        )) {
          state.data.resources[input] = perCycle * 3 * cycleBudget;
        }
        const result = offline.applyOfflineProduction(gameManager);
        for (const [input, perCycle] of Object.entries(
          workerData.consumes || {},
        )) {
          const initial = perCycle * 3 * cycleBudget;
          const finalAmount = state.getResource(input);
          assert.ok(finalAmount >= 0, `${label}: input ${input} went negative`);
          const selfProduced =
            (workerData.produces?.[input] || 0) > 0
              ? result?.produced[input] || 0
              : 0;
          assert.ok(
            finalAmount <= initial + selfProduced + 1e-9,
            `${label}: ${input} rose above stockpile plus self-production`,
          );
        }
        for (const [output, baseAmount] of Object.entries(
          workerData.produces || {},
        )) {
          const producedTotal = result ? result.produced[output] || 0 : 0;
          const ceiling = baseAmount * 3 * cycleBudget;
          assert.ok(
            producedTotal <= ceiling,
            `${label}: produced ${producedTotal} ${output}, above the ${ceiling} that ${cycleBudget} cycles allow`,
          );
        }
      }
    }
  }
  assert.ok(checked > 0, "expected consuming workers to be swept");
});

test("offline workers keep producing at the planner's starving rate after using spare food", async (t) => {
  await withGameBrowser(async () => {
    let now = 1_700_000_000_000;
    t.mock.method(Date, "now", () => now);
    const manager = await createManager();
    let restored;
    try {
      const { gameState: state } = manager;
      const { workerManager: workers } = manager.systems;
      const gatherer = manager.getCurrentEraData().workers.find(({ id }) => id === "gatherer");
      const reserve = manager.getCurrentEraData().advancementCost.cookedMeat;
      state.data.resources = { population: state.getPopulationCapacity(), cookedMeat: reserve + 1 };
      state.data.workers = { [gatherer.id]: 1 };
      assert.equal(state.save(), true);
      manager.persistence.writeLastActive(now);

      state.data.resources.cookedMeat = reserve;
      const feedingInterval = workers.getFoodCycleInterval();
      workers.workCycleCounts[gatherer.id] = feedingInterval - 1;
      const { rate } = getProductionPlan(manager).resources.find(({ resource }) => resource === "sticks");
      const interval = workers.getEffectiveInterval(gatherer);
      const fedCycles = feedingInterval * 2 - 1;
      const starvingCycles = 13;
      now += (fedCycles + starvingCycles) * interval;

      restored = await createManager();
      assert.equal(restored.gameState.getResource("cookedMeat"), reserve);
      assert.equal(restored.gameState.getResource("sticks"), Math.floor(fedCycles + rate * starvingCycles * interval / 1000));
    } finally {
      restored?.destroy();
      manager.destroy();
    }
  });
});

test("offline worker chains match live production and upkeep from the same save", async (t) => {
  await withGameBrowser(async () => {
    let now = 1_700_000_000_000;
    t.mock.method(Date, "now", () => now);
    const manager = await createManager();
    let live;
    let offline;
    try {
      const { gameState: state } = manager;
      state.data.currentEra = "universal";
      const capacity = state.getPopulationCapacity();
      state.data.resources = { population: capacity - 1, realityEngines: 100 };
      state.data.workers = {
        cosmicHarvester: 20,
        multiverseNavigator: 10,
        consciousnessEngineer: 10,
      };
      assert.equal(state.save(), true);
      manager.persistence.writeLastActive(now);

      live = await createManager();
      const elapsed = 180_000;
      const tickMs = 1000;
      for (let time = 0; time < elapsed; time += tickMs) {
        live.systems.workerManager.update(tickMs);
      }

      now += elapsed;
      offline = await createManager();
      // wormholes feed the navigator, whose energy lets the engineer add the last person
      assert.ok(live.gameState.getResource("consciousnessTransfer") > 0);
      assert.equal(live.gameState.getResource("population"), capacity);
      assert.ok(live.gameState.getResource("realityEngines") < state.getResource("realityEngines"));
      assert.deepEqual(offline.gameState.data.resources, live.gameState.data.resources);
      assert.deepEqual(offline.gameState.data.lifetimeProduced, live.gameState.data.lifetimeProduced);
    } finally {
      offline?.destroy();
      live?.destroy();
      manager.destroy();
    }
  });
});
