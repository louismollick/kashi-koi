import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/constants/theme';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { usePendingUpdate } from '@/updates';
import { IconButton, Label, Tag, styles } from './ui';
import type { ReactNode } from 'react';

/**
 * Beside the settings button on Home and the tab headers once an update is waiting: Update to restart into
 * downloaded JS, SideStore when the new build changes native code. Both open Settings, where the App section acts.
 */
export function UpdateTag() {
  const router = useRouter();
  const update = usePendingUpdate();
  if (!update) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        update === 'restart' ? 'Update ready, open settings' : 'New build in SideStore, open settings'
      }
      onPress={() => router.push('/settings')}
    >
      {update === 'restart' ? (
        <Tag icon="restart">Update</Tag>
      ) : (
        <Tag icon="download" fill={colors.lavender} ink={colors.night}>
          SideStore
        </Tag>
      )}
    </Pressable>
  );
}

/** Logo band on the three tabs; its safe-area background matches the chrome. */
export function Header() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const offline = settingsStore((state) => state.offlineMode);
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: colors.header }}>
      <View style={[styles.row, { height: 60, paddingLeft: 8, paddingRight: 12, justifyContent: 'space-between' }]}>
        <Image
          source={require('../../assets/kashikoi-logo.png')}
          contentFit="contain"
          contentPosition="left"
          // Shrinks, keeping its left edge, when Offline and an update tag both show on a narrow phone.
          style={{ width: 210, height: 60, flexShrink: 1 }}
          accessibilityLabel="Kashi-Koi!"
        />
        <View style={[styles.row, { gap: 6, marginLeft: 'auto', marginRight: 4 }]}>
          {offline && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Offline mode, open settings"
              onPress={() => router.push('/settings')}
            >
              <Tag fill={colors.slate}>Offline</Tag>
            </Pressable>
          )}
          <UpdateTag />
        </View>
        <IconButton
          plain
          name="settings"
          size={44}
          iconScale={0.68}
          label="Settings"
          onPress={() => router.push('/settings')}
        />
      </View>
    </View>
  );
}

/** Plain title band on pushed screens. `sheet` shows a down chevron for screens that slide up. */
export function ScreenHeader({ title, sheet = false, right }: { title?: string; sheet?: boolean; right?: ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: colors.header, paddingTop: insets.top }}>
      <View style={[styles.row, { paddingHorizontal: 14, paddingVertical: 10, minHeight: 68 }]}>
        <IconButton
          name={sheet ? 'down' : 'back'}
          label={sheet ? 'Close' : 'Back'}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        <View style={{ flex: 1 }}>
          {title && (
            <Label pixel numberOfLines={1} style={{ fontSize: 26 }}>
              {title}
            </Label>
          )}
        </View>
        {right}
      </View>
    </View>
  );
}
