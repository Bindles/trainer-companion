import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { useApp } from '../store';
import { useNav } from '../navigation';
import { Button, Callout, Card, Input, Screen, SectionTitle, Text } from '../components/ui';
import { confirmAction } from '../platform/confirm';
import { copyText } from '../platform/clipboard';
import { downloadText } from '../platform/download';
import { shareText } from '../platform/share';
import { formatDate } from '../format';
import { colors, spacing } from '../theme';
import { moveFileName, summarizeMoveFile, type MoveErrorCode, type MoveSummary } from '../move';

function moveErrorText(code: MoveErrorCode, tr: (en: string, ja: string) => string): string {
  switch (code) {
    case 'empty':
      return tr('Paste the move file first.', 'まず移行ファイルを貼り付けてください。');
    case 'too-large':
      return tr(
        'That file is too large to check. Use the JSON export from the old phone.',
        'ファイルが大きすぎて確認できません。古い端末のJSON書き出しを使ってください。',
      );
    case 'invalid-json':
      return tr(
        'That is not valid JSON. Copy the whole file, including the first and last braces.',
        '有効なJSONではありません。最初と最後の波かっこを含めて全体をコピーしてください。',
      );
    case 'recovery':
      return tr(
        'That is a recovery diagnostics file, not a move file. Export a move file on the old phone.',
        '復旧用の診断ファイルで、移行ファイルではありません。古い端末で移行ファイルを書き出してください。',
      );
    case 'not-export':
      return tr(
        'That is not a Trainer Companion move file. On the old phone, open Move to a new phone and export the file.',
        'Trainer Companionの移行ファイルではありません。古い端末で「新しい端末への移行」を開き、書き出してください。',
      );
    case 'missing-arrays':
      return tr(
        'That file has no Box or saved-parties list. Export it again from the old phone.',
        'ボックスまたは保存パーティの一覧がありません。古い端末で書き出し直してください。',
      );
  }
}

function StepMark({ n, done }: { n: number; done: boolean }) {
  return (
    <View
      style={{
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: done ? colors.accent : colors.accentSoft,
      }}
    >
      <Text variant="small" color={done ? colors.accentInk : colors.accent} style={{ fontWeight: '800' }}>
        {done ? '✓' : String(n)}
      </Text>
    </View>
  );
}

