/**
 * Shrinks large AI images (often 1–2 MB PNG) to a small JPEG data URL so heroes stay light on the
 * device and in the cloud. Falls back to the original on any failure or outside a real browser.
 */
export async function compressImage(dataUrl: string, maxSize = 640, quality = 0.85): Promise<string> {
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
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return dataUrl;
  }
}
