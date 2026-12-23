import { testQuiz } from './fixtures';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { scan, scanLyrics, setOfflineMode, syncLibrary, cancelSync } from '../src/navidrome/sync';
import { sessionStore } from '../src/navidrome/session';
import { appStore } from '../src/store/appStore';
import { settingsStore } from '../src/store/settingsStore';
import { libraryStore, type Library } from '../src/store/libraryStore';
import { songs, albums, artists, songLyrics } from './fixtures';
import type { Session } from '../src/navidrome/subsonic';

const session: Session = { url: 'https://music.test', username: 'user', token: 'token', salt: 'salt' };
beforeEach(() => {
  libraryStore.getState().setLibrary({ songs: [songs[0]!], albums, artists, lyrics: songLyrics });
  libraryStore.setState({ error: null, progress: null });
  appStore.setState(appStore.getInitialState(), true);
  settingsStore.setState(settingsStore.getInitialState(), true);
});

test('failed rescans preserve synced lyrics and review entries but count errors', async () => {
  const original = globalThis.fetch,
    song = songs[0]!,
    cached = songLyrics[song.id]!;
  const mark = { id: 'mark', songId: song.id, sentenceId: cached.lines[0]!.id, kind: 'new' as const };
  appStore.setState({ reviewList: [mark] });
  try {
    for (const response of ['request', 'parse']) {
      globalThis.fetch = async () => {
        if (response === 'request') throw new Error('offline');
        return Response.json({
          'subsonic-response': {
            status: 'ok',
            lyricsList: { structuredLyrics: [{ synced: true, line: [{ value: 'bad' }] }] },
          },
        });
      };
      await scan(
        session,
        true,
        () => true,
        async () => assert.fail('good cached lyrics must not be overwritten'),
      );
      assert.equal(libraryStore.getState().bySong[song.id]!.lyricsStatus, 'synced');
      assert.equal(libraryStore.getState().lyrics[song.id], cached);
      assert.deepEqual(appStore.getState().reviewList, [mark]);
      assert.match(libraryStore.getState().error!, /1 songs could not be checked/);
    }
  } finally {
    globalThis.fetch = original;
  }
});

test('songs without good cached lyrics record retryable errors', async () => {
  const original = globalThis.fetch,
    song = { ...songs[0]!, lyricsStatus: 'unchecked' as const };
  libraryStore.getState().setLibrary({ songs: [song], albums, artists, lyrics: {} });
  try {
    globalThis.fetch = async () => {
      throw new Error('offline');
    };
    const saved: string[] = [];
    await scan(
      session,
      true,
      () => true,
      async (results) => {
        saved.push(...results.map(({ songId, status }) => `${songId}:${status}`));
      },
    );
    assert.deepEqual(saved, [`${song.id}:error`]);
    assert.equal(libraryStore.getState().bySong[song.id]!.lyricsStatus, 'error');
    assert.equal(settingsStore.getState().lastScanAt, null, 'a scan where every check failed did not happen');
  } finally {
    globalThis.fetch = original;
  }
});

test('successful refresh prunes removed review lines, preserves retimed lines, and none clears lyrics', async () => {
  const original = globalThis.fetch,
    song = songs[0]!,
    cached = songLyrics[song.id]!;
  const retained = cached.lines[0]!,
    removed = cached.lines[1]!;
  appStore.setState({
    reviewList: [
      { id: 'keep', songId: song.id, sentenceId: retained.id, kind: 'new' },
      { id: 'remove', songId: song.id, sentenceId: removed.id, kind: 'due', misses: 1 },
      { id: 'other', songId: 'other', sentenceId: 'other:line', kind: 'later', step: 0, dueAt: Date.now() + 86400000 },
    ],
  });
  try {
    globalThis.fetch = async () =>
      Response.json({
        'subsonic-response': {
          status: 'ok',
          lyricsList: {
            structuredLyrics: [
              {
                synced: true,
                line: [{ start: 3000, value: retained.segments.map((segment) => segment.text).join('') }],
              },
            ],
          },
        },
      });
    await scan(
      session,
      true,
      () => true,
      async () => {},
    );
    assert.deepEqual(
      appStore.getState().reviewList.map((item) => item.id),
      ['keep', 'other'],
    );
    assert.equal(libraryStore.getState().lyrics[song.id]!.timeline[0]!.startMs, 3000);
    globalThis.fetch = async () =>
      Response.json({
        'subsonic-response': {
          status: 'ok',
          lyricsList: { structuredLyrics: [{ synced: false, line: [{ value: 'plain text' }] }] },
        },
      });
    await scan(
      session,
      true,
      () => true,
      async () => {},
    );
    assert.deepEqual(
      appStore.getState().reviewList.map((item) => item.id),
      ['other'],
    );
    assert.equal(libraryStore.getState().bySong[song.id]!.lyricsStatus, 'none');
    assert.equal(libraryStore.getState().lyrics[song.id], undefined);
  } finally {
    globalThis.fetch = original;
  }
});

