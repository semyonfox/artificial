// Historical events and disasters by era (trimmed and corrected placement)
export const events = {
  paleolithic: [
    {
      type: "disaster",
      name: "Ice Age",
      description: "Harsh winters reduce food availability",
      effect: { meat: -0.5, fur: 0.2 },
    },
    {
      type: "discovery",
      name: "Cave Paintings",
      description: "Early artistic expression discovered",
      effect: { population: 0.1 },
    },
    {
      type: "breakthrough",
      name: "Tool Making",
      description: "Better stone tool techniques developed",
      effect: { stones: 0.3 },
    },
  ],
  neolithic: [
    {
      type: "disaster",
      name: "Crop Failure",
      description: "Poor harvest threatens settlement",
      effect: { grain: -0.4, population: -0.1 },
    },
    {
      type: "discovery",
      name: "Animal Domestication",
      description: "Livestock provide steady resources",
      effect: { livestock: 0.5, meat: 0.2 },
    },
    {
      type: "breakthrough",
      name: "Pottery Wheel",
      description: "Mass production of clay vessels",
      effect: { pottery: 0.4 },
    },
    {
      type: "disaster",
      name: "Drought",
      description: "Extended dry period affects crops",
      effect: { grain: -0.3, livestock: -0.2 },
    },
    {
      type: "discovery",
      name: "Weaving Techniques",
      description: "Advanced textile production methods",
      effect: { textiles: 0.6 },
    },
  ],
  bronze: [
    {
      type: "disaster",
      name: "Bronze Age Collapse",
      description: "Mysterious societal collapse",
      effect: { trade: -0.6, cities: -0.3 },
    },
    {
      type: "discovery",
      name: "Written Language",
      description: "Complex writing systems developed",
      effect: { writing: 0.5, knowledge: 0.3 },
    },
    {
      type: "breakthrough",
      name: "The Wheel",
      description: "Revolutionary transportation technology",
      effect: { trade: 0.4, wheel: 1.0 },
    },
    {
      type: "disaster",
      name: "Trade Route Disruption",
      description: "Key trade connections severed",
      effect: { bronze: -0.4, trade: -0.5 },
    },
  ],
  iron: [
    {
      type: "disaster",
      name: "War and Conquest",
      description: "Military conflicts devastate regions",
      effect: { population: -0.3, cities: -0.2 },
    },
    {
      type: "breakthrough",
      name: "Smelting Advances",
      description: "Improved furnaces increase output",
      effect: { iron: 0.5, steel: 0.2 },
    },
    {
      type: "discovery",
      name: "Coinage Reform",
      description: "Standardized money boosts trade",
      effect: { trade: 0.4, coins: 0.4 },
    },
  ],
  classical: [
    {
      type: "disaster",
      name: "Plague Outbreak",
      description: "Disease spreads through cities",
      effect: { population: -0.4, cities: -0.1 },
    },
    {
      type: "discovery",
      name: "Philosophical Schools",
      description: "Systematic inquiry thrives",
      effect: { knowledge: 0.6, philosophy: 0.5 },
    },
    {
      type: "breakthrough",
      name: "Aqueducts",
      description: "Urban infrastructure expands",
      effect: { aqueducts: 0.8, cities: 0.3 },
    },
  ],
  medieval: [
    {
      type: "disaster",
      name: "Famine",
      description: "Food shortages due to poor harvests",
      effect: { agriculture: -0.4, population: -0.1 },
    },
    {
      type: "discovery",
      name: "Watermills Spread",
      description: "Mechanization of milling",
      effect: { mills: 0.7 },
    },
    {
      type: "breakthrough",
      name: "Guild Charters",
      description: "Organized crafts improve quality",
      effect: { guilds: 0.6, trade: 0.2 },
    },
  ],
  renaissance: [
    {
      type: "discovery",
      name: "Printing Boom",
      description: "Knowledge dissemination accelerates",
      effect: { printing: 0.8, knowledge: 0.3 },
    },
    {
      type: "breakthrough",
      name: "Ocean Navigation",
      description: "Long-range voyages possible",
      effect: { exploration: 0.6, trade: 0.4 },
    },
    {
      type: "disaster",
      name: "Religious Conflicts",
      description: "Wars disrupt production",
      effect: { population: -0.1, banking: -0.2 },
    },
  ],
  enlightenment: [
    {
      type: "discovery",
      name: "Newton's Principia",
      description: "Laws of motion and gravity revealed",
      effect: { reason: 0.8, calculus: 0.6 },
    },
    {
      type: "breakthrough",
      name: "Scientific Academy Founded",
      description: "Formal institution for research",
      effect: { academies: 1.0, knowledge: 0.5 },
    },
    {
      type: "disaster",
      name: "Plague Outbreak",
      description: "Disease spreads through cities",
      effect: { population: -0.3, colonialGoods: -0.2 },
    },
    {
      type: "discovery",
      name: "Classification System",
      description: "Linnaeus organizes natural world",
      effect: { naturalHistory: 0.7, knowledge: 0.4 },
    },
  ],
  industrial: [
    {
      type: "disaster",
      name: "Factory Fire",
      description: "Industrial accident damages production",
      effect: { factories: -0.3, steam: -0.2 },
    },
    {
      type: "discovery",
      name: "Electric Power",
      description: "Harnessing electrical power",
      effect: { electricity: 0.6, factories: 0.3 },
    },
    {
      type: "breakthrough",
      name: "Steam Engine",
      description: "Steam power revolutionizes industry",
      effect: { steam: 0.8, railways: 0.4 },
    },
    {
      type: "disaster",
      name: "Economic Depression",
      description: "Financial crisis halts progress",
      effect: { factories: -0.4, railways: -0.3 },
    },
  ],
  electric: [
    {
      type: "breakthrough",
      name: "Electric Light",
      description: "Edison's lightbulb illuminates cities",
      effect: { dynamo: 0.8, electricity: 0.6 },
    },
    {
      type: "discovery",
      name: "Radio Waves",
      description: "Marconi demonstrates wireless communication",
      effect: { telephone: 0.5, telegraph: 0.6 },
    },
    {
      type: "disaster",
      name: "Labor Strikes",
      description: "Workers demand better conditions",
      effect: { massProduction: -0.3, factories: -0.2 },
    },
    {
      type: "breakthrough",
      name: "Model T Production",
      description: "Automobile becomes affordable",
      effect: { automobile: 1.0, massProduction: 0.6 },
    },
  ],
  atomic: [
    {
      type: "disaster",
      name: "World War",
      description: "Global conflict devastates populations",
      effect: { population: -0.4, cities: -0.3 },
    },
    {
      type: "breakthrough",
      name: "Nuclear Reactor",
      description: "Controlled atomic fission achieved",
      effect: { nuclear: 1.0, electricity: 0.5 },
    },
    {
      type: "discovery",
      name: "Jet Flight",
      description: "Faster-than-propeller aircraft",
      effect: { aircraft: 0.8, oil: 0.3 },
    },
    {
      type: "disaster",
      name: "Nuclear Accident",
      description: "Radiation containment failure",
      effect: { nuclear: -0.5, population: -0.1 },
    },
    {
      type: "breakthrough",
      name: "Space Race",
      description: "Satellites and moon missions",
      effect: { aircraft: 0.5, radar: 0.4 },
    },
  ],
  information: [
    {
      type: "disaster",
      name: "System Crash",
      description: "Major systems fail",
      effect: { data: -0.4, computers: -0.2 },
    },
    {
      type: "discovery",
      name: "Internet",
      description: "Global information network",
      effect: { internet: 0.7, data: 0.5 },
    },
    {
      type: "breakthrough",
      name: "Microprocessor",
      description: "Computers become ubiquitous",
      effect: { silicon: 0.6, computers: 0.8 },
    },
    {
      type: "disaster",
      name: "Cyber Attack",
      description: "Malware damages networks",
      effect: { internet: -0.3, data: -0.5 },
    },
    {
      type: "discovery",
      name: "Artificial Intelligence",
      description: "ML breakthroughs",
      effect: { software: 1.0, data: 0.8 },
    },
  ],
  space: [
    {
      type: "disaster",
      name: "Launch Failure",
      description: "Rocket lost on ascent",
      effect: { rockets: -0.5 },
    },
    {
      type: "discovery",
      name: "Reusable Boosters",
      description: "Cheaper access to orbit",
      effect: { rockets: 0.8, satellites: 0.4 },
    },
    {
      type: "breakthrough",
      name: "In-Situ Resource Use",
      description: "Off-world resource utilization",
      effect: { spaceStations: 0.5, robotics: 0.4 },
    },
  ],
  galactic: [
    {
      type: "disaster",
      name: "Containment Breach",
      description: "Antimatter containment failure",
      effect: { antimatter: -0.6 },
    },
    {
      type: "breakthrough",
      name: "Dyson Segment Deployed",
      description: "Massive energy influx",
      effect: { dysonSpheres: 1.0, electricity: 0.5 },
    },
  ],
  universal: [
    {
      type: "discovery",
      name: "Cosmic String Mapping",
      description: "Energy channeling improves",
      effect: { cosmicStrings: 0.7, existentialEnergy: 0.4 },
    },
  ],
};

// Probability values for random events
export const probabilities = {
  burnChance: 0.3,
  stoneChanceFromSticks: 0.35, // Increased from 0.2 to 0.35 (75% increase)
  furDropChance: 0.6,
  eventChance: 0.1, // 10% per minute
  disasterChance: 0.05, // 5% disasters
};
