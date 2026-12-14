import React from 'react';
import type { CSSProperties } from 'react';
import { useApp } from '../store';
import { useNav } from '../navigation';
import { Card, Screen, Text } from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { BLOG_SOURCES } from '../blog/posts.web';
import { parseBlogPost, type Block, type BlogPost, type Inline } from '../blog/markdown';

function sortedPosts(): BlogPost[] {
  const parsed = BLOG_SOURCES.map(({ slug, source }) => parseBlogPost(slug, source));
  return parsed.sort((a, b) => {
    const left = Number.isNaN(Date.parse(a.date)) ? 0 : Date.parse(a.date);
    const right = Number.isNaN(Date.parse(b.date)) ? 0 : Date.parse(b.date);
    return right - left || a.slug.localeCompare(b.slug);
  });
}

const POSTS = sortedPosts();

function inlineNodes(nodes: Inline[]): React.ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.kind) {
      case 'text':
        return <React.Fragment key={index}>{node.text}</React.Fragment>;
      case 'code':
        return (
          <code key={index} style={styles.inlineCode}>
            {node.text}
          </code>
        );
      case 'strong':
        return <strong key={index}>{inlineNodes(node.children)}</strong>;
      case 'em':
        return <em key={index}>{inlineNodes(node.children)}</em>;
      case 'link':
        return (
          <a
            key={index}
            href={node.href}
            target={node.href.startsWith('#') ? undefined : '_blank'}
            rel="noreferrer noopener"
            style={styles.link}
          >
            {inlineNodes(node.children)}
          </a>
        );
    }
  });
}

function blockNode(block: Block, index: number): React.ReactNode {
  switch (block.kind) {
    case 'heading':
      if (block.level === 2) {
        return (
          <h2 key={index} style={styles.h2}>
            {block.text}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3 key={index} style={styles.h3}>
            {block.text}
          </h3>
        );
      }
      return (
        <h4 key={index} style={styles.h4}>
          {block.text}
        </h4>
      );
    case 'paragraph':
      return (
        <p key={index} style={styles.paragraph}>
          {inlineNodes(block.children)}
        </p>
      );
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul';
      return (
        <List key={index} style={styles.list}>
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex} style={styles.listItem}>
              {inlineNodes(item)}
            </li>
          ))}
        </List>
      );
    }
    case 'image':
      return (
        <figure key={index} style={styles.figure}>
          <img src={block.src} alt={block.alt} loading="lazy" style={styles.image} />
        </figure>
      );
    case 'code':
      return (
        <pre key={index} style={styles.pre}>
          <code>{block.text}</code>
        </pre>
      );
    case 'quote':
      return (
        <blockquote key={index} style={styles.quote}>
          {inlineNodes(block.children)}
        </blockquote>
      );
    case 'rule':
      return <hr key={index} style={styles.rule} />;
  }
}

/**
 * The public blog. It reads the Markdown files in `blog/` at build time, so a
 * post is edited once in the repository. No account, network call or CMS is
 * involved; the screenshot links resolve to the repository.
 */
export function BlogScreen() {
  const { tr } = useApp();
  const { back } = useNav();

  return (
    <Screen
      title={tr('Blog', 'ブログ')}
      subtitle={tr('The build log, from the repository', 'リポジトリの開発記録')}
      onBack={back}
    >
      <Card style={{ gap: spacing.xs }}>
        <Text variant="caption" color={colors.accent}>
          {tr('BUILD LOG', '開発記録')}
        </Text>
        <Text variant="heading">{tr('Posts from blog/', 'blog/の記事')}</Text>
        <Text variant="small" color={colors.muted}>
          {tr(
            'Each post is a Markdown file in this repository. The posts are written in English. Links to source files open on GitHub. You can read this page without an account.',
            '各記事はこのリポジトリのMarkdownファイルです。記事は英語です。リンクはGitHubの元ファイルを開きます。アカウントなしで読めます。',
          )}
        </Text>
      </Card>

      {POSTS.length === 0 ? (
        <Card>
          <Text variant="heading">{tr('No posts yet', '記事はまだありません')}</Text>
          <Text variant="small" color={colors.muted}>
            {tr('Add a Markdown file to blog/ and it appears here.', 'blog/にMarkdownファイルを追加すると、ここに表示されます。')}
          </Text>
        </Card>
      ) : (
        POSTS.map((post) => (
          <Card key={post.slug} style={{ padding: spacing.lg }}>
            <article lang="en" style={styles.article}>
              <h1 style={styles.h1}>{post.title}</h1>
              {post.date ? <p style={styles.date}>{post.date}</p> : null}
              {post.blocks.map(blockNode)}
            </article>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles: Record<string, CSSProperties> = {
  article: {
    color: colors.ink,
    fontFamily: 'inherit',
    fontSize: 15,
    lineHeight: 1.55,
    overflowWrap: 'anywhere',
  },
  h1: { margin: 0, fontSize: 24, lineHeight: 1.2, fontWeight: 800, letterSpacing: -0.3 },
  date: {
    margin: '6px 0 16px',
    fontSize: 11,
    lineHeight: 1.4,
    fontWeight: 600,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.faint,
  },
  h2: { margin: '20px 0 8px', fontSize: 18, lineHeight: 1.3, fontWeight: 700 },
  h3: { margin: '16px 0 6px', fontSize: 16, lineHeight: 1.3, fontWeight: 700 },
  h4: { margin: '14px 0 4px', fontSize: 15, lineHeight: 1.3, fontWeight: 700 },
  paragraph: { margin: '0 0 12px' },
  list: { margin: '0 0 12px', paddingLeft: 20 },
  listItem: { marginBottom: 4 },
  link: { color: colors.accent, textDecoration: 'underline' },
  inlineCode: {
    fontFamily: 'monospace',
    fontSize: 13,
    backgroundColor: colors.accentSoft,
    borderRadius: 4,
    padding: '1px 4px',
  },
  pre: {
    margin: '0 0 12px',
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    overflowX: 'auto',
    fontSize: 13,
    lineHeight: 1.45,
  },
  quote: {
    margin: '0 0 12px',
    paddingLeft: 12,
    borderLeft: `3px solid ${colors.border}`,
    color: colors.muted,
  },
  figure: { margin: '4px 0 12px' },
  image: {
    display: 'block',
    width: '100%',
    height: 'auto',
    borderRadius: radius.md,
    border: `1px solid ${colors.border}`,
  },
  rule: { margin: '16px 0', border: 0, borderTop: `1px solid ${colors.border}` },
};
