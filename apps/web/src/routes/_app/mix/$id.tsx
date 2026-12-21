import { useMix } from '@kashi-koi/core/data/libraryBrowse';
import { appStore } from '@kashi-koi/core/store/appStore';
import { getAlbum, getSong } from '@kashi-koi/core/store/libraryStore';
import { createFileRoute } from '@tanstack/react-router';
import { useMemo } from 'react';
import { Cover } from '@/components/Cover';
import { DetailHeader } from '@/components/DetailHeader';
import { ScreenHeader } from '@/components/Header';
import { PlayButtons } from '@/components/PlayButtons';
import { Screen } from '@/components/Screen';
import { SongRow, songRowHeight } from '@/components/SongRow';
import { Label } from '@/components/ui';
import { VirtualList } from '@/components/VirtualList';
import { useIsDesktop } from '@/hooks/useIsDesktop';

export const Route = createFileRoute('/_app/mix/$id')({ component: MixDetailScreen });

/** A Home mix: its cover, Play/Shuffle, and its songs newest first, so you can see what a mix holds before playing it. */
function MixDetailScreen() {
  const { id } = Route.useParams();
  const desktop = useIsDesktop();
  const mix = useMix(id);
  const cover = mix && getSong(mix.coverSongId);
  const { tracks, minutes } = useMemo(() => {
    const tracks = (mix?.songIds ?? []).map((songId) => getSong(songId)!);
    return { tracks, minutes: Math.round(tracks.reduce((total, song) => total + song.duration, 0) / 60) };
  }, [mix]);
  if (!mix)
    return (
      <Screen header={<ScreenHeader title="Mix" />}>
        <Label muted className="block p-4">
          Mix not found
        </Label>
      </Screen>
    );
  return (
    <Screen header={<ScreenHeader />}>
      <div className="flex flex-col gap-4 p-4">
        <DetailHeader artwork={cover && <Cover song={getAlbum(cover.albumId) ?? cover} size={desktop ? 200 : 236} />}>
          <div className="flex flex-col gap-1">
            <Label className="block text-[22px] leading-7 font-bold">{mix.title}</Label>
            <Label muted className="block text-[13px]">
              {tracks.length.toLocaleString()} songs · {minutes} min
            </Label>
          </div>
          <PlayButtons
            noun="mix"
            disabled={!tracks.length}
            start={(shuffle) =>
              shuffle
                ? appStore.getState().startShuffled(mix.songIds, `mix:${mix.id}`)
                : appStore.getState().startSong(mix.songIds[0]!, mix.songIds, undefined, `mix:${mix.id}`)
            }
          />
        </DetailHeader>
        <VirtualList
          items={tracks}
          rowHeight={songRowHeight}
          renderItem={(song) => <SongRow song={song} queue={mix.songIds} from={`mix:${mix.id}`} />}
        />
      </div>
    </Screen>
  );
}