test('a failed batch save stops new work, waits for the workers and publishes nothing', async () => {
  const original = globalThis.fetch,
    targets = Array.from({ length: 40 }, (_, index) => ({
      ...songs[0]!,
      id: String(index),
      lyricsStatus: 'unchecked' as const,
    }));
  libraryStore.getState().setLibrary({ songs: targets, albums, artists, lyrics: {} });
  let release!: () => void,
    requests = 0,
    settled = false;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const failure = new Error('SQLite write failed'),
    saved: number[] = [];
  try {
    // The first four answer at once; every worker then waits, so the 500ms flush sees four results and fails.
    globalThis.fetch = async () => {
      if (requests++ >= 4) await gate;
      return Response.json({ 'subsonic-response': { status: 'ok', lyricsList: {} } });
    };
    const result = scan(
      session,
      true,
      () => true,
      async (results) => {
        saved.push(results.length);
        throw failure;
      },
    ).then(
      () => {
        settled = true;
      },
      (error) => {
        settled = true;
        return error as unknown;
      },
    );
    while (!saved.length) await new Promise((resolve) => setTimeout(resolve, 50));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(settled, false);
    release();
    assert.equal(await result, failure);
    assert.deepEqual(saved, [4]);
    assert.equal(requests, 20, 'no worker takes another song after the failure');
    assert.ok(libraryStore.getState().songs.every((song) => song.lyricsStatus === 'unchecked'));
    assert.equal(settingsStore.getState().lastScanAt, null);
  } finally {
    release();
    globalThis.fetch = original;
  }
});

test('scan results are saved in one batch and never overwrite synced lyrics with errors', async () => {
  const original = globalThis.fetch,
    synced = songs[0]!,
    others = [1, 2, 3].map((id) => ({ ...songs[0]!, id: `other${id}`, lyricsStatus: 'unchecked' as const }));
  libraryStore
    .getState()
    .setLibrary({ songs: [synced, ...others], albums, artists, lyrics: { [synced.id]: songLyrics[synced.id]! } });
  const batches: string[][] = [];
  try {
    globalThis.fetch = async () => {
      throw new Error('offline');
    };
    await scan(
      session,
      true,
      () => true,
      async (results) => {
        batches.push(results.map(({ songId, status }) => `${songId}:${status}`));
      },
    );
    assert.equal(batches.length, 1);
    assert.deepEqual(batches[0]!.sort(), ['other1:error', 'other2:error', 'other3:error']);
    assert.equal(libraryStore.getState().bySong[synced.id]!.lyricsStatus, 'synced');
    assert.equal(libraryStore.getState().lyrics[synced.id], songLyrics[synced.id]);
    assert.ok(others.every((song) => libraryStore.getState().bySong[song.id]!.lyricsStatus === 'error'));
  } finally {
    globalThis.fetch = original;
  }
});

test('logging out during a saved result prevents publishing or pruning', async () => {
  const original = globalThis.fetch,
    song = songs[0]!,
    cached = songLyrics[song.id]!;
  let valid = true;
  appStore.setState({ reviewList: [{ id: 'mark', songId: song.id, sentenceId: cached.lines[0]!.id, kind: 'new' }] });
  try {
    globalThis.fetch = async () => Response.json({ 'subsonic-response': { status: 'ok', lyricsList: {} } });
    await scan(
      session,
      true,
      () => valid,
      async () => {
        valid = false;
        sessionStore.setState({ session: null });
      },
    );
    assert.equal(libraryStore.getState().lyrics[song.id], cached);
    assert.equal(appStore.getState().reviewList.length, 1);
    assert.equal(settingsStore.getState().lastScanAt, null);
  } finally {
    globalThis.fetch = original;
  }
});

