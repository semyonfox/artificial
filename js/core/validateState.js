import { config } from "./config.js";
import { getEraIndex, getMainEra } from "./data/eras.js";
import { isRecord } from "./isRecord.js";
import { normalizeEraKey } from "./legacySave.js";

const MAX_SAFE_STATE_VALUE = 1_000_000_000_000;
export const MAX_SAFE_PLAY_TIME_MS = 1000 * 60 * 60 * 24 * 365 * 25;

export function validateState(state) {
  const errors = [];

  const clampSafeNumber = (value, fallback = 0, max = MAX_SAFE_STATE_VALUE) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      return fallback;
    }
    return Math.min(value, max);
  };

  const initial = state.createInitialState();
  if (!Number.isInteger(state.data.schemaVersion) || state.data.schemaVersion < 1) {
    errors.push(`Invalid schema version: ${state.data.schemaVersion}`);
    state.data.schemaVersion = initial.schemaVersion;
  } else if (state.data.schemaVersion > initial.schemaVersion) {
    errors.push(`Unsupported future schema version: ${state.data.schemaVersion}`);
    state.data.schemaVersion = initial.schemaVersion;
  }

  state.data.gameStartTime = clampSafeNumber(state.data.gameStartTime, Date.now(), Date.now());
  state.data.totalPlayTime = clampSafeNumber(state.data.totalPlayTime, 0, MAX_SAFE_PLAY_TIME_MS);
  state.data.lastSave = clampSafeNumber(state.data.lastSave, 0, Date.now());

  const normalizedEra = normalizeEraKey(state.data.currentEra);
  if (normalizedEra !== state.data.currentEra) {
    errors.push(
      `Invalid current era: ${state.data.currentEra}, reset to ${normalizedEra}`,
    );
    state.data.currentEra = normalizedEra;
  }
  state.data.completedBranches = [...new Set(
    (Array.isArray(state.data.completedBranches) ? state.data.completedBranches : [])
      .filter((era) =>
        typeof era === "string" &&
        Object.hasOwn(config.eraData, era) &&
        config.eraData[era].parentEra &&
        getEraIndex(era) < getEraIndex(state.data.currentEra),
      ),
  )];

  const clampFields = (record, keys, label) => {
    for (const key of keys) {
      const clamped = clampSafeNumber(record[key]);
      if (clamped === record[key]) continue;
      errors.push(`Invalid ${label}: ${key} = ${record[key]}`);
      record[key] = clamped;
    }
  };

  clampFields(state.data.resources, Object.keys(state.data.resources), "resource value");
  const maxPopulation = state.getPopulationCapacity();
  if (state.getResource("population") > maxPopulation) {
    errors.push(`Population exceeds ${state.data.currentEra} cap; clamped to ${maxPopulation}`);
    state.data.resources.population = maxPopulation;
  }

  Object.entries(state.data.workers).forEach(([worker, count]) => {
    const clamped = Math.floor(clampSafeNumber(count, 0));
    if (clamped !== count) {
      errors.push(`Invalid worker count: ${worker} = ${count}`);
      state.data.workers[worker] = clamped;
    }
  });
  state.clampWorkersToPopulation();

  if (state.data.lifetimeProduced) {
    clampFields(state.data.lifetimeProduced, Object.keys(state.data.lifetimeProduced), "lifetimeProduced");
  }

  if (!isRecord(state.data.progression)) {
    state.data.progression = initial.progression;
  }
  clampFields(
    state.data.progression,
    ["eraProgress", "totalClicks", "totalResources", "totalWorkers", "totalUpgrades"],
    "progression value",
  );
  if (!Array.isArray(state.data.progression.achievements)) {
    state.data.progression.achievements = [];
  }

  if (!isRecord(state.data.settings)) {
    state.data.settings = { ...initial.settings };
  }
  ["autoSave", "notifications", "soundEnabled", "fastMode"].forEach((key) => {
    if (typeof state.data.settings[key] !== "boolean") {
      state.data.settings[key] = initial.settings[key];
    }
  });

  if (state.data.prestige) {
    clampFields(state.data.prestige, ["evolutionPoints", "lifetimeEP", "totalResets"], "prestige value");
    state.data.prestige.highestEra = getMainEra(normalizeEraKey(state.data.prestige.highestEra));
    if (!Array.isArray(state.data.prestige.purchasedPerks)) {
      state.data.prestige.purchasedPerks = [];
    }
    if (!Array.isArray(state.data.prestige.completedEras)) {
      state.data.prestige.completedEras = [];
    }
  }

  if (errors.length > 0) {
    console.warn("Game state validation errors:", errors);
  }

  return errors.length === 0;
}
