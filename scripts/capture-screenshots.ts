/**
 * Capture the real web build for the public README.
 *
 * The script starts the same static server the E2E suite uses, opens a fresh
 * browser context, dismisses the first-run sheet, and saves phone-width PNGs.
 * It never uses mock markup: every pixel comes from `apps/mobile/dist`.
 *
 *   npm --workspace @pt/mobile run web:build
 *   npx playwright install chromium   # once
 *   bun scripts/capture-screenshots.ts
 *   bun scripts/make-social-preview.ts   # rebuilds the 1200×630 share card
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { DIST, startStaticServer } from './static-server.js';

const OUT = resolve('docs/screenshots');

async function main(): Promise<void> {
  if (!existsSync(join(DIST, 'sw.js'))) {
    throw new Error('Run `npm --workspace @pt/mobile run web:build` before capturing screenshots.');
  }
  mkdirSync(OUT, { recursive: true });

  const { server, origin } = await startStaticServer();
  let browser: Browser | null = null;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      locale: 'en-US',
      colorScheme: 'light',
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const waitForScreen = async (): Promise<void> => {
      await page.waitForFunction(
        () => document.documentElement.dataset.appReady === '1',
        undefined,
        { timeout: 60_000 },
      );
      // The shell removes the boot skeleton when the first screen commits.
      await page.waitForFunction(() => document.querySelector('#boot') === null, undefined, {
        timeout: 60_000,
      });
      // A lazy tab chunk can commit just after the shell marker.
      await page.waitForTimeout(500);
    };

    await page.goto(origin + '/today', { waitUntil: 'domcontentloaded' });
    await waitForScreen();
    const firstRun = page.getByRole('button', { name: /Not now/ });
    if (await firstRun.count()) {
      await firstRun.first().click();
      await page.waitForTimeout(300);
    }
    await page.evaluate(() => window.scrollTo(0, 0));

    const shots = [
      { path: '/today', file: 'today.png' },
      { path: '/box', file: 'box.png' },
      { path: '/raids', file: 'raids.png' },
      { path: '/tools', file: 'field-kit.png' },
    ] as const;

    for (const shot of shots) {
      await page.goto(origin + shot.path, { waitUntil: 'domcontentloaded' });
      await waitForScreen();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: join(OUT, shot.file), type: 'png' });
      console.log(`captured docs/screenshots/${shot.file}`);
    }

    await context.close();
  } finally {
    await browser?.close();
    server.close();
  }
}

await main();
