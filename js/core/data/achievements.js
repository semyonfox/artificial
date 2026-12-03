import { getEraIndex, isEraUnlocked } from "../resourceUtils.js";
import { eraData } from "./eras.js";
import { prestigeTalentTree } from "./prestige.js";
import { resourcesByEra, resourceEra } from "./resources.js";
import { civSpecializations, eraSpecializations } from "./specializations.js";
import { tradeRoutes } from "./tradeRoutes.js";
import { wonders } from "./wonders.js";

export const achievementCategories = {
  milestones: "Milestones",
  eras: "Eras",
  production: "Production",
  trade: "Trade",
  wonders: "Wonders",
  prestige: "Prestige",
  challenges: "Challenges",
  lateGame: "Post-Universal",
  endings: "Civilisation endings",
};

const masteryPerks = prestigeTalentTree.filter((perk) => perk.requiresCompletedEra);
// optional branch eras stay optional, so their perks don't gate the capstone
const mainMasteryPerks = masteryPerks.filter((perk) => !eraData[perk.requiresCompletedEra].parentEra);
const wonderEras = [...new Set(Object.values(wonders).map((wonder) => wonder.era))];
const routes = Object.values(tradeRoutes);
const endingResource = "realityEngines";

function reachedEra(data, { era }) {
  return isEraUnlocked(data.currentEra, era);
}

function reachedUniversal(data, achievement) {
  return reachedEra(data, achievement) || data.prestige?.completedEras.includes(achievement.era);
}

function specializationEndings(stateKey, choicesByEra, field, prefix, icon) {
  return Object.entries(choicesByEra).flatMap(([choiceEra, choices]) =>
    choices.map((choice) => ({
      id: prefix + choice.id,
      category: "endings",
      name: choice.name,
      description: `Choose ${choice.name} in ${(eraData[choiceEra]?.name ?? choiceEra)} and produce 1,000 reality engines after reaching Universal in the same run.`,
      icon,
      era: "universal",
      resource: endingResource,
      requiresEra: choiceEra,
      [field]: choice.id,
      check: (data, achievement) =>
        reachedEra(data, achievement) &&
        data[stateKey][achievement.requiresEra] === achievement[field] &&
        (data.lifetimeProduced[achievement.resource] || 0) >= 1_000,
    })),
  );
}

