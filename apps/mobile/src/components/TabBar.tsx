import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appStore } from '@kashi-koi/core/store/appStore';
import { getAlbum, libraryStore } from '@kashi-koi/core/store/libraryStore';
import { useDueCount } from '@/hooks/useDueCount';
import { colors } from '@/constants/theme';
import { PixelFrame } from './PixelFrame';
import { Cover } from './Cover';
import { Icon } from './Icon';
import { Percent, useSongFog } from './Fog';
import { IconButton, Label, styles } from './ui';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

const tabs = [
  { name: '(home)', title: 'Home', icon: 'home', activeIcon: 'homeFilled' },
  { name: 'library', title: 'Library', icon: 'musicFilled', activeIcon: 'musicFilled' },
  { name: 'review', title: 'Review', icon: 'book', activeIcon: 'book' },
] as const;

/** The coral line along the mini player's top edge; subscribes on its own so the tabs don't re-render every tick. */
function MiniProgress() {
  const progress = appStore((state) => (state.durationMs ? Math.min(1, state.positionMs / state.durationMs) : 0));
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: -2,
        height: 2,
        width: `${progress * 100}%`,
        backgroundColor: colors.coral,
      }}
    />
  );
}

/** The song's percentage, once it has quiz sentences. */
function MiniPercent({ songId }: { songId: string }) {
  const { tiles, percent } = useSongFog(songId);
  return tiles.length ? <Percent percent={percent} size={17} /> : null;
}

/** Mini player and tabs remain mounted while browsing the three main screens. */
export function TabBar({ state, navigation, descriptors }: BottomTabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const songId = appStore((state) => state.songId);
  const song = libraryStore((state) => (songId ? state.bySong[songId] : undefined));
  const playing = appStore((state) => state.playing);
  const loading = appStore((state) => state.loading);
  const count = useDueCount();
  return (
    <View style={{ backgroundColor: colors.bg, paddingBottom: Math.max(insets.bottom - 4, 10) }}>
      {song && (
        // Flat, with the song's progress in coral along the top; the song opens the player.
        <View
          style={[styles.row, { height: 56, paddingHorizontal: 14, borderTopWidth: 2, borderTopColor: colors.line }]}
        >
          <MiniProgress />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open player for ${song.title}`}
            onPress={() => router.push('/player')}
            style={({ pressed }) => [styles.row, { flex: 1, minWidth: 0, opacity: pressed ? 0.7 : 1 }]}
          >
            <Cover song={getAlbum(song.albumId) ?? song} size={38} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Label numberOfLines={1} style={{ fontSize: 16, lineHeight: 20 }}>
                {song.title}
              </Label>
              <Label numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: colors.dim }}>
                {song.artist}
              </Label>
            </View>
            <MiniPercent songId={song.id} />
          </Pressable>
          <IconButton
            plain
            name={playing ? 'pause' : 'play'}
            size={36}
            iconScale={0.62}
            label={playing ? 'Pause' : 'Play'}
            disabled={loading}
            onPress={() => appStore.getState().setPlaying(!playing)}
          />
          <View style={{ marginRight: -8 }}>
            <IconButton
              plain
              name="skipNext"
              size={36}
              iconScale={0.62}
              color={colors.dim}
              label="Next song"
              onPress={() => appStore.getState().nextSong()}
            />
          </View>
        </View>
      )}
      <View style={[styles.row, { paddingTop: 6, gap: 0 }]}>
        {tabs.map((tab) => {
          const route = state.routes.find((route) => route.name === tab.name)!;
          const on = state.routes[state.index]!.key === route.key;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={descriptors[route.key]!.options.title ?? tab.title}
              onPress={() => {
                // The nested native stack handles popToTop on a focused tabPress.
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !event.defaultPrevented) navigation.navigate(route.name, route.params);
              }}
              style={{ flex: 1, alignItems: 'center', gap: 2 }}
            >
              <View>
                <Icon name={on ? tab.activeIcon : tab.icon} size={32} color={on ? colors.coral : colors.lavender} />
                {tab.title === 'Review' && count > 0 && (
                  <PixelFrame
                    fill={colors.coral}
                    border={colors.bg}
                    style={{ position: 'absolute', top: -8, left: 22 }}
                    contentStyle={{
                      minWidth: 24,
                      height: 24,
                      paddingHorizontal: 6,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Label pixel style={{ fontSize: 16 }}>
                      {count}
                    </Label>
                  </PixelFrame>
                )}
              </View>
              <Label pixel style={{ color: on ? colors.coral : colors.lavender, fontSize: 19 }}>
                {tab.title}
              </Label>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
