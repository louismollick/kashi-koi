import { useHomeShelves } from '@kashi-koi/core/data/libraryBrowse';
import type { Mix } from '@kashi-koi/core/data/mixes';
import { appStore } from '@kashi-koi/core/store/appStore';
import { getAlbum, getSong, libraryStore } from '@kashi-koi/core/store/libraryStore';
import type { Song } from '@kashi-koi/core/types/domain';
import { colors } from '@kashi-koi/design/tokens';
import { Link } from '@tanstack/react-router';
import { useOpenPlayer } from '@/hooks/useOpenPlayer';
import { Cover } from './Cover';
import { Percent, useSongFog } from './Fog';
import { PixelSpinner } from './PixelSpinner';
import { SongRow } from './SongRow';
import { Label, Shelf } from './ui';

/** "More ▶": opens the Library sorted the way the shelf is. U+FE0E keeps iOS from drawing the arrow as an emoji. */
function More({ sort }: { sort: 'added' | 'played' }) {
  return (
    <Link
      to="/library"
      search={{ kind: 'songs', sort, genre: '', q: '' }}
      className="block transition-[filter] hover:brightness-150"
    >
      <Label pixel className="text-[18px]" style={{ color: colors.dim }}>
        More {'\u25B6\uFE0E'}
      </Label>
    </Link>
  );
}

/** One Recently added song: a 46px cover, title and artist, and its percentage once the quiz has cleared some. */
function QuickTile({ song, queue }: { song: Song; queue: string[] }) {
  const openPlayer = useOpenPlayer();
  const { percent } = useSongFog(song.id);
  const perfect = appStore((state) => !!state.perfectRuns[song.id]);
  return (
    <button
      type="button"
      aria-label={`Play ${song.title}`}
      onClick={() => openPlayer(() => appStore.getState().startSong(song.id, queue))}
      className="flex h-[46px] min-w-0 items-center gap-2 text-left transition-[filter] active:opacity-70 hover:brightness-125"
    >
      <Cover song={getAlbum(song.albumId) ?? song} size={46} koi={perfect} />
      <span className="block min-w-0 flex-1">
        <Label lines={1} className="text-sm leading-[18px]">
          {song.title}
        </Label>
        <Label lines={1} className="text-xs leading-4" style={{ color: colors.dim }}>
          {song.artist}
        </Label>
      </span>
      {percent > 0 && <Percent percent={percent} size={16} />}
    </button>
  );
}

/** One mix: a cover from one of its songs, its title and song count. Plays every song in it, shuffled. */
function MixTile({ mix }: { mix: Mix }) {
  const openPlayer = useOpenPlayer();
  const first = getSong(mix.coverSongId);
  return (
    <button
      type="button"
      aria-label={`Play ${mix.title} mix`}
      onClick={() => openPlayer(() => appStore.getState().startShuffled(mix.songIds))}
      className="flex h-[46px] min-w-0 items-center gap-2 text-left transition-[filter] active:opacity-70 hover:brightness-125"
    >
      {first && <Cover song={getAlbum(first.albumId) ?? first} size={46} />}
      <span className="block min-w-0 flex-1">
        <Label lines={1} className="text-sm leading-[18px]">
          {mix.title}
        </Label>
        <Label lines={1} className="text-xs leading-4" style={{ color: colors.dim }}>
          {mix.songIds.length.toLocaleString()} songs
        </Label>
      </span>
    </button>
  );
}

/**
 * Home's shelves, also heading the desktop Library: Recently added as a grid of `added` quick tiles in `columns`
 * columns, the mood and genre mixes in the same grid, then the `played` most played songs that aren't perfect yet. While the first sync or lyrics scan leaves
 * both empty, the progress line stands in for them.
 */
export function HomeShelves({
  added,
  played,
  columns,
  showProgress = true,
}: {
  added: number;
  played: number;
  columns: number;
  /** The desktop Library shows sync progress under its own filters instead. */
  showProgress?: boolean;
}) {
  const shelves = useHomeShelves({ added, played });
  const progress = libraryStore((state) => state.progress);
  const recentIds = shelves.recentlyAdded.map((song) => song.id),
    playedIds = shelves.playedNotPerfect.map((song) => song.id);
  return (
    <div>
      {/* Only in place of the shelves: above them, the routine sync at launch would push them down, then back. */}
      {showProgress && progress && !shelves.recentlyAdded.length && !shelves.playedNotPerfect.length && (
        <span className="flex items-center gap-2 pt-[10px]">
          <PixelSpinner color={colors.lavender} />
          <Label className="text-sm" style={{ color: colors.dim }}>
            {progress.kind === 'sync' ? 'Syncing library' : 'Checking lyrics'}… {progress.completed.toLocaleString()} /{' '}
            {progress.total.toLocaleString()}
          </Label>
        </span>
      )}
      {shelves.recentlyAdded.length > 0 && (
        <>
          <Shelf title="Recently added" more={<More sort="added" />} />
          <div
            className="grid gap-x-[10px] gap-y-1.5"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {shelves.recentlyAdded.map((song) => (
              <QuickTile key={song.id} song={song} queue={recentIds} />
            ))}
          </div>
        </>
      )}
      {shelves.mixes.length > 0 && (
        <>
          <Shelf title="Mixes" />
          <div
            className="grid gap-x-[10px] gap-y-1.5"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {shelves.mixes.map((mix) => (
              <MixTile key={mix.id} mix={mix} />
            ))}
          </div>
        </>
      )}
      {shelves.playedNotPerfect.length > 0 && (
        <>
          <Shelf title="Played a lot, not perfect" more={<More sort="played" />} />
          {shelves.playedNotPerfect.map((song, index) => (
            <SongRow key={song.id} song={song} queue={playedIds} queueIndex={index} />
          ))}
        </>
      )}
    </div>
  );
}
