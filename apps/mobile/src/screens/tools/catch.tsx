import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { checkCatch, type Form } from '@pt/engine';
import { useApp } from '../../store';
import { useNav } from '../../navigation';
import { PokemonAvatar } from '../../components/pokemon';
import {
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  EmptyState,
  Input,
  Metric,
  Screen,
  SectionTitle,
  Segmented,
  SwitchControl,
  Text,
  TypePill,
} from '../../components/ui';
import { colors, spacing } from '../../theme';
import { matchesSpecies, normalizeSpeciesQuery } from '../../species-search';

type Mode = 'wild' | 'raid' | 'shadow';

const POPULAR_FORMS = ['pikachu', 'charizard', 'mewtwo', 'rayquaza', 'garchomp', 'kyogre'];

function displayName(form: Form, language: 'en' | 'ja'): string {
  return language === 'ja' ? form.nameJa : form.nameEn;
}

function levelLabel(levelX2: number): string {
  return levelX2 % 2 === 0 ? `L${levelX2 / 2}` : `L${(levelX2 / 2).toFixed(1)}`;
}

/**
 * A pre-catch check is not a scan. It narrows a CP into the spreads and levels
 * that could produce it, then sends the trainer to Auto IV when they have the
 * appraisal. Keeping that distinction in the copy prevents a list of possible
 * IVs from looking like a saved result.
 */
