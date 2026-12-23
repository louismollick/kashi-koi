import { colors } from '@kashi-koi/design/tokens';
import { PixelFrame } from './PixelFrame';

/** Title and subtitle bar widths in percent, varied so a blank list doesn't read as a table. */
const widths = [
  [62, 34],
  [74, 40],
  [50, 30],
  [68, 44],
  [56, 36],
  [44, 32],
] as const;

/** The place of a tile or row still loading: an empty cover and two bars. It never moves; a spinner sits nearby. */
export function Blank({ index, cover }: { index: number; cover: number }) {
  const [title, subtitle] = widths[index % widths.length]!;
  return (
    <span aria-hidden className="flex min-w-0 items-center gap-2" style={{ height: cover }}>
      <PixelFrame
        fill={colors.night}
        border={colors.line}
        steps={3}
        className="shrink-0"
        contentStyle={{ width: cover, height: cover }}
      />
      <span className="flex max-w-[430px] min-w-0 flex-1 flex-col gap-2">
        <span className="block h-2" style={{ width: `${title}%`, background: colors.surface }} />
        <span className="block h-1.5 opacity-70" style={{ width: `${subtitle}%`, background: colors.surface }} />
      </span>
    </span>
  );
}
