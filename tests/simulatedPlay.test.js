import assert from "node:assert/strict";
import test from "node:test";

import { GameManager, ERA_STARTER_PACKS } from "../js/GameManager.js";
import { config } from "../js/core/config.js";
import { getProductionPlan } from "../src/lib/utils/productionPlanner.js";

// 0.1 makes configured bonus drops deterministic for the greedy play policy

const RANDOM_CONSTANT = 0.1;
const STEP_CAP_PER_ERA = 4000;
const GROWTH_UPDATES_PER_STEP = 15;
const STALL_LIMIT = 300;

async function withGameBrowser(run) {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const originalLocalStorage = globalThis.localStorage;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
  const storage = new Map();

  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.document = { getElementById: () => null };
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  try {
    // awaited so the globals stay installed for the full async body
    return await run(storage);
  } finally {
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
    globalThis.localStorage = originalLocalStorage;
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  }
}

async function withDeterministicRandom(run) {
  const originalRandom = Math.random;
  Math.random = () => RANDOM_CONSTANT;
  try {
    return await run();
  } finally {
    Math.random = originalRandom;
  }
}

function dumpState(manager) {
  const data = manager.gameState.data;
  return JSON.stringify(
    {
      era: data.currentEra,
      canAdvance: manager.gameState.canAdvanceEra(),
      resources: Object.fromEntries(
        Object.entries(data.resources).map(([k, v]) => [
          k,
          Math.round(v * 100) / 100,
        ]),
      ),
      workers: data.workers,
      upgrades: Object.keys(data.upgrades).filter(
        (id) => data.upgrades[id] === true,
      ),
    },
    null,
    1,
  );
}

function purchasePass(manager) {
  const eraData = manager.getCurrentEraData();
  let purchases = 0;
  let progress = true;
  while (progress) {
    progress = false;
    for (const upgrade of eraData.upgrades) {
      if (manager.gameState.hasUpgrade(upgrade.id)) continue;
      if (
        upgrade.requiresUpgrade &&
        !manager.gameState.hasUpgrade(upgrade.requiresUpgrade)
      ) {
        continue;
      }
      if (manager.buyUpgrade(upgrade.id)) {
        purchases++;
        progress = true;
      }
    }
    for (const worker of eraData.workers) {
      let guard = 500;
      while (guard-- > 0 && manager.hireWorker(worker.id)) purchases++;
    }
  }
  return purchases;
}

function productionPass(manager) {
  const eraData = manager.getCurrentEraData();
  for (const worker of eraData.workers) {
    if ((manager.gameState.data.workers[worker.id] || 0) === 0) continue;
    for (let cycle = 0; cycle < 3; cycle++) {
      manager.systems.workerManager.performWorkerWork(worker.id, worker);
    }
  }
  for (const action of eraData.actions) {
    if (
      action.requiresUpgrade &&
      !manager.gameState.hasUpgrade(action.requiresUpgrade)
    ) {
      continue;
    }
    manager.systems.resourceManager.performClickAction(action);
  }
}

function growthPass(manager) {
  for (let i = 0; i < GROWTH_UPDATES_PER_STEP; i++) {
    manager.update(1000);
  }
}

function assertNumericInvariants(manager, previousLifetime) {
  const data = manager.gameState.data;
  for (const [resource, value] of Object.entries(data.resources)) {
    assert.ok(Number.isFinite(value), `resource ${resource} became non-finite`);
    assert.ok(value >= 0, `resource ${resource} went negative: ${value}`);
  }
  assert.ok(
    Number.isFinite(manager.gameState.getTotalWorkers()),
    "total worker count became non-finite",
  );
  const lifetime = data.lifetimeProduced || {};
  for (const [resource, value] of Object.entries(lifetime)) {
    assert.ok(
      Number.isFinite(value) && value >= 0,
      `lifetimeProduced ${resource} invalid: ${value}`,
    );
    const before = previousLifetime[resource] || 0;
    assert.ok(value >= before, `lifetimeProduced ${resource} decreased`);
  }
  return { ...lifetime };
}

