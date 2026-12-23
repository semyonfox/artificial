
import { config } from "../core/config.js";
import { getEraBranches, isEraUnlocked } from "../core/data/eras.js";
import { getPopulationSupportResources } from "../core/resourceUtils.js";

function getMissing(cost, available) {
  return Object.keys(cost || {}).filter((resource) => !available.has(resource));
}

function addKeys(set, ...records) {
  for (const record of records) {
    for (const key of Object.keys(record || {})) set.add(key);
  }
}

export class ProgressionValidator {
  constructor() {
    this.eraData = config.eraData;
  }

  validate() {
    const issues = [];
    const reachable = new Set(["population"]);
    const upgrades = new Set();

    for (const eraId of config.eraOrder) {
      this.#validateEra(eraId, reachable, upgrades, issues);
      for (const { id } of getEraBranches(eraId)) {
        const branch = this.eraData[id];
        const missing = getMissing(branch.entryCost, reachable);
        if (missing.length > 0) {
          issues.push({
            era: id,
            kind: "unreachable_branch_entry_resources",
            resources: missing,
            message: `era '${id}' cannot be entered from '${eraId}': ${missing.join(", ")} has no reachable producer`,
          });
        }
        // branch production cannot make a main ladder requirement reachable
        this.#validateEra(id, new Set(reachable), new Set(upgrades), issues);
      }
    }

    return { ok: issues.length === 0, issues };
  }

  #validateEra(eraId, reachable, upgrades, issues) {
    const era = this.eraData[eraId];
    if (!era) return;

    const isUnlocked = ({ requiresUpgrade }) => !requiresUpgrade || upgrades.has(requiresUpgrade);
    const canPay = (cost) => getMissing(cost, reachable).length === 0;

    // each pass can unlock producers for the next, so repeat until nothing new turns up
    let known;
    do {
      known = reachable.size + upgrades.size;

      for (const action of era.actions || []) {
        if (isUnlocked(action) && canPay(action.consumes)) addKeys(reachable, action.produces, action.bonusChance);
      }
      for (const upgrade of era.upgrades || []) {
        if (isUnlocked(upgrade) && canPay(upgrade.cost)) upgrades.add(upgrade.id);
      }
      for (const worker of era.workers || []) {
        if (isUnlocked(worker) && canPay(worker.cost) && canPay(worker.consumes)) addKeys(reachable, worker.produces);
      }
    } while (reachable.size + upgrades.size > known);

    const missingAdvancement = getMissing(era.advancementCost, reachable);
    if (missingAdvancement.length > 0) {
      issues.push({
        era: eraId,
        kind: "unreachable_advancement_resources",
        resources: missingAdvancement,
        message: `era '${eraId}' cannot advance: ${missingAdvancement.join(", ")} not reachable from any action, upgrade, or worker`,
      });
    }

    for (const upgrade of era.upgrades || []) {
      if (upgrades.has(upgrade.id)) continue;
      const missing = getMissing(upgrade.cost, reachable);
      if (missing.length > 0) {
        issues.push({
          era: eraId,
          kind: "unpurchasable_upgrade",
          upgrade: upgrade.id,
          resources: missing,
          message: `era '${eraId}' upgrade '${upgrade.id}' can never be purchased: ${missing.join(", ")} has no producer reachable in this era`,
        });
      }
    }

    for (const [routeId, route] of Object.entries(config.tradeRoutes)) {
      if (route.unlockEra !== eraId) continue;
      const missing = getMissing(route.cost, reachable);
      if (missing.length > 0) {
        issues.push({
          era: eraId,
          kind: "unaffordable_trade_route",
          route: routeId,
          resources: missing,
          message: `era '${eraId}' route '${routeId}' can never be established: ${missing.join(", ")} has no producer reachable in this era`,
        });
      }
    }

    // ADR-0003
    const ongoing = new Set(getPopulationSupportResources(eraId));
    const hireable = (era.workers || []).filter((worker) => isUnlocked(worker) && canPay(worker.cost));
    for (const action of era.actions || []) {
      if (isUnlocked(action)) addKeys(ongoing, action.produces, action.bonusChance);
    }
    for (const worker of hireable) addKeys(ongoing, worker.produces);
    for (const route of Object.values(config.tradeRoutes)) {
      if (isEraUnlocked(eraId, route.unlockEra)) addKeys(ongoing, route.produces);
    }
    for (const worker of hireable) {
      const missing = getMissing(worker.consumes, ongoing);
      if (missing.length > 0) {
        issues.push({
          era: eraId,
          kind: "worker_inputs_not_ongoing",
          worker: worker.id,
          resources: missing,
          message: `era '${eraId}' worker '${worker.id}' consumes ${missing.join(", ")} which its own era cannot produce; fleet starves of inputs after advancing`,
        });
      }
    }
  }

  runAndReport() {
    const result = this.validate();
    if (result.ok) {
      console.info("[progression] all eras pass reachability check");
    } else {
      console.warn("[progression] softlock risks detected:");
      result.issues.forEach((i) => console.warn(" -", i.message));
    }
    return result;
  }
}
