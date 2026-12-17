import { useEffect, useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font } from '@/constants/theme';
import { type SongLanguage, songLanguageLabels } from '@kashi-koi/core/lyrics/language';
import { libraryStore } from '@kashi-koi/core/store/libraryStore';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import {
  type BrowseKind,
  type BrowseSort,
  browseKinds,
  browseSortLabels,
  browseSorts,
  newShuffleSeed,
  useLibraryBrowse,
} from '@kashi-koi/core/data/libraryBrowse';
import { PixelFrame } from '@/components/PixelFrame';
import { BrowseRow } from '@/components/BrowseRow';
import { HiddenSongsRow } from '@/components/HiddenSongsRow';
import { Icon } from '@/components/Icon';
import { PixelSpinner } from '@/components/PixelSpinner';
import { Dropdown, IconButton, Label, PixelButton, styles } from '@/components/ui';

const kindLabels: Record<BrowseKind, string> = {
  all: 'All',
  albums: 'Albums',
  artists: 'Artists',
  songs: 'Songs',
  playlists: 'Playlists',
};
const kindNouns: Record<BrowseKind, string> = {
  all: 'matches',
  albums: 'albums',
  artists: 'artists',
  songs: 'songs',
  playlists: 'playlists',
};
const sortOptions = browseSorts.map((value) => ({ value, label: browseSortLabels[value] }));

/**
 * Everything in the library in one recycled list: search, type buttons (All mixes albums, artists, songs and
 * playlists), a sort, a genre and a language dropdown. Home's "More ▶" links open it with `kind` and `sort` params.
 */
