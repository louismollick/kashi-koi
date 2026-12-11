import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { colors } from '@kashi-koi/design/tokens';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import logo from '@/assets/kashikoi-logo.webp';
import { Icon } from './Icon';
import { PixelFrame } from './PixelFrame';
import { KoiCount } from './Fog';
import { ReviewChip } from './ReviewChip';
import { IconButton, Tag } from './ui';

/**
 * Library search for the whole browse column. On the Library it edits `q` in place; anywhere else (an album, Review)
 * the first key opens the Library with that search.
 */
function Search() {
  const navigate = useNavigate();
  const { onLibrary, query } = useLocation({
    select: (location) => {
      const onLibrary = location.pathname === '/library';
      const q = (location.search as { q?: unknown }).q;
      return { onLibrary, query: onLibrary && typeof q === 'string' ? q : '' };
    },
  });
  const setQuery = (q: string) =>
    navigate({ to: '/library', search: (previous) => ({ ...(onLibrary ? previous : {}), q }), replace: onLibrary });
  return (
    <PixelFrame
      fill={colors.bg}
      border={colors.track}
      className="w-full max-w-[380px]"
      contentClassName="flex items-center gap-2 px-[10px]"
    >
      <Icon name="search" size={18} color={colors.dim} />
      <input
        aria-label="Search library"
        placeholder="Search songs, albums, artists"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className="h-[38px] min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-dim"
      />
      {query && (
        <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="active:opacity-70">
          <Icon name="close" size={18} color={colors.dim} />
        </button>
      )}
    </PixelFrame>
  );
}

/**
 * The desktop's bar across the window, replacing the phone's tab bar: the logo (back to the Library, the desktop's
 * home), search, the koi count, the review chip and Settings.
 */
export function TopBar() {
  const navigate = useNavigate();
  const offline = settingsStore((state) => state.offlineMode);
  return (
    <header className="col-span-2 flex h-[60px] shrink-0 items-center gap-[18px] border-b-2 border-line px-5">
      <Link to="/library" aria-label="Library" className="block shrink-0 transition-[filter] hover:brightness-110">
        <img src={logo} alt="Kashi-Koi!" width={126} height={36} className="h-9 w-auto" />
      </Link>
      <div className="flex min-w-0 flex-1">
        <Search />
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <KoiCount />
        <ReviewChip />
        {offline && (
          <Link to="/settings" aria-label="Offline mode, open settings" className="block">
            <Tag fill={colors.slate}>Offline</Tag>
          </Link>
        )}
        <IconButton
          plain
          name="settings"
          size={40}
          iconScale={0.62}
          color={colors.lavender}
          label="Settings"
          onPress={() => navigate({ to: '/settings' })}
        />
      </div>
    </header>
  );
}
