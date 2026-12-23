import { config } from "../core/config.js";
import { getEraIndex } from "../core/data/eras.js";

export function performPrestige(manager) {
  const pm = manager.systems.prestigeManager;
  if (!pm.canPrestige()) {
    manager.showNotification(
      "Reach at least the Neolithic Era to prestige",
      "warning",
    );
    return;
  }

  const epGain = pm.calculateEPGain();
  if (
    !manager.persistence.confirm(
      `Prestige for ${epGain} Evolution Points? Return to Paleolithic and reset resources, population, workers, upgrades, paths, trade routes and events. Prestige points, perks, achievements and wonders stay.`,
    )
  ) {
    return;
  }

  // a final check records objectives reached since the last game loop check
  manager.systems.achievementManager?.checkAchievements();

  manager.systems.workerManager.resetRunState();

  const earned = pm.prestige();
  manager.clearActionCooldowns();

  if (pm.hasPerk("firstWorkers")) {
    const { workers } = manager.getCurrentEraData();
    for (const [id, count] of [["gatherer", 2], ["cook", 1]]) {
      manager.gameState.addWorker(id, count, { allowPopulationGrant: true });
      manager.systems.workerManager.startWorkerAutomation(
        id,
        workers.find((worker) => worker.id === id),
      );
    }
  }

  if (pm.hasPerk("culturalMemory")) {
    const { highestEra, completedEras } = pm.getPrestigeData();
    const highestIdx = getEraIndex(highestEra);
    const rememberedEras = new Set([...config.eraOrder.slice(0, highestIdx), ...completedEras]);
    const remembered = [];
    for (const eraKey of rememberedEras) {
      const eraConfig = config.eraData[eraKey];
      if (eraConfig?.upgrades?.length > 0) {
        const firstUpgrade = eraConfig.upgrades.reduce(
          (a, b) => (a.priority < b.priority ? a : b),
          eraConfig.upgrades[0],
        );
        if (manager.gameState.unlockUpgrade(firstUpgrade.id)) {
          remembered.push(firstUpgrade.name);
        }
      }
    }
    if (remembered.length > 0) {
      manager.showNotification(
        `Cultural Memory: ${remembered.join(", ")}`,
        "info",
        5000,
      );
    }
  }

  manager.showNotification(
    `Prestiged! Earned ${earned} EP. Multiplier: ${pm.getMultiplier().toFixed(1)}x`,
    "success",
    6000,
  );
  manager.logGameEvent({
    name: "Prestige",
    description: `Earned ${earned} Evolution Points. New multiplier: ${pm.getMultiplier().toFixed(1)}x.`,
  });

  manager.restartWorkerAutomation();
  return earned;
}