export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ kind?: BrowseKind; sort?: BrowseSort; at?: string }>();
  const [kind, setKind] = useState<BrowseKind>(params.kind ?? 'all'),
    [sort, setSort] = useState<BrowseSort>(params.sort ?? 'recents'),
    // The Shuffled sort's order holds until it is picked or the shuffle button is tapped again.
    [seed, setSeed] = useState(newShuffleSeed),
    [genre, setGenre] = useState(''),
    [query, setQuery] = useState('');
  // A "More ▶" link into an already mounted Library switches it to that shelf's list, unfiltered. `at` changes on
  // every tap, so the same link works again after the list was changed by hand.
  useEffect(() => {
    if (!params.at) return;
    if (params.kind) setKind(params.kind);
    if (params.sort) setSort(params.sort);
    setGenre('');
    setQuery('');
  }, [params.at, params.kind, params.sort]);
  const progress = libraryStore((state) => state.progress),
    error = libraryStore((state) => state.error),
    synced = libraryStore((state) => state.songs.length > 0);
  const { items, genres, languages, hidden } = useLibraryBrowse({ query, kind, sort, seed, genre: genre || null });
  const language = settingsStore((state) => state.libraryLanguage);
  const changeSort = (value: BrowseSort) => {
    if (value === 'shuffle') setSeed(newShuffleSeed());
    setSort(value);
  };
  // Playing a song queues the songs as listed.
  const queue = useMemo(() => items.flatMap((item) => (item.kind === 'song' ? [item.id] : [])), [items]);
  const genreOptions = useMemo(
    () => [
      { value: '', label: 'All genres' },
      // The picked genre stays listed even when a search leaves none of its songs.
      ...(genre && !genres.some(([name]) => name === genre) ? [{ value: genre, label: genre }] : []),
      ...genres.map(([name]) => ({ value: name, label: name })),
    ],
    [genres, genre],
  );
  // The language is a setting: it also decides what Home, search and queues show.
  const languageOptions = useMemo(
    (): { value: SongLanguage | ''; label: string }[] => [
      { value: '', label: 'All languages' },
      ...(language && !languages.some(([name]) => name === language)
        ? [{ value: language, label: songLanguageLabels[language] }]
        : []),
      ...languages.map(([name]) => ({ value: name, label: songLanguageLabels[name] })),
    ],
    [languages, language],
  );
  // While a sync or lyrics scan runs, an empty unfiltered list is still loading: the lyric filters hide songs
  // until their lyrics are checked.
  const empty =
    progress && !query && !genre ? (
      <View style={[styles.row, { paddingVertical: 16 }]}>
        <PixelSpinner />
        <Label muted>Loading your library</Label>
      </View>
    ) : genre ? (
      <View style={{ alignItems: 'flex-start', gap: 10, paddingVertical: 16 }}>
        <Label style={{ color: colors.dim }}>
          No {kindNouns[kind]} in {genre}
        </Label>
        <PixelButton size={18} onPress={() => setGenre('')}>
          All genres
        </PixelButton>
      </View>
    ) : (
      <Label style={{ color: colors.dim, paddingVertical: 16 }}>
        {query ? 'No matches' : kind === 'playlists' ? 'No playlists' : 'No visible songs'}
      </Label>
    );
  return (
    <View style={[styles.page, { paddingTop: insets.top + 4 }]}>
      <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
        <PixelFrame
          fill={colors.bg}
          border={colors.track}
          contentStyle={[styles.row, { gap: 8, paddingHorizontal: 10 }]}
        >
          <Icon name="search" size={18} color={colors.dim} />
          <TextInput
            accessibilityLabel="Search library"
            value={query}
            onChangeText={setQuery}
            placeholder="Search songs, albums, artists"
            placeholderTextColor={colors.dim}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            style={{ flex: 1, height: 40, color: colors.text, fontSize: 15, ...font('body') }}
          />
        </PixelFrame>
      </View>
      <View style={[styles.row, { gap: 6, paddingHorizontal: 14, paddingBottom: 10 }]}>
        {browseKinds.map((value) => (
          <PixelButton key={value} on={kind === value} onPress={() => setKind(value)}>
            {kindLabels[value]}
          </PixelButton>
        ))}
        {/* The sort bar below is full on phones, so shuffle ends this row. */}
        <View style={{ marginLeft: 'auto' }}>
          <IconButton
            plain
            name="shuffle"
            label="Shuffle list"
            size={28}
            iconScale={0.75}
            color={sort === 'shuffle' ? colors.coral : colors.dim}
            onPress={() => changeSort('shuffle')}
          />
        </View>
      </View>
      <View
        style={[
          styles.row,
          {
            flexWrap: 'wrap',
            columnGap: 16,
            rowGap: 4,
            paddingHorizontal: 14,
            paddingVertical: 7,
            borderTopWidth: 2,
            borderBottomWidth: 2,
            borderColor: colors.line,
          },
        ]}
      >
        <Dropdown label="Sort" value={sort} options={sortOptions} onChange={changeSort} />
        <Dropdown label="Genre" value={genre} options={genreOptions} active={!!genre} onChange={setGenre} />
        {/* Coral when it differs from the Japanese default, like a picked genre. */}
        <Dropdown
          label="Language"
          value={language ?? ''}
          options={languageOptions}
          active={language !== 'ja'}
          onChange={(value) => settingsStore.getState().setLibraryLanguage(value || null)}
        />
      </View>
      <FlashList
        data={items}
        keyExtractor={(item) => `${item.kind}:${item.id}`}
        getItemType={(item) => item.kind}
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 16 }}
        ListHeaderComponent={
          <>
            {progress && synced && (
              <Label style={{ fontSize: 14, color: colors.dim, paddingVertical: 8 }}>
                {progress.kind === 'sync' ? 'Syncing library' : 'Checking lyrics'}…{' '}
                {progress.completed.toLocaleString()} / {progress.total.toLocaleString()}
              </Label>
            )}
            {error && <Label style={{ fontSize: 14, color: colors.red, paddingVertical: 8 }}>{error}</Label>}
            <HiddenSongsRow count={hidden} kind={kind === 'playlists' ? 'playlists' : 'songs'} />
          </>
        }
        ListEmptyComponent={empty}
        renderItem={({ item }) => <BrowseRow item={item} queue={queue} kinds={kind === 'all'} />}
      />
    </View>
  );
}
