import { appStore } from '@kashi-koi/core/store/appStore';
import { getAlbum, libraryStore } from '@kashi-koi/core/store/libraryStore';
import { colors } from '@kashi-koi/design/tokens';
import { Link } from '@tanstack/react-router';
import { Cover } from './Cover';
import { Percent, useSongFog } from './Fog';
import { Icon } from './Icon';
import { Label } from './ui';

/** The coral line along the top edge; subscribes on its own so the tabs don't re-render every tick. */
function MiniProgress() {
  const progress = appStore((state) => (state.durationMs ? state.positionMs / state.durationMs : 0));
  return (
    <span
      aria-hidden
      className="absolute -top-0.5 left-0 h-0.5 bg-coral"
      style={{ width: `${Math.min(1, progress) * 100}%` }}
    />
  );
}

/** The song's percentage, once it has quiz sentences. */
function MiniPercent({ songId }: { songId: string }) {
  const { tiles, percent } = useSongFog(songId);
  return tiles.length ? <Percent percent={percent} size={17} /> : null;
}

/**
 * The current song in a flat bar above the phone tabs: cover, title, artist, percentage, play and next, with the
 * song's progress in coral along the top. The song opens the player. Nothing without a song.
 */
export function MiniPlayer() {
  const songId = appStore((state) => state.songId);
  const song = libraryStore((state) => (songId ? state.bySong[songId] : undefined));
  const playing = appStore((state) => state.playing);
  const loading = appStore((state) => state.loading);
  if (!song) return null;
  return (
    <div className="relative flex h-14 items-center gap-[10px] border-t-2 border-line px-[14px]">
      <MiniProgress />
      <Link
        to="/player"
        aria-label={`Open player for ${song.title}`}
        className="flex min-w-0 flex-1 items-center gap-[10px] active:opacity-70"
      >
        <Cover song={getAlbum(song.albumId) ?? song} size={38} />
        <span className="block min-w-0 flex-1">
          <Label lines={1} className="text-base leading-5">
            {song.title}
          </Label>
          <Label lines={1} className="text-xs leading-4" style={{ color: colors.dim }}>
            {song.artist}
          </Label>
        </span>
        <MiniPercent songId={song.id} />
      </Link>
      <button
        type="button"
        aria-label={playing ? 'Pause' : 'Play'}
        disabled={loading}
        onClick={() => appStore.getState().setPlaying(!playing)}
        className="flex size-9 items-center justify-center active:opacity-70 disabled:opacity-45"
      >
        <Icon name={playing ? 'pause' : 'play'} size={22} />
      </button>
      <button
        type="button"
        aria-label="Next song"
        onClick={() => appStore.getState().nextSong()}
        className="-mr-2 flex size-9 items-center justify-center active:opacity-70"
      >
        <Icon name="skipNext" size={22} color={colors.dim} />
      </button>
    </div>
  );
}
