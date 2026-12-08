import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import {
  GAME_SEARCH_FLAGS,
  GAME_SEARCH_PRESETS,
  buildGameSearch,
  gameSearchPreset,
  type GameSearchFlag,
  type GameSearchInput,
  type GameSearchPreset,
} from '@pt/engine';
import { useApp } from '../../store';
import { useNav } from '../../navigation';
import {
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  Input,
  Screen,
  SectionTitle,
  Segmented,
  Text,
} from '../../components/ui';
import { copyText } from '../../platform/clipboard';
import { colors, spacing } from '../../theme';

type FilterMode = 'include' | 'exclude';

const FLAG_LABELS: Record<GameSearchFlag, { en: string; ja: string }> = {
  shiny: { en: 'Shiny', ja: '色違い' },
  lucky: { en: 'Lucky', ja: 'キラ' },
  shadow: { en: 'Shadow', ja: 'シャドウ' },
  purified: { en: 'Purified', ja: 'リトレーン' },
  hundo: { en: 'Hundo · 4★', ja: '100% · 4★' },
  threeStar: { en: '3★ appraisal', ja: '3★評価' },
  zeroStar: { en: '0★ appraisal', ja: '0★評価' },
  legendary: { en: 'Legendary', ja: '伝説' },
  mythical: { en: 'Mythical', ja: '幻' },
};

const EXAMPLE_IDS = ['shiny', 'hundo', 'pvpGreat', 'recent', 'shadow'] as const;

function digits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

function numberOrNull(value: string): number | null {
  const clean = digits(value);
  return clean ? Number(clean) : null;
}

function flagLabel(flag: GameSearchFlag, language: 'en' | 'ja'): string {
  return language === 'ja' ? FLAG_LABELS[flag].ja : FLAG_LABELS[flag].en;
}

function toggleFlag(
  flags: GameSearchFlag[],
  flag: GameSearchFlag,
): GameSearchFlag[] {
  return flags.includes(flag) ? flags.filter((entry) => entry !== flag) : [...flags, flag];
}

