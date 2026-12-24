/**
 * Capture the real web build for the public README and portfolio site.
 *
 * The script starts the same static server the E2E suite uses, opens a fresh
 * browser context at the `/demo` entry, and saves phone-width PNGs. It never
 * uses mock markup: every pixel comes from `apps/mobile/dist`.
 *
 * The browser clock is pinned to 2 Dec 2026 04:00 UTC with the browser timezone
 * set to America/New_York (local 1 Dec 2026, 23:00), inside the bundled sample
 * rotation window. That keeps the live events, raid hour and freshness chip in
 * a realistic state while the sample-data labels stay visible, and shows the
 * same date on any capture machine.
 *
 *   npm --workspace @pt/mobile run web:build
 *   npx playwright install chromium   # once
 *   bun scripts/capture-screenshots.ts
 *   bun scripts/make-social-preview.ts   # rebuilds the 1200×630 share card
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { DIST, startStaticServer } from './static-server.js';

const OUT = resolve('docs/screenshots');
const SITE_OUT = resolve('apps/mobile/web/site/assets');
const SAMPLE_WINDOW = new Date('2026-12-02T04:00:00Z');

async function main(): Promise<void> {
  if (!existsSync(join(DIST, 'sw.js'))) {
    throw new Error('Run `npm --workspace @pt/mobile run web:build` before capturing screenshots.');
  }
  mkdirSync(OUT, { recursive: true });
  mkdirSync(SITE_OUT, { recursive: true });

  const { server, origin } = await startStaticServer();
  let browser: Browser | null = null;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      locale: 'en-US',
      timezoneId: 'America/New_York',
      colorScheme: 'light',
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.clock.setFixedTime(SAMPLE_WINDOW);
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

    await page.goto(origin + '/demo', { waitUntil: 'domcontentloaded' });
    await waitForScreen();
    await page.evaluate(() => window.scrollTo(0, 0));

    const shots: Array<{
      path: string;
      file: string;
      prepare?: () => Promise<void>;
    }> = [
      { path: '/demo', file: 'today.png' },
      { path: '/box', file: 'box.png' },
      { path: '/raids', file: 'raids.png' },
      {
        path: '/raids',
        file: 'parties.png',
        prepare: async () => {
          await page.getByRole('button', { name: 'Saved', exact: true }).click();
          await page.getByText('Saved parties', { exact: true }).waitFor({ timeout: 15_000 });
          await page.waitForTimeout(400);
        },
      },
      { path: '/boss/gengar__normal__t3', file: 'boss.png' },
      { path: '/chat', file: 'chat.png' },
      { path: '/tools', file: 'field-kit.png' },
    ];

    for (const shot of shots) {
      await page.goto(origin + shot.path, { waitUntil: 'domcontentloaded' });
      await waitForScreen();
      if (shot.prepare) await shot.prepare();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: join(OUT, shot.file), type: 'png' });
      copyFileSync(join(OUT, shot.file), join(SITE_OUT, shot.file));
      console.log(`captured docs/screenshots/${shot.file} and apps/mobile/web/site/assets/${shot.file}`);
    }

    await context.close();
  } finally {
    await browser?.close();
    server.close();
  }
}

await main();
