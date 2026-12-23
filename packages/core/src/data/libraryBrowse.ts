import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { lyricsFog, quizSentences } from '../lyrics/fog';
import { type LibraryLanguage, songLanguageLabels } from '../lyrics/language';
import { appStore, type RecentSource } from '../store/appStore';
import { getPlaylistSongs, libraryStore, mostPlayedFirst, needsLyricsCheck } from '../store/libraryStore';
import { settingsStore } from '../store/settingsStore';
import type { Album, Artist, LineFog, Playlist, Song, SongLyrics } from '../types/domain';
import {
  countBy,
  getRecentlyAdded,
  getVisibleLibrary,
  getVisibleSongs,
  isHiddenSong,
  isSongAvailable,
  type LibraryFilters,
  newestFirst,
  useLibraryFilters,
} from './libraryVisibility';
import { buildMixes, MAX_MIXES, type Mix } from './mixes';

/** The Library's type buttons. `all` mixes every kind in one list. */
export const browseKinds = ['all', 'albums', 'artists', 'songs', 'playlists'] as const;
export type BrowseKind = (typeof browseKinds)[number];

/** The Library's sort menu, each in one fixed direction. `shuffle` is a random order fixed by a seed. */
export const browseSorts = ['recents', 'added', 'played', 'name', 'shuffle'] as const;
export type BrowseSort = (typeof browseSorts)[number];
export const browseSortLabels: Record<BrowseSort, string> = {
  recents: 'Recently played',
  added: 'Recently added',
  played: 'Most played',
  name: 'A to Z',
  shuffle: 'Shuffled',
};

/** A fresh seed for the Shuffled sort. Each tap of the shuffle button picks one; the same seed keeps the order. */
export const newShuffleSeed = () => Math.floor(Math.random() * 2 ** 32);

/**
 * An item's place under a shuffle seed: a hash of the seed and the item's key, so the order stays put across
 * re-renders and library refreshes (a new item lands somewhere without moving the rest) until the seed changes.
 */
function shuffleRank(seed: number, key: string) {
  let hash = seed ^ 0x9e3779b9;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 0x01000193);
  // Murmur3's finalizer, so keys that differ by one character still land far apart.
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** One Library row. Albums, artists, playlists and mixes carry their visible song count. */
export type BrowseItem =
  | { kind: 'song'; id: string; song: Song }
  | { kind: 'album'; id: string; album: Album; count: number }
  | { kind: 'artist'; id: string; artist: Artist; count: number; albums: number }
  | { kind: 'playlist'; id: string; playlist: Playlist; count: number }
  | { kind: 'mix'; id: string; mix: Mix; count: number };

/** Songs, albums and artists already narrowed to what is visible (and matching the search). */
export type BrowseSource = {
  songs: Song[];
  albums: Album[];
  artists: Artist[];
  /** Playlists with their visible songs, in server order. */
  playlists: { playlist: Playlist; songs: Song[] }[];
  /** Every Home mix with its songs; the Playlists list shows them beside the playlists. */
  mixes: { mix: Mix; songs: Song[] }[];
};

/** Totals a group of songs needs for every sort: newest add, total plays, songs in the genre. */
type Stats = { added: number; plays: number; count: number; albums: Set<string> };
const emptyStats = (): Stats => ({ added: 0, plays: 0, count: 0, albums: new Set() });
function add(stats: Stats, song: Song) {
  stats.added = Math.max(stats.added, song.created ?? 0);
  stats.plays += song.playCount ?? 0;
  stats.count++;
  stats.albums.add(song.albumId);
}

const sourceKey = (item: BrowseItem): RecentSource => `${item.kind}:${item.id}`;
const nameOf = (item: BrowseItem) =>
  item.kind === 'song'
    ? item.song.title
    : item.kind === 'album'
      ? item.album.title
      : item.kind === 'artist'
        ? item.artist.name
        : item.kind === 'playlist'
          ? item.playlist.name
          : item.mix.title;
