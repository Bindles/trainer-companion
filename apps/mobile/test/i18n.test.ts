import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { BUILD_NOTES } from '../src/version';

const ROOT = resolve(__dirname, '..', '..', '..');
const SRC = resolve(__dirname, '..', 'src');

/**
 * Labels that are the same in English and Japanese by design. Keyed by the
 * exact pair so a new untranslated sentence cannot hide behind a broad rule.
 */
const SAME_TEXT_ALLOWLIST = new Set<string>([
  'CP|CP',
  'GO|GO',
  'HP|HP',
  'IV|IV',
  'L20|L20',
  'PRO|Pro',
  'PvP|PvP',
  'STA|HP',
  'XL|XL',
  'AND|AND',
  'hundo|100%',
  'iv>90  tag:trade  !lucky  #150|iv>90  tag:trade  !lucky  #150',
]);

const JAPANESE_CHARACTER = /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef]/;

interface TrIssue {
  file: string;
  line: number;
  reason: string;
  text: string;
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(?:ts|tsx)$/.test(entry) && !/\.test\./.test(entry)) out.push(path);
  }
  return out;
}

function scriptKind(file: string): ts.ScriptKind {
  return file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
}

function literalText(expression: ts.Expression): string | null {
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
    return expression.text;
  }
  return null;
}

function hasStaticText(expression: ts.Expression): boolean {
  const literal = literalText(expression);
  if (literal !== null) return literal.trim().length > 0;
  if (ts.isTemplateExpression(expression)) {
    if (expression.head.text.trim().length > 0) return true;
    if (expression.templateSpans.some((span) => span.literal.text.trim().length > 0)) return true;
    // A template that only interpolates dynamic values still produces text.
    return expression.templateSpans.length > 0;
  }
  if (ts.isIdentifier(expression)) return expression.text !== 'undefined';
  return expression.kind !== ts.SyntaxKind.NullKeyword;
}

/**
 * A Japanese argument must be static text, a `.ja`/`.labelJa` field, a paired
 * tuple slot, or a conditional whose branches also pass. This rejects a loose
 * `tr('Hello', someVar)` that has no Japanese provenance.
 */
function hasJapaneseShape(expression: ts.Expression): boolean {
  if (literalText(expression) !== null || ts.isTemplateExpression(expression)) return true;
  if (ts.isPropertyAccessExpression(expression)) {
    const name = expression.name.text;
    return name === 'ja' || /Ja$/.test(name);
  }
  if (ts.isElementAccessExpression(expression)) {
    const index = expression.argumentExpression;
    return ts.isNumericLiteral(index) && index.text === '1';
  }
  if (ts.isConditionalExpression(expression)) {
    return hasJapaneseShape(expression.whenTrue) && hasJapaneseShape(expression.whenFalse);
  }
  return false;
}

function templateStaticText(expression: ts.Expression): string | null {
  if (!ts.isTemplateExpression(expression)) return null;
  return [expression.head.text, ...expression.templateSpans.map((span) => span.literal.text)].join('');
}

function lineOf(source: ts.SourceFile, node: ts.Node): number {
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
}

function collectTrIssues(file: string, text: string): TrIssue[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(file));
  const issues: TrIssue[] = [];

  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'tr') {
      const args = node.arguments;
      const line = lineOf(source, node);
      const callText = node.getText(source).replace(/\s+/g, ' ').slice(0, 140);
      const add = (reason: string) => issues.push({ file, line, reason, text: callText });

      if (args.length !== 2) {
        add(`expected 2 arguments, found ${args.length}`);
      } else {
        const [en, ja] = args as [ts.Expression, ts.Expression];
        if (!hasStaticText(en)) add('English argument is empty');
        if (!hasStaticText(ja)) add('Japanese argument is empty');
        else if (!hasJapaneseShape(ja)) {
          add('Japanese argument is not static text or a .ja field');
        }

        const enText = literalText(en) ?? templateStaticText(en);
        const jaText = literalText(ja) ?? templateStaticText(ja);
        if (jaText !== null && jaText.trim().length > 0 && !JAPANESE_CHARACTER.test(jaText)) {
          const key = `${enText ?? ''}|${jaText}`;
          if (!SAME_TEXT_ALLOWLIST.has(key)) {
            add(`Japanese argument has no Japanese text (${JSON.stringify(jaText)})`);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(source);
  return issues;
}

describe('EN/JA copy completeness', () => {
  it('flags a missing, empty or untranslated tr argument', () => {
    const issues = collectTrIssues(
      'fixture.tsx',
      [
        "const ok = tr('Hello', 'こんにちは');",
        'const dynamic = tr(`Hi ${name}`, `こんにちは ${name}`);',
        "const label = tr('CP', 'CP');",
        "const missing = tr('Only one');",
        "const empty = tr('Empty', '  ');",
        "const englishOnly = tr('Still English', 'Still English');",
        "const wrongType = tr('Three', '三', 'extra');",
        "const loose = tr('Loose', someVar);",
        "const looseBranch = tr('Branch', flag ? 'はい' : someVar);",
      ].join('\n'),
    );
    expect(issues.map((issue) => issue.reason)).toEqual([
      'expected 2 arguments, found 1',
      'Japanese argument is empty',
      'Japanese argument has no Japanese text ("Still English")',
      'expected 2 arguments, found 3',
      'Japanese argument is not static text or a .ja field',
      'Japanese argument is not static text or a .ja field',
    ]);
  });

  it('gives every tr call an English and a Japanese argument', () => {
    const issues = sourceFiles(SRC).flatMap((file) =>
      collectTrIssues(relative(ROOT, file).split(sep).join('/'), readFileSync(file, 'utf8')),
    );
    expect(issues, JSON.stringify(issues.slice(0, 20), null, 2)).toEqual([]);
  });

  it('keeps release notes in both languages', () => {
    expect(BUILD_NOTES.length).toBeGreaterThan(0);
    for (const note of BUILD_NOTES) {
      expect(note.en.trim().length).toBeGreaterThan(0);
      expect(note.ja.trim().length).toBeGreaterThan(0);
      expect(JAPANESE_CHARACTER.test(note.ja)).toBe(true);
    }
  });

  it('keeps the five Pro feature rows in both languages', async () => {
    const { PRO_FEATURE_INFO } = await import('@pt/engine');
    expect(PRO_FEATURE_INFO).toHaveLength(5);
    for (const row of PRO_FEATURE_INFO) {
      for (const [field, value] of [
        ['labelEn', row.labelEn],
        ['labelJa', row.labelJa],
        ['descriptionEn', row.descriptionEn],
        ['descriptionJa', row.descriptionJa],
      ] as const) {
        expect(value.trim().length, `${row.id}.${field}`).toBeGreaterThan(0);
      }
      expect(JAPANESE_CHARACTER.test(row.labelJa), `${row.id}.labelJa`).toBe(true);
      expect(JAPANESE_CHARACTER.test(row.descriptionJa), `${row.id}.descriptionJa`).toBe(true);
    }
  });
});
