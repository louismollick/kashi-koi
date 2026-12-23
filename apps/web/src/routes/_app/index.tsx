import { useHomeNotice } from '@kashi-koi/core/data/libraryBrowse';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { colors } from '@kashi-koi/design/tokens';
import { createFileRoute, Link, Navigate, useNavigate } from '@tanstack/react-router';
import logo from '@/assets/kashikoi-logo.webp';
import { KoiCount } from '@/components/Fog';
import { harborArt } from '@/components/Harbor';
import { HomeShelves } from '@/components/HomeShelves';
import { Mascot } from '@/components/Mascot';
import { Notice } from '@/components/Notice';
import { ReviewChip } from '@/components/ReviewChip';
import { Screen } from '@/components/Screen';
import { useDueCount } from '@/components/TabBar';
import { IconButton, Tag } from '@/components/ui';
import { useIsDesktop } from '@/hooks/useIsDesktop';

export const Route = createFileRoute('/_app/')({ component: HomeScreen });

/**
 * The logo's top edge: just under the status bar in an installed web app, near the top in a browser tab. The
 * HUD grows from here so the mascot always starts 36px below the logo, whatever the status bar's height.
 */
const logoTop = 'max(calc(env(safe-area-inset-top) - 2px), 8px)';

/**
 * A harbor strip under the status bar: logo and settings over the sky, the mascot on the deck beside the
 * review chip, and the koi count (perfect runs) on the right. She holds up a koi once nothing is due, and looks at a
 * bare hook when the library didn't load (`failed`).
 */
function Hud({ failed }: { failed: boolean }) {
  const navigate = useNavigate();
  const count = useDueCount();
  const offline = settingsStore((state) => state.offlineMode);
  return (
    <div
      className="pixelated relative shrink-0 overflow-hidden bg-no-repeat"
      style={{
        height: `calc(${logoTop} + 142px)`,
        backgroundImage: `url(${harborArt('wide').src})`,
        backgroundPosition: '58% 75%',
        backgroundSize: 'auto 150%',
      }}
    >
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(180deg,#000 0,#000a 38%,transparent 70%,#000 100%)' }}
      />
      <div className="absolute right-[14px] left-3 flex items-center gap-2" style={{ top: logoTop }}>
        <img src={logo} alt="Kashi-Koi!" width={119} height={34} className="h-[34px] w-auto" />
        {offline && (
          <Link to="/settings" aria-label="Offline mode, open settings" className="ml-auto block">
            <Tag fill={colors.slate}>Offline</Tag>
          </Link>
        )}
        <span className={offline ? '' : 'ml-auto'}>
          <IconButton
            plain
            name="settings"
            size={36}
            iconScale={0.67}
            label="Settings"
            onPress={() => navigate({ to: '/settings' })}
          />
        </span>
      </div>
      <div className="absolute -bottom-3 left-0">
        <Mascot size={118} pose={failed ? 'miss' : count ? 'play' : 'catch'} />
      </div>
      <div className="absolute bottom-7 left-[104px]">
        <ReviewChip />
      </div>
      <div className="absolute right-[14px] bottom-8">
        <KoiCount />
      </div>
    </div>
  );
}

/**
 * Phone Home: the harbor HUD, then Recently added (a two-column grid) and the most played songs that aren't perfect.
 * The desktop has no separate Home: the Library, headed by the same shelves, is its home.
 */
function HomeScreen() {
  const notice = useHomeNotice();
  if (useIsDesktop()) return <Navigate to="/library" replace />;
  return (
    <Screen header={<Hud failed={notice?.kind === 'error'} />}>
      <div className="px-[14px] pb-4">
        {notice ? <Notice notice={notice} /> : <HomeShelves added={4} played={4} columns={2} />}
      </div>
    </Screen>
  );
}
