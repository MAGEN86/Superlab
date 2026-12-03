/** A4 orientation that fits the picture best: wide pictures print landscape, tall / square ones portrait. */
export function a4Orientation(width: number, height: number): 'portrait' | 'landscape' {
  return width > height ? 'landscape' : 'portrait';
}

/** Loads the picture first, to know its shape. */
function imageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 1, height: 1.414 });
    img.src = url;
  });
}

/**
 * Prints one image on its own A4 page through a hidden iframe (the app itself is not printed).
 * The page turns to fit the picture (landscape / portrait) and the picture fills it, never spilling onto a second page.
 * Works with data: URLs and same-origin images.
 */
export async function printImage(url: string, title: string): Promise<void> {
  const { width, height } = await imageSize(url);
  const orientation = a4Orientation(width, height);
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;inset-inline-end:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) {
      frame.remove();
      reject(new Error('print not supported'));
      return;
    }
    const cleanup = () => setTimeout(() => frame.remove(), 1000);
    doc.open();
    doc.write(`<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title></title>
      <style>@page{size:A4 ${orientation};margin:8mm}html,body{margin:0;width:100%;height:100%;overflow:hidden}
      body{display:flex;align-items:center;justify-content:center}
      img{display:block;max-width:100%;max-height:100vh;width:100%;height:100%;object-fit:contain;page-break-inside:avoid;break-inside:avoid}</style></head><body><img alt=""></body></html>`);
    doc.close();
    doc.title = title;
    const img = doc.querySelector('img')!;
    img.onload = () => {
      win.focus();
      win.addEventListener('afterprint', cleanup, { once: true });
      win.print();
      // Some browsers never fire afterprint; print() is blocking in most of them anyway.
      setTimeout(cleanup, 60_000);
      resolve();
    };
    img.onerror = () => {
      frame.remove();
      reject(new Error('image failed to load'));
    };
    img.src = url;
  });
}