test('clearing the session refuses new syncs while cancellation waits for active work', async () => {
  const original = globalThis.fetch,
    song = songs[0]!,
    cached = songLyrics[song.id]!;
  let release!: () => void,
    calls = 0,
    cancelled = false;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    sessionStore.setState({ session });
    globalThis.fetch = async () => {
      calls++;
      await gate;
      return Response.json({ 'subsonic-response': { status: 'ok', lyricsList: {} } });
    };
    const active = scanLyrics({ all: true });
    sessionStore.setState({ session: null });
    await syncLibrary();
    await scanLyrics({ all: true });
    const cancellation = cancelSync().then(() => {
      cancelled = true;
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls, 1);
    assert.equal(cancelled, false);
    release();
    await active;
    await cancellation;
    assert.equal(libraryStore.getState().lyrics[song.id], cached);
    assert.equal(settingsStore.getState().lastScanAt, null);
    assert.equal(libraryStore.getState().progress, null);
  } finally {
    release();
    sessionStore.setState({ session: null });
    globalThis.fetch = original;
  }
});

test('sync preserves analyses accepted while SQLite replacement is pending', async () => {
  const original = globalThis.fetch,
    song = songs[0]!;
  let release!: () => void, entered!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const writing = new Promise<void>((resolve) => {
    entered = resolve;
  });
  try {
    sessionStore.setState({ session });
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      if (url.pathname.includes('search3'))
        return Response.json({
          'subsonic-response': {
            status: 'ok',
            searchResult3: { song: [{ ...song }], album: [] },
          },
        });
      return Response.json({ 'subsonic-response': { status: 'ok', artists: { index: [] } } });
    };
    const syncing = syncLibrary(async () => {
      entered();
      await pending;
    });
    await writing;
    const lyrics = libraryStore.getState().lyrics[song.id]!;
    const analysis = {
      schemaVersion: 3 as const,
      fingerprint: lyrics.fingerprint,
      model: 'test',
      createdAt: '2026-10-08T00:00:00Z',
      title: 'Paper boats',
      about: 'A walker follows a paper boat.',
      lines: lyrics.timeline.map((_, index) => `Context ${index}`),
      sentences: lyrics.timeline.map((_, index) => ({
        start: index,
        end: index,
        translation: `Sentence ${index}`,
        quiz: testQuiz(`Sentence ${index}`),
      })),
    };
    libraryStore.getState().setAnalysis(analysis);
    release();
    await syncing;
    assert.equal(libraryStore.getState().analyses[lyrics.fingerprint], analysis);
    assert.equal(libraryStore.getState().lyrics[song.id]!.analysis?.title, analysis.title);
    assert.equal(libraryStore.getState().lyrics[song.id]!.sentences[0]!.translation, 'Sentence 0');
  } finally {
    release();
    sessionStore.setState({ session: null });
    globalThis.fetch = original;
  }
});

test('scans check recently added songs first and publish results together', async () => {
  const original = globalThis.fetch,
    targets = [undefined, 30, 10, 20].map((created, index) => ({
      ...songs[0]!,
      id: String(index),
      created,
      lyricsStatus: 'unchecked' as const,
    }));
  libraryStore.getState().setLibrary({ songs: targets, albums, artists, lyrics: {} });
  const saved: string[] = [];
  let publications = 0;
  const unsubscribe = libraryStore.subscribe((state, previous) => {
    if (state.songs !== previous.songs) publications++;
  });
  try {
    globalThis.fetch = async () => Response.json({ 'subsonic-response': { status: 'ok', lyricsList: {} } });
    await scan(
      session,
      true,
      () => true,
      async (results) => {
        saved.push(...results.map(({ songId }) => songId));
      },
    );
    assert.deepEqual(saved.slice(0, 3), ['1', '3', '2']);
    assert.equal(publications, 1);
    assert.ok(libraryStore.getState().songs.every((song) => song.lyricsStatus === 'none'));
  } finally {
    unsubscribe();
    globalThis.fetch = original;
  }
});

