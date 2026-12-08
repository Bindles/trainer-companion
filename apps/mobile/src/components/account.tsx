import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Text } from './ui';
import { colors } from '../theme';
import { initialsFor, type AccountProvider, type AuthProfile } from '../auth/helpers';

export function AccountAvatar({
  profile,
  size = 38,
  dark = false,
}: {
  profile: AuthProfile | null;
  size?: number;
  dark?: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const uri = profile?.avatarUrl ?? null;

  useEffect(() => {
    setImageFailed(false);
  }, [uri]);

  const initials = initialsFor(profile?.name, profile?.email);
  return (
    <View
      style={[
        styles.avatarRing,
        {
          width: size + 6,
          height: size + 6,
          borderRadius: (size + 6) / 2,
          borderColor: dark ? colors.nightBorder : colors.accentSoft,
        },
      ]}
    >
      <View
        style={[
          styles.avatar,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: dark ? colors.neonSoft : colors.accent,
          },
        ]}
      >
        {uri && !imageFailed ? (
          <Image
            accessibilityIgnoresInvertColors
            source={{ uri }}
            onError={() => setImageFailed(true)}
            style={{ width: size, height: size, borderRadius: size / 2 }}
          />
        ) : (
          <Text
            variant="small"
            color={dark ? colors.neon : colors.accentInk}
            style={{ fontWeight: '800', fontSize: Math.max(10, size * 0.32), letterSpacing: 0.5 }}
          >
            {initials}
          </Text>
        )}
      </View>
    </View>
  );
}

export function ProviderMark({
  provider,
  size = 30,
  dark = false,
}: {
  provider: AccountProvider;
  size?: number;
  dark?: boolean;
}) {
  const mark =
    provider === 'google'
      ? 'G'
      : provider === 'apple'
        ? 'A'
        : provider === 'github'
          ? 'GH'
          : provider === 'freebuff'
            ? 'F'
          : provider === 'email'
            ? '@'
            : provider === 'preview'
              ? '◈'
              : '·';
  const tint =
    provider === 'google'
      ? '#4285F4'
      : provider === 'apple'
        ? dark
          ? colors.nightText
          : colors.ink
        : provider === 'github'
          ? '#5B4B8A'
          : provider === 'freebuff'
            ? '#E8A63A'
          : colors.accent;
  return (
    <View
      style={[
        styles.providerMark,
        {
          width: size,
          height: size,
          borderRadius: Math.max(8, size * 0.3),
          backgroundColor: dark ? colors.glassStrong : colors.surface,
          borderColor: dark ? colors.nightBorder : colors.border,
        },
      ]}
    >
      <Text
        variant="small"
        color={tint}
        style={{ fontWeight: '800', fontSize: size * 0.42, lineHeight: size * 0.54 }}
      >
        {mark}
      </Text>
    </View>
  );
}

/** Decorative, non-interactive field behind the account's dark panels. */
export function AuroraField({ muted = false }: { muted?: boolean }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={[
          styles.aurora,
          {
            width: 260,
            height: 260,
            borderRadius: 130,
            backgroundColor: muted ? 'rgba(116, 245, 197, 0.08)' : 'rgba(116, 245, 197, 0.15)',
            top: -150,
            right: -80,
          },
        ]}
      />
      <View
        style={[
          styles.aurora,
          {
            width: 170,
            height: 170,
            borderRadius: 85,
            backgroundColor: 'rgba(184, 164, 255, 0.10)',
            bottom: -105,
            left: -40,
          },
        ]}
      />
      <View
        style={[
          styles.orbit,
          {
            width: 220,
            height: 220,
            borderRadius: 110,
            top: -96,
            right: -30,
          },
        ]}
      />
      <View
        style={[
          styles.orbit,
          {
            width: 140,
            height: 140,
            borderRadius: 70,
            top: -60,
            right: 18,
            opacity: 0.55,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  avatarRing: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  providerMark: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aurora: { position: 'absolute' },
  orbit: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(170, 255, 224, 0.13)' },
});
