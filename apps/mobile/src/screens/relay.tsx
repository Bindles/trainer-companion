import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../store';
import { useNav } from '../navigation';
import { useChat } from '../chat/ChatProvider';
import { useRelay } from '../chat/RelayProvider';
import { inspectRelayKey, relayProjectLabel, validateRelayEndpoint, type RelayIssueField } from '../chat/relay-config';
import { readRelayQuota, type RelayQuotaSnapshot } from '../chat/relay-quota';
import {
  RELAY_PUBLIC_WARNING,
  RELAY_QUOTA_TITLE,
  relayQuotaLimitsCopy,
  relayQuotaRemainingCopy,
} from '../chat/relay-copy';
import { Button, Callout, Card, Divider, Input, Screen, SectionTitle, Text } from '../components/ui';
import { colors, spacing } from '../theme';

type Busy = 'save' | 'test' | 'clear' | 'local' | 'default' | null;

function relayStatusCopy(
  status: ReturnType<typeof useChat>['status'],
  tr: (en: string, ja: string) => string,
  configured: boolean,
): string {
  if (status === 'cloud') return tr('Live · cross-device', 'ライブ · 端末間');
  if (status === 'connecting') return tr('Connecting…', '接続中…');
  if (status === 'local') {
    return configured
      ? tr('Local only · relay not reached', 'ローカルのみ · リレー未接続')
      : tr('Local only · same device', 'ローカルのみ · 同じ端末内');
  }
  return tr('Offline · saved locally', 'オフライン · ローカル保存');
}

