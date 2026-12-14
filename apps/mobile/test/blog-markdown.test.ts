import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  parseBlogPost,
  parseInline,
  resolveBlogUrl,
  REPO_BLOB_PREFIX,
  REPO_RAW_PREFIX,
  type Block,
  type Inline,
} from '../src/blog/markdown';

function plain(nodes: Inline[]): string {
  return nodes
    .map((node) => (node.kind === 'text' || node.kind === 'code' ? node.text : plain(node.children)))
    .join('');
}

function blockText(blocks: Block[]): string {
  return blocks
    .map((block) => {
      switch (block.kind) {
        case 'heading':
          return block.text;
        case 'paragraph':
        case 'quote':
          return plain(block.children);
        case 'list':
          return block.items.map(plain).join(' ');
        case 'code':
          return block.text;
        case 'image':
          return block.alt;
        case 'rule':
          return '';
      }
    })
    .join('\n');
}

const sample = [
  '# Sample post',
  '',
  '12 December 2026',
  '',
  'Body with **bold**, *italic*, `code` and a [wiki link](https://en.wikipedia.org/wiki/A_(b)).',
  '',
  '## Section',
  '',
  '### Subsection',
  '',
  '#### Detail',
  '',
  '- first',
  '- second wraps',
  '  onto one line',
  '',
  '1. ordered one',
  '2. ordered two',
  '',
  '> quoted **line**',
  '',
  '```',
  'const a = 1;',
  '```',
  '',
  '---',
  '',
  '![shot](../docs/screenshots/box.png)',
  '',
].join('\n');

describe('blog Markdown parser', () => {
  it('lifts the title and date, and keeps every heading level', () => {
    const post = parseBlogPost('sample', sample);
    expect(post.title).toBe('Sample post');
    expect(post.date).toBe('12 December 2026');
    const headings = post.blocks.flatMap((block) =>
      block.kind === 'heading' ? [{ level: block.level, text: block.text }] : [],
    );
    expect(headings).toEqual([
      { level: 2, text: 'Section' },
      { level: 3, text: 'Subsection' },
      { level: 4, text: 'Detail' },
    ]);
  });

  it('keeps a link whose URL contains parentheses', () => {
    const post = parseBlogPost('sample', sample);
    const paragraph = post.blocks.find((block) => block.kind === 'paragraph');
    if (paragraph?.kind !== 'paragraph') throw new Error('no paragraph');
    const link = paragraph.children.find((node) => node.kind === 'link');
    expect(link).toEqual({
      kind: 'link',
      href: 'https://en.wikipedia.org/wiki/A_(b)',
      children: [{ kind: 'text', text: 'wiki link' }],
    });
    expect(blockText(post.blocks)).toContain('bold');
    expect(blockText(post.blocks)).toContain('italic');
  });

  it('parses wrapped list items, quotes, code, rules and images', () => {
    const post = parseBlogPost('sample', sample);
    const lists = post.blocks.filter((block) => block.kind === 'list');
    expect(lists.map((list) => (list.kind === 'list' ? list.ordered : null))).toEqual([false, true]);
    expect(lists.map((list) => (list.kind === 'list' ? list.items.map(plain) : []))).toEqual([
      ['first', 'second wraps onto one line'],
      ['ordered one', 'ordered two'],
    ]);
    expect(post.blocks.some((block) => block.kind === 'code' && block.text === 'const a = 1;')).toBe(true);
    expect(post.blocks.some((block) => block.kind === 'quote' && plain(block.children) === 'quoted line')).toBe(true);
    expect(post.blocks.some((block) => block.kind === 'rule')).toBe(true);
    expect(post.blocks).toContainEqual({
      kind: 'image',
      alt: 'shot',
      src: REPO_RAW_PREFIX + 'docs/screenshots/box.png',
    });
  });

  it('resolves repository links and leaves external links alone', () => {
    expect(resolveBlogUrl('../FINISH.md')).toBe(REPO_BLOB_PREFIX + 'FINISH.md');
    expect(resolveBlogUrl('../docs/screenshots/box.png')).toBe(REPO_RAW_PREFIX + 'docs/screenshots/box.png');
    expect(resolveBlogUrl('https://example.com/a_(b)')).toBe('https://example.com/a_(b)');
    expect(resolveBlogUrl('#read-next')).toBe('#read-next');
    expect(resolveBlogUrl('mailto:hi@example.com')).toBe('mailto:hi@example.com');
  });

  it('keeps inline strong, emphasis and code apart', () => {
    expect(parseInline('a **b** *c* `d`')).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'strong', children: [{ kind: 'text', text: 'b' }] },
      { kind: 'text', text: ' ' },
      { kind: 'em', children: [{ kind: 'text', text: 'c' }] },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'd' },
    ]);
  });

  it('falls back to the slug when a file has no title, and accepts CRLF', () => {
    expect(parseBlogPost('untitled', 'Just text.')).toMatchObject({ title: 'untitled', date: '' });
    const crlf = parseBlogPost('crlf', '# Title\r\n\r\n13 December 2026\r\n\r\nBody.\r\n');
    expect(crlf).toMatchObject({ title: 'Title', date: '13 December 2026' });
    expect(crlf.blocks).toEqual([{ kind: 'paragraph', children: [{ kind: 'text', text: 'Body.' }] }]);
  });

  it('parses the published v1.0.0 post', () => {
    const source = readFileSync(new URL('../../../blog/v1.0.0.md', import.meta.url), 'utf8');
    const post = parseBlogPost('v1.0.0', source);
    expect(post.title).toBe('v1.0.0: faster saves, a finish board, and a live web build');
    expect(post.date).toBe('13 December 2026');
    const headings = post.blocks.flatMap((block) => (block.kind === 'heading' ? [block.text] : []));
    expect(headings).toEqual(['The save path', 'What is new', 'What is still blocked', 'Read next']);
    expect(post.blocks.filter((block) => block.kind === 'list')).toHaveLength(3);
    expect(blockText(post.blocks)).toContain('The save path');
    expect(blockText(post.blocks)).toContain('Trainer Companion 1.0.0 is the first release candidate');
    expect(post.blocks).toContainEqual({
      kind: 'image',
      alt: 'The Box screen, captured from the web build',
      src: REPO_RAW_PREFIX + 'docs/screenshots/box.png',
    });
    const hrefs = post.blocks.flatMap((block) => {
      if (block.kind !== 'paragraph' && block.kind !== 'quote' && block.kind !== 'list') return [];
      const groups = block.kind === 'list' ? block.items : [block.children];
      return groups.flatMap((nodes) => nodes.flatMap((node) => (node.kind === 'link' ? [node.href] : [])));
    });
    expect(hrefs).toContain('https://trainer-companion-wjxl2c.freebuff.site');
    expect(hrefs).toContain(REPO_BLOB_PREFIX + 'FINISH.md');
  });
});
