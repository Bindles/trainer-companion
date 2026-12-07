import { describe, expect, it } from 'vitest';
import { accountRoute } from '../src/screens/account/route';

describe('accountRoute', () => {
  it('shows the local dashboard when no auth provider is configured', () => {
    expect(accountRoute(false, false, false)).toBe('dashboard');
  });

  it('gates a signed-out user when auth is configured', () => {
    expect(accountRoute(true, false, false)).toBe('gate');
  });

  it('shows the dashboard for a restored profile or local preview', () => {
    expect(accountRoute(true, true, false)).toBe('dashboard');
    expect(accountRoute(true, false, true)).toBe('dashboard');
  });
});
