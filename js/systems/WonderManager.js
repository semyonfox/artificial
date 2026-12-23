
import { config } from "../core/config.js";
import { getEraIndex, isEraUnlocked } from "../core/data/eras.js";
import { hasAnyCivSpecialization } from "../core/resourceUtils.js";

export class WonderManager {
  constructor(gameState) {
    this.gameState = gameState;
    this.gameManager = null;
  }

  setGameManager(gm) {
    this.gameManager = gm;
  }

  canBuildWonder(wonderId) {
    const wonder = config.wonders[wonderId];
    if (!wonder) return { canBuild: false, reason: "Wonder not found" };

    if (this.isWonderBuilt(wonderId)) {
      return { canBuild: false, reason: "Already built" };
    }

    if (this.hasWonderInEra(wonder.era)) {
      return { canBuild: false, reason: "Already built a wonder this era" };
    }

    const { currentEra, completedBranches } = this.gameState.data;
    if (!isEraUnlocked(currentEra, wonder.era, completedBranches)) {
      return {
        canBuild: false,
        reason: `Requires ${config.eraData[wonder.era]?.name || wonder.era}`,
      };
    }

    if (!this.hasCivilizationFor(wonder)) {
      const civSpec = this.getCivSpecDetails(wonder.civilization);
      return {
        canBuild: false,
        reason: `Requires ${civSpec?.name || wonder.civilization} civilization`,
      };
    }

    if (!this.gameState.canAfford(wonder.cost)) {
      return { canBuild: false, reason: "Cannot afford" };
    }

    return { canBuild: true };
  }

  hasCivilizationFor({ civilization }) {
    return !civilization ||
      hasAnyCivSpecialization(this.gameState.data.civSpecializations, [civilization]);
  }

  getCivSpecDetails(civId) {
    for (const era of Object.keys(config.civSpecializations || {})) {
      const spec = config.civSpecializations[era].find((s) => s.id === civId);
      if (spec) return spec;
    }
    return null;
  }

  buildWonder(wonderId) {
    const { canBuild, reason } = this.canBuildWonder(wonderId);
    if (!canBuild) {
      this.gameManager?.showNotification(reason, "error");
      return false;
    }

    const wonder = config.wonders[wonderId];

    this.gameState.spendResources(wonder.cost);

    this.gameState.data.wonders.built.push(wonderId);

    this.gameManager?.showNotification(
      `Built ${wonder.name}! ${wonder.description}`,
      "success",
      6000
    );
    this.gameManager?.logGameEvent?.({
      name: `Wonder Built: ${wonder.name}`,
      description: wonder.description,
    });

    this.gameState.notifyListeners("wonderBuilt", { wonderId, wonder });

    return true;
  }

  getWonderMultiplier(resource) {
    let multiplier = 1.0;

    const builtWonders = this.gameState.data.wonders?.built || [];
    builtWonders.forEach((wonderId) => {
      const wonder = config.wonders[wonderId];
      if (wonder?.bonuses?.[resource]) {
        multiplier *= wonder.bonuses[resource];
      }
    });

    return multiplier;
  }

  isWonderBuilt(wonderId) {
    return this.gameState.data.wonders?.built?.includes(wonderId) || false;
  }

  getAvailableWonders() {
    const available = [];
    const { currentEra, completedBranches } = this.gameState.data;

    Object.entries(config.wonders).forEach(([wonderId, wonder]) => {
      if (isEraUnlocked(currentEra, wonder.era, completedBranches)) {
        const { canBuild, reason } = this.canBuildWonder(wonderId);
        const isBuilt = this.isWonderBuilt(wonderId);

        if (isBuilt || this.hasCivilizationFor(wonder)) {
          available.push({
            ...wonder,
            id: wonderId,
            canBuild,
            reason: canBuild ? null : reason,
            isBuilt,
          });
        }
      }
    });

    available.sort((a, b) => {
      return getEraIndex(a.era) - getEraIndex(b.era);
    });

    return available;
  }

  getBuiltWonders() {
    const builtWonders = this.gameState.data.wonders?.built || [];
    return builtWonders.map((wonderId) => ({
      id: wonderId,
      ...config.wonders[wonderId],
    }));
  }

  hasWonderInEra(era) {
    const builtWonders = this.gameState.data.wonders?.built || [];
    return builtWonders.some((wid) => {
      const wonder = config.wonders[wid];
      return wonder && wonder.era === era;
    });
  }
}