export function RelayScreen() {
  const { tr, showNotice } = useApp();
  const { back } = useNav();
  const relay = useRelay();
  const { status, peers } = useChat();
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [issue, setIssue] = useState<{ field: RelayIssueField; message: string } | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [quota, setQuota] = useState<RelayQuotaSnapshot | null>(null);
  const quotaLimits = relayQuotaLimitsCopy();

  // Prefill once the stored endpoint has been read, without overwriting text
  // the trainer has already started typing on a cold `/relay` link.
  useEffect(() => {
    if (loaded || relay.loading) return;
    // Never prefill the shared community key as if it were a custom project:
    // saving it would turn the community relay into an unlimited device relay.
    if (relay.config?.source === 'community') {
      setUrl('');
      setKey('');
    } else {
      setUrl(relay.config?.url ?? '');
      setKey(relay.config?.key ?? '');
    }
    setLoaded(true);
  }, [loaded, relay.config, relay.loading]);

  const showIssue = (field: RelayIssueField, message: string) => {
    setIssue({ field, message });
    showNotice(message, 'danger');
  };

  const saveAndTest = async () => {
    const validated = validateRelayEndpoint(url, key);
    if (!validated.ok) {
      showIssue(validated.field, validated.error);
      return;
    }
    setIssue(null);
    setBusy('save');
    try {
      const saved = await relay.save(validated.endpoint.url, validated.endpoint.key);
      if (!saved.ok) {
        showIssue(saved.field, saved.error);
        return;
      }
      const result = await relay.probe(validated.endpoint);
      if (result.ok) {
        showNotice(
          tr(
            'Relay saved. Rooms, the Team Up board and meetups can now reach another device that uses this project while both are online. The relay does not store room history.',
            'リレーを保存しました。両方がオンラインの間、ルーム・チームアップ掲示板・ミートアップが、このプロジェクトを使う別端末に届くようになりました。リレーはルーム履歴を保存しません。',
          ),
          'success',
        );
      } else {
        showNotice(result.error ?? tr('The relay did not answer.', 'リレーが応答しませんでした。'), 'warning');
      }
    } catch (error) {
      showIssue(
        'key',
        error instanceof Error
          ? error.message
          : tr('The relay could not be saved. Check the values and try again.', 'リレーを保存できませんでした。値を確認して再試行してください。'),
      );
    } finally {
      setBusy(null);
    }
  };

  const testOnly = async () => {
    const validated = validateRelayEndpoint(url, key);
    if (!validated.ok) {
      showIssue(validated.field, validated.error);
      return;
    }
    setIssue(null);
    setBusy('test');
    try {
      const result = await relay.probe(validated.endpoint);
      if (result.ok) {
        showNotice(
          tr('Connection works. Save to use this project for rooms.', '接続できました。ルームで使うには保存してください。'),
          'success',
        );
      } else {
        showIssue('key', result.error ?? tr('The relay did not answer.', 'リレーが応答しませんでした。'));
      }
    } catch (error) {
      showIssue(
        'key',
        error instanceof Error
          ? error.message
          : tr('The relay could not be reached.', 'リレーに接続できませんでした。'),
      );
    } finally {
      setBusy(null);
    }
  };

  const useLocalOnly = async () => {
    setBusy('local');
    try {
      await relay.useLocalOnly();
      setUrl('');
      setKey('');
      setIssue(null);
      showNotice(
        tr('Local-only mode is on. Nothing social leaves this device.', 'ローカルのみモードです。ソーシャルデータは端末外へ出ません。'),
        'info',
      );
    } finally {
      setBusy(null);
    }
  };

  const useDefaultRelay = async () => {
    setBusy('default');
    try {
      await relay.useDefaultRelay();
      setIssue(null);
      showNotice(
        tr('Built-in relay is active again.', '組み込みリレーを再び有効にしました。'),
        'info',
      );
    } finally {
      setBusy(null);
    }
  };

  const removeRelay = async () => {
    setBusy('clear');
    try {
      await relay.clear();
      setUrl('');
      setKey('');
      setIssue(null);
      showNotice(
        tr('Relay removed from this device.', 'この端末からリレーを削除しました。'),
        'info',
      );
    } finally {
      setBusy(null);
    }
  };

  const keyKind = inspectRelayKey(key).kind;
  const activeProject = relay.config ? relayProjectLabel(relay.config.url) : '';
  const relaySource = relay.config?.source ?? null;

  useEffect(() => {
    if (relaySource !== 'community') {
      setQuota(null);
      return;
    }
    let active = true;
    void readRelayQuota().then((snapshot) => {
      if (active) setQuota(snapshot);
    });
    return () => {
      active = false;
    };
  }, [relaySource]);

  return (
    <Screen
      title={tr('Cross-device relay', '端末間リレー')}
      subtitle={tr('Optional · rooms, Team Up board and meetups', '任意 · ルーム・チームアップ掲示板・ミートアップ')}
      onBack={back}
    >
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: status === 'cloud' ? colors.accent : relay.configured ? colors.warn : colors.faint,
            }}
          />
          <Text variant="heading" style={{ flex: 1 }}>
            {relayStatusCopy(status, tr, relay.configured)}
          </Text>
        </View>
        <Text variant="small" color={colors.muted}>
          {relay.localOnly
            ? tr('Local-only mode. Nothing social leaves this device.', 'ローカルのみモードです。ソーシャルデータは端末外へ出ません。')
            : relay.config
              ? relaySource === 'community'
                ? tr('Community relay · no per-user setup', 'コミュニティリレー · 個別設定なし')
                : tr(`Project: ${activeProject} · ${relaySource === 'build' ? 'built in' : 'set on this device'}`, `プロジェクト: ${activeProject} · ${relaySource === 'build' ? 'ビルドに設定済み' : 'この端末で設定'}`)
              : tr('No project is set. Everything stays on this device.', 'プロジェクト未設定です。すべてこの端末内に保存されます。')}
        </Text>
        {status === 'cloud' ? (
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr(
              `${peers.length} ${peers.length === 1 ? 'trainer' : 'trainers'} visible on this relay.`,
              `このリレーに${peers.length}人のトレーナーが見えています。`,
            )}
          </Text>
        ) : null}
        {relay.clientError ? (
          <Text variant="caption" color={colors.danger} style={{ textTransform: 'none' }}>
            {relay.clientError}
          </Text>
        ) : null}
        {relay.config && status !== 'cloud' && status !== 'connecting' ? (
          <Button
            label={tr('Retry connection', '接続を再試行')}
            onPress={() => relay.retry()}
            variant="secondary"
            loading={relay.retrying}
            disabled={relay.retrying || busy !== null}
          />
        ) : null}
        {relay.localOnly && relay.defaultAvailable ? (
          <Button
            label={tr('Use built-in relay', '組み込みリレーを使う')}
            onPress={() => void useDefaultRelay()}
            variant="secondary"
            loading={busy === 'default'}
            disabled={busy !== null}
          />
        ) : null}
        {relay.config ? (
          <Button
            label={tr('Use local only', 'ローカルのみを使う')}
            onPress={() => void useLocalOnly()}
            variant="ghost"
            loading={busy === 'local'}
            disabled={busy !== null}
          />
        ) : null}
      </Card>

      {relay.config ? (
        <Callout tone="warning" title={tr(RELAY_PUBLIC_WARNING.title.en, RELAY_PUBLIC_WARNING.title.ja)}>
          {tr(
            RELAY_PUBLIC_WARNING.body.en,
            RELAY_PUBLIC_WARNING.body.ja,
          )}
        </Callout>
      ) : null}

      {relaySource === 'community' ? (
        <Card>
          <Text variant="caption" color={colors.muted}>{tr(RELAY_QUOTA_TITLE.en, RELAY_QUOTA_TITLE.ja)}</Text>
          <Text variant="small" color={colors.ink}>
            {tr(
              quotaLimits.en,
              quotaLimits.ja,
            )}
          </Text>
          {quota ? (
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr(
                relayQuotaRemainingCopy(quota).en,
                relayQuotaRemainingCopy(quota).ja,
              )}
            </Text>
          ) : null}
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr('Use your own relay below for no device limits.', '下で独自リレーを使うと端末上限はありません。')}
          </Text>
        </Card>
      ) : null}

      <SectionTitle>{tr('Bring your own relay', '独自リレー')}</SectionTitle>
      <Card>
        <Text variant="small" color={colors.muted}>
          {relay.localOnly
            ? tr(
                'You chose local-only. Use the community relay above, or enter your own Supabase project below.',
                'ローカルのみを選択中です。上のコミュニティリレーを使うか、下に独自のSupabaseプロジェクトを入力してください。',
              )
            : relaySource === 'community'
              ? tr(
                  'The community relay is active. You can replace it on this device with your own Supabase project and public key. No SQL, tables, sign-in or redirect URLs are needed for the relay.',
                  'コミュニティリレーが有効です。この端末では独自のSupabaseプロジェクトと公開キーに置き換えられます。リレーにSQL・テーブル・サインイン・リダイレクトURLは不要です。',
                )
              : tr(
                  'Create a free Supabase project, then paste two public values from Project Settings → API. Realtime is on by default. No SQL, tables, sign-in or redirect URLs are needed for the relay.',
                  '無料のSupabaseプロジェクトを作成し、Project Settings → APIの公開値2つを貼り付けます。Realtimeは既定で有効です。リレーにSQL・テーブル・サインイン・リダイレクトURLは不要です。',
                )}
        </Text>
        <Divider />
        <Input
          label={tr('Project URL', 'プロジェクトURL')}
          value={url}
          onChangeText={(value) => {
            setUrl(value);
            if (issue?.field === 'url') setIssue(null);
          }}
          placeholder="https://abcdefgh.supabase.co"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={200}
        />
        <Input
          label={tr('Publishable key', '公開キー')}
          value={key}
          onChangeText={(value) => {
            setKey(value);
            if (issue?.field === 'key') setIssue(null);
          }}
          placeholder="sb_publishable_… or the anon public key"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={500}
        />
        {key.trim() ? (
          <Text variant="caption" color={keyKind === 'secret' ? colors.danger : colors.faint} style={{ textTransform: 'none' }}>
            {keyKind === 'publishable'
              ? tr('Publishable key · safe to ship to a client', '公開キー · クライアントに置いても安全')
              : keyKind === 'anon'
                ? tr('Anon public key · safe to ship to a client', '匿名公開キー · クライアントに置いても安全')
                : keyKind === 'secret'
                  ? tr('Do not use this key in the app', 'このキーはアプリで使わないでください')
                  : tr('Expected a publishable or anon public key', '公開キーまたは匿名公開キーが必要です')}
          </Text>
        ) : null}
        {issue ? (
          <Text variant="caption" color={colors.danger} style={{ textTransform: 'none' }}>
            {issue.message}
          </Text>
        ) : null}
        <Button
          label={tr('Save and test', '保存してテスト')}
          onPress={() => void saveAndTest()}
          loading={busy === 'save'}
          disabled={busy !== null}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={tr('Test connection', '接続テスト')}
            onPress={() => void testOnly()}
            variant="secondary"
            style={{ flex: 1 }}
            loading={busy === 'test'}
            disabled={busy !== null}
          />
          {relay.config?.source === 'device' ? (
            <Button
              label={tr('Remove custom relay', '独自リレーを削除')}
              onPress={() => void removeRelay()}
              variant="ghost"
              style={{ flex: 1 }}
              loading={busy === 'clear'}
              disabled={busy !== null}
            />
          ) : null}
        </View>
      </Card>

      <Callout tone="info" title={tr('What travels, and what does not', '送られるもの・送られないもの')}>
        {tr(
            'Rooms, raid cards, Team Up listings, meetup rooms and RSVP polls relay live through your project. The durable copy stays on each device. Box, scans, trainer circle and local settings are never relayed.',
            'ルーム・レイドカード・チームアップ掲示・ミートアップルーム・参加投票はプロジェクト経由でライブ中継されます。保存の本体は各端末に残ります。ボックス・スキャン・トレーナーサークル・ローカル設定は中継されません。',
        )}
      </Callout>

      <Card>
        <Text variant="caption" color={colors.muted}>{tr('HOW IT WORKS', '仕組み')}</Text>
        <Text variant="small" color={colors.ink}>
          {tr(
            '1. One trainer sets up the project (or the build ships it). 2. Every device that should meet uses the same project. 3. A room code, the TEAMUP board and a meetup room all resolve through that project. Sign-in is not required; a signed-in account is only for optional cloud backup.',
            '1. 1人がプロジェクトを設定します（ビルドに含めることも可）。2. つながる端末は同じプロジェクトを使います。3. ルームコード・TEAMUP掲示板・ミートアップルームはそのプロジェクト経由で解決します。サインインは不要で、アカウントは任意のクラウドバックアップ専用です。',
          )}
        </Text>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'The key is stored on this device only and is left out of JSON exports and cloud backups. Secret and service-role keys are refused before they can be saved.',
            'キーはこの端末だけに保存され、JSON書き出しやクラウドバックアップには含まれません。シークレットキーとサービスロールキーは保存前に拒否します。',
          )}
        </Text>
      </Card>
    </Screen>
  );
}
