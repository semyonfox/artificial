import test from 'node:test';
import assert from 'node:assert/strict';

import { GameManager } from '../js/GameManager.js';
import { BrowserSaveAdapter } from '../js/core/BrowserSaveAdapter.js';
import { GameState } from '../js/core/GameState.js';
import { config } from '../js/core/config.js';
import { withGameBrowser } from './helpers/gameBrowser.js';
import { makeStorage, replaceGlobal, withMutedConsole } from './helpers/saveTestHelpers.js';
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

test('an old save still loads when storage refuses writes', () =>
  withMutedConsole(() => withGameBrowser(async () => {
    const save = JSON.stringify({ schemaVersion: 2, currentEra: 'paleolithic', resources: { sticks: 321 } });
    const storage = {
      getItem: (key) => key === config.storage.saveKey ? save : null,
      setItem() { throw new Error('quota'); },
    };
    const manager = new GameManager(new BrowserSaveAdapter({ storage }));
    try {
      await manager.initPromise;
      assert.equal(manager.gameState.getResource('sticks'), 321);
    } finally {
      manager.destroy();
    }
  })));