test('a scan checks the songs Home shows first and publishes twice', async () => {
  const original = globalThis.fetch,
    // 300 songs, the oldest of which are the most and the last played.
    targets = Array.from({ length: 300 }, (_, index) => ({
      ...songs[0]!,
      id: String(index),
      created: 1000 - index,
      playCount: index >= 290 ? index : undefined,
      played: index >= 280 && index < 290 ? index : undefined,
      lyricsStatus: 'unchecked' as const,
    }));
  libraryStore.getState().setLibrary({ songs: targets, albums, artists, lyrics: {} });
  const published: string[][] = [];
  const unsubscribe = libraryStore.subscribe((state, previous) => {
    if (state.songs !== previous.songs)
      published.push(state.songs.filter((song) => song.lyricsStatus !== 'unchecked').map((song) => song.id));
  });
  try {
    globalThis.fetch = async () => Response.json({ 'subsonic-response': { status: 'ok', lyricsList: {} } });
    await scan(
      session,
      false,
      () => true,
      async () => {},
    );
    assert.equal(published.length, 2);
    assert.ok(published[0]!.length < 200);
    for (const id of ['0', '59', '280', '290', '299']) assert.ok(published[0]!.includes(id), `song ${id} comes first`);
    assert.equal(published[1]!.length, 300);
  } finally {
    unsubscribe();
    globalThis.fetch = original;
  }
});

test('switching offline after a save still publishes that saved result', async () => {
  const original = globalThis.fetch,
    song = { ...songs[0]!, lyricsStatus: 'unchecked' as const };
  libraryStore.getState().setLibrary({ songs: [song], albums, artists, lyrics: {} });
  sessionStore.setState({ session });
  try {
    globalThis.fetch = async () => Response.json({ 'subsonic-response': { status: 'ok', lyricsList: {} } });
    await scan(
      session,
      true,
      () => !settingsStore.getState().offlineMode,
      async () => {
        settingsStore.setState({ offlineMode: true });
      },
    );
    assert.equal(libraryStore.getState().bySong[song.id]!.lyricsStatus, 'none');
    assert.equal(settingsStore.getState().lastScanAt, null);
  } finally {
    sessionStore.setState({ session: null });
    globalThis.fetch = original;
  }
});

test('leaving Offline mode picks an unfinished first load back up, and only that', async () => {
  const original = globalThis.fetch;
  const paths: string[] = [];
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  try {
    sessionStore.setState({ session });
    globalThis.fetch = async (input) => {
      paths.push(new URL(String(input)).pathname);
      throw new Error('stop here');
    };
    for (const lastScanAt of [Date.now(), null]) {
      settingsStore.setState({ lastScanAt });
      setOfflineMode(true);
      setOfflineMode(false);
      await settle();
      assert.equal(
        paths.some((path) => path.includes('search3')),
        lastScanAt === null,
      );
    }
  } finally {
    sessionStore.setState({ session: null });
    globalThis.fetch = original;
  }
});

test('sync reads when Navidrome added each song', async () => {
  const original = globalThis.fetch,
    { created, ...song } = songs[0]!;
  const ok = (body: object) => Response.json({ 'subsonic-response': { status: 'ok', ...body } });
  try {
    sessionStore.setState({ session });
    globalThis.fetch = async (input) =>
      new URL(String(input)).pathname.includes('search3')
        ? ok({
            searchResult3: {
              song: [
                {
                  ...song,
                  created: '2026-11-02T08:30:00Z',
                  playCount: 7,
                  genres: [{ name: 'J-Rock' }, { name: 'Anime' }],
                  bpm: 172,
                  moods: [' Energetic ', 'happy; Aggressive', 'energetic'],
                },
                { ...song, id: 'undated', genre: 'J-Pop', bpm: 0, moods: [] },
              ],
              album: [],
            },
          })
        : ok({ artists: { index: [] }, lyricsList: {} });
    await syncLibrary(async () => {});
    assert.deepEqual(
      libraryStore.getState().songs.map((song) => song.created),
      [Date.parse('2026-11-02T08:30:00Z'), undefined],
    );
    // Play counts and genres come along: OpenSubsonic's genre list, or the single genre field.
    assert.deepEqual(
      libraryStore.getState().songs.map((song) => [song.playCount, song.genres]),
      [
        [7, ['J-Rock', 'Anime']],
        [undefined, ['J-Pop']],
      ],
    );
    // BPM and moods from the tagger: moods split, trimmed, lowercased and deduped; empty tags stay missing.
    assert.deepEqual(
      libraryStore.getState().songs.map((song) => [song.bpm, song.moods]),
      [
        [172, ['energetic', 'happy', 'aggressive']],
        [undefined, undefined],
      ],
    );
  } finally {
    sessionStore.setState({ session: null });
    globalThis.fetch = original;
  }
});

