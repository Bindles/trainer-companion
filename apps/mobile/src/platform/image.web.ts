import type { PickedImage } from './image';

export type { PickedImage } from './image';

/** Web already holds the encoded data URL as the image URI. */
export async function loadImageSource(image: PickedImage): Promise<string | null> {
  return image.uri;
}

const MAX_STORED_WIDTH = 1600;

/** Decode, downscale and PNG-encode a file so dozens of screenshots fit in memory. */
async function prepareFile(file: File): Promise<PickedImage | null> {
  if (!file.type.startsWith('image/')) return null;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('The screenshot could not be read.'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const next = new Image();
    next.onload = () => resolve(next);
    next.onerror = () => reject(new Error('The screenshot could not be decoded.'));
    next.src = dataUrl;
  });
  const scale = Math.min(1, MAX_STORED_WIDTH / Math.max(1, image.naturalWidth));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  // OCR needs lossless pixels: JPEG chroma subsampling turns small CP digits
  // into unreadable artefacts even at high quality. The canvas is already
  // capped at 1600 px, so PNG keeps batches comfortably in memory.
  const compressed = canvas.toDataURL('image/png');
  return {
    uri: compressed,
    width: canvas.width,
    height: canvas.height,
  };
}

/** Import screenshots that came from a paste or drop, without opening the file dialog. */
export async function readImageFiles(files: readonly File[]): Promise<PickedImage[]> {
  const out: PickedImage[] = [];
  for (const file of files) {
    try {
      const image = await prepareFile(file);
      if (image) out.push(image);
    } catch {
      // One unreadable file must not discard the rest of a bulk import.
    }
  }
  return out;
}

/**
 * Browser screenshot picker. `multiple` is always enabled so one click can
 * import a whole batch. The native adapter uses the system photo picker.
 */
export async function pickScreenshots(): Promise<PickedImage[]> {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
  input.style.position = 'fixed';
  input.style.left = '-10000px';
  input.style.opacity = '0';
  document.body.appendChild(input);

  return new Promise<PickedImage[]>((resolve) => {
    let settled = false;
    const finish = (value: PickedImage[]) => {
      if (settled) return;
      settled = true;
      input.remove();
      window.removeEventListener('focus', onFocus);
      resolve(value);
    };
    const onFocus = () => {
      // The picker closes and returns focus before `change` on some browsers.
      window.setTimeout(() => {
        if (!input.files || input.files.length === 0) finish([]);
      }, 900);
    };
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      void readImageFiles(files).then(finish, () => finish([]));
    });
    window.addEventListener('focus', onFocus);
    input.click();
  });
}

