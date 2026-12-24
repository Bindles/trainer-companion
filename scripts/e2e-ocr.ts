/**
 * Browser OCR gate for the production web build.
 *
 * Serves `apps/mobile/dist`, loads the built lazy OCR chunk in Chromium and
 * runs the shipped Tesseract worker, core and language pack over a synthetic
 * appraisal screenshot. It also drives the real Scan screen screenshot import
 * and checks the saved Box entry. This catches a browser runtime break such as
 * a missing legacy regenerator-runtime shim that unit tests and bundle sizes
 * cannot see.
 *
 * Run from the repository root after `bun run site:build`:
 *   bun scripts/e2e-ocr.ts
 *   tsx scripts/e2e-ocr.ts          (CI)
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page, type Response } from 'playwright';
import { startStaticServer } from './static-server';
import { APP_STATE_KEY, readWebState } from './web-storage';

const DIST = resolve(process.env.E2E_DIST ?? 'apps/mobile/dist');
const APPRAISAL = {
  species: 'Garchomp',
  cp: 3937,
  ivs: { atk: 15, def: 14, sta: 13 },
} as const;
const SEED_STATE = {
  box: [],
  parties: [],
  scans: [],
  seeded: true,
  settings: { language: 'en', onboardingDone: true, disclaimerAccepted: true },
};

/**
 * Render a phone-shaped appraisal screen with the bento header and the three
 * iOS bar boxes. A real PNG decode, crop, Tesseract pass and bar sample run on
 * it exactly as they do for an imported screenshot. No game screenshot is
 * committed; this is synthetic text on a plain background.
 */
