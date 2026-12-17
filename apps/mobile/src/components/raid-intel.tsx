import React, { useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import {
  RAID_CATCH_BOOSTED_LEVEL_X2,
  RAID_CATCH_LEVEL_X2,
  TYPES,
  WEATHER_BOOSTED_TYPES,
  WEATHER_LABEL,
  catchableForm,
  catchCpRange,
  raidCatchIvFloor,
  type CounterRow,
  type Form,
  type RaidBoss,
  type TeamCoverage,
  type Weather,
} from '@pt/engine';
import { useApp } from '../store';
import { Button, Card, Divider, Metric, SectionTitle, Text, TypePill } from './ui';
import { PokemonAvatar } from './pokemon';
import { colors, spacing } from '../theme';

/**
 * Catalogue-wide raid intel. It is independent of the box, so it is labelled
 * with the assumptions it is computed under (L40, perfect, best legal moveset).
 */
export function TopCountersCard({ counters }: { counters: CounterRow[] }) {
  const { tr, language } = useApp();
  const { width } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? counters : counters.slice(0, 5);
  // At 320 px the rank, avatar and metrics leave too little for the name and
  // moves; move the numbers onto their own line instead of squeezing them.
  const compact = width < 360;

  return (
    <>
      <SectionTitle action={<Text variant="caption" color={colors.faint}>{tr('L40 · perfect', 'L40・理想個体')}</Text>}>
        {tr('Top counters in the game', '全体トップ対策')}
      </SectionTitle>
      {counters.length === 0 ? (
        <Card>
          <Text variant="body" color={colors.muted}>{tr('No ranked counters in this bundle.', 'このデータに対策候補がありません。')}</Text>
        </Card>
      ) : (
        <Card>
          {visible.map((row, index) => (
            <View key={row.form.id} style={{ gap: spacing.sm }}>
              {index > 0 ? <Divider /> : null}
              <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                <Text variant="heading" color={colors.faint} style={{ width: 20 }}>{index + 1}</Text>
                <PokemonAvatar form={row.form} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                    <Text variant="heading">{language === 'ja' ? row.form.nameJa : row.form.nameEn}</Text>
                    {row.form.isShadow ? <Text variant="caption" color={colors.gold}>{tr('shadow', 'シャドウ')}</Text> : null}
                    {row.form.isMega ? <Text variant="caption" color={colors.info}>{tr('mega', 'メガ')}</Text> : null}
                    {row.form.isPrimal ? <Text variant="caption" color={colors.info}>{tr('primal', 'ゲンシ')}</Text> : null}
                    {row.effectiveness > 1 ? <Text variant="caption" color={colors.accent}>{row.effectiveness.toFixed(2)}×</Text> : null}
                    {row.weatherBoosted ? <Text variant="caption" color={colors.warn}>{tr('weather', '天候')}</Text> : null}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    <TypePill type={row.form.type1} lang={language} />
                    {row.form.type2 ? <TypePill type={row.form.type2} lang={language} /> : null}
                  </View>
                  <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>{row.fast.name} / {row.charged.name}</Text>
                </View>
                {compact ? null : (
                  <View style={{ alignItems: 'flex-end', gap: 2, minWidth: 96 }}>
                    <Text variant="mono" color={colors.accent}>{row.dps.toFixed(1)} DPS</Text>
                    <Text variant="caption" color={colors.muted}>TTW ~{Math.round(row.ttw)}s</Text>
                    <Text variant="caption" color={colors.faint}>TDO {Math.round(row.tdo).toLocaleString('en-US')}</Text>
                  </View>
                )}
              </View>
              {compact ? (
                <View style={{ flexDirection: 'row', gap: spacing.md, marginLeft: 84 }}>
                  <Text variant="mono" color={colors.accent}>{row.dps.toFixed(1)} DPS</Text>
                  <Text variant="caption" color={colors.muted}>TTW ~{Math.round(row.ttw)}s</Text>
                  <Text variant="caption" color={colors.faint}>TDO {Math.round(row.tdo).toLocaleString('en-US')}</Text>
                </View>
              ) : null}
            </View>
          ))}
          {counters.length > 5 ? (
            <Button
              label={expanded ? tr('Show top 5', '上位5件') : tr(`Show all ${counters.length}`, `全${counters.length}件`)}
              expanded={expanded}
              onPress={() => setExpanded((value) => !value)}
              variant="ghost"
            />
          ) : null}
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr(
              'Ranked by DPS at level 40, 15/15/15 and the best legal moveset. TDO uses the boss’s worst moveset; TTW is one raider at this DPS before relobbies. Weather and lobby bonuses follow the settings above.',
              'L40・15/15/15・最適技でDPS順。TDOはボスの最悪技構成、TTWはこのDPSの1人分（再参加前）。天候とロビー補正は上の設定に従います。',
            )}
          </Text>
        </Card>
      )}
    </>
  );
}