export function SearchBuilderScreen() {
  const { tr, language, showNotice } = useApp();
  const { back } = useNav();
  const [include, setInclude] = useState<GameSearchFlag[]>([]);
  const [exclude, setExclude] = useState<GameSearchFlag[]>([]);
  const [mode, setMode] = useState<FilterMode>('include');
  const [cpMin, setCpMin] = useState('');
  const [cpMax, setCpMax] = useState('');
  const [ageDays, setAgeDays] = useState('');
  const [presetId, setPresetId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const input = useMemo<GameSearchInput>(
    () => ({
      include,
      exclude,
      cpMin: numberOrNull(cpMin),
      cpMax: numberOrNull(cpMax),
      ageDays: numberOrNull(ageDays),
    }),
    [ageDays, cpMax, cpMin, exclude, include],
  );
  const query = useMemo(() => buildGameSearch(input), [input]);
  const selectedPreset = presetId ? gameSearchPreset(presetId) : undefined;

  const applyPreset = (preset: GameSearchPreset) => {
    setInclude([...(preset.input.include ?? [])]);
    setExclude([...(preset.input.exclude ?? [])]);
    setCpMin(preset.input.cpMin != null ? String(preset.input.cpMin) : '');
    setCpMax(preset.input.cpMax != null ? String(preset.input.cpMax) : '');
    setAgeDays(preset.input.ageDays != null ? String(preset.input.ageDays) : '');
    setPresetId(preset.id);
    setCopied(false);
  };

  const chooseFlag = (flag: GameSearchFlag) => {
    if (mode === 'include') {
      setInclude((current) => toggleFlag(current, flag));
      setExclude((current) => current.filter((entry) => entry !== flag));
    } else {
      setExclude((current) => toggleFlag(current, flag));
      setInclude((current) => current.filter((entry) => entry !== flag));
    }
    setPresetId(null);
    setCopied(false);
  };

  const reset = () => {
    setInclude([]);
    setExclude([]);
    setCpMin('');
    setCpMax('');
    setAgeDays('');
    setPresetId(null);
    setCopied(false);
  };

  const copy = async () => {
    if (!query) return;
    const ok = await copyText(query);
    setCopied(ok);
    showNotice(
      ok
        ? tr('Search string copied. Paste it into Pokémon GO.', '検索文字列をコピーしました。Pokémon GOに貼り付けてください。')
        : tr('Clipboard unavailable.', 'クリップボードを使えません。'),
      ok ? 'success' : 'warning',
    );
  };

  const activeFlags = mode === 'include' ? include : exclude;
  const examples = EXAMPLE_IDS.map((id) => gameSearchPreset(id)).filter(
    (preset): preset is GameSearchPreset => Boolean(preset),
  );

  return (
    <Screen
      title={tr('Search Builder', '検索ビルダー')}
      subtitle={tr(
        "Build a string for Pokémon GO's own inventory search.",
        'Pokémon GO本体の検索欄に貼る文字列を作ります。',
      )}
      onBack={back}
    >
      <Callout tone="info" title={tr('This is not the Box search', 'ボックスの検索ではありません')}>
        {tr(
          "These terms go in the game's search box. The app's Box search is separate and uses iv>90, rank<100 and tag:trade.",
          'この文字列はゲーム本体の検索欄用です。アプリのボックス検索は別で、iv>90・rank<100・tag:trade を使います。',
        )}
      </Callout>

      <SectionTitle
        action={<Text variant="caption" color={colors.faint}>{tr('CURATED', 'プリセット')}</Text>}
      >
        {tr('Start from a preset', 'プリセットから始める')}
      </SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {GAME_SEARCH_PRESETS.map((preset) => (
          <Chip
            key={preset.id}
            label={language === 'ja' ? preset.labelJa : preset.labelEn}
            selected={presetId === preset.id}
            onPress={() => applyPreset(preset)}
          />
        ))}
      </ScrollView>
      {selectedPreset ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
          <Text variant="heading">
            {language === 'ja' ? selectedPreset.labelJa : selectedPreset.labelEn}
          </Text>
          <Text variant="small" color={colors.muted}>
            {language === 'ja' ? selectedPreset.descriptionJa : selectedPreset.descriptionEn}
          </Text>
          <Text
            variant="mono"
            selectable
            style={{
              backgroundColor: colors.surfaceAlt,
              borderRadius: 8,
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.sm,
            }}
          >
            {buildGameSearch(selectedPreset.input)}
          </Text>
          <Text variant="caption" color={colors.accent}>
            {tr('APPLIED TO THE BUILDER', 'ビルダーに適用済み')}
          </Text>
        </Card>
      ) : null}

      <SectionTitle
        action={<Text variant="caption" color={colors.faint}>{tr('AND', 'AND')}</Text>}
      >
        {tr('Filters', 'フィルター')}
      </SectionTitle>
      <Card>
        <Segmented
          options={[
            { value: 'include', label: tr('Include', '含める') },
            { value: 'exclude', label: tr('Exclude', '除外') },
          ]}
          value={mode}
          onChange={(value) => {
            setMode(value as FilterMode);
            setCopied(false);
          }}
        />
        <Text variant="caption" color={colors.muted}>
          {mode === 'include'
            ? tr('MATCH ALL OF THESE', 'すべて満たす')
            : tr('MATCH NONE OF THESE', 'どれも含めない')}
        </Text>
        <Text variant="small" color={colors.muted}>
          {tr(
            'Include chips are joined with & (AND), not a comma. The builder deliberately uses AND so a copied filter is precise; the game’s comma is an OR operator and is not used here.',
            '含めるチップはカンマではなく &（AND）で結合します。コピーした条件を正確にするため、このビルダーはANDだけを使います。ゲームのカンマはOR演算子ですがここでは使いません。',
          )}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {GAME_SEARCH_FLAGS.map((flag) => (
            <Chip
              key={flag}
              label={flagLabel(flag, language)}
              selected={activeFlags.includes(flag)}
              onPress={() => chooseFlag(flag)}
              color={mode === 'exclude' ? colors.danger : colors.accent}
            />
          ))}
        </View>
        {exclude.length > 0 ? (
          <View style={{ gap: 4 }}>
            <Divider />
            <Text variant="caption" color={colors.danger}>
              {tr('EXCLUDED', '除外中')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {exclude.map((flag) => (
                <Chip
                  key={flag}
                  label={flagLabel(flag, language)}
                  selected
                  color={colors.danger}
                  onPress={() => chooseFlag(flag)}
                />
              ))}
            </View>
          </View>
        ) : null}
      </Card>

      <SectionTitle>{tr('CP and age', 'CPと期間')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Input
              label={tr('CP minimum', 'CP下限')}
              value={cpMin}
              onChangeText={(value) => {
                setCpMin(digits(value));
                setPresetId(null);
                setCopied(false);
              }}
              keyboardType="number-pad"
              placeholder="e.g. 1500"
              accessibilityLabel={tr('Minimum CP', 'CP下限')}
            />
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr('cp1500- means 1500 or more', 'cp1500- は1500以上')}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label={tr('CP maximum', 'CP上限')}
              value={cpMax}
              onChangeText={(value) => {
                setCpMax(digits(value));
                setPresetId(null);
                setCopied(false);
              }}
              keyboardType="number-pad"
              placeholder="e.g. 1500"
              accessibilityLabel={tr('Maximum CP', 'CP上限')}
            />
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr('cp-1500 means 1500 or less', 'cp-1500 は1500以下')}
            </Text>
          </View>
        </View>
        <Input
          label={tr('Caught in the last N days', '直近N日以内に捕獲')}
          value={ageDays}
          onChangeText={(value) => {
            const clean = digits(value);
            setAgeDays(clean ? String(Math.min(30, Number(clean))) : '');
            setPresetId(null);
            setCopied(false);
          }}
          keyboardType="number-pad"
          placeholder="0–30, blank for none"
          accessibilityLabel={tr('Age in days', '日数')}
        />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'age0 is the last 24 hours; age0-7 is the last seven days. Blank leaves the term out.',
            'age0 は直近24時間、age0-7 は直近7日です。空欄なら条件を付けません。',
          )}
        </Text>
      </Card>

      <SectionTitle
        action={<Text variant="caption" color={colors.faint}>{tr('PASTE IN GAME', 'ゲームに貼り付け')}</Text>}
      >
        {tr('Your search string', '検索文字列')}
      </SectionTitle>
      <Card style={{ borderColor: query ? colors.accent : colors.border, borderWidth: 1.5 }}>
        <Text variant="caption" color={colors.muted}>{tr('GAME SEARCH', 'ゲーム検索')}</Text>
        {query ? (
          <Text
            variant="mono"
            selectable
            style={{
              backgroundColor: colors.surfaceAlt,
              borderRadius: 8,
              padding: spacing.sm,
              minHeight: 44,
            }}
          >
            {query}
          </Text>
        ) : (
          <Text variant="body" color={colors.muted}>
            {tr('No filters selected yet. Add one to build a string.', 'まだ条件がありません。条件を追加してください。')}
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={copied ? tr('Copied', 'コピー済み') : tr('Copy string', '文字列をコピー')}
            onPress={() => void copy()}
            disabled={!query}
            style={{ flex: 1 }}
          />
          <Button
            label={tr('Clear', 'クリア')}
            onPress={reset}
            variant="secondary"
            disabled={!query && !cpMin && !cpMax && !ageDays && include.length === 0 && exclude.length === 0}
          />
        </View>
      </Card>

      <SectionTitle>{tr('Curated examples', 'プリセット例')}</SectionTitle>
      {examples.map((preset) => (
        <Card
          key={preset.id}
          onPress={() => applyPreset(preset)}
          accessibilityLabel={language === 'ja' ? preset.labelJa : preset.labelEn}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text variant="heading" style={{ flex: 1 }}>
              {language === 'ja' ? preset.labelJa : preset.labelEn}
            </Text>
            <Text variant="caption" color={colors.accent}>{tr('USE', '使う')}</Text>
          </View>
          <Text variant="small" color={colors.muted}>
            {language === 'ja' ? preset.descriptionJa : preset.descriptionEn}
          </Text>
          <Text variant="mono" color={colors.accent} selectable>
            {buildGameSearch(preset.input)}
          </Text>
        </Card>
      ))}

      <SectionTitle>{tr('Syntax', '構文')}</SectionTitle>
      <Card>
        <Text variant="small" color={colors.ink}>
          <Text variant="mono" color={colors.accent}>&amp;</Text>{' '}
          {tr('means AND. Every selected include term must match.', 'はAND。含める条件をすべて満たします。')}
        </Text>
        <Text variant="small" color={colors.ink}>
          <Text variant="mono" color={colors.accent}>!</Text>{' '}
          {tr('before a term excludes it.', 'を付けると除外します。')}
        </Text>
        <Text variant="small" color={colors.ink}>
          <Text variant="mono" color={colors.accent}>4* / 3* / 0*</Text>{' '}
          {tr('are the in-game appraisal star tiers.', 'はゲーム内の評価スターです。')}
        </Text>
        <Text variant="small" color={colors.ink}>
          <Text variant="mono" color={colors.accent}>cp-1500 / cp1500- / cp1000-1500</Text>{' '}
          {tr('are CP maximum, minimum and range searches.', 'はCP上限・下限・範囲です。')}
        </Text>
        <Text variant="small" color={colors.ink}>
          <Text variant="mono" color={colors.accent}>age0-7</Text>{' '}
          {tr('means caught in the last seven days.', 'は直近7日以内の捕獲です。')}
        </Text>
        <Divider />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'The game ignores parentheses; this builder never emits them. Strings are case-insensitive in game. Nothing here is uploaded.',
            'ゲームは括弧を無視するため、このビルダーは括弧を出しません。大文字小文字は区別されません。ここから何もアップロードされません。',
          )}
        </Text>
      </Card>
    </Screen>
  );
}
