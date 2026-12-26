import { describe, expect, it, vi } from 'vitest';
import { asJpeg, canvasToStored } from './imageUtils';

describe('canvasToStored – how pictures are kept', () => {
  it('WebP where the browser can write it', () => {
    const toDataURL = vi.fn((type?: string) => `data:${type};base64,AAAA`);
    expect(canvasToStored({ toDataURL })).toBe('data:image/webp;base64,AAAA');
    expect(toDataURL).toHaveBeenCalledTimes(1);
  });

  it('Safari answers a WebP request with a PNG → JPEG, never the big PNG', () => {
    const toDataURL = (type?: string) => (type === 'image/jpeg' ? 'data:image/jpeg;base64,BBBB' : 'data:image/png;base64,HUGE');
    expect(canvasToStored({ toDataURL })).toBe('data:image/jpeg;base64,BBBB');
  });
});

describe('asJpeg', () => {
  it('leaves pictures that are not WebP untouched', async () => {
    for (const url of ['data:image/jpeg;base64,AAAA', 'data:image/png;base64,AAAA', 'data:image/svg+xml;utf8,<svg/>']) expect(await asJpeg(url)).toBe(url);
  });
});
