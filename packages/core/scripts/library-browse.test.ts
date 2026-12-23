import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  browseLibrary,
  checkedRun,
  emptyBrowse,
  genreCounts,
  playedNotPerfect,
  type BrowseSource,
} from '../src/data/libraryBrowse';
import { withSentences } from '../src/lyrics/sentences';
import type { Album, Artist, Playlist, Song, SongLyrics } from '../src/types/domain';

const song = (id: string, extra: Partial<Song> = {}): Song => ({
  id,
  title: id,
  artist: 'Artist',
  artistId: 'ar1',
  album: 'Album',
  albumId: 'al1',
  duration: 200,
  lyricsStatus: 'synced',
  ...extra,
});
const album = (id: string, artistId = 'ar1'): Album => ({ id, title: id, artist: '', artistId, songCount: 0 });
const artist = (id: string): Artist => ({ id, name: id });
const playlist = (id: string, songIds: string[]): Playlist => ({ id, name: id, songIds });

const songs = [
  song('a', { albumId: 'al1', created: 1, playCount: 5, genres: ['J-Rock'] }),
  song('b', { albumId: 'al1', created: 3, playCount: 1, genres: ['J-Pop'] }),
  song('c', { albumId: 'al2', artistId: 'ar2', created: 2, playCount: 9, played: 50, genres: ['J-Pop', 'Anime'] }),
];
const source: BrowseSource = {
  songs,
  albums: [album('al1'), album('al2', 'ar2'), album('empty')],
  artists: [artist('ar1'), artist('ar2')],
  playlists: [{ playlist: playlist('p1', ['a', 'c']), songs: [songs[0]!, songs[2]!] }],
  mixes: [],
};
const ids = (items: ReturnType<typeof browseLibrary>) => items.map((item) => `${item.kind}:${item.id}`);

test('Recently played puts what was played from first, then everything else newest first', () => {
  const items = browseLibrary(source, { kind: 'all', sort: 'recents', genre: null, recents: { 'album:al2': 100 } });
  // al2 was played from; song c's own last play counts too; the rest follow by newest song added.
  assert.deepEqual(ids(items).slice(0, 2), ['album:al2', 'song:c']);
  assert.equal(items.length, 3 + 2 + 2 + 1, 'albums and artists without visible songs drop out');
});

test('Most played adds up an album, artist or playlist from its songs', () => {
  const items = browseLibrary(source, { kind: 'albums', sort: 'played', genre: null, recents: {} });
  assert.deepEqual(ids(items), ['album:al2', 'album:al1']);
  const playlists = browseLibrary(source, { kind: 'playlists', sort: 'played', genre: null, recents: {} });
  assert.deepEqual(playlists[0], { kind: 'playlist', id: 'p1', playlist: source.playlists[0]!.playlist, count: 2 });
});

test('A genre keeps its songs and the albums, artists and playlists holding them, counting only those', () => {
  const items = browseLibrary(source, { kind: 'all', sort: 'name', genre: 'J-Pop', recents: {} });
  assert.deepEqual(ids(items).sort(), [
    'album:al1',
    'album:al2',
    'artist:ar1',
    'artist:ar2',
    'playlist:p1',
    'song:b',
    'song:c',
  ]);
  const al1 = items.find((item) => item.id === 'al1');
  assert.equal(al1?.kind === 'album' && al1.count, 1);
  assert.deepEqual(browseLibrary(source, { kind: 'albums', sort: 'name', genre: 'Vocaloid', recents: {} }), []);
});

test('Shuffled keeps one random order per seed, even as the library changes', () => {
  const many: BrowseSource = { ...source, songs: Array.from({ length: 30 }, (_, i) => song(`s${i}`)) };
  const shuffled = (from: BrowseSource, seed: number) =>
    ids(browseLibrary(from, { kind: 'songs', sort: 'shuffle', genre: null, recents: {}, seed }));
  const order = shuffled(many, 1);
  assert.deepEqual(shuffled(many, 1), order, 'the same seed gives the same order');
  assert.notDeepEqual(order, [...order].sort(), 'not alphabetical');
  assert.notDeepEqual(shuffled(many, 2), order, 'a new seed reorders');
  // A synced-in song and new plays don't move the rest.
  const grown = { ...many, songs: [...many.songs, song('new', { playCount: 99, created: 99 })] };
  assert.deepEqual(
    shuffled(grown, 1).filter((id) => id !== 'song:new'),
    order,
  );
});

test('Genre counts list the most common genre first', () => {
  assert.deepEqual(genreCounts(songs), [
    ['J-Pop', 2],
    ['Anime', 1],
    ['J-Rock', 1],
  ]);
});

