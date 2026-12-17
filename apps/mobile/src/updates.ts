import * as Updates from 'expo-updates';
import { create } from 'zustand';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';

/** Short commit the running JS was built from. CI sets EXPO_PUBLIC_COMMIT_SHA; Metro builds show "dev". */
export const buildCommit = process.env.EXPO_PUBLIC_COMMIT_SHA?.slice(0, 7) || 'dev';

// Main's SideStore release (.github/workflows/sidestore.yml): runtime.txt is the runtime version of the IPA
// SideStore offers, app.json its SideStore entry.
const release = 'https://github.com/louismollick/kashi-koi/releases/download/ios-main';

type UpdateCheck = {
  checking: boolean;
  /** The last check couldn't reach GitHub or the update server. */
  failed: boolean;
  checkedAt: number | null;
  /** SideStore has a build with different native code. Its version, when its entry could be read. */
  sidestore: { version: string | null } | null;
};

/** The last update check. The downloaded over-the-air update itself is tracked by `Updates.useUpdates()`. */
export const updateStore = create<UpdateCheck>()(() => ({
  checking: false,
  failed: false,
  checkedAt: null,
  sidestore: null,
}));

/**
 * Whether this build takes over-the-air updates: main's SideStore build. PR builds turn expo-updates off; debug builds
 * report it on, but run Metro's JS and have no runtime of their own to compare.
 */
export const updatesEnabled = Updates.isEnabled && !__DEV__;

/** Foreground checks wait this long after the last one; launch and Settings' button always check. */
const foregroundGap = 10 * 60 * 1000;

/**
 * Checks for a newer build. When SideStore offers one with other native code, that is all it records: this build's
 * over-the-air updates have stopped. Otherwise it downloads the newest over-the-air update CI published for this
 * native build, which runs after a restart (Settings, or the next launch). Runs at launch, when the app returns to
 * the foreground (`foreground`), and from Settings. Offline mode and builds without updates (PRs, dev) skip it.
 */
export async function checkForUpdate({ foreground = false } = {}) {
  const { checking, checkedAt } = updateStore.getState();
  if (!updatesEnabled || settingsStore.getState().offlineMode || checking) return;
  if (foreground && checkedAt && Date.now() - checkedAt < foregroundGap) return;
  updateStore.setState({ checking: true });
  try {
    const sidestore = await newSideStoreBuild();
    // Offline mode may have been turned on while that was loading.
    if (!sidestore && !settingsStore.getState().offlineMode) {
      const { isAvailable, manifest } = await Updates.checkForUpdateAsync();
      // CI publishes each push's update after its IPA, so a fresh install is offered its own commit again.
      if (isAvailable && commitOf(manifest) !== buildCommit) await Updates.fetchUpdateAsync();
    }
    updateStore.setState({ failed: false, sidestore });
  } catch {
    updateStore.setState({ failed: true });
  } finally {
    updateStore.setState({ checking: false, checkedAt: Date.now() });
  }
}

/** SideStore's main build, when its runtime isn't this one's. Throws when GitHub can't be reached. */
async function newSideStoreBuild(): Promise<UpdateCheck['sidestore']> {
  const response = await fetch(`${release}/runtime.txt`, { headers: { 'cache-control': 'no-cache' } });
  if (!response.ok) throw new Error(`runtime.txt: ${response.status}`);
  const runtime = (await response.text()).trim();
  if (!/^[0-9a-f]{40}$/.test(runtime)) throw new Error('runtime.txt is not a runtime version');
  if (runtime === Updates.runtimeVersion) return null;
  // The version is only shown, so failing to read it still reports the build.
  const version = await fetch(`${release}/app.json`)
    .then((entry) => entry.json() as Promise<{ versions?: { version?: string }[] }>)
    .then((entry) => entry.versions?.[0]?.version ?? null)
    .catch(() => null);
  return { version };
}

/** What the header tag offers: a restart into a downloaded update, a SideStore build, or nothing. */
export function usePendingUpdate(): 'restart' | 'sidestore' | null {
  const { isUpdatePending } = Updates.useUpdates();
  const sidestore = updateStore((state) => state.sidestore !== null);
  return sidestore ? 'sidestore' : isUpdatePending ? 'restart' : null;
}

/** Short commit an update manifest names (CI adds it, apps/mobile/scripts/ota-update.ts), or null for older ones. */
function commitOf(manifest: unknown) {
  const commit = (manifest as { extra?: { commit?: unknown } } | undefined)?.extra?.commit;
  return typeof commit === 'string' && commit ? commit.slice(0, 7) : null;
}

/** Short commit of a downloaded update, for Settings' Build row. */
export const updateCommit = (update: Updates.UpdateInfo | undefined) => commitOf(update?.manifest);