async function syntheticAppraisal(browser: Browser): Promise<Buffer> {
  const context = await browser.newContext({ viewport: { width: 600, height: 1200 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const bar = (top: number, iv: number): string => {
    const width = Math.round((iv / 15) * 420);
    return `<div style="position:absolute;left:72px;top:${top + 26}px;width:${width}px;height:12px;background:#f2f2f2"></div>`;
  };
  try {
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#181818;color:#f5f5f5;font-family:Arial,Helvetica,sans-serif;font-weight:700;width:600px;height:1200px;position:relative">
      <div style="position:absolute;left:36px;top:138px;font-size:46px;line-height:52px">${APPRAISAL.species}</div>
      <div style="position:absolute;left:36px;top:238px;font-size:46px;line-height:52px">CP ${APPRAISAL.cp}</div>
      <div style="position:absolute;left:36px;top:336px;font-size:38px;line-height:44px">Appraise</div>
      ${bar(744, APPRAISAL.ivs.atk)}
      ${bar(816, APPRAISAL.ivs.def)}
      ${bar(888, APPRAISAL.ivs.sta)}
    </body></html>`);
    return await page.screenshot({ type: 'png' });
  } finally {
    await context.close();
  }
}

interface BrowserOcrToken {
  text: string;
}

interface BrowserOcrResult {
  tokens?: BrowserOcrToken[];
  variants?: unknown[];
}

function ocrChunkName(): string {
  const assets = join(DIST, 'assets');
  if (!existsSync(assets)) throw new Error(`no web build at ${DIST}; run bun run site:build first`);
  const files = readdirSync(assets).filter((name) => /^ocr\.web-.*\.js$/.test(name));
  if (files.length !== 1) throw new Error(`expected one built OCR chunk, found ${files.length}`);
  const chunk = files[0]!;
  if (readFileSync(join(assets, chunk), 'utf8').includes('regeneratorRuntime')) {
    throw new Error(`built OCR chunk ${chunk} still references regeneratorRuntime; rebuild without the legacy shim`);
  }
  return chunk;
}

function tokensText(tokens: readonly BrowserOcrToken[] | undefined): string {
  return (tokens ?? []).map((token) => token.text).join(' ');
}

async function recognizeBuiltChunk(page: Page, chunk: string, image: string): Promise<BrowserOcrResult | null> {
  return page.evaluate(
    async ({ chunkName, dataUrl }) => {
      const mod = (await import(/* @vite-ignore */ `/assets/${chunkName}`)) as Record<string, unknown>;
      const recognize = Object.values(mod).find(
        (value): value is (
          source: string,
          w: number,
          h: number,
          profileId?: string,
          language?: string,
        ) => Promise<BrowserOcrResult | null> => typeof value === 'function' && value.length >= 4,
      );
      if (!recognize) throw new Error('the built OCR chunk exported no recognition function');
      return recognize(dataUrl, 0, 0, undefined, 'en');
    },
    { chunkName: chunk, dataUrl: image },
  );
}

async function main(): Promise<void> {
  const chunk = ocrChunkName();
  const { server, origin } = await startStaticServer(DIST);
  let browser: Browser | null = null;
  let context: BrowserContext | null = null;
  const failures: string[] = [];
  const ocrResponses: Response[] = [];
  const assetRequestFailures: string[] = [];
  let passed = 0;

  const trackPage = (target: Page, label: string): void => {
    target.on('pageerror', (error) => failures.push(`${label} page error: ${error.message}`));
    target.on('console', (message) => {
      if (message.type() === 'error') failures.push(`${label} console error: ${message.text()}`);
    });
    target.on('response', (response) => {
      if (new URL(response.url()).pathname.startsWith('/ocr/')) ocrResponses.push(response);
    });
    target.on('requestfailed', (request) => {
      if (new URL(request.url()).pathname.startsWith('/ocr/')) {
        assetRequestFailures.push(
          `OCR asset request failed: ${request.url()} (${request.failure()?.errorText ?? 'unknown'})`,
        );
      }
    });
  };

  try {
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({ viewport: { width: 420, height: 900 }, locale: 'en-US' });
    const page = await context.newPage();
    trackPage(page, 'app shell');

    // A clean origin to evaluate the built chunk from. The app shell proves the
    // page is the real production build, not a dev server or a blank fixture.
    await page.addInitScript(
      ({ key, state }) => localStorage.setItem(key, JSON.stringify(state)),
      { key: APP_STATE_KEY, state: SEED_STATE },
    );
    await page.goto(origin + '/today', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.dataset.appReady === '1', undefined, {
      timeout: 60_000,
    });

    const screenshot = await syntheticAppraisal(browser);
    const image = `data:image/png;base64,${screenshot.toString('base64')}`;
    const started = Date.now();
    try {
      const result = await recognizeBuiltChunk(page, chunk, image);
      const text = tokensText(result?.tokens);
      for (const expected of [APPRAISAL.species, `CP ${APPRAISAL.cp}`, 'Appraise']) {
        if (!text.toLowerCase().includes(expected.toLowerCase())) {
          throw new Error(`built OCR chunk missed “${expected}” in tokens: ${text || '(none)'}`);
        }
      }
      if (!result?.variants || result.variants.length < 2) {
        throw new Error('built OCR chunk returned no appraisal layout variants');
      }
      passed += 1;
      console.log(`  PASS built OCR chunk — ${APPRAISAL.species} CP ${APPRAISAL.cp} in ${Date.now() - started} ms`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`built OCR chunk: ${message}`);
      console.log(`  FAIL built OCR chunk — ${message}`);
    }

    // Run the same screenshot through the real Scan screen and screenshot
    // picker, then confirm it reached the Box. This catches wiring breaks
    // between the lazy OCR chunk, the scanner and the local repository.
    const uiContext = await browser.newContext({ viewport: { width: 420, height: 900 }, locale: 'en-US' });
    const uiPage = await uiContext.newPage();
    trackPage(uiPage, 'scan screen');
    try {
      await uiPage.addInitScript(
        ({ key, state }) => localStorage.setItem(key, JSON.stringify(state)),
        { key: APP_STATE_KEY, state: SEED_STATE },
      );
      await uiPage.goto(origin + '/scan', { waitUntil: 'domcontentloaded' });
      await uiPage.waitForFunction(() => document.documentElement.dataset.appReady === '1', undefined, {
        timeout: 60_000,
      });
      await uiPage.getByRole('button', { name: 'Import screenshots', exact: true }).click();
      const chooserPromise = uiPage.waitForEvent('filechooser');
      await uiPage.getByRole('button', { name: 'Choose screenshots', exact: true }).click();
      const chooser = await chooserPromise;
      await chooser.setFiles({ name: 'appraisal-3937.png', mimeType: 'image/png', buffer: screenshot });
      const done = uiPage.getByText('Your box, dex and PvP ranks are updated.', { exact: false });
      const review = uiPage.getByRole('button', { name: 'Save to box', exact: true });
      await Promise.race([
        done.waitFor({ timeout: 45_000 }),
        review.waitFor({ timeout: 45_000 }),
      ]);
      if (await review.isVisible().catch(() => false)) {
        const body = (await uiPage.locator('body').innerText()).replace(/\s+/g, ' ');
        throw new Error(`scan stopped for review instead of auto-saving: ${body.slice(-500)}`);
      }
      const summary = (await uiPage.locator('body').innerText()).replace(/\s+/g, ' ');
      if (!summary.includes('1 saved · 0 reviewed · 0 unreadable.')) {
        throw new Error(`screenshot import did not save cleanly: ${summary.slice(-500)}`);
      }
      await uiPage.getByRole('button', { name: 'Done', exact: true }).click();
      await uiPage.getByRole('tab', { name: 'Box', exact: true }).click();
      await uiPage.getByText(`CP ${APPRAISAL.cp}`, { exact: false }).first().waitFor({ timeout: 20_000 });
      const boxText = (await uiPage.locator('body').innerText()).replace(/\s+/g, ' ');
      if (!boxText.includes('15/14/13')) {
        throw new Error(`the scanned Pokémon reached the Box without its IVs: ${boxText.slice(0, 400)}`);
      }
      // The default auto-name can hide the species on the card, so check the
      // stored Box entry for the exact form, CP and IVs.
      const saved = (await readWebState(uiPage))?.box?.[0] as
        | { formId?: string; cp?: number; ivAtk?: number; ivDef?: number; ivSta?: number }
        | undefined;
      if (
        saved?.formId !== APPRAISAL.species.toLowerCase() ||
        saved.cp !== APPRAISAL.cp ||
        saved.ivAtk !== APPRAISAL.ivs.atk ||
        saved.ivDef !== APPRAISAL.ivs.def ||
        saved.ivSta !== APPRAISAL.ivs.sta
      ) {
        throw new Error(`the saved Box entry does not match the appraisal: ${JSON.stringify(saved ?? null)}`);
      }
      passed += 1;
      console.log(
        `  PASS scan screen — screenshot imported, read and saved to the Box (${APPRAISAL.species} CP ${APPRAISAL.cp})`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`scan screen: ${message}`);
      console.log(`  FAIL scan screen — ${message}`);
    } finally {
      await uiContext.close();
    }

    const loadedPaths = new Set(ocrResponses.map((response) => new URL(response.url()).pathname));
    const assetFailures = [...assetRequestFailures];
    for (const response of ocrResponses.filter((entry) => entry.status() >= 400)) {
      assetFailures.push(`OCR asset returned ${response.status()}: ${response.url()}`);
    }
    for (const required of ['/ocr/worker.min.js', '/ocr/lang/eng.traineddata.gz']) {
      if (!loadedPaths.has(required)) assetFailures.push(`OCR asset was not requested: ${required}`);
    }
    if (![...loadedPaths].some((path) => path.startsWith('/ocr/core/tesseract-core-'))) {
      assetFailures.push('OCR core was not requested');
    }
    if (loadedPaths.size === 0) assetFailures.push('no local OCR assets were requested');
    if (assetFailures.length > 0) {
      failures.push(...assetFailures);
    } else {
      passed += 1;
      console.log(`  PASS OCR assets — ${loadedPaths.size} local files loaded with no HTTP error`);
    }
  } finally {
    await context?.close();
    await browser?.close();
    await new Promise<void>((done) => server.close(() => done()));
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} browser OCR check(s) failed:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\nAll ${passed} browser OCR checks passed.`);
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
