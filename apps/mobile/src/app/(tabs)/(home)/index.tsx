import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHomeNotice } from '@kashi-koi/core/data/libraryBrowse';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { colors } from '@/constants/theme';
import { useDueCount } from '@/hooks/useDueCount';
import { KoiCount } from '@/components/Fog';
import { useHarborArt } from '@/components/Harbor';
import { HomeShelves } from '@/components/HomeShelves';
import { UpdateTag } from '@/components/Header';
import { Mascot } from '@/components/Mascot';
import { Notice } from '@/components/Notice';
import { ReviewChip } from '@/components/ReviewChip';
import { IconButton, Tag, styles } from '@/components/ui';

/**
 * The harbor panorama under the status bar: logo and settings over the sky, the mascot on the deck beside the review
 * chip, and the koi count (perfect runs) on the right. She holds up a koi once nothing is due,
 * and looks at a bare hook when the library didn't load (`failed`).
 */
function Hud({ failed }: { failed: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const count = useDueCount();
  const offline = settingsStore((state) => state.offlineMode);
  const harbor = useHarborArt('wide');
  const { width } = useWindowDimensions();
  // The HUD grows from the logo's top edge so the mascot always starts 36px below the logo.
  const top = Math.max(insets.top - 2, 8),
    height = top + 142,
    artHeight = height * 1.5,
    artWidth = artHeight * harbor.aspect;
  return (
    <View style={{ height, overflow: 'hidden' }}>
      {/* `auto 150%` anchored at 58% 75%, like the design's background. */}
      <Image
        source={harbor.src}
        contentFit="fill"
        style={{
          position: 'absolute',
          height: artHeight,
          width: artWidth,
          top: (height - artHeight) * 0.75,
          left: (width - artWidth) * 0.58,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          inset: 0,
          experimental_backgroundImage: 'linear-gradient(180deg, #000 0%, #000000aa 38%, transparent 70%, #000 100%)',
        }}
      />
      <View style={[styles.row, { position: 'absolute', top, left: 12, right: 14 }]}>
        <Image
          source={require('../../../../assets/kashikoi-logo.png')}
          style={{ width: 102, height: 34 }}
          contentFit="contain"
          accessibilityLabel="Kashi-Koi!"
        />
        <View style={{ flex: 1 }} />
        {offline && (
          <Pressable accessibilityLabel="Offline mode, open settings" onPress={() => router.push('/settings')}>
            <Tag fill={colors.slate}>Offline</Tag>
          </Pressable>
        )}
        <UpdateTag />
        <IconButton
          plain
          name="settings"
          size={36}
          iconScale={0.67}
          label="Settings"
          onPress={() => router.push('/settings')}
        />
      </View>
      <View style={{ position: 'absolute', left: 0, bottom: -12 }}>
        <Mascot size={118} pose={failed ? 'miss' : count ? 'play' : 'catch'} />
      </View>
      <View style={{ position: 'absolute', left: 104, bottom: 28 }}>
        <ReviewChip />
      </View>
      <View style={{ position: 'absolute', right: 14, bottom: 32 }}>
        <KoiCount />
      </View>
    </View>
  );
}

/** Home: the harbor HUD, then Recently added (a two-column grid) and the most played songs that aren't perfect. */
export default function HomeScreen() {
  const notice = useHomeNotice();
  return (
    <View style={styles.page}>
      <Hud failed={notice?.kind === 'error'} />
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 14, paddingBottom: 16 }}>
          {notice ? <Notice notice={notice} /> : <HomeShelves />}
        </View>
      </ScrollView>
    </View>
  );
}