export function MoveScreen() {
  const { tr, language, exportJson, importJson, showNotice } = useApp();
  const { back, openAccount } = useNav();
  const [exportedFile, setExportedFile] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [summary, setSummary] = useState<MoveSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [imported, setImported] = useState(false);
  const [busy, setBusy] = useState<'export' | 'check' | 'import' | null>(null);

  const exportMove = async () => {
    setBusy('export');
    setError(null);
    try {
      const payload = await exportJson();
      if (!payload || payload === '{}') {
        throw new Error(tr('The local snapshot is not ready yet. Try again in a moment.', 'ローカルデータの準備ができていません。少し待って再試行してください。'));
      }
      const filename = moveFileName(new Date());
      const downloaded = Platform.OS === 'web' && downloadText(filename, payload, 'application/json');
      if (downloaded) {
        showNotice(
          tr(
            'Move file downloaded. It contains your collection and chat, so keep it private.',
            '移行ファイルを書き出しました。コレクションとチャットを含むため、大切に保管してください。',
          ),
          'success',
        );
      } else {
        const copied = await copyText(payload);
        const shared = copied ? false : await shareText(payload);
        if (!copied && !shared) {
          setError(
            tr(
              'The file could not be downloaded, copied or shared. Open Data and storage → Export JSON instead.',
              'ファイルをダウンロード・コピー・共有できませんでした。「データとストレージ」→「JSON書き出し」を使ってください。',
            ),
          );
          return;
        }
        showNotice(
          copied
            ? tr(
                'Move file copied to the clipboard. Paste it on the new phone in step 3.',
                '移行ファイルをクリップボードにコピーしました。新しい端末の手順3で貼り付けてください。',
              )
            : tr(
                'Move file opened in the share sheet. Send it to the new phone.',
                '共有シートで移行ファイルを開きました。新しい端末に送ってください。',
              ),
          'success',
        );
      }
      setExportedFile(filename);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : tr('The move file could not be exported.', '移行ファイルを書き出せませんでした。'),
      );
    } finally {
      setBusy(null);
    }
  };

  const checkFile = () => {
    setBusy('check');
    setError(null);
    setImported(false);
    try {
      const result = summarizeMoveFile(text);
      if (!result.ok) {
        setSummary(null);
        setError(moveErrorText(result.code, tr));
        return;
      }
      setSummary(result);
    } finally {
      setBusy(null);
    }
  };

  const replaceData = async () => {
    if (!summary) return;
    const ok = await confirmAction(
      tr('Replace this phone’s data?', 'この端末のデータを置き換えますか？'),
      tr(
        `The move file has ${summary.boxCount} Pokémon and ${summary.partyCount} saved parties. It replaces the Box, saved parties, scans, chat, trainer settings and Pro status on this phone. The catalogue stays. This cannot be undone.`,
        `移行ファイルには${summary.boxCount}匹と保存パーティ${summary.partyCount}件が含まれます。この端末のボックス・保存パーティ・スキャン・チャット・トレーナー設定・Pro状態を置き換えます。カタログは残ります。元に戻せません。`,
      ),
      tr('Replace data', 'データを置き換える'),
    );
    if (!ok) return;
    setBusy('import');
    setError(null);
    try {
      await importJson(text);
      setImported(true);
      setText('');
      setSummary(null);
      showNotice(
        tr('Move complete. Check the Box on this phone.', '移行が完了しました。この端末のボックスを確認してください。'),
        'success',
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : tr('The move file could not be imported.', '移行ファイルをインポートできませんでした。'),
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen
      title={tr('Move to a new phone', '新しい端末への移行')}
      subtitle={tr('No account needed', 'アカウント不要')}
      onBack={back}
    >
      <Callout tone="info" title={tr('A file you carry yourself', '自分で運ぶファイル')}>
        {tr(
          'This path uses a JSON file. It never uploads anywhere. Sign-in and cloud backup are optional and separate.',
          'JSONファイルを使う方法です。どこにもアップロードしません。サインインとクラウドバックアップは任意の別機能です。',
        )}
      </Callout>

      {imported ? (
        <Callout tone="success" title={tr('This phone is ready', 'この端末の準備ができました')}>
          {tr(
            'The move file replaced this phone’s local data. Open the Box to check the collection and the Dex to check species.',
            '移行ファイルでこの端末のローカルデータを置き換えました。ボックスでコレクション、図鑑で種族を確認してください。',
          )}
        </Callout>
      ) : null}

      <SectionTitle>{tr('Step 1 · On the old phone', '手順1 · 古い端末で')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          <StepMark n={1} done={exportedFile !== null} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="heading">{tr('Export the move file', '移行ファイルを書き出す')}</Text>
            <Text variant="small" color={colors.muted}>
              {tr(
                'Run this on the phone that has the collection. On web the file downloads; on a phone it copies or opens the share sheet.',
                'コレクションがある端末で実行します。Webではダウンロード、スマートフォンではコピーまたは共有シートで開きます。',
              )}
            </Text>
          </View>
        </View>
        <Button
          label={exportedFile ? tr('Export again', 'もう一度書き出す') : tr('Export move file', '移行ファイルを書き出す')}
          onPress={() => void exportMove()}
          loading={busy === 'export'}
          disabled={busy !== null}
        />
        {exportedFile ? (
          <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>
            {tr('File made', '作成したファイル')}: {exportedFile}
          </Text>
        ) : null}
      </Card>

      <SectionTitle>{tr('Step 2 · Send it across', '手順2 · ファイルを移す')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          <StepMark n={2} done={exportedFile !== null} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="heading">{tr('Use any method you trust', '信頼できる方法で移す')}</Text>
            <Text variant="small" color={colors.muted}>
              {tr(
                'AirDrop, email it to yourself, put it in your own cloud drive, or copy it over a cable. Trainer Companion does not send it for you.',
                'AirDrop、自分宛てのメール、自分のクラウドドライブ、ケーブルでのコピーなど、信頼できる方法を使ってください。Trainer Companionが代わりに送ることはありません。',
              )}
            </Text>
          </View>
        </View>
        <Callout tone="warning">
          {tr(
            'The file contains your Box, saved parties, chat and trainer settings. Treat it like a backup: send it only to your own device, then delete the copy when the move is done.',
            'ファイルにはボックス・保存パーティ・チャット・トレーナー設定が含まれます。バックアップと同じ扱いにし、自分の端末だけに送り、移行が終わったらコピーを削除してください。',
          )}
        </Callout>
      </Card>

      <SectionTitle>{tr('Step 3 · On the new phone', '手順3 · 新しい端末で')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          <StepMark n={3} done={imported} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="heading">{tr('Check, then replace', '確認してから置き換える')}</Text>
            <Text variant="small" color={colors.muted}>
              {tr(
                'Paste the whole file. Check the counts, then replace this phone’s data. Nothing changes until you confirm.',
                'ファイル全体を貼り付けます。件数を確認してから、この端末のデータを置き換えます。確認するまで何も変わりません。',
              )}
            </Text>
          </View>
        </View>
        <Input
          value={text}
          onChangeText={(value) => {
            setText(value);
            setSummary(null);
            setError(null);
            setImported(false);
          }}
          label={tr('Move file JSON', '移行ファイルのJSON')}
          accessibilityLabel={tr('Paste the move file here', 'ここに移行ファイルを貼り付け')}
          placeholder={tr('Paste the whole move file here', '移行ファイル全体をここに貼り付け')}
          multiline
          numberOfLines={6}
          autoCapitalize="none"
          autoCorrect={false}
          style={{ minHeight: 110, textAlignVertical: 'top' }}
        />
        <Button
          label={tr('Check file', 'ファイルを確認')}
          onPress={checkFile}
          variant="secondary"
          loading={busy === 'check'}
          disabled={!text.trim() || busy !== null}
        />
        {error ? (
          <Text variant="small" color={colors.danger}>
            {error}
          </Text>
        ) : null}
        {summary ? (
          <View
            style={{
              gap: 4,
              padding: spacing.sm,
              borderRadius: 10,
              backgroundColor: colors.surfaceAlt,
            }}
          >
            <Text variant="caption" color={colors.muted}>{tr('FILE SUMMARY', 'ファイルの内容')}</Text>
            <Text variant="small">
              {tr('Exported', '書き出し日時')}: {summary.exportedAt ? formatDate(summary.exportedAt, language) : tr('not recorded', '記録なし')}
            </Text>
            <Text variant="small">
              {tr('Box', 'ボックス')}: {summary.boxCount} · {tr('Saved parties', '保存パーティ')}: {summary.partyCount}
            </Text>
            <Text variant="small">
              {tr('Scans', 'スキャン')}: {summary.scanCount} · {tr('Chat messages', 'チャット')}: {summary.hasChat ? summary.chatMessages : tr('none', 'なし')}
            </Text>
            <Button
              label={tr('Replace this phone’s data', 'この端末のデータを置き換える')}
              onPress={() => void replaceData()}
              variant="danger"
              loading={busy === 'import'}
              disabled={busy !== null}
            />
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr(
                'This replaces the Box, saved parties, scans, chat, trainer settings and Pro status on this phone. Export a copy first if you need the current data.',
                'この端末のボックス・保存パーティ・スキャン・チャット・トレーナー設定・Pro状態を置き換えます。現在のデータが必要なら先に書き出してください。',
              )}
            </Text>
          </View>
        ) : null}
      </Card>

      <SectionTitle>{tr('Signed in? Cloud backup is the other path', 'サインイン済みならクラウドバックアップも使えます')}</SectionTitle>
      <Card>
        <Text variant="small" color={colors.muted}>
          {tr(
            'A signed-in trainer can save a manual cloud snapshot and restore it on a new phone. Manual backup is free and optional; automatic multi-device sync is not built and not sold.',
            'サインイン済みのトレーナーは手動のクラウドスナップショットを保存し、新しい端末で復元できます。手動バックアップは無料で任意です。自動の複数端末同期は未実装で、販売もしていません。',
          )}
        </Text>
        <Button
          label={tr('Open account and sync', 'アカウントと同期を開く')}
          onPress={openAccount}
          variant="secondary"
        />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'A cloud snapshot leaves out scans, chat, the trainer circle, meetups and Pro status. The move file is the complete local copy.',
            'クラウドスナップショットにはスキャン・チャット・トレーナーサークル・ミートアップ・Pro状態は含まれません。移行ファイルはローカルの完全なコピーです。',
          )}
        </Text>
      </Card>
    </Screen>
  );
}
