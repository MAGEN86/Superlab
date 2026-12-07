/**
 * Tiny PDF writer: every page is one full-page JPEG picture (DCTDecode – the JPEG bytes go in as they are).
 * The story book draws its pages on a canvas with the app's Hebrew fonts, so Hebrew shaping / RTL is
 * done by the browser and the PDF needs no fonts at all. Pure (no DOM) – unit tested.
 */

export interface PdfImagePage {
  /** JPEG file bytes. */
  jpeg: Uint8Array;
  /** Pixel size of the JPEG. */
  width: number;
  height: number;
}

export interface PdfOptions {
  /** Page size in points (1/72 inch). Default A4 portrait. */
  pageWidth?: number;
  pageHeight?: number;
  /** Document title (any language – stored as UTF-16). */
  title?: string;
  /** Right-to-left reading order for two-page views (Hebrew books). Default true. */
  rtl?: boolean;
  /** Document language tag. Default 'he'. */
  lang?: string;
}

export const A4_PT = { width: 595.28, height: 841.89 } as const;

/** PDF text string as UTF-16BE hex with a BOM (works for Hebrew). */
export function pdfTextString(text: string): string {
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return `<${hex}>`;
}

const num = (n: number) => (Math.round(n * 100) / 100).toString();

export function createPdf(pages: PdfImagePage[], options: PdfOptions = {}): Blob {
  const { pageWidth = A4_PT.width, pageHeight = A4_PT.height, title, rtl = true, lang = 'he' } = options;
  const enc = new TextEncoder();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let length = 0;

  const push = (bytes: Uint8Array<ArrayBuffer>) => {
    parts.push(bytes);
    length += bytes.length;
  };
  const text = (s: string) => push(enc.encode(s));
  const obj = (id: number, body: string) => {
    offsets[id] = length;
    text(`${id} 0 obj\n${body}\nendobj\n`);
  };

  // 1 catalog, 2 page tree, 3 info, then 3 objects per page: page, content, image.
  const pageId = (i: number) => 4 + i * 3;
  const objectCount = 3 + pages.length * 3;

  text('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // binary marker comment

  obj(1, `<< /Type /Catalog /Pages 2 0 R /Lang (${lang}) /PageLayout /SinglePage${rtl ? ' /ViewerPreferences << /Direction /R2L >>' : ''} >>`);
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  obj(3, `<< /Producer (Superhero Lab)${title ? ` /Title ${pdfTextString(title)}` : ''} >>`);

  pages.forEach((page, i) => {
    const id = pageId(i);
    const content = `q ${num(pageWidth)} 0 0 ${num(pageHeight)} 0 0 cm /Im0 Do Q`;
    obj(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(pageWidth)} ${num(pageHeight)}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
    );
    obj(id + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    offsets[id + 2] = length;
    text(
      `${id + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
    );
    push(new Uint8Array(page.jpeg));
    text('\nendstream\nendobj\n');
  });

  const xref = length;
  let table = `xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= objectCount; id++) table += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  text(`${table}trailer\n<< /Size ${objectCount + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  return new Blob(parts, { type: 'application/pdf' });
}
