import { achievementCategories } from "./data/achievements.js";
import { eventRules } from "./data/events.js";
import { resourceIcons as physicalResourceIcons } from "./data/resources.js";

const RESOURCE_MAP_FIELDS = new Set([
  "cost",
  "advancementCost",
  "entryCost",
  "produces",
  "consumes",
  "bonus",
  "bonuses",
  "bonusChance",
  "penalties",
  "requirements",
]);

const COST_FIELDS = new Set(["cost", "advancementCost", "entryCost", "consumes"]);

function isPositiveNumber(value) {
  return Number.isFinite(value) && value > 0;
}

export function validateConfig(config) {
  const errors = [];
  const mainEras = new Set(config.eraOrder);
  const eras = new Set(Object.keys(config.eraData));
  const currencies = new Set();
  const workers = new Set();
  const upgrades = new Set();
  const civilizations = new Set();
  const specializations = new Set();
  const perks = new Set();

  function collectIds(entries = [], path, ids = new Set()) {
    for (const [index, { id }] of entries.entries()) {
      if (typeof id !== "string" || id.trim() === "") {
        errors.push(`${path}[${index}] is missing an id`);
      } else if (ids.has(id)) {
        errors.push(`${path}[${index}] has duplicate id "${id}"`);
      } else {
        ids.add(id);
      }
    }
  }

  function checkEra(era, path) {
    if (!eras.has(era)) errors.push(`${path} references unknown era "${era}"`);
  }

  function checkResource(resource, path) {
    for (const registry of ["resourceIcons", "resourceEra"]) {
      if (!Object.hasOwn(config[registry], resource)) {
        errors.push(
          `${path} references resource "${resource}" missing from ${registry}`,
        );
      }
    }
  }

  if (mainEras.size !== config.eraOrder.length) {
    errors.push("eraOrder contains duplicate eras");
  }
  for (const era of mainEras) {
    if (!eras.has(era)) {
      errors.push(`eraOrder references era "${era}" missing from eraData`);
    }
  }
  for (const [era, data] of Object.entries(config.eraData)) {
    if (mainEras.has(era)) {
      if (Object.hasOwn(data, "parentEra") || Object.hasOwn(data, "entryCost")) {
        errors.push(`main era "${era}" cannot define a branch parent or entry cost`);
      }
    } else {
      const { parentEra } = data;
      if (!mainEras.has(parentEra) || parentEra === config.eraOrder.at(-1)) {
        errors.push(`eraData.${era}.parentEra must be a non-final main era`);
      }
      const caps = config.balance.maxPopulationPerEra;
      for (const [field, cap] of [
        ["entryCost", caps[parentEra]],
        ["advancementCost", caps[era] ?? caps[parentEra]],
      ]) {
        const cost = data[field];
        const path = `eraData.${era}.${field}`;
        if (!cost || typeof cost !== "object" || Array.isArray(cost) || Object.keys(cost).length === 0) {
          errors.push(`${path} must specify a resource cost`);
        } else if (cost.population > cap) {
          errors.push(`${path}.population exceeds the era's population cap`);
        }
      }
    }
    collectIds(data.actions, `eraData.${era}.actions`);
    // workers and upgrades key persistent state across eras
    collectIds(data.workers, `eraData.${era}.workers`, workers);
    collectIds(data.upgrades, `eraData.${era}.upgrades`, upgrades);
  }
  for (const [era, definition] of Object.entries(config.currenciesByEra)) {
    const path = `currenciesByEra.${era}`;
    checkEra(era, path);
    const { id, icon } = definition ?? {};
    if (typeof id !== "string" || !/^[a-z][a-zA-Z0-9]*$/.test(id) || Object.hasOwn(Object.prototype, id)) {
      errors.push(`${path} has an invalid currency id`);
      continue;
    }
    if (currencies.has(id) || Object.hasOwn(physicalResourceIcons, id)) {
      errors.push(`${path} has duplicate resource id "${id}"`);
    }
    currencies.add(id);
    checkResource(id, path);
    if (typeof icon !== "string" || !icon.trim() || config.resourceIcons[id] !== icon) {
      errors.push(`${path} must specify the registered currency icon`);
    }
    const tier = config.eraOrder.indexOf(config.eraData[era]?.parentEra ?? era);
    if (config.resourceEra[id] !== tier) {
      errors.push(`${path} must use its owning era's resource tier`);
    }
  }
  for (const [era, choices] of Object.entries(config.eraSpecializations)) {
    collectIds(choices, `eraSpecializations.${era}`);
    for (const choice of choices) specializations.add(choice.id);
  }
  for (const [era, choices] of Object.entries(config.civSpecializations)) {
    collectIds(choices, `civSpecializations.${era}`, civilizations);
  }
  collectIds(config.prestigeTalentTree, "prestigeTalentTree", perks);
  collectIds(config.achievements, "achievements");

  const achievementReferences = {
    route: new Set(Object.keys(config.tradeRoutes)),
    wonder: new Set(Object.keys(config.wonders)),
    perk: perks,
    specialization: specializations,
  };
  for (const achievement of config.achievements) {
    const path = `achievements.${achievement.id}`;
    if (!Object.hasOwn(achievementCategories, achievement.category)) {
      errors.push(`${path} has unknown category "${achievement.category}"`);
    }
    if (achievement.resource !== undefined) {
      checkResource(achievement.resource, `${path}.resource`);
    }
    for (const [field, ids] of Object.entries(achievementReferences)) {
      if (Object.hasOwn(achievement, field) && !ids.has(achievement[field])) {
        errors.push(`${path}.${field} references unknown ${field} "${achievement[field]}"`);
      }
    }
  }

  for (const [path, record] of [
    ["resourcesByEra", config.resourcesByEra],
    ["events", config.events],
    ["eraSpecializations", config.eraSpecializations],
    ["civSpecializations", config.civSpecializations],
    ["balance.maxPopulationPerEra", config.balance.maxPopulationPerEra],
  ]) {
    for (const era of Object.keys(record)) checkEra(era, `${path}.${era}`);
  }

  for (const era of mainEras) {
    if (!config.events[era]?.length) errors.push(`events.${era} must define an event`);
  }
  const eventIds = new Set();
  for (const [era, entries] of Object.entries(config.events)) {
    if (!Array.isArray(entries) || !entries.length) {
      errors.push(`events.${era} must be a non-empty event list`);
      continue;
    }
    collectIds(entries, `events.${era}`, eventIds);
    for (const event of entries) {
      const path = `events.${era}.${event.id}`;
      if (Object.hasOwn(event, "effect")) errors.push(`${path}.effect must be migrated to choices`);
      if (!Array.isArray(event.choices) || event.choices.length < 2) {
        errors.push(`${path} must have at least two choices`);
        continue;
      }
      collectIds(event.choices, `${path}.choices`);
      const fallback = event.choices.find(({ id }) => id === event.defaultChoice);
      if (!fallback?.cost || Object.keys(fallback.cost).length) {
        errors.push(`${path} must name a free default choice`);
      }
      for (const choice of event.choices) {
        const choicePath = `${path}.choices.${choice.id}`;
        if (!Number.isInteger(choice.durationMs) || choice.durationMs <= 0 ||
            choice.durationMs > eventRules.maxEffectMs) {
          errors.push(`${choicePath}.durationMs must be between 1 and ${eventRules.maxEffectMs}`);
        }
        for (const field of ["cost", "modifiers", "boon"]) {
          const map = choice[field];
          if (field === "boon" && map === undefined) continue;
          if (!map || typeof map !== "object" || Array.isArray(map)) {
            errors.push(`${choicePath}.${field} must be a resource map`);
            continue;
          }
          for (const [resource, value] of Object.entries(map)) {
            if (field !== "cost") checkResource(resource, `${choicePath}.${field}`);
            if (field === "cost" && resource === "population") {
              errors.push(`${choicePath} cannot spend population as a resource`);
            }
            if (field === "modifiers" && (!Number.isFinite(value) || value < 0.5 || value > 2)) {
              errors.push(`${choicePath}.modifiers.${resource} must be between 0.5 and 2`);
            }
            if (field === "boon" && (!Number.isFinite(value) || value <= 1 || value > 1.1)) {
              errors.push(`${choicePath}.boon.${resource} must be above 1 and at most 1.1`);
            }
          }
        }
        if (choice.populationLoss !== undefined &&
            (!isPositiveNumber(choice.populationLoss) || choice.populationLoss > 0.05)) {
          errors.push(`${choicePath}.populationLoss must be above 0 and at most 0.05`);
        }
        if (choice.routeMultiplier !== undefined &&
            (!Number.isFinite(choice.routeMultiplier) || choice.routeMultiplier < 1 || choice.routeMultiplier > 2)) {
          errors.push(`${choicePath}.routeMultiplier must be between 1 and 2`);
        }
      }
    }
  }

  for (const [resource, index] of Object.entries(config.resourceEra)) {
    if (!Number.isInteger(index) || index < 0 || index >= config.eraOrder.length) {
      errors.push(`resourceEra.${resource} references unknown era index ${index}`);
    }
  }
  const eraIndices = new Set(Object.keys(config.eraOrder));
  for (const index of Object.keys(config.softCaps.base)) {
    if (!eraIndices.has(index)) {
      errors.push(`softCaps.base references unknown era index "${index}"`);
    }
  }
  for (const [era, resources] of Object.entries(config.resourcesByEra)) {
    for (const resource of resources) {
      checkResource(resource, `resourcesByEra.${era}`);
      if (currencies.has(resource)) {
        errors.push(`resourcesByEra.${era} lists currency "${resource}" as a physical resource`);
      }
    }
  }
  for (const [perk, resources] of Object.entries(config.eraMasteryResources)) {
    const path = `eraMasteryResources.${perk}`;
    if (!perks.has(perk)) errors.push(`${path} references unknown perk "${perk}"`);
    for (const resource of resources) checkResource(resource, path);
  }
  for (const [resource, multipliers] of Object.entries(
    config.efficiencyMultipliers,
  )) {
    const path = `efficiencyMultipliers.${resource}`;
    checkResource(resource, path);
    for (const upgrade of Object.keys(multipliers)) {
      if (!upgrades.has(upgrade)) {
        errors.push(`${path} references unknown upgrade "${upgrade}"`);
      }
    }
  }
  for (const [route, { unlockCivs }] of Object.entries(config.tradeRoutes)) {
    for (const civ of unlockCivs ?? []) {
      if (!civilizations.has(civ)) {
        errors.push(
          `tradeRoutes.${route}.unlockCivs references unknown civilization "${civ}"`,
        );
      }
    }
  }

  const references = {
    era: ["era", eras],
    unlockEra: ["era", eras],
    requiresEra: ["era", eras],
    requiresCompletedEra: ["era", eras],
    requiresUpgrade: ["upgrade", upgrades],
    requiresWorker: ["worker", workers],
    civilization: ["civilization", civilizations],
    currency: ["currency", currencies],
  };

  function visit(value, path, section, key) {
    if (value === null || typeof value !== "object") return;
    if (key !== undefined && Object.hasOwn(value, "id") && value.id !== key) {
      errors.push(`${path} has id "${value.id}" but its key is "${key}"`);
    }
    const inArray = Array.isArray(value);
    for (const [field, entry] of Object.entries(value)) {
      const entryPath = inArray ? `${path}[${field}]` : `${path}.${field}`;
      if (entry != null && Object.hasOwn(references, field)) {
        const [kind, ids] = references[field];
        if (!ids.has(entry)) {
          errors.push(`${entryPath} references unknown ${kind} "${entry}"`);
        }
      }
      if (
        entry && typeof entry === "object" &&
        RESOURCE_MAP_FIELDS.has(field)
      ) {
        // specialisations can multiply either a resource or a worker's output
        const allowsWorkers =
          (section === "eraSpecializations" || section === "civSpecializations") &&
          (field === "bonuses" || field === "penalties");
        for (const [resource, amount] of Object.entries(entry)) {
          if (!allowsWorkers || !workers.has(resource)) {
            checkResource(resource, entryPath);
          }
          if (COST_FIELDS.has(field) && !isPositiveNumber(amount)) {
            errors.push(`${entryPath}.${resource} must be a positive number`);
          }
          if (
            field === "bonusChance" &&
            (!isPositiveNumber(amount?.amount) || !isPositiveNumber(amount?.probability))
          ) {
            errors.push(
              `${entryPath}.${resource} must have a positive amount and probability`,
            );
          }
        }
      }
      visit(entry, entryPath, section, inArray ? undefined : field);
    }
  }

  for (const [section, value] of Object.entries(config)) {
    if (section === "currenciesByEra") continue;
    visit(value, section, section, section);
  }
  return errors;
}
