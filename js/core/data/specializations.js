// Era specializations (mutually exclusive upgrades from Bronze onward)
export const eraSpecializations = {
  bronze: [
    {
      id: "tradeEmpire",
      name: "Trade Empire",
      description: "Merchants x2, sailing routes x1.5. Metalworkers -25%",
      bonuses: { merchant: 2.0, trade: 1.5 },
      penalties: { metalworker: 0.75 },
    },
    {
      id: "weaponsMaster",
      name: "Weapons Master",
      description:
        "Bronze weapons give x1.5 combat production. Trade routes -50%",
      bonuses: { bronze: 1.5, steel: 1.5 },
      penalties: { trade: 0.5 },
    },
    {
      id: "scholarsPath",
      name: "Scholar's Path",
      description: "Writing x2, knowledge x1.3. Bronze production -25%",
      bonuses: { writing: 2.0, knowledge: 1.3 },
      penalties: { bronze: 0.75 },
    },
  ],
  renaissance: [
    {
      id: "scientificRevolution",
      name: "Scientific Revolution",
      description: "Knowledge x2, all science x1.5. Printing -25%",
      bonuses: { knowledge: 2.0, philosophy: 1.5, mathematics: 1.5 },
      penalties: { printing: 0.75 },
    },
    {
      id: "explorationAge",
      name: "Exploration Age",
      description: "Explorers x1.5, navigation x2. Banking -25%",
      bonuses: { exploration: 1.5, navigation: 2.0 },
      penalties: { banking: 0.75 },
    },
    {
      id: "bankingDynasty",
      name: "Banking Dynasty",
      description: "Coins x2, trade value x1.5. Knowledge -25%",
      bonuses: { coins: 2.0, trade: 1.5 },
      penalties: { knowledge: 0.75 },
    },
  ],
  industrial: [
    {
      id: "mechanization",
      name: "Mechanization",
      description: "Factory output x2, railways x1.5. Coal consumption x1.3",
      bonuses: { factories: 2.0, railways: 1.5 },
      penalties: { coal: 0.77 },
    },
    {
      id: "electricalRevolution",
      name: "Electrical Revolution",
      description: "Electricity x3, all machines x1.2. Coal -25%",
      bonuses: { electricity: 3.0, factories: 1.2 },
      penalties: { coal: 0.75 },
    },
    {
      id: "roboticAge",
      name: "Robotic Age",
      description: "Automation x2, worker intervals -20%. Pop cap -30%",
      bonuses: { robotics: 2.0 },
      penalties: {},
      special: "roboticAge",
    },
  ],
  information: [
    {
      id: "internetFirst",
      name: "Internet First",
      description: "Internet x2, data x1.5. Computer cost x1.3",
      bonuses: { internet: 2.0, data: 1.5 },
      penalties: { computers: 0.77 },
    },
    {
      id: "aiSoftware",
      name: "AI/Software",
      description: "Software x2, automation x1.5. Silicon -25%",
      bonuses: { software: 2.0, data: 1.5 },
      penalties: { silicon: 0.75 },
    },
    {
      id: "quantumFocus",
      name: "Quantum Computing",
      description: "Quantum research x3. Standard computers -30%",
      bonuses: { quantumComputers: 3.0 },
      penalties: { computers: 0.7 },
    },
  ],
};

