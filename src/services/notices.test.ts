import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Story, StoryPage } from '../types/hero';

vi.mock('./auth', () => ({ accountsEnabled: () => true, currentAccessToken: () => 'token-1', LAB_API: '/api/lab' }));
vi.mock('./download', () => ({ imageToBlob: () => Promise.resolve(new Blob(['PNG'], { type: 'image/png' })) }));
const { notifyStoryCreated, reportContent, reportPicture } = await import('./notices');

const JPEG = 'data:image/jpeg;base64,QUJD';
const SVG = 'data:image/svg+xml;utf8,<svg/>';
const page = (n: number, imageUrl: string): StoryPage => ({ pageNumber: n, text: 'טקסט', imagePrompt: 'p', imageUrl });
const story = (pages: StoryPage[]): Story => ({
  id: 's1',
  heroId: 'h1',
  friend: { heroId: 'h2', name: 'בובו' },
  title: 'קיקי והענן',
  settings: { arena: 'future-city', tone: 'funny', pageCount: 3 },
  pages,
  isMock: false,
  createdAt: '2026-12-05T10:00:00.000Z',
});

afterEach(() => vi.unstubAllGlobals());

describe('notifyStoryCreated – the owner hears about new books', () => {
  it('sends the title, both heroes, the length and the first REAL picture', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ sent: true }));
    vi.stubGlobal('fetch', fetchMock);
    notifyStoryCreated(story([page(1, SVG), page(2, JPEG), page(3, JPEG)]), 'קיקי');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/lab?action=story-created');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer token-1');
    expect(JSON.parse(init?.body as string)).toEqual({ title: 'קיקי והענן', hero: 'קיקי', friend: 'בובו', pages: 3, image: JPEG });
  });

  it('a demo book (no real picture) is not reported', () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    notifyStoryCreated(story([page(1, SVG), page(2, SVG)]), 'קיקי');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('🚩 reportContent', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the reported picture with the report', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
    expect(await reportContent({ what: 'story', name: 'קיקי והענן', image: JPEG, page: 2 }, 'scary')).toBe(true);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body)) as Record<string, unknown>;
    expect(body).toMatchObject({ what: 'story', image: JPEG, page: 2, reason: 'scary' });
  });

  it('an SVG drawing (old demo hero) becomes a PNG picture; nothing usable → no picture', async () => {
    expect(await reportPicture(SVG)).toBe('data:image/png;base64,UE5H');
    expect(await reportPicture(undefined)).toBeUndefined();
    expect(await reportPicture('blob:whatever')).toBeUndefined();
  });
});