/** Level 20 and weather-boosted level 25 catch ranges for the species awarded. */
export function CatchCpCard({
  boss,
  form,
  forms,
  weather,
}: {
  boss: RaidBoss;
  form: Form;
  forms: Map<string, Form>;
  weather: Weather;
}) {
  const { tr, language } = useApp();
  const catchRange = useMemo(() => {
    // A mega's catch is its ordinary species, never the mega's own stats, and
    // a shadow raid rolls a 6/6/6 floor rather than 10.
    const caught = catchableForm(form, forms.values());
    const floor = raidCatchIvFloor(boss.kind);
    return {
      floor,
      base: catchCpRange(caught, RAID_CATCH_LEVEL_X2, floor),
      boosted: catchCpRange(caught, RAID_CATCH_BOOSTED_LEVEL_X2, floor),
    };
  }, [boss.kind, form, forms]);

  const bossTypes: string[] = [form.type1, ...(form.type2 ? [form.type2] : [])];
  const boostedTypes = (WEATHER_BOOSTED_TYPES[weather] ?? []).filter((type) => bossTypes.includes(type));

  return (
    <>
      <SectionTitle>{tr('Raid catch CP', 'レイド捕獲CP')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Metric label={tr('L20', 'L20')} value={`${catchRange.base.min}–${catchRange.base.max}`} note={`IV ${catchRange.floor}–15`} />
          <Metric label={tr('L25 weather', 'L25天候')} value={`${catchRange.boosted.min}–${catchRange.boosted.max}`} note={`IV ${catchRange.floor}–15`} />
        </View>
        <Text variant="small" color={colors.muted}>
          {boostedTypes.length > 0
            ? tr(
                `Current weather (${WEATHER_LABEL[weather][language]}) boosts this boss: ${boostedTypes.join(', ')}.`,
                `現在の天候（${WEATHER_LABEL[weather][language]}）はこのボスを強化します: ${boostedTypes.join(', ')}。`,
              )
            : tr(
                'Current weather does not boost this boss; the weather CP needs matching weather at the catch.',
                '現在の天候はこのボスを強化しません。天候CPには捕獲時の天候一致が必要です。',
              )}
        </Text>
      </Card>
    </>
  );
}

/**
 * Max Battles cannot be ranked from this bundle: it has no Dynamax eligibility
 * data, and they award no catch. One card says both instead of two empty ones.
 */
export function MaxBattleIntelCard() {
  const { tr } = useApp();
  return (
    <>
      <SectionTitle>{tr('Max Battle intel', 'ダイマックス情報')}</SectionTitle>
      <Card>
        <Text variant="body" color={colors.muted}>
          {tr(
            'Max Battles only allow Dynamax Pokémon, and they award no catch. This bundle has no Dynamax eligibility data, so no counters or catch CP are shown — recommending something you cannot bring would be worse than none.',
            'ダイマックスバトルはダイマックスポケモン専用で、捕獲もありません。このデータにはダイマックス適性がないため、出せないポケモンを勧めないよう対策と捕獲CPは表示しません。',
          )}
        </Text>
      </Card>
    </>
  );
}

/** What the current six can hit, and what hits them back. */
export function TeamCoverageCard({ coverage }: { coverage: TeamCoverage }) {
  const { tr, language } = useApp();
  return (
    <>
      <SectionTitle action={<Text variant="caption" color={colors.faint}>{coverage.offense.length} / 18</Text>}>
        {tr('Team type coverage', 'パーティのタイプ範囲')}
      </SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {TYPES.map((type) => (
            <View key={type} style={{ opacity: coverage.offense.includes(type) ? 1 : 0.3 }}>
              <TypePill type={type} lang={language} />
            </View>
          ))}
        </View>
        <Divider />
        {coverage.weaknesses.length === 0 ? (
          <Text variant="small" color={colors.muted}>{tr('No shared weaknesses in this party.', 'このパーティに共通の弱点はありません。')}</Text>
        ) : (
          <Text variant="small" color={colors.muted}>
            {tr('Shared weaknesses', '共通の弱点')}: {coverage.weaknesses.slice(0, 5).map((entry) => `${entry.type} ×${entry.count}`).join(' · ')}
          </Text>
        )}
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Dimmed types are not hit super-effectively by any move in this party.', '暗いタイプはこのパーティの技で弱点を突けません。')}
        </Text>
      </Card>
    </>
  );
}
