/**
 * Quick Find index reuse, measured rather than estimated.
 *
 * The first build normalizes every released form, boss and event. A reopen with
 * the same catalogue and language must return the cached rows. Run with:
 *
 *   bun scripts/bench-quick-find.ts
 */
import { readFileSync } from 'node:fs';
import { buildQuickFindIndex } from '../apps/mobile/src/search/quickFind.js';

const bundle = JSON.parse(readFileSync('apps/mobile/assets/bundle.v1.json', 'utf8')) as {
  forms: Parameters<typeof buildQuickFindIndex>[0]['forms'];
  bosses: Parameters<typeof buildQuickFindIndex>[0]['bosses'];
  events: Parameters<typeof buildQuickFindIndex>[0]['events'];
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

const first: number[] = [];
const cached: number[] = [];
for (let run = 0; run < 20; run += 1) {
  // New arrays force a cache miss, so this is a real first build every time.
  const input = {
    forms: [...bundle.forms],
    bosses: [...bundle.bosses],
    events: [...bundle.events],
    language: 'en' as const,
  };
  const start = performance.now();
  const items = buildQuickFindIndex(input);
  first.push(performance.now() - start);

  const hitStart = performance.now();
  const again = buildQuickFindIndex(input);
  cached.push(performance.now() - hitStart);
  if (again !== items) throw new Error('the cached index was not reused');
}

const firstMs = median(first);
const cachedMs = median(cached);
console.log(
  `Quick Find index, ${bundle.forms.length} forms / ${bundle.bosses.length} bosses / ${bundle.events.length} events:`,
);
console.log(`  first build ${firstMs.toFixed(2)} ms median`);
console.log(`  cached reopen ${cachedMs.toFixed(3)} ms median`);
console.log(`  reopen speedup ${(firstMs / Math.max(cachedMs, 0.0001)).toFixed(0)}x`);
