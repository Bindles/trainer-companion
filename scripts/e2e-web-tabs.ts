/**
 * Two-tab browser test for the real web repository.
 *
 * It bundles the same `createIndexedDbStore` + `createMemoryRepository` code
 * the app uses, opens two pages in one browser context (so they share
 * IndexedDB and localStorage), and checks:
 *
 *   1. A stale tab cannot overwrite a newer revision.
 *   2. A successful write in one tab does not delete another tab's dirty
 *      localStorage fallback, including a rejected stale attempt.
 *   3. A newer dirty fallback is recovered on the next load, not discarded.
 *   4. Two failing tabs keep separate per-tab fallbacks; recovering one keeps
 *      and reports the other as an unresolved conflict.
 *   5. Simultaneous saves produce exactly one stored winner; the loser is kept
 *      as a conflict record, not auto-applied over the winner.
 *
 * Run with `bun scripts/e2e-web-tabs.ts` (or `npm run e2e:tabs` after a build
 * is not needed — the harness bundles its own page).
 */
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium, type Page } from 'playwright';
import type { StorageShape, TabsView } from './e2e-web-tabs-page';

const PAGE_ENTRY = resolve('scripts/e2e-web-tabs-page.ts');

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function call<T>(page: Page, method: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    ({ method: name, args: values }) =>
      (window as unknown as { __tabs: Record<string, (...input: unknown[]) => unknown> }).__tabs[name]!(
        ...values,
      ),
    { method, args },
  ) as Promise<T>;
}

