import React from 'react';
import { Linking } from 'react-native';
import { useApp } from '../store';
import { useNav } from '../navigation';
import { Button, Card, Screen, Text } from '../components/ui';
import { colors } from '../theme';

const BLOG_URL = 'https://trainer-companion-wjxl2c.freebuff.site/blog';

/**
 * Native does not bundle the Markdown posts: the web build reads them from the
 * repository. The phone app links to the same public page instead of keeping a
 * second copy.
 */
export function BlogScreen() {
  const { tr } = useApp();
  const { back } = useNav();
  return (
    <Screen title={tr('Blog', 'ブログ')} subtitle={tr('The build log', '開発記録')} onBack={back}>
      <Card>
        <Text variant="heading">{tr('Read the blog on the web', 'ブログはWebで読めます')}</Text>
        <Text variant="small" color={colors.muted}>
          {tr(
            'The posts are Markdown files in the repository. The web page renders them and needs no account. This phone build opens that page instead of keeping a second copy.',
            '記事はリポジトリのMarkdownファイルです。Webページがそれを表示し、アカウントは不要です。このスマートフォン版は複製を持たず、そのページを開きます。',
          )}
        </Text>
        <Button
          label={tr('Open the blog', 'ブログを開く')}
          onPress={() => {
            void Linking.openURL(BLOG_URL);
          }}
        />
      </Card>
    </Screen>
  );
}
