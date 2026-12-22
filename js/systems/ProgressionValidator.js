
import { config } from "../core/config.js";
import { getEraBranches, isEraUnlocked } from "../core/data/eras.js";
import { getPopulationSupportResources } from "../core/resourceUtils.js";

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
        const missing = Object.keys(branch.entryCost || {}).filter((r) => !reachable.has(r));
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

    let changed = true;
    let safety = 0;
    while (changed && safety < 100) {
      changed = false;
      safety++;

      for (const action of era.actions || []) {
        if (action.requiresUpgrade && !upgrades.has(action.requiresUpgrade))
          continue;
        if (action.consumes) {
          const canConsume = Object.keys(action.consumes).every((r) =>
            reachable.has(r),
          );
          if (!canConsume) continue;
        }
        for (const r of Object.keys(action.produces || {})) {
          if (!reachable.has(r)) {
            reachable.add(r);
            changed = true;
          }
        }
        for (const r of Object.keys(action.bonusChance || {})) {
          if (!reachable.has(r)) {
            reachable.add(r);
            changed = true;
          }
        }
      }

      for (const upgrade of era.upgrades || []) {
        if (upgrades.has(upgrade.id)) continue;
        if (upgrade.requiresUpgrade && !upgrades.has(upgrade.requiresUpgrade))
          continue;
        const cost = upgrade.cost || {};
        if (Object.keys(cost).every((r) => reachable.has(r))) {
          upgrades.add(upgrade.id);
          changed = true;
        }
      }

      for (const worker of era.workers || []) {
        if (worker.requiresUpgrade && !upgrades.has(worker.requiresUpgrade))
          continue;
        const cost = worker.cost || {};
        if (!Object.keys(cost).every((r) => reachable.has(r))) continue;
        if (worker.consumes) {
          const canConsume = Object.keys(worker.consumes).every((r) =>
            reachable.has(r),
          );
          if (!canConsume) continue;
        }
        for (const r of Object.keys(worker.produces || {})) {
          if (!reachable.has(r)) {
            reachable.add(r);
            changed = true;
          }
        }
      }
    }

    if (era.advancementCost) {
      const missing = Object.keys(era.advancementCost).filter(
        (r) => !reachable.has(r),
      );
      if (missing.length > 0) {
        issues.push({
          era: eraId,
          kind: "unreachable_advancement_resources",
          resources: missing,
          message: `era '${eraId}' cannot advance: ${missing.join(", ")} not reachable from any action, upgrade, or worker`,
        });
      }
    }

    for (const upgrade of era.upgrades || []) {
      if (upgrades.has(upgrade.id)) continue;
      const missing = Object.keys(upgrade.cost || {}).filter(
        (r) => !reachable.has(r),
      );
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

    for (const [routeId, route] of Object.entries(config.tradeRoutes || {})) {
      if (route.unlockEra !== eraId) continue;
      const missing = Object.keys(route.cost || {}).filter((r) => !reachable.has(r));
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
    for (const action of era.actions || []) {
      if (action.requiresUpgrade && !upgrades.has(action.requiresUpgrade))
        continue;
      for (const r of Object.keys(action.produces || {})) ongoing.add(r);
      for (const r of Object.keys(action.bonusChance || {})) ongoing.add(r);
    }
    for (const worker of era.workers || []) {
      if (worker.requiresUpgrade && !upgrades.has(worker.requiresUpgrade))
        continue;
      if (!Object.keys(worker.cost || {}).every((r) => reachable.has(r)))
        continue;
      for (const r of Object.keys(worker.produces || {})) ongoing.add(r);
    }
    for (const route of Object.values(config.tradeRoutes || {})) {
      if (!isEraUnlocked(eraId, route.unlockEra)) continue;
      for (const r of Object.keys(route.produces || {})) ongoing.add(r);
    }
    for (const worker of era.workers || []) {
      if (!worker.consumes) continue;
      if (worker.requiresUpgrade && !upgrades.has(worker.requiresUpgrade))
        continue;
      if (!Object.keys(worker.cost || {}).every((r) => reachable.has(r)))
        continue;
      const missing = Object.keys(worker.consumes).filter(
        (r) => !ongoing.has(r),
      );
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
