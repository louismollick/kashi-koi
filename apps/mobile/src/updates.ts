import * as Updates from 'expo-updates';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';

/** Short commit the running JS was built from. CI sets EXPO_PUBLIC_COMMIT_SHA; Metro builds show "dev". */
export const buildCommit = process.env.EXPO_PUBLIC_COMMIT_SHA?.slice(0, 7) || 'dev';

/**
 * Downloads the newest over-the-air update CI published for this native build
 * (.github/workflows/sidestore.yml). It runs from the next launch, or right away via
 * Settings. Called once at launch; Offline mode skips it like any other network work.
 */
export async function fetchUpdate() {
  if (!Updates.isEnabled || settingsStore.getState().offlineMode) return;
  try {
    const { isAvailable } = await Updates.checkForUpdateAsync();
    if (isAvailable) await Updates.fetchUpdateAsync();
  } catch {
    // No connection, or nothing published for this build yet. The next launch tries again.
  }
}
