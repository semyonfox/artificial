import { paleolithic } from "./eraData/paleolithic.js";
import { neolithic } from "./eraData/neolithic.js";
import { bronze } from "./eraData/bronze.js";
import { iron } from "./eraData/iron.js";
import { classical } from "./eraData/classical.js";
import { medieval } from "./eraData/medieval.js";
import { renaissance } from "./eraData/renaissance.js";
import { enlightenment } from "./eraData/enlightenment.js";
import { industrial } from "./eraData/industrial.js";
import { electric } from "./eraData/electric.js";
import { atomic } from "./eraData/atomic.js";
import { information } from "./eraData/information.js";
import { space } from "./eraData/space.js";
import { galactic } from "./eraData/galactic.js";
import { universal } from "./eraData/universal.js";
import { chalcolithic } from "./eraData/chalcolithic.js";

const mainEras = {
  paleolithic,
  neolithic,
  bronze,
  iron,
  classical,
  medieval,
  renaissance,
  enlightenment,
  industrial,
  electric,
  atomic,
  information,
  space,
  galactic,
  universal,
};

const branches = { chalcolithic };

export const eraOrder = Object.keys(mainEras);
export const eraData = { ...mainEras, ...branches };

export function getMainEra(era) {
  return eraData[era]?.parentEra ?? era;
}

export function getEraIndex(era) {
  return eraOrder.indexOf(getMainEra(era));
}

export function getNextEra(era) {
  const index = getEraIndex(era);
  return index < 0 ? null : eraOrder[index + 1] ?? null;
}

export function getEraBranches(era) {
  return Object.values(branches).filter(({ parentEra }) => parentEra === era);
}

export function getEraAdvancementCost(era, target) {
  const nextEra = getNextEra(era);
  if (target === undefined) target = nextEra;
  if (!target) return null;
  if (target === nextEra) return eraData[era]?.advancementCost ?? null;

  const branch = branches[target];
  return branch?.parentEra === era ? branch?.entryCost ?? null : null;
}

export function isEraUnlocked(currentEra, requiredEra, completedBranches = []) {
  if (Object.hasOwn(branches, requiredEra)) {
    return currentEra === requiredEra || completedBranches.includes(requiredEra);
  }
  const requiredIndex = getEraIndex(requiredEra);
  return requiredIndex >= 0 && getEraIndex(currentEra) >= requiredIndex;
}
