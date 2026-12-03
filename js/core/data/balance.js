// Game balance variables
export const gameVariables = {
  meatProduction: 1,
  foodProduction: 1,
  workerFoodConsumption: 1, // 1 food per 3 work cycles (tracked in WorkerManager)
  workerFoodCycleInterval: 3, // consume food every N work cycles
  researchSpeed: 1,
  populationGrowth: 1,
};

// Resource efficiency multipliers by upgrade (keep tight)
export const efficiencyMultipliers = {
  sticks: { stoneKnapping: 1.2, boneTools: 1.5, shelterBuilding: 1.3 },
  stones: { stoneKnapping: 1.5, boneTools: 1.8 },
  meat: { stoneKnapping: 2.0, boneTools: 2.5, clothing: 1.3 },
  grain: { agriculture: 2.0, animalDomestication: 1.5, pottery: 1.2 },
  bronze: {
    alloying: 2.0,
    theWheel: 1.3,
    classicalMathematics: 1.2,
    castCopper: 1.25,
  },
  iron: { ironSmelting: 1.5, bloomery: 2.0 },
  steel: { bloomery: 1.5, bessemer: 2.0 },
  coal: { steamEngine: 1.3 },
  knowledge: { scientificMethod: 2.0, softwareEngineering: 1.5 },
  copper: { copperMining: 1.5, tinMining: 1.3, castCopper: 1.25 },
  tin: { tinMining: 1.5, copperMining: 1.3 },
  silicon: { transistor: 1.2, microprocessor: 2.0 },
  computers: {
    transistor: 1.2,
    microprocessor: 1.5,
    softwareEngineering: 1.3,
  },
  rockets: { spaceRobotics: 1.5 },
  robotics: { spaceRobotics: 2.0 },
  quantumComputers: { wormholeTheory: 1.5 },
  antimatter: { wormholeTheory: 1.3 },
};

// soft caps per resource scale with population + workers. exceeding the
// cap reduces yield to capPenalty (not zero — production continues).
export const softCaps = {
  enabled: true,
  base: {
    // approximate "this much should be plenty for the era" baseline
    // per era index. resource amount; further scaled by pop + workers.
    // exceeding cap means production drops to capPenalty multiplier.
    0: 200,
    1: 1000,
    2: 4000,
    3: 15000,
    4: 60000,
    5: 200000,
    6: 800000,
    7: 2000000,
    8: 5000000,
    9: 15000000,
    10: 40000000,
    11: 1.2e8,
    12: 4e8,
    13: 1.5e9,
    14: 5e9,
  },
  popFactor: 0.5, // softCap *= (1 + log10(1+pop) * popFactor)
  workerFactor: 0.05, // softCap *= (1 + workersInEra * workerFactor)
  capPenalty: 0.25, // production yield above cap
};

// Game balance constants
export const balance = {
  basePopulationGrowth: 0.05,
  populationGrowth: {
    baseRate: 0.025,
    perCapitaRate: 0.003,
    eraScaling: 0.18,
    foodBufferPerCapita: 0.6,
    minFoodFactor: 0.2,
    workerLoadSoftCap: 0.65,
    workerLoadPenalty: 0.6,
    minWorkerLoadFactor: 0.45,
    clothingBonus: 1.5,
    shelterBonus: 2.0,
    aqueductBonus: 1.3, // Classical+ with aqueducts upgrade
    medicineBonus: 1.2, // Classical+ with medicine upgrade
  },
  maxPopulationPerEra: {
    paleolithic: 50,
    neolithic: 150,
    bronze: 500,
    iron: 2000,
    classical: 8000,
    medieval: 25000,
    renaissance: 100000,
    enlightenment: 200000,
    industrial: 500000,
    electric: 1500000,
    atomic: 4000000,
    information: 8000000,
    space: 20000000,
    galactic: 80000000,
    universal: 500000000,
  },
  upgradeCostMultiplier: 1.2,
  eraStarterPackMultiplier: 0.55,
  workerCostScaling: 1.22,
  workerDiminishingReturns: 0.05, // each duplicate worker -5% efficiency
  workerEfficiency: {
    wellFed: 1.0,
    hungry: 0.6, // was 0.5
    starving: 0.2, // was 0.1
  },
};
