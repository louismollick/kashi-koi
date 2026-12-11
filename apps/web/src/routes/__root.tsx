import { createRootRoute, Link, Outlet } from '@tanstack/react-router';
import { Label } from '@/components/ui';
import { useSessionLifecycle } from '@/useSessionLifecycle';

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: () => (
    <div className="flex h-dvh flex-col items-center justify-center gap-3">
      <Label pixel className="text-[29px]">
        Not found
      </Label>
      <Link to="/" className="text-coral">
        Back to Home
      </Link>
    </div>
  ),
});

function Root() {
  useSessionLifecycle();
  // Fades up from the loading screen's black, so art still loading in the first frames never pops in.
  return (
    <div className="h-full motion-safe:animate-[app-in_250ms_ease-out]">
      <Outlet />
    </div>
  );
}
