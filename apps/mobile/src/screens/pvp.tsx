import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {
  LEAGUE_CAP,
  formatLevel,
  powerUpCostBetween,
  rankFor,
  rankedSpreadPage,
  topCupCandidates,
  type CupCandidate,
  type Form,
  type LeagueId,
  type OwnedPokemon,
} from '@pt/engine';
import { useApp } from '../store';
import { useNav } from '../navigation';
import type { SavedCupTeam } from '../settings';
import {
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  EmptyState,
  Input,
  Metric,
  ProgressBar,
  Screen,
  SectionTitle,
  Segmented,
  Text,
  TypePill,
} from '../components/ui';
import { PokemonAvatar } from '../components/pokemon';
import { SearchAction } from '../components/search-action';
import { colors, spacing, typeName } from '../theme';
import { formatDate } from '../format';
import { copyText } from '../platform/clipboard';
import {
  bestPairVs,
  planCupTeams,
  teamReport,
  type TeamPlan,
  type TeamRole,
} from '../pvp-estimate';

type PlannerTab = 'team' | 'spreads' | 'candidates';

const LEAGUES: Array<{ id: LeagueId; en: string; ja: string }> = [
  { id: 'great', en: 'Great League', ja: 'グレートリーグ' },
  { id: 'ultra', en: 'Ultra League', ja: 'ウルトラリーグ' },
  { id: 'master', en: 'Master League', ja: 'マスターリーグ' },
];

const START_LEVELS = [20, 25, 30, 35, 40, 50];

function roleLabel(role: TeamRole, language: 'en' | 'ja'): string {
  if (role === 'lead') return language === 'ja' ? 'リード' : 'lead';
  if (role === 'closer') return language === 'ja' ? 'クローザー' : 'closer';
  return language === 'ja' ? '安全交代' : 'safe swap';
}

function clampIv(value: string): number {
  return Math.max(0, Math.min(15, Math.floor(Number(value.replace(/\D/g, '')) || 0)));
}

