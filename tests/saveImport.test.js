import test from 'node:test';
import assert from 'node:assert/strict';

import { GameManager } from '../js/GameManager.js';
import { BrowserSaveAdapter } from '../js/core/BrowserSaveAdapter.js';
import { GameState } from '../js/core/GameState.js';
import { config } from '../js/core/config.js';
import { PrestigeManager } from '../js/systems/PrestigeManager.js';

function encodeSave(save) {
  return Buffer.from(JSON.stringify(save), 'utf8').toString('base64');
}

function makeStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
    clear() {
      values.clear();
    }
  };
}

function replaceGlobal(key, value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, {
    configurable: true,
    writable: true,
    value,
  });
  return () => {
    if (descriptor) {
      Object.defineProperty(globalThis, key, descriptor);
    } else {
      delete globalThis[key];
    }
  };
}

async function withMutedConsole(run) {
  const originalError = console.error;
  const originalWarn = console.warn;
  console.error = () => {};
  console.warn = () => {};
  try {
    return await run();
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
  }
}

function makeImportHarness({ confirmAction = () => true } = {}) {
  const notifications = [];
  const storage = makeStorage();
  globalThis.atob = (value) => Buffer.from(value, 'base64').toString('binary');

  const manager = Object.create(GameManager.prototype);
  manager.persistence = new BrowserSaveAdapter({ storage, confirmAction });
  manager.gameState = new GameState(manager.persistence);
  manager.loadGameCalls = 0;
  manager.loadGame = () => {
    manager.loadGameCalls += 1;
    return manager.gameState.load();
  };
  manager.showNotification = (message, type) => {
    notifications.push({ message, type });
  };

  return { manager, notifications, storage };
}

test('old saves keep unlocked achievements and start with empty achievement tracking', () => {
  const state = new GameState();
  const oldSave = state.getSaveData();
  delete oldSave.achievementProgress;
  oldSave.progression.achievements = ['firstClick', 'eraUniversal'];
  oldSave.prestige = { evolutionPoints: 5, lifetimeEP: 10, totalResets: 1 };

  state.loadParsedSave(oldSave);

  const savedAgain = state.getSaveData();
  assert.deepEqual(savedAgain.progression.achievements, oldSave.progression.achievements);
  assert.deepEqual(savedAgain.achievementProgress, {
    workersUsed: true,
    longestFedChainMs: null,
    starvationRecovered: false,
    workers: {},
  });
  assert.deepEqual(savedAgain.prestige.achievementProduction, {});
});

test('importSave persists only a sanitized current save object', () =>
  withMutedConsole(() => {
  const { manager, notifications, storage } = makeImportHarness();
  const save = {
    schemaVersion: 2,
    currentEra: 'paleolithic',
    resources: { sticks: 25, population: 4, impossible: 1e99 },
    workers: { gatherer: 2 },
    progression: { totalClicks: 10 },
    settings: { autoSave: false, fastMode: true },
    unexpectedTopLevel: { shouldNotPersist: true }
  };

  manager.importSave(encodeSave(save));

  const persisted = JSON.parse(storage.getItem(config.storage.saveKey));
  assert.equal(manager.loadGameCalls, 1);
  assert.equal(notifications.at(-1).type, 'success');
  assert.equal(persisted.resources.sticks, 25);
  assert.equal(persisted.resources.impossible, 1_000_000_000_000);
  assert.equal(persisted.workers.gatherer, 2);
  assert.equal(persisted.progression.totalClicks, 10);
  assert.equal(persisted.settings.autoSave, false);
  assert.equal(persisted.settings.fastMode, true);
  assert.equal(Object.hasOwn(persisted, 'unexpectedTopLevel'), false);
  }));

