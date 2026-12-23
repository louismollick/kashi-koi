import {
  type BrowseKind,
  type BrowseSort,
  browseKinds,
  browseSortLabels,
  browseSorts,
  newShuffleSeed,
  useHomeNotice,
  useLibraryBrowse,
} from '@kashi-koi/core/data/libraryBrowse';
import { languageOptions } from '@kashi-koi/core/lyrics/language';
import { libraryStore } from '@kashi-koi/core/store/libraryStore';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { colors } from '@kashi-koi/design/tokens';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import { Blank } from '@/components/Blank';
import { BrowseRow, browseRowHeight } from '@/components/BrowseRow';
import { HomeShelves } from '@/components/HomeShelves';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { PixelFrame } from '@/components/PixelFrame';
import { Screen } from '@/components/Screen';
import { Dropdown, IconButton, Label, PixelButton } from '@/components/ui';
import { VirtualList } from '@/components/VirtualList';
import { useIsDesktop } from '@/hooks/useIsDesktop';

const kindLabels: Record<BrowseKind, string> = {
  all: 'All',
  albums: 'Albums',
  artists: 'Artists',
  songs: 'Songs',
  playlists: 'Playlists',
};
const sortOptions = browseSorts.map((value) => ({ value, label: browseSortLabels[value] }));

// Type, sort, genre and search live in the URL, so going back from an album returns to the same list. So does the
// Shuffled sort's seed, keeping its order until the shuffle button is tapped again.
const search = z.object({
  kind: z.enum(browseKinds).catch('all').default('all'),
  sort: z.enum(browseSorts).catch('recents').default('recents'),
  seed: z.number().int().optional().catch(undefined),
  genre: z.string().catch('').default(''),
  q: z.string().catch('').default(''),
});

export const Route = createFileRoute('/_app/library/')({ validateSearch: search, component: LibraryScreen });

/** The phone's search field; the desktop's lives in the top bar. */
function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <PixelFrame fill={colors.bg} border={colors.track} contentClassName="flex items-center gap-2 px-[10px]">
      <Icon name="search" size={18} color={colors.dim} />
      <input
        aria-label="Search library"
        placeholder="Search songs, albums, artists"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className="h-10 min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-dim"
      />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="active:opacity-70">
          <Icon name="close" size={18} color={colors.dim} />
        </button>
      )}
    </PixelFrame>
  );
}

/**
 * Everything in the library in one list: type buttons (All mixes albums, artists, songs and playlists), a sort, a
 * genre and a language dropdown, then virtualized rows. On the desktop it is also the home, so Home's two shelves head
 * it until a search starts, and a library that didn't load shows only why.
 */
