import React, { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { buildDex, tradeFodder, type DexEntry } from '@pt/engine';
import { useApp } from '../../store';
import { useNav } from '../../navigation';
import {
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  Metric,
  Screen,
  SearchField,
  SectionTitle,
  Segmented,
  Text,
} from '../../components/ui';
import { PokemonAvatar } from '../../components/pokemon';
import { copyText } from '../../platform/clipboard';
import { huntVariantLabel } from '../../hunts';
import { buildTradeMessage, type TradeMatch } from '../../trade';
import { colors, spacing } from '../../theme';

type SpareFilter = 'all' | 'shiny' | 'lucky';

function speciesName(entry: DexEntry, language: 'en' | 'ja'): string {
  return language === 'ja' ? entry.nameJa : entry.nameEn;
}

export function TradeShelfScreen() {
  const { bundle, box, settings, tr, language, showNotice } = useApp();
  const { back, push } = useNav();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SpareFilter>('all');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [copied, setCopied] = useState(false);

  const entries = useMemo(() => buildDex(bundle, box), [box, bundle]);
  const spares = useMemo(() => tradeFodder(entries), [entries]);
  const wanted = useMemo(
    () => (Array.isArray(settings.hunts) ? settings.hunts : []).filter((target) => !target.found),
    [settings.hunts],
  );
  const matches = useMemo<TradeMatch[]>(() => {
    const byDex = new Map(entries.map((entry) => [entry.dex, entry]));
    return wanted.flatMap((target) => {
      const entry = byDex.get(target.dex);
      return entry ? [{ target, entry }] : [];
    });
  }, [entries, wanted]);
  const spareCount = useMemo(
    () => spares.reduce((sum, entry) => sum + entry.spares, 0),
    [spares],
  );
  const selectedMatches = matches.filter((match) => selected.has(match.entry.dex));
  const selectedSpares = spares.filter((entry) => selected.has(entry.dex));
  const message = buildTradeMessage(selectedMatches, selectedSpares, language);

  const filteredSpares = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return spares.filter((entry) => {
      if (filter === 'shiny' && !entry.flags.shiny) return false;
      if (filter === 'lucky' && !entry.flags.lucky) return false;
      if (!needle) return true;
      return (
        entry.nameEn.toLowerCase().includes(needle) ||
        entry.nameJa.toLowerCase().includes(needle) ||
        String(entry.dex).includes(needle)
      );
    });
  }, [filter, query, spares]);

  const toggle = (dex: number) => {
    const next = new Set(selected);
    if (next.has(dex)) {
      next.delete(dex);
      setSelected(next);
      setCopied(false);
      return;
    }
    if (next.size >= 6) {
      showNotice(
        tr('An offer can hold up to six species.', '1つの交換メモは6種までです。'),
        'warning',
      );
      return;
    }
    next.add(dex);
    setSelected(next);
    setCopied(false);
  };

  const copy = async () => {
    if (selected.size === 0) return;
    const ok = await copyText(message);
    setCopied(ok);
    showNotice(
      ok
        ? tr('Trade offer copied.', '交換メモをコピーしました。')
        : tr('Clipboard unavailable.', 'クリップボードを使えません。'),
      ok ? 'success' : 'warning',
    );
  };

  const header = (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Metric label={tr('SPARES', '余剰')} value={String(spareCount)} note={tr('extra copies', '2匹目以降')} />
        <Metric label={tr('WANTED', '希望')} value={String(wanted.length)} note={tr('hunt targets', 'ハント対象')} />
        <Metric label={tr('SELECTED', '選択')} value={String(selected.size)} note={tr('LF + FT', '希望＋提供')} />
      </View>

      <Callout tone="info" title={tr('Local and private', '端末内・非公開')}>
        {tr(
          'This is a planning shelf, not a remote marketplace. It compares your Box with your Hunt Board and never uploads or pretends another trainer is available.',
          'これは交換計画用のシェルフで、遠隔マーケットではありません。ボックスとハントボードを照合するだけで、アップロードや他トレーナーの在庫表示はしません。',
        )}
      </Callout>

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{selected.size}/6 {tr('selected', '選択')}</Text>}>
        {tr('Wanted species', '希望種')}
      </SectionTitle>
      {matches.length === 0 ? (
        <Card>
          <Text variant="small" color={colors.muted}>
            {tr(
              'No wanted species yet. Add shiny, hundo, lucky, XXL or XXS targets in the Hunt Board; the LF side does not need a spare.',
              '希望種族がまだありません。ハントボードで色違い・100%・キラ・XXL・XXSを追加してください。LF側に余剰は不要です。',
            )}
          </Text>
          <Button
            label={tr('Open Hunt Board', 'ハントボードを開く')}
            onPress={() => push({ name: 'huntBoard', key: `huntBoard:${Date.now()}` })}
            variant="secondary"
          />
        </Card>
      ) : (
        matches.map((match) => {
          const selectedHere = selected.has(match.entry.dex);
          const form = match.entry.forms[0]?.form;
          return (
            <Card key={`${match.entry.dex}:${match.target.variant}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <PokemonAvatar form={form} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="heading">{speciesName(match.entry, language)}</Text>
                  <Text variant="small" color={colors.muted}>
                    {tr('Wanted', '希望')}: {huntVariantLabel(match.target.variant, language)} ·{' '}
                    {match.entry.spares > 0
                      ? tr(`${match.entry.spares} spare`, `${match.entry.spares}匹の余剰`)
                      : tr('no spare — LF only', '余剰なし・LFのみ')}
                  </Text>
                </View>
                <Chip
                  label={selectedHere ? tr('In offer', '追加済み') : tr('Add', '追加')}
                  selected={selectedHere}
                  onPress={() => toggle(match.entry.dex)}
                />
              </View>
            </Card>
          );
        })
      )}

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{filteredSpares.length}</Text>}>
        {tr('Your spares', 'あなたの余剰')}
      </SectionTitle>
      <SearchField
        value={query}
        onChangeText={(value) => setQuery(value)}
        placeholder={tr('Search species or dex number', '種族名・図鑑番号で検索')}
      />
      <Segmented
        options={[
          { value: 'all', label: tr('All', 'すべて') },
          { value: 'shiny', label: tr('Shiny', '色違い') },
          { value: 'lucky', label: tr('Lucky', 'キラ') },
        ]}
        value={filter}
        onChange={(value) => setFilter(value as SpareFilter)}
      />
      <Divider />
    </View>
  );

  return (
    <Screen
      title={tr('Trade Shelf', '交換シェルフ')}
      subtitle={tr('Plan a local LF/FT offer', '端末内のLF/FT交換メモ')}
      onBack={back}
      scroll={false}
    >
      <FlatList
        data={filteredSpares}
        keyExtractor={(entry) => String(entry.dex)}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Card>
            <Text variant="small" color={colors.muted}>
              {tr(
                'No spares in this Box yet. A spare is a second copy; the LF side above still works without one.',
                'このボックスに余剰はまだありません。余剰は2匹目以降ですが、上のLF側は余剰なしでも使えます。',
              )}
            </Text>
          </Card>
        }
        renderItem={({ item }) => {
          const form = item.forms[0]?.form;
          const selectedHere = selected.has(item.dex);
          return (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <PokemonAvatar form={form} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="heading">{speciesName(item, language)}</Text>
                  <Text variant="small" color={colors.muted}>
                    #{String(item.dex).padStart(3, '0')} · {item.spares} {tr('spare', '余剰')}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {item.flags.shiny ? <Text variant="caption" color={colors.gold} style={{ textTransform: 'none' }}>✦ {tr('shiny', '色違い')}</Text> : null}
                    {item.flags.lucky ? <Text variant="caption" color={colors.gold} style={{ textTransform: 'none' }}>L {tr('lucky', 'キラ')}</Text> : null}
                  </View>
                </View>
                <Chip
                  label={selectedHere ? tr('In offer', '追加済み') : tr('Add', '追加')}
                  selected={selectedHere}
                  onPress={() => toggle(item.dex)}
                />
              </View>
            </Card>
          );
        }}
      />

      {selected.size > 0 ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md, paddingTop: spacing.sm, gap: spacing.sm }}>
          <Card style={{ backgroundColor: colors.surfaceAlt }}>
            <Text variant="caption" color={colors.muted}>{tr('OFFER PREVIEW', '交換メモ')}</Text>
            <Text variant="mono" selectable style={{ fontSize: 11, lineHeight: 16 }}>{message}</Text>
            <Button
              label={copied ? tr('Copied', 'コピー済み') : tr('Copy trade offer', '交換メモをコピー')}
              onPress={() => void copy()}
            />
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}