import { balance } from "./data/balance.js";
import { getMainEra } from "./data/eras.js";

// ADR-0003
const POPULATION_SUPPORT_RESOURCES = {
  paleolithic: ["cookedMeat", "meat"],
  neolithic: ["grain", "livestock", "cookedMeat"],
  bronze: ["grain", "livestock", "trade"],
  iron: ["grain", "livestock", "cities", "trade"],
  classical: ["grain", "aqueducts", "cities", "medicine"],
  medieval: ["agriculture", "grain", "mills"],
  renaissance: ["agriculture", "trade", "banking"],
  enlightenment: ["clockwork", "naturalHistory", "calculus"],
  industrial: ["factories", "steam", "electricity"],
  electric: ["electricity", "automobile", "chemicals"],
  atomic: ["electricity", "plastics", "television"],
  information: ["electricity", "data", "internet"],
  space: ["fusion", "spaceStations", "robotics"],
  galactic: ["robotics", "antimatter", "quantumComputers"],
  universal: ["realityEngines", "existentialEnergy", "universalConstants"],
};

export function getPopulationSupportResources(era) {
  return POPULATION_SUPPORT_RESOURCES[era] ||
    POPULATION_SUPPORT_RESOURCES[getMainEra(era)] ||
    ["grain", "agriculture", "cities"];
}

export function scaleCost(baseCost = {}, multiplier = 1) {
  const cost = {};
  for (const [resource, amount] of Object.entries(baseCost)) {
    cost[resource] = Math.ceil(amount * multiplier);
  }
  return cost;
}

export function getUpgradeCost(upgrade, prestigeManager) {
  const perkMultiplier = prestigeManager?.getUpgradeCostMultiplier() ?? 1;
  return scaleCost(upgrade.cost, perkMultiplier * balance.upgradeCostMultiplier);
}

export function formatResourceList(
  resources = {},
  resourceFormatter = (resource) => resource,
  amountFormatter = (amount) => amount,
) {
  return Object.entries(resources)
    .map(
      ([resource, amount]) =>
        `${amountFormatter(amount)} ${resourceFormatter(resource)}`,
    )
    .join(", ");
}

export function hasAnyCivSpecialization(
  civSpecializations = {},
  requiredCivs = [],
) {
  return Object.values(civSpecializations).some((civ) =>
    requiredCivs.includes(civ),
  );
}
