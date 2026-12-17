import { useHomeShelves } from '@kashi-koi/core/data/libraryBrowse';
import type { Mix } from '@kashi-koi/core/data/mixes';
import { appStore } from '@kashi-koi/core/store/appStore';
import { getAlbum, getSong, libraryStore } from '@kashi-koi/core/store/libraryStore';
import type { Song } from '@kashi-koi/core/types/domain';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { colors } from '@/constants/theme';
import { songMenu } from '@/routes';
import { Cover } from './Cover';
import { Percent, useSongFog } from './Fog';
import { PixelSpinner } from './PixelSpinner';
import { SongRow } from './SongRow';
import { Label, Shelf, styles } from './ui';

/** "More ▶": opens the Library sorted the way the shelf is. U+FE0E keeps iOS from drawing the arrow as an emoji. */
function More({ sort }: { sort: 'added' | 'played' }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="More"
      hitSlop={10}
      onPress={() => router.navigate({ pathname: '/library', params: { kind: 'songs', sort, at: String(Date.now()) } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      <Label pixel style={{ fontSize: 18, color: colors.dim }}>
        More {'\u25B6\uFE0E'}
      </Label>
    </Pressable>
  );
}

/** One Recently added song: a 46-point cover, title and artist, and its percentage once the quiz has cleared some. */
function QuickTile({ song, queue }: { song: Song; queue: string[] }) {
  const router = useRouter();
  const { percent } = useSongFog(song.id);
  const perfect = appStore((state) => !!state.perfectRuns[song.id]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Play ${song.title}`}
      onPress={() => {
        router.push('/player');
        appStore.getState().startSong(song.id, queue);
      }}
      onLongPress={() => router.push(songMenu(song.id))}
      style={({ pressed }) => [styles.row, { flex: 1, minWidth: 0, height: 46, gap: 8, opacity: pressed ? 0.7 : 1 }]}
    >
      <Cover song={getAlbum(song.albumId) ?? song} size={46} koi={perfect} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Label numberOfLines={1} style={{ fontSize: 14, lineHeight: 18 }}>
          {song.title}
        </Label>
        <Label numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: colors.dim }}>
          {song.artist}
        </Label>
      </View>
      {percent > 0 && <Percent percent={percent} size={16} />}
    </Pressable>
  );
}

/** One mix: a cover from one of its songs, its title and song count. Plays every song in it, shuffled. */
function MixTile({ mix }: { mix: Mix }) {
  const router = useRouter();
  const first = getSong(mix.coverSongId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Play ${mix.title} mix`}
      onPress={() => {
        router.push('/player');
        appStore.getState().startShuffled(mix.songIds);
      }}
      style={({ pressed }) => [styles.row, { flex: 1, minWidth: 0, height: 46, gap: 8, opacity: pressed ? 0.7 : 1 }]}
    >
      {first && <Cover song={getAlbum(first.albumId) ?? first} size={46} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Label numberOfLines={1} style={{ fontSize: 14, lineHeight: 18 }}>
          {mix.title}
        </Label>
        <Label numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: colors.dim }}>
          {mix.songIds.length.toLocaleString()} songs
        </Label>
      </View>
    </Pressable>
  );
}

/** Rows of two for the shelves' two-column grids; a lone last item keeps its half width. */
function inPairs<T>(items: T[]) {
  return Array.from({ length: Math.ceil(items.length / 2) }, (_, row) => items.slice(row * 2, row * 2 + 2));
}

/**
 * Home's shelves: Recently added as a two-column grid of six quick tiles, the mood and genre mixes in the same grid, then the five most played songs that aren't
 * perfect yet. While the first sync or lyrics scan leaves both empty, the progress line stands in for them.
 */
export function HomeShelves() {
  const { recentlyAdded, mixes, playedNotPerfect } = useHomeShelves({ added: 6, played: 5 });
  const progress = libraryStore((state) => state.progress);
  const recentIds = recentlyAdded.map((song) => song.id),
    playedIds = playedNotPerfect.map((song) => song.id);
  return (
    <View style={{ paddingHorizontal: 14, paddingBottom: 16 }}>
      {/* Only in place of the shelves: above them, the routine sync at launch would push them down, then back. */}
      {progress && !recentlyAdded.length && !playedNotPerfect.length && (
        <View style={[styles.row, { gap: 8, paddingTop: 10 }]}>
          <PixelSpinner />
          <Label style={{ fontSize: 14, color: colors.dim }}>
            {progress.kind === 'sync' ? 'Syncing library' : 'Checking lyrics'}… {progress.completed.toLocaleString()} /{' '}
            {progress.total.toLocaleString()}
          </Label>
        </View>
      )}
      {recentlyAdded.length > 0 && (
        <>
          <Shelf title="Recently added" more={<More sort="added" />} />
          <View style={{ gap: 6 }}>
            {inPairs(recentlyAdded).map((pair) => (
              <View key={pair[0]!.id} style={{ flexDirection: 'row', gap: 10 }}>
                {pair.map((song) => (
                  <QuickTile key={song.id} song={song} queue={recentIds} />
                ))}
                {pair.length === 1 && <View style={{ flex: 1 }} />}
              </View>
            ))}
          </View>
        </>
      )}
      {mixes.length > 0 && (
        <>
          <Shelf title="Mixes" />
          <View style={{ gap: 6 }}>
            {inPairs(mixes).map((pair) => (
              <View key={pair[0]!.id} style={{ flexDirection: 'row', gap: 10 }}>
                {pair.map((mix) => (
                  <MixTile key={mix.id} mix={mix} />
                ))}
                {pair.length === 1 && <View style={{ flex: 1 }} />}
              </View>
            ))}
          </View>
        </>
      )}
      {playedNotPerfect.length > 0 && (
        <>
          <Shelf title="Played a lot, not perfect" more={<More sort="played" />} />
          {playedNotPerfect.map((song, index) => (
            <SongRow key={song.id} song={song} queue={playedIds} queueIndex={index} />
          ))}
        </>
      )}
    </View>
  );
}
