import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {
  DEFAULT_LOBBY,
  breakpointPlan,
  formatCost,
  formatLevel,
  nextBreakpoint,
  optimisePowerUps,
  powerUpCostBetween,
  topCupCandidates,
  type CupRules,
  type Form,
  type OwnedPokemon,
} from '@pt/engine';
import { useApp } from '../store';
import { useNav } from '../navigation';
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
  Text,
  TypePill,
} from '../components/ui';
import { PokemonAvatar } from '../components/pokemon';
import { colors, radius, spacing } from '../theme';
import { levelLabel } from '../format';
import { bestPairVs, estimateCupMatchups } from '../pvp-estimate';

export function BreakpointScreen() {
  const { box, forms, moves, bundle, settings, tr, language, pro, now } = useApp();
  const { route, back, push } = useNav();
  const [selectedId, setSelectedId] = useState<string | null>(route.name === 'breakpoints' ? route.pokemonId ?? null : null);
  const [fastId, setFastId] = useState<string | null>(null);
  const [bossId, setBossId] = useState<string>('neutral');
  const [mode, setMode] = useState<'list' | 'budget'>('list');
  const [budget, setBudget] = useState(String(settings.dustBudget));

  const selected = box.find((m) => m.id === (selectedId ?? box[0]?.id)) ?? box[0];
  const form = selected ? forms.get(selected.formId) : undefined;
  const boss = bossId === 'neutral' ? undefined : bundle.bosses.find((b) => b.id === bossId);
  const bossForm = boss ? forms.get(boss.formId) : undefined;
  const legalFast = form?.fastMoves.map((id) => moves.get(id)).filter(Boolean) ?? [];
  const chosenFast = legalFast.find((m) => m?.id === fastId) ?? legalFast.find((m) => m?.id === selected?.fastMove) ?? legalFast[0];
  const plan = useMemo(() => {
    if (!form || !selected || !chosenFast) return null;
    return breakpointPlan({
      form,
      ivs: { atk: selected.ivAtk, def: selected.ivDef, sta: selected.ivSta },
      fromLevelX2: selected.levelX2,
      move: chosenFast,
      bossDefence: boss?.bossDef ?? 200,
      lobby: { ...DEFAULT_LOBBY, weather: settings.weather },
      bossTypes: bossForm ? [bossForm.type1, ...(bossForm.type2 ? [bossForm.type2] : [])] : ['normal'],
      shadow: selected.flags.shadow,
      bestBuddy: selected.flags.bestBuddy,
    });
  }, [boss?.bossDef, bossForm, chosenFast, form, selected, settings.weather]);

  const shopping = useMemo(() => {
    const rows: Array<{ mon: OwnedPokemon; form: Form; level: number; dust: number; damage: number }> = [];
    for (const mon of box) {
      const monForm = forms.get(mon.formId);
      if (!monForm || mon.levelX2 >= 100) continue;
      const fast = monForm.fastMoves.map((id) => moves.get(id)).find(Boolean);
      if (!fast) continue;
      const next = nextBreakpoint({
        form: monForm,
        ivs: { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta },
        fromLevelX2: mon.levelX2,
        move: fast,
        bossDefence: boss?.bossDef ?? 200,
        lobby: { ...DEFAULT_LOBBY, weather: settings.weather },
        bossTypes: bossForm ? [bossForm.type1, ...(bossForm.type2 ? [bossForm.type2] : [])] : ['normal'],
        shadow: mon.flags.shadow,
        bestBuddy: mon.flags.bestBuddy,
      });
      if (next) rows.push({ mon, form: monForm, level: next.level, dust: next.dust, damage: next.damage });
    }
    return rows.sort((a, b) => a.dust - b.dust);
  }, [boss?.bossDef, bossForm, box, forms, moves, settings.weather]);

  const optimiser = useMemo(() => {
    if (!pro || mode !== 'budget') return null;
    const numeric = Math.max(0, Number(budget.replace(/[^0-9]/g, '')) || 0);
    return optimisePowerUps({ box, forms, moves, budgetDust: numeric, targetLevelX2: 80 });
  }, [box, budget, forms, mode, moves, pro]);

  if (!selected || !form) {
    return (
      <Screen title={tr('Breakpoints', 'ブレイクポイント')} onBack={back}>
        <EmptyState icon="↑" title={tr('Add an attacker first', 'まずポケモンを追加')} body={tr('The planner needs at least one Pokémon in your box.', '計画にはボックスに1匹以上のポケモンが必要です。')} action={<Button label={tr('Back', '戻る')} onPress={back} />} />
      </Screen>
    );
  }

  const next = plan?.next;
  const currentDamage = plan?.rows.find((row) => row.levelX2 === selected.levelX2)?.damage ?? 0;

  return (
    <Screen title={tr('Breakpoint planner', 'ブレイクポイント計画')} subtitle={language === 'ja' ? form.nameJa : form.nameEn} onBack={back}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {box.map((mon) => {
          const monForm = forms.get(mon.formId);
          return (
            <Chip
              key={mon.id}
              label={`${monForm?.nameEn ?? mon.formId} · L${levelLabel(mon.levelX2)}`}
              selected={mon.id === selected.id}
              onPress={() => { setSelectedId(mon.id); setFastId(null); }}
            />
          );
        })}
      </ScrollView>
      <Card>
        <Text variant="caption" color={colors.muted}>{tr('FAST MOVE', 'ノーマルアタック')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {legalFast.map((move) => (
            <Chip key={move!.id} label={move!.name} selected={chosenFast?.id === move!.id} onPress={() => setFastId(move!.id)} />
          ))}
        </ScrollView>
        <Text variant="caption" color={colors.muted}>{tr('TARGET', '対象')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Chip label={tr('Neutral raid boss', '中立レイドボス')} selected={bossId === 'neutral'} onPress={() => setBossId('neutral')} />
          {bundle.bosses.filter((b) => b.endsAt >= now).map((b) => {
            const bf = forms.get(b.formId);
            return <Chip key={b.id} label={bf?.nameEn ?? b.formId} selected={bossId === b.id} onPress={() => setBossId(b.id)} />;
          })}
        </ScrollView>
        {boss && bossForm ? (
          <Text variant="small" color={colors.muted}>Boss defence {boss.bossDef} · {tr('worst case', '最悪ケース')}</Text>
        ) : null}
      </Card>

      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Metric label={tr('Current', '現在')} value={`L${formatLevel(selected.levelX2)}`} />
          <Metric label={tr('Fast damage', 'ノーマル威力')} value={String(currentDamage)} />
          <Metric label={tr('Next', '次')} value={next ? `L${next.level}` : '—'} note={next ? `${next.dust.toLocaleString('en-US')} dust` : undefined} />
        </View>
        {next ? (
          <Callout tone="success" title={tr('Next breakpoint', '次のブレイクポイント')}>
            {tr(
              `L${next.level} adds ${next.damage - currentDamage} fast-move damage for ${next.dust.toLocaleString('en-US')} dust and ${next.candy} candy.`,
              `L${next.level}でノーマルアタックが${next.damage - currentDamage}増えます。ほしのすな${next.dust.toLocaleString('en-US')}・アメ${next.candy}。`,
            )}
          </Callout>
        ) : (
          <Callout tone="info">{tr('No further breakpoint before level 50.', 'L50までこれ以上のブレイクポイントはありません。')}</Callout>
        )}
      </Card>

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{tr('DUST · DAMAGE', 'すな · 威力')}</Text>}>{tr('Level by level', 'レベル別')}</SectionTitle>
      <Card>
        {plan?.rows.map((row) => (
          <View
            key={row.levelX2}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingVertical: 3,
              backgroundColor: row.levelX2 === next?.levelX2 ? colors.accentSoft : 'transparent',
              borderRadius: 4,
            }}
          >
            <Text variant="mono" color={row.levelX2 === selected.levelX2 ? colors.accent : colors.muted} style={{ width: 48 }}>
              L{row.level}
            </Text>
            <Text variant="mono" style={{ width: 52 }}>{row.damage}</Text>
            <Text variant="mono" color={colors.muted} style={{ flex: 1 }}>{row.dust.toLocaleString('en-US')}</Text>
            {row.isBreakpoint ? <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>{tr('breakpoint', '更新')}</Text> : null}
          </View>
        ))}
      </Card>

      <Segmented
        options={[
          { value: 'list', label: tr('Shopping list', '買い物リスト') },
          { value: 'budget', label: tr('Budget plan', '予算プラン') },
        ]}
        value={mode}
        onChange={setMode}
      />

      {mode === 'list' ? (
        <>
          <SectionTitle>{tr('Next breakpoint for every attacker', '全員の次のブレイクポイント')}</SectionTitle>
          {shopping.length === 0 ? (
            <Card><Text variant="small" color={colors.muted}>{tr('No further breakpoints in this box.', 'このボックスに次のブレイクポイントはありません。')}</Text></Card>
          ) : (
            shopping.slice(0, 12).map(({ mon, form: monForm, level, dust, damage }) => (
              <Card key={mon.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <PokemonAvatar form={monForm} size={34} thumbnailUri={mon.thumbnailUri} />
                  <View style={{ flex: 1 }}>
                    <Text variant="small" style={{ fontWeight: '700' }}>{mon.nickname || monForm.nameEn}</Text>
                    <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>L{formatLevel(mon.levelX2)} → L{level} · {damage} damage</Text>
                  </View>
                  <Text variant="mono" color={colors.accent}>{dust.toLocaleString('en-US')}</Text>
                </View>
              </Card>
            ))
          )}
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr('Costs are cumulative from each Pokémon’s current level. The budget-constrained plan is Pro.', 'コストは各ポケモンの現在レベルからの累計です。予算制約プランはProです。')}
          </Text>
        </>
      ) : !pro ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
          <Text variant="caption" color={colors.accent}>{tr('PRO', 'Pro')}</Text>
          <Text variant="heading">{tr('Budget-constrained power-ups', '予算内の強化計画')}</Text>
          <Text variant="small" color={colors.muted}>{tr('Give the optimiser your dust budget and it picks the upgrades with the best DPS per 1,000 dust across the whole box.', 'ほしのすな予算を渡すと、ボックス全体から1,000すなあたりのDPS効率が最良の強化を選びます。')}</Text>
          <Button label={tr('See Pro', 'Proを見る')} onPress={() => push({ name: 'pro', key: `pro:${Date.now()}` })} />
        </Card>
      ) : (
        <>
          <Card>
            <Text variant="caption" color={colors.muted}>{tr('DUST BUDGET', 'すな予算')}</Text>
            <Input value={budget} onChangeText={setBudget} keyboardType="number-pad" />
          </Card>
          {optimiser ? (
            <Card>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <Metric label={tr('Spent', '使用')} value={optimiser.totalDust.toLocaleString('en-US')} />
                <Metric label={tr('Remaining', '残り')} value={optimiser.remainingDust.toLocaleString('en-US')} />
                <Metric label={tr('Skipped', '見送り')} value={String(optimiser.skipped)} />
              </View>
              <Divider />
              {optimiser.items.slice(0, 15).map((item) => (
                <View key={item.pokemonId} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="small" style={{ flex: 1 }}>{language === 'ja' ? item.nameJa : item.nameEn}</Text>
                  <Text variant="caption" color={colors.muted}>L{formatLevel(item.fromLevelX2)} → L{formatLevel(item.toLevelX2)}</Text>
                  <Text variant="mono" color={colors.accent}>+{item.dpsGain}</Text>
                  <Text variant="mono" color={colors.muted}>{item.dust.toLocaleString('en-US')}</Text>
                </View>
              ))}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}

export function CupCandidateScreen() {
  const { bundle, forms, moves, box, tr, language, now } = useApp();
  const { route, back, push } = useNav();
  const cupId = route.name === 'cupCandidate' ? route.cupId : '';
  const pokemonId = route.name === 'cupCandidate' ? route.pokemonId : '';
  const cup = bundle.cups.find((c) => c.id === cupId);
  const mon = box.find((m) => m.id === pokemonId);

  const candidates = useMemo(() => (cup ? topCupCandidates(mon ? [mon] : [], forms, cup, 10) : []), [cup, forms, mon]);
  const candidate = candidates[0];

  if (!cup || !mon || !candidate) {
    return (
      <Screen title={tr('Candidate', '候補')} onBack={back}>
        <EmptyState icon="◇" title={tr('Not eligible', '対象外')} body={tr('This Pokémon cannot be built for this cup, or is no longer in your box.', 'このポケモンはこのカップ用に育成できないか、ボックスにありません。')} action={<Button label={tr('Back', '戻る')} onPress={back} />} />
      </Screen>
    );
  }

  const form = candidate.form;
  const matchups = estimateCupMatchups({ form, ivs: candidate.ivs, levelX2: candidate.levelX2 }, cup, forms, moves);
  const wins = matchups.filter((m) => m.win).length;
  const cost = powerUpCostBetween(mon.levelX2, candidate.levelX2, {
    shadow: mon.flags.shadow,
    purified: mon.flags.purified,
  });
  const pair = bestPairVs(form, moves, ['normal']);
  const verdict = candidate.rank <= 100 && wins >= 10 ? 'build' : candidate.rank <= 300 || wins >= 8 ? 'consider' : 'skip';

  return (
    <Screen title={language === 'ja' ? form.nameJa : form.nameEn} subtitle={`${language === 'ja' ? cup.nameJa : cup.nameEn} · #${candidate.rank}`} onBack={back}>
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <PokemonAvatar form={form} size={64} thumbnailUri={mon.thumbnailUri} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <TypePill type={form.type1} lang={language} />
              {form.type2 ? <TypePill type={form.type2} lang={language} /> : null}
            </View>
            <Text variant="small" color={colors.muted}>{candidate.ivs.atk}/{candidate.ivs.def}/{candidate.ivs.sta} · L{formatLevel(candidate.levelX2)} · CP {candidate.cp}</Text>
            <Text variant="small" color={colors.accent}>#{candidate.rank} {tr('at this cap', 'この上限で')} · {candidate.statProduct.toFixed(0)} SP</Text>
          </View>
        </View>
        <Divider />
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Metric label={tr('Build dust', '育成すな')} value={cost.dust.toLocaleString('en-US')} />
          <Metric label={tr('Candy', 'アメ')} value={String(cost.candy)} />
          <Metric label={tr('XL', 'XL')} value={String(cost.xl)} />
        </View>
        <Text variant="small" color={colors.muted}>{pair ? `${pair.fast.name} / ${pair.charged.name}` : tr('No legal moveset in this bundle.', 'このデータに合法な技構成がありません。')}</Text>
      </Card>

      <Card style={{ borderColor: verdict === 'build' ? colors.accent : verdict === 'consider' ? colors.warn : colors.danger, borderWidth: 1.5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ backgroundColor: verdict === 'build' ? colors.accent : verdict === 'consider' ? colors.warn : colors.danger, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text variant="caption" color="#FFFFFF" style={{ textTransform: 'none' }}>{verdict === 'build' ? tr('Build it', '育成推奨') : verdict === 'consider' ? tr('Consider', '検討') : tr('Skip', '見送り')}</Text>
          </View>
          <Text variant="small" color={colors.muted} style={{ flex: 1 }}>
            {tr(`${wins} projected wins in the top 20`, `上位20匹に対して${wins}勝予測`)}
          </Text>
        </View>
        <Text variant="small" color={colors.muted}>
          {tr('Projection compares effective damage × effective HP with best legal movesets, no shields and no swaps. It is a filter, not a guarantee.', '予測は実効ダメージ×実効HPを合法技構成で比較したものです。シールド・交代なし。判断の目安であり保証ではありません。')}
        </Text>
      </Card>

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{wins} W / {matchups.length - wins} L</Text>}>
        {tr('Projected matchups', '対面予測')}
      </SectionTitle>
      <Card>
        {matchups.map((matchup) => (
          <View key={matchup.opponent.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 2 }}>
            <Text variant="caption" color={matchup.win ? colors.accent : colors.danger} style={{ width: 28 }}>{matchup.win ? 'W' : 'L'}</Text>
            <Text variant="small" style={{ flex: 1 }}>{language === 'ja' ? matchup.opponent.nameJa : matchup.opponent.nameEn}</Text>
            <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
              {matchup.opponentIvs.atk}/{matchup.opponentIvs.def}/{matchup.opponentIvs.sta} · {Math.round(matchup.margin * 100)}%
            </Text>
          </View>
        ))}
      </Card>

      <Card>
        <Text variant="caption" color={colors.muted}>{tr('NEXT BREAKPOINT', '次のブレイクポイント')}</Text>
        {pair ? (() => {
          const plan = breakpointPlan({
            form,
            ivs: candidate.ivs,
            fromLevelX2: candidate.levelX2,
            move: pair.fast,
            bossDefence: 200,
            lobby: { ...DEFAULT_LOBBY },
            bossTypes: ['normal'],
            shadow: mon.flags.shadow,
          });
          return plan.next ? (
            <Text variant="small">
              L{plan.next.level} · {plan.next.damage} damage · {plan.next.dust.toLocaleString('en-US')} dust
            </Text>
          ) : (
            <Text variant="small" color={colors.muted}>{tr('No further breakpoint before 50.', 'L50までなし')}</Text>
          );
        })() : null}
        <Button label={tr('Open breakpoint planner', 'ブレイクポイント計画')} onPress={() => push({ name: 'breakpoints', key: `bp:${mon.id}`, pokemonId: mon.id })} variant="secondary" />
      </Card>

      <Callout tone="info" title={tr('What this costs', '必要なコスト')}>
        {formatCost(cost)} · {tr('starting from level', '開始レベル')} {levelLabel(mon.levelX2)}
      </Callout>
    </Screen>
  );
}
