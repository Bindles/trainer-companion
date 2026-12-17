import React, { useState } from 'react';
import { View } from 'react-native';
import type { Form, OwnedPokemon } from '@pt/engine';
import { useApp } from '../store';
import { catchPostFromOwned, withCatchPost } from '../catch-posts';
import { catchCardExportNotice, catchCardFilename, exportCatchCard } from '../catch-card-share';
import { catchCardDataFromOwned, catchCardSvg } from '../share-card';
import { Button, Card, Text } from './ui';
import { colors, spacing } from '../theme';

/** Share a Box catch as an SVG card or add it to the local catch feed. */
export function CatchCardPanel({ mon, form }: { mon: OwnedPokemon; form: Form }) {
  const { settings, setSetting, moves, tr, language, showNotice } = useApp();
  const [busy, setBusy] = useState(false);
  const posts = settings.catchPosts ?? [];
  const posted = posts.some((entry) => entry.pokemonId === mon.id);

  const shareCard = async () => {
    const data = catchCardDataFromOwned({
      mon,
      form,
      moves,
      trainerName: settings.profile.displayName,
      language,
    });
    const svg = catchCardSvg(data);
    setBusy(true);
    try {
      const result = await exportCatchCard(svg, catchCardFilename(form.id, mon.cp));
      const notice = catchCardExportNotice(result, tr);
      showNotice(notice.message, notice.tone);
    } finally {
      setBusy(false);
    }
  };

  const addToFeed = () => {
    const post = catchPostFromOwned({
      mon,
      trainerName: settings.profile.displayName.trim() || tr('Local Trainer', 'ローカルトレーナー'),
      now: Date.now(),
    });
    setSetting('catchPosts', withCatchPost(posts, post));
    showNotice(
      posted
        ? tr('Catch card updated in your local feed.', '捕獲カードをローカルフィードで更新しました。')
        : tr('Catch card added to your local feed.', '捕獲カードをローカルフィードに追加しました。'),
      'success',
    );
  };

  return (
    <Card>
      <Text variant="caption" color={colors.accent}>
        {tr('SHARE THIS CATCH', 'この捕獲を共有')}
      </Text>
      <Text variant="small" color={colors.muted}>
        {tr(
          'The card is a picture file. The local feed is a list on this device only.',
          'カードは画像ファイルです。ローカルフィードはこの端末だけの一覧です。',
        )}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button
          label={tr('Share catch card', '捕獲カードを共有')}
          onPress={() => void shareCard()}
          loading={busy}
          variant="secondary"
          style={{ flex: 1 }}
        />
        <Button
          label={posted ? tr('Update in feed', 'フィードを更新') : tr('Add to feed', 'フィードに追加')}
          onPress={addToFeed}
          variant="secondary"
          style={{ flex: 1 }}
        />
      </View>
    </Card>
  );
}
