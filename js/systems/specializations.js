import { config } from "../core/config.js";

export function chooseSpecialization(manager, eraKey, specId) {
  const spec = chooseOnce(manager, "eraSpecializations", eraKey, specId, "specialization");
  if (!spec) return false;

  manager.showNotification(`Chose ${spec.name}!`, "success", 5000);
  manager.gameState.notifyListeners("eraSpecializationChosen", {
    era: eraKey,
    specId,
  });
  return true;
}

export function chooseCivSpecialization(manager, eraKey, civId) {
  const spec = chooseOnce(manager, "civSpecializations", eraKey, civId, "civilization");
  if (!spec) return false;

  manager.showNotification(
    `Chose ${spec.name}! ${spec.description}`,
    "success",
    5000,
  );
  manager.gameState.notifyListeners("civSpecializationChosen", {
    era: eraKey,
    civId,
  });
  return true;
}

// the config section and the saved choices share a key
function chooseOnce(manager, key, eraKey, id, label) {
  const spec = config[key][eraKey]?.find((option) => option.id === id);
  if (!spec) return null;

  const chosen = manager.gameState.data[key];
  if (chosen[eraKey]) {
    manager.showNotification(`Already chose a ${label} for this era`, "warning");
    return null;
  }

  chosen[eraKey] = id;
  return spec;
}

export function getSpecializationMultiplier(data, target) {
  let mult = 1.0;

  for (const [choices, definitions] of [
    [data.eraSpecializations, config.eraSpecializations],
    [data.civSpecializations, config.civSpecializations],
  ]) {
    for (const [eraKey, specializationId] of Object.entries(choices || {})) {
      const specialization = definitions[eraKey]?.find(
        ({ id }) => id === specializationId,
      );
      if (!specialization) continue;

      for (const factors of [
        specialization.bonuses,
        specialization.penalties,
      ]) {
        const factor = factors?.[target];
        if (factor) {
          mult *= factor;
        }
      }
    }
  }

  return mult;
}
