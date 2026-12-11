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
/**
 * Both pixel faces, so the first frame isn't drawn in a fallback font that then swaps and reflows. Capped, like the
 * iOS app: a font that fails or stalls falls back rather than holding the loading screen.
 */
const fonts = Promise.race([
  // The kana sample pulls DotGothic16's kana subset too, not just Latin, for Japanese titles and lyrics.
  Promise.all([document.fonts.load("15px 'DotGothic16'", 'aあア'), document.fonts.load("16px 'Jersey 15'")]).catch(
    () => {},
  ),
  new Promise((resolve) => setTimeout(resolve, 2000)),
]);

// index.html's loading screen shows until the saved state and fonts are loaded, like the iOS app's loading screen.
void Promise.all([boot(), fonts]).then(() => {
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
});
