import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { artistPage } from '../src/data/libraryBrowse';
import {
  getLibraryFilters,
  getVisibleSongs,
  hasJapaneseLyrics,
  isPlaylistHidden,
  type LibraryFilters,
} from '../src/data/libraryVisibility';
import { downloadStore } from '../src/downloads/store';
import { isJapanese } from '../src/japanese/text';
import { detectSongLanguage, type SongLanguage } from '../src/lyrics/language';
import { withSentences } from '../src/lyrics/sentences';
import { getLineText, libraryStore } from '../src/store/libraryStore';
import { settingsStore } from '../src/store/settingsStore';
import type { Line, LyricsStatus } from '../src/types/domain';
import { songs } from './fixtures';

const lyricsOf = (id: string, lines: Line[]) =>
  withSentences({
    songId: id,
    lines,
    timeline: lines.map((line, index) => ({ lineId: line.id, startMs: index * 1000, endMs: (index + 1) * 1000 })),
  });
const line = (id: string, ...texts: string[]): Line => ({ id, segments: texts.map((text) => ({ text })) });

// Cases cover the edges of isJapanese and getLineText: segments that only join into Japanese, repeat marks and long
// vowel marks alone, unused lines outside the timeline, empty lyrics and each lyrics status.
const cases: { name: string; status: LyricsStatus; lines: Line[]; timeline?: number }[] = [
  { name: 'kana', status: 'synced', lines: [line('a', 'こんにちは')] },
  { name: 'kanji after English', status: 'synced', lines: [line('a', 'Intro'), line('b', '日本')] },
  { name: 'katakana', status: 'synced', lines: [line('a', 'コーヒー')] },
  { name: 'English only', status: 'synced', lines: [line('a', 'Hello'), line('b', 'World')] },
  { name: 'repeat marks alone', status: 'synced', lines: [line('a', '々'), line('b', 'ーー'), line('c', '〆')] },
  { name: 'segments joining to Japanese', status: 'synced', lines: [line('a', 'He', 'llo'), line('b', '日', '本')] },
  { name: 'punctuation only', status: 'synced', lines: [line('a', '...'), line('b', '！？')] },
  { name: 'line outside the timeline', status: 'synced', lines: [line('a', 'Hello'), line('b', '歌')], timeline: 1 },
  { name: 'no lines', status: 'synced', lines: [] },
  { name: 'unchecked', status: 'unchecked', lines: [line('a', '歌')] },
  { name: 'no lyrics', status: 'none', lines: [line('a', '歌')] },
  { name: 'error', status: 'error', lines: [line('a', '歌')] },
];

/** The scan-everything rule `hasJapaneseLyrics` replaced. */
const reference = (id: string) => {
  const state = libraryStore.getState();
  return (
    state.bySong[id]?.lyricsStatus === 'synced' &&
    !!state.lyrics[id]?.lines.some((item) => isJapanese(getLineText(item)))
  );
};

const setCases = () =>
  libraryStore.getState().setLibrary({
    songs: cases.map((item, index) => ({ ...songs[0]!, id: `s${index}`, lyricsStatus: item.status })),
    albums: [],
    artists: [],
    lyrics: Object.fromEntries(
      cases.map((item, index) => [
        `s${index}`,
        withSentences({
          songId: `s${index}`,
          lines: item.lines,
          timeline: item.lines
            .slice(0, item.timeline ?? item.lines.length)
            .map((entry, i) => ({ lineId: entry.id, startMs: i * 1000, endMs: (i + 1) * 1000 })),
        }),
      ]),
    ),
  });

beforeEach(() => {
  settingsStore.setState(settingsStore.getInitialState(), true);
  downloadStore.setState(downloadStore.getInitialState(), true);
  setCases();
});

test('hasJapaneseLyrics matches a full scan of the lines on every edge case', () => {
  cases.forEach((item, index) => {
    const id = `s${index}`;
    assert.equal(hasJapaneseLyrics(id), reference(id), item.name);
  });
  assert.deepEqual(
    cases.flatMap((item, index) => (hasJapaneseLyrics(`s${index}`) ? [item.name] : [])),
    ['kana', 'kanji after English', 'katakana', 'segments joining to Japanese', 'line outside the timeline'],
  );
  assert.equal(hasJapaneseLyrics('missing'), false);
});

test('hasJapaneseLyrics follows lyrics results and survives translations', () => {
  const index = cases.findIndex((item) => item.name === 'English only'),
    id = `s${index}`;
  assert.equal(hasJapaneseLyrics(id), false);
  libraryStore.getState().setLyricsResult(id, 'synced', lyricsOf(id, [line('a', 'Hello'), line('b', '歌')]));
  assert.equal(hasJapaneseLyrics(id), true);
  // Readings and translations replace segments with the same text, so the flag cannot change.
  libraryStore
    .getState()
    .applyTranslationsToSong(id, { 歌: { translation: 'song', segments: [{ text: '歌', reading: 'うた' }] } });
  assert.equal(libraryStore.getState().lyrics[id]!.lines[1]!.translation, 'song');
  assert.equal(hasJapaneseLyrics(id), true);
  libraryStore.getState().setLyricsResult(id, 'synced', lyricsOf(id, [line('a', 'Hello')]));
  assert.equal(hasJapaneseLyrics(id), false);
  libraryStore.getState().setLyricsResult(id, 'none');
  assert.equal(hasJapaneseLyrics(id), false);
});

