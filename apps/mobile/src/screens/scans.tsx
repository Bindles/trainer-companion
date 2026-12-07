import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { ScanRecord } from '../db/types';
import { useApp } from '../store';
import { useNav } from '../navigation';
import { PokemonAvatar } from '../components/pokemon';
import {
  Button,
  Callout,
  Card,
  Chip,
  EmptyState,
  Screen,
  SectionTitle,
  Text,
} from '../components/ui';
import { colors, spacing } from '../theme';

type ScanFilter = 'all' | 'saved' | 'review';

function scanWhen(createdAt: number, now: number, language: 'en' | 'ja'): string {
  const seconds = Math.max(0, Math.floor((now - createdAt) / 1000));
  if (seconds < 60) return language === 'ja' ? 'たった今' : 'just now';
  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    return language === 'ja' ? `${minutes}分前` : `${minutes}m ago`;
  }
  if (seconds < 86_400) {
    const hours = Math.floor(seconds / 3600);
    return language === 'ja' ? `${hours}時間前` : `${hours}h ago`;
  }
  return new Date(createdAt).toLocaleDateString(language === 'ja' ? 'ja-JP' : 'en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function scanTone(scan: ScanRecord): { color: string; labelEn: string; labelJa: string } {
  if (scan.status === 'rejected' || !scan.result.savable) return { color: colors.danger, labelEn: 'needs review', labelJa: '要確認' };
  if (scan.status === 'repair') return { color: colors.warn, labelEn: 'repaired', labelJa: '補正済み' };
  return { color: colors.accent, labelEn: 'clean read', labelJa: '正常' };
}

export function ScanVaultScreen() {
  const { scans, box, forms, tr, language, now } = useApp();
  const { back, selectTab, openScan } = useNav();
  const [filter, setFilter] = useState<ScanFilter>('all');

  const sorted = useMemo(() => [...scans].sort((a, b) => b.createdAt - a.createdAt), [scans]);
  const saved = sorted.filter((scan) => scan.result.savable).length;
  const review = sorted.length - saved;
  const rows = useMemo(() => {
    if (filter === 'saved') return sorted.filter((scan) => scan.result.savable);
    if (filter === 'review') return sorted.filter((scan) => !scan.result.savable);
    return sorted;
  }, [filter, sorted]);

  return (
    <Screen
      title={tr('Scan history', 'スキャン履歴')}
      subtitle={tr('Every local read, in one place', '端末内の読み取りを一覧')}
      onBack={back}
      right={
        <Pressable accessibilityRole="button" onPress={() => selectTab('box')} style={{ padding: 6 }}>
          <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>{tr('Box', 'ボックス')}</Text>
        </Pressable>
      }
    >
      <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder, overflow: 'hidden' }}>
        <Text variant="caption" color={colors.neonSoft}>{tr('SCAN VAULT', 'スキャン保管庫')}</Text>
        <Text variant="title" color={colors.nightText}>{sorted.length}</Text>
        <Text variant="small" color={colors.nightMuted}>
          {tr('reads kept on this device · the last 500 are retained', '件を端末に保存 · 直近500件を保持')}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={colors.neonSoft}>{tr('SAVED', '保存済み')}</Text>
            <Text variant="heading" color={colors.nightText}>{saved}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={colors.neonSoft}>{tr('REVIEW', '要確認')}</Text>
            <Text variant="heading" color={colors.nightText}>{review}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={colors.neonSoft}>{tr('IN BOX', 'ボックス')}</Text>
            <Text variant="heading" color={colors.nightText}>{box.length}</Text>
          </View>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {([
          ['all', tr(`All ${sorted.length}`, `すべて ${sorted.length}`)],
          ['saved', tr(`Saved ${saved}`, `保存済み ${saved}`)],
          ['review', tr(`Review ${review}`, `要確認 ${review}`)],
        ] as Array<[ScanFilter, string]>).map(([value, label]) => (
          <Chip key={value} label={label} selected={filter === value} onPress={() => setFilter(value)} />
        ))}
      </View>

      {rows.length === 0 ? (
        <EmptyState
          icon="⌕"
          title={sorted.length === 0 ? tr('No scans yet', 'スキャンはまだありません') : tr('No scans in this filter', 'このフィルターにスキャンなし')}
          body={tr(
            'Auto IV keeps a local record of every read. Start a scan and this vault fills itself.',
            '自動IVはすべての読み取りを端末内に記録します。スキャンを開始すると、この保管庫が自動で埋まります。',
          )}
          action={<Button label={tr('Open Auto IV', '自動IVを開く')} onPress={openScan} />}
        />
      ) : (
        <>
          <SectionTitle action={<Text variant="caption" color={colors.faint}>{rows.length} {tr('shown', '件')}</Text>}>
            {tr('Recent reads', '最近の読み取り')}
          </SectionTitle>
          {rows.slice(0, 100).map((scan) => {
            const form = scan.result.formId ? forms.get(scan.result.formId) : undefined;
            const tone = scanTone(scan);
            const name = form
              ? language === 'ja' ? form.nameJa : form.nameEn
              : language === 'ja' ? scan.result.nameJa ?? '不明' : scan.result.nameEn ?? 'Unknown';
            return (
              <Card key={scan.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <PokemonAvatar form={form} size={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Text variant="small" style={{ fontWeight: '800', flex: 1 }} numberOfLines={1}>{name}</Text>
                      <View style={{ backgroundColor: tone.color, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 }}>
                        <Text variant="caption" color="#FFFFFF" style={{ textTransform: 'none', fontSize: 9 }}>
                          {language === 'ja' ? tone.labelJa : tone.labelEn}
                        </Text>
                      </View>
                    </View>
                    <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                      {scan.result.cp !== null ? `CP ${scan.result.cp}` : tr('no CP', 'CPなし')}
                      {scan.result.ivs ? ` · ${scan.result.ivs.atk}/${scan.result.ivs.def}/${scan.result.ivs.sta}` : ''}
                      {scan.result.level !== null ? ` · L${scan.result.level}` : ''}
                      {' · '}{scanWhen(scan.createdAt, now, language)}
                    </Text>
                    <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                      {scan.platform.toUpperCase()} · {scan.result.status}
                      {scan.result.confidence?.overall !== undefined ? ` · ${Math.round(scan.result.confidence.overall * 100)}%` : ''}
                    </Text>
                  </View>
                </View>
                {scan.status === 'rejected' ? (
                  <Text variant="small" color={colors.muted}>{scan.result.message}</Text>
                ) : null}
              </Card>
            );
          })}
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr(
              'A read is kept for reference only. Saving and renaming happen in the Box, so this list can never create a second Pokémon.',
              '読み取りは参照用です。保存と名前変更はボックスで行うため、この一覧がポケモンを二重に作ることはありません。',
            )}
          </Text>
        </>
      )}

      {sorted.length > 0 ? (
        <Card style={{ backgroundColor: colors.surfaceAlt }}>
          <Text variant="caption" color={colors.muted}>{tr('WHY KEEP A HISTORY', '履歴を残す理由')}</Text>
          <Text variant="small" color={colors.ink}>
            {tr(
              'Compare a repaired read with the clean row in your Box, or check whether a suspicious scan was rejected. Nothing here is uploaded or used to train a model.',
              '補正された読み取りとボックスの正常な行を比較したり、疑わしいスキャンが拒否されたか確認できます。ここからアップロードやモデル学習は行いません。',
            )}
          </Text>
          <Button label={tr('Open Box', 'ボックスを開く')} onPress={() => selectTab('box')} variant="secondary" />
        </Card>
      ) : null}
    </Screen>
  );
}
