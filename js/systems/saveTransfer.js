import { GameState } from "../core/GameState.js";
import { isRecord } from "../core/isRecord.js";

export async function exportSave(manager) {
  let encoded;
  try {
    encoded = btoa(JSON.stringify(manager.gameState.getSaveData()));
  } catch {
    manager.showNotification('Could not create an export. Your run is unchanged.', 'error');
    return null;
  }
  try {
    await manager.persistence.copyText(encoded);
    manager.showNotification('Save copied. A selectable copy is also available in Export.', 'success');
  } catch {
    manager.showNotification('Clipboard unavailable. Select and copy the export below, or download it.', 'warning');
  }
  return encoded;
}

export function importSave(manager, encoded) {
  const maxEncodedLength = 512 * 1024;
  const maxDecodedLength = 384 * 1024;
  let writing = false;
  manager.importFeedback = 'Import cancelled. Your run is unchanged.';

  try {
    const trimmed = typeof encoded === "string" ? encoded.trim() : "";
    if (!trimmed || trimmed.length > maxEncodedLength) {
      throw new Error("Save import is empty or too large");
    }
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed) || trimmed.length % 4 !== 0) {
      throw new Error("Save import is not valid base64");
    }

    const decoded = atob(trimmed);
    if (decoded.length > maxDecodedLength) {
      throw new Error("Decoded save import is too large");
    }

    const parsed = JSON.parse(decoded);
    if (!isRecord(parsed)) {
      throw new Error("Save import must be a JSON object");
    }

    const currentSchemaVersion =
      manager.gameState.createInitialState().schemaVersion;
    if (parsed.schemaVersion && parsed.schemaVersion > currentSchemaVersion) {
      throw new Error(
        `Unsupported save schema version: ${parsed.schemaVersion}`,
      );
    }

    const importedState = new GameState(manager.persistence);
    importedState.loadParsedSave(parsed);
    const saveData = importedState.getSaveData();

    if (
      !manager.persistence.confirm(
        "Import this save? Your current run will be backed up and can be restored until the next import or reset.",
      )
    ) {
      return false;
    }

    writing = true;
    const previousBackup = manager.persistence.readImportBackup();
    manager.persistence.writeImportBackup(manager.gameState.getSaveData());
    try {
      manager.persistence.writeSave(saveData);
    } catch (error) {
      // nothing was imported, so the run from before the last import still needs its backup
      manager.persistence.putBackImportBackup(previousBackup);
      throw error;
    }
    if (!manager.loadGame()) {
      throw new Error("Imported save could not be loaded");
    }
    manager.importBackupAvailable = true;
    manager.gameState.notifyListeners("importBackupChange", { available: true });
    manager.showNotification(
      "Save imported. Your previous run can be restored.",
      "success",
    );
    return true;
  } catch (error) {
    console.error("Save import failed");
    manager.importFeedback = writing ? 'Import could not be saved. Export your current run and check browser storage.' : 'Invalid save data. Your current run is unchanged.';
    manager.showNotification(manager.importFeedback, 'error');
    return false;
  }
}

// ADR-0002
export function restoreImportBackup(manager) {
  try {
    const backup = manager.persistence.readImportBackup();
    if (!backup?.saveData) {
      manager.showNotification("No pre-import save is available", "warning");
      return false;
    }

    if (
      !manager.persistence.confirm(
        "Restore the save from before your latest import? The currently imported run will be replaced.",
      )
    ) {
      return false;
    }

    const restoredState = new GameState(manager.persistence);
    restoredState.loadParsedSave(backup.saveData);
    manager.persistence.writeSave(restoredState.getSaveData());

    const lastActive = Number(backup.lastActive);
    if (Number.isFinite(lastActive) && lastActive > 0) {
      manager.persistence.writeLastActive(lastActive);
    } else {
      manager.persistence.removeLastActive();
    }

    if (!manager.loadGame()) {
      throw new Error("Pre-import save could not be loaded");
    }

    manager.persistence.removeImportBackup();
    manager.importBackupAvailable = false;
    manager.gameState.notifyListeners("importBackupChange", {
      available: false,
    });
    manager.showNotification("Pre-import save restored", "success");
    return true;
  } catch (error) {
    console.error("Import recovery failed:", error);
    manager.showNotification("Could not restore the pre-import save", "error");
    return false;
  }
}
