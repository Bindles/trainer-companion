type Boss = {
  name: string;
  type1: string;
  type2: string;
  tier: number;
  cp: number;
  startsAt: number;
  endsAt: number;
};

type GameEvent = {
  name: string;
  startsAt: number;
  endsAt: number;
  bonuses: string[];
};

type Form = [dex: number, nameEn: string, nameJa: string, type1: string, type2: string];

type Payload = {
  meta: {
    sampleRotation: boolean;
    counts: { forms: number; moves: number; bosses: number; events: number; cups: number };
  };
  bosses: Boss[];
  events: GameEvent[];
  forms: Form[];
};

const app = document.getElementById('app');
const esc = (value: string) =>
  value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
const title = (value: string) => value.replace(/(^|[-_ ])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function boot(data: Payload): void {
  if (!app) return;
  const counts = data.meta.counts;

  app.innerHTML = `
    <header class="head">
      <div class="mark">TN</div>
      <div>
        <h1>Trainer Now</h1>
        <p>${esc(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }))} · local</p>
      </div>
      <div class="live"><i></i>${data.meta.sampleRotation ? 'Sample' : 'Live'}</div>
    </header>
    <main>
      <div class="stats">
        <div class="stat"><b>${counts.forms.toLocaleString()}</b><span>Forms</span></div>
        <div class="stat"><b>${counts.bosses}</b><span>Bosses</span></div>
        <div class="stat"><b>${counts.events}</b><span>Events</span></div>
        <div class="stat"><b>${counts.cups}</b><span>Cups</span></div>
      </div>

      <h2>${data.meta.sampleRotation ? 'Sample raid rotation' : 'In raids now'}</h2>
      ${data.bosses
        .map(
          (boss) => `<div class="card">
            <h3>${esc(title(boss.name))}</h3>
            <div class="meta">Tier ${boss.tier} · CP ${boss.cp.toLocaleString()} · ${esc(title(boss.type1))}${boss.type2 ? ' / ' + esc(title(boss.type2)) : ''}</div>
            <span class="pill">${day(boss.startsAt)} – ${day(boss.endsAt)}</span>
          </div>`,
        )
        .join('')}

      <h2>Events</h2>
      ${data.events
        .map(
          (event) => `<div class="card event">
            <h3>${esc(event.name)}</h3>
            <div class="meta">${day(event.startsAt)} – ${day(event.endsAt)}</div>
            <div class="meta">${esc(event.bonuses.join(' · '))}</div>
          </div>`,
        )
        .join('')}

      <h2>Find a Pokémon</h2>
      <input class="search" id="search" type="search" inputmode="search" placeholder="Name, Japanese name, or dex number" autocomplete="off" />
      <div id="results" class="results" aria-live="polite">
        <div class="empty">Type to search ${counts.forms.toLocaleString()} forms.</div>
      </div>
      <div class="foot">Read-only speed prototype. The full collection lives in Trainer Companion.</div>
    </main>`;

  const search = document.getElementById('search') as HTMLInputElement | null;
  const results = document.getElementById('results');
  const show = (query: string) => {
    if (!results) return;
    const q = query.trim().toLowerCase();
    if (!q) {
      results.innerHTML = `<div class="empty">Type to search ${counts.forms.toLocaleString()} forms.</div>`;
      return;
    }
    const hits = data.forms
      .filter((form) => form[1].toLowerCase().includes(q) || form[2].includes(q) || String(form[0]) === q)
      .slice(0, 10);
    results.innerHTML = hits.length
      ? hits
          .map(
            (form) =>
              `<div class="result"><b>${esc(title(form[1]))}</b><span>#${form[0]} · ${esc(title(form[3]))}${form[4] ? ' / ' + esc(title(form[4])) : ''}</span></div>`,
          )
          .join('')
      : '<div class="empty">No match in this bundle.</div>';
  };
  search?.addEventListener('input', () => show(search.value));

  requestAnimationFrame(() => {
    document.documentElement.dataset.ready = '1';
    performance.mark?.('tn:ready');
    window.dispatchEvent(new Event('tn:ready'));
  });
}

(async () => {
  performance.mark?.('tn:entry');
  const inline = (window as Window & { __TN_CATALOGUE__?: Promise<string> }).__TN_CATALOGUE__;
  const pending =
    inline ??
    fetch('/now.json', { credentials: 'omit' }).then((response) => {
      if (!response.ok) throw new Error(`now.json ${response.status}`);
      return response.text();
    });
  performance.mark?.('tn:catalogue');
  boot(JSON.parse(await pending) as Payload);
})().catch((error) => {
  if (app) app.innerHTML = `<div class="boot"><h1>Could not load</h1><p>${esc(String(error))}</p></div>`;
});

// Repeat opens should cost no network. Register after the first usable frame,
// not on `load`: the precache must not compete with the payload.
if ('serviceWorker' in navigator) {
  const register = () => {
    window.setTimeout(() => {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }, 0);
  };
  if (document.documentElement.dataset.ready === '1') register();
  else window.addEventListener('tn:ready', register, { once: true });
}
