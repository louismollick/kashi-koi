import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { SongLanguage } from '../lyrics/language';
import { changeAwareStorage } from './persistStorage';

/** User settings, plus the analysis login. Imports no app modules, so anything may read it. */
type SettingsState = {
  /** Limits the app to downloaded songs and stops network work. Use `setOfflineMode` in navidrome/sync to also cancel running work. */
  offlineMode: boolean;
  hideSongsWithoutSyncedLyrics: boolean;
  /** The only language browsing, Home, search and queues show, picked in the Library. Null shows every language. */
  libraryLanguage: SongLanguage | null;
  /** Seconds to answer a stop; null waits forever. */
  answerTime: AnswerTime;
  /** Audio speed for songs and clips, pitch kept. Lyrics follow the audio position, so they stay in sync. */
  playbackRate: number;
  /** Song and clip loudness from 0 to 1. Only the web player applies it; phones use their volume buttons. */
  volume: number;
  /** Silences playback while keeping `volume`, so unmuting (even after a restart) returns to it. */
  muted: boolean;
  showTranslations: boolean;
  /** Per-song translation display in listen mode. Quiz and review always use analyzed sentences when available. */
  lineByLineSongIds: string[];
  translationPrompted: boolean;
  lastSyncAt: number | null;
  lastScanAt: number | null;
  /** Empty falls back to the bundled environment default. */
  analysisServerUrl: string;
  /** Admin token from secret storage, loaded at boot and never persisted here. */
  analysisToken: string;
  setAnswerTime: (seconds: AnswerTime) => void;
  cyclePlaybackRate: () => void;
  /** Sets the level and unmutes. */
  setVolume: (volume: number) => void;
  /** Mutes, or unmutes back to `volume` (full volume if it was dragged to zero). */
  toggleMute: () => void;
  toggleTranslations: () => void;
  /** Choose the song analysis (true) or line-by-line translations (false) for one song's listen mode. */
  setListenAnalysisEnabled: (songId: string, enabled: boolean) => void;
  toggleHideSongsWithoutSyncedLyrics: () => void;
  setLibraryLanguage: (language: SongLanguage | null) => void;
};

/** Answer-time presets in seconds: null waits for an answer, 0 never stops the song (an unanswered sentence is a miss). */
export const answerTimes = [null, 10, 5, 3, 0] as const;
export type AnswerTime = (typeof answerTimes)[number];
const playbackRatePresets = [1, 0.75, 0.5];

/** The fields that survive a restart. */
const persistedSettings = (state: SettingsState) => ({
  offlineMode: state.offlineMode,
  hideSongsWithoutSyncedLyrics: state.hideSongsWithoutSyncedLyrics,
  libraryLanguage: state.libraryLanguage,
  answerTime: state.answerTime,
  playbackRate: state.playbackRate,
  volume: state.volume,
  muted: state.muted,
  showTranslations: state.showTranslations,
  lineByLineSongIds: state.lineByLineSongIds,
  translationPrompted: state.translationPrompted,
  lastSyncAt: state.lastSyncAt,
  lastScanAt: state.lastScanAt,
  analysisServerUrl: state.analysisServerUrl,
});

const storageKey = 'settings';

export const settingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      offlineMode: false,
      hideSongsWithoutSyncedLyrics: true,
      libraryLanguage: 'ja',
      answerTime: null,
      playbackRate: 1,
      volume: 1,
      muted: false,
      showTranslations: true,
      lineByLineSongIds: [],
      translationPrompted: false,
      lastSyncAt: null,
      lastScanAt: null,
      analysisServerUrl: '',
      analysisToken: '',
      // Applies to future stops; a wait already running keeps its deadline.
      setAnswerTime: (answerTime) => set({ answerTime }),
      // An unknown saved rate restarts the cycle at 1x.
      cyclePlaybackRate: () =>
        set({
          playbackRate:
            playbackRatePresets[(playbackRatePresets.indexOf(get().playbackRate) + 1) % playbackRatePresets.length]!,
        }),
      setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)), muted: false }),
      toggleMute: () =>
        set((state) =>
          state.muted || state.volume === 0 ? { muted: false, volume: state.volume || 1 } : { muted: true },
        ),
      toggleTranslations: () => set((state) => ({ showTranslations: !state.showTranslations })),
      setListenAnalysisEnabled: (songId, enabled) =>
        set((state) => ({
          lineByLineSongIds: enabled
            ? state.lineByLineSongIds.filter((id) => id !== songId)
            : [...new Set([...state.lineByLineSongIds, songId])],
        })),
      toggleHideSongsWithoutSyncedLyrics: () =>
        set((state) => ({ hideSongsWithoutSyncedLyrics: !state.hideSongsWithoutSyncedLyrics })),
      setLibraryLanguage: (libraryLanguage) => set({ libraryLanguage }),
    }),
    {
      name: storageKey,
      skipHydration: true,
      storage: createJSONStorage(() => ({ getItem: () => null, setItem() {}, removeItem() {} })),
      partialize: persistedSettings,
      // Version 1 replaced the "Hide songs without Japanese" toggle with the Library's language: off shows every language.
      version: 1,
      migrate: (persisted, version) => {
        const { hideSongsWithoutJapanese, ...state } = persisted as Record<string, unknown>;
        return (
          version < 1 && hideSongsWithoutJapanese === false ? { ...state, libraryLanguage: null } : state
        ) as SettingsState;
      },
    },
  ),
);

/**
 * Names of the persisted settings, so the learning store can drop them from its legacy blob. Includes the old Japanese
 * toggle, so a seeded copy reaches `migrate` and becomes a language.
 */
export const persistedSettingKeys = [
  ...Object.keys(persistedSettings(settingsStore.getInitialState())),
  'hideSongsWithoutJapanese',
];

/**
 * Settings used to be saved inside the 'learning-state' blob. If this store has never been saved,
 * copy those fields over once so an upgrade keeps them. The blob loses them on its next write.
 */
async function seedFromLearningState(storage: StateStorage) {
  if ((await storage.getItem(storageKey)) !== null) return;
  const legacy = await storage.getItem('learning-state');
  if (legacy === null) return;
  const { state } = JSON.parse(legacy) as { state?: Record<string, unknown> };
  const seeded = Object.fromEntries(
    persistedSettingKeys.filter((key) => state && key in state).map((key) => [key, state![key]]),
  );
  await storage.setItem(storageKey, JSON.stringify({ state: seeded, version: 0 }));
}

/** Native storage is injected at boot so store imports stay safe in plain Node. Hydrate before the learning store. */
export async function hydrateSettings(storage: StateStorage) {
  await seedFromLearningState(storage);
  settingsStore.persist.setOptions({ storage: changeAwareStorage(storage) });
  await settingsStore.persist.rehydrate();
}
