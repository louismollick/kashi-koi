import { View, type DimensionValue } from 'react-native';
import Animated, { Easing, FadeIn } from 'react-native-reanimated';
import type { ReactNode } from 'react';
import { colors } from '@/constants/theme';
import { PixelFrame } from './PixelFrame';

/** Title and subtitle bar widths, varied so a blank list doesn't read as a table. */
const widths: [DimensionValue, DimensionValue][] = [
  ['62%', '34%'],
  ['74%', '40%'],
  ['50%', '30%'],
  ['68%', '44%'],
  ['56%', '36%'],
  ['44%', '32%'],
];

/** The place of a tile or row still loading: an empty cover and two bars. It never moves; a spinner sits nearby. */
export function Blank({ index, cover }: { index: number; cover: number }) {
  const [title, subtitle] = widths[index % widths.length]!;
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: cover }}>
      <PixelFrame fill={colors.night} border={colors.line} steps={3} contentStyle={{ width: cover, height: cover }} />
      <View style={{ flex: 1, gap: 8 }}>
        <View style={{ height: 8, width: title, backgroundColor: colors.surface }} />
        <View style={{ height: 6, width: subtitle, backgroundColor: colors.surface, opacity: 0.7 }} />
      </View>
    </View>
  );
}

const reveal = FadeIn.duration(300).easing(Easing.steps(6));

/** Fades in what replaces blank tiles after the first load, in six steps like the pixel art. */
export function Reveal({ children }: { children: ReactNode }) {
  return <Animated.View entering={reveal}>{children}</Animated.View>;
}