export const achievements = [
  // actions, population, workers and upgrades
  { category: "milestones", id: "firstClick", name: "First Steps", description: "Perform your first action", icon: "👆", check: (d) => d.progression.totalClicks >= 1 },
  { category: "milestones", id: "click100", name: "Busy Hands", description: "Perform 100 actions", icon: "🖐️", check: (d) => d.progression.totalClicks >= 100 },
  { category: "milestones", id: "click1000", name: "Tireless", description: "Perform 1,000 actions", icon: "💪", check: (d) => d.progression.totalClicks >= 1000 },
  { category: "milestones", id: "pop10", name: "Small Band", description: "Reach 10 population", icon: "👥", resource: "population", check: (d, { resource }) => (d.resources[resource] || 0) >= 10 },
  { category: "milestones", id: "pop50", name: "Growing Tribe", description: "Reach 50 population", icon: "🏕️", resource: "population", check: (d, { resource }) => (d.resources[resource] || 0) >= 50 },
  { category: "milestones", id: "pop200", name: "Village", description: "Reach 200 population", icon: "🏘️", resource: "population", check: (d, { resource }) => (d.resources[resource] || 0) >= 200 },
  { category: "milestones", id: "pop1000", name: "Town", description: "Reach 1,000 population", icon: "🏙️", resource: "population", check: (d, { resource }) => (d.resources[resource] || 0) >= 1000 },
  { category: "milestones", id: "pop10000", name: "City", description: "Reach 10,000 population", icon: "🌆", resource: "population", check: (d, { resource }) => (d.resources[resource] || 0) >= 10000 },
  { category: "milestones", id: "pop1M", name: "Metropolis", description: "Reach 1,000,000 population", icon: "🌍", resource: "population", check: (d, { resource }) => (d.resources[resource] || 0) >= 1000000 },
  { category: "milestones", id: "firstWorker", name: "Delegation", description: "Hire your first worker", icon: "👷", check: (d) => Object.values(d.workers).reduce((a, b) => a + b, 0) >= 1 },
  { category: "milestones", id: "workers10", name: "Workforce", description: "Have 10 workers", icon: "🏗️", check: (d) => Object.values(d.workers).reduce((a, b) => a + b, 0) >= 10 },
  { category: "milestones", id: "workers50", name: "Industry", description: "Have 50 workers", icon: "🏭", check: (d) => Object.values(d.workers).reduce((a, b) => a + b, 0) >= 50 },
  { category: "milestones", id: "firstUpgrade", name: "Innovation", description: "Purchase your first upgrade", icon: "💡", check: (d) => Object.values(d.upgrades).filter(Boolean).length >= 1 },
  { category: "milestones", id: "upgrades5", name: "Researcher", description: "Purchase 5 upgrades", icon: "🔬", check: (d) => Object.values(d.upgrades).filter(Boolean).length >= 5 },
  { category: "milestones", id: "upgrades15", name: "Polymath", description: "Purchase 15 upgrades", icon: "🎓", check: (d) => Object.values(d.upgrades).filter(Boolean).length >= 15 },

  // reaching each era in the ladder
  { category: "eras", id: "eraNeolithic", name: "Agricultural Revolution", description: "Reach the Neolithic Era", icon: "🌾", era: "neolithic", check: reachedEra },
  { category: "eras", id: "eraBronze", name: "Age of Metal", description: "Reach the Bronze Age", icon: "🔨", era: "bronze", check: reachedEra },
  { category: "eras", id: "eraIron", name: "Iron Will", description: "Reach the Iron Age", icon: "⛓️", era: "iron", check: reachedEra },
  { category: "eras", id: "eraClassical", name: "Classical Thinker", description: "Reach the Classical Era", icon: "🏛️", era: "classical", check: reachedEra },
  { category: "eras", id: "eraMedieval", name: "Middle Ages", description: "Reach the Medieval Era", icon: "🏰", era: "medieval", check: reachedEra },
  { category: "eras", id: "eraRenaissance", name: "Rebirth", description: "Reach the Renaissance", icon: "🎨", era: "renaissance", check: reachedEra },
  { category: "eras", id: "eraEnlightenment", name: "Age of Reason", description: "Reach the Age of Enlightenment", icon: "💡", era: "enlightenment", check: reachedEra },
  { category: "eras", id: "eraIndustrial", name: "Industrial Titan", description: "Reach the Industrial Age", icon: "🚂", era: "industrial", check: reachedEra },
  { category: "eras", id: "eraElectric", name: "Live Wire", description: "Reach the Electric Age", icon: "⚡", era: "electric", check: reachedEra },
  { category: "eras", id: "eraAtomic", name: "Atomic Power", description: "Reach the Atomic Age", icon: "☢️", era: "atomic", check: reachedEra },
  { category: "eras", id: "eraInformation", name: "Digital Age", description: "Reach the Information Age", icon: "💻", era: "information", check: reachedEra },
  { category: "eras", id: "eraSpace", name: "To the Stars", description: "Reach the Space Age", icon: "🚀", era: "space", check: reachedEra },
  { category: "eras", id: "eraGalactic", name: "Galactic Civilisation", description: "Reach the Galactic Era", icon: "🌌", era: "galactic", check: reachedEra },
  { category: "eras", id: "eraUniversal", name: "Transcendence", description: "Reach the Universal Era", icon: "🌀", era: "universal", check: reachedEra },

  // optional branch eras
  { category: "eras", id: "firstCast", name: "First Cast", description: "Cast your first copper ingot in the Copper Age", icon: "🟠", resource: "copperIngots", check: (d, { resource }) => (d.lifetimeProduced[resource] || 0) >= 1 },
  { category: "eras", id: "intoBronze", name: "Into Bronze", description: "Rejoin the main ladder through the Copper Age", icon: "🏺", era: "chalcolithic", check: (d, { era }) => d.completedBranches.includes(era) || d.prestige?.completedEras.includes(era) },

  // cooking and keeping input-consuming workers supplied
  { category: "production", id: "firstCook", name: "Chef", description: "Cook your first meat", icon: "🍳", resource: "cookedMeat", check: (d, { resource }) => (d.resources[resource] || 0) >= 1 },
  {
    id: "firstFedChain",
    category: "production",
    name: "Supply Line",
    description: "Meet an input-consuming worker group's full upkeep and input needs in one production cycle.",
    icon: "⚙️",
    check: (data) => data.achievementProgress.longestFedChainMs !== null,
  },
  {
    id: "fedChain10m",
    category: "production",
    name: "Steady Supply",
    description: "Keep one input-consuming worker group fully fed and supplied for 10 minutes.",
    icon: "⏱️",
    check: (data) => data.achievementProgress.longestFedChainMs >= 600_000,
  },

  // establish trade routes, including all routes in one run
  {
    id: "firstTradeRoute",
    category: "trade",
    name: "Open for Trade",
    description: "Establish your first trade route.",
    icon: "🤝",
    check: (_, __, systems) => routes.some(({ id }) => systems?.tradeRouteManager?.isRouteActive(id)),
  },
  ...routes.map((route) => ({
    id: `route_${route.id}`,
    category: "trade",
    name: route.name,
    description: `Establish this route. ${route.historical}.`,
    icon: "🧭",
    route: route.id,
    check: (_, { route }, systems) => systems?.tradeRouteManager?.isRouteActive(route),
  })),
  {
    id: "allTradeRoutes",
    category: "trade",
    name: "World Market",
    description: "Establish every trade route in the same run.",
    icon: "🗺️",
    check: (_, __, systems) => routes.every(({ id }) => systems?.tradeRouteManager?.isRouteActive(id)),
  },

  // permanent wonders and civilisation-specific construction
  {
    id: "firstWonder",
    category: "wonders",
    name: "Built to Last",
    description: "Build your first wonder.",
    icon: "🏛️",
    check: (data) => data.wonders.built.some((id) => Object.hasOwn(wonders, id)),
  },
  {
    id: "civWonder",
    category: "wonders",
    name: "Culture in Stone",
    description: "Build a wonder that requires a civilisation choice.",
    icon: "🗿",
    check: (data) => data.wonders.built.some((id) => wonders[id]?.civilization),
  },

  // prestige resets, era mastery and lifetime EP
  { category: "prestige", id: "firstPrestige", name: "Time Loop", description: "Prestige for the first time", icon: "🔄", check: (d) => (d.prestige?.totalResets || 0) >= 1 },
  { category: "prestige", id: "prestige5", name: "Eternal Return", description: "Prestige 5 times", icon: "♾️", check: (d) => (d.prestige?.totalResets || 0) >= 5 },
  {
    id: "firstMastery",
    category: "prestige",
    name: "Lessons of History",
    description: "Purchase your first era mastery perk.",
    icon: "📚",
    check: (_, __, systems) => masteryPerks.some(({ id }) => systems?.prestigeManager?.hasPerk(id)),
  },
  ...[500, 1_000, 2_000].map((points) => ({
    id: `lifetimeEP${points}`,
    category: "prestige",
    name: `${points.toLocaleString("en-GB")} Evolution Points`,
    description: `Earn ${points.toLocaleString("en-GB")} Evolution Points across prestige runs.`,
    icon: "✨",
    check: (data) => data.prestige?.lifetimeEP >= points,
  })),

  // reach Bronze by hand and recover a starving worker group
  {
    id: "bronzeByHand",
    category: "challenges",
    name: "By Hand",
    description: "Reach Bronze in a run without assigning any workers.",
    icon: "✋",
    era: "bronze",
    check: (data, achievement) =>
      data.currentEra === achievement.era && !data.achievementProgress.workersUsed,
  },
  {
    id: "starvationRecovery",
    category: "challenges",
    name: "Back on Their Feet",
    description: "Restore full upkeep to a worker group that was starving.",
    icon: "🌾",
    check: (data) => data.achievementProgress.starvationRecovered,
  },

  // after Universal, master all eras, fill every wonder slot and keep producing
  {
    id: "masterOfEras",
    category: "lateGame",
    name: "Master of Eras",
    description: "Complete Universal by prestiging and purchase the mastery perk for every main era.",
    icon: "🏅",
    era: "universal",
    check: (data, { era }, systems) =>
      data.prestige?.completedEras.includes(era) &&
      mainMasteryPerks.every((perk) =>
        data.prestige.completedEras.includes(perk.requiresCompletedEra) &&
        systems?.prestigeManager?.hasPerk(perk.id),
      ),
  },
  {
    id: "wonderEveryEra",
    category: "lateGame",
    name: "Monuments of History",
    description: "Reach Universal and build one wonder in each era that offers one. Wonders carry over through prestige.",
    icon: "🏛️",
    era: "universal",
    check: (data, achievement, systems) =>
      reachedUniversal(data, achievement) &&
      wonderEras.every((era) => systems?.wonderManager?.hasWonderInEra(era)),
  },
  {
    id: "universalWorkshop",
    category: "lateGame",
    name: "Universal Workshop",
    description: "Produce every resource introduced in Universal in one run.",
    icon: "🛠️",
    era: "universal",
    check: (data, achievement) =>
      reachedEra(data, achievement) &&
      resourcesByEra[achievement.era].every((resource) =>
        resourceEra[resource] !== getEraIndex(achievement.era) || data.lifetimeProduced[resource] > 0,
      ),
  },
  ...[
    { id: "lifetimeRealityEngines", name: "Reality Works", resource: "realityEngines", label: "reality engines", icon: "🌀" },
    { id: "lifetimeExistentialEnergy", name: "Dimensional Grid", resource: "existentialEnergy", label: "existential energy", icon: "⚡" },
  ].map(({ label, ...goal }) => ({
    ...goal,
    category: "lateGame",
    description: `Produce 10,000 ${label} in total, including production from past prestige runs.`,
    lifetimeTarget: 10_000,
    check: (data, { resource, lifetimeTarget }) =>
      (data.lifetimeProduced[resource] || 0) +
      (data.prestige?.achievementProduction?.[resource] || 0) >= lifetimeTarget,
  })),

  // take an existing civilisation or era path through Universal production
  ...specializationEndings("civSpecializations", civSpecializations, "civilization", "endingCiv_", "🏛️"),
  ...specializationEndings("eraSpecializations", eraSpecializations, "specialization", "endingPath_", "🧭"),
];
