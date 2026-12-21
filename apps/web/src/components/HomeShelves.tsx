import type { ReactNode } from 'react';
import { type BrowseSort, useHomeShelves } from '@kashi-koi/core/data/libraryBrowse';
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
import { Label, Shelf } from './ui';

/**
 * "More ▶": opens the Library list a shelf comes from (songs, or playlists for the mixes), sorted the way the shelf
 * is. U+FE0E keeps iOS from drawing the arrow as an emoji.
 */
function More({ kind = 'songs', sort }: { kind?: 'songs' | 'playlists'; sort: BrowseSort }) {
  return (
    <Link
      to="/library"
      search={{ kind, sort, genre: '', q: '' }}
      className="block transition-[filter] hover:brightness-150"
    >
      <Label pixel className="text-[18px]" style={{ color: colors.dim }}>
        More {'\u25B6\uFE0E'}
      </Label>
    </Link>
  );
}

/** One shelf song: a 46px cover, title and artist, and its percentage once the quiz has cleared some. */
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

/** One mix: a cover from one of its songs, its title and song count. Opens the mix's page. */
function MixTile({ mix }: { mix: Mix }) {
  const first = getSong(mix.coverSongId);
  return (
    <Link
      to="/mix/$id"
      params={{ id: mix.id }}
      aria-label={`${mix.title} mix`}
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
    </Link>
  );
}

/** A shelf's tiles in `columns` equal columns. */
function Grid({ columns, children }: { columns: number; children: ReactNode }) {
  return (
    <div className="grid gap-x-[10px] gap-y-1.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {children}
    </div>
  );
}

/**
 * Home's shelves, also heading the desktop Library, each a grid of quick tiles in `columns` columns: the `added`
 * newest songs, the mood and genre mixes, then the `played` most played songs that aren't perfect yet. Home's counts
 * keep all three on one phone screen. While the first sync or lyrics scan leaves the song shelves empty, the
 * progress line stands in for them.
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
          <Grid columns={columns}>
            {shelves.recentlyAdded.map((song) => (
              <QuickTile key={song.id} song={song} queue={recentIds} />
            ))}
          </Grid>
        </>
      )}
      {shelves.mixes.length > 0 && (
        <>
          <Shelf title="Mixes" more={<More kind="playlists" sort="recents" />} />
          <Grid columns={columns}>
            {shelves.mixes.map((mix) => (
              <MixTile key={mix.id} mix={mix} />
            ))}
          </Grid>
        </>
      )}
      {shelves.playedNotPerfect.length > 0 && (
        <>
          <Shelf title="Played a lot, not perfect" more={<More sort="played" />} />
          <Grid columns={columns}>
            {shelves.playedNotPerfect.map((song) => (
              <QuickTile key={song.id} song={song} queue={playedIds} />
            ))}
          </Grid>
        </>
      )}
    </div>
  );
}
