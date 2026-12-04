import { achievements } from "./data/achievements.js";
import { wonders } from "./data/wonders.js";

const achievementIds = new Set(achievements.map(({ id }) => id));
const wonderIds = new Set(Object.keys(wonders));

function readSavedIds(entries, knownIds) {
  if (!Array.isArray(entries)) return [];
  return [...new Set(entries.filter((id) => typeof id === "string" && knownIds.has(id)))];
}

export function parseAchievements(entries) {
  return readSavedIds(entries, achievementIds);
}

export function parseWonders(entries) {
  return readSavedIds(entries, wonderIds);
}
