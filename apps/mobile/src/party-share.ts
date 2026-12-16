/**
 * Static party page links. The page is the existing read-only `/party/<code>`
 * route on the public web build, so a friend can read a shared party in a
 * browser without installing the app or creating an account. The link carries
 * only the compressed party code; nothing is uploaded or signed.
 */
export const PUBLIC_PARTY_ORIGIN = 'https://trainer-companion-wjxl2c.freebuff.site';

function webOrigin(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.location?.origin && window.location.origin !== 'null' ? window.location.origin : null;
  } catch {
    return null;
  }
}

/** Build the absolute read-only party page URL for an encoded party code. */
export function partyShareUrl(code: string, origin?: string): string {
  const base = ((origin ?? webOrigin() ?? PUBLIC_PARTY_ORIGIN).trim() || PUBLIC_PARTY_ORIGIN).replace(/\/+$/, '');
  return `${base}/party/${encodeURIComponent(code)}`;
}