test('importSave migrates old save fields before persistence', () => {
  const { manager, storage } = makeImportHarness();
  const legacySave = {
    schemaVersion: 1,
    currentEra: 'stone_age',
    resources: { population: 3, rawMeat: 5, hide: 2 },
    workers: { forager: 1 },
    unlockedUpgrades: ['fireControl']
  };

  manager.importSave(encodeSave(legacySave));

  const persisted = JSON.parse(storage.getItem(config.storage.saveKey));
  assert.equal(persisted.currentEra, 'paleolithic');
  assert.deepEqual(persisted.completedBranches, []);
  assert.equal(persisted.events.pending, null);
  assert.equal(persisted.events.active, null);
  assert.deepEqual(persisted.events.history, []);
  assert.deepEqual(persisted.events.boons, []);
  assert.equal(persisted.resources.meat, 5);
  assert.equal(persisted.resources.fur, 2);
  assert.equal(persisted.workers.gatherer, 1);
  assert.equal(persisted.upgrades.fireControl, true);
  assert.equal(Object.hasOwn(persisted.workers, 'forager'), false);
});

test('older saves keep coins and default to zero clay tokens', () => {
  const { manager } = makeImportHarness();
  assert.equal(manager.importSave(encodeSave({
    schemaVersion: 2,
    currentEra: 'iron',
    resources: { population: 150, coins: 23 },
  })), true);

  const state = manager.gameState;
  assert.equal(state.getResource('coins'), 23);
  assert.equal(state.getResource('clayTokens'), 0);
  state.addResource('clayTokens', 6);
  state.loadParsedSave(JSON.parse(JSON.stringify(state.getSaveData())));
  assert.equal(state.getResource('clayTokens'), 6);
});

test('Copper Age saves preserve the detour and award mastery only after exit', () => {
  const { manager, storage } = makeImportHarness();
  const branch = config.eraData.chalcolithic;
  const state = manager.gameState;
  assert.equal(manager.importSave(encodeSave({
    schemaVersion: 2,
    currentEra: 'neolithic',
    resources: { ...branch.entryCost, grain: branch.entryCost.grain - 1 },
  })), true);

  assert.equal(state.canAdvanceEra(), true);
  assert.equal(state.setEra(branch.id), false);
  assert.equal(state.setEra('universal'), false);
  assert.equal(state.getResource('pottery'), branch.entryCost.pottery);
  state.addResource('grain', 1);
  assert.equal(state.setEra(branch.id), true);
  assert.equal(state.getResource('population'), branch.entryCost.population);
  assert.equal(state.getResource('pottery'), 0);

  state.data.resources = { ...branch.advancementCost };
  state.data.workers = { kilnKeeper: 1 };
  state.unlockUpgrade('castCopper');
  const reloaded = new GameState(manager.persistence);
  storage.setItem(config.storage.saveKey, JSON.stringify(state.getSaveData()));
  assert.equal(reloaded.load(), true);
  assert.equal(reloaded.data.currentEra, branch.id);
  assert.equal(reloaded.getWorkerCount('kilnKeeper'), 1);
  assert.deepEqual(reloaded.data.completedBranches, []);

  const unfinished = new PrestigeManager(state);
  unfinished.prestige();
  assert.equal(unfinished.getPrestigeData().highestEra, 'neolithic');
  assert.ok(unfinished.getPrestigeData().completedEras.includes('neolithic'));
  assert.equal(unfinished.isPerkVisible('copperAgeMastery'), false);

  assert.equal(reloaded.setEra('bronze'), true);
  assert.equal(reloaded.getWorkerCount('kilnKeeper'), 0);
  assert.equal(reloaded.getEfficiencyMultiplier('bronze'), 1.25);
  storage.setItem(config.storage.saveKey, JSON.stringify(reloaded.getSaveData()));
  assert.equal(reloaded.load(), true);
  assert.deepEqual(reloaded.data.completedBranches, [branch.id]);

  const completed = new PrestigeManager(reloaded);
  completed.prestige();
  assert.equal(completed.getPrestigeData().highestEra, 'bronze');
  assert.equal(completed.isPerkVisible('copperAgeMastery'), true);
  assert.deepEqual(reloaded.data.completedBranches, []);
});

test('importSave rejects oversized, corrupt, non-object, and future-version saves', () =>
  withMutedConsole(() => {
  const cases = [
    Buffer.from('x'.repeat(385 * 1024), 'utf8').toString('base64'),
    'not-valid-base64',
    Buffer.from(JSON.stringify([]), 'utf8').toString('base64'),
    encodeSave({ schemaVersion: 999 })
  ];

  for (const encoded of cases) {
    const { manager, notifications, storage } = makeImportHarness();
    manager.importSave(encoded);

    assert.equal(storage.getItem(config.storage.saveKey), null);
    assert.equal(manager.loadGameCalls, 0);
    assert.equal(notifications.at(-1).message, 'Invalid save data. Your current run is unchanged.');
    assert.equal(notifications.at(-1).type, 'error');
  }
  }));

