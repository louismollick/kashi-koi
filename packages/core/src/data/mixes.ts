import type { Song } from '../types/domain';

/**
 * A Home mix: every visible song with one mood label, or with one of the biggest genres. `coverSongId` is the song
 * whose cover the tile shows.
 */
export type Mix = { id: string; title: string; songIds: string[]; coverSongId: string };

/** Known moods in display order; labels the tagger adds later follow, A to Z. */
const moodOrder = ['energetic', 'chill', 'happy', 'sad', 'aggressive', 'danceable'];
/** A mood or genre needs this many visible songs to get a mix; low enough that a few dozen downloads still make mixes offline. */
const MIN_SONGS = 5;
/** How many of the biggest genres get a mix. */
const GENRE_MIXES = 4;

// Sentence case: "j-rock" reads "J-rock", "math rock" reads "Math rock", and "J-Rock" stays as tagged.
const capitalize = (label: string) => label.charAt(0).toUpperCase() + label.slice(1);
const moodRank = (mood: string) => (moodOrder.includes(mood) ? moodOrder.indexOf(mood) : moodOrder.length);

/** Song ids per label, in library order, keeping labels with at least `MIN_SONGS` songs. */
function groupBy(songs: Song[], labels: (song: Song) => string[] | undefined) {
  const groups = new Map<string, string[]>();
  for (const song of songs)
    for (const label of labels(song) ?? []) {
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label)!.push(song.id);
    }
  return [...groups].filter(([, ids]) => ids.length >= MIN_SONGS);
}

/**
 * Home's mixes from the visible songs: one per mood label with enough songs, then the biggest genres. Songs keep
 * their library order; playing a mix shuffles them.
 */
export function buildMixes(songs: Song[]): Mix[] {
  const moods = groupBy(songs, (song) => song.moods)
    .sort(([a], [b]) => moodRank(a) - moodRank(b) || a.localeCompare(b))
    .map(([mood, songIds]) => ({ id: `mood:${mood}`, title: capitalize(mood), songIds }));
  const genres = groupBy(songs, (song) => song.genres)
    .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b))
    .slice(0, GENRE_MIXES)
    .map(([genre, songIds]) => ({ id: `genre:${genre}`, title: capitalize(genre), songIds }));
  // Each tile shows the first album no earlier tile shows, so neighbouring tiles don't repeat one cover.
  const albums = new Map(songs.map((song) => [song.id, song.albumId]));
  const used = new Set<string>();
  return [...moods, ...genres].map((mix) => {
    const coverSongId = mix.songIds.find((id) => !used.has(albums.get(id)!)) ?? mix.songIds[0]!;
    used.add(albums.get(coverSongId)!);
    return { ...mix, coverSongId };
  });
}
