import React from 'react';
import { View } from 'react-native';
import { Button, Text } from '../components/ui';
import { colors } from '../theme';

/** Small local control shared by the scan repair form. */
export function IvStepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text variant="caption" color={colors.muted}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10 }}>
        <Button label="−" onPress={() => onChange(Math.max(0, value - 1))} variant="ghost" />
        <Text variant="mono" style={{ flex: 1, textAlign: 'center' }}>{value}</Text>
        <Button label="+" onPress={() => onChange(Math.min(15, value + 1))} variant="ghost" />
      </View>
    </View>
  );
}
