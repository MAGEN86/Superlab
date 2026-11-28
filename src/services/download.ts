import type { Hero, Story } from '../types/hero';

/**
 * Download helpers: hero image → PNG/JPEG file, whole story → one .zip (images + text).
 * Mock SVG art is rasterized to PNG so it opens everywhere (Photos, Word, printing).
 */

/** Removes characters Windows / macOS don't allow in file names. Hebrew is kept. */
export function safeFileName(name: string, fallback = 'גיבור'): string {
  const clean = [...name]
    .filter((ch) => ch.charCodeAt(0) >= 0x20 && !'\\/:*?"<>|'.includes(ch))
    .join('')
    .replace(/\p{Extended_Pictographic}|\p{Variation_Selector}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return clean || fallback;
}

export function extensionFor(mime: string): string {
  if (/png/.test(mime)) return 'png';
  if (/jpe?g/.test(mime)) return 'jpg';
  if (/webp/.test(mime)) return 'webp';
  return 'png';
}

/** SVG data URL → PNG blob via canvas (browser only). */
async function rasterizeSvg(dataUrl: string, longSide = 1600): Promise<Blob> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const ratio = (img.naturalWidth || 512) / (img.naturalHeight || 512);
  const canvas = document.createElement('canvas');
  canvas.width = ratio >= 1 ? longSide : Math.round(longSide * ratio);
  canvas.height = ratio >= 1 ? Math.round(longSide / ratio) : longSide;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas not available');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png'),
  );
}

/** Any image URL used in the app → a downloadable Blob. */
export async function imageToBlob(url: string): Promise<Blob> {
  if (url.startsWith('data:image/svg')) return rasterizeSvg(url);
  const res = await fetch(url);
  return res.blob();
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

export async function downloadImage(url: string, baseName: string): Promise<void> {
  const blob = await imageToBlob(url);
  downloadBlob(blob, `${safeFileName(baseName)}.${extensionFor(blob.type)}`);
}

export async function downloadHeroImage(hero: Hero): Promise<void> {
  await downloadImage(hero.imageUrl, hero.name);
}

/* ---------------- Minimal ZIP writer (store, no compression – images are already compressed) ---------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/** Builds a .zip; file names are UTF-8 (flag bit 11) so Hebrew names show correctly. */
export function createZip(entries: ZipEntry[], date = new Date()): Blob {
  const encoder = new TextEncoder();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();

  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 names
    lv.setUint16(8, 0, true); // store
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    chunks.push(local, new Uint8Array(entry.data));

    const cd = new Uint8Array(46 + name.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cd.set(name, 46);
    central.push(cd);

    offset += local.length + size;
  }

  const centralSize = central.reduce((sum, c) => sum + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...chunks, ...central, end], { type: 'application/zip' });
}

const BOM = String.fromCharCode(0xfeff);

/** Text version of the story, included in the zip (handy for printing). */
export function storyText(story: Story, heroName: string): string {
  const pages = story.pages.map((p) => `עמוד ${p.pageNumber}\n${p.text}`).join('\n\n');
  return `${story.title}\nגיבור: ${heroName}\n\n${pages}\n\nהסוף\n`;
}

export async function downloadStoryZip(story: Story, hero: Hero): Promise<void> {
  const entries: ZipEntry[] = [];
  const pad = (n: number) => String(n).padStart(2, '0');

  const cover = await imageToBlob(hero.imageUrl);
  entries.push({ name: `00 - ${safeFileName(hero.name)}.${extensionFor(cover.type)}`, data: new Uint8Array(await cover.arrayBuffer()) });

  for (const page of story.pages) {
    const blob = await imageToBlob(page.imageUrl);
    entries.push({ name: `${pad(page.pageNumber)} - עמוד ${page.pageNumber}.${extensionFor(blob.type)}`, data: new Uint8Array(await blob.arrayBuffer()) });
  }
  // BOM so Windows Notepad shows Hebrew correctly
  entries.push({ name: 'הסיפור.txt', data: new TextEncoder().encode(BOM + storyText(story, hero.name)) });

  downloadBlob(createZip(entries), `${safeFileName(story.title, 'סיפור')}.zip`);
}

/** Saves everything the child made to one file (restore it in the parents' panel). */
export function downloadBackup(backup: object, date = new Date()): void {
  const stamp = date.toISOString().slice(0, 10);
  downloadBlob(new Blob([JSON.stringify(backup)], { type: 'application/json' }), `גיבוי מעבדת גיבורי-העל ${stamp}.json`);
}