test('Played a lot, not perfect skips unplayed, unquizzable and fully cleared songs', () => {
  const lyrics = (id: string): SongLyrics =>
    withSentences({
      songId: id,
      fingerprint: id,
      hasJapanese: true,
      lines: [{ id: `${id}-l`, segments: [{ text: '夜の港' }], translation: 'Harbor at night' }],
      timeline: [{ lineId: `${id}-l`, startMs: 0, endMs: 1000, translation: 'Harbor at night' }],
      sentences: [],
      sentenceTimeline: [],
    });
  const all = { a: lyrics('a'), b: lyrics('b'), c: lyrics('c') };
  // c is the most played but fully cleared; b has the fewest plays.
  const fog = { 'c-l': { state: 'clear' as const } };
  assert.deepEqual(
    playedNotPerfect(songs, all, fog, 5).map((song) => song.id),
    ['a', 'b'],
  );
  assert.deepEqual(playedNotPerfect([song('x', { playCount: 3 })], {}, {}, 5), [], 'no lyrics, no quiz');
  // a is played more than b, so in order b waits until a's translations arrive.
  const untranslated = lyrics('a');
  for (const line of untranslated.lines) delete line.translation;
  const pending = { ...all, a: withSentences(untranslated) };
  assert.deepEqual(
    playedNotPerfect(songs, pending, fog, 5).map((song) => song.id),
    ['b'],
  );
  assert.deepEqual(playedNotPerfect(songs, pending, fog, 5, true), []);
});

test('A first load only trusts songs that nothing still unchecked could push out', () => {
  const order = (a: Song, b: Song) => (b.created ?? 0) - (a.created ?? 0);
  const newest = song('newest', { created: 9 }),
    middle = song('middle', { created: 5 }),
    oldest = song('oldest', { created: 1 });
  assert.deepEqual(checkedRun([oldest, newest, middle], order), [newest, middle, oldest]);
  // The oldest is checked and visible, but the middle one may still turn out to go ahead of it.
  const unchecked = { ...middle, lyricsStatus: 'unchecked' as const };
  assert.deepEqual(checkedRun([oldest, newest, unchecked], order), [newest]);
});

test('Artists group by album artist, so a compilation lists under its album artist', () => {
  const compilation: BrowseSource = {
    songs: [song('x', { albumId: 'va', artistId: 'guest' }), song('y', { albumId: 'va', artistId: 'other' })],
    albums: [album('va', 'various')],
    artists: [artist('various')],
    playlists: [],
    mixes: [],
  };
  const items = browseLibrary(compilation, { kind: 'artists', sort: 'name', genre: null, recents: {} });
  assert.deepEqual(items, [{ kind: 'artist', id: 'various', artist: artist('various'), count: 2, albums: 1 }]);
});

test('The Playlists list shows mixes beside playlists, sorted and filtered like them', () => {
  const mix = { id: 'genre:Pop', title: 'Pop', songIds: ['b', 'c'], coverSongId: 'c' };
  const withMix: BrowseSource = { ...source, mixes: [{ mix, songs: [songs[1]!, songs[2]!] }] };
  const browse = (sort: 'recents' | 'played', genre: string | null, recents: Record<string, number> = {}) =>
    ids(browseLibrary(withMix, { kind: 'playlists', sort, genre, recents }));
  // Playing from a mix records `mix:<id>`, which orders it under Recently played like a playlist.
  assert.deepEqual(browse('recents', null, { 'mix:genre:Pop': 50, 'playlist:p1': 100 }), [
    'playlist:p1',
    'mix:genre:Pop',
  ]);
  assert.deepEqual(browse('recents', null, { 'mix:genre:Pop': 100, 'playlist:p1': 50 }), [
    'mix:genre:Pop',
    'playlist:p1',
  ]);
  assert.deepEqual(browse('played', null), ['playlist:p1', 'mix:genre:Pop'], '14 plays against 10');
  // A genre keeps a mix holding a song tagged with it and counts only those songs.
  const anime = browseLibrary(withMix, { kind: 'playlists', sort: 'name', genre: 'Anime', recents: {} });
  assert.deepEqual(anime, [
    { kind: 'playlist', id: 'p1', playlist: source.playlists[0]!.playlist, count: 1 },
    { kind: 'mix', id: 'genre:Pop', mix, count: 1 },
  ]);
  assert.deepEqual(browse('recents', 'J-Rock'), ['playlist:p1'], 'no J-Rock song in the mix');
});

test('an empty list names the filter behind it and offers to clear it, genre first', () => {
  const empty = { query: '', kind: 'all', genre: null, language: 'ja' } as const;
  assert.deepEqual(emptyBrowse({ ...empty, query: 'blinding' }), { text: 'No matches in Japanese', clear: 'language' });
  assert.deepEqual(emptyBrowse({ ...empty, kind: 'albums', language: 'ko' }), {
    text: 'No albums in Korean',
    clear: 'language',
  });
  assert.deepEqual(emptyBrowse({ ...empty, language: 'none' }), { text: 'No songs without lyrics', clear: 'language' });
  assert.deepEqual(emptyBrowse({ ...empty, language: 'other' }), {
    text: 'No songs in other languages',
    clear: 'language',
  });
  assert.deepEqual(emptyBrowse({ ...empty, genre: 'Rock' }), { text: 'No matches in Rock', clear: 'genre' });
  // Nothing narrows the list, so there is nothing to clear.
  assert.deepEqual(emptyBrowse({ ...empty, query: 'blinding', language: null }), { text: 'No matches' });
});