const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

/**
 * The Library list for a type, genre and sort. A genre keeps songs tagged with it, and albums, artists and playlists
 * holding such a song; their counts then count only those songs. Recently played puts what was played from most
 * recently first (songs also count their own last play), then everything else newest first. Shuffled orders by `seed`.
 */
export function browseLibrary(
  source: BrowseSource,
  {
    kind,
    sort,
    genre,
    recents,
    seed = 0,
  }: { kind: BrowseKind; sort: BrowseSort; genre: string | null; recents: Record<string, number>; seed?: number },
): BrowseItem[] {
  const songs = genre ? source.songs.filter((song) => song.genres?.includes(genre)) : source.songs;
  const byAlbum = new Map<string, Stats>(),
    byArtist = new Map<string, Stats>();
  // Artists are album artists (as on the artist page), so a compilation's tracks count toward "Various Artists".
  const albumArtist = new Map(source.albums.map((album) => [album.id, album.artistId]));
  for (const song of songs) {
    if (!byAlbum.has(song.albumId)) byAlbum.set(song.albumId, emptyStats());
    add(byAlbum.get(song.albumId)!, song);
    const artistId = albumArtist.get(song.albumId) ?? song.artistId;
    if (!byArtist.has(artistId)) byArtist.set(artistId, emptyStats());
    add(byArtist.get(artistId)!, song);
  }
  const stats = new Map<string, Stats>();
  const items: BrowseItem[] = [];
  if (kind === 'all' || kind === 'songs')
    for (const song of songs) {
      items.push({ kind: 'song', id: song.id, song });
      stats.set(`song:${song.id}`, {
        added: song.created ?? 0,
        plays: song.playCount ?? 0,
        count: 1,
        albums: new Set(),
      });
    }
  if (kind === 'all' || kind === 'albums')
    for (const album of source.albums) {
      const group = byAlbum.get(album.id);
      if (!group) continue;
      items.push({ kind: 'album', id: album.id, album, count: group.count });
      stats.set(`album:${album.id}`, group);
    }
  if (kind === 'all' || kind === 'artists')
    for (const artist of source.artists) {
      const group = byArtist.get(artist.id);
      if (!group) continue;
      items.push({ kind: 'artist', id: artist.id, artist, count: group.count, albums: group.albums.size });
      stats.set(`artist:${artist.id}`, group);
    }
  /** A playlist or mix counts its songs in the genre, and drops out without any. */
  const addList = (listed: Song[], item: (count: number) => BrowseItem) => {
    const group = emptyStats();
    for (const song of listed) if (!genre || song.genres?.includes(genre)) add(group, song);
    if (!group.count) return;
    const made = item(group.count);
    items.push(made);
    stats.set(sourceKey(made), group);
  };
  if (kind === 'all' || kind === 'playlists') {
    for (const { playlist, songs: listed } of source.playlists)
      addList(listed, (count) => ({ kind: 'playlist', id: playlist.id, playlist, count }));
    for (const { mix, songs: listed } of source.mixes)
      addList(listed, (count) => ({ kind: 'mix', id: mix.id, mix, count }));
  }
  const recency = (item: BrowseItem) =>
    Math.max(recents[sourceKey(item)] ?? 0, item.kind === 'song' ? (item.song.played ?? 0) : 0);
  const added = (item: BrowseItem) => stats.get(sourceKey(item))?.added ?? 0;
  const plays = (item: BrowseItem) => stats.get(sourceKey(item))?.plays ?? 0;
  const byName = (a: BrowseItem, b: BrowseItem) => collator.compare(nameOf(a), nameOf(b));
  const ranks = new Map(sort === 'shuffle' ? items.map((item) => [item, shuffleRank(seed, sourceKey(item))]) : []);
  const rank = (item: BrowseItem) => ranks.get(item) ?? 0;
  const compare: Record<BrowseSort, (a: BrowseItem, b: BrowseItem) => number> = {
    recents: (a, b) => recency(b) - recency(a) || added(b) - added(a) || byName(a, b),
    added: (a, b) => added(b) - added(a) || byName(a, b),
    played: (a, b) => plays(b) - plays(a) || byName(a, b),
    name: byName,
    // Ties fall back to the item's key, not its name, so a renamed item keeps its place.
    shuffle: (a, b) => rank(a) - rank(b) || (sourceKey(a) < sourceKey(b) ? -1 : 1),
  };
  return items.sort(compare[sort]);
}

