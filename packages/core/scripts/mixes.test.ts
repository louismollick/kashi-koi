import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMixes } from '../src/data/mixes';
import type { Song } from '../src/types/domain';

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
/** `count` songs tagged with `extra`, ids prefixed by `prefix`. */
const many = (prefix: string, count: number, extra: Partial<Song>) =>
  Array.from({ length: count }, (_, index) => song(`${prefix}${index}`, extra));
const titles = (songs: Song[]) => buildMixes(songs).map((mix) => mix.title);

test('Energetic then Chill, ignoring other mood tags and moods with too few songs', () => {
  const songs = [
    ...many('c', 9, { moods: ['chill'] }),
    ...many('e', 5, { moods: ['energetic'] }),
    ...many('h', 8, { moods: ['happy'] }),
  ];
  // 5 energetic songs are enough for a mix; "happy" is not a mood the syncer writes.
  assert.deepEqual(titles(songs), ['Energetic', 'Chill']);
  assert.deepEqual(titles(many('e', 4, { moods: ['energetic'] })), []);
});

test('Genre tags group into families, narrow families winning over Rock and Pop', () => {
  const songs = [
    ...many('r', 6, { genres: ['J-Rock'] }),
    ...many('h', 6, { genres: ['hard rock'] }),
    ...many('m', 8, { genres: ['j-rock', 'math rock'] }),
    ...many('k', 5, { genres: ['kawaii metal', 'j-pop'] }),
    ...many('j', 5, { genres: ['jazz', 'j-pop'] }),
    ...many('x', 9, { genres: ['experimental'] }),
  ];
  assert.deepEqual(titles(songs), ['Rock', 'Math & prog', 'Jazz & soul', 'Metal']);
  assert.equal(buildMixes(songs)[0]!.songIds.length, 12, 'j-rock and hard rock share one Rock mix');
});

test('Six mixes at most: the moods, then the biggest families', () => {
  const songs = [
    ...many('e', 5, { moods: ['energetic'] }),
    ...many('a', 10, { genres: ['rock'] }),
    ...many('b', 9, { genres: ['metal'] }),
    ...many('c', 8, { genres: ['pop'] }),
    ...many('d', 7, { genres: ['shoegaze'] }),
    ...many('f', 6, { genres: ['jazz'] }),
    ...many('g', 5, { genres: ['emo'] }),
  ];
  assert.deepEqual(titles(songs), ['Energetic', 'Rock', 'Metal', 'Pop', 'Shoegaze & dream', 'Jazz & soul']);
});

test('Tiles show different albums when the mixes allow it', () => {
  const songs = [
    ...many('a', 8, { moods: ['energetic'], genres: ['rock'], albumId: 'shared' }),
    ...many('b', 8, { genres: ['rock'], albumId: 'other' }),
  ];
  const [energetic, rock] = buildMixes(songs);
  assert.equal(energetic!.coverSongId, 'a7');
  assert.equal(rock!.coverSongId, 'b7');
});

test('Mixes list songs newest first, and newly added songs keep the cover', () => {
  const songs = many('a', 6, { genres: ['rock'] }).map((song, index) => ({
    ...song,
    albumId: song.id,
    created: index,
  }));
  const [rock] = buildMixes(songs);
  assert.deepEqual(rock!.songIds, ['a5', 'a4', 'a3', 'a2', 'a1', 'a0']);
  assert.equal(rock!.coverSongId, 'a0');
  const added = song('new', { genres: ['rock'], albumId: 'new', created: 100 });
  assert.equal(buildMixes([...songs, added])[0]!.coverSongId, 'a0');
});

test('A mix page finds mixes past the six on Home', () => {
  const songs = ['rock', 'metal', 'pop', 'shoegaze', 'jazz', 'emo', 'folk'].flatMap((genre, index) =>
    many(genre, 12 - index, { genres: [genre] }),
  );
  assert.equal(buildMixes(songs).length, 6);
  assert.equal(buildMixes(songs, Infinity).length, 7);
});

test('No mixes without tags', () => {
  assert.deepEqual(buildMixes(many('x', 20, {})), []);
});
