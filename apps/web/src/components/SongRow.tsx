import { getAlbum } from '@kashi-koi/core/store/libraryStore';
import { appStore, type RecentSource } from '@kashi-koi/core/store/appStore';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import type { Song } from '@kashi-koi/core/types/domain';
import { colors } from '@kashi-koi/design/tokens';
import { memo, type ReactNode } from 'react';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useOpenPlayer } from '@/hooks/useOpenPlayer';
import { useLongPress } from '@/hooks/useLongPress';
import { openMenuAtPointer, openMenuFrom } from '@/lib/songMenu';
import { Cover } from './Cover';
import { FogProgress } from './Fog';
import { Icon } from './Icon';
import { Label } from './ui';

/** Row height, so virtualized lists can place rows without measuring them. */
export const songRowHeight = 54;

/** Each equalizer bar's resting height (paused, or reduced motion), cycle length and offset into the cycle. */
const bars = [
  { rest: 6, cycle: 900, delay: 0 },
  { rest: 10, cycle: 700, delay: -300 },
  { rest: 4, cycle: 1100, delay: -600 },
];

/** Three coral bars in a song row's number or cover slot: they jump while the song plays and hold still when paused. */
function Equalizer({ paused }: { paused: boolean }) {
  return (
    <span aria-hidden className="flex h-4 items-end gap-0.5">
      {bars.map(({ rest, cycle, delay }) => (
        <span
          key={cycle}
          className="w-1 bg-coral motion-reduce:animate-none!"
          style={{
            height: rest,
            animation: paused ? undefined : `equalizer ${cycle}ms steps(1) ${delay}ms infinite`,
          }}
        />
      ))}
    </span>
  );
}

/**
 * The current song's marker: the equalizer, swapped for a pause or play icon while the row is hovered when clicking
 * the row toggles playback (`toggles`).
 */
function NowPlaying({ playing, toggles }: { playing: boolean; toggles: boolean }) {
  return (
    <>
      <span className={toggles ? 'group-hover:hidden' : undefined}>
        <Equalizer paused={!playing} />
      </span>
      {toggles && (
        <span className="hidden group-hover:block">
          <Icon name={playing ? 'pause' : 'play'} size={20} color={colors.coral} />
        </span>
      )}
    </>
  );
}

/**
 * A song in the Library, Home, an album's numbered list or Up next: cover (or track number), title, `subtitle`
 * (default the artist) and its percentage over its fog strip. Clicking plays it with `queue` (stable ids, default
 * just this song) as the queue, unless `onPress` overrides it; `from` is what the Library's Recently played sort
 * records.
 * `accessory` sits at the right edge, like Up next's drag handle. The current song shows an equalizer instead of its
 * number (or over its cover) and a coral title; on the desktop, clicking it pauses or resumes instead of restarting it.
 * Right-click, a long press or the hover "more" button (desktop) opens the song menu; Up next rows pass `menuPosition`
 * (their place in Up next) so it can offer removal.
 */
export const SongRow = memo(function SongRow({
  song,
  number,
  queue,
  queueIndex,
  onPress,
  accessory,
  menuPosition,
  subtitle,
  from,
}: {
  song: Song;
  number?: number;
  queue?: string[];
  /** This row's position in `queue`, for lists that repeat a song. */
  queueIndex?: number;
  onPress?: () => void;
  accessory?: ReactNode;
  menuPosition?: number;
  subtitle?: string;
  from?: RecentSource;
}) {
  const openPlayer = useOpenPlayer();
  const target = { kind: 'song', id: song.id, position: menuPosition } as const;
  const longPress = useLongPress((element) => openMenuFrom(element, target));
  const hideUnsynced = settingsStore((state) => state.hideSongsWithoutSyncedLyrics);
  const perfect = appStore((state) => !!state.perfectRuns[song.id]);
  const desktop = useIsDesktop();
  // null unless this row's song is the current one, so other rows don't re-render on play and pause. A review clip
  // playing doesn't count as the song playing, like the player bar.
  const nowPlaying = appStore((state) => (state.songId === song.id ? state.playing && !state.clipPlayback : null));
  const current = nowPlaying !== null,
    toggles = current && desktop && !onPress;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: right-click menu; the keyboard path is the "more" button
    <div
      className="group relative"
      style={{ height: songRowHeight }}
      onContextMenu={(event) => openMenuAtPointer(event, target)}
    >
      <button
        type="button"
        aria-label={`${toggles ? (nowPlaying ? 'Pause' : 'Resume') : 'Play'} ${song.title}${song.lyricsStatus === 'synced' ? '' : ', no lyrics'}`}
        aria-current={current || undefined}
        onClick={
          onPress ??
          (toggles
            ? () => appStore.getState().setPlaying(!nowPlaying)
            : () => openPlayer(() => appStore.getState().startSong(song.id, queue, queueIndex, from)))
        }
        {...longPress}
        className={`flex h-full w-full items-center gap-[10px] text-left [-webkit-touch-callout:none] transition-[filter] select-none active:opacity-70 hover:brightness-125 ${accessory ? 'pr-8' : ''}`}
      >
        {number === undefined ? (
          <span className="relative shrink-0">
            <Cover song={getAlbum(song.albumId) ?? song} size={40} koi={perfect} />
            {current && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/60">
                <NowPlaying playing={nowPlaying} toggles={toggles} />
              </span>
            )}
          </span>
        ) : current ? (
          <span className="flex w-[26px] shrink-0 justify-center">
            <NowPlaying playing={nowPlaying} toggles={toggles} />
          </span>
        ) : (
          <Label pixel className="w-[26px] shrink-0 text-center text-[18px]" style={{ color: colors.dim }}>
            {number}
          </Label>
        )}
        <span className="block min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <Label
              lines={1}
              className="shrink text-[15px] leading-[19px]"
              style={current ? { color: colors.coral } : undefined}
            >
              {song.title}
            </Label>
            {!hideUnsynced && song.lyricsStatus !== 'synced' && (
              <Icon name="micOff" color={colors.muted} size={16} label="No synced lyrics" />
            )}
          </span>
          {number === undefined && (
            <Label lines={1} className="text-xs leading-4" style={{ color: colors.dim }}>
              {subtitle ?? song.artist}
            </Label>
          )}
        </span>
        <FogProgress songId={song.id} />
      </button>
      {/* Beside the button, not inside it: an accessory is a control of its own (Up next's drag handle). */}
      {accessory && <div className="absolute top-1/2 right-0 -translate-y-1/2">{accessory}</div>}
      {!accessory && (
        // Desktop only: hovering the row (or tabbing to it) covers its progress with the menu button.
        <button
          type="button"
          aria-label={`Menu for ${song.title}`}
          onClick={(event) => openMenuFrom(event.currentTarget, target)}
          className="absolute top-1/2 right-0 hidden size-9 -translate-y-1/2 items-center justify-center bg-bg opacity-0 group-hover:opacity-100 focus-visible:opacity-100 min-[1024px]:flex"
        >
          <Icon name="more" size={22} />
        </button>
      )}
    </div>
  );
});
