import { describe, expect, it } from 'vitest';
import { crc32, createZip, extensionFor, safeFileName, storyText } from './download';

describe('safeFileName', () => {
  it('keeps Hebrew, drops illegal characters and emoji', () => {
    expect(safeFileName('קיקי: הגיבור/המעופף? 🦜')).toBe('קיקי הגיבורהמעופף');
    expect(safeFileName('  ')).toBe('גיבור');
  });
});

describe('extensionFor', () => {
  it('maps mime types', () => {
    expect(extensionFor('image/png')).toBe('png');
    expect(extensionFor('image/jpeg')).toBe('jpg');
    expect(extensionFor('image/webp')).toBe('webp');
  });
});

describe('zip writer', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686);
  });

  it('produces a valid stored zip with UTF-8 Hebrew names', async () => {
    const data = new TextEncoder().encode('שלום');
    const blob = createZip([{ name: 'עמוד 1.txt', data }], new Date(2026, 10, 26, 12, 0, 0));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const nameLength = new TextEncoder().encode('עמוד 1.txt').length;

    expect(blob.type).toBe('application/zip');
    expect(view.getUint32(0, true)).toBe(0x04034b50); // local header
    expect(view.getUint16(6, true) & 0x0800).toBe(0x0800); // UTF-8 flag
    expect(view.getUint32(14, true)).toBe(crc32(data));
    expect(new TextDecoder().decode(bytes.slice(30, 30 + nameLength))).toBe('עמוד 1.txt');
    expect(new TextDecoder().decode(bytes.slice(30 + nameLength, 30 + nameLength + data.length))).toBe('שלום');

    const end = bytes.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50); // end of central directory
    expect(view.getUint16(end + 10, true)).toBe(1); // one entry
    const centralOffset = view.getUint32(end + 16, true);
    expect(view.getUint32(centralOffset, true)).toBe(0x02014b50);
  });
});

describe('storyText', () => {
  it('writes title, pages and an ending', () => {
    const text = storyText(
      {
        id: 's',
        heroId: 'h',
        title: 'ההרפתקה של קיקי',
        settings: { arena: 'space', tone: 'funny', pageCount: 3 },
        pages: [{ pageNumber: 1, text: 'היה היה', imagePrompt: '', imageUrl: '' }],
        isMock: true,
        createdAt: '',
      },
      'קיקי',
    );
    expect(text).toContain('ההרפתקה של קיקי');
    expect(text).toContain('עמוד 1\nהיה היה');
    expect(text.trim().endsWith('הסוף')).toBe(true);
  });
});
