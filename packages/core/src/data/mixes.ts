import type { Song } from '../types/domain';
import { genreFamilies } from './genreFamilies';
import { newestFirst } from './libraryVisibility';

/**
 * A Home mix: every visible song with one mood, or in one genre family. `coverSongId` is the song whose cover the
 * tile shows.
 */
export type Mix = { id: string; title: string; songIds: string[]; coverSongId: string };

/** The moods Liked Music Syncer tags from the audio, in display order. Other MOOD tags make no mix. */
const moods = ['energetic', 'chill'];
/** A mood or family needs this many visible songs to get a mix; low enough that a few dozen downloads still make mixes offline. */
const MIN_SONGS = 5;
/** Home shows at most this many mixes: the moods, then the biggest genre families. */
export const MAX_MIXES = 6;

/** Song ids per label, in the order given, keeping labels with at least `MIN_SONGS` songs. */
function groupBy(songs: Song[], labels: (song: Song) => string[]) {
  const groups = new Map<string, string[]>();
  for (const song of songs)
    for (const label of labels(song)) {
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label)!.push(song.id);
    }
  return [...groups].filter(([, ids]) => ids.length >= MIN_SONGS);
}

/**
 * Mixes from the visible songs: Energetic and Chill when they have enough songs, then the biggest genre families up to
 * `limit` mixes (Home's six by default; a mix page looks its mix up in all of them). Each lists its songs newest first.
 */
export function buildMixes(visible: Song[], limit = MAX_MIXES): Mix[] {
  const songs = [...visible].sort(newestFirst);
  const moodMixes = groupBy(songs, (song) => song.moods?.filter((mood) => moods.includes(mood)) ?? [])
    .sort(([a], [b]) => moods.indexOf(a) - moods.indexOf(b))
    .map(([mood, songIds]) => ({ id: `mood:${mood}`, title: mood.charAt(0).toUpperCase() + mood.slice(1), songIds }));
  const familyMixes = groupBy(songs, (song) => genreFamilies(song.genres))
    .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b))
    .slice(0, limit - moodMixes.length)
    .map(([family, songIds]) => ({ id: `genre:${family}`, title: family, songIds }));
  // Each tile shows its oldest song's album that no earlier tile shows, so neighbouring tiles don't repeat one cover
  // and newly added songs don't change it.
  const albums = new Map(songs.map((song) => [song.id, song.albumId]));
  const used = new Set<string>();
  return [...moodMixes, ...familyMixes].map((mix) => {
    const coverSongId = mix.songIds.findLast((id) => !used.has(albums.get(id)!)) ?? mix.songIds.at(-1)!;
    used.add(albums.get(coverSongId)!);
    return { ...mix, coverSongId };
  });
}
