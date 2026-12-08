/// <reference types="vite/client" />
import './src/perf/entryMark.web';
import { createRoot } from 'react-dom/client';
import App from './src/App';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);

// The build ships a service worker that precaches the shell and every screen
// chunk, so a repeat visit paints without re-downloading the app. Register only
// after the app says it is usable: with a static boot shell, `load` can fire
// while the catalogue and entry are still arriving, and the precache would then
// compete with the first startup. Dev never sees it: Vite's module graph must
// not be served from a stale cache.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let requested = false;
  const register = () => {
    if (requested) return;
    requested = true;
    const idle = window.requestIdleCallback;
    if (typeof idle === 'function') {
      idle(() => void navigator.serviceWorker.register('/sw.js').catch(() => undefined), {
        timeout: 4_000,
      });
    } else {
      window.setTimeout(() => {
        void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
      }, 1_000);
    }
  };

  if (document.documentElement.dataset.appReady === '1') register();
  else {
    window.addEventListener('trainer-app-ready', register, { once: true });
    // A recovery screen or a loading error never dispatches app-ready; still
    // install the offline shell once the page has had time to settle.
    window.setTimeout(register, 6_000);
  }
}