test('importSave clamps hostile numeric state before writing localStorage', () =>
  withMutedConsole(() => {
  const { manager, storage } = makeImportHarness();
  const hostileSave = {
    schemaVersion: 2,
    currentEra: 'paleolithic',
    gameStartTime: 1e99,
    totalPlayTime: 1e99,
    resources: { sticks: -10, stones: Number.MAX_VALUE, population: 1e99 },
    workers: { gatherer: 2.9 },
    lifetimeProduced: { stones: Number.MAX_VALUE, meat: -5 },
    progression: {
      eraProgress: 1e99,
      totalClicks: -1,
      totalResources: Number.MAX_VALUE,
      totalWorkers: 4,
      totalUpgrades: 3,
      achievements: 'bad'
    },
    prestige: {
      evolutionPoints: Number.MAX_VALUE,
      lifetimeEP: -3,
      totalResets: 2,
      highestEra: 'bad-era',
      purchasedPerks: 'bad',
      completedEras: 'bad'
    }
  };

  manager.importSave(encodeSave(hostileSave));

  const persisted = JSON.parse(storage.getItem(config.storage.saveKey));
  assert.equal(persisted.resources.stones, 1_000_000_000_000);
  assert.equal(persisted.resources.population, 50);
  assert.equal(Object.hasOwn(persisted.resources, 'sticks'), false);
  assert.equal(persisted.workers.gatherer, 2);
  assert.equal(persisted.lifetimeProduced.stones, 1_000_000_000_000);
  assert.equal(Object.hasOwn(persisted.lifetimeProduced, 'meat'), false);
  assert.equal(persisted.progression.eraProgress, 1_000_000_000_000);
  assert.equal(persisted.progression.totalClicks, 0);
  assert.deepEqual(persisted.progression.achievements, []);
  assert.equal(persisted.prestige.evolutionPoints, 1_000_000_000_000);
  assert.equal(persisted.prestige.lifetimeEP, 0);
  assert.equal(persisted.prestige.highestEra, 'paleolithic');
  assert.deepEqual(persisted.prestige.purchasedPerks, []);
  assert.deepEqual(persisted.prestige.completedEras, []);
  }));

test('importSave discards malformed upgrade and prestige entries before gameplay', () => {
  const { manager, storage } = makeImportHarness();
  const save = {
    schemaVersion: 2,
    resources: { sticks: 100, population: 1 },
    upgrades: { hasOwnProperty: true, fireControl: 'yes', stoneKnapping: true },
    prestige: {
      evolutionPoints: 0,
      lifetimeEP: 0,
      totalResets: 0,
      highestEra: 'paleolithic',
      purchasedPerks: [null, 'offlineMaster'],
      completedEras: [null, 'paleolithic'],
    },
    unlockedUpgrades: ['fireControl'],
  };

  assert.equal(manager.importSave(encodeSave(save)), true);
  const persisted = JSON.parse(storage.getItem(config.storage.saveKey));
  assert.equal(Object.hasOwn(persisted.upgrades, 'hasOwnProperty'), false);
  assert.equal(manager.gameState.hasUpgrade('fireControl'), true);
  assert.equal(manager.gameState.hasUpgrade('stoneKnapping'), true);
  assert.deepEqual(persisted.prestige.purchasedPerks, ['offlineMaster']);
  assert.deepEqual(persisted.prestige.completedEras, ['paleolithic']);
  assert.doesNotThrow(() => new PrestigeManager(manager.gameState).getPrestigeData());
  assert.equal(manager.gameState.unlockUpgrade('clothing'), true);
});

