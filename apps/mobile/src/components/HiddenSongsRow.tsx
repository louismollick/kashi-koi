import { Pressable } from 'react-native';
import { colors } from '@/constants/theme';
import { useLibraryFilters } from '@kashi-koi/core/data/libraryVisibility';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { Label } from './ui';

/** Thin row that turns the library filters (synced lyrics, language) off together, or back on (to Japanese). */
export function HiddenSongsRow({
  count,
  kind = 'songs',
  album = false,
}: {
  count: number;
  kind?: 'songs' | 'albums' | 'artists' | 'playlists';
  album?: boolean;
}) {
  const filters = useLibraryFilters();
  if (!count) return null;
  const hiding = filters.hideUnsynced || filters.language !== null;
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
      onPress={() => {
        const state = settingsStore.getState();
        if (state.hideSongsWithoutSyncedLyrics === hiding) state.toggleHideSongsWithoutSyncedLyrics();
        state.setLibraryLanguage(hiding ? null : 'ja');
      }}
      style={({ pressed }) => ({
        minHeight: 36,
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
