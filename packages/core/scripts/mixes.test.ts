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

test('Moods with enough songs come first in the known order, unknown labels after', () => {
  const songs = [
    ...many('n', 8, { moods: ['nostalgic'] }),
    ...many('c', 9, { moods: ['chill'] }),
    ...many('e', 8, { moods: ['energetic', 'happy'] }),
    ...many('s', 4, { moods: ['sad'] }),
    ...many('a', 5, { moods: ['aggressive'] }),
  ];
  // 4 sad songs are too few for a mix; 5 aggressive ones are enough.
  assert.deepEqual(titles(songs), ['Energetic', 'Chill', 'Happy', 'Aggressive', 'Nostalgic']);
  const chill = buildMixes(songs).find((mix) => mix.id === 'mood:chill')!;
  assert.equal(chill.songIds.length, 9);
});

test('The four biggest genres with enough songs follow the moods, sentence-cased', () => {
  const songs = [
    ...many('a', 12, { genres: ['j-rock'] }),
    ...many('b', 10, { genres: ['math rock', 'j-rock'] }),
    ...many('c', 9, { genres: ['Power Metal'] }),
    ...many('d', 8, { genres: ['j-pop'] }),
    ...many('e', 8, { genres: ['anime'] }),
    ...many('f', 3, { genres: ['jazz'] }),
    ...many('m', 8, { moods: ['sad'] }),
  ];
  assert.deepEqual(titles(songs), ['Sad', 'J-rock', 'Math rock', 'Power Metal', 'Anime']);
  assert.equal(buildMixes(songs)[1]!.songIds.length, 22, 'a song counts toward each of its genres');
});

test('Tiles show different albums when the mixes allow it', () => {
  const songs = [
    ...many('a', 8, { moods: ['energetic', 'happy'], albumId: 'shared' }),
    ...many('b', 8, { moods: ['happy'], albumId: 'other' }),
  ];
  const [energetic, happy] = buildMixes(songs);
  assert.equal(energetic!.coverSongId, 'a0');
  assert.equal(happy!.coverSongId, 'b0');
});

test('No mixes without tags', () => {
  assert.deepEqual(buildMixes(many('x', 20, {})), []);
});