export function CupsScreen() {
  const { bundle, forms, moves, box, settings, setSetting, tr, language, pro, now, showNotice } = useApp();
  const { push, route, back, canGoBack } = useNav();
  const cups = bundle.cups.filter((cup) => cup.endsAt >= now - 86_400_000);
  const [cupId, setCupId] = useState(cups[0]?.id ?? '');
  const cup = cups.find((c) => c.id === cupId) ?? cups[0];
  // A route can deep-link the lab for one species (from a Pokémon's detail page).
  const lab = route.name === 'cups' ? route : null;
  const [tab, setTab] = useState<PlannerTab>(lab?.tab ?? 'team');
  const [team, setTeam] = useState<string[]>([]);
  const [affordable, setAffordable] = useState(false);
  const [saveName, setSaveName] = useState('');

  const name = (form: Form) => (language === 'ja' ? form.nameJa : form.nameEn);
  const candidates = useMemo(
    () => (cup ? topCupCandidates(box, forms, cup, 100) : []),
    [box, cup, forms],
  );
  const pool = useMemo(
    () => (affordable ? candidates.filter((entry) => entry.buildDust <= settings.dustBudget) : candidates),
    [affordable, candidates, settings.dustBudget],
  );
  const plans = useMemo(
    () => (cup && pro ? planCupTeams(pool, cup, forms, moves, { limit: 16, maxPlans: 3 }) : []),
    [cup, forms, moves, pool, pro],
  );
  const picks = useMemo(() => {
    const out: CupCandidate[] = [];
    for (const id of team) {
      const mon = box.find((entry) => entry.id === id);
      if (!mon) continue;
      const candidate = candidates.find(
        (entry) =>
          entry.form.id === mon.formId &&
          entry.ivs.atk === mon.ivAtk &&
          entry.ivs.def === mon.ivDef &&
          entry.ivs.sta === mon.ivSta,
      );
      if (candidate) out.push(candidate);
    }
    return out;
  }, [box, candidates, team]);
  const report = useMemo(
    () => (cup && picks.length > 0 ? teamReport(picks, cup, forms, moves) : null),
    [cup, forms, moves, picks],
  );
  const totalDust = picks.reduce((sum, entry) => sum + entry.buildDust, 0);
  const savedTeams = cup ? settings.pvp.teams.filter((entry) => entry.cupId === cup.id) : [];

  const toggleMon = (mon: OwnedPokemon) => {
    if (team.includes(mon.id)) {
      setTeam(team.filter((id) => id !== mon.id));
      return;
    }
    if (team.length >= 3) {
      showNotice(tr('A team has three slots. Remove one first.', 'チームは3枠です。先に1匹外してください。'), 'warning');
      return;
    }
    const species = forms.get(mon.formId)?.speciesId;
    if (species && picks.some((entry) => entry.form.speciesId === species)) {
      showNotice(tr('Species clause: you cannot field two of the same species.', '同種族は1匹までです。'), 'warning');
      return;
    }
    setTeam([...team, mon.id]);
  };

  const loadPlan = (plan: TeamPlan) => {
    const ids: string[] = [];
    for (const pick of plan.picks) {
      const mon = box.find(
        (entry) =>
          !ids.includes(entry.id) &&
          entry.formId === pick.form.id &&
          entry.ivAtk === pick.ivs.atk &&
          entry.ivDef === pick.ivs.def &&
          entry.ivSta === pick.ivs.sta,
      );
      if (mon) ids.push(mon.id);
    }
    if (ids.length !== 3) {
      showNotice(tr('That plan uses Pokémon that are no longer in your box.', 'そのプランのポケモンがボックスにありません。'), 'warning');
      return;
    }
    setTeam(ids);
  };

  const saveTeam = () => {
    if (!cup || team.length !== 3) return;
    const entry: SavedCupTeam = {
      id: `cup-team:${Date.now().toString(36)}`,
      cupId: cup.id,
      name: saveName.trim() || `${cup.nameEn} team`,
      pokemonIds: team.slice(0, 3),
      createdAt: Date.now(),
    };
    setSetting('pvp', { ...settings.pvp, teams: [entry, ...settings.pvp.teams].slice(0, 30) });
    setSaveName('');
    showNotice(tr('Cup team saved.', 'カップチームを保存しました。'), 'success');
  };

  const loadSaved = (saved: SavedCupTeam) => {
    const ids = saved.pokemonIds.filter((id) => box.some((mon) => mon.id === id)).slice(0, 3);
    if (ids.length === 0) {
      showNotice(tr('None of those Pokémon are in your box any more.', 'そのポケモンはもうボックスにいません。'), 'warning');
      return;
    }
    setTeam(ids);
    if (ids.length < 3) {
      showNotice(tr('Loaded the members that still exist; fill the empty slots.', '残っているメンバーを読み込みました。空き枠を埋めてください。'), 'info');
    }
  };

  const removeSaved = (id: string) => {
    setSetting('pvp', { ...settings.pvp, teams: settings.pvp.teams.filter((entry) => entry.id !== id) });
  };

  const shareTeam = async () => {
    if (!cup || !report) return;
    const lines = [
      `${language === 'ja' ? cup.nameJa : cup.nameEn} — ${picks.length}/3`,
      ...picks.map(
        (pick, index) =>
          `${index + 1}. ${name(pick.form)} ${pick.ivs.atk}/${pick.ivs.def}/${pick.ivs.sta} · L${formatLevel(pick.levelX2)} · CP ${pick.cp} · #${pick.rank}${report.roles[index] ? ` · ${roleLabel(report.roles[index]!, language)}` : ''}`,
      ),
      `${tr('Coverage', 'カバー')} ${report.covered}/${report.total}`,
      report.weaknesses.length
        ? `${tr('Shared weakness', '共通の弱点')}: ${report.weaknesses.map((entry) => typeName(language, entry.type)).join(', ')}`
        : tr('No shared weakness in the meta.', '環境内に共通の弱点はありません。'),
      `${tr('Build dust', '育成すな')} ${totalDust.toLocaleString('en-US')}`,
      tr('Projection, not a turn simulation.', '予測でありターンシミュレーションではありません。'),
    ];
    const ok = await copyText(lines.join('\n'));
    showNotice(ok ? tr('Team plan copied.', 'チームプランをコピーしました。') : tr('Clipboard unavailable.', 'クリップボードを使えません。'), ok ? 'success' : 'warning');
  };

  if (cups.length === 0 || !cup) {
    return (
      <Screen title={tr('PvP planner', 'PvPプランナー')}>
        <EmptyState icon="◇" title={tr('No cup in this bundle', 'このデータにカップなし')} body={tr('The cup rotation is not published yet.', 'カップのローテーションはまだ公開されていません。')} />
      </Screen>
    );
  }

  // A lab opened from a Pokémon sits on top of the planner: back pops to the
  // planner root instead of returning to the tab that Pokémon came from.
  return (
    <Screen
      title={tr('PvP planner', 'PvPプランナー')}
      subtitle={`${cups.length} ${tr('cups', 'カップ')}${bundle.meta.sampleRotation ? ` · ${tr('sample', 'サンプル')}` : ''}`}
      onBack={canGoBack ? back : undefined}
      right={<SearchAction />}
    >
      {bundle.meta.sampleRotation ? (
        <Callout tone="info" title={tr('Sample rotation', 'サンプルローテーション')}>
          {tr('Cup dates in this build are curated sample content, not a live game feed.', 'このビルドのカップ日程はサンプルで、ゲームのライブ配信ではありません。')}
        </Callout>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {cups.map((item) => (
          <Chip
            key={item.id}
            label={language === 'ja' ? item.nameJa : item.nameEn}
            selected={cup.id === item.id}
            onPress={() => {
              setCupId(item.id);
              setTeam([]);
            }}
          />
        ))}
      </ScrollView>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="heading" style={{ flex: 1 }}>{language === 'ja' ? cup.nameJa : cup.nameEn}</Text>
          <Text variant="caption" color={colors.muted}>CP {cup.cpCap}</Text>
        </View>
        <Text variant="small" color={colors.muted}>{formatDate(cup.startsAt, language)} — {formatDate(cup.endsAt, language)}</Text>
        <Text variant="small" color={colors.accent}>{candidates.length} {tr('eligible in your box', '匹が参加可能')} · {cup.metaFormIds.length} {tr('in the meta', '匹が環境')}</Text>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: affordable }}
          aria-checked={affordable}
          onPress={() => setAffordable((value) => !value)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24 }}
        >
          <View style={{ width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: colors.accent, backgroundColor: affordable ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {affordable ? <Text variant="caption" color="#FFFFFF" style={{ textTransform: 'none' }}>✓</Text> : null}
          </View>
          <Text variant="small">{tr('Only what I can afford', '予算内のみ')} ({settings.dustBudget.toLocaleString('en-US')} dust)</Text>
        </Pressable>
      </Card>

      <Segmented
        options={[
          { value: 'team', label: tr('Team', 'チーム') },
          { value: 'spreads', label: tr('IV Lab', '個体値ラボ') },
          { value: 'candidates', label: tr('Candidates', '候補') },
        ]}
        value={tab}
        onChange={(value) => setTab(value as PlannerTab)}
      />

      {tab === 'team' ? (
        !pro ? (
          <Card style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
            <Text variant="caption" color={colors.accent}>PRO</Text>
            <Text variant="heading">{tr('Auto-built cup teams', 'カップチーム自動構築')}</Text>
            <Text variant="small" color={colors.muted}>
              {tr(
                'The planner searches your eligible box for the three that answer the most of the meta, then shows coverage, suggested roles, shared weaknesses, hard losses and total build dust. Saved teams keep three slots per cup.',
                '環境に最も多く対応できる3匹を参加可能なボックスから探索し、カバー率・推奨役割・共通の弱点・苦手な相手・合計育成すなを表示します。保存チームはカップごとに3枠を保持します。',
              )}
            </Text>
            <Text variant="small" color={colors.muted}>
              {tr(
                'Free forever: every IV spread and rank for any species, your rank for any IV, build costs, and every individual matchup.',
                '永久無料：全種族の全個体値順位、任意の個体値の順位、育成コスト、個別の対面予測。',
              )}
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label={tr('Open IV Lab', '個体値ラボへ')} onPress={() => setTab('spreads')} variant="secondary" style={{ flex: 1 }} />
              <Button label={tr('See Pro', 'Proを見る')} onPress={() => push({ name: 'pro', key: `pro:${Date.now()}` })} style={{ flex: 1 }} />
            </View>
          </Card>
        ) : (
          <>
            <SectionTitle action={<Chip label={affordable ? tr('Budget on', '予算内') : tr('Any dust', '予算なし')} selected={affordable} onPress={() => setAffordable((value) => !value)} />}>
              {tr('Best three from your box', 'ボックス最適の3匹')}
            </SectionTitle>
            {plans.length === 0 ? (
              <Card>
                <Text variant="small" color={colors.muted}>
                  {tr('Not enough eligible Pokémon for three slots under this budget. Add candidates or turn the budget off.', 'この予算で3枠を組める候補が足りません。候補を追加するか予算を解除してください。')}
                </Text>
              </Card>
            ) : (
              plans.map((plan, index) => (
                <Card key={`plan-${index}`} onPress={() => loadPlan(plan)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>PLAN {String.fromCharCode(65 + index)}</Text>
                    <Text variant="caption" color={colors.muted} style={{ flex: 1, textTransform: 'none' }}>
                      {plan.covered}/{plan.total} {tr('covered', 'カバー')} · {plan.dust.toLocaleString('en-US')} dust
                    </Text>
                    <Text variant="heading" color={colors.faint}>›</Text>
                  </View>
                  <Text variant="small">{plan.picks.map((pick) => name(pick.form)).join(' · ')}</Text>
                  <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                    {tr('Tap to load into the three slots.', 'タップで3枠に読み込みます。')}
                  </Text>
                </Card>
              ))
            )}

            <SectionTitle action={<Text variant="caption" color={colors.faint}>{team.length}/3</Text>}>
              {tr('Your three', 'あなたの3匹')}
            </SectionTitle>
            <Card>
              {picks.length === 0 ? (
                <Text variant="small" color={colors.muted}>
                  {tr('Empty team. Load a plan above or add candidates by rank.', 'チームは空です。上のプランを読み込むか、候補から追加してください。')}
                </Text>
              ) : (
                picks.map((pick, index) => (
                  <View key={`${pick.form.id}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 3 }}>
                    <PokemonAvatar form={pick.form} size={34} />
                    <View style={{ flex: 1 }}>
                      <Text variant="small" style={{ fontWeight: '700' }}>{name(pick.form)}</Text>
                      <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                        {pick.ivs.atk}/{pick.ivs.def}/{pick.ivs.sta} · L{formatLevel(pick.levelX2)} · CP {pick.cp} · #{pick.rank}
                        {report?.roles[index] ? ` · ${roleLabel(report.roles[index]!, language)}` : ''}
                      </Text>
                    </View>
                    <Chip
                      label="×"
                      onPress={() => {
                        const mon = box.find(
                          (entry) =>
                            entry.formId === pick.form.id &&
                            entry.ivAtk === pick.ivs.atk &&
                            entry.ivDef === pick.ivs.def &&
                            entry.ivSta === pick.ivs.sta,
                        );
                        if (mon) toggleMon(mon);
                      }}
                    />
                  </View>
                ))
              )}
              <Divider />
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <Metric label={tr('Coverage', 'カバー')} value={`${report?.covered ?? 0}/${report?.total ?? 0}`} />
                <Metric label={tr('Hard losses', '苦手')} value={String(report?.hardLosses ?? 0)} />
                <Metric label={tr('Dust', 'すな')} value={totalDust.toLocaleString('en-US')} />
              </View>
              <ProgressBar percent={report ? (report.covered / Math.max(1, report.total)) * 100 : 0} />
              {report && report.weaknesses.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                  <Text variant="caption" color={colors.muted}>{tr('SHARED WEAKNESS', '共通の弱点')}</Text>
                  {report.weaknesses.map((weakness) => (
                    <View key={weakness.type} style={{ backgroundColor: colors.dangerSoft, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2 }}>
                      <Text variant="caption" color={colors.danger} style={{ textTransform: 'none' }}>
                        {typeName(language, weakness.type)} ×{weakness.picks}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : picks.length > 0 ? (
                <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>
                  {tr('No type is super effective against two picks.', '2匹以上に効果的なタイプはありません。')}
                </Text>
              ) : null}
            </Card>

            {report && picks.length === 3 ? (
              <>
                <SectionTitle action={<Text variant="caption" color={colors.faint}>{tr('BEST ANSWER', '最適解')}</Text>}>
                  {tr('Threat board', '脅威ボード')}
                </SectionTitle>
                <Card>
                  {report.threats.map((threat) => (
                    <View key={threat.opponent.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 2 }}>
                      <Text variant="caption" color={threat.won ? colors.accent : colors.danger} style={{ width: 22 }}>{threat.won ? 'W' : 'L'}</Text>
                      <Text variant="small" style={{ flex: 1 }}>{name(threat.opponent)}</Text>
                      <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                        {report.picks[threat.bestIndex] ? name(report.picks[threat.bestIndex]!.form) : '—'} · {Math.round(threat.bestMargin * 100)}%
                      </Text>
                    </View>
                  ))}
                  <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                    {tr('Grey numbers are a projection of effective damage × HP, no shields or swaps.', '数値は実効ダメージ×HPの予測です。シールド・交代なし。')}
                  </Text>
                </Card>
              </>
            ) : null}

            <Card>
              <Input label={tr('Team name (optional)', 'チーム名（任意）')} value={saveName} onChangeText={setSaveName} maxLength={40} placeholder={`${cup.nameEn} team`} />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button label={tr('Save team', 'チームを保存')} onPress={saveTeam} disabled={team.length !== 3} style={{ flex: 1 }} />
                <Button label={tr('Copy plan', 'プランをコピー')} onPress={() => void shareTeam()} variant="secondary" disabled={!report} style={{ flex: 1 }} />
              </View>
            </Card>

            <SectionTitle action={<Text variant="caption" color={colors.faint}>{savedTeams.length}</Text>}>
              {tr('Saved teams', '保存チーム')}
            </SectionTitle>
            {savedTeams.length === 0 ? (
              <Card>
                <Text variant="small" color={colors.muted}>
                  {tr('No saved team for this cup yet. Save one after you like a plan.', 'このカップの保存チームはまだありません。気に入ったプランを保存してください。')}
                </Text>
              </Card>
            ) : (
              savedTeams.map((saved) => (
                <Card key={saved.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <View style={{ flex: 1 }}>
                      <Text variant="small" style={{ fontWeight: '700' }}>{saved.name}</Text>
                      <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }} numberOfLines={1}>
                        {saved.pokemonIds
                          .map((id) => box.find((mon) => mon.id === id))
                          .filter((mon): mon is OwnedPokemon => Boolean(mon))
                          .map((mon) => forms.get(mon.formId))
                          .filter((entry): entry is Form => Boolean(entry))
                          .map((entry) => name(entry))
                          .join(' · ') || tr('members missing', 'メンバー不在')}
                      </Text>
                    </View>
                    <Chip label={tr('Load', '読込')} onPress={() => loadSaved(saved)} />
                    <Chip label={tr('Delete', '削除')} onPress={() => removeSaved(saved.id)} />
                  </View>
                </Card>
              ))
            )}
          </>
        )
      ) : null}

      {tab === 'spreads' ? (
        <SpreadPanel
          key={`${cup.id}:${lab?.formId ?? ''}`}
          defaultLeague={cup.league}
          initialFormId={lab?.formId}
          initialIvs={lab?.ivs}
          initialLeague={lab?.league}
        />
      ) : null}

      {tab === 'candidates' ? (
        <>
          <SectionTitle action={<Text variant="caption" color={colors.faint}>{tr('TAP TO INSPECT', 'タップで詳細')}</Text>}>
            {tr('Top IV spreads in your box', 'ボックスの上位個体値')}
          </SectionTitle>
          {candidates.length === 0 ? (
            <Card>
              <Text variant="small" color={colors.muted}>
                {tr('No eligible Pokémon. Auto IV one under the cap.', '参加可能なポケモンがいません。CP上限以下のポケモンを自動IVで追加してください。')}
              </Text>
            </Card>
          ) : (
            (affordable ? candidates.filter((entry) => entry.buildDust <= settings.dustBudget) : candidates)
              .slice(0, 30)
              .map((candidate) => {
                const mon = box.find(
                  (entry) =>
                    entry.formId === candidate.form.id &&
                    entry.ivAtk === candidate.ivs.atk &&
                    entry.ivDef === candidate.ivs.def &&
                    entry.ivSta === candidate.ivs.sta,
                );
                const pair = bestPairVs(candidate.form, moves, ['normal']);
                const picked = mon ? team.includes(mon.id) : false;
                return (
                  <Card
                    key={`${candidate.form.id}-${candidate.ivs.atk}/${candidate.ivs.def}/${candidate.ivs.sta}`}
                    onPress={() => mon && push({ name: 'cupCandidate', key: `cc:${mon.id}`, cupId: cup.id, pokemonId: mon.id })}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Text variant="caption" color={candidate.rank <= 10 ? colors.accent : colors.muted} style={{ width: 48, textTransform: 'none', fontWeight: '800' }}>
                        IV #{candidate.rank}
                      </Text>
                      <PokemonAvatar form={candidate.form} size={38} />
                      <View style={{ flex: 1 }}>
                        <Text variant="small" style={{ fontWeight: '700' }}>{name(candidate.form)}</Text>
                        <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                          {candidate.ivs.atk}/{candidate.ivs.def}/{candidate.ivs.sta} · L{formatLevel(candidate.levelX2)} · CP {candidate.cp}
                        </Text>
                        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                          {pair ? `${pair.fast.name} / ${pair.charged.name}` : tr('no moveset', '技構成なし')}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text variant="mono" color={candidate.buildDust <= settings.dustBudget ? colors.accent : colors.danger}>{candidate.buildDust.toLocaleString('en-US')}</Text>
                        <Text variant="caption" color={colors.faint}>{tr('dust', 'すな')}</Text>
                      </View>
                    </View>
                    {pro ? (
                      <Button
                        label={picked ? tr('In team', 'チーム入り') : tr('Add to team', 'チームに追加')}
                        onPress={() => mon && toggleMon(mon)}
                        variant={picked ? 'secondary' : 'ghost'}
                        disabled={!mon}
                      />
                    ) : null}
                  </Card>
                );
              })
          )}
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr('Ranks use every legal IV spread at the cup cap. Build costs use the published dust/candy tables.', '順位はCP上限での全個体値の組み合わせから計算します。育成コストは公開されているすな・アメ表を使用します。')}
          </Text>
        </>
      ) : null}
    </Screen>
  );
}

function SpreadPanel({
  defaultLeague,
  initialFormId,
  initialIvs,
  initialLeague,
}: {
  defaultLeague: LeagueId;
  initialFormId?: string;
  initialIvs?: { atk: number; def: number; sta: number };
  initialLeague?: LeagueId;
}) {
  const { bundle, forms, box, tr, language } = useApp();
  const firstOwned = box[0]?.formId;
  const [formId, setFormId] = useState(
    initialFormId ??
      firstOwned ??
      bundle.forms.find((form) => form.released && !form.isMega && !form.isPrimal)?.id ??
      bundle.forms[0]?.id ??
      '',
  );
  const [league, setLeague] = useState<LeagueId>(initialLeague ?? defaultLeague);
  const [topN, setTopN] = useState(25);
  const [startLevel, setStartLevel] = useState(40);
  const [query, setQuery] = useState('');
  const [lookup, setLookup] = useState(() =>
    initialIvs
      ? { atk: String(initialIvs.atk), def: String(initialIvs.def), sta: String(initialIvs.sta) }
      : { atk: '0', def: '15', sta: '15' },
  );

  const form = forms.get(formId) ?? bundle.forms.find((entry) => entry.id === formId);
  const cap = LEAGUE_CAP[league];
  // Only the rows on screen are materialised; the total comes from the ranking.
  const page = useMemo(
    () => (form ? rankedSpreadPage(form, cap, topN) : null),
    [cap, form, topN],
  );
  const top = page?.rows ?? [];
  const owned = useMemo(
    () => new Set(box.filter((mon) => mon.formId === form?.id).map((mon) => `${mon.ivAtk}/${mon.ivDef}/${mon.ivSta}`)),
    [box, form?.id],
  );
  const lookupIvs = {
    atk: clampIv(lookup.atk),
    def: clampIv(lookup.def),
    sta: clampIv(lookup.sta),
  };
  const found = useMemo(
    () => (form ? rankFor(form, lookupIvs, league) : null),
    [form, league, lookupIvs.atk, lookupIvs.def, lookupIvs.sta],
  );
  const ownedForms = useMemo(() => {
    const ids = [...new Set(box.map((mon) => mon.formId))];
    return ids
      .map((id) => forms.get(id))
      .filter((entry): entry is Form => Boolean(entry))
      .slice(0, 8);
  }, [box, forms]);
  const suggestions = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return bundle.forms
      .filter(
        (entry) =>
          entry.released &&
          (entry.nameEn.toLowerCase().includes(needle) ||
            entry.id.includes(needle) ||
            entry.nameJa.includes(query.trim())),
      )
      .slice(0, 6);
  }, [bundle.forms, query]);

  if (!form) {
    return (
      <Card>
        <Text variant="small" color={colors.muted}>{tr('Pick a species to plan.', '計画する種族を選んでください。')}</Text>
      </Card>
    );
  }

  const lookupCost = found ? powerUpCostBetween(startLevel, found.levelX2, { shadow: form.isShadow }) : null;
  const name = (entry: Form) => (language === 'ja' ? entry.nameJa : entry.nameEn);

  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <PokemonAvatar form={form} size={48} />
          <View style={{ flex: 1 }}>
            <Text variant="heading">{name(form)}</Text>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <TypePill type={form.type1} lang={language} />
              {form.type2 ? <TypePill type={form.type2} lang={language} /> : null}
            </View>
          </View>
          <Text variant="mono" color={colors.accent}>{found ? `#${found.rank}` : '—'}</Text>
        </View>
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder={tr('Search any species or form', '種族・フォルムを検索')}
          autoCorrect={false}
        />
        {suggestions.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {suggestions.map((entry) => (
              <Chip
                key={entry.id}
                label={name(entry)}
                onPress={() => {
                  setFormId(entry.id);
                  setQuery('');
                }}
              />
            ))}
          </View>
        ) : null}
        {ownedForms.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
            {ownedForms.map((entry) => (
              <Chip key={entry.id} label={name(entry)} selected={entry.id === form.id} onPress={() => setFormId(entry.id)} />
            ))}
          </ScrollView>
        ) : null}
        <Text variant="caption" color={colors.muted}>{tr('LEAGUE CAP', 'リーグ上限')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {LEAGUES.map((entry) => (
            <Chip
              key={entry.id}
              label={`${language === 'ja' ? entry.ja : entry.en}${LEAGUE_CAP[entry.id] >= 100000 ? '' : ` · ${LEAGUE_CAP[entry.id]}`}`}
              selected={league === entry.id}
              onPress={() => setLeague(entry.id)}
            />
          ))}
        </View>
        <Text variant="caption" color={colors.muted}>{tr('ROWS', '表示数')}</Text>
        <Segmented
          options={[
            { value: '10', label: '10' },
            { value: '25', label: '25' },
            { value: '100', label: '100' },
          ]}
          value={String(topN)}
          onChange={(value) => setTopN(Number(value))}
        />
        <Text variant="caption" color={colors.muted}>{tr('COST FROM LEVEL', 'コスト開始レベル')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {START_LEVELS.map((level) => (
            <Chip key={level} label={`L${level}`} selected={startLevel === level * 2} onPress={() => setStartLevel(level * 2)} />
          ))}
        </View>
      </Card>

      <SectionTitle>{tr('Check an IV', '個体値を調べる')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {(['atk', 'def', 'sta'] as const).map((key) => (
            <View key={key} style={{ flex: 1 }}>
              <Input
                label={key === 'atk' ? tr('Attack', 'こうげき') : key === 'def' ? tr('Defence', 'ぼうぎょ') : tr('HP', 'HP')}
                value={lookup[key]}
                onChangeText={(value) => setLookup((prev) => ({ ...prev, [key]: value.replace(/\D/g, '').slice(0, 2) }))}
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
          ))}
        </View>
        {found ? (
          <View style={{ gap: 2 }}>
            <Text variant="heading" color={colors.accent}>
              #{found.rank} / {found.total} · {found.percentile}%
            </Text>
            <Text variant="small" color={colors.muted}>
              L{formatLevel(found.levelX2)} · CP {found.cp} · {Math.round(found.statProduct)} SP
              {lookupCost ? ` · ${lookupCost.dust.toLocaleString('en-US')} dust from L${formatLevel(startLevel)}` : ''}
            </Text>
            {owned.has(`${lookupIvs.atk}/${lookupIvs.def}/${lookupIvs.sta}`) ? (
              <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>{tr('This spread is in your box.', 'この個体値はボックスにあります。')}</Text>
            ) : null}
          </View>
        ) : (
          <Text variant="small" color={colors.warn}>
            {tr('That spread cannot reach this cap at level 50 or below.', 'この個体値はL50以下でこのCP上限に届きません。')}
          </Text>
        )}
      </Card>

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{page?.total ?? 0} {tr('legal spreads', '合法個体値')}</Text>}>
        {tr('Ranked spreads', '個体値ランキング')}
      </SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', gap: 4, paddingBottom: 4 }}>
          <Text variant="caption" color={colors.faint} style={{ width: 34 }}>#</Text>
          <Text variant="caption" color={colors.faint} style={{ width: 74 }}>IV</Text>
          <Text variant="caption" color={colors.faint} style={{ flex: 1 }}>L · CP</Text>
          <Text variant="caption" color={colors.faint} style={{ width: 58, textAlign: 'right' }}>SP</Text>
          <Text variant="caption" color={colors.faint} style={{ width: 64, textAlign: 'right' }}>DUST</Text>
        </View>
        {top.map((row) => {
          const key = `${row.ivs.atk}/${row.ivs.def}/${row.ivs.sta}`;
          const cost = powerUpCostBetween(startLevel, row.levelX2, { shadow: form.isShadow });
          return (
            <View
              key={row.rank}
              style={{
                flexDirection: 'row',
                gap: 4,
                alignItems: 'center',
                paddingVertical: 3,
                backgroundColor: owned.has(key) ? colors.accentSoft : 'transparent',
                borderRadius: 4,
              }}
            >
              <Text variant="mono" color={row.rank <= 10 ? colors.accent : colors.muted} style={{ width: 34 }}>{row.rank}</Text>
              <Text variant="mono" style={{ width: 74 }}>{key}</Text>
              <Text variant="small" style={{ flex: 1 }}>L{formatLevel(row.levelX2)} · {row.cp}</Text>
              <Text variant="mono" color={colors.muted} style={{ width: 58, textAlign: 'right' }}>{Math.round(row.statProduct)}</Text>
              <Text variant="mono" color={colors.muted} style={{ width: 64, textAlign: 'right' }}>{cost.dust.toLocaleString('en-US')}</Text>
            </View>
          );
        })}
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'Highlighted rows are already in your box. Costs run from the chosen start level to the level the spread needs.',
            'ハイライトはボックスにある個体値です。コストは開始レベルから必要レベルまでです。',
          )}
        </Text>
      </Card>
    </>
  );
}

