import { useMemo } from 'react';
import { FlatList, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMix } from '@kashi-koi/core/data/libraryBrowse';
import { getAlbum, getSong } from '@kashi-koi/core/store/libraryStore';
import { appStore } from '@kashi-koi/core/store/appStore';
import { Cover } from '@/components/Cover';
import { ScreenHeader } from '@/components/Header';
import { PlayButtons } from '@/components/PlayButtons';
import { SongRow } from '@/components/SongRow';
import { Label, styles } from '@/components/ui';

/** A Home mix: its cover, Play/Shuffle, and its songs newest first, so you can see what a mix holds before playing it. */
export default function MixDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const mix = useMix(id);
  const cover = mix && getSong(mix.coverSongId);
  const { tracks, minutes } = useMemo(() => {
    const tracks = (mix?.songIds ?? []).map((songId) => getSong(songId)!);
    return { tracks, minutes: Math.round(tracks.reduce((total, song) => total + song.duration, 0) / 60) };
  }, [mix]);
  if (!mix)
    return (
      <View style={styles.page}>
        <ScreenHeader title="Mix" />
        <Label muted style={{ padding: 16 }}>
          Mix not found
        </Label>
      </View>
    );
  return (
    <View style={styles.page}>
      <ScreenHeader />
      <FlatList
        data={tracks}
        keyExtractor={(song) => song.id}
        contentContainerStyle={styles.content}
        renderItem={({ item }) => <SongRow song={item} queue={mix.songIds} from={`mix:${mix.id}`} />}
        ListHeaderComponent={
          <View style={{ gap: 16 }}>
            <View style={{ alignItems: 'center' }}>
              {cover && <Cover song={getAlbum(cover.albumId) ?? cover} size={Math.min(236, width - 64)} />}
            </View>
            <View style={{ gap: 4 }}>
              <Label style={styles.title}>{mix.title}</Label>
              <Label muted style={{ fontSize: 13 }}>
                {tracks.length.toLocaleString()} songs · {minutes} min
              </Label>
            </View>
            <PlayButtons
              noun="mix"
              disabled={!tracks.length}
              start={(shuffle) =>
                shuffle
                  ? appStore.getState().startShuffled(mix.songIds, `mix:${mix.id}`)
                  : appStore.getState().startSong(mix.songIds[0]!, mix.songIds, undefined, `mix:${mix.id}`)
              }
            />
          </View>
        }
      />
    </View>
  );
}
