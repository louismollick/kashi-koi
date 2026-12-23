import { type ReactNode, useState } from 'react';
import { type BrowseSort, type HomeShelf, useHomeShelves } from '@kashi-koi/core/data/libraryBrowse';
import type { Mix } from '@kashi-koi/core/data/mixes';
import { appStore } from '@kashi-koi/core/store/appStore';
import { getAlbum, getSong } from '@kashi-koi/core/store/libraryStore';
import type { Song } from '@kashi-koi/core/types/domain';
import { colors } from '@kashi-koi/design/tokens';
import { Link } from '@tanstack/react-router';
import { useOpenPlayer } from '@/hooks/useOpenPlayer';
import { cn } from '@/lib/cn';
import { Blank } from './Blank';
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

/**
 * One titled shelf in `columns` equal columns. While its songs load it holds its place with blank tiles, and with the
 * spinner instead of "More ▶" if it is the first one waiting.
 */
function Tiles<T extends { id: string }>({
  title,
  shelf,
  columns,
  busy,
  more,
  tile,
}: {
  title: string;
  shelf: HomeShelf<T>;
  columns: number;
  busy: boolean;
  more: ReactNode;
  tile: (item: T) => ReactNode;
}) {
  // Only tiles that replace blank ones fade in, not a Home opened with its shelves ready.
  const [waited] = useState(shelf.waiting);
  const count = shelf.waiting ? shelf.slots : shelf.items.length;
  if (!count) return null;
  return (
    <section aria-label={title} aria-busy={shelf.waiting}>
      <Shelf title={title} more={shelf.waiting ? busy && <PixelSpinner color={colors.lavender} /> : more} />
      <div
        key={String(shelf.waiting)}
        className={cn('grid gap-x-[10px] gap-y-1.5', waited && !shelf.waiting && 'reveal')}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {shelf.waiting
          ? [...Array(count).keys()].map((index) => <Blank key={index} index={index} cover={46} />)
          : shelf.items.map(tile)}
      </div>
    </section>
  );
}

/**
 * Home's shelves, also heading the desktop Library, each a grid of quick tiles in `columns` columns: the `added`
 * newest songs, the mood and genre mixes, then the `played` most played songs that aren't perfect yet. Home's counts
 * keep all three on one phone screen.
 */
export function HomeShelves({ added, played, columns }: { added: number; played: number; columns: number }) {
  const { recentlyAdded, mixes, playedNotPerfect } = useHomeShelves({ added, played });
  const recentIds = recentlyAdded.items.map((song) => song.id),
    playedIds = playedNotPerfect.items.map((song) => song.id);
  const first = [recentlyAdded, mixes, playedNotPerfect].find((shelf) => shelf.waiting && shelf.slots);
  return (
    <div>
      <Tiles
        title="Recently added"
        shelf={recentlyAdded}
        columns={columns}
        busy={first === recentlyAdded}
        more={<More sort="added" />}
        tile={(song) => <QuickTile key={song.id} song={song} queue={recentIds} />}
      />
      <Tiles
        title="Mixes"
        shelf={mixes}
        columns={columns}
        busy={first === mixes}
        more={<More kind="playlists" sort="recents" />}
        tile={(mix) => <MixTile key={mix.id} mix={mix} />}
      />
      <Tiles
        title="Played a lot, not perfect"
        shelf={playedNotPerfect}
        columns={columns}
        busy={first === playedNotPerfect}
        more={<More sort="played" />}
        tile={(song) => <QuickTile key={song.id} song={song} queue={playedIds} />}
      />
    </div>
  );
}
