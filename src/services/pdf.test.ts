import { describe, expect, it } from 'vitest';
import { createPdf, pdfTextString, type PdfImagePage } from './pdf';

const fakeJpeg = (n: number): PdfImagePage => ({ jpeg: new Uint8Array([0xff, 0xd8, n, 0xff, 0xd9]), width: 1240, height: 1754 });

async function pdfText(blob: Blob): Promise<{ bytes: Uint8Array; text: string }> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { bytes, text: new TextDecoder('latin1').decode(bytes) };
}

describe('pdfTextString', () => {
  it('encodes Hebrew as UTF-16BE hex with a BOM', () => {
    expect(pdfTextString('אב')).toBe('<FEFF05D005D1>');
  });
});

describe('createPdf', () => {
  it('writes a valid PDF with one page per image', async () => {
    const blob = createPdf([fakeJpeg(1), fakeJpeg(2), fakeJpeg(3)], { title: 'הסיפור' });
    expect(blob.type).toBe('application/pdf');
    const { text } = await pdfText(blob);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text.match(/\/Type \/Page\b(?!s)/g)).toHaveLength(3);
    expect(text).toContain('/Count 3');
    expect(text.match(/\/Filter \/DCTDecode/g)).toHaveLength(3);
    expect(text).toContain('/MediaBox [0 0 595.28 841.89]'); // A4
    expect(text).toContain(`/Title ${pdfTextString('הסיפור')}`);
    expect(text).toContain('/Direction /R2L');
  });

  it('has a cross-reference table that points at every object', async () => {
    const { bytes, text } = await pdfText(createPdf([fakeJpeg(1), fakeJpeg(2)]));
    const startxref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
    const rows = text.slice(startxref).split('\n');
    const count = Number(rows[1].split(' ')[1]);
    expect(count).toBe(1 + 3 + 2 * 3);
    for (let id = 1; id < count; id++) {
      const offset = Number(rows[2 + id].slice(0, 10));
      expect(new TextDecoder().decode(bytes.slice(offset, offset + `${id} 0 obj`.length))).toBe(`${id} 0 obj`);
    }
  });

  it('embeds the JPEG bytes unchanged', async () => {
    const { bytes } = await pdfText(createPdf([fakeJpeg(7)]));
    const hit = bytes.findIndex((b, i) => b === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 7 && bytes[i + 3] === 0xff && bytes[i + 4] === 0xd9);
    expect(hit).toBeGreaterThan(0);
  });
});
