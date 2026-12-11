import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  scrollRestoration: true,
  // A short cross-fade between screens (index.css times it). Search, sort and filter changes stay instant.
  defaultViewTransition: { types: ({ pathChanged }) => (pathChanged ? ['screen'] : false) },
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
