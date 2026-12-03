export const neolithic = {
  id: "neolithic",
  name: "Neolithic Era",
  timespan: "10K - 3.3K BCE",
  description:
    "Agricultural Revolution: farming, pottery, weaving, permanent settlements.",
  advancementCost: {
    population: 40,
    grain: 40,
    pottery: 15,
    textiles: 10,
    tools: 10,
    clayTokens: 8,
  },
  actions: [
    {
      id: "farm",
      name: "Farm",
      icon: "🌾",
      description: "Cultivate grain",
      produces: { grain: 2 },
      cooldown: 1200,
    },
    {
      id: "digClay",
      name: "Dig Clay",
      icon: "🏺",
      description: "Dig for clay",
      produces: { clay: 2 },
      bonusChance: { tools: { amount: 1, probability: 0.25 } },
      cooldown: 1000,
    },
    {
      id: "shear",
      name: "Shear",
      icon: "🧶",
      description: "Produce textiles",
      produces: { textiles: 1 },
      requiresUpgrade: "weaving",
      cooldown: 1500,
    },
    {
      id: "recordGrain",
      name: "Record Grain",
      icon: "🔸",
      description: "Exchange surplus grain for clay tokens",
      consumes: { grain: 4 },
      produces: { clayTokens: 2 },
      requiresUpgrade: "agriculture",
      cooldown: 1000,
    },
  ],
  workers: [
    {
      id: "farmer",
      name: "Farmer",
      description:
        "Cultivates grain crops, revolutionizing food production and enabling larger populations.",
      cost: { grain: 30, tools: 8, pottery: 5 },
      produces: { grain: 3, population: 0.1 },
      interval: 8000,
      requiresUpgrade: "agriculture",
    },
    {
      id: "potter",
      name: "Potter",
      description:
        "Creates clay vessels for storage and cooking, essential for agricultural society.",
      cost: { clay: 10, grain: 10 },
      produces: { pottery: 2, clay: 1, tools: 0.3 },
      interval: 6000,
      requiresUpgrade: "pottery",
    },
    {
      id: "herder",
      name: "Herder",
      description:
        "Domesticates and raises livestock for meat, milk, and textiles.",
      cost: { grain: 25, pottery: 8 },
      produces: { livestock: 1, meat: 1.5, textiles: 0.5 },
      interval: 10000,
      requiresUpgrade: "animalDomestication",
    },
  ],
  upgrades: [
    {
      id: "agriculture",
      name: "Agriculture",
      description: "Develop systematic farming techniques to grow crops",
      cost: { grain: 30, tools: 10 },
      effect: "Greatly increases grain production",
      priority: 1,
      historical:
        "Agriculture developed independently around 10,000 BCE in the Fertile Crescent.",
    },
    {
      id: "pottery",
      name: "Pottery Making",
      description: "Master the art of shaping and firing clay vessels",
      cost: { clay: 20, tools: 8 },
      effect: "Unlocks pottery production and food storage",
      priority: 2,
      historical:
        "Pottery appeared around 18,000 BCE, enabling food storage and cooking.",
    },
    {
      id: "animalDomestication",
      name: "Animal Domestication",
      description: "Tame wild animals for food, labor, and materials",
      cost: { grain: 30, pottery: 10 },
      effect: "Unlocks livestock production and increases meat yield",
      priority: 3,
      historical:
        "Dogs were first domesticated 15,000 years ago, followed by sheep and goats.",
    },
    {
      id: "weaving",
      name: "Textile Weaving",
      description: "Create cloth from plant and animal fibers",
      cost: { grain: 20, tools: 10, clayTokens: 4 },
      effect: "Improves clothing and trade opportunities",
      priority: 4,
      historical:
        "Textile production began around 7000 BCE with linen in Egypt.",
    },
  ],
};
