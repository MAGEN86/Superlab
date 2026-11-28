/**
 * Prints one image on its own A4 page through a hidden iframe (the app itself is not printed).
 * Works with data: URLs and same-origin images.
 */
export function printImage(url: string, title: string): Promise<void> {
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
      <style>@page{size:A4 portrait;margin:8mm}html,body{margin:0;height:100%}
      img{display:block;width:100%;height:100%;object-fit:contain}</style></head><body><img alt=""></body></html>`);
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
