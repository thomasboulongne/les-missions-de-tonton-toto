// Styles load first, in this order: Radix's base styles, the fonts, the
// global styles, then (through App) each component's CSS module. A later rule
// beats an earlier one of the same weight, so the app's own styles must come
// after Radix's, or Radix silently undoes them (e.g. `.rt-Box{display:block}`
// over a module's `display:flex`).
import "@radix-ui/themes/styles.css";
import "@fontsource/andika/latin-400.css";
import "@fontsource/andika/latin-700.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "@fontsource/saira-stencil-one/latin-400.css";
import "./styles/global.css";
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { getAppUser, startPath } from './lib/appUser';
import { isNativeApp } from './lib/platform';

// Thomas's copy of the Android or iOS app opens on the admin page (the apps
// always start on the home page).
if (isNativeApp() && window.location.pathname === '/') {
  const path = startPath(getAppUser());
  if (path !== '/') window.history.replaceState(null, '', path);
}

// The service worker makes the website installable, works offline and shows
// its push notifications. The Android and iOS apps have their own
// notifications and always load the latest version of the site, so they do
// without (iOS would not run one anyway).
if ('serviceWorker' in navigator && !isNativeApp()) {
  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch((error) => console.warn('Service worker not registered:', error));
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
