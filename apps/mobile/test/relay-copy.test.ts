import { describe, expect, it } from 'vitest';
import {
  RELAY_PUBLIC_WARNING,
  RELAY_QUOTA_TITLE,
  relayQuotaBlockedCopy,
  relayQuotaLimitsCopy,
  relayQuotaRemainingCopy,
} from '../src/chat/relay-copy';
import { RELAY_QUOTA_LIMITS, relayQuotaSnapshot, type RelayQuotaState } from '../src/chat/relay-quota';

describe('shared relay copy', () => {
  it('has one public warning for every screen', () => {
    expect(RELAY_PUBLIC_WARNING.title.en).toBe('Public relay');
    expect(RELAY_PUBLIC_WARNING.body.en).toContain('chat rooms, Team Up listings and meetup polls');
    expect(RELAY_PUBLIC_WARNING.body.en).toContain('receives recent messages');
    expect(RELAY_PUBLIC_WARNING.body.en).toContain('not end-to-end encrypted');
    expect(RELAY_PUBLIC_WARNING.body.ja).toContain('エンドツーエンド暗号化');
    expect(RELAY_QUOTA_TITLE.en).toBe('COMMUNITY LIMITS');
  });

  it('builds the limits line from the quota rules', () => {
    const original = RELAY_QUOTA_LIMITS.message.limit;
    try {
      RELAY_QUOTA_LIMITS.message.limit = 7;
      expect(relayQuotaLimitsCopy().en).toContain('7 messages/hour');
      expect(relayQuotaLimitsCopy().ja).toContain('1時間に7メッセージ');
    } finally {
      RELAY_QUOTA_LIMITS.message.limit = original;
    }
    expect(relayQuotaLimitsCopy().en).toContain('120 messages/hour');
    expect(relayQuotaLimitsCopy().en).toContain('20 new rooms/day');
    expect(relayQuotaLimitsCopy().en).toContain('12 Team Up listings/day');
  });

  it('formats remaining and blocked quota messages from the same values', () => {
    const state: RelayQuotaState = {
      windows: {
        message: { used: 5, resetsAt: 100 },
        room: { used: 2, resetsAt: 100 },
        listing: { used: 3, resetsAt: 100 },
      },
    };
    expect(relayQuotaRemainingCopy(relayQuotaSnapshot(state, 0))).toEqual({
      en: '115 messages, 18 rooms and 9 listings left in this window.',
      ja: 'この期間の残り: メッセージ115件・ルーム18件・掲示9件。',
    });
    expect(relayQuotaBlockedCopy('listing', 12, '10:00')).toEqual({
      en: 'Community relay limit reached: 12 Team Up listings per window. Try again after 10:00, or use your own relay in More → Cross-device relay.',
      ja: 'コミュニティリレーの上限（12件）に達しました。10:00以降に再試行するか、More → 端末間リレーで独自のリレーを使ってください。',
    });
  });
});
