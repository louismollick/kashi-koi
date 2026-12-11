import { type FogTile, lyricsFog } from '@kashi-koi/core/lyrics/fog';
import { appStore } from '@kashi-koi/core/store/appStore';
import { getLyrics, libraryStore } from '@kashi-koi/core/store/libraryStore';
import { colors } from '@kashi-koi/design/tokens';
import { useMemo } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';
import { Label } from './ui';

/** Green means learned: bright once cleared, dark after one right answer. Red slipped after clearing. */
export const tileColor: Record<FogTile, string> = {
  fog: colors.fogTile,
  half: colors.greenHalf,
  clear: colors.green,
  red: colors.red,
};

/** A song's fog tiles and percent, recomputed only when its lyrics or the saved fog change. */
export function useSongFog(songId: string) {
  const fog = appStore((state) => state.fog),
    lyrics = libraryStore((state) => state.lyrics[songId]);
  return useMemo(() => lyricsFog(lyrics ?? getLyrics(songId), fog), [songId, lyrics, fog]);
}

/**
 * One tile per quiz sentence, in song order. `row` is the small strip at a row's right edge; `big` fills the width
 * with square tiles up to 24px, as on the player.
 */
export function FogStrip({ tiles, size = 'big' }: { tiles: FogTile[]; size?: 'row' | 'big' }) {
  const row = size === 'row';
  return (
    <span
      aria-hidden
      className={cn('flex items-start', row ? 'h-[5px] w-12' : 'w-full')}
      // Many sentences in a small strip drop the gaps so every tile keeps some width.
      style={{ gap: row ? (tiles.length > 16 ? 0 : 1) : tiles.length > 24 ? 2 : 4 }}
    >
      {tiles.map((tile, index) => (
        <span
          // Tiles have no identity beyond their position in the song.
          // biome-ignore lint/suspicious/noArrayIndexKey: positional list
          key={index}
          className={row ? 'h-full flex-1' : 'aspect-square max-h-6 min-w-0 flex-1'}
          style={{ background: tileColor[tile] }}
        />
      ))}
    </span>
  );
}

/** A Jersey percentage: muted, green at 100. */
export function Percent({ percent, size = 18, suffix = '' }: { percent: number; size?: number; suffix?: string }) {
  return (
    <Label pixel style={{ fontSize: size, color: percent === 100 ? colors.green : colors.muted }}>
      {percent}%{suffix}
    </Label>
  );
}

/** A song row's right edge: its percentage over its fog strip. Nothing for songs the quiz can't ask about. */
export function FogProgress({ songId }: { songId: string }) {
  const { tiles, percent } = useSongFog(songId);
  if (!tiles.length) return null;
  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <Percent percent={percent} />
      <FogStrip tiles={tiles} size="row" />
    </span>
  );
}

/** Gold koi for a perfect run; otherwise a hollow outline, so its absence reads as something to earn. */
export function Koi({ perfect, size = 18 }: { perfect: boolean; size?: number }) {
  return (
    <Icon
      name={perfect ? 'koi' : 'fish'}
      size={size}
      color={perfect ? colors.combo : colors.muted}
      label={perfect ? 'Perfect run' : 'No perfect run yet'}
    />
  );
}

/** Perfect runs so far: the gold koi count in the Home HUD and the desktop top bar. */
export function KoiCount() {
  const count = appStore((state) => Object.keys(state.perfectRuns).length);
  return (
    <span className="flex items-center gap-[5px]" title="Perfect runs">
      <Icon name="koi" size={18} color={colors.combo} />
      <Label pixel className="text-[20px]" style={{ color: colors.combo }}>
        {count}
      </Label>
    </span>
  );
}

/** A song's percentage and koi, for the song menu and the full player. */
export function FogBadge({ songId }: { songId: string }) {
  const { tiles, percent } = useSongFog(songId),
    perfect = appStore((state) => !!state.perfectRuns[songId]);
  if (!tiles.length) return null;
  return (
    <span className="flex items-center gap-1">
      <Percent percent={percent} size={20} />
      <Koi perfect={perfect} size={22} />
    </span>
  );
}
