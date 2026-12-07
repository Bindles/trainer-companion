/// <reference types="vite/client" />
import { createRoot } from 'react-dom/client';
import App from './src/App';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);

// The build ships a service worker that precaches the shell and every screen
// chunk, so a repeat visit paints without re-downloading the app. Registering
// after `load` keeps that download off the first paint, and dev never sees it:
// Vite's module graph must not be served from a stale cache.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    },
    { once: true },
  );
}