/** Genres across the visible songs with how many songs carry each, most common first. */
export function genreCounts(songs: Song[]): [genre: string, songs: number][] {
  const counts = new Map<string, number>();
  for (const song of songs) for (const genre of song.genres ?? []) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0]));
}

/**
 * Home's "Played a lot, not perfect": songs you have played that the quiz can ask about and that aren't fully
 * cleared, most played first. Songs without a quiz (no translated sentences) can never clear, so they're left out.
 * With `inOrder` the list ends at a song whose translations haven't arrived, so no later song takes its place.
 */
export function playedNotPerfect(
  songs: Song[],
  lyrics: Record<string, SongLyrics | undefined>,
  fog: Record<string, LineFog>,
  limit: number,
  inOrder = false,
) {
  const picked: Song[] = [];
  const played = songs.filter((song) => (song.playCount ?? 0) > 0).sort(mostPlayedFirst);
  for (const song of played) {
    if (picked.length >= limit) break;
    const songLyrics = lyrics[song.id];
    if (!songLyrics) continue;
    if (inOrder && songLyrics.sentences.length && !quizSentences(songLyrics).length) break;
    // Tiles, not the rounded percent: one fogged line in a long song can still round to 100%.
    if (lyricsFog(songLyrics, fog).tiles.some((tile) => tile !== 'clear')) picked.push(song);
  }
  return picked;
}

const kindNouns: Record<BrowseKind, string> = {
  all: 'matches',
  albums: 'albums',
  artists: 'artists',
  songs: 'songs',
  playlists: 'playlists',
};

/** What an empty Library list says, and the filter its button clears: the genre first, then the language. */
export function emptyBrowse({
  query,
  kind,
  genre,
  language,
}: {
  query: string;
  kind: BrowseKind;
  genre: string | null;
  language: LibraryLanguage | null;
}): { text: string; clear?: 'genre' | 'language' } {
  if (genre) return { text: `No ${kindNouns[kind]} in ${genre}`, clear: 'genre' };
  const noun = query ? 'matches' : kind === 'all' ? 'songs' : kindNouns[kind];
  if (language === null) return { text: `No ${noun}` };
  const which =
    language === 'none'
      ? 'without lyrics'
      : `in ${language === 'other' ? 'other languages' : songLanguageLabels[language]}`;
  return { text: `No ${noun} ${which}`, clear: 'language' };
}

/**
 * Whether the first ever library load is still running: it sets `lastScanAt` when its lyrics check finishes. One that
 * failed or was cut short by Offline mode isn't loading, so the screens show what it got.
 */
export function useFirstLoad() {
  const unfinished = settingsStore((state) => state.lastScanAt === null && !state.offlineMode);
  const failed = libraryStore((state) => !!state.error);
  return unfinished && !failed;
}

/**
 * Everything the Library screen lists: the rows for a search, type, sort and genre (Playlists also lists every mix);
 * the genres to pick from (across the visible matches); and what to show when there are no rows. `loading` means the
 * first sync or a lyrics check could still fill an empty list.
 */
