// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRO_FEATURE_INFO } from '@pt/engine';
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
    .filter((text) => text === '· live' || text === '· 実装済み');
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
  it('marks all five Pro rows live and leaves no phase-2 promises', async () => {
    await renderPro('en');
    expect(PRO_FEATURE_INFO).toHaveLength(5);
    expect(container?.textContent).toContain('Every row works in this build. No row is a promise.');
    for (const feature of PRO_FEATURE_INFO) {
      expect(statusFor(feature.labelEn), feature.id).toBe('· live');
    }
    expect(statusFor('Box history and undo')).toBe('· live');
    expect(statusFor('Power-up optimiser')).toBe('· live');
    expect(statusFor('Cup team builder')).toBe('· live');
    expect(statusFor('Custom alert rules')).toBe('· live');
    expect(statusFor('Party share pages')).toBe('· live');
    expect(container?.textContent).not.toContain('phase 2');
    expect(container?.textContent).not.toContain('Automatic cloud sync');
    expect(container?.textContent).not.toContain('Friends and trade matching');
    expect(container?.textContent).not.toContain('Home-screen widget and Live Activity');
  });

  it('uses the Japanese live labels and removes phase-2 copy', async () => {
    await renderPro('ja');
    expect(container?.textContent).toContain('すべての行はこのビルドで利用できます。予定だけの行はありません。');
    for (const feature of PRO_FEATURE_INFO) {
      expect(statusFor(feature.labelJa), feature.id).toBe('· 実装済み');
    }
    expect(container?.textContent).not.toContain('フェーズ2');
  });
});