test('importSave requires confirmation before changing or backing up a run', () => {
  const { manager, storage } = makeImportHarness({ confirmAction: () => false });
  manager.gameState.data.resources.sticks = 77;

  assert.equal(manager.importSave(encodeSave({
    schemaVersion: 2,
    resources: { sticks: 25, population: 1 },
  })), false);

  assert.equal(manager.gameState.getResource('sticks'), 77);
  assert.equal(manager.loadGameCalls, 0);
  assert.equal(storage.getItem(config.storage.saveKey), null);
  assert.equal(manager.hasImportBackup(), false);
});

test('importSave keeps a one-level backup of the current in-memory run', () => {
  const { manager, storage } = makeImportHarness();
  manager.gameState.data.resources.sticks = 77;
  manager.persistence.writeLastActive(12345);

  assert.equal(manager.importSave(encodeSave({
    schemaVersion: 2,
    resources: { sticks: 25, population: 1 },
  })), true);

  assert.equal(manager.gameState.getResource('sticks'), 25);
  assert.equal(manager.hasImportBackup(), true);
  assert.equal(manager.persistence.readImportBackup().saveData.resources.sticks, 77);
  assert.equal(manager.persistence.readImportBackup().lastActive, '12345');
  assert.equal(JSON.parse(storage.getItem(config.storage.saveKey)).resources.sticks, 25);
});

test('restoreImportBackup validates and restores the prior run and offline timestamp once', () => {
  const { manager } = makeImportHarness();
  manager.gameState.data.resources.sticks = 77;
  manager.persistence.writeLastActive(12345);
  manager.importSave(encodeSave({
    schemaVersion: 2,
    resources: { sticks: 25, population: 1 },
  }));

  manager.persistence.writeLastActive(99999);
  assert.equal(manager.restoreImportBackup(), true);
  assert.equal(manager.gameState.getResource('sticks'), 77);
  assert.equal(manager.persistence.readLastActive(), '12345');
  assert.equal(manager.hasImportBackup(), false);
  assert.equal(manager.restoreImportBackup(), false);
});

test('local saves reject future schemas before changing the active run', () =>
  withMutedConsole(() => {
    const storage = makeStorage();
    const restoreLocalStorage = replaceGlobal('localStorage', storage);
    try {
    storage.setItem(config.storage.saveKey, JSON.stringify({
      schemaVersion: 999,
      currentEra: 'neolithic',
      resources: { sticks: 999 },
    }));

    const state = new GameState();
    assert.equal(state.load(), false);
    assert.equal(state.data.currentEra, 'paleolithic');
    assert.equal(state.getResource('sticks'), 10);
    } finally {
      restoreLocalStorage();
    }
  }));

test('exportSave serializes the current in-memory state', async () => {
  const manager = Object.create(GameManager.prototype);
  manager.gameState = new GameState();
  manager.persistence = manager.gameState.persistence;
  manager.gameState.data.resources.sticks = 999;
  const notifications = [];
  manager.showNotification = (message, type) => notifications.push({ message, type });

  let exported = null;
  const restoreNavigator = replaceGlobal('navigator', {
    clipboard: { writeText: async (value) => { exported = value; } },
  });
  const restoreBtoa = replaceGlobal(
    'btoa',
    (value) => Buffer.from(value, 'utf8').toString('base64'),
  );

  try {
    await manager.exportSave();

    const exportedSave = JSON.parse(Buffer.from(exported, 'base64').toString('utf8'));
    assert.equal(exportedSave.resources.sticks, 999);
    assert.deepEqual(notifications.at(-1), {
      message: 'Save copied. A selectable copy is also available in Export.',
      type: 'success',
    });
  } finally {
    restoreBtoa();
    restoreNavigator();
  }
});

test('exportSave returns a usable export when clipboard writes are rejected', async () => {
  const manager = Object.create(GameManager.prototype);
  manager.gameState = new GameState();
  manager.persistence = manager.gameState.persistence;
  const notifications = [];
  manager.showNotification = (message, type) => notifications.push({ message, type });

  const restoreNavigator = replaceGlobal('navigator', {
    clipboard: { writeText: () => Promise.reject(new Error('blocked')) },
  });
  await withMutedConsole(async () => {
    try {
      const fallback = await manager.exportSave();
      assert.deepEqual(JSON.parse(atob(fallback)).resources, manager.gameState.data.resources);
      assert.deepEqual(notifications.at(-1), { message: 'Clipboard unavailable. Select and copy the export below, or download it.', type: 'warning' });
    } finally {
      restoreNavigator();
    }
  });
});

