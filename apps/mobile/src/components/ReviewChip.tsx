import { Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { colors } from '@/constants/theme';
import { useDueCount } from '@/hooks/useDueCount';
import { Icon } from './Icon';
import { PixelFrame } from './PixelFrame';
import { Label, styles } from './ui';

/** The way into Review from Home: coral "Review N lyrics" while lines are due, else "All caught up". */
export function ReviewChip() {
  const router = useRouter();
  const count = useDueCount();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? `Review ${count} due` : 'Review, all caught up'}
      onPress={() => router.navigate('/review')}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      {count ? (
        <PixelFrame
          fill={colors.coralDeep}
          border="#ff8f9b"
          steps={2}
          contentStyle={[styles.row, { gap: 7, paddingHorizontal: 10, paddingVertical: 9 }]}
        >
          <Icon name="book" size={18} color={colors.cream} />
          <Label pixel style={{ fontSize: 20 }}>
            Review {count} {count === 1 ? 'lyric' : 'lyrics'}
          </Label>
          <Icon name="play" size={14} />
        </PixelFrame>
      ) : (
        <PixelFrame
          fill={colors.bg}
          border="#363a5e"
          steps={2}
          contentStyle={[styles.row, { gap: 7, paddingHorizontal: 10, paddingVertical: 9 }]}
        >
          <Icon name="check" size={18} color={colors.green} />
          <Label pixel style={{ fontSize: 20 }}>
            All caught up
          </Label>
        </PixelFrame>
      )}
    </Pressable>
  );
}
