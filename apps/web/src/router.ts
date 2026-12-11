import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  scrollRestoration: true,
  // A short cross-fade between screens (index.css times it). Search, sort and filter changes stay instant, which
  // needs view transition types: without them TanStack would fade every URL change, so those browsers get none. The
  // first route has no `fromLocation`; the app fades in on its own (routes/__root.tsx).
  defaultViewTransition: globalThis.CSS?.supports('selector(:active-view-transition-type(a))')
    ? { types: ({ fromLocation, pathChanged }) => (fromLocation && pathChanged ? ['screen'] : false) }
    : false,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
