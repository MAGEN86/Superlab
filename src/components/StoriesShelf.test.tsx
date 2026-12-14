import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { loadStories, saveStory } from '../services/storage';
import { kikiDraft } from '../test/fixtures';
import type { Hero, Story } from '../types/hero';
import { Home } from './Home';
import { StoriesShelf } from './StoriesShelf';

const hero = (id: string, name: string): Hero => ({
  ...kikiDraft({ name }),
  id,
  description: '',
  stats: { strength: 3, speed: 3, wisdom: 3, humor: 3 },
  imageUrl: 'data:image/png;base64,',
  characterBible: { visualSummary: '', costumeAndGear: '', artStyle: '', colorPalette: [], personality: '', negativePrompt: '' },
  variant: 0,
  isMock: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

const story = (id: string, heroId: string, title: string, friend?: Story['friend']): Story =>
  ({
    id,
    heroId,
    friend,
    title,
    settings: { arena: 'city', tone: 'funny', pageCount: 3 },
    pages: [{ text: 'עמוד', imageUrl: 'data:image/png;base64,' }],
    isMock: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  }) as unknown as Story;

const kiki = hero('a', 'קיקי');
const bomba = hero('b', 'בומבה');

describe('my stories shelf', () => {
  it('lists every book of the gallery heroes and opens one to read', () => {
    saveStory(story('s1', 'a', 'קיקי בעיר'));
    saveStory(story('s2', 'b', 'בומבה בים', { heroId: 'a', name: 'קיקי' } as Story['friend']));
    saveStory(story('s3', 'gone', 'גיבור שנמחק'));
    const onRead = vi.fn();
    render(<StoriesShelf heroes={[kiki, bomba]} onRead={onRead} onNewStory={() => {}} onCreateHero={() => {}} onPick={() => {}} onBack={() => {}} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('הסיפורים שלי (2)');
    expect(screen.queryByText(/גיבור שנמחק/)).toBeNull();
    expect(screen.getByText('🦸 בומבה וקיקי')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'לפתוח את הספר קיקי בעיר' }));
    expect(onRead).toHaveBeenCalledWith(expect.objectContaining({ id: 's1' }), kiki);
  });

  it('a new story asks first who the hero is, then goes to that hero', () => {
    const onNewStory = vi.fn();
    const onPick = vi.fn();
    const { rerender } = render(<StoriesShelf heroes={[kiki, bomba]} onRead={() => {}} onNewStory={onNewStory} onCreateHero={() => {}} onPick={onPick} onBack={() => {}} />);
    expect(screen.getByText(/עוד אין כאן ספרים/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /סיפור חדש!/ }));
    expect(onPick).toHaveBeenCalledOnce();
    rerender(<StoriesShelf heroes={[kiki, bomba]} onRead={() => {}} onNewStory={onNewStory} onCreateHero={() => {}} onPick={onPick} onBack={() => {}} picking />);
    expect(screen.getByRole('heading', { name: /מי הגיבור של הסיפור/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'סיפור חדש עם בומבה' }));
    expect(onNewStory).toHaveBeenCalledWith(bomba);
  });

  it('without heroes it sends the child to the lab first', () => {
    const onCreateHero = vi.fn();
    render(<StoriesShelf heroes={[]} onRead={() => {}} onNewStory={() => {}} onCreateHero={onCreateHero} onPick={() => {}} onBack={() => {}} />);
    expect(screen.queryByRole('button', { name: /סיפור חדש!/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /למעבדה/ }));
    expect(onCreateHero).toHaveBeenCalledOnce();
  });

  it('deleting a book asks in a bubble first', () => {
    saveStory(story('s1', 'a', 'קיקי בעיר'));
    render(<StoriesShelf heroes={[kiki]} onRead={() => {}} onNewStory={() => {}} onCreateHero={() => {}} onPick={() => {}} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'מחק את הספר קיקי בעיר' }));
    expect(loadStories()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'כן, למחוק' }));
    expect(loadStories()).toHaveLength(0);
    expect(screen.queryByText(/📖 קיקי בעיר/)).toBeNull();
  });
});

describe('home stories door', () => {
  it('counts the books and opens the shelf', () => {
    saveStory(story('s1', 'a', 'קיקי בעיר'));
    saveStory(story('s2', 'a', 'קיקי ביער'));
    const onStories = vi.fn();
    render(<Home heroes={[kiki]} onLab={() => {}} onGallery={() => {}} onStories={onStories} />);
    const door = screen.getByRole('button', { name: /הסיפורים שלי/ });
    expect(door).toHaveTextContent('2 ספרים מחכים לקריאה');
    fireEvent.click(door);
    expect(onStories).toHaveBeenCalledOnce();
  });

  it('no door when stories are switched off', () => {
    render(<Home heroes={[kiki]} onLab={() => {}} onGallery={() => {}} />);
    expect(screen.queryByRole('button', { name: /הסיפורים שלי/ })).toBeNull();
  });
});
