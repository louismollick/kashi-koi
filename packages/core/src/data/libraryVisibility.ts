import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { downloadStore, isDownloaded } from '../downloads/store';
import type { SongLanguage } from '../lyrics/language';
import { libraryStore } from '../store/libraryStore';
import { settingsStore } from '../store/settingsStore';
import type { Album, Artist, Song } from '../types/domain';

export type LibraryFilters = {
  hideUnsynced: boolean;
  /** Show only synced songs in this language; null shows every language. */
  language: SongLanguage | null;
  downloadedOnly?: boolean;
  /** Count lyric-hidden songs against the downloaded set without counting unavailable songs. */
  countHiddenOnly?: boolean;
};
export const isSongAvailable = (songId: string) => !settingsStore.getState().offlineMode || isDownloaded(songId);

/** Share the same filter mapping between queue actions and component selectors. */
const filtersFromSettings = (state: ReturnType<typeof settingsStore.getState>): LibraryFilters => ({
  downloadedOnly: state.offlineMode,
  hideUnsynced: state.hideSongsWithoutSyncedLyrics,
  language: state.libraryLanguage,
});

/** The current settings as filters, for code outside React. */
export const getLibraryFilters = () => filtersFromSettings(settingsStore.getState());

/** In offline mode, download changes invalidate memoized browsing; online they don't affect visibility. */
export function useLibraryFilters() {
  const filters = settingsStore(useShallow(filtersFromSettings));
  const entries = downloadStore((state) => (filters.downloadedOnly ? state.entries : null));
  return useMemo(() => ({ ...filters, downloadEntries: entries }), [filters, entries]);
}

/** Synced lyrics with a Japanese line, read from the flag derived with the lyrics. */
export function hasJapaneseLyrics(songId: string) {
  const state = libraryStore.getState();
  return state.bySong[songId]?.lyricsStatus === 'synced' && !!state.lyrics[songId]?.hasJapanese;
}

/** The language a song's synced lyrics read as, or undefined until they are loaded. */
export function songLanguage(songId: string) {
  const state = libraryStore.getState();
  return state.bySong[songId]?.lyricsStatus === 'synced' ? state.lyrics[songId]?.language : undefined;
}

/**
 * Filters behind the "hidden" count: the active ones, or both (Japanese for the language) when showing everything so
 * the row can offer to hide again.
 */
const countedFilters = (filters: LibraryFilters): LibraryFilters => ({
  ...filters,
  hideUnsynced: filters.hideUnsynced || filters.language === null,
  language: filters.language ?? (filters.hideUnsynced ? null : 'ja'),
  countHiddenOnly: true,
});

/**
 * Either enabled filter can hide a song, each on its own: the synced filter hides songs without synced lyrics, and the
 * language hides synced songs in another language. A song without synced lyrics has no language to judge, so only the
 * synced filter decides it.
 */
export function isHiddenSong(song: Song, filters: LibraryFilters) {
  if ((filters.downloadedOnly ?? settingsStore.getState().offlineMode) && !isDownloaded(song.id))
    return !filters.countHiddenOnly;
  if (song.lyricsStatus !== 'synced') return filters.hideUnsynced;
  return filters.language !== null && songLanguage(song.id) !== filters.language;
}

/** Use for browsing, Recently added and queue candidates in their existing order. */
export function getVisibleSongs(source: Song[], filters: LibraryFilters) {
  return source.filter((song) => !isHiddenSong(song, filters));
}

/** How many of `source` the lyric filters hide, for the "Show" row. In offline mode, missing downloads don't count. */
export const hiddenSongCount = (source: Song[], filters: LibraryFilters) =>
  source.length - getVisibleSongs(source, countedFilters(filters)).length;

/**
 * A playlist the lyric filters hide: none of its songs would show under them, and at least one available song is
 * hidden by its lyrics (not by a missing download or by leaving the library), so showing lyric-hidden songs brings it
 * back.
 */
export function isPlaylistHidden(source: Song[], filters: LibraryFilters) {
  const counted = countedFilters(filters);
  return (
    getVisibleSongs(source, counted).length < source.length &&
    !getVisibleSongs(source, { ...counted, countHiddenOnly: false }).length
  );
}

/** Albums need visible songs; artists need visible albums. */
export function getVisibleLibrary(
  filters: LibraryFilters,
  source: { songs: Song[]; albums: Album[]; artists: Artist[] } = libraryStore.getState(),
) {
  const visibleSongs = getVisibleSongs(source.songs, filters);
  const albumIds = new Set(visibleSongs.map((song) => song.albumId));
  const visibleAlbums = source.albums.filter((album) => albumIds.has(album.id));
  const artistIds = new Set(visibleAlbums.map((album) => album.artistId));
  const visibleArtists = source.artists.filter((artist) => artistIds.has(artist.id));
  return { songs: visibleSongs, albums: visibleAlbums, artists: visibleArtists };
}

/** Sorts songs newest on the server first. Songs scanned together, like a whole album, keep album and track order. */
export const newestFirst = (a: Song, b: Song) =>
  (b.created ?? 0) - (a.created ?? 0) ||
  a.albumId.localeCompare(b.albumId) ||
  (a.disc ?? 0) - (b.disc ?? 0) ||
  (a.track ?? 0) - (b.track ?? 0) ||
  a.id.localeCompare(b.id);

/** Fill the short Home shortcut list with the newest visible songs on the server. */
export function getRecentlyAdded(filters: LibraryFilters, limit: number, source = libraryStore.getState().songs) {
  return getVisibleSongs(source, filters)
    .filter((song) => song.created)
    .sort(newestFirst)
    .slice(0, limit);
}

/** Count items per key in one pass, so grid tiles don't each rescan the whole library. */
export function countBy<T>(items: T[], key: (item: T) => string) {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return counts;
}

/** Group items per key in one pass, keeping their order. */
export function groupBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

/** Album and artist ids with at least one synced song, for the cover badges. */
export function syncedIds(source: Song[]) {
  const albums = new Set<string>(),
    artists = new Set<string>();
  for (const song of source)
    if (song.lyricsStatus === 'synced') {
      albums.add(song.albumId);
      artists.add(song.artistId);
    }
  return { albums, artists };
}