export function useLibraryBrowse({
  query,
  kind,
  sort,
  genre,
  seed,
}: {
  query: string;
  kind: BrowseKind;
  sort: BrowseSort;
  genre: string | null;
  /** The Shuffled sort's seed, from `newShuffleSeed`. */
  seed?: number;
}) {
  const songs = libraryStore((state) => state.songs),
    albums = libraryStore((state) => state.albums),
    artists = libraryStore((state) => state.artists),
    playlists = libraryStore((state) => state.playlists);
  const recents = appStore((state) => state.recents);
  const filters = useLibraryFilters();
  // All songs needs no lyrics check.
  const settling = useFirstLoad() && (!songs.length || filters.language !== null);
  // Every mix, as on Home but uncapped, rebuilt with the library and filters rather than on each search keystroke.
  // Like Home's, they wait out the first load.
  const mixes = useMemo(() => {
    if (settling) return [];
    const visible = getVisibleSongs(songs, filters),
      byId = new Map(visible.map((song) => [song.id, song]));
    return buildMixes(visible, Infinity).map((mix) => ({ mix, songs: mix.songIds.map((id) => byId.get(id)!) }));
  }, [songs, filters, settling]);
  // Visibility reads each song's lyrics, which only change with `songs`, so this recomputes with the library,
  // filters or search.
  const { source, genres } = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matching = needle
      ? songs.filter((song) => `${song.title} ${song.artist} ${song.album}`.toLowerCase().includes(needle))
      : songs;
    const visible = getVisibleLibrary(filters, { songs: matching, albums, artists });
    // Playlists match by name; their songs go through the same filters.
    const named = playlists
      .filter((playlist) => playlist.name.toLowerCase().includes(needle))
      .map((playlist) => ({ playlist, songs: getVisibleSongs(getPlaylistSongs(playlist.id), filters) }));
    const source: BrowseSource = {
      ...visible,
      playlists: named,
      // Mixes match the search by title, like playlists by name.
      mixes: mixes.filter(({ mix }) => mix.title.toLowerCase().includes(needle)),
    };
    return { source, genres: genreCounts(visible.songs) };
  }, [songs, albums, artists, playlists, mixes, filters, query]);
  const items = useMemo(
    () => browseLibrary(source, { kind, sort, genre, recents, seed }),
    [source, kind, sort, genre, recents, seed],
  );
  const busy = libraryStore((state) => !!state.progress);
  // Songs the language filter can't judge yet.
  const unchecked = useMemo(() => filters.language !== null && songs.some(needsLyricsCheck), [songs, filters]);
  return {
    items,
    genres,
    loading: settling || (busy && (!songs.length || unchecked)),
    // With no songs at all (or no downloads in Offline mode), the language isn't why the list is empty.
    empty: emptyBrowse({
      query: query.trim(),
      kind,
      genre,
      language: songs.some((song) => isSongAvailable(song.id)) ? filters.language : null,
    }),
  };
}

/**
 * An artist page: the artist's own albums (by album artist) that have visible songs, newest first, and each album's
 * visible song count. Compilation tracks can credit another artist, so both follow the album, not the song's artist.
 */
export function artistPage(artistId: string, filters: LibraryFilters, source: { songs: Song[]; albums: Album[] }) {
  const ownAlbums = source.albums.filter((album) => album.artistId === artistId),
    albumIds = new Set(ownAlbums.map((album) => album.id));
  const albumSongs = source.songs.filter((song) => albumIds.has(song.albumId));
  const visible = getVisibleLibrary(filters, { songs: albumSongs, albums: ownAlbums, artists: [] });
  return {
    albums: visible.albums.sort((a, b) => (b.year ?? 0) - (a.year ?? 0)),
    albumCounts: countBy(visible.songs, (song) => song.albumId),
  };
}

/** One mix by id (`mood:chill`, `genre:Rock`) from the visible songs, or undefined once it no longer has enough. */
export function useMix(id: string) {
  const songs = libraryStore((state) => state.songs);
  const filters = useLibraryFilters();
  return useMemo(
    () => buildMixes(getVisibleSongs(songs, filters), Infinity).find((mix) => mix.id === id),
    [songs, filters, id],
  );
}

