import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {
  TYPES,
  WEATHER_LABEL,
  type TypeName,
} from '@pt/engine';
import {
  alertRuleTargetKey,
  createBossAlert,
  createWeatherAlert,
  evaluateAlertRules,
  type AlertRule,
  type AlertRuleResult,
} from '../alerts';
import { countdown } from '../format';
import { useNav } from '../navigation';
import { useApp } from '../store';
import { colors, spacing, typeName } from '../theme';
import { Button, Card, Chip, Text } from './ui';

type Tone = { text: string; color: string };

/**
 * Pro custom alert rules on Today. Evaluation is local and synchronous from
 * the bundled rotation and the manual weather setting. Free trainers see the
 * Pro offer instead of their stored rules.
 */
export function AlertRulesCard() {
  const { bundle, forms, settings, setSetting, pro, tr, language, now, stale } = useApp();
  const { push } = useNav();
  const [showPicker, setShowPicker] = useState(false);
  const rules = Array.isArray(settings.alertRules) ? settings.alertRules : [];

  const results = useMemo(
    () =>
      evaluateAlertRules(rules, {
        bosses: bundle.bosses,
        now,
        weather: settings.weather,
        stale,
        sampleRotation: bundle.meta.sampleRotation === true,
      }),
    [bundle.bosses, bundle.meta.sampleRotation, now, rules, settings.weather, stale],
  );

  const bossChoices = useMemo(() => {
    const seen = new Set<string>();
    const choices: Array<{ formId: string; live: boolean }> = [];
    const ordered = bundle.bosses
      .filter((boss) => boss.endsAt >= now)
      .sort((a, b) => {
        const aLive = a.startsAt <= now && a.endsAt >= now ? 0 : 1;
        const bLive = b.startsAt <= now && b.endsAt >= now ? 0 : 1;
        return aLive - bLive || a.startsAt - b.startsAt;
      });
    for (const boss of ordered) {
      if (seen.has(boss.formId)) continue;
      seen.add(boss.formId);
      choices.push({ formId: boss.formId, live: boss.startsAt <= now && boss.endsAt >= now });
    }
    return choices;
  }, [bundle.bosses, now]);

  const existingTargets = useMemo(
    () => new Set(rules.map(alertRuleTargetKey)),
    [rules],
  );

  if (!pro) {
    return (
      <Card style={{ borderColor: colors.accent }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="heading" style={{ flex: 1 }}>
            {tr('Custom alert rules', 'カスタム監視ルール')}
          </Text>
          <Text variant="caption" color={colors.accent}>PRO</Text>
        </View>
        <Text variant="small" color={colors.muted}>
          {tr(
            'Watch any boss or weather-boosted type. Rules are checked on Today and stay on this device.',
            'ボスや天候ブーストのタイプを監視します。ルールは今日の画面で確認し、この端末内に保存します。',
          )}
        </Text>
        <Button
          label={tr('See Pro', 'Proを見る')}
          onPress={() => push({ name: 'pro', key: `pro:alerts:${Date.now()}` })}
          variant="secondary"
        />
      </Card>
    );
  }

  const formName = (formId: string) => {
    const form = forms.get(formId);
    return form ? (language === 'ja' ? form.nameJa : form.nameEn) : formId;
  };
  const typeLabel = (type: TypeName) => {
    const label = typeName(language, type);
    return language === 'en' ? label.charAt(0).toUpperCase() + label.slice(1) : label;
  };
  const ruleLabel = (rule: AlertRule) =>
    rule.kind === 'boss'
      ? tr(`Boss: ${formName(rule.formId)}`, `ボス: ${formName(rule.formId)}`)
      : tr(`Weather boost: ${typeLabel(rule.type)}`, `天候ブースト: ${typeLabel(rule.type)}`);

  const statusFor = (result: AlertRuleResult): Tone => {
    if (result.rule.kind === 'weather') {
      const weatherText = WEATHER_LABEL[result.weather ?? 'none'][language];
      const target = typeLabel(result.rule.type);
      return result.matched
        ? {
            text: tr(
              `Manual weather: ${weatherText} boosts ${target}`,
              `手動の天候「${weatherText}」は${target}をブーストします`,
            ),
            color: colors.info,
          }
        : {
            text: tr(
              `Waiting: manual weather does not boost ${target}`,
              `待機中: 手動の天候は${target}をブーストしていません`,
            ),
            color: colors.muted,
          };
    }
    if (!result.matched) {
      return {
        text: tr('Waiting: not in the current rotation', '待機中: 現在のローテーションにいません'),
        color: colors.muted,
      };
    }
    if (result.sample && result.paused) {
      return {
        text: tr('Sample rotation · live paused', 'サンプルローテーション · ライブ停止中'),
        color: colors.warn,
      };
    }
    if (result.sample) {
      return {
        text: tr('Sample rotation · not a live feed', 'サンプルローテーション · ライブ配信ではありません'),
        color: colors.warn,
      };
    }
    if (result.paused) {
      return {
        text: tr('Live paused · cached rotation', 'ライブ停止中 · キャッシュ済みローテーション'),
        color: colors.warn,
      };
    }
    const endsAt = result.bosses[0]?.endsAt ?? now;
    const left = countdown(Math.max(0, Math.floor((endsAt - now) / 1000)), language);
    return {
      text: tr(`Live in rotation · ends in ${left}`, `開催中 · 残り${left}`),
      color: colors.accent,
    };
  };

  const addRule = (rule: AlertRule) => {
    if (existingTargets.has(alertRuleTargetKey(rule))) return;
    setSetting('alertRules', [...rules, rule]);
  };
  const removeRule = (id: string) => {
    setSetting('alertRules', rules.filter((rule) => rule.id !== id));
  };

  const activeCount = results.filter((result) => result.matched).length;
  const ordered = [...results].sort((a, b) => Number(b.matched) - Number(a.matched));
  const summary = tr(
    `${activeCount} matching · ${rules.length} ${rules.length === 1 ? 'rule' : 'rules'}`,
    `該当${activeCount}件 · 全${rules.length}件`,
  );

  return (
    <Card style={results.some((result) => result.live) ? { borderColor: colors.accent, borderWidth: 1.5 } : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="heading" style={{ flex: 1 }}>
          {tr('Custom alert rules', 'カスタム監視ルール')}
        </Text>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {summary}
        </Text>
      </View>

      {ordered.length === 0 ? (
        <Text variant="small" color={colors.muted}>
          {tr(
            'No rules yet. Add a boss or a weather-boosted type to watch.',
            'ルールはまだありません。監視するボスまたは天候ブーストのタイプを追加してください。',
          )}
        </Text>
      ) : (
        ordered.map((result, index) => {
          const status = statusFor(result);
          const label = ruleLabel(result.rule);
          return (
            <View
              key={result.rule.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: colors.border,
                paddingTop: index === 0 ? 0 : spacing.xs,
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="small" style={{ fontWeight: '700' }}>{label}</Text>
                <Text variant="caption" color={status.color} style={{ textTransform: 'none' }}>{status.text}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr(`Remove ${label}`, `${label}を削除`)}
                onPress={() => removeRule(result.rule.id)}
                style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs }}
              >
                <Text variant="caption" color={colors.danger} style={{ textTransform: 'none', fontWeight: '700' }}>
                  {tr('Remove', '削除')}
                </Text>
              </Pressable>
            </View>
          );
        })
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showPicker }}
        // react-native-web drops accessibilityState; mirror the disclosure for the DOM.
        aria-expanded={showPicker}
        onPress={() => setShowPicker((value) => !value)}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <Text variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
          {showPicker ? tr('Hide rule picker', 'ルール選択を閉じる') : tr('Add rule', 'ルールを追加')}
        </Text>
      </Pressable>

      {showPicker ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="caption" color={colors.muted}>{tr('WATCH A BOSS', 'ボスを監視')}</Text>
          {bossChoices.length === 0 ? (
            <Text variant="small" color={colors.muted}>
              {tr('No bosses in the current rotation or upcoming list.', '現在または予定のローテーションにボスがいません。')}
            </Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {bossChoices.map(({ formId }) => {
                const exists = existingTargets.has(`boss:${formId}`);
                return (
                  <Chip
                    key={formId}
                    label={formName(formId)}
                    selected={exists}
                    disabled={exists}
                    onPress={() => addRule(createBossAlert(formId, now))}
                  />
                );
              })}
            </ScrollView>
          )}
          <Text variant="caption" color={colors.muted}>{tr('WATCH A WEATHER BOOST', '天候ブーストを監視')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {(TYPES as readonly TypeName[]).map((type) => {
              const exists = existingTargets.has(`weather:${type}`);
              return (
                <Chip
                  key={type}
                  label={typeName(language, type)}
                  selected={exists}
                  disabled={exists}
                  onPress={() => addRule(createWeatherAlert(type, now))}
                />
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'Local only. Checked on this screen from the current bundle and your manual weather. No server and no background notifications.',
          'この端末だけで動作します。現在のデータと手動の天候をもとに、この画面で確認します。サーバー通知やバックグラウンド通知はありません。',
        )}
      </Text>
    </Card>
  );
}
