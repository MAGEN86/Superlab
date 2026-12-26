/** WebP at this quality looks like the JPEG 0.85 used before and is about a third smaller (measured on our own pictures). */
const WEBP_QUALITY = 0.82;

/** The canvas as WebP, or as JPEG where the browser can't write WebP (Safari quietly answers with a big PNG). */
export function canvasToStored(canvas: Pick<HTMLCanvasElement, 'toDataURL'>): string {
  const webp = canvas.toDataURL('image/webp', WEBP_QUALITY);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
}

/** An AI picture (often a 1–2 MB PNG) as it is KEPT on the device and in the cloud: small WebP (JPEG on Safari). */
export const storedImage = (dataUrl: string, maxSize = 640): Promise<string> => redraw(dataUrl, maxSize, canvasToStored);

/** A smaller JPEG data URL – for pictures that leave the app. */
export const compressImage = (dataUrl: string, maxSize = 640, quality = 0.85): Promise<string> =>
  redraw(dataUrl, maxSize, (canvas) => canvas.toDataURL('image/jpeg', quality));

/**
 * A kept WebP picture as JPEG, same size; anything else stays as it is. Every picture that LEAVES the app (download,
 * share, Telegram, the hall) goes through here: WhatsApp takes a WebP file for a sticker.
 */
export const asJpeg = async (url: string): Promise<string> => (url.startsWith('data:image/webp') ? compressImage(url, Infinity, 0.92) : url);

/** Draws the picture on a canvas (shrunk to `maxSize`) and encodes it. The original on any failure or outside a real browser. */
async function redraw(dataUrl: string, maxSize: number, encode: (canvas: HTMLCanvasElement) => string): Promise<string> {
  if (!dataUrl.startsWith('data:image/') || dataUrl.startsWith('data:image/svg')) return dataUrl;
  if (typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent)) return dataUrl;

  try {
    const img = new Image();
    img.src = dataUrl;
    await Promise.race([img.decode(), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 8000))]);
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return encode(canvas);
  } catch {
    return dataUrl;
  }
}
