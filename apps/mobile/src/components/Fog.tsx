import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { colors } from '@/constants/theme';
import { lyricsFog, type FogTile } from '@kashi-koi/core/lyrics/fog';
import { appStore } from '@kashi-koi/core/store/appStore';
import { getLyrics, libraryStore } from '@kashi-koi/core/store/libraryStore';
import { Icon } from './Icon';
import { Label, styles } from './ui';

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
 * with square tiles up to 24 points, as on the player.
 */
export function FogStrip({ tiles, size = 'big' }: { tiles: FogTile[]; size?: 'row' | 'big' }) {
  const [width, setWidth] = useState(0);
  if (size === 'row') {
    // Many sentences in a small strip drop the gaps so every tile keeps some width.
    const gap = tiles.length > 16 ? 0 : 1;
    return (
      <View style={{ flexDirection: 'row', gap, width: 48, height: 5 }}>
        {tiles.map((tile, index) => (
          <View key={index} style={{ flex: 1, backgroundColor: tileColor[tile] }} />
        ))}
      </View>
    );
  }
  const gap = tiles.length > 24 ? 2 : 4;
  const side = tiles.length ? Math.min(24, (width - gap * (tiles.length - 1)) / tiles.length) : 0;
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', gap, height: Math.max(side, 1) }}
    >
      {tiles.map((tile, index) => (
        <View key={index} style={{ width: side, height: side, backgroundColor: tileColor[tile] }} />
      ))}
    </View>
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
    <View style={{ alignItems: 'flex-end', gap: 4 }}>
      <Percent percent={percent} />
      <FogStrip tiles={tiles} size="row" />
    </View>
  );
}

/** Gold koi for a perfect run; otherwise a hollow outline, so its absence reads as something to earn. */
export function Koi({ perfect, size = 18 }: { perfect: boolean; size?: number }) {
  return (
    <Icon
      name={perfect ? 'koi' : 'fish'}
      size={size}
      color={perfect ? colors.combo : colors.muted}
      accessibilityLabel={perfect ? 'Perfect run' : 'No perfect run yet'}
    />
  );
}

/** Perfect runs so far: the gold koi count in the Home HUD. */
export function KoiCount() {
  const count = appStore((state) => Object.keys(state.perfectRuns).length);
  return (
    <View style={[styles.row, { gap: 5 }]} accessibilityLabel={`${count} perfect runs`}>
      <Icon name="koi" size={18} color={colors.combo} />
      <Label pixel style={{ fontSize: 20, color: colors.combo }}>
        {count}
      </Label>
    </View>
  );
}

/** A song's percentage and koi, for the song menu and the full player. */
export function FogBadge({ songId }: { songId: string }) {
  const { tiles, percent } = useSongFog(songId),
    perfect = appStore((state) => !!state.perfectRuns[songId]);
  if (!tiles.length) return null;
  return (
    <View style={[styles.row, { gap: 4 }]}>
      <Percent percent={percent} size={20} />
      <Koi perfect={perfect} size={22} />
    </View>
  );
}