/** Songs in order, up to the first whose lyrics aren't checked yet: none still to come can go ahead of these. */
export function checkedRun(songs: Song[], order: (a: Song, b: Song) => number) {
  const sorted = [...songs].sort(order),
    end = sorted.findIndex(needsLyricsCheck);
  return end < 0 ? sorted : sorted.slice(0, end);
}

/** One Home shelf. While `waiting` it draws `slots` blank tiles, or isn't drawn at all if it has none. */
export type HomeShelf<T> = { items: T[]; slots: number; waiting: boolean };

/**
 * Home's shelves: the newest visible songs, the mood and genre mixes, and the most played songs not yet perfect. During
 * the first load each waits until it can show its final tiles at once: a song shelf until it is full of songs no later
 * one can push out, the mixes until every song's lyrics are checked, since each check can change their counts and
 * covers. A shelf whose tags or plays the library doesn't have keeps no place.
 */
export function useHomeShelves({ added, played }: { added: number; played: number }) {
  const songs = libraryStore((state) => state.songs);
  const fog = appStore((state) => state.fog);
  const filters = useLibraryFilters();
  const visible = useMemo(() => getVisibleSongs(songs, filters), [songs, filters]);
  const firstLoad = useFirstLoad();
  // All songs needs no lyrics check, so all but the quizzable songs are final as soon as the library is in.
  const settling = firstLoad && (!songs.length || filters.language !== null);
  const recentlyAdded = useMemo(
    () => getRecentlyAdded(filters, added, settling ? checkedRun(songs, newestFirst) : visible),
    [filters, added, settling, songs, visible],
  );
  const playable = useMemo(
    () => (firstLoad ? getVisibleSongs(checkedRun(songs, mostPlayedFirst), filters) : visible),
    [firstLoad, songs, filters, visible],
  );
  const mixes = useMemo(() => buildMixes(visible), [visible]);
  // Shallow: translations and analyses replace `lyrics` song by song, mostly without changing these picks.
  const notPerfect = libraryStore(
    useShallow((state) => playedNotPerfect(playable, state.lyrics, fog, played, firstLoad)),
  );
  // Every song's tags and plays arrive before any lyrics, and bound what the language can leave.
  const most = useMemo(
    () =>
      songs.length
        ? { mixes: buildMixes(songs).length, played: songs.filter((song) => song.playCount).length }
        : { mixes: MAX_MIXES, played },
    [songs, played],
  );
  return {
    recentlyAdded: { items: recentlyAdded, slots: added, waiting: settling && recentlyAdded.length < added },
    mixes: { items: mixes, slots: most.mixes, waiting: settling },
    playedNotPerfect: {
      items: notPerfect,
      slots: Math.min(played, most.played),
      waiting: firstLoad && notPerfect.length < played,
    },
  } satisfies Record<string, HomeShelf<Song> | HomeShelf<Mix>>;
}

/** `error`: the library didn't load. `empty`: the filters leave nothing, which `clear` says a wider language fixes. */
export type HomeNotice = { kind: 'error'; text: string } | { kind: 'empty'; text: string; clear: boolean };

/** What stands in for Home when no song is visible and none is on its way. Empty reads as in the Library. */
export function useHomeNotice(): HomeNotice | null {
  const songs = libraryStore((state) => state.songs),
    error = libraryStore((state) => state.error);
  const unfinished = settingsStore((state) => state.lastScanAt === null);
  const filters = useLibraryFilters(),
    firstLoad = useFirstLoad();
  const nothing = useMemo(() => songs.every((song) => isHiddenSong(song, filters)), [songs, filters]);
  if (!nothing || firstLoad) return null;
  // Once a first load finished, an error is about single songs, and the filters are why nothing shows.
  if (error && (unfinished || !songs.length)) return { kind: 'error', text: error };
  const language = songs.some((song) => isSongAvailable(song.id)) ? filters.language : null;
  const { text, clear } = emptyBrowse({ query: '', kind: 'all', genre: null, language });
  return { kind: 'empty', text, clear: !!clear };
}