export function CatchCheckScreen() {
  const { bundle, forms, tr, language } = useApp();
  const { back } = useNav();
  const released = useMemo(() => bundle.forms.filter((form) => form.released), [bundle.forms]);
  const defaultForm = useMemo(
    () =>
      released.find((entry) => entry.dex === 25 && entry.id === 'pikachu') ??
      released.find((entry) => entry.dex === 25) ??
      released[0] ??
      null,
    [released],
  );
  const [formId, setFormId] = useState(defaultForm?.id ?? '');
  const [query, setQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [cpText, setCpText] = useState('');
  const [hpText, setHpText] = useState('');
  const [levelInput, setLevelInput] = useState('');
  const [mode, setMode] = useState<Mode>('wild');
  const [weatherBoosted, setWeatherBoosted] = useState(false);

  const form = forms.get(formId) ?? defaultForm;
  const needle = normalizeSpeciesQuery(query);
  const matches = useMemo(() => {
    if (!needle) return [];
    return released.filter((entry) => matchesSpecies(entry, query)).slice(0, 12);
  }, [needle, query, released]);
  const popular = useMemo(
    () => POPULAR_FORMS.map((id) => forms.get(id)).filter((entry): entry is Form => Boolean(entry)),
    [forms],
  );

  const cp = Number(cpText.replace(/\D/g, ''));
  const cpError = !cpText.trim()
    ? tr('Enter the CP shown in the encounter.', '遭遇画面のCPを入力してください。')
    : !Number.isFinite(cp) || cp <= 0
      ? tr('CP must be 1 or higher.', 'CPは1以上で入力してください。')
      : cp > 100_000
        ? tr('That CP is outside the game’s range.', 'そのCPはゲームの範囲外です。')
        : null;
  // Optional manual narrowing: Poke Genie's calculator also accepts a known
  // HP and level. A known level replaces the encounter range.
  const hpValue = hpText.trim() ? Number(hpText.replace(/\D/g, '')) : null;
  const levelNumber = Number(levelInput.replace(',', '.'));
  const levelInputValid =
    !levelInput.trim() ||
    (Number.isFinite(levelNumber) &&
      levelNumber >= 1 &&
      levelNumber <= 50 &&
      Math.abs(levelNumber * 2 - Math.round(levelNumber * 2)) < 1e-6);
  const levelX2 = levelInput.trim() && levelInputValid ? Math.round(levelNumber * 2) : undefined;
  const hp = hpValue !== null && Number.isInteger(hpValue) && hpValue >= 1 && hpValue <= 2000 ? hpValue : undefined;
  const manualInputError = !levelInputValid || (hpText.trim() !== '' && hp === undefined);
  const result = useMemo(
    () =>
      form && !cpError
        ? checkCatch(form, cp, {
            mode: mode === 'wild' ? 'wild' : 'raid',
            weatherBoosted,
            ivFloor: mode === 'shadow' ? 6 : undefined,
            levelX2,
            hp,
          })
        : null,
    [cp, cpError, form, hp, levelX2, mode, weatherBoosted],
  );

  const levels = useMemo(() => {
    if (!result || result.solutions.length === 0) return [];
    return [...new Set(result.solutions.map((row) => row.level))].sort((a, b) => a - b);
  }, [result]);
  const candidates = useMemo(() => {
    if (!result) return [];
    const seen = new Set<string>();
    return result.solutions.filter((row) => {
      const key = `${row.ivs.atk}/${row.ivs.def}/${row.ivs.sta}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 8);
  }, [result]);

  const chooseForm = (next: Form) => {
    setFormId(next.id);
    setQuery('');
    setPickerOpen(false);
  };

  if (!form) {
    return (
      <Screen title={tr('Catch Check', '捕獲チェック')} onBack={back}>
        <EmptyState
          icon="◎"
          title={tr('No released species', 'リリース済みの種族がありません')}
          body={tr('The bundled catalogue has no released forms to check.', '同梱カタログに確認できる種族がありません。')}
          action={<Button label={tr('Back', '戻る')} onPress={back} />}
        />
      </Screen>
    );
  }

  const levelText = levels.length === 0
    ? '—'
    : levels.length === 1
      ? levelLabel(levels[0]! * 2)
      : `${levelLabel(levels[0]! * 2)}–${levelLabel(levels[levels.length - 1]! * 2)}`;
  const best = result?.best ?? null;
  const raidRange = result?.raidRange ?? null;
  const perfectCpLabel =
    result && result.perfectCp.length > 1
      ? tr('PERFECT CP AT RANGE ENDS', '範囲端の100% CP')
      : tr('PERFECT CP AT THIS LEVEL', 'このレベルの100% CP');
  const perfectCpNote =
    result && result.perfectCp.length > 1
      ? tr('The lowest and highest level in this encounter range.', 'この遭遇範囲の最低レベルと最高レベルです。')
      : tr('The catch level this encounter uses.', 'この遭遇で使う捕獲レベルです。');

  return (
    <Screen
      title={tr('Catch Check', '捕獲チェック')}
      subtitle={tr('CP → possible IVs before you throw', '投げる前にCPから個体値を確認')}
      onBack={back}
    >
      <Card style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <PokemonAvatar form={form} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" color={colors.accent}>{tr('SPECIES', '種族')}</Text>
            <Text variant="heading">{displayName(form, language)}</Text>
            <Text variant="small" color={colors.muted}>#{String(form.dex).padStart(3, '0')} · {form.id}</Text>
            <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
              <TypePill type={form.type1} lang={language} />
              {form.type2 ? <TypePill type={form.type2} lang={language} /> : null}
            </View>
          </View>
          <Button
            label={pickerOpen ? tr('Close', '閉じる') : tr('Change', '変更')}
            onPress={() => setPickerOpen((open) => !open)}
            variant="ghost"
          />
        </View>

        {pickerOpen ? (
          <View style={{ gap: spacing.sm }}>
            <Input
              value={query}
              onChangeText={setQuery}
              placeholder={tr('Search by name, form or dex number', '名前・フォルム・図鑑番号で検索')}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel={tr('Search species', '種族を検索')}
              autoFocus
            />
            {needle ? (
              matches.length === 0 ? (
                <Text variant="small" color={colors.muted}>
                  {tr('No matching released species.', '該当する種族がありません。')}
                </Text>
              ) : (
                <View style={{ gap: 4 }}>
                  {matches.map((entry) => (
                    <Pressable
                      key={entry.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${displayName(entry, language)} #${entry.dex}`}
                      onPress={() => chooseForm(entry)}
                      style={({ pressed }) => ({
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        paddingHorizontal: spacing.sm,
                        borderRadius: 10,
                        backgroundColor: entry.id === form.id ? colors.accentSoft : colors.surfaceAlt,
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <PokemonAvatar form={entry} size={30} />
                      <Text variant="small" style={{ flex: 1 }} numberOfLines={1}>
                        {displayName(entry, language)}
                      </Text>
                      <Text variant="caption" color={colors.faint}>#{entry.dex}</Text>
                    </Pressable>
                  ))}
                </View>
              )
            ) : (
              <View style={{ gap: 4 }}>
                <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                  {tr('POPULAR CHECKS', 'よく使うチェック')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {popular.map((entry) => (
                    <Chip
                      key={entry.id}
                      label={displayName(entry, language)}
                      selected={entry.id === form.id}
                      onPress={() => chooseForm(entry)}
                    />
                  ))}
                </View>
              </View>
            )}
          </View>
        ) : null}
      </Card>

      <Segmented
        options={[
          { value: 'wild', label: tr('Wild catch', '野生') },
          { value: 'raid', label: tr('Raid catch', 'レイド') },
          { value: 'shadow', label: tr('Shadow raid', 'シャドウレイド') },
        ]}
        value={mode}
        onChange={(next) => setMode(next as Mode)}
      />

      <Card>
        <Input
          label={tr('CP SHOWN IN-GAME', 'ゲーム内のCP')}
          value={cpText}
          onChangeText={(text) => setCpText(text.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          placeholder={mode !== 'wild' ? tr('e.g. 2191', '例: 2191') : tr('e.g. 842', '例: 842')}
          accessibilityLabel={tr('Encounter CP', '遭遇CP')}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Input
              label={tr('HP (optional)', 'HP（任意）')}
              value={hpText}
              onChangeText={(text) => setHpText(text.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              placeholder={tr('e.g. 142', '例: 142')}
              accessibilityLabel={tr('Known HP', '分かっているHP')}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label={tr('LEVEL (optional)', 'レベル（任意）')}
              value={levelInput}
              onChangeText={(text) =>
                setLevelInput(text.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 4))
              }
              keyboardType="decimal-pad"
              placeholder={tr('e.g. 20.5', '例: 20.5')}
              accessibilityLabel={tr('Known level', '分かっているレベル')}
            />
          </View>
        </View>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'Know the HP or level? Enter them to narrow the spreads. A known level replaces the encounter range; use Wild catch for any caught level with no IV floor.',
            'HPやレベルが分かれば入力して候補を絞れます。レベルを入力すると遭遇範囲を置き換えます。捕獲済みで下限なしの場合は野生を選んでください。',
          )}
        </Text>
        {manualInputError ? (
          <Text variant="small" color={colors.warn}>
            {tr('HP must be 1–2000. Level must be 1–50, in half steps.', 'HPは1〜2000、レベルは1〜50の0.5刻みで入力してください。')}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="small">{tr('Weather boosted', '天候ブースト')}</Text>
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {mode !== 'wild'
                ? tr('Uses the L25 catch level instead of L20.', 'L20ではなくL25の捕獲レベルで計算します。')
                : tr('Uses the L1–35 wild range instead of L1–30.', 'L1〜30ではなくL1〜35の野生範囲で計算します。')}
            </Text>
          </View>
          <SwitchControl
            value={weatherBoosted}
            onValueChange={setWeatherBoosted}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor="#FFFFFF"
            accessibilityLabel={tr('Weather boosted encounter', '天候ブースト遭遇')}
          />
        </View>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {mode === 'shadow'
            ? tr('Shadow raids have a 6/6/6 IV floor. Only weather matching the boss’s type gives L25.', 'シャドウレイドの個体値下限は6/6/6です。ボスのタイプに合う天候のときだけL25になります。')
            : mode === 'raid'
              ? tr('Raid catches have a 10/10/10 IV floor. Only weather matching the boss’s type gives L25.', 'レイド捕獲の個体値下限は10/10/10です。ボスのタイプに合う天候のときだけL25になります。')
            : tr('Wild levels are 1–30, or 1–35 while weather boosted. CP alone cannot prove a spread.', '野生のレベルは1〜30、天候ブースト時は1〜35です。CPだけでは個体値は確定しません。')}
        </Text>
        {cpError ? <Text variant="small" color={colors.warn}>{cpError}</Text> : null}
      </Card>

      {!cpError && result ? (
        result.solutions.length === 0 ? (
          <Callout tone="warning" title={tr('No legal spread', '合法な個体値なし')}>
            {tr(
              'That CP is not possible for this species at these levels. Check the species form, the weather boost, and any HP or level you entered.',
              'この種族・このレベル範囲ではそのCPになりません。フォルム・天候ブースト・入力したHPやレベルを確認してください。',
            )}
          </Callout>
        ) : (
          <>
            <SectionTitle
              action={<Text variant="caption" color={colors.faint}>{tr('PRE-CATCH ONLY', '捕獲前のみ')}</Text>}
            >
              {tr('What this CP can be', 'このCPの可能性')}
            </SectionTitle>
            <Card>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <Metric label={tr('Spreads', '個体値パターン')} value={String(result.uniqueSpreads)} />
                <Metric label={tr('Level', 'レベル')} value={levelText} />
                <Metric
                  label={tr('Best IV total', '最高個体値合計')}
                  value={best ? `${best.ivs.atk + best.ivs.def + best.ivs.sta}/45` : '—'}
                  note={best ? `${best.ivs.atk}/${best.ivs.def}/${best.ivs.sta}` : undefined}
                />
              </View>
              {result.hundo ? (
                <Callout tone="success" title={tr('Hundo is possible', '100%の可能性あり')}>
                  {tr(
                    'A 15/15/15 spread can produce this CP. Check the appraisal before you throw; the CP alone is not proof.',
                    '15/15/15でこのCPになる可能性があります。投げる前にアセスメントを確認してください。CPだけでは確定しません。',
                  )}
                </Callout>
              ) : (
                <Callout tone="info" title={tr('No perfect spread', '100%なし')}>
                  {tr(
                    'No 15/15/15 spread produces this CP in this encounter range. A different species form or level may explain it.',
                    'この遭遇範囲で15/15/15になるCPではありません。別フォルムやレベルを確認してください。',
                  )}
                </Callout>
              )}
              <Divider />
              <Text variant="caption" color={colors.muted}>{perfectCpLabel}</Text>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                {result.perfectCp.map((row) => (
                  <Metric key={row.levelX2} label={levelLabel(row.levelX2)} value={String(row.cp)} />
                ))}
              </View>
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                {perfectCpNote}
              </Text>
            </Card>

            {raidRange ? (
              <Card>
                <Text variant="caption" color={colors.muted}>
                  {mode === 'shadow'
                    ? tr('SHADOW RAID CATCH CP RANGE', 'シャドウレイド捕獲CP範囲')
                    : tr('RAID CATCH CP RANGE', 'レイド捕獲CP範囲')}
                </Text>
                <View style={{ flexDirection: 'row', gap: spacing.md }}>
                  <Metric
                    label={tr('L20', 'L20')}
                    value={`${raidRange.base.min}–${raidRange.base.max}`}
                    note={`IV ${raidRange.floor}–15`}
                  />
                  <Metric
                    label={tr('L25 weather', 'L25天候')}
                    value={`${raidRange.boosted.min}–${raidRange.boosted.max}`}
                    note={`IV ${raidRange.floor}–15`}
                  />
                </View>
              </Card>
            ) : null}

            <SectionTitle
              action={<Text variant="caption" color={colors.faint}>{candidates.length} / {result.uniqueSpreads}</Text>}
            >
              {tr('Possible spreads', '個体値の候補')}
            </SectionTitle>
            <Card>
              {candidates.map((row) => (
                <View
                  key={`${row.ivs.atk}/${row.ivs.def}/${row.ivs.sta}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 }}
                >
                  <Text variant="mono" style={{ flex: 1 }}>
                    {row.ivs.atk}/{row.ivs.def}/{row.ivs.sta}
                  </Text>
                  <Text variant="caption" color={colors.muted}>{levelLabel(row.levelX2)}</Text>
                  <Text variant="mono" color={colors.accent}>{row.ivTotal}/45</Text>
                  {row.ivs.atk === 15 && row.ivs.def === 15 && row.ivs.sta === 15 ? (
                    <Text variant="caption" color={colors.gold} style={{ textTransform: 'none' }}>{tr('hundo', '100%')}</Text>
                  ) : null}
                </View>
              ))}
              {result.uniqueSpreads > candidates.length ? (
                <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                  {tr(
                    'Showing the highest-IV possibilities. Use the appraisal or Auto IV to narrow the rest.',
                    '個体値の高い候補を表示しています。残りはアセスメントか自動IVで絞り込んでください。',
                  )}
                </Text>
              ) : null}
            </Card>

            <Callout tone="info" title={tr('How to narrow it', '絞り込み方')}>
              {tr(
                'Catch Check uses species, CP and any HP or level you enter. Open Auto IV after the catch to read the appraisal bars and save the exact spread to your Box.',
                '捕獲チェックは種族・CP・入力したHPやレベルを使います。捕獲後に自動IVでアセスメントを読み取り、正確な個体値をボックスに保存してください。',
              )}
            </Callout>
          </>
        )
      ) : (
        <Callout tone="info" title={tr('CP cannot identify a Pokémon by itself', 'CPだけでは特定できません')}>
          {tr(
            'Enter a CP to see the spreads and levels that could produce it. The result is a shortlist, not a scan or a catch-rate prediction.',
            'CPを入力すると、そのCPになり得る個体値とレベルを表示します。結果は候補であり、スキャンや捕獲率の予測ではありません。',
          )}
        </Callout>
      )}
    </Screen>
  );
}