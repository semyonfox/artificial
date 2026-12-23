import { config } from "./config.js";

export function normalizeEraKey(eraKey) {
  if (typeof eraKey !== "string" || eraKey.length === 0) {
    return "paleolithic";
  }

  const normalized = eraKey.trim().toLowerCase();
  const legacyEraMap = {
    mesolithic: "neolithic",
    bronzeage: "bronze",
    ironage: "iron",
    classicalera: "classical",
    medievalera: "medieval",
    renaissanceera: "renaissance",
    enlightenmentera: "enlightenment",
    industrialage: "industrial",
    electricage: "electric",
    atomicage: "atomic",
    informationage: "information",
    spaceage: "space",
    galacticage: "galactic",
    universalage: "universal",
  };

  const mapped = legacyEraMap[normalized] || normalized;
  return Object.hasOwn(config.eraData, mapped) ? mapped : "paleolithic";
}

export function migrateLegacySave(data, parsedData) {
  if (!parsedData || typeof parsedData !== "object") return;

  if (Array.isArray(parsedData.unlockedUpgrades)) {
    parsedData.unlockedUpgrades.forEach((upgradeId) => {
      if (typeof upgradeId === "string" && Object.hasOwn(data.upgrades, upgradeId)) {
        data.upgrades[upgradeId] = true;
      }
    });
  }

  if (parsedData.workers && typeof parsedData.workers.forager === "number") {
    const count = parsedData.workers.forager;
    data.workers.gatherer = (data.workers.gatherer || 0) + count;
    if (data.workers.forager !== undefined)
      delete data.workers.forager;
  }

  if (parsedData.resources) {
    const r = parsedData.resources;
    if (typeof r.rawMeat === "number" && r.rawMeat > 0) {
      data.resources.meat = (data.resources.meat || 0) + r.rawMeat;
      if (data.resources.rawMeat !== undefined)
        delete data.resources.rawMeat;
    }
    if (typeof r.hide === "number" && r.hide > 0) {
      data.resources.fur = (data.resources.fur || 0) + r.hide;
      if (data.resources.hide !== undefined)
        delete data.resources.hide;
    }
  }

  const sourceEra = parsedData.currentEra || data.currentEra;
  data.currentEra = normalizeEraKey(sourceEra);
}
