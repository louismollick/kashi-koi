import type { BrowseItem } from '@kashi-koi/core/data/libraryBrowse';
import { colors } from '@kashi-koi/design/tokens';
import { Link } from '@tanstack/react-router';
import { memo } from 'react';
import { openMenuAtPointer } from '@/lib/songMenu';
import { Cover } from './Cover';
import { SongRow, songRowHeight } from './SongRow';
import { Label } from './ui';

/** Every Library row has the song row's height, so the list virtualizes without measuring. */
export const browseRowHeight = songRowHeight;

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/**
 * One Library row: a song plays (queueing `queue`, the songs as listed); an album, artist or playlist opens its page.
 * In the mixed `All` list (`kinds`) the subtitle starts with what the row is.
 */
export const BrowseRow = memo(function BrowseRow({
  item,
  queue,
  kinds,
}: {
  item: BrowseItem;
  queue: string[];
  kinds: boolean;
}) {
  if (item.kind === 'song')
    return (
      <SongRow
        song={item.song}
        queue={queue}
        queueIndex={queue.indexOf(item.id)}
        subtitle={kinds ? `Song · ${item.song.artist}` : undefined}
      />
    );
  const [title, detail, cover] =
    item.kind === 'album'
      ? [item.album.title, item.album.artist, item.album]
      : item.kind === 'artist'
        ? [item.artist.name, plural(item.albums, 'album'), item.artist]
        : [item.playlist.name, plural(item.count, 'song'), item.playlist];
  const kindLabel = { album: 'Album', artist: 'Artist', playlist: 'Playlist' }[item.kind];
  const link =
    item.kind === 'album'
      ? ({ to: '/library/album/$id', params: { id: item.id } } as const)
      : item.kind === 'artist'
        ? ({ to: '/library/artist/$id', params: { id: item.id } } as const)
        : ({ to: '/library/playlist/$id', params: { id: item.id } } as const);
  return (
    <Link
      {...link}
      aria-label={`Open ${kindLabel.toLowerCase()} ${title}`}
      onContextMenu={
        item.kind === 'playlist' ? undefined : (event) => openMenuAtPointer(event, { kind: item.kind, id: item.id })
      }
      className="flex items-center gap-[10px] transition-[filter] active:opacity-70 hover:brightness-125"
      style={{ height: browseRowHeight }}
    >
      <Cover song={cover} size={40} />
      <span className="block min-w-0 flex-1">
        <Label lines={1} className="text-[15px] leading-[19px]">
          {title}
        </Label>
        <Label lines={1} className="text-xs leading-4" style={{ color: colors.dim }}>
          {kinds ? `${kindLabel} · ${detail}` : detail}
        </Label>
      </span>
    </Link>
  );
});
