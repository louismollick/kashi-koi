import { type ReactNode, useState } from 'react';
import { type BrowseSort, type HomeShelf, useHomeShelves } from '@kashi-koi/core/data/libraryBrowse';
import type { Mix } from '@kashi-koi/core/data/mixes';
import { appStore } from '@kashi-koi/core/store/appStore';
import { getAlbum, getSong } from '@kashi-koi/core/store/libraryStore';
import type { Song } from '@kashi-koi/core/types/domain';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { colors } from '@/constants/theme';
import { songMenu } from '@/routes';
import { Blank, Reveal } from './Blank';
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

/** Tiles in rows of two; a lone last tile keeps its half width. */
function Grid<T>({ items, id, tile }: { items: T[]; id: (item: T) => string | number; tile: (item: T) => ReactNode }) {
  const rows = Array.from({ length: Math.ceil(items.length / 2) }, (_, row) => items.slice(row * 2, row * 2 + 2));
  return (
    <View style={{ gap: 6 }}>
      {rows.map((pair) => (
        <View key={id(pair[0]!)} style={{ flexDirection: 'row', gap: 10 }}>
          {pair.map(tile)}
          {pair.length === 1 && <View style={{ flex: 1 }} />}
        </View>
      ))}
    </View>
  );
}

/**
 * One titled shelf. While its songs load it holds its place with blank tiles, and with the spinner instead of
 * "More ▶" if it is the first one waiting.
 */
function Tiles<T extends { id: string }>({
  title,
  shelf,
  busy,
  more,
  tile,
}: {
  title: string;
  shelf: HomeShelf<T>;
  busy: boolean;
  more: ReactNode;
  tile: (item: T) => ReactNode;
}) {
  // Only tiles that replace blank ones fade in, not a Home opened with its shelves ready.
  const [waited] = useState(shelf.waiting);
  if (!(shelf.waiting ? shelf.slots : shelf.items.length)) return null;
  const tiles = <Grid items={shelf.items} id={(item) => item.id} tile={tile} />;
  return (
    <>
      <Shelf title={title} more={shelf.waiting ? busy && <PixelSpinner accessibilityLabel="Loading" /> : more} />
      {shelf.waiting ? (
        <Grid
          items={[...Array(shelf.slots).keys()]}
          id={(index) => index}
          tile={(index) => <Blank key={index} index={index} cover={46} />}
        />
      ) : waited ? (
        <Reveal>{tiles}</Reveal>
      ) : (
        tiles
      )}
    </>
  );
}

/**
 * Home's shelves, each a two-column grid: the four newest songs, the mood and genre mixes, then the four most played
 * songs that aren't perfect yet. Those counts keep all three on one phone screen.
 */
export function HomeShelves() {
  const { recentlyAdded, mixes, playedNotPerfect } = useHomeShelves({ added: 4, played: 4 });
  const recentIds = recentlyAdded.items.map((song) => song.id),
    playedIds = playedNotPerfect.items.map((song) => song.id);
  const first = [recentlyAdded, mixes, playedNotPerfect].find((shelf) => shelf.waiting && shelf.slots);
  return (
    <View>
      <Tiles
        title="Recently added"
        shelf={recentlyAdded}
        busy={first === recentlyAdded}
        more={<More sort="added" />}
        tile={(song) => <QuickTile key={song.id} song={song} queue={recentIds} />}
      />
      <Tiles
        title="Mixes"
        shelf={mixes}
        busy={first === mixes}
        more={<More kind="playlists" sort="recents" />}
        tile={(mix) => <MixTile key={mix.id} mix={mix} />}
      />
      <Tiles
        title="Played a lot, not perfect"
        shelf={playedNotPerfect}
        busy={first === playedNotPerfect}
        more={<More sort="played" />}
        tile={(song) => <QuickTile key={song.id} song={song} queue={playedIds} />}
      />
    </View>
  );
}
