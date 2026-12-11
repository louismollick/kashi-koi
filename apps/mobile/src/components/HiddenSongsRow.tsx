import { Pressable } from 'react-native';
import { colors } from '@/constants/theme';
import { useLibraryFilters } from '@kashi-koi/core/data/libraryVisibility';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { Label } from './ui';

/**
 * Thin row that turns the library filters (synced, Japanese) off together, or back on. `inline` drops the row's
 * height, for the Library's sort bar.
 */
export function HiddenSongsRow({
  count,
  kind = 'songs',
  album = false,
  inline = false,
}: {
  count: number;
  kind?: 'songs' | 'albums' | 'artists' | 'playlists';
  album?: boolean;
  inline?: boolean;
}) {
  const filters = useLibraryFilters();
  if (!count) return null;
  const hiding = filters.hideUnsynced || filters.hideNonJapanese;
  const noun = count === 1 ? kind.slice(0, -1) : kind;
  const description = !hiding
    ? 'Showing all songs'
    : album
      ? `${count} ${count === 1 ? 'track' : 'tracks'} hidden`
      : `Hiding ${count} ${noun}`;
  const action = hiding ? 'Show' : 'Hide';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${description} · ${action}`}
      hitSlop={inline ? 10 : undefined}
      onPress={() => {
        const state = settingsStore.getState();
        if (state.hideSongsWithoutSyncedLyrics === hiding) state.toggleHideSongsWithoutSyncedLyrics();
        if (state.hideSongsWithoutJapanese === hiding) state.toggleHideSongsWithoutJapanese();
      }}
      style={({ pressed }) => ({
        minHeight: inline ? undefined : 36,
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Label muted style={{ fontSize: 13 }}>
        {description} · <Label style={{ fontSize: 13, color: colors.coral, fontWeight: '700' }}>{action}</Label>
      </Label>
    </Pressable>
  );
}
