import React, { useMemo } from 'react';
import { View } from 'react-native';
import { GAME_SEARCH_PRESETS, buildDex, tradeFodder } from '@pt/engine';
import { useApp } from '../../store';
import { useNav } from '../../navigation';
import { Card, Divider, ProgressBar, Screen, SectionTitle, Text } from '../../components/ui';
import { colors, spacing } from '../../theme';
import { huntSummary } from '../../hunts';
import { useEventChecklists } from '../../use-event-checklists';

interface ToolCard {
  id: string;
  icon: string;
  titleEn: string;
  titleJa: string;
  detailEn: string;
  detailJa: string;
  stat: string;
  statEn: string;
  statJa: string;
  route: 'catchCheck' | 'huntBoard' | 'eventChecklists' | 'tradeShelf' | 'searchBuilder';
}

/**
 * The Field Kit is the front door to the between-battle tools. It is a route,
 * not a seventh tab: the app's six-tab shape stays stable, while every tool has
 * a reloadable /tools/... URL and one place to discover it.
 */
export function FieldKitScreen() {
  const { bundle, box, settings, language, tr } = useApp();
  const { summary: checklistSummary } = useEventChecklists();
  const { back, push, openScan, selectTab } = useNav();

  const summary = useMemo(() => {
    const entries = buildDex(bundle, box);
    const spares = tradeFodder(entries);
    const spareCount = spares.reduce((sum, entry) => sum + entry.spares, 0);
    return {
      species: entries.length,
      spareSpecies: spares.length,
      spareCount,
      hunts: huntSummary(settings.hunts),
    };
  }, [box, bundle, settings.hunts]);

  const cards: ToolCard[] = [
    {
      id: 'catch',
      icon: '◎',
      titleEn: 'Catch Check',
      titleJa: '捕獲チェック',
      detailEn: 'Turn a CP into possible IVs before you throw.',
      detailJa: '投げる前にCPから個体値の候補を確認。',
      stat: 'CP → IV',
      statEn: 'wild · raid · shadow',
      statJa: '野生・レイド・シャドウ',
      route: 'catchCheck',
    },
    {
      id: 'hunts',
      icon: '✦',
      titleEn: 'Hunt Board',
      titleJa: 'ハントボード',
      detailEn: 'Track shiny, hundo, lucky, XXL and XXS targets.',
      detailJa: '色違い・100%・キラ・XXL・XXSの目標を管理。',
      stat: `${summary.hunts.wanted}/${summary.hunts.targets}`,
      statEn: 'wanted / targets',
      statJa: '探索中 / 目標',
      route: 'huntBoard',
    },
    {
      id: 'checklists',
      icon: '✓',
      titleEn: 'Event Checklists',
      titleJa: 'イベントチェックリスト',
      detailEn: 'Per-event tasks from Today, your Box and hunts.',
      detailJa: '今日・ボックス・ハントからイベント別の項目を作成。',
      stat: `${checklistSummary.done}/${checklistSummary.items}`,
      statEn: 'done / items',
      statJa: '完了 / 項目',
      route: 'eventChecklists',
    },
    {
      id: 'trade',
      icon: '⇄',
      titleEn: 'Trade Shelf',
      titleJa: '交換シェルフ',
      detailEn: 'Plan a local LF/FT offer from wants and spares.',
      detailJa: '希望と余剰から端末内のLF/FT交換メモを作成。',
      stat: `${summary.spareCount}`,
      statEn: 'spare copies',
      statJa: '余剰',
      route: 'tradeShelf',
    },
    {
      id: 'search',
      icon: '⌕',
      titleEn: 'Search Builder',
      titleJa: '検索ビルダー',
      detailEn: "Build a filter for Pokémon GO's own search box.",
      detailJa: 'Pokémon GO本体の検索欄用の文字列を作成。',
      stat: String(GAME_SEARCH_PRESETS.length),
      statEn: 'presets',
      statJa: 'プリセット',
      route: 'searchBuilder',
    },
  ];

  const coreRows: Array<{ labelEn: string; labelJa: string; detailEn: string; detailJa: string; onPress: () => void }> = [
    {
      labelEn: 'Auto IV',
      labelJa: '自動IV',
      detailEn: 'Read the appraisal on-device and save a confident scan.',
      detailJa: '端末内でアセスメントを読み取り、高信頼の結果を保存。',
      onPress: openScan,
    },
    {
      labelEn: 'Box and Dex',
      labelJa: 'ボックスと図鑑',
      detailEn: 'Collection, IVs, ranks and the full species dex.',
      detailJa: '所持・個体値・順位・全種図鑑。',
      onPress: () => selectTab('box'),
    },
    {
      labelEn: 'Raid parties',
      labelJa: 'レイドパーティ',
      detailEn: 'Counters from your box, six slots and catch CP.',
      detailJa: 'ボックスから対策を選び、6枠と捕獲CPを確認。',
      onPress: () => selectTab('raids'),
    },
    {
      labelEn: 'PvP planner',
      labelJa: 'PvPプランナー',
      detailEn: 'Cup teams, IV Lab and breakpoint planning.',
      detailJa: 'カップチーム・個体値ラボ・ブレイクポイント。',
      onPress: () => selectTab('battle'),
    },
  ];

  return (
    <Screen
      title={tr('Field Kit', 'フィールドキット')}
      subtitle={tr('The jobs around the battle', 'バトルの前後を支えるツール')}
      onBack={back}
    >
      <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder }}>
        <Text variant="caption" color={colors.neonSoft}>{tr('ONE APP · FEWER TABS', '1つのアプリ・画面をまたがない')}</Text>
        <Text variant="title" color={colors.nightText}>{tr('Plan the whole hunt.', '狩り全体を計画。')}</Text>
        <Text variant="small" color={colors.nightMuted}>
          {tr(
            'These tools use the same local box and catalogue as Auto IV, raids and PvP. Nothing here needs a game login.',
            '自動IV・レイド・PvPと同じ端末内のボックスとカタログを使います。ゲームログインは不要です。',
          )}
        </Text>
      </Card>

      <SectionTitle>{tr('Tools', 'ツール')}</SectionTitle>
      <View style={{ gap: spacing.sm }}>
        {cards.map((card) => (
          <Card
            key={card.id}
            onPress={() => push({ name: card.route, key: `${card.route}:${Date.now()}` })}
            accessibilityLabel={`${language === 'ja' ? card.titleJa : card.titleEn}${card.id === 'checklists' ? `, ${card.stat} ${card.statEn}` : ''}`}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="heading" color={colors.accent}>{card.icon}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="heading">{language === 'ja' ? card.titleJa : card.titleEn}</Text>
                <Text variant="small" color={colors.muted}>{language === 'ja' ? card.detailJa : card.detailEn}</Text>
                <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                  {card.stat} · {language === 'ja' ? card.statJa : card.statEn}
                </Text>
                {card.id === 'checklists' && checklistSummary.items > 0 ? (
                  <ProgressBar percent={(checklistSummary.done / checklistSummary.items) * 100} />
                ) : null}
              </View>
              <Text variant="heading" color={colors.faint}>›</Text>
            </View>
          </Card>
        ))}
      </View>

      <SectionTitle>{tr('Already in the core loop', 'コアループにあります')}</SectionTitle>
      <Card>
        {coreRows.map((row, index) => (
          <View key={row.labelEn}>
            {index > 0 ? <Divider /> : null}
            <Card onPress={row.onPress} accessibilityLabel={language === 'ja' ? row.labelJa : row.labelEn} style={{ padding: 0, borderWidth: 0, backgroundColor: 'transparent' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 }}>
                <View style={{ flex: 1, gap: 1 }}>
                  <Text variant="small" style={{ fontWeight: '700' }}>{language === 'ja' ? row.labelJa : row.labelEn}</Text>
                  <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>{language === 'ja' ? row.detailJa : row.detailEn}</Text>
                </View>
                <Text variant="heading" color={colors.faint}>›</Text>
              </View>
            </Card>
          </View>
        ))}
      </Card>

      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          `${summary.species} released species in the local dex · ${summary.spareSpecies} species with spares. No account, upload or live game server access is used here.`,
          `端末内の図鑑は${summary.species}種・余剰のある種は${summary.spareSpecies}種。アカウント・アップロード・ゲームサーバー接続はありません。`,
        )}
      </Text>
    </Screen>
  );
}