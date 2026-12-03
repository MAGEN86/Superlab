import { afterEach, describe, expect, it, vi } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import type { Hero, Story } from '../types/hero';
import { a4Orientation } from './print';
import { coloringShareText, heroShareText, shareFiles, storyShareText } from './share';

const hero = { ...kikiDraft(), id: 'h1', name: 'קיקי', description: 'גיבורה מצחיקה שעפה מעל העיר.' } as unknown as Hero;
const story = { title: 'קיקי והגלידה', pages: [{}, {}, {}] } as unknown as Story;
const pack = { files: [{ blob: new Blob(['x'], { type: 'image/png' }), name: 'קיקי.png' }], title: 'קיקי', text: 'שלום' };

afterEach(() => vi.unstubAllGlobals());

describe('share messages', () => {
  it('hero: short – name, both animals, one line and the link (no long bio)', () => {
    const [x, y] = hero.animals;
    const text = heroShareText(hero, 'https://lab.test');
    expect(text).toBe(`🦸 הכירו את קיקי – ${x.emoji} ${x.nameHe} + ${y.emoji} ${y.nameHe}!\nגיבור-העל שהמצאתי במעבדת גיבורי-העל 🧪\nhttps://lab.test`);
    expect(text).not.toContain('גיבורה מצחיקה');
  });

  it('coloring page and book', () => {
    expect(coloringShareText(hero, '')).toContain('דף צביעה של קיקי');
    expect(storyShareText(story, hero, '')).toContain('"קיקי והגלידה"');
    expect(storyShareText(story, hero, '')).toContain('3 עמודים');
  });
});

describe('shareFiles', () => {
  it('phones: opens the share sheet with the picture and the message', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { canShare: () => true, share });
    expect(await shareFiles(pack)).toBe('shared');
    const arg = share.mock.calls[0][0] as { files: File[]; text: string };
    expect(arg.files[0].name).toBe('קיקי.png');
    expect(arg.text).toBe('שלום');
  });

  it('closing the share sheet is not an error', async () => {
    vi.stubGlobal('navigator', { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException('no', 'AbortError')) });
    expect(await shareFiles(pack)).toBe('cancelled');
  });

  it('no file sharing (computers): downloads the picture and opens WhatsApp with the message', async () => {
    vi.stubGlobal('navigator', {});
    const open = vi.fn();
    vi.stubGlobal('open', open);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    expect(await shareFiles(pack)).toBe('downloaded');
    expect(open.mock.calls[0][0]).toBe(`https://wa.me/?text=${encodeURIComponent('שלום')}`);
  });
});

describe('printing on A4', () => {
  it('wide pictures print landscape, tall and square ones portrait', () => {
    expect(a4Orientation(1754, 1240)).toBe('landscape');
    expect(a4Orientation(1240, 1754)).toBe('portrait');
    expect(a4Orientation(1024, 1024)).toBe('portrait');
  });
});
