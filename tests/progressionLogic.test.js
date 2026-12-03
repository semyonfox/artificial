import assert from 'node:assert/strict';
import test from 'node:test';

import { GameState } from '../js/core/GameState.js';
import { config } from '../js/core/config.js';
import { AchievementManager } from '../js/systems/AchievementManager.js';
import { OfflineManager } from '../js/systems/OfflineManager.js';
import { PrestigeManager } from '../js/systems/PrestigeManager.js';
import { WorkerManager } from '../js/systems/WorkerManager.js';
import { WonderManager } from '../js/systems/WonderManager.js';

function withBrowserEnvironment(run) {
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;
  const storage = new Map();
  const listeners = new Map();

  globalThis.window = {
    addEventListener(event, listener) {
      const callbacks = listeners.get(event) || new Set();
      callbacks.add(listener);
      listeners.set(event, callbacks);
    },
    removeEventListener(event, listener) {
      listeners.get(event)?.delete(listener);
    },
  };
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
  };

  try {
    return run({ storage, listeners });
  } finally {
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }
}

test('resource tiers match the first era where each displayed resource appears', () => {
  const firstEraByResource = new Map();
  config.eraOrder.forEach((era, eraIndex) => {
    for (const resource of config.resourcesByEra[era] || []) {
      if (!firstEraByResource.has(resource)) firstEraByResource.set(resource, eraIndex);
    }
  });

  for (const [resource, firstEra] of firstEraByResource) {
    assert.equal(config.resourceEra[resource], firstEra, `${resource} has the wrong era tier`);
  }
});

test('each playable era has one canonical definition', () => {
  assert.equal('eras' in config, false);

  for (const era of config.eraOrder) {
    const definition = config.eraData[era];
    assert.equal(definition?.id, era);
    assert.ok(definition?.name);
    assert.ok(definition?.description);
  }
});

test('late-game goals use era IDs, mastery perks and production across saves and prestige', () => {
  const state = new GameState();
  const achievements = new AchievementManager(state);
  const prestige = new PrestigeManager(state);
  achievements.setGameManager({
    showNotification() {},
    systems: { prestigeManager: prestige, wonderManager: new WonderManager(state) },
  });
  const unlocked = (id) => state.data.progression.achievements.includes(id);

  // a branch era sits beside its parent, so it must not count as the next main era
  state.data.currentEra = 'chalcolithic';
  achievements.checkAchievements();
  assert.equal(unlocked('eraNeolithic'), true);
  assert.equal(unlocked('eraBronze'), false);

  state.data.currentEra = 'galactic';
  achievements.checkAchievements();
  assert.equal(unlocked('eraUniversal'), false);

  state.data.currentEra = 'universal';
  state.data.civSpecializations.bronze = 'egyptian';
  state.addResource('realityEngines', 4_000);
  achievements.checkAchievements();
  assert.equal(unlocked('eraUniversal'), true);
  assert.equal(unlocked('endingCiv_egyptian'), true);
  assert.equal(unlocked('lifetimeRealityEngines'), false);

  prestige.prestige();
  state.loadParsedSave(JSON.parse(JSON.stringify(state.getSaveData())));
  assert.equal(state.getLifetimeProduced('realityEngines'), 0);
  assert.equal(unlocked('endingCiv_egyptian'), true);

  const masteryPerks = config.prestigeTalentTree.filter((perk) => perk.requiresCompletedEra);
  prestige.getPrestigeData().purchasedPerks = masteryPerks.slice(1).map((perk) => perk.id);
  achievements.checkAchievements();
  assert.equal(unlocked('masterOfEras'), false);

  prestige.getPrestigeData().purchasedPerks.push(masteryPerks[0].id);
  achievements.checkAchievements();
  // optional branches have mastery perks too, so they count once cleared
  assert.equal(unlocked('masterOfEras'), false);
  prestige.getPrestigeData().completedEras.push('chalcolithic');
  state.addResource('realityEngines', 6_000);
  achievements.checkAchievements();
  assert.equal(unlocked('masterOfEras'), true);
  assert.equal(unlocked('lifetimeRealityEngines'), true);
  assert.equal(unlocked('endingCiv_shang'), false);
});

test('a production chain has to start its streak again after starvation', () => {
  const state = new GameState();
  const achievements = new AchievementManager(state);
  const cook = config.eraData.paleolithic.workers.find((worker) => worker.id === 'cook');
  const startCook = () => {
    const workers = new WorkerManager(state);
    workers.startWorkerAutomation(cook.id, cook, { runImmediately: false });
    return workers;
  };
  const restock = () => {
    state.addResource('meat', 1_000);
    state.addResource('cookedMeat', 1_000);
  };
  const unlocked = (id) => state.data.progression.achievements.includes(id);

  state.addWorker(cook.id);
  const workers = startCook();
  restock();
  workers.update(9 * 60_000);
  achievements.checkAchievements();
  assert.equal(unlocked('firstFedChain'), true);
  assert.equal(unlocked('fedChain10m'), false);

  delete state.data.resources.meat;
  delete state.data.resources.cookedMeat;
  workers.update(3 * cook.interval);
  restock();
  workers.update(90_000);
  achievements.checkAchievements();
  assert.equal(unlocked('starvationRecovery'), true);
  assert.equal(unlocked('fedChain10m'), false);

  state.loadParsedSave(JSON.parse(JSON.stringify(state.getSaveData())));
  startCook().update(9 * 60_000);
  achievements.checkAchievements();
  assert.equal(unlocked('fedChain10m'), true);
});

