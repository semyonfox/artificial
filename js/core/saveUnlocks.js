import { array, fallback, parser, pipe, transform, unknown } from "valibot";
import { achievements } from "./data/achievements.js";
import { wonders } from "./data/wonders.js";

/** @param {Set<string>} knownIds */
function savedUnlocks(knownIds) {
  return parser(fallback(
    pipe(
      array(unknown()),
      transform((entries) => {
        const ids = entries.filter((entry) => typeof entry === "string");
        return [...new Set(ids.filter((id) => knownIds.has(id)))];
      }),
    ),
    () => [],
  ));
}

export const parseAchievements = savedUnlocks(new Set(achievements.map(({ id }) => id)));
export const parseWonders = savedUnlocks(new Set(Object.keys(wonders)));
