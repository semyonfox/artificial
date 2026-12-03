import { achievements } from "./data/achievements.js";
import {
  balance,
  efficiencyMultipliers,
  gameVariables,
  softCaps,
} from "./data/balance.js";
import { currenciesByEra } from "./data/currencies.js";
import { eraData, eraOrder, getEraIndex } from "./data/eras.js";
import { events, probabilities } from "./data/events.js";
import {
  eraMasteryResources,
  prestigeScaling,
  prestigeTalentTree,
} from "./data/prestige.js";
import { resourceIcons, resourcesByEra, resourceEra } from "./data/resources.js";
import {
  civSpecializations,
  eraSpecializations,
} from "./data/specializations.js";
import { storage } from "./data/storage.js";
import { tradeRoutes } from "./data/tradeRoutes.js";
import { wonders } from "./data/wonders.js";

export const config = {
  achievements,
  currenciesByEra,
  resourceIcons: {
    ...resourceIcons,
    ...Object.fromEntries(Object.values(currenciesByEra).map(({ id, icon }) => [id, icon])),
  },
  resourcesByEra,
  eraOrder,
  events,
  probabilities,
  gameVariables,
  storage,
  efficiencyMultipliers,
  resourceEra: {
    ...resourceEra,
    ...Object.fromEntries(Object.entries(currenciesByEra).map(([era, { id }]) => [id, getEraIndex(era)])),
  },
  prestigeScaling,
  softCaps,
  balance,
  prestigeTalentTree,
  eraMasteryResources,
  eraSpecializations,
  civSpecializations,
  tradeRoutes,
  wonders,
  eraData,
};
