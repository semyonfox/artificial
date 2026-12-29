import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { config } from "../js/core/config.js";
import { validateConfig } from "../js/core/validateConfig.js";
import { ProgressionValidator } from "../js/systems/ProgressionValidator.js";
import { iconSheet } from "../src/lib/utils/iconSheet.js";

test("config ids, resources and other references resolve", () => {
  assert.deepEqual(validateConfig(config), []);
});

test("config passes progression validation", () => {
  assert.deepEqual(new ProgressionValidator().validate(), { ok: true, issues: [] });
});

test("event choices require registered resources, a bounded duration and a free default", () => {
  const [event, ...others] = config.events.paleolithic;
  const invalid = {
    ...config,
    events: {
      ...config.events,
      missingEra: [config.events.chalcolithic[0]],
      paleolithic: [{
        ...event,
        choices: event.choices.map((choice) => ({
          ...choice,
          cost: { missingCost: 1 },
          durationMs: Infinity,
          modifiers: { missingOutput: 0 },
          boon: { missingBoon: 0.8 },
        })),
      }, ...others],
    },
  };
  const errors = validateConfig(invalid);
  for (const expected of ["missingEra", "must name a free default", "durationMs",
    "missingCost", "missingOutput", "missingBoon"]) {
    assert.ok(errors.some((error) => error.includes(expected)), expected);
  }
});

test("currencies can belong to a branch and costs must use registered ids", () => {
  const currency = { id: "copperMarks", icon: "🔸" };
  const branch = config.eraData.chalcolithic;
  const candidate = {
    ...config,
    currenciesByEra: { ...config.currenciesByEra, [branch.id]: currency },
    resourceIcons: { ...config.resourceIcons, [currency.id]: currency.icon },
    resourceEra: { ...config.resourceEra, [currency.id]: config.eraOrder.indexOf(branch.parentEra) },
    eraData: { ...config.eraData, [branch.id]: { ...branch, advancementCost: { [currency.id]: 1 } } },
  };
  assert.deepEqual(validateConfig(candidate), []);

  candidate.currenciesByEra[branch.id] = config.currenciesByEra.neolithic;
  delete candidate.resourceIcons[currency.id];
  delete candidate.resourceEra[currency.id];
  const errors = validateConfig(candidate);
  assert.ok(errors.some((error) => error.includes('duplicate resource id "clayTokens"')));
  assert.ok(errors.some((error) => error.includes('.advancementCost references resource "copperMarks"')));
});

test("achievement validation reports duplicate IDs and invalid content references", () => {
  const achievement = config.achievements[0];
  const invalid = {
    ...config,
    achievements: [
      achievement,
      {
        ...achievement,
        era: "missing",
        resource: "missing",
        route: "missing",
        wonder: "missing",
        perk: "missing",
        civilization: "missing",
        specialization: "missing",
      },
    ],
  };
  const errors = validateConfig(invalid);
  assert.ok(errors.some((error) => error.includes("duplicate id")));
  for (const field of ["era", "resource", "route", "wonder", "perk", "civilization", "specialization"]) {
    assert.ok(errors.some((error) => error.includes(`.${field} references`)), field);
  }
});

test("reachability requires production on the path that pays the cost", () => {
  const validator = new ProgressionValidator();
  validator.eraData = {
    ...config.eraData,
    chalcolithic: {
      ...config.eraData.chalcolithic,
      entryCost: { crucibles: 1 },
      advancementCost: { ...config.eraData.chalcolithic.advancementCost, antimatter: 1 },
    },
    bronze: {
      ...config.eraData.bronze,
      advancementCost: { ...config.eraData.bronze.advancementCost, crucibles: 1 },
    },
  };
  assert.deepEqual(
    validator.validate().issues.map(({ era, kind, resources }) => [era, kind, resources]),
    [
      ["chalcolithic", "unreachable_branch_entry_resources", ["crucibles"]],
      ["chalcolithic", "unreachable_advancement_resources", ["antimatter"]],
      ["bronze", "unreachable_advancement_resources", ["crucibles"]],
    ],
  );
});

test("every button and gathered resource has a drawn icon", () => {
  const isDrawn = (id) => readFileSync(new URL(`../src/icons/${iconSheet(id)}.svg`, import.meta.url), "utf8").includes(`<symbol id="${id}"`);
  const eras = Object.entries(config.eraData);
  const needed = [
    ...eras.flatMap(([era, { actions }]) => actions.map(({ id }) => `${era}-${id}`)),
    ...eras.flatMap(([, { actions, workers = [], advancementCost }]) => [
      ...[...actions, ...workers].flatMap(({ produces, consumes }) => Object.keys({ ...produces, ...consumes })),
      ...Object.keys(advancementCost ?? {}),
    ]),
    ...Object.values(config.tradeRoutes).flatMap(({ produces, bonuses }) => Object.keys({ ...produces, ...bonuses })),
    ...Object.values(config.wonders).flatMap(({ bonuses }) => Object.keys(bonuses ?? {})),
  ];
  assert.deepEqual([...new Set(needed)].filter((id) => !isDrawn(id)), []);
});
