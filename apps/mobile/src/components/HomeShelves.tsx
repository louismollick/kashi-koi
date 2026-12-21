import type { ReactNode } from 'react';
import { type BrowseSort, useHomeShelves } from '@kashi-koi/core/data/libraryBrowse';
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
import { Label, Shelf, styles } from './ui';

/**
 * "More ▶": opens the Library list a shelf comes from (songs, or playlists for the mixes), sorted the way the shelf
 * is. U+FE0E keeps iOS from drawing the arrow as an emoji.
 */
function More({ kind = 'songs', sort }: { kind?: 'songs' | 'playlists'; sort: BrowseSort }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="More"
      hitSlop={10}
      onPress={() => router.navigate({ pathname: '/library', params: { kind, sort, at: String(Date.now()) } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      <Label pixel style={{ fontSize: 18, color: colors.dim }}>
        More {'\u25B6\uFE0E'}
      </Label>
    </Pressable>
  );
}

/** One shelf song: a 46-point cover, title and artist, and its percentage once the quiz has cleared some. */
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

/** One mix: a cover from one of its songs, its title and song count. Opens the mix's page. */
function MixTile({ mix }: { mix: Mix }) {
  const router = useRouter();
  const first = getSong(mix.coverSongId);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${mix.title} mix`}
      onPress={() => router.push({ pathname: '/mix/[id]', params: { id: mix.id } })}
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

/** A shelf's tiles in rows of two; a lone last tile keeps its half width. */
function Grid<T extends { id: string }>({ items, tile }: { items: T[]; tile: (item: T) => ReactNode }) {
  const rows = Array.from({ length: Math.ceil(items.length / 2) }, (_, row) => items.slice(row * 2, row * 2 + 2));
  return (
    <View style={{ gap: 6 }}>
      {rows.map((pair) => (
        <View key={pair[0]!.id} style={{ flexDirection: 'row', gap: 10 }}>
          {pair.map(tile)}
          {pair.length === 1 && <View style={{ flex: 1 }} />}
        </View>
      ))}
    </View>
  );
}

/**
 * Home's shelves, each a two-column grid: the four newest songs, the mood and genre mixes, then the four most played
 * songs that aren't perfect yet. Those counts keep all three on one phone screen. While the first sync or lyrics
 * scan leaves the song shelves empty, the progress line stands in for them.
 */
export function HomeShelves() {
  const { recentlyAdded, mixes, playedNotPerfect } = useHomeShelves({ added: 4, played: 4 });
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
          <Grid items={recentlyAdded} tile={(song) => <QuickTile key={song.id} song={song} queue={recentIds} />} />
        </>
      )}
      {mixes.length > 0 && (
        <>
          <Shelf title="Mixes" more={<More kind="playlists" sort="recents" />} />
          <Grid items={mixes} tile={(mix) => <MixTile key={mix.id} mix={mix} />} />
        </>
      )}
      {playedNotPerfect.length > 0 && (
        <>
          <Shelf title="Played a lot, not perfect" more={<More sort="played" />} />
          <Grid items={playedNotPerfect} tile={(song) => <QuickTile key={song.id} song={song} queue={playedIds} />} />
        </>
      )}
    </View>
  );
}
