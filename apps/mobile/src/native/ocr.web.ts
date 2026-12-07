import { SCREEN_PROFILES, type BarKey, type OcrToken, type Region } from '@pt/scanner';
import { robustBarSamples } from './barSampling';
import { cpRegionFor, deriveHeaderRegion } from './headerRegion';
import type { NativeOcrResult, NativeOcrVariant, OcrRecognizeOptions } from './ocr';
import { preferredLanguage } from '../ocr/language';
import { ocrAssetUrl } from './ocrAsset';
import { readCpPixels, type CpDigits } from '../ocr/cpDigits';
import { normalizeOcrText, parseCp } from './ocrText';

type TesseractWorker = Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>>;
type OcrSource = string | HTMLCanvasElement | HTMLImageElement;

let worker: TesseractWorker | null = null;
let workerLanguage: string | null = null;
let workerPromise: Promise<TesseractWorker> | null = null;
let queue: Promise<unknown> = Promise.resolve();

const MAX_OCR_WIDTH = 720;
/** A wider fallback needs more pixels so small CP digits survive the wider crop. */
const WIDE_OCR_WIDTH = 1080;
const BAR_SAMPLES = 240;
const BAR_ROWS = 12;
let barCanvas: HTMLCanvasElement | null = null;
let barContext: CanvasRenderingContext2D | null = null;
// The normalized full-frame copy is rebuilt for every recognition. Keeping one
// canvas and resizing it avoids allocating and discarding a multi-megabyte
// buffer for every captured frame.
let fullCanvas: HTMLCanvasElement | null = null;
let fullContext: CanvasRenderingContext2D | null = null;
/**
 * Appraisals put species, CP and the Appraise label in the top third. Reading
 * that strip instead of the whole phone screen is the biggest speed win in the
 * browser pipeline: over 4x fewer pixels, and Tesseract never wades through
 * the map, buttons or the rest of the page.
 */
const TEXT_CROP: Region = { x: 0.02, y: 0.08, w: 0.76, h: 0.3 };
/**
 * Only used when the fixed strip finds no CP: a phone with a different aspect
 * ratio, split-screen or a UI shift can move the header out of the tuned crop.
 * One wider pass recovers it, then the discovered position is cached below.
 */
const WIDE_CROP: Region = { x: 0, y: 0.03, w: 1, h: 0.47 };
/** A tight CP strip used only when the header read is not confident. */
const CP_CROP: Region = { x: 0.02, y: 0.19, w: 0.58, h: 0.09 };
const CP_CONFIDENT = 0.93;
/** A tiny local digit read replaces the second Tesseract crop above this. */
const CP_CLASSIFIER_CONFIDENT = 0.85;
let psm: typeof import('tesseract.js')['PSM'] | null = null;

/**
 * Where the header was found on the last frame of this aspect ratio. A game
 * update or a changed window shape simply makes the next read miss CP, which
 * clears the cache and re-discovers the anchor.
 */
let headerCache: { aspect: number; region: Region } | null = null;

interface DecodedSource {
  source: HTMLCanvasElement | HTMLImageElement;
  width: number;
  height: number;
}

function assetUrl(path: string): string {
  // Vite's BASE_URL keeps this correct under a sub-path; it is never the
  // current route, so `/boss/venusaur` still loads `/ocr/worker.min.js`.
  const env = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env;
  return ocrAssetUrl(path, env?.BASE_URL ?? '/', window.location.origin);
}

/**
 * Tesseract's directory mode probes relaxed SIMD, SIMD and scalar builds and
 * asks for one of six cores. We ship only the two LSTM cores the app can use
 * (OEM.LSTM_ONLY): pick SIMD here when the browser supports it, otherwise use
 * the scalar LSTM build. Keeping the choice explicit removes four dead cores
 * from the deployed directory without relying on the worker's probe order.
 */
const SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0,
  65, 0, 253, 15, 253, 98, 11,
]);
let simdSupport: boolean | null = null;

function hasWasmSimd(): boolean {
  if (simdSupport !== null) return simdSupport;
  try {
    simdSupport =
      typeof WebAssembly !== 'undefined' && WebAssembly.validate(SIMD_PROBE);
  } catch {
    simdSupport = false;
  }
  return simdSupport;
}

function coreFile(): string {
  return assetUrl(
    `core/tesseract-core-${hasWasmSimd() ? 'simd-' : ''}lstm.wasm.js`,
  );
}

function languageCode(language: 'en' | 'ja'): string {
  return language === 'ja' ? 'jpn' : 'eng';
}

