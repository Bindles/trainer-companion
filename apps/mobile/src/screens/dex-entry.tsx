import React, { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import {
  attackAtLevel,
  cpAtLevel,
  evolutionTraits,
  moveCycle,
  type Form,
  type Move,
  type OwnedPokemon,
} from '@pt/engine';
import { useApp } from '../store';
import { useNav } from '../navigation';
import { PokemonAvatar } from '../components/pokemon';
import { EvolutionTreeCard } from '../components/evolution';
import { evolutionTraitsText } from '../evolution-copy';
import {
  Button,
  Callout,
  Card,
  Divider,
  EmptyState,
  Metric,
  Screen,
  SectionTitle,
  Text,
  TypePill,
} from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { cycleHunt, findHunt, huntsForDex } from '../hunts';

interface FormMoveset {
  fast: Move;
  charged: Move;
  dps: number;
}

function bestMovesetsForForm(form: Form, moves: Map<string, Move>): FormMoveset[] {
  const fasts = form.fastMoves
    .map((id) => moves.get(id))
    .filter((move): move is Move => Boolean(move?.isFast));
  const chargeds = form.chargedMoves
    .map((id) => moves.get(id))
    .filter((move): move is Move => Boolean(move && !move.isFast));
  const attack = attackAtLevel(form, { atk: 15, def: 15, sta: 15 }, 80);
  const rows: FormMoveset[] = [];
  for (const fast of fasts) {
    for (const charged of chargeds) {
      const cycle = moveCycle(fast, charged, attack, 200, [1], [1]);
      rows.push({ fast, charged, dps: cycle.dps });
    }
  }
  return rows.sort((a, b) => b.dps - a.dps);
}

function formNotes(form: Form): string[] {
  const notes: string[] = [];
  if (form.isShadow) notes.push('Shadow');
  if (form.isMega) notes.push('Mega');
  if (form.isPrimal) notes.push('Primal');
  if (!form.released) notes.push('Unreleased');
  return notes;
}

export function DexEntryScreen() {
  const { bundle, box, moves, tr, language, settings, setSetting, showNotice } = useApp();
  const { route, back, push } = useNav();
  const dex = route.name === 'dexEntry' ? route.dex : 0;

  const forms = useMemo(
    () => bundle.forms.filter((form) => form.dex === dex && form.released),
    [bundle.forms, dex],
  );
  const owned = useMemo(
    () => box.filter((mon) => forms.some((form) => form.id === mon.formId)),
    [box, forms],
  );
  const primary = forms[0];

  if (!primary) {
    return (
      <Screen title={tr('Pokédex', '図鑑')} onBack={back}>
        <EmptyState
          icon="◌"
          title={tr('Entry not found', '項目が見つかりません')}
          body={tr('This species is not in the bundled catalogue.', 'この種族は同梱カタログにありません。')}
          action={<Button label={tr('Back to Dex', '図鑑へ戻る')} onPress={back} />}
        />
      </Screen>
    );
  }

  const nameEn = primary.nameEn.replace(/\s*\(.+\)$/, '');
  const nameJa = primary.nameJa.replace(/\s*\(.+\)$/, '');
  const title = language === 'ja' ? nameJa : nameEn;
  const ownedByName = new Map<string, OwnedPokemon[]>();
  for (const mon of owned) {
    const list = ownedByName.get(mon.formId) ?? [];
    list.push(mon);
    ownedByName.set(mon.formId, list);
  }
  const hunts = huntsForDex(settings.hunts, dex);
  const shinyHunt = findHunt(settings.hunts, dex, 'shiny');
  const maxCp40 = cpAtLevel(primary, { atk: 15, def: 15, sta: 15 }, 80);
  const maxCp50 = cpAtLevel(primary, { atk: 15, def: 15, sta: 15 }, 100);
  const catchMin20 = cpAtLevel(primary, { atk: 10, def: 10, sta: 10 }, 40);
  const catchMax20 = cpAtLevel(primary, { atk: 15, def: 15, sta: 15 }, 40);
  const catchMin25 = cpAtLevel(primary, { atk: 10, def: 10, sta: 10 }, 50);
  const catchMax25 = cpAtLevel(primary, { atk: 15, def: 15, sta: 15 }, 50);
  const traitsText = evolutionTraitsText(evolutionTraits(bundle.forms, primary), language);

  const addShinyHunt = () => {
    setSetting('hunts', cycleHunt(settings.hunts, dex, 'shiny'));
    showNotice(
      tr(`Shiny ${title} added to the Hunt Board.`, `色違い${title}をハントボードに追加しました。`),
    );
  };

  return (
    <Screen
      title={title}
      subtitle={`#${String(dex).padStart(3, '0')} · ${forms.length} ${tr('forms', 'フォルム')} · ${owned.length} ${tr('owned', '所持')}`}
      onBack={back}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('Open type lab', 'タイプラボを開く')}
          onPress={() => push({ name: 'types', key: `types:${Date.now()}` })}
          style={{ padding: 6 }}
        >
          <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
            {tr('Types', 'タイプ')}
          </Text>
        </Pressable>
      }
    >
      <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <PokemonAvatar form={primary} size={62} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="caption" color={colors.neonSoft}>{tr('POKÉDEX ENTRY', '図鑑項目')}</Text>
            <Text variant="title" color={colors.nightText}>{title}</Text>
            <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
              <TypePill type={primary.type1} lang={language} />
              {primary.type2 ? <TypePill type={primary.type2} lang={language} /> : null}
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={colors.neonSoft}>{tr('BASE ATK', '種族攻撃')}</Text>
            <Text variant="heading" color={colors.nightText}>{primary.base.atk}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={colors.neonSoft}>{tr('BASE DEF', '種族防御')}</Text>
            <Text variant="heading" color={colors.nightText}>{primary.base.def}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={colors.neonSoft}>{tr('BASE STA', '種族HP')}</Text>
            <Text variant="heading" color={colors.nightText}>{primary.base.sta}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Metric
            label={tr('MAX CP L40', '最大CP L40')}
            value={String(maxCp40)}
            labelColor={colors.neonSoft}
            valueColor={colors.nightText}
          />
          <Metric
            label={tr('MAX CP L50', '最大CP L50')}
            value={String(maxCp50)}
            labelColor={colors.neonSoft}
            valueColor={colors.nightText}
          />
        </View>
        <Text variant="caption" color={colors.nightMuted} style={{ textTransform: 'none' }}>
          {tr(
            `Raid catch CP at L20: ${catchMin20}–${catchMax20} (weather boost L25: ${catchMin25}–${catchMax25})`,
            `レイド捕獲L20のCP: ${catchMin20}〜${catchMax20}（天候ブーストL25: ${catchMin25}〜${catchMax25}）`,
          )}
        </Text>
        {traitsText ? (
          <Text variant="small" color={colors.nightMuted}>{traitsText}</Text>
        ) : null}
        <Text variant="small" color={colors.nightMuted}>
          {owned.length > 0
            ? tr(
                `${owned.length} in your Box. Tap an owned form below to open its IV details.`,
                `ボックスに${owned.length}匹。下の所持フォルムから個体値詳細を開けます。`,
              )
            : tr('Not caught yet. The stats and moves below are still complete.', '未捕獲です。下の種族値と技はすべて確認できます。')}
        </Text>
      </Card>

      <EvolutionTreeCard forms={bundle.forms} formId={primary.id} />

      <Button
        label={
          shinyHunt
            ? tr(`Hunt Board · ${hunts.filter((target) => !target.found).length} wanted`, `ハントボード・探索中${hunts.filter((target) => !target.found).length}件`)
            : tr('Add a shiny target', '色違い目標を追加')
        }
        onPress={() =>
          shinyHunt
            ? push({ name: 'huntBoard', key: `huntBoard:${Date.now()}` })
            : addShinyHunt()
        }
        variant="secondary"
      />

      {owned.length > 0 ? (
        <>
          <SectionTitle action={<Text variant="caption" color={colors.faint}>{tr('TAP TO OPEN', 'タップで開く')}</Text>}>
            {tr('In your Box', 'ボックス内')}
          </SectionTitle>
          {owned.slice(0, 6).map((mon) => {
            const form = forms.find((entry) => entry.id === mon.formId);
            return (
              <Card key={mon.id} onPress={() => push({ name: 'pokemon', key: `pokemon:${mon.id}`, pokemonId: mon.id })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <PokemonAvatar form={form} size={38} thumbnailUri={mon.thumbnailUri} shadow={mon.flags.shadow} />
                  <View style={{ flex: 1 }}>
                    <Text variant="small" style={{ fontWeight: '700' }}>
                      {mon.nickname || (form ? (language === 'ja' ? form.nameJa : form.nameEn) : mon.formId)}
                    </Text>
                    <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                      CP {mon.cp} · {mon.ivAtk}/{mon.ivDef}/{mon.ivSta}
                      {mon.flags.shiny ? ' · ✦' : ''}
                      {mon.flags.shadow ? ' · Shadow' : ''}
                    </Text>
                  </View>
                  <Text variant="heading" color={colors.faint}>›</Text>
                </View>
              </Card>
            );
          })}
        </>
      ) : null}

      <SectionTitle>{tr('Forms and moves', 'フォルムと技')}</SectionTitle>
      {forms.map((form) => {
        const sets = bestMovesetsForForm(form, moves);
        const notes = formNotes(form);
        const formOwned = ownedByName.get(form.id)?.length ?? 0;
        return (
          <Card key={form.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <PokemonAvatar form={form} size={42} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text variant="heading">{language === 'ja' ? form.nameJa : form.nameEn}</Text>
                <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                  <TypePill type={form.type1} lang={language} />
                  {form.type2 ? <TypePill type={form.type2} lang={language} /> : null}
                  {notes.map((note) => (
                    <View key={note} style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 }}>
                      <Text variant="caption" color={colors.muted} style={{ textTransform: 'none', fontSize: 9 }}>{note}</Text>
                    </View>
                  ))}
                </View>
              </View>
              {formOwned > 0 ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text variant="heading" color={colors.accent}>{formOwned}</Text>
                  <Text variant="caption" color={colors.faint}>{tr('owned', '所持')}</Text>
                </View>
              ) : null}
            </View>
            <Divider />
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <Metric label={tr('ATK', '攻撃')} value={String(form.base.atk)} />
              <Metric label={tr('DEF', '防御')} value={String(form.base.def)} />
              <Metric label={tr('STA', 'HP')} value={String(form.base.sta)} />
            </View>
            <Divider />
            <Text variant="caption" color={colors.muted}>{tr('BEST NEUTRAL MOVESETS', '中立時の最適技構成')}</Text>
            {sets.length === 0 ? (
              <Text variant="small" color={colors.muted}>{tr('No complete legal moveset in this bundle.', 'このデータに合法な技構成がありません。')}</Text>
            ) : (
              sets.slice(0, 3).map((set, index) => (
                <View key={`${set.fast.id}-${set.charged.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="caption" color={index === 0 ? colors.accent : colors.faint} style={{ width: 14 }}>{index + 1}</Text>
                  <Text variant="small" style={{ flex: 1 }}>{set.fast.name} / {set.charged.name}</Text>
                  <Text variant="mono" color={colors.accent}>{set.dps.toFixed(1)} DPS</Text>
                </View>
              ))
            )}
            {formOwned > 0 ? (
              <Button
                label={tr(`Open ${formOwned} owned`, `${formOwned}匹を開く`)}
                onPress={() => {
                  const mon = ownedByName.get(form.id)?.[0];
                  if (mon) push({ name: 'pokemon', key: `pokemon:${mon.id}`, pokemonId: mon.id });
                }}
                variant="ghost"
              />
            ) : null}
          </Card>
        );
      })}

      <Callout tone="info" title={tr('About these numbers', '数値について')}>
        {tr(
          'Base stats and legal moves come from the bundled catalogue. DPS is a neutral cycle projection at level 40 with perfect IVs, useful for comparing movesets, not a raid guarantee. PvP IV ranks are on each owned Pokémon page.',
          '種族値と合法技は同梱カタログのデータです。DPSはL40・個体値15の中立サイクル予測で、技構成の比較用でありレイドの保証ではありません。PvP個体値順位は各所持ポケモンのページにあります。',
        )}
      </Callout>
    </Screen>
  );
}
