import { describe, expect, it, vi } from 'vitest';
import type { Hero, Story } from '../types/hero';
import { bookSheets, buildStoryPdf, paperMarks } from './storyPdf';

const story = (pages: number, friend = false): Story => ({
  id: 's',
  heroId: 'h',
  title: 'ההרפתקה של קיקי',
  settings: { arena: 'space', tone: 'funny', pageCount: 5 },
  pages: Array.from({ length: pages }, (_, i) => ({ pageNumber: pages - i, text: `עמוד ${pages - i}`, imagePrompt: '', imageUrl: `img${pages - i}` })),
  friend: friend ? { heroId: 'f', name: 'צבי' } : undefined,
  isMock: true,
  createdAt: '',
});
const hero = { id: 'h', name: 'קיקי', imageUrl: 'hero' } as Hero;

describe('bookSheets', () => {
  it('is cover + every page in order + end', () => {
    const sheets = bookSheets(story(3));
    expect(sheets.map((s) => s.kind)).toEqual(['cover', 'page', 'page', 'page', 'end']);
    expect(sheets.flatMap((s) => (s.kind === 'page' ? [s.page.pageNumber] : []))).toEqual([1, 2, 3]);
  });
});

describe('buildStoryPdf', () => {
  it.each([3, 5, 10])('makes a PDF with cover + %i pages + end', async (n) => {
    const render = vi.fn(async () => ({ jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 10, height: 14 }));
    const blob = await buildStoryPdf({ story: story(n, true), hero }, render);
    const text = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text).toContain(`/Count ${n + 2}`);
    expect(text.match(/\/Type \/Page\b(?!s)/g)).toHaveLength(n + 2);
    expect(render).toHaveBeenCalledTimes(n + 2);
  });
});

describe('paperMarks', () => {
  it('is seeded (the same paper every time) and stays inside the page', () => {
    const a = paperMarks(1240, 1754);
    expect(paperMarks(1240, 1754)).toEqual(a);
    expect(paperMarks(1240, 1754, 7)).not.toEqual(a);
    expect(a.every((m) => m.x >= 0 && m.x <= 1240 && m.y >= 0 && m.y <= 1754)).toBe(true);
  });

  it('is very faint (print-friendly)', () => {
    expect(Math.max(...paperMarks(1240, 1754).map((m) => m.alpha))).toBeLessThanOrEqual(0.13);
  });
});