/**
 * Load the local Tesseract core, worker and language pack. Everything is
 * served from the app origin, so scanning works offline and no screenshot or
 * OCR token ever leaves the browser.
 */
export async function preloadOcr(language: 'en' | 'ja' = 'en'): Promise<void> {
  await getWorker(language);
}

export function ocrReady(): boolean {
  return worker !== null;
}

async function getWorker(language: 'en' | 'ja'): Promise<TesseractWorker> {
  const code = languageCode(language);
  if (worker && workerLanguage === code) return worker;
  if (workerPromise && workerLanguage === code) return workerPromise;
  if (workerPromise) {
    try {
      await workerPromise;
    } catch {
      // A failed warm-up should not poison the next explicit attempt.
    }
  }
  workerLanguage = code;
  workerPromise = (async () => {
    const tesseract = await import('tesseract.js');
    psm = tesseract.PSM;
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Recreate a clean worker below.
      }
      worker = null;
    }
    const next = await tesseract.createWorker(code, tesseract.OEM.LSTM_ONLY, {
      workerPath: assetUrl('worker.min.js'),
      corePath: coreFile(),
      langPath: assetUrl('lang/'),
      workerBlobURL: true,
      gzip: true,
      logger: () => {},
      errorHandler: (error) => {
        // Tesseract logs worker failures through this callback. Surfacing them
        // as thrown errors would crash the capture loop; recognition will return
        // no tokens instead.
        console.warn('[auto-iv] OCR worker error', error);
      },
    });
    await next.setParameters({
      tessedit_pageseg_mode: tesseract.PSM.SPARSE_TEXT,
      preserve_interword_spaces: '1',
      user_defined_dpi: '160',
    });
    worker = next;
    return next;
  })();
  try {
    return await workerPromise;
  } catch (error) {
    workerPromise = null;
    workerLanguage = null;
    throw error;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The image could not be decoded.'));
    image.src = src.startsWith('data:') ? src : `data:image/png;base64,${src}`;
  });
}

/**
 * A live capture already owns a canvas; re-encoding it to a PNG data URL and
 * decoding it again only to crop it is pure latency. Imports still arrive as
 * base64, but frames are handed over directly.
 */
async function decodeSource(input: OcrSource): Promise<DecodedSource> {
  if (typeof input === 'string') {
    const image = await loadImage(input);
    return { source: image, width: image.naturalWidth, height: image.naturalHeight };
  }
  if (input instanceof HTMLCanvasElement) {
    return { source: input, width: input.width, height: input.height };
  }
  return { source: input, width: input.naturalWidth, height: input.naturalHeight };
}

function canvasFor(image: DecodedSource): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  scale: number;
} {
  const scale = Math.min(1, MAX_OCR_WIDTH / Math.max(1, image.width));
  if (!fullCanvas) {
    fullCanvas = document.createElement('canvas');
    fullContext = fullCanvas.getContext('2d', { willReadFrequently: true });
  }
  const canvas = fullCanvas;
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  if (!fullContext) throw new Error('Canvas is unavailable in this browser.');
  fullContext.drawImage(image.source, 0, 0, width, height);
  return { canvas, ctx: fullContext, scale };
}

function tokensFromPage(
  page: Awaited<ReturnType<TesseractWorker['recognize']>>['data'],
  width: number,
  height: number,
): OcrToken[] {
  const tokens: OcrToken[] = [];
  for (const block of page.blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        const text = normalizeOcrText(line.text?.trim() ?? '');
        if (!text) continue;
        const box = line.bbox;
        tokens.push({
          text,
          confidence: Math.max(0, Math.min(1, (line.confidence ?? 0) / 100)),
          box: {
            x: Math.max(0, box.x0 / width),
            y: Math.max(0, box.y0 / height),
            w: Math.max(0.001, (box.x1 - box.x0) / width),
            h: Math.max(0.001, (box.y1 - box.y0) / height),
          },
        });
      }
    }
  }
  if (tokens.length > 0) return tokens;

  // Tesseract can omit block data on a sparse strip. Keep plain lines so a
  // field is still usable; the scanner rejects boxes it cannot trust.
  const lines = String(page.text ?? '')
    .split(/\n+/)
    .map((line) => normalizeOcrText(line.trim()))
    .filter(Boolean);
  return lines.map((text, index) => ({
    text,
    confidence: 0.55,
    box: {
      x: 0.06,
      y: 0.12 + index * 0.08,
      w: 0.7,
      h: 0.05,
    },
  }));
}

