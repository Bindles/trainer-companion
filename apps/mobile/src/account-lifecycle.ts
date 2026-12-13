import { providerLabel, type AuthProfile } from './auth/helpers';

/**
 * The account lifecycle is deliberately small and honest. A signed-in account
 * owns an identity and, on a configured project, a handful of cloud snapshots.
 * The client can remove the snapshots and erase this device. It cannot delete
 * the identity, so the last step is an explicit support request, not a button
 * that pretends to finish the job.
 */

export const SUPPORT_EMAIL = 'support@trainercompanion.app';
export const DELETION_SUBJECT = 'Trainer Companion account deletion';

/** Only the fields the request needs; a preview profile can be passed too. */
export type DeletionProfile = Pick<AuthProfile, 'id' | 'email' | 'provider'> & {
  name?: string;
};

const MAX_FIELD = 160;
const MAX_BODY = 1_400;

function clean(value: unknown, max = MAX_FIELD): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * Builds the same request the dashboard opens. Account id and email are
 * optional; a missing profile still produces a usable request. The body says
 * which data support should remove and which data must stay on the device.
 */
export function deletionRequestMailto(profile?: DeletionProfile | null): string {
  const provider = profile ? providerLabel(profile.provider) : 'Unknown';
  const id = clean(profile?.id);
  const email = clean(profile?.email);
  const lines = [
    'Hello Trainer Companion support,',
    '',
    'Please delete my Trainer Companion account identity and every cloud backup on it.',
    '',
    `Provider: ${provider}`,
    id ? `Account ID: ${id}` : '',
    email ? `Email: ${email}` : '',
    '',
    'Please keep my local collection on this device unless I ask you to remove it too.',
    'I understand that support removes the identity and that this app cannot delete it from this device.',
    '',
    'Thank you.',
  ].filter((line, index, all) => line !== '' || (index > 0 && all[index - 1] !== ''));
  const body = lines.join('\n').slice(0, MAX_BODY);
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(DELETION_SUBJECT)}&body=${encodeURIComponent(body)}`;
}

export type AccountLifecycleStepId =
  | 'export'
  | 'backups'
  | 'sessions'
  | 'identity'
  | 'device';

export interface AccountLifecycleStep {
  id: AccountLifecycleStepId;
  labelEn: string;
  labelJa: string;
  detailEn: string;
  detailJa: string;
}

/**
 * One ordered list for the dashboard and its tests. Export comes first because
 * it is the only copy the trainer controls; identity deletion stays last
 * because support must do it.
 */
export function deletionSteps(): AccountLifecycleStep[] {
  return [
    {
      id: 'export',
      labelEn: 'Export a copy first',
      labelJa: 'まずコピーを書き出す',
      detailEn:
        'Save one JSON file with your box, parties and local settings. Keep it somewhere safe; it is the complete copy you control.',
      detailJa:
        'ボックス・パーティ・ローカル設定を1つのJSONファイルに保存します。自分で管理できる完全なコピーなので、安全な場所に保管してください。',
    },
    {
      id: 'backups',
      labelEn: 'Delete cloud backups',
      labelJa: 'クラウドバックアップを削除',
      detailEn:
        'Remove every snapshot from your account. The box and parties on this device are not touched.',
      detailJa:
        'アカウントからすべてのスナップショットを削除します。この端末のボックスとパーティは変更されません。',
    },
    {
      id: 'sessions',
      labelEn: 'Sign out everywhere',
      labelJa: 'すべての端末からサインアウト',
      detailEn:
        'End every active session. Local data and Pro status stay on this device.',
      detailJa:
        'すべての有効なセッションを終了します。ローカルデータとPro状態はこの端末に残ります。',
    },
    {
      id: 'identity',
      labelEn: 'Request account deletion',
      labelJa: 'アカウント削除を依頼',
      detailEn:
        'Support removes the identity and its cloud backups. This app cannot delete the identity from the client; the button opens an email request.',
      detailJa:
        'サポートが身元とクラウドバックアップを削除します。このアプリのクライアントからは身元を削除できません。ボタンはメール依頼を開きます。',
    },
    {
      id: 'device',
      labelEn: 'Erase this device',
      labelJa: 'この端末を消去',
      detailEn:
        'Remove the local box, parties, scans, chat, trainer circle, meetups, blocked list, usage counts and settings. Settings return to their defaults; the account stays.',
      detailJa:
        'ローカルのボックス・パーティ・スキャン・チャット・レイド仲間・ミートアップ・ブロック一覧・利用回数・設定を削除します。設定は初期値に戻り、アカウントは残ります。',
    },
  ];
}

/** Matches the export screen so a file made in either place has one name shape. */
export function localExportFileName(now: Date = new Date()): string {
  const valid = Number.isFinite(now.getTime()) ? now : new Date(0);
  return `trainer-companion-${valid.toISOString().slice(0, 10)}.json`;
}
