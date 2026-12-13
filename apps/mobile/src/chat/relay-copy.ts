import {
  RELAY_QUOTA_LIMITS,
  type RelayQuotaKind,
  type RelayQuotaSnapshot,
} from './relay-quota';

/**
 * One source for the relay privacy warning and the community-quota copy.
 * Chat, Meetups, Team Up, relay settings and provider errors read these
 * values so the wording cannot drift between screens.
 */
export interface RelayCopy {
  en: string;
  ja: string;
}

export const RELAY_PUBLIC_WARNING: { title: RelayCopy; body: RelayCopy } = {
  title: { en: 'Public relay', ja: '公開リレー' },
  body: {
    en: 'Anyone with the relay URL and key can read chat rooms, Team Up listings and meetup polls. Do not post private information or a trainer code you do not want to share publicly. The relay stores no archive: each device keeps its own copy, and a device that joins a room by code receives recent messages. The relay is not end-to-end encrypted.',
    ja: 'リレーのURLとキーを持つ人は、チャットルーム・チームアップ掲示・ミートアップ投票を読めます。個人情報や、公開したくないトレーナーコードを投稿しないでください。リレーは保管庫ではありません。保存の本体は各端末にあり、ルームコードで参加した端末には直近のメッセージが送られます。リレーはエンドツーエンド暗号化ではありません。',
  },
};

export const RELAY_QUOTA_TITLE: RelayCopy = {
  en: 'COMMUNITY LIMITS',
  ja: 'コミュニティ上限',
};

function windowUnit(windowMs: number): RelayCopy {
  const minutes = Math.round(windowMs / 60_000);
  if (minutes === 60) return { en: 'hour', ja: '1時間' };
  if (minutes === 24 * 60) return { en: 'day', ja: '1日' };
  return { en: `${minutes} minutes`, ja: `${minutes}分` };
}

/** Build the limits line from the rules, so the numbers cannot drift. */
export function relayQuotaLimitsCopy(): RelayCopy {
  const message = RELAY_QUOTA_LIMITS.message;
  const room = RELAY_QUOTA_LIMITS.room;
  const listing = RELAY_QUOTA_LIMITS.listing;
  const messageUnit = windowUnit(message.windowMs);
  const roomUnit = windowUnit(room.windowMs);
  const listingUnit = windowUnit(listing.windowMs);
  return {
    en: `${message.limit} messages/${messageUnit.en} · ${room.limit} new rooms/${roomUnit.en} · ${listing.limit} Team Up listings/${listingUnit.en}. Limits reset on a rolling window.`,
    ja: `${messageUnit.ja}に${message.limit}メッセージ・${roomUnit.ja}に${room.limit}ルーム・${listingUnit.ja}に${listing.limit}件のチームアップ掲示。上限はローリング期間でリセットされます。`,
  };
}

export function relayQuotaRemainingCopy(quota: RelayQuotaSnapshot): RelayCopy {
  return {
    en: `${quota.message.remaining} messages, ${quota.room.remaining} rooms and ${quota.listing.remaining} listings left in this window.`,
    ja: `この期間の残り: メッセージ${quota.message.remaining}件・ルーム${quota.room.remaining}件・掲示${quota.listing.remaining}件。`,
  };
}

const QUOTA_NOUNS: Record<RelayQuotaKind, RelayCopy> = {
  message: { en: 'messages', ja: 'メッセージ' },
  room: { en: 'new rooms', ja: '新しいルーム' },
  listing: { en: 'Team Up listings', ja: 'チームアップ掲示' },
};

export function relayQuotaBlockedCopy(
  kind: RelayQuotaKind,
  limit: number,
  reset: string,
): RelayCopy {
  return {
    en: `Community relay limit reached: ${limit} ${QUOTA_NOUNS[kind].en} per window. Try again after ${reset}, or use your own relay in More → Cross-device relay.`,
    ja: `コミュニティリレーの上限（${limit}件）に達しました。${reset}以降に再試行するか、More → 端末間リレーで独自のリレーを使ってください。`,
  };
}