async function startServer(directory: string): Promise<{ close: () => Promise<void>; origin: string }> {
  const html = '<!doctype html><meta charset="utf-8"><title>Trainer Companion tabs</title><script src="/page.js"></script>';
  const page = await readFile(join(directory, 'page.js'));
  const server = createServer((request, response) => {
    if (request.url === '/page.js') {
      response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      response.end(page);
      return;
    }
    if (request.url === '/' || request.url === '/index.html') {
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(html);
      return;
    }
    response.statusCode = 404;
    response.end('not found');
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('Could not bind the test server');
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}

async function main(): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), 'tc-tabs-'));
  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
  let server: { close: () => Promise<void> } | null = null;
  try {
    await build({
      entryPoints: [PAGE_ENTRY],
      bundle: true,
      format: 'iife',
      platform: 'browser',
      target: 'es2022',
      outfile: join(directory, 'page.js'),
      logLevel: 'silent',
    });
    const started = await startServer(directory);
    server = started;

    browser = await chromium.launch();
    const context = await browser.newContext();
    const tabA = await context.newPage();
    const tabB = await context.newPage();
    const problems: string[] = [];
    for (const page of [tabA, tabB]) {
      page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
      });
    }

    await Promise.all([tabA.goto(started.origin), tabB.goto(started.origin)]);
    await Promise.all([
      tabA.waitForFunction(() => Boolean((window as unknown as { __tabs?: unknown }).__tabs)),
      tabB.waitForFunction(() => Boolean((window as unknown as { __tabs?: unknown }).__tabs)),
    ]);

    const seeded = await call<TabsView>(tabA, 'seed');
    check(seeded.revision === 1, `seed revision: ${seeded.revision}, expected 1`);
    check(seeded.dirty === false, 'seed unexpectedly left a dirty fallback');

    await call<TabsView>(tabA, 'open');
    await call<TabsView>(tabB, 'open');

    const newer = await call<TabsView>(tabA, 'saveSettings', {
      profile: { displayName: 'Tab A newer' },
    });
    check(newer.revision === 2, `newer revision: ${newer.revision}, expected 2`);
    check(newer.displayName === 'Tab A newer', `newer display name: ${newer.displayName}`);

    const stale = await call<TabsView>(tabB, 'saveSettings', {
      profile: { displayName: 'Tab B stale' },
    });
    check(stale.revision === 2, `stale write changed revision to ${stale.revision}`);
    check(
      stale.externalName === 'Tab A newer',
      `stale tab did not reload the newer snapshot: ${stale.externalName}`,
    );
    check(stale.dirty === true, 'the rejected stale edit was not preserved as a conflict');
    check(stale.conflictCount === 1, `stale conflict count: ${stale.conflictCount}, expected 1`);

    const afterStale = await call<TabsView>(tabA, 'view');
    check(afterStale.revision === 2, `stale write moved revision to ${afterStale.revision}`);
    check(
      afterStale.displayName === 'Tab A newer',
      `stale write clobbered the newer edit: ${afterStale.displayName}`,
    );
    check(afterStale.dirty === true, 'the rejected stale edit was not preserved');
    check(
      afterStale.fallbackName === 'Tab B stale',
      `the rejected stale edit was not stored: ${afterStale.fallbackName}`,
    );
    console.log('PASS: a stale tab cannot overwrite a newer revision, and its edit is kept as a conflict.');

    // Both tabs now have the revision written by Tab A. Tab B's forced IDB
    // failure must leave a dirty fallback. A successful Tab A write must not
    // clear it, and Tab A must not treat its equal revision as superseded.
    await call<TabsView>(tabA, 'open');
    await call<TabsView>(tabB, 'open');
    await call<void>(tabB, 'failIdbWrites');

    const dirty = await call<TabsView>(tabB, 'saveSettings', {
      profile: { displayName: 'Tab B dirty' },
    });
    check(dirty.revision === 2, `dirty write changed revision to ${dirty.revision}`);
    check(dirty.dirty === true, 'the failed write did not mark the fallback dirty');
    check(dirty.fallbackName === 'Tab B dirty', `fallback display name: ${dirty.fallbackName}`);

    const newerAgain = await call<TabsView>(tabA, 'saveSettings', {
      profile: { displayName: 'Tab A newer 2' },
    });
    check(newerAgain.revision === 3, `second newer revision: ${newerAgain.revision}, expected 3`);
    check(newerAgain.displayName === 'Tab A newer 2', `second newer display name: ${newerAgain.displayName}`);

    const afterFallback = await call<TabsView>(tabA, 'view');
    check(
      afterFallback.dirty === true,
      'a successful write deleted another tab\'s dirty fallback marker',
    );
    check(
      afterFallback.fallbackName === 'Tab B dirty',
      `a successful write deleted another tab's dirty fallback: ${afterFallback.fallbackName}`,
    );
    check(
      afterFallback.fallbackNames.includes('Tab B dirty'),
      `per-tab fallback list lost Tab B's fallback: ${afterFallback.fallbackNames.join(', ')}`,
    );
    check(
      afterFallback.displayName === 'Tab A newer 2',
      `successful write state: ${afterFallback.displayName}`,
    );

    const reopened = await call<TabsView>(tabA, 'open');
    check(reopened.revision === 3, `reopen revision: ${reopened.revision}, expected 3`);
    check(
      reopened.displayName === 'Tab A newer 2',
      `reopen preferred an equal-revision fallback over IndexedDB: ${reopened.displayName}`,
    );
    check(reopened.dirty === true, 'reopen deleted an equal-revision dirty fallback');
    console.log('PASS: a successful write preserves another tab\'s newer dirty fallback.');

    // B writes a newer fallback (revision 4) while IndexedDB is still at 3.
    // Opening A must migrate that newer fallback into IndexedDB, not discard it.
    await call<TabsView>(tabB, 'open');
    const dirtyNewer = await call<TabsView>(tabB, 'saveSettings', {
      profile: { displayName: 'Tab B newer dirty' },
    });
    check(dirtyNewer.revision === 3, `newer dirty write changed revision to ${dirtyNewer.revision}`);
    check(dirtyNewer.dirty === true, 'the second failed write did not mark the fallback dirty');

    await call<void>(tabA, 'close');
    const migrated = await call<TabsView>(tabA, 'open');
    check(migrated.revision === 4, `fallback migration revision: ${migrated.revision}, expected 4`);
    check(
      migrated.displayName === 'Tab B newer dirty',
      `newer fallback was not recovered: ${migrated.displayName}`,
    );
    check(migrated.dirty === false, 'migrated fallback was not cleared after it reached IndexedDB');
    console.log('PASS: a newer dirty fallback is recovered on the next load.');

    // Both tabs can fail independently. One shared fallback slot would let the
    // second failure overwrite the first; per-tab records must keep both.
    await call<TabsView>(tabA, 'seed');
    await call<TabsView>(tabA, 'open');
    await call<TabsView>(tabB, 'open');
    await call<void>(tabA, 'failIdbWrites');
    await call<void>(tabB, 'failIdbWrites');
    await call<TabsView>(tabA, 'saveSettings', { profile: { displayName: 'Tab A failed' } });
    await tabA.waitForTimeout(10);
    await call<TabsView>(tabB, 'saveSettings', { profile: { displayName: 'Tab B failed' } });
    const bothFailed = await call<TabsView>(tabA, 'view');
    check(bothFailed.revision === 1, `failed writes changed revision to ${bothFailed.revision}`);
    check(bothFailed.dirty === true, 'two failed writes did not leave a dirty marker');
    check(bothFailed.fallbackNames.length === 2, `fallback count: ${bothFailed.fallbackNames.length}`);
    check(
      bothFailed.fallbackNames.includes('Tab A failed') &&
        bothFailed.fallbackNames.includes('Tab B failed'),
      `two failing tabs overwrote each other: ${bothFailed.fallbackNames.join(', ')}`,
    );
    console.log('PASS: two failing tabs keep separate dirty fallbacks.');

    // One tab can recover the newest fallback, but the other tab's edit is a
    // real conflict, not garbage: it must stay stored and be reported.
    await call<void>(tabA, 'restoreIdbWrites');
    const recoveredOne = await call<TabsView>(tabA, 'open');
    check(recoveredOne.revision === 2, `recovery revision: ${recoveredOne.revision}, expected 2`);
    check(
      recoveredOne.displayName === 'Tab B failed',
      `newest failed edit was not recovered: ${recoveredOne.displayName}`,
    );
    check(recoveredOne.conflictCount === 1, `conflict count: ${recoveredOne.conflictCount}, expected 1`);
    check(
      recoveredOne.fallbackNames.length === 1 && recoveredOne.fallbackNames.includes('Tab A failed'),
      `recovery lost the other tab's fallback: ${recoveredOne.fallbackNames.join(', ')}`,
    );

    const recoveredTwo = await call<TabsView>(tabB, 'open');
    check(recoveredTwo.revision === 2, `second recovery revision: ${recoveredTwo.revision}, expected 2`);
    check(
      recoveredTwo.fallbackNames.includes('Tab A failed'),
      `the other tab's fallback was deleted after recovery: ${recoveredTwo.fallbackNames.join(', ')}`,
    );
    check(recoveredTwo.conflictCount === 1, `second conflict count: ${recoveredTwo.conflictCount}`);
    check(recoveredTwo.dirty === true, 'the unresolved fallback lost its dirty marker');
    console.log('PASS: recovery keeps and reports the other tab\'s conflicting fallback.');

    // Concurrent saves must produce one winner, not two writes.
    await call<void>(tabB, 'restoreIdbWrites');
    await call<void>(tabB, 'close');
    await call<TabsView>(tabA, 'seed');
    await call<TabsView>(tabA, 'open');
    await call<TabsView>(tabB, 'open');
    const [simultaneousA, simultaneousB] = await Promise.all([
      call<TabsView>(tabA, 'saveSettings', { profile: { displayName: 'Simultaneous A' } }),
      call<TabsView>(tabB, 'saveSettings', { profile: { displayName: 'Simultaneous B' } }),
    ]);
    check(simultaneousA.revision === 2, `simultaneous A revision: ${simultaneousA.revision}`);
    check(simultaneousB.revision === 2, `simultaneous B revision: ${simultaneousB.revision}`);
    check(
      simultaneousA.displayName === simultaneousB.displayName,
      `concurrent saves disagree: ${simultaneousA.displayName} vs ${simultaneousB.displayName}`,
    );
    check(
      simultaneousA.displayName === 'Simultaneous A' || simultaneousA.displayName === 'Simultaneous B',
      `unexpected concurrent winner: ${simultaneousA.displayName}`,
    );
    // The winner can read its view before the loser writes its fallback, so
    // only the loser must have a dirty conflict record. Requiring both tabs to
    // be dirty made this check depend on which tab viewed its state first.
    const winnerA = simultaneousA.displayName === 'Simultaneous A';
    const loser = winnerA ? simultaneousB : simultaneousA;
    const loserName = winnerA ? 'Simultaneous B' : 'Simultaneous A';
    check(
      loser.dirty === true && loser.fallbackNames.includes(loserName),
      `the concurrent loser was not preserved as a conflict: ${loser.fallbackNames.join(', ')}`,
    );
    console.log('PASS: simultaneous writes produce exactly one stored winner.');

    // The previous build wrote the whole state as one `current` record. Existing
    // trainers must open that snapshot, not an empty database.
    await call<void>(tabB, 'close');
    await call<void>(tabA, 'seedLegacy');
    const legacy = await call<TabsView>(tabA, 'open');
    check(legacy.revision === 8, `legacy migration revision: ${legacy.revision}, expected 8`);
    check(
      legacy.displayName === 'Local Trainer',
      `legacy snapshot display name: ${legacy.displayName}`,
    );
    const legacyShape = await call<StorageShape>(tabA, 'shape');
    check(!legacyShape.current, 'the old current record survived migration');
    check(
      legacyShape.parts > 7 && legacyShape.messages > 0,
      `split records after migration: ${legacyShape.parts} parts, ${legacyShape.messages} messages`,
    );
    console.log('PASS: the old one-record snapshot migrates to split records.');

    // A failed save at revision 8 must still win over the migrated snapshot.
    await call<void>(tabA, 'seedLegacy', 'Legacy fallback');
    const legacyFallback = await call<TabsView>(tabA, 'open');
    check(
      legacyFallback.displayName === 'Legacy fallback',
      `legacy fallback was not recovered: ${legacyFallback.displayName}`,
    );
    check(
      legacyFallback.revision === 9,
      `legacy fallback revision: ${legacyFallback.revision}, expected 9`,
    );
    check(legacyFallback.dirty === false, 'the migrated legacy fallback was not cleared');
    console.log('PASS: a legacy snapshot plus a newer fallback recovers the fallback.');

    // The 1,200-message cap must delete the oldest stored message record, not
    // only drop it from the order. This drives a real send through the repository.
    await call<void>(tabA, 'seedCap', 1200);
    await call<TabsView>(tabA, 'open');
    const capBefore = await call<StorageShape>(tabA, 'shape');
    check(capBefore.messages === 1200, `cap seed has ${capBefore.messages} message records`);
    check(capBefore.order === 1200, `cap seed order has ${capBefore.order} entries`);
    check(
      capBefore.messageIds.includes('cap-0'),
      'the oldest seeded message record is missing before the send',
    );

    await call<TabsView>(tabA, 'sendChat', 'cap-new');
    const capAfter = await call<StorageShape>(tabA, 'shape');
    check(capAfter.messages === 1200, `cap after the send has ${capAfter.messages} records`);
    check(capAfter.order === 1200, `cap after the send has ${capAfter.order} order entries`);
    check(capAfter.messageIds.includes('cap-new'), 'the new message record was not written');
    check(
      !capAfter.messageIds.includes('cap-0'),
      'the oldest message record survived after the cap dropped it',
    );
    console.log('PASS: a send at the 1,200 cap deletes the oldest message record.');

    // A missing message record must be refused, not rendered as an undefined
    // message or silently replaced with an empty snapshot.
    await call<void>(tabA, 'seedHole');
    let holeError = '';
    try {
      await call<TabsView>(tabA, 'open');
    } catch (error) {
      holeError = error instanceof Error ? error.message : String(error);
    }
    check(
      /could not be read|incomplete/i.test(holeError),
      `a missing message record did not stop the load: ${holeError || 'no error'}`,
    );
    const holeShape = await call<StorageShape>(tabA, 'shape');
    check(holeShape.messages === 1, `hole seed has ${holeShape.messages} message records`);
    check(holeShape.order === 2, `hole seed has ${holeShape.order} order entries`);
    check(!holeShape.current, 'the incomplete seed gained a legacy current record');
    console.log('PASS: a missing message record is refused, not rendered.');

    check(problems.length === 0, `browser errors: ${problems.join('; ')}`);
    console.log('\n2-tab web repository browser test passed.');
  } finally {
    await browser?.close();
    await server?.close();
    await rm(directory, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