test('sync saves playlists with their song order, and servers without playlists sync none', async () => {
  const original = globalThis.fetch,
    song = songs[0]!;
  let saved: Library | undefined;
  const ok = (body: object) => Response.json({ 'subsonic-response': { status: 'ok', ...body } });
  try {
    sessionStore.setState({ session });
    globalThis.fetch = async (input) => {
      const path = new URL(String(input)).pathname;
      if (path.includes('search3')) return ok({ searchResult3: { song: [{ ...song }], album: [] } });
      if (path.includes('getPlaylists'))
        return ok({ playlists: { playlist: [{ id: 'mix', name: 'Mix', coverArt: 'pl-mix' }] } });
      if (path.includes('getPlaylist'))
        return ok({ playlist: { entry: [{ id: song.id }, { id: 'gone' }, { id: song.id }] } });
      return ok({ artists: { index: [] }, lyricsList: {} });
    };
    await syncLibrary(async (library) => {
      saved = library;
    });
    const mix = { id: 'mix', name: 'Mix', coverArt: 'pl-mix', songIds: [song.id, 'gone', song.id] };
    assert.deepEqual(saved?.playlists, [mix]);
    assert.deepEqual(libraryStore.getState().playlists, [mix]);
    globalThis.fetch = async (input) =>
      new URL(String(input)).pathname.includes('search3')
        ? ok({ searchResult3: { song: [{ ...song }], album: [] } })
        : ok({ artists: { index: [] }, lyricsList: {} });
    await syncLibrary(async () => {});
    assert.deepEqual(libraryStore.getState().playlists, []);
  } finally {
    sessionStore.setState({ session: null });
    globalThis.fetch = original;
  }
});

test('playlist failures never block the library sync', async () => {
  const original = globalThis.fetch,
    song = songs[0]!;
  const ok = (body: object) => Response.json({ 'subsonic-response': { status: 'ok', ...body } });
  const failed = () =>
    Response.json({ 'subsonic-response': { status: 'failed', error: { code: 70, message: 'Playlist not found' } } });
  const saved = { id: 'kept', name: 'Old name', songIds: [song.id] };
  libraryStore.getState().setLibrary({ songs: [song], albums, artists, lyrics: songLyrics, playlists: [saved] });
  try {
    sessionStore.setState({ session });
    let listFails = false;
    globalThis.fetch = async (input) => {
      const url = new URL(String(input)),
        path = url.pathname;
      if (path.includes('search3')) return ok({ searchResult3: { song: [{ ...song }], album: [] } });
      if (path.includes('getPlaylists'))
        return listFails
          ? failed()
          : ok({
              playlists: {
                playlist: [
                  { id: 'kept', name: 'Renamed' },
                  { id: 'gone', name: 'Deleted meanwhile' },
                ],
              },
            });
      if (path.includes('getPlaylist')) return failed();
      return ok({ artists: { index: [] }, lyricsList: {} });
    };
    await syncLibrary(async () => {});
    assert.equal(libraryStore.getState().error, null);
    assert.ok(settingsStore.getState().lastSyncAt);
    const renamed = { ...saved, name: 'Renamed', coverArt: undefined };
    assert.deepEqual(libraryStore.getState().playlists, [renamed]);
    listFails = true;
    await syncLibrary(async () => {});
    assert.equal(libraryStore.getState().error, null);
    assert.deepEqual(libraryStore.getState().playlists, [renamed]);
  } finally {
    sessionStore.setState({ session: null });
    globalThis.fetch = original;
  }
});
