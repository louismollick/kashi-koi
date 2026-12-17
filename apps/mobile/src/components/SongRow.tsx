import { memo, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { colors } from '@/constants/theme';
import { getAlbum } from '@kashi-koi/core/store/libraryStore';
import { appStore, type RecentSource } from '@kashi-koi/core/store/appStore';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { Cover } from './Cover';
import { FogProgress } from './Fog';
import { songMenu } from '@/routes';
import { useIsDownloaded } from '@kashi-koi/core/downloads';
import { Icon } from './Icon';
import { Label, styles } from './ui';
import type { Song } from '@kashi-koi/core/types/domain';

/** Row height, so lists can lay rows out without measuring them. */
export const songRowHeight = 54;

/**
 * A song in the Library, Home, an album's numbered list or Up next: cover (or track number), title, `subtitle`
 * (default the artist) and its percentage over its fog strip. Tapping plays it with `queue` (stable ids, default just
 * this song) as the queue, unless `onPress` overrides it; `from` is what the Library's Recently played sort records.
 * Long-press opens the song menu unless `onLongPress` overrides it. `accessory` sits at the right edge, like Up next's
 * drag handle.
 */
export const SongRow = memo(function SongRow({
  song,
  number,
  queue,
  queueIndex,
  onPress,
  onLongPress,
  accessory,
  subtitle,
  from,
}: {
  song: Song;
  number?: number;
  queue?: string[];
  /** This row's position in `queue`, for lists that repeat a song. */
  queueIndex?: number;
  onPress?: () => void;
  onLongPress?: () => void;
  accessory?: ReactNode;
  subtitle?: string;
  from?: RecentSource;
}) {
  const router = useRouter();
  const hideUnsynced = settingsStore((state) => state.hideSongsWithoutSyncedLyrics),
    downloaded = useIsDownloaded(song.id),
    perfect = appStore((state) => !!state.perfectRuns[song.id]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Play ${song.title}${song.lyricsStatus === 'synced' ? '' : ', no lyrics'}`}
      onPress={
        onPress ??
        (() => {
          router.push('/player');
          appStore.getState().startSong(song.id, queue, queueIndex, from);
        })
      }
      onLongPress={onLongPress ?? (() => router.push(songMenu(song.id)))}
      style={({ pressed }) => [styles.row, { height: songRowHeight, opacity: pressed ? 0.7 : 1 }]}
    >
      {number === undefined ? (
        <Cover song={getAlbum(song.albumId) ?? song} size={40} koi={perfect} />
      ) : (
        <Label pixel style={{ width: 26, textAlign: 'center', fontSize: 18, color: colors.dim }}>
          {number}
        </Label>
      )}
      <View style={{ flex: 1 }}>
        <View style={[styles.row, { gap: 6 }]}>
          <Label numberOfLines={1} style={{ fontSize: 15, lineHeight: 19, flexShrink: 1 }}>
            {song.title}
          </Label>
          {!hideUnsynced && !(song.lyricsStatus === 'synced') && (
            <Icon name="micOff" color={colors.muted} size={16} accessibilityLabel="No synced lyrics" />
          )}
          {downloaded && <Icon name="downloaded" color={colors.green} size={14} accessibilityLabel="Downloaded" />}
        </View>
        {number === undefined && (
          <Label numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: colors.dim }}>
            {subtitle ?? song.artist}
          </Label>
        )}
      </View>
      <FogProgress songId={song.id} />
      {accessory}
    </Pressable>
  );
});