// Civilization specializations - choose your civilization's identity at key eras
// Separate from era specializations; provides permanent bonuses and unlocks trade routes
export const civSpecializations = {
  bronze: [
    {
      id: "mesopotamian",
      name: "Mesopotamian",
      description: "Cradle of writing: scribes x2, trade x1.5. Bronze -20%",
      bonuses: { writing: 2.0, trade: 1.5 },
      penalties: { bronze: 0.8 },
      historical: "Sumer, Akkad, Babylon - inventors of cuneiform writing",
    },
    {
      id: "egyptian",
      name: "Egyptian",
      description:
        "Monument builders: engineering x2, agriculture x1.5. Trade -25%",
      bonuses: { engineering: 2.0, agriculture: 1.5 },
      penalties: { trade: 0.75 },
      historical: "Pyramids, hieroglyphics, Nile agriculture",
    },
    {
      id: "shang",
      name: "Shang Dynasty",
      description: "Bronze masters: bronze x2, writing x1.3. Trade -15%",
      bonuses: { bronze: 2.0, writing: 1.3 },
      penalties: { trade: 0.85 },
      historical: "Oracle bones, ritual bronzes, silk production",
    },
    {
      id: "indus",
      name: "Indus Valley",
      description: "Urban planners: cities x2, trade x1.5. Writing -30%",
      bonuses: { cities: 2.0, trade: 1.5 },
      penalties: { writing: 0.7 },
      historical: "Mohenjo-daro, Harappa - advanced urban planning",
    },
  ],
  classical: [
    {
      id: "mediterranean",
      name: "Greco-Roman",
      description: "Philosophy x2, engineering x1.5. Trade -20%",
      bonuses: { philosophy: 2.0, engineering: 1.5 },
      penalties: { trade: 0.8 },
      historical: "Athens, Rome - democracy, law, architecture",
    },
    {
      id: "han",
      name: "Han Dynasty",
      description:
        "Silk Road masters: trade x2, knowledge x1.5. Philosophy -25%",
      bonuses: { trade: 2.0, knowledge: 1.5 },
      penalties: { philosophy: 0.75 },
      historical: "Paper, silk, civil service examinations",
    },
    {
      id: "maurya",
      name: "Mauryan Empire",
      description: "Dharma state: medicine x2, roads x1.5. Engineering -20%",
      bonuses: { medicine: 2.0, roads: 1.5 },
      penalties: { engineering: 0.8 },
      historical: "Ashoka, Buddhist spread, advanced metallurgy",
    },
    {
      id: "persian",
      name: "Persian Empire",
      description: "Royal roads: roads x2, cities x1.5. Philosophy -25%",
      bonuses: { roads: 2.0, cities: 1.5 },
      penalties: { philosophy: 0.75 },
      historical: "Cyrus, Darius - postal system, tolerance",
    },
  ],
  medieval: [
    {
      id: "european",
      name: "European Feudal",
      description: "Castles x2, guilds x1.5. Trade -25%",
      bonuses: { castles: 2.0, guilds: 1.5 },
      penalties: { trade: 0.75 },
      historical: "Knights, cathedrals, feudal system",
    },
    {
      id: "islamic",
      name: "Islamic Golden Age",
      description: "Knowledge x2, mathematics x1.5. Castles -30%",
      bonuses: { knowledge: 2.0, mathematics: 1.5 },
      penalties: { castles: 0.7 },
      historical: "Algebra, optics, House of Wisdom (750-1258 CE)",
    },
    {
      id: "song",
      name: "Song Dynasty",
      description:
        "Innovation: printing x2 (early!), guilds x1.5. Religion -25%",
      bonuses: { printing: 2.0, guilds: 1.5 },
      penalties: { religion: 0.75 },
      historical: "Movable type, gunpowder, compass",
    },
    {
      id: "mali",
      name: "Mali Empire",
      description: "Gold trade: trade x2, knowledge x1.5. Castles -40%",
      bonuses: { trade: 2.0, knowledge: 1.5 },
      penalties: { castles: 0.6 },
      historical: "Mansa Musa, Timbuktu, trans-Saharan trade",
    },
    {
      id: "maya",
      name: "Maya Civilization",
      description: "Astronomy: mathematics x2, agriculture x1.5. Trade -30%",
      bonuses: { mathematics: 2.0, agriculture: 1.5 },
      penalties: { trade: 0.7 },
      historical: "Calendar, hieroglyphics, city-states",
    },
  ],
  renaissance: [
    {
      id: "venetian",
      name: "Venetian Republic",
      description: "Navigation output +25%. Religion output −15%.",
      bonuses: { navigation: 1.25 },
      // penalties stay off the renaissance advancement cost so the choice is a trade, not a tax
      penalties: { religion: 0.85 },
      historical: "Venice sent state-organised galley convoys across the Mediterranean.",
    },
    {
      id: "ming",
      name: "Ming Dynasty",
      description: "Printing output +25%. Ship output −15%.",
      bonuses: { printing: 1.25 },
      penalties: { ships: 0.85 },
      historical: "Ming publishers printed novels, manuals and exam guides from woodblocks.",
    },
  ],
};
