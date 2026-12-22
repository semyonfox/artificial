import assert from 'node:assert/strict';
import test from 'node:test';

import { GameState } from '../js/core/GameState.js';
import { config } from '../js/core/config.js';
import { AchievementManager } from '../js/systems/AchievementManager.js';
import { EventManager } from '../js/systems/EventManager.js';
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

  // ADR-0004
  const currencies = new Set(Object.values(config.currenciesByEra).map(({ id }) => id));
  for (const route of Object.values(config.tradeRoutes)) {
    for (const resource of Object.keys(route.produces)) {
      if (firstEraByResource.has(resource) || currencies.has(resource)) continue;
      const routeEras = Object.values(config.tradeRoutes)
        .filter(({ produces }) => resource in produces)
        .map(({ unlockEra }) => config.eraOrder.indexOf(unlockEra));
      assert.ok(routeEras.includes(config.resourceEra[resource]), `${resource} should use the era of a route that produces it`);
    }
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

  const mainMasteryPerks = config.prestigeTalentTree.filter((perk) => config.eraOrder.includes(perk.requiresCompletedEra));
  prestige.getPrestigeData().purchasedPerks = mainMasteryPerks.slice(1).map((perk) => perk.id);
  achievements.checkAchievements();
  assert.equal(unlocked('masterOfEras'), false);

  // the optional copper age branch is never cleared here and still doesn't block it
  prestige.getPrestigeData().purchasedPerks.push(mainMasteryPerks[0].id);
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

test('a Copper Age response spends currency and boosts worker output after reload', (t) =>
  withBrowserEnvironment(() => {
    t.mock.method(Math, 'random', () => 0);
    const state = new GameState();
    state.data.currentEra = 'chalcolithic';
    state.data.resources = { population: 4, clay: 20, clayTokens: 6, crucibles: 20, grain: 30 };
    const events = new EventManager(state);
    events.update(60_000);
    assert.equal(events.getView().pending, null);

    state.addResource('population', 1);
    events.update(60_000);
    assert.equal(events.getView().pending.name, 'Cracked Kilns');
    assert.equal(events.choose('kilnCracks', 'relineKilns'), true);
    assert.equal(events.choose('kilnCracks', 'relineKilns'), false);
    assert.equal(state.getResource('clayTokens'), 0);
    assert.equal(state.getResource('clay'), 10);
    events.advanceTime(15_000);
    assert.equal(state.save(), true);

    const loaded = new GameState();
    assert.equal(loaded.load(), true);
    const loadedEvents = new EventManager(loaded);
    assert.equal(loadedEvents.getView().active.remainingMs, 45_000);
    assert.equal(loadedEvents.getView().history[0].choice.name, 'Reline the kilns');

    const caster = config.eraData.chalcolithic.workers.find(({ id }) => id === 'copperCaster');
    loaded.addWorker(caster.id);
    const workers = new WorkerManager(loaded);
    workers.performWorkerWork(caster.id, caster);
    workers.performWorkerWork(caster.id, caster);
    assert.equal(loaded.getResource('copperIngots'), 5);

    loadedEvents.update(45_000);
    workers.performWorkerWork(caster.id, caster);
    assert.equal(loaded.getResource('copperIngots'), 7);
    loadedEvents.update(179_999);
    assert.equal(loadedEvents.getView().pending, null);
    loadedEvents.update(1);
    assert.equal(loadedEvents.getView().pending.name, 'Cracked Kilns');
  }));

test('offline production applies a saved choice only after its deadline and awards its boon on expiry', (t) =>
  withBrowserEnvironment(({ storage }) => {
    let now = 1_700_000_000_000;
    t.mock.method(Date, 'now', () => now);
    t.mock.method(Math, 'random', () => 0);
    const state = new GameState();
    state.addResource('population', 2);
    state.addResource('cookedMeat', 200);
    state.data.workers = { hunter: 1 };
    const events = new EventManager(state);
    assert.equal(events.triggerEvent('Ice Age'), true);
    assert.equal(events.choose('iceAge', 'insulateShelters'), false);
    events.advanceTime(20_000);
    state.save();
    storage.set('lastActive', String(now - 5_000));
    now += 400_000;

    const loaded = new GameState();
    assert.equal(loaded.load(), true);
    const loadedEvents = new EventManager(loaded);
    assert.equal(loadedEvents.getView().pending.remainingMs, 40_000);

    const offline = new OfflineManager(loaded);
    const workerManager = new WorkerManager(loaded);
    workerManager.getEffectiveSoftCap = () => null;
    const gameManager = {
      systems: { eventManager: loadedEvents, workerManager },
      getCurrentEraData: () => ({
        workers: [{ id: 'hunter', interval: 1000, produces: { meat: 20, fur: 20 } }],
      }),
      getSpecializationMultiplier: () => 1,
      getWorkerSpecializationMultiplier: () => 1,
    };
    workerManager.setGameManager(gameManager);
    const result = offline.applyOfflineProduction(gameManager);
    offline.destroy();

    assert.deepEqual(result.produced, { meat: 7820, fur: 8315 });
    const { pending, active, history, boons } = loadedEvents.getView();
    assert.equal(pending, null);
    assert.equal(active, null);
    assert.equal(history.length, 1);
    assert.equal(history[0].automatic, true);
    assert.equal(history[0].choice.name, 'Follow the herds');
    assert.equal(boons.length, 1);

    loaded.loadParsedSave(JSON.parse(JSON.stringify(loaded.getSaveData())));
    assert.equal(loaded.getEfficiencyMultiplier('fur'), 1.05);
    loaded.reset();
    assert.equal(loaded.getEfficiencyMultiplier('fur'), 1);
    assert.deepEqual(loadedEvents.getView().history, []);
  }));

test('a plague can reduce population without deleting worker assignments', () => {
  const state = new GameState();
  state.data.currentEra = 'classical';
  state.data.resources = { population: 50 };
  state.data.workers = { architect: 49 };
  const events = new EventManager(state);

  assert.equal(events.triggerEvent('Plague Outbreak'), true);
  events.resolveDefault();

  assert.equal(state.getResource('population'), 49);
  assert.equal(state.getWorkerCount('architect'), 49);
  assert.equal(events.getView().history[0].populationLost, 1);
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

  manager.stopAllWorkers();
  manager.update(60000);
  assert.equal(cycles.length, 3);
});

test('worker upkeep eats spare support stock, never the advancement reserve', () => {
  const state = new GameState();
  state.data.currentEra = 'classical';
  state.data.workers = { philosopher: 3 };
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
    const workerManager = new WorkerManager(state);
    const gameManager = {
      systems: { workerManager },
      getCurrentEraData: () => ({ workers: [workerData] }),
      getPopulationCapacity: () => 50,
      getPopulationFoodFactor: () => 1,
      getPopulationWorkerLoadFactor: () => 1,
      getSpecializationMultiplier: () => 1,
      getWorkerSpecializationMultiplier: () => 1,
    };

    workerManager.setGameManager(gameManager);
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
    // the earlier offline cycles left the smelter starving, so three cycles yield one steel
    assert.equal(suppliedResult.produced.steel, 1);
    assert.equal(state.getResource('iron'), 0);
  }));

