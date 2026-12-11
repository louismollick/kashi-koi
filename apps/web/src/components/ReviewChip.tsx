import { colors } from '@kashi-koi/design/tokens';
import { Link } from '@tanstack/react-router';
import { Icon } from './Icon';
import { PixelFrame } from './PixelFrame';
import { useDueCount } from './TabBar';
import { Label } from './ui';

/** The way into Review on Home and the desktop top bar: coral "Review N lyrics" while lines are due, else caught up. */
export function ReviewChip() {
  const count = useDueCount();
  return (
    <Link
      to="/review"
      aria-label={count ? `Review ${count} due` : 'Review, all caught up'}
      className="block w-max transition-[filter] hover:brightness-110 active:opacity-80"
    >
      {count ? (
        <PixelFrame
          fill={colors.coralDeep}
          border="#ff8f9b"
          steps={2}
          contentClassName="flex items-center gap-[7px] px-[10px] py-[9px]"
        >
          <Icon name="book" size={18} color={colors.cream} />
          <Label pixel className="text-[20px] whitespace-nowrap">
            Review {count} {count === 1 ? 'lyric' : 'lyrics'}
          </Label>
          <Icon name="play" size={14} />
        </PixelFrame>
      ) : (
        <PixelFrame
          fill={colors.bg}
          border="#363a5e"
          steps={2}
          contentClassName="flex items-center gap-[7px] px-[10px] py-[9px]"
        >
          <Icon name="check" size={18} color={colors.green} />
          <Label pixel className="text-[20px] whitespace-nowrap">
            All caught up
          </Label>
        </PixelFrame>
      )}
    </Link>
  );
}
