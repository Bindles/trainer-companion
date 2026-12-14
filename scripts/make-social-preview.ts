/**
 * Build the 1200×630 share card from the real screenshots.
 *
 * The card uses `docs/screenshots/box.png` and `docs/screenshots/raids.png` as
 * pixels — no mock UI, no artwork — and lays them out in headless Chromium.
 * The script fails if the result is not exactly 1200×630, if the copy or the
 * phones leave the safe area, or if an image did not decode.
 *
 *   npm --workspace @pt/mobile run web:build
 *   bun scripts/capture-screenshots.ts   # refresh the two inputs
 *   bun scripts/make-social-preview.ts
 *
 * Output: `docs/screenshots/social-preview.png`, also used as `og:image` in
 * `apps/mobile/index.html`.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const SHOTS = resolve('docs/screenshots');
const OUT = join(SHOTS, 'social-preview.png');
const WIDTH = 1200;
const HEIGHT = 630;

function dataUri(file: string): string {
  const path = join(SHOTS, file);
  if (!existsSync(path)) {
    throw new Error(`Missing ${path}. Run \`bun scripts/capture-screenshots.ts\` first.`);
  }
  return `data:image/png;base64,${readFileSync(path).toString('base64')}`;
}

function cardHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; }
  body {
    background: #F6F3EA;
    color: #17231C;
    font-family: 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
    position: relative;
  }
  .wash {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(820px 560px at 88% 4%, rgba(30, 107, 75, 0.16), rgba(30, 107, 75, 0) 70%),
      radial-gradient(680px 680px at 80% 54%, rgba(30, 107, 75, 0.10), rgba(30, 107, 75, 0) 64%),
      radial-gradient(700px 460px at 4% 108%, rgba(30, 107, 75, 0.08), rgba(30, 107, 75, 0) 72%);
  }
  .card {
    position: relative;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 40px;
    padding: 44px 56px 44px 64px;
  }
  .copy {
    width: 506px;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 20px;
  }
  .brand { display: flex; align-items: center; gap: 11px; }
  .mark {
    width: 34px;
    height: 34px;
    border-radius: 11px;
    background: #1E6B4B;
    color: #F7FFF9;
    display: grid;
    place-items: center;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.5px;
  }
  .name { font-size: 18px; font-weight: 700; letter-spacing: -0.2px; }
  h1 {
    font-size: 58px;
    line-height: 1.04;
    letter-spacing: -2px;
    font-weight: 800;
  }
  p {
    font-size: 20px;
    line-height: 1.45;
    color: #4E5C54;
    max-width: 470px;
  }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip {
    font-size: 13px;
    line-height: 1;
    color: #3C4A43;
    background: #FFFDF8;
    border: 1px solid #DDD5C2;
    border-radius: 999px;
    padding: 8px 12px;
  }
  .foot {
    margin-top: 2px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    color: #6B7871;
  }
  .foot i { width: 6px; height: 6px; border-radius: 99px; background: #1E6B4B; }
  .screens {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 22px;
  }
  .phone {
    position: relative;
    width: 240px;
    border-radius: 28px;
    overflow: hidden;
    background: #FFFDF8;
    border: 1px solid rgba(23, 35, 28, 0.12);
    box-shadow: 0 24px 44px rgba(23, 35, 28, 0.18);
  }
  .phone.low { margin-top: 16px; }
  .phone img { display: block; width: 100%; height: auto; }
</style>
</head>
<body>
  <div class="wash"></div>
  <main class="card">
    <section class="copy">
      <div class="brand"><span class="mark">TC</span><span class="name">Trainer Companion</span></div>
      <h1>Plan the next<br />three hours.</h1>
      <p>Scan appraisals, keep your box, rank PvP and build a raid party. The app does the maths on your phone.</p>
      <div class="chips">
        <span class="chip">Works offline</span>
        <span class="chip">No account</span>
        <span class="chip">iOS · Android · Web</span>
      </div>
      <div class="foot"><i></i>github.com/Bindles/trainer-companion</div>
    </section>
    <section class="screens">
      <figure class="phone"><img src="${dataUri('box.png')}" alt="" /></figure>
      <figure class="phone low"><img src="${dataUri('raids.png')}" alt="" /></figure>
    </section>
  </main>
</body>
</html>`;
}

async function main(): Promise<void> {
  mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
      colorScheme: 'light',
      reducedMotion: 'reduce',
      locale: 'en-US',
    });
    await page.setContent(cardHtml(), { waitUntil: 'load' });
    const layout = await page.evaluate(async () => {
      await document.fonts.ready;
      const images = Array.from(document.images);
      await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
      const box = (selector: string): DOMRect => document.querySelector(selector)!.getBoundingClientRect();
      return {
        images: images.map((image) => [image.naturalWidth, image.naturalHeight] as const),
        copy: box('.copy'),
        screens: box('.screens'),
        heading: box('h1'),
        docHeight: document.documentElement.scrollHeight,
      };
    });

    for (const [index, [width, height]] of layout.images.entries()) {
      if (width !== 780 || height !== 1688) {
        throw new Error(`Screenshot ${index} decoded as ${width}×${height}; expected 780×1688.`);
      }
    }
    if (layout.copy.left < 40 || layout.copy.right > WIDTH - 320) {
      throw new Error(`Copy column moved: ${layout.copy.left}–${layout.copy.right}.`);
    }
    if (layout.copy.top < 24 || layout.copy.bottom > HEIGHT - 24) {
      throw new Error(`Copy column does not fit vertically: ${layout.copy.top}–${layout.copy.bottom}.`);
    }
    if (layout.screens.right > WIDTH - 40 || layout.screens.bottom > HEIGHT - 12) {
      throw new Error(`Phones leave the card: right ${layout.screens.right}, bottom ${layout.screens.bottom}.`);
    }
    if (layout.heading.height > 140) {
      throw new Error(`Heading is not two lines (${Math.round(layout.heading.height)} px).`);
    }
    if (layout.docHeight > HEIGHT) {
      throw new Error(`Card scrolls: document height ${layout.docHeight}.`);
    }

    await page.screenshot({ path: OUT, type: 'png' });
  } finally {
    await browser.close();
  }

  const png = readFileSync(OUT);
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== WIDTH || height !== HEIGHT) {
    throw new Error(`Wrote ${width}×${height}; expected ${WIDTH}×${HEIGHT}.`);
  }
  console.log(`wrote docs/screenshots/social-preview.png ${width}×${height} ${(png.length / 1024).toFixed(1)} KiB`);
}

await main();
