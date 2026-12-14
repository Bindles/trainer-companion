/// <reference types="vite/client" />

/**
 * The blog posts, read from `blog/*.md` at build time. Vite inlines the raw
 * files into the lazy screen chunk, so the site serves the same Markdown that
 * GitHub renders and there is no second copy to keep in sync.
 *
 * `blog/README.md` is the folder guide, not a post.
 */
const sources = import.meta.glob('../../../../blog/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export interface BlogSource {
  slug: string;
  source: string;
}

export const BLOG_SOURCES: BlogSource[] = Object.entries(sources)
  .map(([path, source]) => ({
    slug: (path.split('/').pop() ?? '').replace(/\.md$/i, ''),
    source,
  }))
  .filter((post) => post.slug.length > 0 && post.slug.toLowerCase() !== 'readme');