test('the Japanese language keeps the same songs as a full scan', () => {
  settingsStore.setState({ hideSongsWithoutSyncedLyrics: true, libraryLanguage: 'ja' });
  const visible = getVisibleSongs(libraryStore.getState().songs, getLibraryFilters()).map((song) => song.id);
  const state = libraryStore.getState();
  assert.deepEqual(
    visible,
    cases.flatMap((_, index) => {
      const id = `s${index}`;
      const text = state.lyrics[id]!.lines.map(getLineText).join('\n');
      return state.bySong[id]?.lyricsStatus === 'synced' && detectSongLanguage(text) === 'ja' ? [id] : [];
    }),
  );
});

test('each hide setting changes the visible songs on its own', () => {
  const visible = (hideSongsWithoutSyncedLyrics: boolean, libraryLanguage: SongLanguage | null) => {
    settingsStore.setState({ hideSongsWithoutSyncedLyrics, libraryLanguage });
    return getVisibleSongs(libraryStore.getState().songs, getLibraryFilters()).map(
      (song) => cases[Number(song.id.slice(1))]!.name,
    );
  };
  // Kanji without kana reads as Chinese, so only kana counts as Japanese here.
  const japanese = ['kana', 'katakana'];
  const chinese = [
    'kanji after English',
    'repeat marks alone',
    'segments joining to Japanese',
    'line outside the timeline',
  ];
  const otherSynced = [...chinese, 'English only', 'punctuation only', 'no lines'];
  const unsynced = ['unchecked', 'no lyrics', 'error'];
  const order = cases.map((item) => item.name);
  const sorted = (names: string[]) => names.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  assert.deepEqual(visible(true, 'ja'), sorted([...japanese]));
  assert.deepEqual(visible(true, 'zh'), sorted([...chinese]));
  assert.deepEqual(visible(true, 'en'), ['English only']);
  // Turning off the synced setting alone brings back songs without synced lyrics; their language is unknown.
  assert.deepEqual(visible(false, 'ja'), sorted([...japanese, ...unsynced]));
  // Every language brings back synced songs in other languages.
  assert.deepEqual(visible(true, null), sorted([...japanese, ...otherSynced]));
  assert.deepEqual(visible(false, null), order);
});

test('translation updates leave the songs the visibility consumers subscribe to untouched', () => {
  const before = libraryStore.getState(),
    id = 's0';
  libraryStore
    .getState()
    .applyTranslationsToSong(id, { こんにちは: { translation: 'hello', segments: [{ text: 'こんにちは' }] } });
  const after = libraryStore.getState();
  assert.notEqual(after.lyrics, before.lyrics);
  assert.equal(after.songs, before.songs);
  assert.equal(after.bySong, before.bySong);
  // A scan result is what can change visibility, and it replaces the songs.
  libraryStore.getState().setLyricsResult(id, 'none');
  assert.notEqual(libraryStore.getState().songs, before.songs);
});

test("an artist's hidden count covers the songs on the artist's own albums, whoever each track credits", () => {
  const unsynced = { ...songs[0]!, lyricsStatus: 'none' as const };
  const page = artistPage(
    'ar1',
    { hideUnsynced: true, language: null },
    {
      songs: [
        // A compilation by ar1 whose tracks credit other artists: listed on ar1's page, so counted there.
        { ...unsynced, id: 'guest', artistId: 'ar2', albumId: 'compilation' },
        { ...unsynced, id: 'guest2', artistId: 'ar3', albumId: 'compilation' },
        { ...songs[0]!, id: 'own', artistId: 'ar1', albumId: 'compilation', lyricsStatus: 'synced' },
        // ar1 guesting on ar2's album: listed on ar2's page, so not counted on ar1's.
        { ...unsynced, id: 'feature', artistId: 'ar1', albumId: 'elsewhere' },
      ],
      albums: [
        { id: 'compilation', title: 'Compilation', artist: '', artistId: 'ar1', songCount: 3 },
        { id: 'elsewhere', title: 'Elsewhere', artist: '', artistId: 'ar2', songCount: 1 },
      ],
    },
  );
  assert.deepEqual(
    page.albums.map((album) => album.id),
    ['compilation'],
  );
  assert.equal(page.albumCounts.get('compilation'), 1);
  assert.equal(page.hiddenCount, 2);
});

test('offline, a playlist hidden by a download that lost its synced lyrics counts as hidden', () => {
  const done = { status: 'done' as const, createdAt: 1, updatedAt: 1 };
  // s0 is downloaded, s1 isn't; a later lyrics rescan finds no synced lyrics for s0.
  downloadStore.setState({ entries: { s0: done } });
  libraryStore.getState().setLyricsResult('s0', 'none');
  const filters: LibraryFilters = { hideUnsynced: true, language: 'ja', downloadedOnly: true };
  const playlist = libraryStore.getState().songs.filter((song) => song.id === 's0' || song.id === 's1');
  assert.equal(getVisibleSongs(playlist, filters).length, 0, 'the playlist drops out of the list');
  assert.equal(isPlaylistHidden(playlist, filters), true, 'so the Show row counts it');
  // Showing lyric-hidden songs brings it back, so the row has something to offer.
  assert.equal(getVisibleSongs(playlist, { ...filters, hideUnsynced: false, language: null }).length, 1);
  // A playlist with no downloads is hidden by offline mode, not by lyrics, so it doesn't count.
  const notDownloaded = libraryStore.getState().songs.filter((song) => song.id === 's1');
  assert.equal(isPlaylistHidden(notDownloaded, filters), false);
  assert.equal(isPlaylistHidden([], filters), false);
});
