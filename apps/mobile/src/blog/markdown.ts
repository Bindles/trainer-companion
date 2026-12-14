/**
 * The small Markdown subset the blog posts use.
 *
 * The posts are repository files, not a CMS. This parser keeps the page free of
 * a remote fetch and of raw HTML: it emits typed blocks and inline nodes, so the
 * screen renders text and links as React elements and nothing in a post can
 * inject markup.
 *
 * Supported: headings, paragraphs, bullet and numbered lists (with wrapped
 * lines), blockquotes, fenced code, horizontal rules, images, links, bold,
 * italic and inline code. Tables and nested lists are not used by a post; a
 * table is rendered as text so it stays readable.
 */

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'strong'; children: Inline[] }
  | { kind: 'em'; children: Inline[] }
  | { kind: 'link'; href: string; children: Inline[] };

export type Block =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'paragraph'; children: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'code'; text: string }
  | { kind: 'quote'; children: Inline[] }
  | { kind: 'rule' };

export interface BlogPost {
  slug: string;
  title: string;
  /** The display date under the title, e.g. "13 December 2026". */
  date: string;
  blocks: Block[];
}

export const REPO_BLOB_PREFIX = 'https://github.com/Bindles/trainer-companion/blob/main/';
export const REPO_RAW_PREFIX = 'https://raw.githubusercontent.com/Bindles/trainer-companion/main/';

const IMAGE_EXTENSION = /\.(?:png|jpe?g|webp|gif|svg)$/i;

/**
 * Resolve a post-relative link. A post lives in `blog/`, so `../FINISH.md`
 * means the repository root. Markdown files open on GitHub; images open raw.
 * Absolute URLs, mail links and in-page anchors are left alone.
 */
export function resolveBlogUrl(href: string): string {
  const value = href.trim();
  if (/^(?:https?:|mailto:|#)/i.test(value)) return value;
  const parts = ['blog'];
  for (const part of value.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  const path = parts.join('/');
  return IMAGE_EXTENSION.test(path) ? REPO_RAW_PREFIX + path : REPO_BLOB_PREFIX + path;
}

function isBlockStart(line: string): boolean {
  return (
    /^#{1,4}\s/.test(line) ||
    /^[-*]\s+/.test(line) ||
    /^\d+\.\s+/.test(line) ||
    /^>\s?/.test(line) ||
    /^```/.test(line) ||
    /^!\[[^\]]*\]\(.+\)$/.test(line) ||
    /^---+$/.test(line)
  );
}

/**
 * The closing `)` of a link target, allowing balanced parentheses in a URL
 * (for example a Wikipedia link that ends in `_(b)`). A space ends the scan:
 * post links have no spaces.
 */
function linkTargetEnd(input: string, start: number): number {
  let depth = 0;
  for (let index = start; index < input.length; index += 1) {
    const char = input[index];
    if (char === '(') depth += 1;
    else if (char === ')') {
      if (depth === 0) return index;
      depth -= 1;
    } else if (/\s/.test(char ?? '')) return -1;
  }
  return -1;
}

/**
 * Split inline Markdown into text, code, emphasis and link nodes. The scan is
 * left to right so a link that contains inline code keeps its label.
 */
export function parseInline(input: string): Inline[] {
  const nodes: Inline[] = [];
  let text = '';
  let index = 0;

  const flush = () => {
    if (!text) return;
    nodes.push({ kind: 'text', text });
    text = '';
  };

  while (index < input.length) {
    const char = input[index]!;

    if (char === '`') {
      const end = input.indexOf('`', index + 1);
      if (end > index) {
        flush();
        nodes.push({ kind: 'code', text: input.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }

    if (char === '[') {
      const close = input.indexOf(']', index + 1);
      if (close > index && input[close + 1] === '(') {
        const end = linkTargetEnd(input, close + 2);
        if (end > close) {
          flush();
          nodes.push({
            kind: 'link',
            href: resolveBlogUrl(input.slice(close + 2, end)),
            children: parseInline(input.slice(index + 1, close)),
          });
          index = end + 1;
          continue;
        }
      }
    }

    if (char === '*' && input[index + 1] === '*') {
      const end = input.indexOf('**', index + 2);
      if (end > index + 1) {
        flush();
        nodes.push({ kind: 'strong', children: parseInline(input.slice(index + 2, end)) });
        index = end + 2;
        continue;
      }
    }

    if (char === '*') {
      const end = input.indexOf('*', index + 1);
      if (end > index) {
        flush();
        nodes.push({ kind: 'em', children: parseInline(input.slice(index + 1, end)) });
        index = end + 1;
        continue;
      }
    }

    text += char;
    index += 1;
  }

  flush();
  return nodes;
}

/**
 * Parse one post. The first `#` heading is the title, and a date line directly
 * under it is lifted out of the body so the page can style both.
 */
export function parseBlogPost(slug: string, source: string): BlogPost {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let title = '';
  let date = '';
  let index = 0;

  while (index < lines.length) {
    const line = (lines[index] ?? '').trim();
    if (!line) {
      index += 1;
      continue;
    }

    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1]!.length;
      const text = heading[2]!.trim();
      if (!title && level === 1) {
        title = text;
      } else if (level === 2 || level === 3 || level === 4) {
        blocks.push({ kind: 'heading', level, text });
      } else if (level === 1) {
        blocks.push({ kind: 'heading', level: 2, text });
      }
      index += 1;
      continue;
    }

    if (line.startsWith('```')) {
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? '').trim().startsWith('```')) {
        body.push(lines[index] ?? '');
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ kind: 'code', text: body.join('\n') });
      continue;
    }

    const image = /^!\[([^\]]*)\]\((.+)\)$/.exec(line);
    if (image) {
      blocks.push({ kind: 'image', alt: image[1]!.trim(), src: resolveBlogUrl(image[2]!) });
      index += 1;
      continue;
    }

    if (/^---+$/.test(line)) {
      blocks.push({ kind: 'rule' });
      index += 1;
      continue;
    }

    if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const ordered = /^\d+\./.test(line);
      const items: Inline[][] = [];
      while (index < lines.length) {
        const itemLine = (lines[index] ?? '').trim();
        const match = ordered ? /^\d+\.\s+(.*)$/.exec(itemLine) : /^[-*]\s+(.*)$/.exec(itemLine);
        if (!match) break;
        let text = match[1] ?? '';
        index += 1;
        // A wrapped item continues until the next blank line or a new block.
        while (index < lines.length) {
          const next = (lines[index] ?? '').trim();
          if (!next || isBlockStart(next)) break;
          text += ` ${next}`;
          index += 1;
        }
        items.push(parseInline(text));
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    if (/^>\s?/.test(line)) {
      const parts = [line.replace(/^>\s?/, '')];
      index += 1;
      while (index < lines.length && /^>\s?/.test((lines[index] ?? '').trim())) {
        parts.push((lines[index] ?? '').trim().replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push({ kind: 'quote', children: parseInline(parts.join(' ')) });
      continue;
    }

    const parts = [line];
    index += 1;
    while (index < lines.length) {
      const next = (lines[index] ?? '').trim();
      if (!next || isBlockStart(next)) break;
      parts.push(next);
      index += 1;
    }
    const text = parts.join(' ');

    // The date is the first paragraph under the title, not body copy.
    if (!date && blocks.length === 0 && /^\d{1,2}\s+[A-Z][a-z]+\s+\d{4}$/.test(text)) {
      date = text;
      continue;
    }

    blocks.push({ kind: 'paragraph', children: parseInline(text) });
  }

  return { slug, title: title || slug, date, blocks };
}
