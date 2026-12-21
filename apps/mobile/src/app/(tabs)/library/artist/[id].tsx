import { useMemo } from 'react';
import { FlatList, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { getArtist, libraryStore } from '@kashi-koi/core/store/libraryStore';
import { syncedIds, useLibraryFilters } from '@kashi-koi/core/data/libraryVisibility';
import { artistPage } from '@kashi-koi/core/data/libraryBrowse';
import { appStore } from '@kashi-koi/core/store/appStore';
import { AlbumTile } from '@/components/AlbumTile';
import { HiddenSongsRow } from '@/components/HiddenSongsRow';
import { Cover } from '@/components/Cover';
import { DownloadButton } from '@/components/DownloadButton';
import { PlayButtons } from '@/components/PlayButtons';
import { ScreenHeader } from '@/components/Header';
import { Label, SectionHeader, styles } from '@/components/ui';

/** Artist artwork, Play/Shuffle for every visible song, and a grid of that artist's albums. */
export default function ArtistDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const songs = libraryStore((state) => state.songs),
    albums = libraryStore((state) => state.albums);
  const filters = useLibraryFilters();
  const artist = getArtist(id);
  // Visibility reads each song's lyrics, which only change with `songs`, so recompute only when the library or filters change.
  const {
    albums: artistAlbums,
    albumCounts,
    synced,
    hiddenCount,
  } = useMemo(
    () => ({ ...artistPage(id, filters, { songs, albums }), synced: syncedIds(songs) }),
    [id, songs, albums, filters],
  );
  if (!artist)
    return (
      <View style={styles.page}>
        <ScreenHeader title="Artist" />
        <Label muted style={{ padding: 16 }}>
          Artist not found
        </Label>
      </View>
    );
  const size = (width - 56) / 3;
  return (
    <View style={styles.page}>
      <ScreenHeader right={<DownloadButton target={{ kind: 'artist', id: artist.id }} />} />
      <FlatList
        data={artistAlbums}
        numColumns={3}
        columnWrapperStyle={{ gap: 12 }}
        keyExtractor={(album) => album.id}
        contentContainerStyle={styles.content}
        renderItem={({ item }) => (
          <AlbumTile
            album={item}
            size={size}
            count={albumCounts.get(item.id) ?? 0}
            noLyrics={!filters.hideUnsynced && !synced.albums.has(item.id)}
          />
        )}
        ListHeaderComponent={
          <View style={{ gap: 16, paddingBottom: 16 }}>
            <View style={{ alignItems: 'center', gap: 12 }}>
              <Cover song={artistAlbums[0] ?? artist} size={184} />
              <Label style={styles.title}>{artist.name}</Label>
              <Label muted style={{ fontSize: 13 }}>
                {artistAlbums.length} {artistAlbums.length === 1 ? 'album' : 'albums'}
              </Label>
            </View>
            <PlayButtons
              noun="artist"
              disabled={!artistAlbums.length}
              start={(shuffle) => appStore.getState().startArtist(artist.id, shuffle)}
            />
            <SectionHeader title="Albums" />
          </View>
        }
        ListFooterComponent={<HiddenSongsRow count={hiddenCount} />}
      />
    </View>
  );
}
