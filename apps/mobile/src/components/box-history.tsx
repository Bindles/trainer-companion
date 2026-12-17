import React, { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { OwnedPokemon } from '@pt/engine';
import { BOX_HISTORY_LIMIT, type BoxHistoryEntry } from '../box-history';
import { formatDate, levelLabel } from '../format';
import { useNav } from '../navigation';
import { useApp } from '../store';
import { colors, spacing } from '../theme';
import { Button, Card, Text } from './ui';

/**
 * Pro box history. Free trainers see the Pro offer on Box; on a Pokémon screen
 * it stays out of the way. Only the newest change can be undone, so older
 * entries remain an accurate log instead of rewriting later state.
 */
export function BoxHistoryCard({ pokemonId }: { pokemonId?: string }) {
  const { boxHistory, forms, language, pro, showNotice, tr, undoBoxHistory } = useApp();
  const { push } = useNav();
  const [showAll, setShowAll] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const undoingRef = useRef(false);

  if (!pro) {
    if (pokemonId) return null;
    return (
      <Card style={{ borderColor: colors.accent }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="heading" style={{ flex: 1 }}>
            {tr('Box history and undo', 'ボックス履歴と元に戻す')}
          </Text>
          <Text variant="caption" color={colors.accent}>PRO</Text>
        </View>
        <Text variant="small" color={colors.muted}>
          {tr(
            'IV log and power-up history, so a bad transfer is recoverable.',
            '個体値ログと強化履歴を残し、誤って送ったポケモンも戻せます。',
          )}
        </Text>
        <Button
          label={tr('See Pro', 'Proを見る')}
          onPress={() => push({ name: 'pro', key: `pro:history:${Date.now()}` })}
          variant="secondary"
        />
      </Card>
    );
  }

  const entries = pokemonId
    ? boxHistory.filter((entry) => entry.items.some((item) => item.pokemonId === pokemonId))
    : boxHistory;
  if (pokemonId && entries.length === 0) return null;

  const nameOf = (mon: OwnedPokemon) => {
    if (mon.nickname) return mon.nickname;
    const form = forms.get(mon.formId);
    return form ? (language === 'ja' ? form.nameJa : form.nameEn) : mon.formId;
  };
  const summary = (entry: BoxHistoryEntry) => {
    const first = entry.items[0]!;
    const before = first.before;
    const after = first.after;
    if (entry.kind === 'transfer') {
      return entry.items.length === 1
        ? tr(`Transferred ${nameOf(before)}`, `${nameOf(before)}を送りました`)
        : tr(`Transferred ${entry.items.length} Pokémon`, `${entry.items.length}匹を送りました`);
    }
    if (entry.kind === 'power_up') {
      return tr(`Powered up ${nameOf(before)}`, `${nameOf(before)}を強化`);
    }
    if (entry.kind === 'rename') {
      if (entry.items.length > 1 || !after) {
        return tr(`Renamed ${entry.items.length} Pokémon`, `${entry.items.length}匹の名前を変更`);
      }
      return tr(`Renamed ${nameOf(before)} to ${after.nickname ?? nameOf(after)}`, `${nameOf(before)}を「${after.nickname ?? nameOf(after)}」に変更`);
    }
    return entry.items.length === 1
      ? tr(`Edited ${nameOf(before)}`, `${nameOf(before)}を編集`)
      : tr(`Edited ${entry.items.length} Pokémon`, `${entry.items.length}匹を編集`);
  };
  const detail = (entry: BoxHistoryEntry) => {
    if (entry.items.length !== 1) return '';
    const first = entry.items[0]!;
    const before = first.before;
    const after = first.after;
    if (!after) return '';
    if (entry.kind === 'power_up') {
      const parts = [`L${levelLabel(before.levelX2)} → L${levelLabel(after.levelX2)}`];
      if (before.cp !== after.cp) parts.push(`CP ${before.cp} → ${after.cp}`);
      return parts.join(' · ');
    }
    if (entry.kind !== 'edit') return '';
    const parts: string[] = [];
    if (before.ivAtk !== after.ivAtk || before.ivDef !== after.ivDef || before.ivSta !== after.ivSta) {
      parts.push(`IV ${before.ivAtk}/${before.ivDef}/${before.ivSta} → ${after.ivAtk}/${after.ivDef}/${after.ivSta}`);
    }
    if (before.levelX2 !== after.levelX2) parts.push(`L${levelLabel(before.levelX2)} → L${levelLabel(after.levelX2)}`);
    if (before.cp !== after.cp) parts.push(`CP ${before.cp} → ${after.cp}`);
    if (before.fastMove !== after.fastMove || before.chargedMove !== after.chargedMove) parts.push(tr('moves', '技'));
    if (before.nickname !== after.nickname) parts.push(tr('name', '名前'));
    if (JSON.stringify(before.tags) !== JSON.stringify(after.tags)) parts.push(tr('tags', 'タグ'));
    if (before.notes !== after.notes) parts.push(tr('notes', 'メモ'));
    if (JSON.stringify(before.flags) !== JSON.stringify(after.flags)) parts.push(tr('flags', 'フラグ'));
    if (before.formId !== after.formId) parts.push(tr('form', 'フォルム'));
    return parts.slice(0, 3).join(' · ');
  };
  const undo = async () => {
    if (undoingRef.current) return;
    undoingRef.current = true;
    setUndoing(true);
    try {
      const undone = await undoBoxHistory();
      if (undone) showNotice(tr('Last change undone.', '直前の変更を元に戻しました。'), 'success');
    } finally {
      undoingRef.current = false;
      setUndoing(false);
    }
  };

  const visible = showAll ? entries : entries.slice(0, 1);

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="caption" color={colors.muted} style={{ flex: 1 }}>
          {pokemonId ? tr('Pokémon history', 'ポケモン履歴') : tr('Box history', 'ボックス履歴')}
        </Text>
        <Text variant="caption" color={colors.faint}>{`${entries.length}/${BOX_HISTORY_LIMIT}`}</Text>
      </View>
      {entries.length === 0 ? (
        <Text variant="small" color={colors.muted}>
          {tr('No changes yet. Edits, power-ups, renames and transfers appear here.', '変更はまだありません。編集・強化・名前変更・送信の履歴がここに表示されます。')}
        </Text>
      ) : (
        visible.map((entry, index) => {
          const line = detail(entry);
          return (
            <View key={entry.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="small">{summary(entry)}</Text>
                {line ? (
                  <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                    {line}
                  </Text>
                ) : null}
                <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                  {formatDate(entry.at, language)}
                </Text>
              </View>
              {index === 0 && boxHistory[0]?.id === entry.id ? (
                <Button label={tr('Undo', '元に戻す')} onPress={() => void undo()} variant="secondary" disabled={undoing} loading={undoing} />
              ) : null}
            </View>
          );
        })
      )}
      {entries.length > 1 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showAll }}
          // react-native-web drops accessibilityState; mirror the disclosure for the DOM.
          aria-expanded={showAll}
          onPress={() => setShowAll((value) => !value)}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text variant="caption" color={colors.accent}>
            {showAll
              ? tr('Hide history', '履歴を閉じる')
              : tr(`Show history (${entries.length})`, `履歴を見る（${entries.length}件）`)}
          </Text>
        </Pressable>
      ) : null}
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'Local to this device. Keeps the last 100 changes. Only the newest change can be undone.',
          'この端末内に保存されます。最新100件まで保持します。元に戻せるのは最新の変更だけです。',
        )}
      </Text>
    </Card>
  );
}
