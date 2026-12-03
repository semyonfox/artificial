import assert from "node:assert/strict";
import test from "node:test";

import { config } from "../js/core/config.js";
import { validateConfig } from "../js/core/validateConfig.js";
import { ProgressionValidator } from "../js/systems/ProgressionValidator.js";

test("config ids, resources and other references resolve", () => {
  assert.deepEqual(validateConfig(config), []);
});

test("config passes progression validation", () => {
  assert.deepEqual(new ProgressionValidator().validate(), { ok: true, issues: [] });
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
