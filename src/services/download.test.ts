import { describe, expect, it } from 'vitest';
import { extensionFor, safeFileName } from './download';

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
