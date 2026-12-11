import type { BrowseItem } from '@kashi-koi/core/data/libraryBrowse';
import { useRouter } from 'expo-router';
import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { colors } from '@/constants/theme';
import { Cover } from './Cover';
import { SongRow, songRowHeight } from './SongRow';
import { Label, styles } from './ui';

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/**
 * One Library row: a song plays (queueing `queue`, the songs as listed); an album, artist or playlist opens its page.
 * In the mixed `All` list (`kinds`) the subtitle starts with what the row is.
 */
export const BrowseRow = memo(function BrowseRow({
  item,
  queue,
  kinds,
}: {
  item: BrowseItem;
  queue: string[];
  kinds: boolean;
}) {
  const router = useRouter();
  if (item.kind === 'song')
    return (
      <SongRow
        song={item.song}
        queue={queue}
        queueIndex={queue.indexOf(item.id)}
        subtitle={kinds ? `Song · ${item.song.artist}` : undefined}
      />
    );
  const [title, detail, cover] =
    item.kind === 'album'
      ? [item.album.title, item.album.artist, item.album]
      : item.kind === 'artist'
        ? [item.artist.name, plural(item.albums, 'album'), item.artist]
        : [item.playlist.name, plural(item.count, 'song'), item.playlist];
  const kindLabel = { album: 'Album', artist: 'Artist', playlist: 'Playlist' }[item.kind];
  const open = () =>
    item.kind === 'album'
      ? router.push({ pathname: '/library/album/[id]', params: { id: item.id } })
      : item.kind === 'artist'
        ? router.push({ pathname: '/library/artist/[id]', params: { id: item.id } })
        : router.push({ pathname: '/library/playlist/[id]', params: { id: item.id } });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${kindLabel.toLowerCase()} ${title}`}
      onPress={open}
      style={({ pressed }) => [styles.row, { height: songRowHeight, opacity: pressed ? 0.7 : 1 }]}
    >
      <Cover song={cover} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Label numberOfLines={1} style={{ fontSize: 15, lineHeight: 19 }}>
          {title}
        </Label>
        <Label numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: colors.dim }}>
          {kinds ? `${kindLabel} · ${detail}` : detail}
        </Label>
      </View>
    </Pressable>
  );
});
