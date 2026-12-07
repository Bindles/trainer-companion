import React from 'react';
import { Pressable } from 'react-native';
import { useApp } from '../store';
import { useNav } from '../navigation';
import { Text } from './ui';
import { colors } from '../theme';

/**
 * The one-tap Quick Find affordance used on tab roots. It is deliberately a
 * component rather than a header prop so every tab gets the same target size,
 * label and shortcut hint.
 */
export function SearchAction() {
  const { tr } = useApp();
  const { openModal } = useNav();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr('Search everything', 'すべて検索')}
      accessibilityHint={tr('Species, dex number, raid, event or page', 'ポケモン・図鑑番号・レイド・イベント・画面')}
      onPress={() => openModal({ name: 'quickFind', key: `quickFind:${Date.now()}` })}
      hitSlop={6}
      style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text variant="heading" color={colors.accent}>⌕</Text>
    </Pressable>
  );
}
