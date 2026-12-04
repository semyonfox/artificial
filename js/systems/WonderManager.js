
import { config } from "../core/config.js";
import { getEraIndex, isEraUnlocked } from "../core/resourceUtils.js";

export class WonderManager {
  constructor(gameState) {
    this.gameState = gameState;
    this.gameManager = null;
  }

  setGameManager(gm) {
    this.gameManager = gm;
  }

  initialize() {
    if (!this.gameState.data.wonders) {
      this.gameState.data.wonders = { built: [] };
    }
  }

  canBuildWonder(wonderId) {
    const wonder = config.wonders[wonderId];
    if (!wonder) return { canBuild: false, reason: "Wonder not found" };

    const builtWonders = this.gameState.data.wonders?.built || [];
    if (builtWonders.includes(wonderId)) {
      return { canBuild: false, reason: "Already built" };
    }

    const eraWonders = builtWonders.filter((wid) => {
      const w = config.wonders[wid];
      return w && w.era === wonder.era;
    });
    if (eraWonders.length > 0) {
      return { canBuild: false, reason: "Already built a wonder this era" };
    }

    const { currentEra, completedBranches } = this.gameState.data;
    if (!isEraUnlocked(currentEra, wonder.era, completedBranches)) {
      return {
        canBuild: false,
        reason: `Requires ${config.eraData[wonder.era]?.name || wonder.era}`,
      };
    }

    if (wonder.civilization) {
      const civSpecs = this.gameState.data.civSpecializations || {};
      const hasCiv = Object.values(civSpecs).includes(wonder.civilization);
      if (!hasCiv) {
        const civSpec = this.getCivSpecDetails(wonder.civilization);
        return {
          canBuild: false,
          reason: `Requires ${civSpec?.name || wonder.civilization} civilization`,
        };
      }
    }

    if (!this.gameState.canAfford(wonder.cost)) {
      return { canBuild: false, reason: "Cannot afford" };
    }

    return { canBuild: true };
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

    if (!this.gameState.data.wonders) {
      this.gameState.data.wonders = { built: [] };
    }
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
    const civSpecs = this.gameState.data.civSpecializations || {};

    Object.entries(config.wonders).forEach(([wonderId, wonder]) => {
      if (isEraUnlocked(currentEra, wonder.era, completedBranches)) {
        const { canBuild, reason } = this.canBuildWonder(wonderId);

        let civMatch = true;
        if (wonder.civilization) {
          civMatch = Object.values(civSpecs).includes(wonder.civilization);
        }

        if (!wonder.civilization || civMatch || this.isWonderBuilt(wonderId)) {
          available.push({
            ...wonder,
            id: wonderId,
            canBuild,
            reason: canBuild ? null : reason,
            isBuilt: this.isWonderBuilt(wonderId),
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

  getWondersForEra(era) {
    return Object.entries(config.wonders)
      .filter(([_, wonder]) => wonder.era === era)
      .map(([id, wonder]) => ({
        ...wonder,
        id,
        isBuilt: this.isWonderBuilt(id),
        canBuild: this.canBuildWonder(id).canBuild,
      }));
  }

  hasWonderInEra(era) {
    const builtWonders = this.gameState.data.wonders?.built || [];
    return builtWonders.some((wid) => {
      const wonder = config.wonders[wid];
      return wonder && wonder.era === era;
    });
  }

  reset(includeWonders = false) {
    if (includeWonders) {
      this.gameState.data.wonders = { built: [] };
    }
  }
}
