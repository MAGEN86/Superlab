import { afterEach, describe, expect, it, vi } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import type { Hero, Story } from '../types/hero';
import { a4Orientation } from './print';
import { coloringShareText, heroShareText, shareFiles, storySharePack, storyShareText } from './share';

const buildStoryPdf = vi.hoisted(() => vi.fn(async () => new Blob(['%PDF-1.4'], { type: 'application/pdf' })));
vi.mock('./storyPdf', () => ({ buildStoryPdf }));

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

  it('the link is the clean site address – no "/" and a letter after it', async () => {
    const { shareLink } = await import('./source');
    for (const text of [heroShareText(hero, shareLink('https://superlab-app.com')), storyShareText(story, hero, shareLink('https://superlab-app.com'))]) {
      expect(text.endsWith('https://superlab-app.com')).toBe(true);
    }
  });

  it('coloring page and book', () => {
    expect(coloringShareText(hero, '')).toContain('דף צביעה של קיקי');
    expect(storyShareText(story, hero, '')).toContain('"קיקי והגלידה"');
    expect(storyShareText(story, hero, '')).toContain('3 עמודים');
  });
});

describe('sharing a book', () => {
  it('shares ONE PDF file (the same book as the download), not a pile of pictures', async () => {
    const friend = { ...hero, id: 'h2', name: 'בובו' } as Hero;
    const pack = await storySharePack(story, hero, friend);
    expect(buildStoryPdf).toHaveBeenCalledWith({ story, hero, friend });
    expect(pack.files).toHaveLength(1);
    expect(pack.files[0].name).toBe('קיקי והגלידה.pdf');
    expect(pack.files[0].blob.type).toBe('application/pdf');
    expect(pack.text).toContain('"קיקי והגלידה"');
  });

  it('a book with a friend names both heroes in the message', () => {
    const duo = { ...story, friend: { heroId: 'h2', name: 'בובו' } } as Story;
    expect(storyShareText(duo, hero, '')).toContain('עם קיקי ובובו');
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
