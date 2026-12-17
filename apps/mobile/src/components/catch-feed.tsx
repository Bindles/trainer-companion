import React, { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../store';
import { MAX_CATCH_POSTS, removeCatchPost, type CatchPost } from '../catch-posts';
import { catchCardExportNotice, catchCardFilename, exportCatchCard } from '../catch-card-share';
import { catchCardDataFromPost, catchCardSvg, formatLevel } from '../share-card';
import { Button, Card, SectionTitle, Text } from './ui';
import { colors, spacing } from '../theme';

/** Local catch feed on the Trainer Network screen. Nothing is uploaded. */
export function CatchFeed() {
  const { settings, setSetting, forms, moves, tr, language, showNotice } = useApp();
  const [busyId, setBusyId] = useState<string | null>(null);
  const posts = settings.catchPosts ?? [];

  const sharePost = async (post: CatchPost) => {
    const form = forms.get(post.formId);
    if (!form) {
      showNotice(
        tr('This catch card is missing its Pokémon data.', 'この捕獲カードにはポケモンのデータがありません。'),
        'warning',
      );
      return;
    }
    setBusyId(post.id);
    try {
      const data = catchCardDataFromPost(post, form, moves, language);
      const svg = catchCardSvg(data);
      const result = await exportCatchCard(svg, catchCardFilename(form.id, post.cp));
      const notice = catchCardExportNotice(result, tr);
      showNotice(notice.message, notice.tone);
    } finally {
      setBusyId(null);
    }
  };

  const remove = (post: CatchPost) => {
    setSetting('catchPosts', removeCatchPost(posts, post.id));
    showNotice(tr('Catch card removed from the local feed.', '捕獲カードをローカルフィードから削除しました。'), 'success');
  };

  return (
    <>
      <SectionTitle action={<Text variant="caption" color={colors.faint}>{posts.length}/{MAX_CATCH_POSTS}</Text>}>
        {tr('Catch feed', '捕獲フィード')}
      </SectionTitle>
      {posts.length === 0 ? (
        <Card>
          <Text variant="caption" color={colors.accent}>
            {tr('LOCAL CATCH FEED', 'ローカル捕獲フィード')}
          </Text>
          <Text variant="small" color={colors.muted}>
            {tr(
              'Open a Pokémon in the Box and add it to the feed. Posts stay on this device until you share a card.',
              'ボックスのポケモンを開いてフィードに追加できます。カードを共有するまで投稿はこの端末に残ります。',
            )}
          </Text>
        </Card>
      ) : (
        posts.map((post) => {
          const form = forms.get(post.formId);
          const name = post.nickname || (form ? (language === 'ja' ? form.nameJa : form.nameEn) : post.formId);
          const flags = [
            post.shiny ? tr('Shiny', '色違い') : '',
            post.shadow ? tr('Shadow', 'シャドウ') : '',
            post.purified ? tr('Purified', 'リトレーン') : '',
            post.lucky ? tr('Lucky', 'キラ') : '',
          ].filter(Boolean);
          return (
            <Card key={post.id}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
                <Text variant="body" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
                  {name}
                </Text>
                <Text variant="caption" color={colors.accent}>
                  CP {post.cp}
                </Text>
              </View>
              <Text variant="small" color={colors.muted}>
                IV {post.ivAtk}/{post.ivDef}/{post.ivSta} · {formatLevel(post.levelX2)}
                {flags.length > 0 ? ` · ${flags.join(' · ')}` : ''}
              </Text>
              <Text variant="caption" color={colors.faint}>
                {tr('Trainer', 'トレーナー')}: {post.trainerName}
              </Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button
                  label={tr('Share card', 'カードを共有')}
                  onPress={() => void sharePost(post)}
                  loading={busyId === post.id}
                  variant="secondary"
                  style={{ flex: 1 }}
                />
                <Button
                  label={tr('Remove', '削除')}
                  onPress={() => remove(post)}
                  variant="ghost"
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          );
        })
      )}
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'Catch cards on the feed are local. Only the card you share leaves the device.',
          'フィードの捕獲カードは端末内です。共有したカードだけが端末の外に出ます。',
        )}
      </Text>
    </>
  );
}