test('population requirements are thresholds and are not spent', () => {
  const state = new GameState();
  state.data.resources = { population: 8, sticks: 15, stones: 10 };

  assert.equal(state.spendResources({ population: 8, sticks: 5 }), true);
  assert.equal(state.getResource('population'), 8);
  assert.equal(state.getResource('sticks'), 10);
});

test('restoring workers schedules timers without granting a free work cycle', () => {
  const state = new GameState();
  state.data.workers = { gatherer: 2 };
  const manager = new WorkerManager(state);
  manager.setGameManager({
    getCurrentEraData: () => ({ workers: [{ id: 'gatherer', interval: 4000 }] }),
  });

  const starts = [];
  manager.stopAllWorkers = () => {};
  manager.startWorkerAutomation = (...args) => starts.push(args);
  manager.restartAllWorkers();

  assert.equal(starts.length, 1);
  assert.equal(starts[0][0], 'gatherer');
  assert.deepEqual(starts[0][2], { runImmediately: false });
});

test('workers produce from the game loop, one cycle per elapsed interval', () => {
  const state = new GameState();
  state.data.workers = { gatherer: 1 };
  const manager = new WorkerManager(state);
  const gatherer = { id: 'gatherer', interval: 4000 };
  const cycles = [];
  manager.performWorkerWork = (type) => cycles.push(type);

  manager.startWorkerAutomation('gatherer', gatherer, { runImmediately: false });
  manager.update(3999);
  assert.equal(cycles.length, 0);
  manager.update(1);
  manager.update(8000);
  assert.equal(cycles.length, 3);

  // nothing left running for reset, prestige or load to chase
  manager.stopAllWorkers();
  manager.update(60000);
  assert.equal(cycles.length, 3);
});

test('worker upkeep eats spare support stock, never the advancement reserve', () => {
  const state = new GameState();
  state.data.currentEra = 'classical';
  state.data.workers = { philosopher: 3 };
  // classical advancement reserves 30 aqueducts and 20 medicine
  state.data.resources = { population: 50, medicine: 21, cities: 2, aqueducts: 39 };
  const manager = new WorkerManager(state);
  manager.setGameManager({
    getCurrentEraData: () => config.eraData.classical,
    getPopulationSupportResources: () => ['grain', 'aqueducts', 'cities', 'medicine'],
    getSpecializationMultiplier: () => 1,
    getWorkerSpecializationMultiplier: () => 1,
  });
  const philosopher = { id: 'philosopher', produces: {} };

  for (let cycle = 0; cycle < 3; cycle++) manager.performWorkerWork('philosopher', philosopher);
  // the plentiful aqueducts feed them, not the cities saved for architects
  assert.equal(state.getResource('aqueducts'), 36);
  assert.equal(state.getResource('cities'), 2);
  assert.equal(manager.getFoodStatus('philosopher'), 'wellFed');

  state.data.resources.aqueducts = 30;
  delete state.data.resources.cities;
  for (let cycle = 0; cycle < 3; cycle++) manager.performWorkerWork('philosopher', philosopher);
  // one spare medicine above the 20 needed to advance
  assert.equal(state.getResource('medicine'), 20);
  assert.equal(manager.getFoodStatus('philosopher'), 'hungry');

  for (let cycle = 0; cycle < 3; cycle++) manager.performWorkerWork('philosopher', philosopher);
  assert.equal(state.getResource('medicine'), 20);
  assert.equal(state.getResource('aqueducts'), 30);
  assert.equal(manager.getFoodStatus('philosopher'), 'starving');
});

test('offline chain workers cannot produce without their required inputs', () =>
  withBrowserEnvironment(({ storage }) => {
    const state = new GameState();
    state.data.workers = { smelter: 1 };
    state.data.resources = { population: 1 };
    storage.set('lastActive', String(Date.now() - 10 * 60 * 1000));

    const offline = new OfflineManager(state);
    const workerData = {
      id: 'smelter',
      interval: 1000,
      consumes: { iron: 1 },
      produces: { steel: 2 },
    };
    const gameManager = {
      systems: {
        workerManager: {
          getEffectiveInterval: () => 1000,
          getDiminishingReturnsFactor: () => 1,
          getSoftCapMultiplier: () => 1,
        },
      },
      getCurrentEraData: () => ({ workers: [workerData] }),
      getPopulationCapacity: () => 50,
      getPopulationFoodFactor: () => 1,
      getPopulationWorkerLoadFactor: () => 1,
      getSpecializationMultiplier: () => 1,
      getWorkerSpecializationMultiplier: () => 1,
    };

    const result = offline.applyOfflineProduction(gameManager);
    assert.deepEqual(result.produced, {});
    assert.equal(state.getResource('steel'), 0);

    state.data.resources.iron = 0.5;
    storage.set('lastActive', String(Date.now() - 10 * 60 * 1000));
    const partialInputResult = offline.applyOfflineProduction(gameManager);
    assert.deepEqual(partialInputResult.produced, {});
    assert.equal(state.getResource('iron'), 0.5);

    state.data.resources.iron = 3;
    storage.set('lastActive', String(Date.now() - 10 * 60 * 1000));
    const suppliedResult = offline.applyOfflineProduction(gameManager);
    assert.equal(suppliedResult.produced.steel, 6);
    assert.equal(state.getResource('iron'), 0);
  }));

