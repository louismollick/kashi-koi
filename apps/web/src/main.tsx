import '@fontsource/dotgothic16/400.css';
import '@fontsource/jersey-15/400.css';
import './styles/index.css';
import { sessionStore } from '@kashi-koi/core/navidrome/session';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { boot } from './boot';
import { router } from './router';

// Sign-in and sign-out re-run the route guards, which redirect between /login and the app.
sessionStore.subscribe((state, previous) => {
  if (state.session !== previous.session) void router.invalidate();
});

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');
// index.html's loading screen shows until the saved state is loaded, like the iOS app's loading screen.
void boot().then(() => {
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
});