test('offline rate boosts accelerate both chain output and input use', () =>
  withBrowserEnvironment(({ storage }) => {
    const state = new GameState();
    state.data.workers = { smelter: 1 };
    state.data.resources = { population: 1, iron: 1_000, cookedMeat: 400 };
    storage.set('lastActive', String(Date.now() - 10 * 60 * 1000));

    const offline = new OfflineManager(state);
    const workerManager = new WorkerManager(state);
    const gameManager = {
      systems: {
        prestigeManager: {
          getOfflineConfig: () => ({ fullHours: 8, reducedHours: 24, reducedRate: 0.5, rateMult: 2 }),
          getWorkerIntervalMultiplier: () => 1,
          getMultiplier: () => 1,
          getMasteryMultiplier: () => 1,
          getChainBonusMultiplier: () => 1,
          getGrainMultiplier: () => 1,
          getPopulationGrowthMultiplier: () => 1,
        },
        workerManager,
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

    workerManager.setGameManager(gameManager);
    const result = offline.applyOfflineProduction(gameManager);
    assert.equal(result.produced.steel, 1_000);
    assert.equal(state.getResource('iron'), 0);
  }));

test('offline production applies the reduced rate after crossing a soft cap', () =>
  withBrowserEnvironment(({ storage }) => {
    const state = new GameState();
    state.data.workers = { gatherer: 1 };
    state.data.resources = { population: 1, cookedMeat: 100 };
    storage.set('lastActive', String(Date.now() - 60 * 1000));

    const offline = new OfflineManager(state);
    const workerManager = new WorkerManager(state);
    workerManager.getEffectiveSoftCap = () => 10;
    const gameManager = {
      systems: { workerManager },
      getCurrentEraData: () => ({
        workers: [{ id: 'gatherer', interval: 1000, produces: { sticks: 4 } }],
      }),
      getPopulationCapacity: () => 50,
      getPopulationFoodFactor: () => 1,
      getPopulationWorkerLoadFactor: () => 1,
      getSpecializationMultiplier: () => 1,
      getWorkerSpecializationMultiplier: () => 1,
    };

    workerManager.setGameManager(gameManager);
    const result = offline.applyOfflineProduction(gameManager);
    // three full cycles reach 12, then 57 cycles yield one stick each
    assert.equal(result.produced.sticks, 69);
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
