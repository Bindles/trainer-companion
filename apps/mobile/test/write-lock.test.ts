import { describe, expect, it } from 'vitest';
import { createWriteLock } from '../src/db/write-lock';

describe('repository write lock', () => {
  it('runs writes one at a time in call order', async () => {
    const lock = createWriteLock();
    const events: string[] = [];
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const first = lock(async () => {
      events.push('first:start');
      await firstGate;
      events.push('first:end');
    });
    const second = lock(async () => {
      events.push('second:start');
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(events).toEqual(['first:start']);
    releaseFirst();
    await first;
    await second;
    expect(events).toEqual(['first:start', 'first:end', 'second:start']);
  });

  it('does not wedge the queue after a failed write', async () => {
    const lock = createWriteLock();
    await expect(lock(() => Promise.reject(new Error('write failed')))).rejects.toThrow(
      'write failed',
    );
    let ran = false;
    await lock(async () => {
      ran = true;
    });
    expect(ran).toBe(true);
  });
});