// drives the real game loop greedily: buy everything affordable, work every
// hired worker, click every eligible action, then grow via update(). advances
// once a settled pass meets the advancement cost. returns a trace describing
// how far the run got; every step passes through assertNumericInvariants.
function drivePlaythrough(
  manager,
  { stopAfterEra = null, onAdvance = null } = {},
) {
  const finalEra = config.eraOrder[config.eraOrder.length - 1];
  let lifetime = {};
  let totalSteps = 0;
  const eraTrace = [];

  while (true) {
    const era = manager.gameState.data.currentEra;
    lifetime = assertNumericInvariants(manager, lifetime);
    if (era === finalEra) {
      return { complete: true, stuckAt: null, era, eraTrace, totalSteps };
    }
    if (stopAfterEra !== null && era === stopAfterEra) {
      return { complete: false, stuckAt: null, era, eraTrace, totalSteps };
    }

    let advanced = false;
    let steps = 0;
    let stalledFor = 0;
    while (steps < STEP_CAP_PER_ERA) {
      lifetime = assertNumericInvariants(manager, lifetime);
      const bought = purchasePass(manager);
      stalledFor = bought === 0 ? stalledFor + 1 : 0;
      productionPass(manager);
      growthPass(manager);
      totalSteps++;
      steps++;
      lifetime = assertNumericInvariants(manager, lifetime);

      if (bought === 0 && manager.gameState.canAdvanceEra()) {
        advanced = onAdvance ? onAdvance(manager) : manager.advanceEra();
        eraTrace.push({ from: era, advanced, steps });
        break;
      }
      if (stalledFor >= STALL_LIMIT) break;
    }

    if (!advanced) {
      return {
        complete: false,
        stuckAt: era,
        era,
        eraTrace,
        totalSteps,
        dump: dumpState(manager),
      };
    }
  }
}

async function createManager() {
  const manager = new GameManager();
  await manager.initPromise;
  return manager;
}