test('click action cooldowns are enforced outside the UI', () => {
  const manager = Object.create(GameManager.prototype);
  manager.actionCooldowns = new Map();
  manager.actionCooldownTimers = new Map();
  manager.gameState = { notifyListeners() {} };
  manager.systems = {
    resourceManager: {
      performClickAction: () => ({ sticks: 1 }),
    },
  };
  let manualActions = 0;
  manager.recordManualAction = () => { manualActions += 1; };

  const action = { id: 'gather', cooldown: 1_000 };
  assert.deepEqual(manager.doClickAction(action), { sticks: 1 });
  assert.equal(manager.doClickAction(action), null);
  assert.equal(manualActions, 1);

  manager.clearActionCooldowns();
});


test('startup preserves corrupt and future-version saves before starting any timers', async () => {
  await withMutedConsole(async () => {
    for (const raw of ['{invalid', '', JSON.stringify({ schemaVersion: 9999, privateFixture: 'never transmit' })]) {
      const storage = makeStorage();
      storage.setItem(config.storage.saveKey, raw);
      const manager = new GameManager(new BrowserSaveAdapter({ storage }));
      await assert.rejects(manager.initPromise, /Stored save could not be loaded/);
      assert.equal(manager.startupIssue, 'save');
      assert.equal(manager.rejectedSave, raw);
      assert.equal(storage.getItem(config.storage.saveKey), raw);
      assert.equal(manager.initialized, false);
      assert.deepEqual(manager.systems, {});
      assert.equal(manager.autoSaveInterval, undefined);
      assert.equal(manager.gameLoopId, null);
      manager.destroy();
    }
  });
});

test('unreadable storage stops startup without writes or game timers', async () => {
  await withMutedConsole(async () => {
    let writes = 0;
    const storage = { getItem() { throw new Error('blocked'); }, setItem() { writes++; } };
    const manager = new GameManager(new BrowserSaveAdapter({ storage }));
    await assert.rejects(manager.initPromise, /Save storage is unavailable/);
    assert.equal(manager.startupIssue, 'storage');
    assert.equal(writes, 0);
    assert.deepEqual(manager.systems, {});
    manager.destroy();
  });
});

test('import result distinguishes repeated validation failure from cancellation', () => {
  const { manager } = makeImportHarness({ confirmAction: () => false });
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal(manager.importSave('invalid fixture'), false);
    assert.equal(manager.importFeedback, 'Invalid save data. Your current run is unchanged.');
  }
  assert.equal(manager.importSave(encodeSave(new GameState().getSaveData())), false);
  assert.equal(manager.importFeedback, 'Import cancelled. Your run is unchanged.');
});

test('trade routes from an imported save pay out, once each, without a reload', async () => {
  const restores = [
    replaceGlobal('requestAnimationFrame', () => 1),
    replaceGlobal('cancelAnimationFrame', () => {}),
    replaceGlobal('atob', (value) => Buffer.from(value, 'base64').toString('binary')),
  ];
  const manager = new GameManager(new BrowserSaveAdapter({ storage: makeStorage(), confirmAction: () => true }));
  try {
    await manager.initPromise;
    const save = new GameState().getSaveData();
    save.currentEra = 'classical';
    save.civSpecializations = { classical: 'han' };
    save.tradeRoutes = {
      activeRoutes: ['silkRoad', 'silkRoad', 'notARoute'],
      routeProgress: { silkRoad: 1e12 },
    };

    assert.equal(manager.importSave(encodeSave(save)), true);
    assert.deepEqual(manager.gameState.data.tradeRoutes.activeRoutes, ['silkRoad']);
    assert.equal(manager.systems.tradeRouteManager.getRouteMultiplier('silk'), config.tradeRoutes.silkRoad.bonuses.silk);

    const silk = manager.gameState.getResource('silk');
    manager.systems.tradeRouteManager.update(20_000);
    assert.equal(manager.gameState.getResource('silk') - silk, 3 * config.tradeRoutes.silkRoad.produces.silk);
  } finally {
    manager.destroy();
    restores.forEach((restore) => restore());
  }
});
