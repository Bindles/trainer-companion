/**
 * Local backup/restore drill (PLAN-100 E2).
 *
 * Profile A edits a Box item through the UI and exports JSON from Data and
 * storage. A fresh profile B imports that file and must get the same Box,
 * parties, scans and chat back. The hosted cloud path stays blocked on C8.
 *
 * Run from the repository root after a web build:
 *   tsx scripts/drill-backup-restore.ts
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { DIST, startStaticServer } from './static-server.js';
import { readWebState, type StoredWebState } from './web-storage.js';

const VIEWPORT = { width: 420, height: 900 };

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function waitForAppReady(page: Page): Promise<void> {
  await page.waitForFunction(() => document.documentElement.dataset.appReady === '1', undefined, {
    timeout: 60_000,
  });
}

async function dismissOnboarding(page: Page): Promise<void> {
  await page.getByRole('dialog', { name: 'First run' }).waitFor({ timeout: 60_000 });
  await page.getByRole('button', { name: /Not now/ }).click();
  await page.getByRole('dialog', { name: 'First run' }).waitFor({ state: 'detached', timeout: 10_000 });
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const state = await readWebState(page);
    if (state?.settings?.onboardingDone === true) return;
    await page.waitForTimeout(100);
  }
  throw new Error('onboarding choice was not saved');
}

function ids(state: StoredWebState | null): string[] {
  return (state?.box ?? []).map((mon) => String(mon.id ?? '')).sort();
}

async function openFreshProfile(browser: Browser, origin: string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport: VIEWPORT, locale: 'en-US' });
  const page = await context.newPage();
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await dismissOnboarding(page);
  await waitForAppReady(page);
  return { context, page };
}

async function main(): Promise<void> {
  if (!existsSync(join(DIST, 'index.html'))) {
    throw new Error(`no production build at ${DIST}; run bun run site:build first`);
  }
  const nickname = `Backup Drill ${Date.now()}`;
  const server = await startStaticServer();
  const browser = await chromium.launch();
  try {
    const profileA = await openFreshProfile(browser, server.origin);
    const pageA = profileA.page;
    await pageA.goto(server.origin + '/box', { waitUntil: 'domcontentloaded' });
    const row = pageA.getByRole('button', { name: /CP \d+/ }).first();
    await row.waitFor({ timeout: 30_000 });
    await row.click();
    await pageA.getByRole('button', { name: 'Edit', exact: true }).click();
    await pageA.getByPlaceholder('Optional').fill(nickname);
    await pageA.getByRole('button', { name: 'Save changes', exact: true }).click();
    await pageA.getByText('Saved.', { exact: true }).waitFor({ timeout: 10_000 });

    await pageA.goto(server.origin + '/data', { waitUntil: 'domcontentloaded' });
    await waitForAppReady(pageA);
    const downloadPromise = pageA.waitForEvent('download', { timeout: 15_000 });
    await pageA.getByRole('button', { name: 'Export JSON', exact: true }).click();
    const download = await downloadPromise;
    const path = await download.path();
    check(path, 'Export JSON did not produce a file');
    const exportedText = readFileSync(path, 'utf8');
    const exported = JSON.parse(exportedText) as StoredWebState & {
      format?: string;
      parties?: unknown[];
      scans?: unknown[];
      chat?: { rooms?: unknown[] };
    };
    check(exported.format === 'trainer-companion-export', 'export format marker is missing');
    check(Array.isArray(exported.box) && Array.isArray(exported.parties), 'export lacks box or parties');
    check(
      exported.box.some((mon) => mon.nickname === nickname),
      'the exported backup does not contain the edited Box item',
    );
    const beforeImport = await readWebState(pageA);
    check(beforeImport !== null, 'profile A storage could not be read');
    await profileA.context.close();

    const profileB = await openFreshProfile(browser, server.origin);
    const pageB = profileB.page;
    await pageB.goto(server.origin + '/data', { waitUntil: 'domcontentloaded' });
    await waitForAppReady(pageB);
    const fresh = await readWebState(pageB);
    check(!(fresh?.box ?? []).some((mon) => mon.nickname === nickname), 'profile B was not fresh');
    await pageB.getByPlaceholder('Paste a Trainer Companion export here').fill(exportedText);
    await pageB.getByRole('button', { name: 'Import', exact: true }).click();
    await pageB.getByText('Import complete.', { exact: true }).waitFor({ timeout: 10_000 });
    const restored = await readWebState(pageB);
    check(restored !== null, 'profile B storage could not be read');
    check(
      ids(restored).join(',') === ids(exported).join(','),
      'restored Box ids do not match the exported Box',
    );
    check(
      (restored?.box ?? []).some((mon) => mon.nickname === nickname),
      'restored Box lost the edited nickname',
    );
    check(
      (restored?.parties as unknown[] | undefined)?.length === exported.parties?.length,
      'restored party count does not match the export',
    );
    check(
      (restored?.scans as unknown[] | undefined)?.length === exported.scans?.length,
      'restored scan count does not match the export',
    );
    const restoredRooms = (restored?.chat as { rooms?: unknown[] } | undefined)?.rooms?.length;
    check(restoredRooms === exported.chat?.rooms?.length, 'restored chat room count does not match the export');
    await profileB.context.close();

    console.log('Trainer Companion — backup/restore drill (local JSON)');
    console.log(`PASS  Profile A exported ${exported.box.length} Box, ${exported.parties?.length ?? 0} parties, ${exported.scans?.length ?? 0} scans, ${exported.chat?.rooms?.length ?? 0} chat rooms`);
    console.log(`PASS  Fresh profile B imported and matched Box ids, nickname, parties, scans and chat rooms`);
    console.log(`PASS  Backup file stayed local (${exportedText.length} chars) and carried "${nickname}"`);
  } finally {
    await browser.close();
    server.server.closeAllConnections();
    server.server.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