test("the production planner predicts a live feeding cycle and uses the direct era cost", async () => {
  await withGameBrowser(async () => {
    const manager = await createManager();
    try {
      const { gameState: state } = manager;
      const { workerManager: workers, eventManager: events } = manager.systems;
      state.data.currentEra = "chalcolithic";
      state.data.resources = { population: 30, grain: 1, crucibles: 2, sticks: 10_000 };
      const caster = config.eraData.chalcolithic.workers.find(({ id }) => id === "copperCaster");
      state.data.workers = { [caster.id]: 3 };
      workers.workCycleCounts[caster.id] = workers.getFoodCycleInterval() - 1;
      workers.productionRemainders.copperIngots = 0.9;
      assert.equal(events.triggerEvent("Cracked Kilns"), true);
      assert.equal(events.choose("kilnCracks", "fireInBatches"), true);
      const original = structuredClone(state.data);

      const plan = getProductionPlan(manager);
      const cycle = workers.calculateWorkerCycle(caster.id, caster);
      const casterView = plan.workers.find(({ id }) => id === caster.id);
      assert.deepEqual(casterView.limitingInputs, ["crucibles"]);
      assert.equal(casterView.foodStatus, "hungry");
      const copper = plan.resources.find(({ resource }) => resource === "copperIngots");
      assert.ok(Math.abs(copper.rate * caster.interval / 1000 - cycle.production.copperIngots.yield) < 1e-10);
      assert.equal(plan.resources.find(({ resource }) => resource === "sticks").capMultiplier, config.softCaps.capPenalty);
      assert.equal(plan.resources.find(({ resource }) => resource === "clayTokens").rate, 0);
      assert.equal(plan.nextEra, "bronze");
      assert.equal(plan.bottlenecks.find(({ resource }) => resource === "copperIngots").required, 100);
      assert.deepEqual(state.data, original);

      workers.performWorkerWork(caster.id, caster);
      assert.equal(state.getResource("grain"), original.resources.grain - cycle.food.grain);
      assert.equal(state.getResource("crucibles"), original.resources.crucibles - cycle.inputs.crucibles);
      assert.equal(state.getResource("copperIngots"), cycle.production.copperIngots.whole);
      assert.equal(workers.getFoodStatus(caster.id), casterView.foodStatus);

      state.data.currentEra = "neolithic";
      const parent = getProductionPlan(manager);
      assert.equal(parent.nextEra, "bronze");
      assert.deepEqual(parent.bottlenecks.map(({ resource }) => resource).sort(),
        Object.keys(config.eraData.neolithic.advancementCost).sort());
    } finally {
      manager.destroy();
    }
  });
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

test(
  "a fresh save can reach every era by playing greedily",
  {
  },
  async () => {
    await withGameBrowser(async (storage) => {
      await withDeterministicRandom(async () => {
        const manager = await createManager();
        try {
          const result = drivePlaythrough(manager);
          assert.equal(
            result.stuckAt,
            null,
            `greedy playthrough stalled in ${result.stuckAt} after ${result.totalSteps} steps:\n${result.dump}`,
          );
          for (const transition of result.eraTrace) {
            assert.ok(
              transition.advanced,
              `advanceEra() from ${transition.from} returned false`,
            );
          }
          assert.equal(result.era, config.eraOrder[config.eraOrder.length - 1]);
        } finally {
          manager.destroy();
        }
      });
    });
  },
);

test("no code path drives a resource negative or non-finite during simulated play", async () => {
  await withGameBrowser(async (storage) => {
    await withDeterministicRandom(async () => {
      const manager = await createManager();
      try {
        const result = drivePlaythrough(manager);
        // every step of the driven horizon already passed through
        // assertNumericInvariants; reaching this line means no resource ever
        // went negative or non-finite and lifetime production never decreased.
        assert.ok(
          result.totalSteps > 100,
          "driven horizon too short to be meaningful",
        );
        assert.equal(result.complete, true, `playthrough stopped in ${result.stuckAt}`);
      } finally {
        manager.destroy();
      }
    });
  });
});

test("every era can be cleared from its starter pack alone", async () => {
  // a player who advances the moment they can, or spends their surplus on
  // wonders and routes, arrives with nothing carried over. wiping all stock
  // on entry proves no era depends on leftovers to reach its own producers
  await withGameBrowser(async () => {
    await withDeterministicRandom(async () => {
      const manager = await createManager();
      const grantPack = manager.onEraTransition.bind(manager);
      manager.onEraTransition = (toEra) => {
        const { resources } = manager.gameState.data;
        for (const resource of Object.keys(resources)) {
          if (resource !== "population") delete resources[resource];
        }
        grantPack(toEra);
      };
      try {
        const result = drivePlaythrough(manager);
        assert.equal(
          result.stuckAt,
          null,
          `playthrough without carried stock stalled in ${result.stuckAt}:\n${result.dump}`,
        );
      } finally {
        manager.destroy();
      }
    });
  });
});

// plays paleolithic from scratch until the advancement threshold is met
function bootstrapToAdvancement(manager, label) {
  for (let step = 0; step < STEP_CAP_PER_ERA; step++) {
    purchasePass(manager);
    productionPass(manager);
    growthPass(manager);
    if (manager.gameState.canAdvanceEra()) return step;
  }
  assert.fail(
    `${label}: bootstrap never reached canAdvanceEra\n${dumpState(manager)}`,
  );
}

test("prestige can never leave a player unable to progress", async () => {
  await withGameBrowser(async (storage) => {
    await withDeterministicRandom(async () => {
      const manager = await createManager();
      try {
        const state = manager.gameState;
        const pm = manager.systems.prestigeManager;

        // bootstrap paleolithic and enter neolithic so prestige unlocks
        bootstrapToAdvancement(manager, "first run");
        assert.ok(manager.advanceEra(), "entering neolithic failed");
        assert.equal(state.data.currentEra, "neolithic");

        const epBefore = pm.calculateEPGain();
        const gained = pm.prestige();
        assert.equal(
          gained,
          epBefore,
          "banked EP diverged from the quoted gain",
        );

        // post-prestige shape equals a valid fresh-run state
        assert.equal(state.data.currentEra, config.eraOrder[0]);
        assert.deepEqual(
          Object.keys(state.data.workers),
          [],
          "workers survived prestige",
        );
        assert.ok(
          state.getResource("population") >= 1,
          "fresh run lost its founder population",
        );
        assert.ok(state.getResource("sticks") > 0, "starter sticks missing");
        assert.ok(state.getResource("stones") > 0, "starter stones missing");
        assert.ok(
          !Object.values(state.data.upgrades).some(Boolean),
          "upgrades survived prestige",
        );

        const prestigeData = pm.getPrestigeData();
        assert.equal(prestigeData.evolutionPoints, gained);
        assert.equal(prestigeData.lifetimeEP, gained);
        assert.equal(prestigeData.totalResets, 1);
        assert.ok(prestigeData.completedEras.includes("paleolithic"));

        // replay: the fresh run must be able to progress again
        bootstrapToAdvancement(manager, "post-prestige replay");

        // perk leg: tier-1 perk must not brick subsequent runs either
        const quickStart = config.prestigeTalentTree.find(
          (p) => p.id === "quickStart",
        );
        if (pm.getPrestigeData().evolutionPoints < quickStart.cost) {
          // test arrangement so the perk leg can run regardless of run yield
          pm.getPrestigeData().evolutionPoints += quickStart.cost;
        }
        assert.ok(pm.purchasePerk("quickStart"), "quickStart purchase failed");
        assert.ok(pm.hasPerk("quickStart"));

        bootstrapToAdvancement(manager, "perk-owned run");
        assert.ok(manager.advanceEra(), "re-entering neolithic failed");

        const pointsBeforeSecond = pm.getPrestigeData().evolutionPoints;
        const lifetimeEPBefore = pm.getPrestigeData().lifetimeEP;
        const epSecond = pm.calculateEPGain();
        assert.ok(epSecond > 0, "second run earned no EP");
        const gainedSecond = pm.prestige();
        assert.equal(gainedSecond, epSecond);
        assert.equal(
          pm.getPrestigeData().evolutionPoints,
          pointsBeforeSecond + gainedSecond,
        );
        assert.equal(
          pm.getPrestigeData().lifetimeEP,
          lifetimeEPBefore + gainedSecond,
        );
        assert.equal(pm.getPrestigeData().totalResets, 2);
        assert.ok(!Object.values(state.data.upgrades).some(Boolean));

        // quickStart evidence: resources a bare reset never ships are present
        for (const resource of ["meat", "cookedMeat", "bones", "fur"]) {
          assert.ok(
            state.getResource(resource) > 0,
            `perk run did not seed ${resource}`,
          );
        }

        bootstrapToAdvancement(manager, "post-perk replay");
      } finally {
        manager.destroy();
      }
    });
  });
});

// asserts every documented transition promise around one advanceEra() call
function checkedAdvance(manager) {
  const state = manager.gameState;
  const currentEra = state.data.currentEra;
  const nextEra = manager.getNextEra(currentEra);
  assert.ok(nextEra, `no successor era from ${currentEra}`);
  const advancementCost = config.eraData[currentEra].advancementCost || {};
  const pack = ERA_STARTER_PACKS[nextEra] || {};
  const packMult = config.balance?.eraStarterPackMultiplier ?? 1;

  const preResources = { ...state.data.resources };
  const ownedUpgrades = Object.keys(state.data.upgrades).filter(
    (id) => state.data.upgrades[id] === true,
  );

  assert.ok(
    state.canAdvanceEra(),
    `drive claimed ${currentEra} was ready but canAdvanceEra disagrees`,
  );
  assert.equal(
    manager.advanceEra(),
    true,
    `advanceEra() from ${currentEra} failed`,
  );
  assert.equal(state.data.currentEra, nextEra);

  // population is a threshold, never spent
  assert.equal(
    state.getResource("population"),
    preResources.population ?? 0,
    `population changed across ${currentEra} -> ${nextEra}`,
  );

  // non-population costs deducted exactly, starter-pack arrivals credited
  for (const [resource, amount] of Object.entries(advancementCost)) {
    if (resource === "population") continue;
    const grant =
      resource in pack ? Math.max(1, Math.floor(pack[resource] * packMult)) : 0;
    const expected = (preResources[resource] || 0) - amount + grant;
    assert.equal(
      state.getResource(resource),
      expected,
      `${resource} bookkeeping broke across ${currentEra} -> ${nextEra}`,
    );
  }

  // every entry-pack resource increased by its configured grant; resources
  // this era's cost also charges are covered by the exact arithmetic above,
  // since spending them first can make their net change negative
  for (const [resource, amount] of Object.entries(pack)) {
    if (resource in advancementCost) continue;
    const grant = Math.max(1, Math.floor(amount * packMult));
    assert.ok(
      state.getResource(resource) >= (preResources[resource] || 0) + grant,
      `starter pack for ${nextEra} did not credit ${resource}`,
    );
  }
  // note: the per-key grant checks above already prove the pack arrived; a
  // "some resource appeared from nothing" heuristic would be false-failing
  // where earlier eras legitimately leak pack resources forward (iron
  // engineers produce cities before classical begins)

  // out-of-era workers released, upgrades persist, capacity clamp engaged
  const allowed = new Set(
    (config.eraData[nextEra].workers || []).map((w) => w.id),
  );
  for (const workerId of Object.keys(state.data.workers)) {
    assert.ok(
      allowed.has(workerId),
      `worker ${workerId} survived transition into ${nextEra}`,
    );
  }
  for (const id of ownedUpgrades) {
    assert.ok(state.hasUpgrade(id), `upgrade ${id} lost across transition`);
  }
  assert.ok(
    state.getResource("population") <= state.getPopulationCapacity(nextEra),
    `population exceeds the ${nextEra} cap immediately after transition`,
  );

  // an unearned immediate repeat is refused cleanly and leaves state untouched
  const snapshot = JSON.stringify(state.data.resources);
  assert.equal(
    manager.advanceEra(),
    false,
    "unearned repeat advance succeeded",
  );
  assert.equal(state.data.currentEra, nextEra);
  assert.equal(
    JSON.stringify(state.data.resources),
    snapshot,
    "refused advance mutated resources",
  );
  return true;
}

// tops up whatever the current era's advancement cost still needs
function arrangeAffordability(manager) {
  const state = manager.gameState;
  const cost = config.eraData[state.data.currentEra].advancementCost || {};
  for (const [resource, amount] of Object.entries(cost)) {
    if (resource === "population") continue;
    const deficit = amount - state.getResource(resource);
    if (deficit > 0) state.addResource(resource, deficit + 10);
  }
  const populationDeficit =
    (cost.population || 0) - state.getResource("population");
  if (populationDeficit > 0) state.addResource("population", populationDeficit);
}

test("era transitions preserve exactly what the design promises", async () => {
  await withGameBrowser(async (storage) => {
    await withDeterministicRandom(async () => {
      const manager = await createManager();
      try {
        // organic play through five consecutive transitions
        const result = drivePlaythrough(manager, {
          stopAfterEra: "medieval",
          onAdvance: checkedAdvance,
        });
        assert.equal(result.stuckAt, null);
        assert.equal(result.era, "medieval");
        assert.ok(result.eraTrace.length >= 5);
        assert.equal(manager.systems.prestigeManager.getPrestigeData().totalResets, 0);
        assert.ok(manager.gameState.getLifetimeProduced("clayTokens") >= 8);
        assert.ok(manager.gameState.getLifetimeProduced("coins") >= 25);

        // arranged affordability carries the same checks into later eras
        for (const target of ["renaissance", "enlightenment", "industrial"]) {
          arrangeAffordability(manager);
          checkedAdvance(manager);
          assert.equal(manager.gameState.data.currentEra, target);
        }
      } finally {
        manager.destroy();
      }
    });
  });
});
