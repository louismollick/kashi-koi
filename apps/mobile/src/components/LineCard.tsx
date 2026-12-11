import { View } from 'react-native';
import { Label } from './ui';
import { colors } from '@/constants/theme';
import { getLineText } from '@kashi-koi/core/store/libraryStore';
import type { Line } from '@kashi-koi/core/types/domain';

/**
 * Ruby stays together; every run reserves a reading row, so wrapped rows line up. A reading wider than its
 * kanji widens the run instead of overhanging, so neighbouring readings never collide or spill past the line's
 * edges. `size` overrides the font size. Characters from `highlightFrom` on (a ruby run counts if it reaches past
 * it) take `highlightColor`, which the explain sheet uses to show what a step added.
 */
export function FuriganaLine({
  line,
  compact = false,
  furigana = true,
  color,
  size: fontSize,
  highlightFrom,
  highlightColor = colors.combo,
}: {
  line: Line;
  compact?: boolean;
  furigana?: boolean;
  color?: string;
  size?: number;
  highlightFrom?: number;
  highlightColor?: string;
}) {
  const segments = line.segments.flatMap((segment) =>
    furigana && segment.reading ? [segment] : Array.from(segment.text, (text) => ({ text, reading: undefined })),
  );
  const ends = segments.reduce<number[]>((all, segment) => [...all, (all.at(-1) ?? 0) + segment.text.length], []);
  const size = fontSize ?? (compact ? 20 : 27);
  return (
    <View
      accessible
      accessibilityLabel={getLineText(line)}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        rowGap: furigana ? 2 : 0,
        justifyContent: compact ? 'flex-start' : 'center',
      }}
    >
      {segments.map((segment, index) => {
        const highlighted = highlightFrom !== undefined && ends[index]! > highlightFrom;
        return (
          <View key={index} style={{ alignItems: 'center' }}>
            {/* A blank reading on bare kana keeps every run's reading row the same height, even with larger text. */}
            {furigana && (
              <Label style={{ fontSize: 10, lineHeight: 12, color: color ?? '#d9d6ea' }}>
                {segment.reading ?? ' '}
              </Label>
            )}
            <Label
              style={{
                fontSize: size,
                lineHeight: Math.round(size * 1.3),
                fontWeight: highlighted ? '700' : '500',
                color: highlighted ? highlightColor : (color ?? colors.text),
              }}
            >
              {segment.text}
            </Label>
          </View>
        );
      })}
    </View>
  );
}

/**
 * The quiz sentence: every line, left-aligned so a clause split across lines reads as one thought. `current`
 * brightens the line being sung (-1 brightens all); `size` is the text size.
 */
export function SentenceLines({ lines, current = -1, size = 22 }: { lines: Line[]; current?: number; size?: number }) {
  return (
    <View style={{ gap: 4 }}>
      {lines.map((line, index) => (
        <FuriganaLine
          key={index}
          compact
          size={size}
          line={line}
          color={current < 0 || index === current ? colors.text : colors.muted}
        />
      ))}
    </View>
  );
}