test('offline rate boosts accelerate both chain output and input use', () =>
  withBrowserEnvironment(({ storage }) => {
    const state = new GameState();
    state.data.workers = { smelter: 1 };
    state.data.resources = { population: 1, iron: 1_000 };
    storage.set('lastActive', String(Date.now() - 10 * 60 * 1000));

    const offline = new OfflineManager(state);
    const gameManager = {
      systems: {
        prestigeManager: {
          getOfflineConfig: () => ({ fullHours: 8, reducedHours: 24, reducedRate: 0.5, rateMult: 2 }),
          getMultiplier: () => 1,
          getMasteryMultiplier: () => 1,
          getChainBonusMultiplier: () => 1,
          getGrainMultiplier: () => 1,
          getPopulationGrowthMultiplier: () => 1,
        },
        workerManager: {
          getEffectiveInterval: () => 1000,
          getDiminishingReturnsFactor: () => 1,
          getSoftCapMultiplier: () => 1,
        },
      },
      getCurrentEraData: () => ({
        workers: [{ id: 'smelter', interval: 1000, consumes: { iron: 1 }, produces: { steel: 1 } }],
      }),
      getPopulationCapacity: () => 50,
      getPopulationFoodFactor: () => 1,
      getPopulationWorkerLoadFactor: () => 1,
      getSpecializationMultiplier: () => 1,
      getWorkerSpecializationMultiplier: () => 1,
    };

    const result = offline.applyOfflineProduction(gameManager);
    assert.equal(result.produced.steel, 1_000);
    assert.equal(state.getResource('iron'), 0);
  }));

test('offline production applies the reduced rate after crossing a soft cap', () =>
  withBrowserEnvironment(({ storage }) => {
    const state = new GameState();
    state.data.workers = { gatherer: 1 };
    state.data.resources = { population: 1 };
    storage.set('lastActive', String(Date.now() - 60 * 1000));

    const offline = new OfflineManager(state);
    const gameManager = {
      systems: {
        workerManager: {
          getEffectiveInterval: () => 1000,
          getDiminishingReturnsFactor: () => 1,
          getEffectiveSoftCap: () => 10,
        },
      },
      getCurrentEraData: () => ({
        workers: [{ id: 'gatherer', interval: 1000, produces: { sticks: 1 } }],
      }),
      getPopulationCapacity: () => 50,
      getPopulationFoodFactor: () => 1,
      getPopulationWorkerLoadFactor: () => 1,
      getSpecializationMultiplier: () => 1,
      getWorkerSpecializationMultiplier: () => 1,
    };

    const result = offline.applyOfflineProduction(gameManager);
    // 10 at full rate, then roughly 50 at the configured 25% rate.
    assert.equal(result.produced.sticks, 22);
  }));

test('offline timestamps are sanitized and unload listeners are cleaned up', () =>
  withBrowserEnvironment(({ storage, listeners }) => {
    const offline = new OfflineManager(new GameState());
    assert.equal(listeners.get('beforeunload')?.size, 1);
    assert.equal(listeners.get('pagehide')?.size, 1);

    const beforeInvalidTimestamp = Date.now();
    storage.set('lastActive', 'not-a-date');
    assert.equal(offline.applyOfflineProduction({}), null);
    const sanitizedInvalidTimestamp = Number(storage.get('lastActive'));
    assert.equal(Number.isFinite(sanitizedInvalidTimestamp), true);
    assert.ok(sanitizedInvalidTimestamp >= beforeInvalidTimestamp);
    assert.ok(sanitizedInvalidTimestamp <= Date.now());

    const beforeFutureTimestamp = Date.now();
    storage.set('lastActive', String(Date.now() + 60_000));
    assert.equal(offline.applyOfflineProduction({}), null);
    const sanitizedFutureTimestamp = Number(storage.get('lastActive'));
    assert.equal(Number.isFinite(sanitizedFutureTimestamp), true);
    assert.ok(sanitizedFutureTimestamp >= beforeFutureTimestamp);
    assert.ok(sanitizedFutureTimestamp <= Date.now());

    offline.destroy();
    assert.equal(listeners.get('beforeunload')?.size, 0);
    assert.equal(listeners.get('pagehide')?.size, 0);
  }));
