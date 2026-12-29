import { config } from "../../../js/core/config.js";
import { getEraIndex } from "../../../js/core/data/eras.js";

export function iconSheet(name) {
  const [era, action] = name.split("-");
  return config.eraOrder[action ? getEraIndex(era) : config.resourceEra[name]] ?? "menu";
}
