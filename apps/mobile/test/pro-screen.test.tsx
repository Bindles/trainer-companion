// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_PRO_FEATURES, PRO_FEATURE_INFO } from '@pt/engine';
import { ProScreen } from '../src/screens/more';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => {
  const web = await import('react-native-web');
  return {
    ...web,
    AppState: {
      addEventListener: () => ({ remove: () => undefined }),
    },
  };
});
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));
vi.mock('../src/auth/AuthProvider', () => ({ useAuth: () => ({ profile: null }) }));
vi.mock('../src/chat/RelayProvider', () => ({ useRelay: () => ({ configured: false }) }));
vi.mock('../src/use-event-checklists', () => ({
  useEventChecklists: () => ({ summary: { done: 0, items: 0 } }),
}));
vi.mock('../src/metrics', () => ({
  readMetrics: vi.fn(async () => null),
  setMetricsOptIn: vi.fn(async () => undefined),
  clearMetrics: vi.fn(async () => undefined),
}));
vi.mock('../src/platform/confirm', () => ({ confirmAction: vi.fn(async () => false) }));
vi.mock('../src/platform/clipboard', () => ({ copyText: vi.fn(async () => false) }));
vi.mock('../src/platform/share', () => ({ shareText: vi.fn(async () => false) }));
vi.mock('../src/platform/download', () => ({ downloadText: vi.fn(() => false) }));
vi.mock('../src/native/autoCapture', () => ({ stopAutoCapture: vi.fn(async () => undefined) }));
vi.mock('../src/ocr/failures', () => ({
  clearFailures: vi.fn(),
  exportFailures: vi.fn(),
  failureSummary: vi.fn(() => ''),
  listFailures: vi.fn(() => []),
}));
vi.mock('../src/screens/more/profile', () => ({ ProfileTab: () => <div>profile</div> }));
vi.mock('../src/screens/more/customize', () => ({ CustomizeTab: () => <div>customize</div> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function context(language: 'en' | 'ja' = 'en') {
  return {
    pro: true,
    entitlement: { plan: 'founder', expiresAt: null, source: 'promo' },
    language,
    tr: (en: string, ja: string) => (language === 'ja' ? ja : en),
    grantPro: vi.fn(async () => undefined),
    restorePurchases: vi.fn(async () => undefined),
    showNotice: vi.fn(),
  };
}

let root: Root | null = null;
let container: HTMLElement | null = null;

async function renderPro(language: 'en' | 'ja' = 'en') {
  appState.current = context(language);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(<ProScreen />);
  });
}

function statusFor(label: string): string {
  const matches = [...(container?.querySelectorAll('*') ?? [])].filter(
    (element) => element.children.length === 0 && element.textContent?.trim() === label,
  );
  expect(matches, `label ${label}`).toHaveLength(1);
  const statuses = [...(matches[0].parentElement?.children ?? [])]
    .map((child) => child.textContent?.trim() ?? '')
    .filter((text) => text === '· live' || text === '· phase 2' || text === '· 実装済み' || text === '· フェーズ2');
  return statuses.join(' ');
}

beforeEach(() => {
  navState.current = { back: vi.fn(), push: vi.fn(), selectTab: vi.fn() };
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe('ProScreen feature status', () => {
  it('marks the five local rows live and keeps the four service rows as phase 2', async () => {
    await renderPro('en');
    const live = LIVE_PRO_FEATURES as readonly string[];

    expect(container?.textContent).toContain(
      'Rows marked live work in this build. Rows marked phase 2 are planned for a later phase.',
    );
    for (const feature of PRO_FEATURE_INFO) {
      expect(statusFor(feature.labelEn), feature.id).toBe(live.includes(feature.id) ? '· live' : '· phase 2');
    }
    expect(statusFor('Box history and undo')).toBe('· live');
    expect(statusFor('Power-up optimiser')).toBe('· live');
    expect(statusFor('Cup team builder')).toBe('· live');
    expect(statusFor('Custom alert rules')).toBe('· live');
    expect(statusFor('Party share pages')).toBe('· live');
    expect(statusFor('Automatic cloud sync')).toBe('· phase 2');
    expect(statusFor('Friends and trade matching')).toBe('· phase 2');
    expect(statusFor('Home-screen widget and Live Activity')).toBe('· phase 2');
  });

  it('uses the Japanese live and phase 2 labels', async () => {
    await renderPro('ja');
    const live = LIVE_PRO_FEATURES as readonly string[];

    expect(container?.textContent).toContain(
      '「実装済み」と表示された行はこのビルドで利用できます。「フェーズ2」と表示された行は今後のフェーズで予定しています。',
    );
    for (const feature of PRO_FEATURE_INFO) {
      expect(statusFor(feature.labelJa), feature.id).toBe(live.includes(feature.id) ? '· 実装済み' : '· フェーズ2');
    }
  });
});
