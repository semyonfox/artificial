export const paleolithic = {
  id: "paleolithic",
  name: "Paleolithic Era",
  timespan: "2.6M - 10K BCE",
  description:
    "Old Stone Age: hunter-gatherers, stone tools, fire, clothing.",
  advancementCost: {
    population: 8,
    sticks: 15,
    stones: 10,
    cookedMeat: 8,
    fur: 3,
  },
  actions: [
    {
      id: "forage",
      name: "Forage",
      icon: "🪵",
      description: "Gather sticks",
      produces: { sticks: 1 },
      bonusChance: { stones: { amount: 1, probability: 0.35 } },
      cooldown: 1000,
    },
    {
      id: "hunt",
      name: "Hunt",
      icon: "🥩",
      description: "Hunt for meat",
      produces: { meat: 2 },
      bonusChance: {
        bones: { amount: 1, probability: 0.6 },
        fur: { amount: 1, probability: 0.6 },
      },
      requiresUpgrade: "stoneKnapping",
      cooldown: 1500,
    },
    {
      id: "cook",
      name: "Cook",
      icon: "🍗",
      description: "Cook meat",
      produces: { cookedMeat: 1 },
      consumes: { meat: 1 },
      requiresUpgrade: "fireControl",
      cooldown: 800,
    },
  ],
  workers: [
    {
      id: "gatherer",
      name: "Gatherer",
      description:
        "Collects sticks, stones, and plant materials. The foundation of Paleolithic survival.",
      cost: { sticks: 12, stones: 3 },
      produces: { sticks: 1, stones: 0.3 },
      interval: 4000,
    },
    {
      id: "hunter",
      name: "Hunter",
      description:
        "Hunts animals for meat, bones, and fur using stone tools. Requires stone knapping knowledge.",
      cost: { stones: 8, bones: 2 },
      produces: { meat: 1, bones: 0.4, fur: 0.3 },
      interval: 6000,
      requiresUpgrade: "stoneKnapping",
    },
    {
      id: "cook",
      name: "Cook",
      description:
        "Cooks meat over fire, making it safer and more nutritious. Essential for population growth.",
      cost: { sticks: 12, stones: 3 },
      produces: { cookedMeat: 1 },
      consumes: { meat: 1 },
      interval: 3000,
      requiresUpgrade: "fireControl",
    },
  ],
  upgrades: [
    {
      id: "stoneKnapping",
      name: "Stone Knapping",
      description:
        "Master the art of shaping stone into sharp tools and weapons",
      cost: { stones: 10, sticks: 10 },
      effect: "Unlocks hunting and improves tool efficiency",
      priority: 1,
      historical:
        "Stone knapping was humanity's first technology, dating back 2.6 million years.",
    },
    {
      id: "fireControl",
      name: "Fire Control",
      description:
        "Learn to make and maintain fire - a revolutionary survival technology",
      cost: { sticks: 15, stones: 5 },
      effect:
        "Unlocks cooking, provides warmth, and enables advanced crafting",
      priority: 2,
      historical:
        "Controlled use of fire began around 790,000 years ago, transforming human evolution.",
    },
    {
      id: "boneTools",
      name: "Bone Tools",
      description:
        "Craft specialized tools from animal bones for better efficiency",
      cost: { bones: 8, stones: 6 },
      effect: "Doubles gathering efficiency",
      priority: 3,
      historical:
        "Bone tools appeared around 90,000 years ago, showing advanced craftsmanship.",
      requiresUpgrade: "fireControl",
    },
    {
      id: "clothing",
      name: "Fur Clothing",
      description:
        "Create warm clothing from animal furs for survival in harsh climates",
      cost: { fur: 5, bones: 3 },
      effect: "Increases population growth rate by 50%",
      priority: 4,
      historical:
        "Clothing likely developed 170,000 years ago, enabling migration to colder regions.",
      requiresUpgrade: "stoneKnapping",
    },
    {
      id: "shelterBuilding",
      name: "Shelter Construction",
      description: "Build permanent shelters using sticks, stones, and fur",
      cost: { sticks: 30, stones: 20, fur: 8, bones: 6 },
      effect: "Doubles population growth rate and reduces disaster damage",
      priority: 5,
      historical:
        "The oldest known structures date to 400,000 years ago in Terra Amata, France.",
    },
  ],
};
