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