function LibraryScreen() {
  const { kind, sort, seed, genre, q: query } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const desktop = useIsDesktop();
  const error = libraryStore((state) => state.error);
  const { items, genres, loading, empty } = useLibraryBrowse({ query, kind, sort, seed, genre: genre || null });
  const notice = useHomeNotice(),
    failed = notice?.kind === 'error';
  // Rows that replace blank ones fade in.
  const [waited] = useState(loading);
  const language = settingsStore((state) => state.libraryLanguage);
  // Playing a song queues the songs as listed.
  const queue = useMemo(() => items.flatMap((item) => (item.kind === 'song' ? [item.id] : [])), [items]);
  const genreOptions = useMemo(
    () => [
      { value: '', label: 'All genres' },
      // A genre picked from a link stays listed even when nothing visible carries it.
      ...(genre && !genres.some(([name]) => name === genre) ? [{ value: genre, label: genre }] : []),
      ...genres.map(([name]) => ({ value: name, label: name })),
    ],
    [genres, genre],
  );
  // The language is a setting, not part of the URL: it also decides what Home, search and queues show.
  // Coral when it differs from the Japanese default, like a picked genre.
  const languageDropdown = (
    <Dropdown
      label="Language"
      value={language ?? ''}
      options={languageOptions}
      active={language !== 'ja'}
      onChange={(value) => settingsStore.getState().setLibraryLanguage(value || null)}
    />
  );
  const setSearch = (next: Partial<z.infer<typeof search>>) =>
    navigate({ search: (previous) => ({ ...previous, ...next }), replace: true });
  // Picking Shuffled, or tapping the shuffle button (even when already shuffled), deals a new random order.
  const changeSort = (value: BrowseSort) =>
    setSearch({ sort: value, seed: value === 'shuffle' ? newShuffleSeed() : undefined });
  const sortDropdown = <Dropdown label="Sort" value={sort} options={sortOptions} onChange={changeSort} />;
  // Next to Sort on the desktop; on phones the sort bar is full, so it ends the type row instead.
  const shuffleButton = (
    <IconButton
      plain
      name="shuffle"
      label="Shuffle list"
      size={28}
      iconScale={0.75}
      color={sort === 'shuffle' ? colors.coral : colors.dim}
      onPress={() => changeSort('shuffle')}
    />
  );
  const emptyList = loading ? (
    <div role="progressbar" aria-label="Loading your library">
      {[...Array(12).keys()].map((index) => (
        <div key={index} className="flex flex-col justify-center" style={{ height: browseRowHeight }}>
          <Blank index={index} cover={40} />
        </div>
      ))}
    </div>
  ) : (
    <span className="flex flex-col items-start gap-[10px] py-4">
      <Label style={{ color: colors.dim }}>{empty.text}</Label>
      {empty.clear && (
        <PixelButton
          size={18}
          onPress={() =>
            empty.clear === 'genre' ? setSearch({ genre: '' }) : settingsStore.getState().setLibraryLanguage(null)
          }
        >
          {empty.clear === 'genre' ? 'All genres' : 'All songs'}
        </PixelButton>
      )}
    </span>
  );
  return (
    <Screen>
      {!desktop && (
        <div className="px-[14px] pt-[max(env(safe-area-inset-top),12px)] pb-[10px]">
          <SearchField value={query} onChange={(q) => setSearch({ q })} />
        </div>
      )}
      {desktop && !query && !failed && (
        <div className="px-[14px]">
          <HomeShelves added={6} played={3} columns={3} />
        </div>
      )}
      <div
        hidden={desktop && failed}
        className={
          desktop
            ? 'mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-2 border-t-2 border-line px-[14px] pt-3 pb-2'
            : 'flex items-center gap-1.5 px-[14px] pb-[10px]'
        }
      >
        {browseKinds.map((value) => (
          <PixelButton key={value} on={kind === value} onPress={() => setSearch({ kind: value })}>
            {kindLabels[value]}
          </PixelButton>
        ))}
        {!desktop && <span className="ml-auto">{shuffleButton}</span>}
        {desktop && (
          <span className="ml-auto flex flex-wrap items-center justify-end gap-x-[14px] gap-y-2">
            <span className="flex items-center gap-1.5">
              {sortDropdown}
              {shuffleButton}
            </span>
            <Dropdown
              label="Genre"
              value={genre}
              options={genreOptions}
              active={!!genre}
              onChange={(value) => setSearch({ genre: value })}
            />
            {languageDropdown}
          </span>
        )}
      </div>
      {!desktop && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y-2 border-line px-[14px] py-[7px]">
          {sortDropdown}
          <Dropdown
            label="Genre"
            value={genre}
            options={genreOptions}
            active={!!genre}
            onChange={(value) => setSearch({ genre: value })}
          />
          {languageDropdown}
        </div>
      )}
      <div className="px-[14px] pt-1 pb-4">
        {error && !failed && (
          <Label className="block py-2 text-sm" style={{ color: colors.red }}>
            {error}
          </Label>
        )}
        {failed ? (
          <Notice notice={notice} />
        ) : items.length === 0 ? (
          emptyList
        ) : (
          <div className={waited ? 'reveal' : undefined}>
            <VirtualList
              items={items}
              rowHeight={browseRowHeight}
              renderItem={(item) => <BrowseRow item={item} queue={queue} kinds={kind === 'all'} />}
            />
          </div>
        )}
      </div>
    </Screen>
  );
}