function cropFor(
  image: DecodedSource,
  region: Region,
  maxWidth: number,
): { canvas: HTMLCanvasElement; region: Region } {
  const cropWidth = Math.max(1, image.width * region.w);
  const scale = Math.min(1, maxWidth / cropWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cropWidth * scale));
  canvas.height = Math.max(1, Math.round(image.height * region.h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    image.source,
    region.x * image.width,
    region.y * image.height,
    cropWidth,
    image.height * region.h,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return { canvas, region };
}

/** Turn light interface text into black ink on white for a digit-only strip. */
function enhanceDigits(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const luminance = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    const value = Math.max(0, Math.min(255, 255 - (luminance - 28) * 1.6));
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}

function cpStripPixels(
  image: DecodedSource,
  header: OcrToken | undefined,
): { pixels: Uint8ClampedArray; width: number; height: number } | null {
  const region = cpRegionFor(header, CP_CROP);
  const sourceWidth = Math.max(1, region.w * image.width);
  const sourceHeight = Math.max(1, region.h * image.height);
  // The strip is small; upscaling makes thresholding and segmentation stable.
  const scale = Math.min(3, Math.max(1, 112 / sourceHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    image.source,
    region.x * image.width,
    region.y * image.height,
    sourceWidth,
    sourceHeight,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return { pixels, width: canvas.width, height: canvas.height };
}

function increaseCpConfidence(header: OcrToken, cp: number): void {
  header.text = `CP ${cp}`;
  header.confidence = Math.max(header.confidence, 0.96);
}

function mapTokens(tokens: readonly OcrToken[], region: Region): OcrToken[] {
  return tokens.map((token) => ({
    ...token,
    box: {
      x: region.x + token.box.x * region.w,
      y: region.y + token.box.y * region.h,
      w: token.box.w * region.w,
      h: token.box.h * region.h,
    },
  }));
}

function isCpToken(token: OcrToken): boolean {
  return /CP/i.test(normalizeOcrText(token.text)) && parseCp(token.text) !== null;
}

function hasCpAnchor(tokens: readonly OcrToken[]): boolean {
  return tokens.some(isCpToken);
}

function aspectOf(image: DecodedSource): number {
  return Math.round((image.width / Math.max(1, image.height)) * 1000) / 1000;
}

function cachedHeaderFor(image: DecodedSource): Region | null {
  if (!headerCache) return null;
  return Math.abs(headerCache.aspect - aspectOf(image)) < 0.01 ? headerCache.region : null;
}

/**
 * Cache where the header actually was. A confident CP anchor is required so a
 * single misread cannot pin the crop to the wrong part of the screen.
 */
function rememberHeader(image: DecodedSource, tokens: readonly OcrToken[], fallback: Region): void {
  const anchor = tokens
    .filter(isCpToken)
    .sort((a, b) => b.confidence - a.confidence)[0];
  if (!anchor || anchor.confidence < 0.6) return;
  headerCache = { aspect: aspectOf(image), region: deriveHeaderRegion(tokens, fallback) };
}

function sampleBar(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  region: Region,
): number[] {
  const cropWidth = Math.max(1, Math.round(region.w * width));
  const cropHeight = Math.max(1, Math.round(region.h * height));
  if (!barCanvas) {
    barCanvas = document.createElement('canvas');
    barCanvas.width = BAR_SAMPLES;
    barCanvas.height = BAR_ROWS;
    barContext = barCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!barContext) return [];
  // Collapse the whole profile box vertically and keep the brightest row for
  // each column. A bar can sit a few pixels above or below its nominal y on a
  // different screen size; averaging the box would blend it into the track.
  barContext.drawImage(
    ctx.canvas,
    Math.round(region.x * width),
    Math.round(region.y * height),
    cropWidth,
    cropHeight,
    0,
    0,
    BAR_SAMPLES,
    BAR_ROWS,
  );
  const pixels = barContext.getImageData(0, 0, BAR_SAMPLES, BAR_ROWS).data;
  return robustBarSamples(pixels, BAR_SAMPLES, BAR_ROWS);
}

function variantsFor(
  tokens: OcrToken[],
  ctx: CanvasRenderingContext2D,
  image: { width: number; height: number },
): NativeOcrVariant[] {
  return SCREEN_PROFILES.filter((profile) => profile.kind === 'appraisal' && profile.regions.bars).map((profile) => {
    const bars = profile.regions.bars!;
    const samples = {} as Record<BarKey, number[] | null>;
    for (const key of ['atk', 'def', 'sta'] as BarKey[]) {
      samples[key] = sampleBar(ctx, image.width, image.height, bars[key]);
    }
    return {
      profileId: profile.id,
      tokens,
      barSamples: samples,
      image,
    };
  });
}

async function readRegion(
  resolved: TesseractWorker,
  image: DecodedSource,
  region: Region,
  maxWidth = MAX_OCR_WIDTH,
): Promise<OcrToken[]> {
  const { canvas, region: mapped } = cropFor(image, region, maxWidth);
  const result = await resolved.recognize(canvas, {}, { text: true, blocks: true });
  return mapTokens(tokensFromPage(result.data, canvas.width, canvas.height), mapped);
}

/** One header pass, including the wider fallback when the tuned strip misses. */
async function readHeader(
  resolved: TesseractWorker,
  image: DecodedSource,
): Promise<{ tokens: OcrToken[]; region: Region }> {
  const primary = cachedHeaderFor(image) ?? TEXT_CROP;
  let tokens = await readRegion(resolved, image, primary);
  let region = primary;
  if (!hasCpAnchor(tokens)) {
    const wide = await readRegion(resolved, image, WIDE_CROP, WIDE_OCR_WIDTH);
    if (wide.length > 0) {
      tokens = wide;
      region = WIDE_CROP;
      rememberHeader(image, tokens, primary);
    }
  } else {
    rememberHeader(image, tokens, primary);
  }
  return { tokens, region };
}

/** Tight header-only JPEG; bounded to 720 px wide before encoding. */
function headerCrop(image: DecodedSource, tokens: readonly OcrToken[], fallback: Region): string | null {
  try {
    const region = deriveHeaderRegion(tokens, fallback);
    const { canvas } = cropFor(image, region, MAX_OCR_WIDTH);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return null;
  }
}

/**
 * A header read can be correct but only 0.89-confident on a short CP. In that
 * case one narrow digit strip is re-read with a whitelist and single-line mode.
 * It costs one tiny recognition, not a second full page. The strip follows the
 * recognised CP token, so it works wherever the header sits.
 */
async function verifyCp(
  resolved: TesseractWorker,
  image: DecodedSource,
  tokens: OcrToken[],
): Promise<OcrToken[]> {
  const header = tokens.find(
    (token) => /CP/i.test(normalizeOcrText(token.text)) && parseCp(token.text) !== null,
  );
  const headerCp = header ? parseCp(header.text) : null;
  if (header && header.confidence >= CP_CONFIDENT) return tokens;

  // The local glyph classifier is the second pass. It is language-independent
  // and much cheaper than a second Tesseract crop; ambiguous results still go
  // to the confirm screen, and Tesseract remains the last-resort fallback.
  const strip = cpStripPixels(image, header);
  const classified: CpDigits | null = strip
    ? readCpPixels(
        strip.pixels,
        strip.width,
        strip.height,
        headerCp !== null ? String(headerCp).length : undefined,
      )
    : null;
  if (classified && classified.confidence >= CP_CLASSIFIER_CONFIDENT) {
    if (!header) {
      const region = cpRegionFor(null, CP_CROP);
      return [
        ...tokens,
        {
          text: `CP ${classified.cp}`,
          confidence: Math.min(0.96, classified.confidence),
          box: { x: region.x, y: region.y, w: region.w, h: region.h },
        },
      ];
    }
    if (headerCp === null) {
      increaseCpConfidence(header, classified.cp);
      return tokens;
    }
    if (headerCp === classified.cp) {
      increaseCpConfidence(header, classified.cp);
      return tokens;
    }
    // Two independent reads disagree: force review rather than spending
    // another Tesseract pass to choose the more talkative one.
    header.confidence = 0.5;
    const box = cpRegionFor(header, CP_CROP);
    return [
      ...tokens,
      {
        text: `CP ${classified.cp}`,
        confidence: 0.5,
        box: { x: box.x, y: box.y, w: box.w, h: box.h },
      },
    ];
  }

  const region = cpRegionFor(header, CP_CROP);
  const { canvas, region: mapped } = cropFor(image, region, MAX_OCR_WIDTH);
  let verified: OcrToken | null = null;
  try {
    await resolved.setParameters({
      tessedit_pageseg_mode: psm?.SINGLE_LINE,
      tessedit_char_whitelist: 'CP0123456789',
      preserve_interword_spaces: '1',
    });
    // Try the untouched crop first; binarising can erase the thin JPEG text
    // on low-contrast panels, so only enhance when the raw read has no CP.
    for (const enhanced of [false, true]) {
      if (enhanced) enhanceDigits(canvas);
      const result = await resolved.recognize(canvas, {}, { text: true, blocks: true });
      const lines = tokensFromPage(result.data, canvas.width, canvas.height);
      verified =
        lines
          .map((token) => ({ token, cp: parseCp(token.text) }))
          .filter((entry): entry is { token: OcrToken; cp: number } => entry.cp !== null)
          .sort((a, b) => b.token.confidence - a.token.confidence)[0]?.token ?? null;
      if (verified) {
        verified = mapTokens([verified], mapped)[0]!;
        break;
      }
    }
  } finally {
    await resolved.setParameters({
      tessedit_pageseg_mode: psm?.SPARSE_TEXT,
      tessedit_char_whitelist: '',
      preserve_interword_spaces: '1',
    });
  }
  if (!verified) return tokens;

  const verifiedCp = parseCp(verified.text);
  if (headerCp !== null && verifiedCp !== null && headerCp !== verifiedCp) {
    // Two independent crops disagree. Force a visible tie so the scanner
    // rejects the frame instead of auto-saving the more talkative one.
    header!.confidence = 0.5;
    verified.confidence = 0.5;
    return [...tokens, verified];
  }
  if (header) {
    header.text = verified.text;
    // Two crops agree on a strict, whitelisted CP. That is stronger evidence
    // than the Tesseract line score (which is conservative on 3-digit values),
    // so calibrate rather than forcing the user to confirm a correct read.
    header.confidence = Math.max(header.confidence, verified.confidence, 0.96);
    return tokens;
  }
  // The header was too blurred to see CP, but the tight, whitelisted strip
  // produced a valid value. Trust that dedicated read; the scanner still
  // checks it against species and bars before anything is saved.
  verified.confidence = Math.max(verified.confidence, 0.96);
  return [...tokens, verified];
}

async function recognizeFrom(
  input: OcrSource,
  declaredWidth: number,
  declaredHeight: number,
  profileId?: string,
  language: 'en' | 'ja' = 'en',
  options: OcrRecognizeOptions = {},
): Promise<NativeOcrResult | null> {
  // Tesseract.js is not re-entrant per worker. Serialising calls also keeps
  // continuous capture from piling frames up behind a slow recognition.
  const job = queue.then(async () => {
    const decoded = await decodeSource(input);
    if (decoded.width < 2 || decoded.height < 2) return null;
    const { canvas: fullCanvas, ctx } = canvasFor(decoded);
    let resolved = await getWorker(language);

    let pass = await readHeader(resolved, decoded);
    let tokens = pass.tokens;

    // The first pass used the requested pack. If its text proves the screen is
    // in the other language, reload once and read the same header again. Kana is
    // decisive; kanji alone does not switch.
    if (options.autoLanguage) {
      const next = tokens.length > 0 ? preferredLanguage(language, tokens) : language === 'en' ? 'ja' : 'en';
      if (next) {
        resolved = await getWorker(next);
        pass = await readHeader(resolved, decoded);
        if (pass.tokens.length > 0) tokens = pass.tokens;
      }
    }

    if (tokens.length === 0) return null;
    tokens = await verifyCp(resolved, decoded, tokens);
    const normalized = { width: fullCanvas.width, height: fullCanvas.height };
    const variants = variantsFor(tokens, ctx, normalized);
    const selected = variants.find((variant) => variant.profileId === profileId) ?? variants[0];
    return {
      tokens,
      barSamples: selected?.barSamples,
      image: {
        width: decoded.width || declaredWidth,
        height: decoded.height || declaredHeight,
      },
      profileId: selected?.profileId ?? profileId,
      variants,
      headerCrop: options.captureCrop ? headerCrop(decoded, tokens, pass.region) ?? undefined : undefined,
    } satisfies NativeOcrResult;
  });
  queue = job.catch(() => undefined);
  return job;
}

/**
 * Browser OCR adapter for encoded screenshots. Tesseract runs in a worker; bar
 * sampling uses the same normalised appraisal regions as the native
 * Vision/ML Kit bridge.
 */
export async function recognizeScreenshot(
  base64: string,
  width: number,
  height: number,
  profileId?: string,
  language: 'en' | 'ja' = 'en',
  options: OcrRecognizeOptions = {},
): Promise<NativeOcrResult | null> {
  return recognizeFrom(base64, width, height, profileId, language, options);
}

/**
 * Zero-copy entry point for live capture: the frame canvas goes straight to
 * the crop, with no PNG encode/decode round trip first.
 */
export async function recognizeFrame(
  canvas: HTMLCanvasElement,
  profileId?: string,
  language: 'en' | 'ja' = 'en',
  options: OcrRecognizeOptions = {},
): Promise<NativeOcrResult | null> {
  return recognizeFrom(canvas, canvas.width, canvas.height, profileId, language, options);
}

export type { NativeOcrResult } from './ocr';
