/// <reference types="vite/client" />
import type { Catalogue } from '@pt/engine';
import catalogueUrl from '../../assets/bundle.v1.json?url';

/**
 * The web catalogue is its own asset, not part of the entry chunk.
 *
 * Inlined, the ~650 KB JSON was parsed as JavaScript on every launch. As an
 * asset it is fetched once, cached by the service worker, and parsed as data.
 * The build also emits `bundle.v1-<hash>.json.br`; a host that serves
 * precompressed variants sends it with `Content-Encoding: br` (~61 KiB against
 * ~83 KiB gzipped), which the browser decodes natively.
 *
 * Vite content-hashes the URL, so a deploy ships a new name and no cache can
 * serve yesterday's catalogue against today's code.
 */
const SCHEMA_VERSION = 1;

declare global {
  interface Window {
    /** Started by the inline boot script in index.html, when present. */
    __TC_CATALOGUE__?: Promise<string>;
  }
}

function parse(text: string): Catalogue {
  const catalogue = JSON.parse(text) as Catalogue;
  if (catalogue.meta?.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(`This build cannot read catalogue schema ${String(catalogue.meta?.schemaVersion)}.`);
  }
  return catalogue;
}

export async function loadCatalogue(): Promise<Catalogue> {
  // The production HTML starts this request before the entry parses, so the
  // catalogue and JS download in parallel. Fall back to a normal fetch in dev
  // or if the boot script was not injected.
  const boot = typeof window !== 'undefined' ? window.__TC_CATALOGUE__ : undefined;
  if (boot) {
    try {
      return parse(await boot);
    } catch (error) {
      // The boot promise is settled forever once it fails. Clear it so the
      // "Try again" button starts a new request instead of re-reading the
      // same rejection.
      delete window.__TC_CATALOGUE__;
      throw error;
    }
  }
  const response = await fetch(catalogueUrl, { credentials: 'omit' });
  if (!response.ok) throw new Error(`Catalogue download failed (${response.status}).`);
  return parse(await response.text());
}
