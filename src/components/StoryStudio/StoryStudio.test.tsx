import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generateHero } from '../../services/aiService';
import { handleGuardPop, resetScreenHoldForTests } from '../../services/screenHold';
import { saveHero } from '../../services/storage';
import { animal, kikiDraft } from '../../test/fixtures';

const generateStory = vi.fn();
vi.mock('../../services/storyService', async (original) => ({
  ...(await original<typeof import('../../services/storyService')>()),
  generateStory: (...args: unknown[]) => generateStory(...args),
}));

type Pace = { onPage?: (done: number, total: number, ok: boolean) => void };
const voiceQueues: { texts: string[]; isCancelled: () => boolean; pace: Pace }[] = [];
vi.mock('../../services/speechService', async (original) => ({
  ...(await original<typeof import('../../services/speechService')>()),
  liveSpeechAvailable: () => true,
  prefetchAllSpeech: (texts: string[], _options: unknown, isCancelled: () => boolean, pace: Pace = {}) => {
    voiceQueues.push({ texts, isCancelled, pace });
    return new Promise(() => {}); // the test says when pages are ready
  },
  prefetchSpeech: () => {},
}));

const { StoryStudio } = await import('./StoryStudio');

/*
 * Plain DOM lookup for the busiest test: getByRole(…, { name }) works out the accessible name of every tile button on
 * the form on each call – ~1.5 s for this test alone, past the 5 s limit when the whole suite runs in parallel.
 */
function buttonNamed(name: string | RegExp, pressed?: boolean): HTMLButtonElement {
  const matches = (text: string | null | undefined) =>
    text != null && (typeof name === 'string' ? text.trim() === name : name.test(text));
  const found = [...document.querySelectorAll('button')].find(
    (b) =>
      (matches(b.getAttribute('aria-label')) || (!b.hasAttribute('aria-label') && matches(b.textContent))) &&
      (pressed === undefined || b.getAttribute('aria-pressed') === String(pressed)),
  );
  if (!found) throw new Error(`no button ${String(name)}`);
  return found;
}

describe('StoryStudio – bring a friend', () => {
  it('picks another gallery hero (folded, optional) and sends it to the story writer', async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
    const friend = await generateHero(kikiDraft({ name: 'בובו', animals: [animal('dolphin'), animal('cat')] }), { mockDelayMs: 0, provider: null });
    saveHero(hero);
    saveHero(friend);
    generateStory.mockRejectedValue(new Error('stop here'));

    render(<StoryStudio hero={hero} onBack={() => {}} />);
    fireEvent.click(buttonNamed(/להביא חבר לסיפור/));
    // the hero itself is not offered as its own friend
    const choices = screen.getAllByRole('button', { pressed: false }).filter((b) => b.querySelector('img'));
    expect(choices.map((b) => b.textContent)).toEqual(['בובו']);
    fireEvent.click(choices[0]);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('קיקי ובובו');
    // only the chosen friend stays; tapping it opens the list again
    expect(document.querySelectorAll('img')).toHaveLength(1);
    fireEvent.click(buttonNamed(/בובו – לחצו כדי להחליף/));
    expect(buttonNamed('בובו', true)).toBeInTheDocument();
    fireEvent.click(buttonNamed('בובו', true)); // tap again = no friend
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveTextContent('בובו');
    expect(buttonNamed(/להביא חבר לסיפור/)).toBeInTheDocument();
    fireEvent.click(buttonNamed(/להביא חבר לסיפור/));
    fireEvent.click(buttonNamed('בובו'));

    fireEvent.click(buttonNamed(/צרו את הספר/));
    await screen.findByText(/הסיפור התבלבל/);
    expect(generateStory.mock.calls[0][2]).toMatchObject({ friend: { id: friend.id } });
  });

  it('no other heroes yet → no friend button', async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
    saveHero(hero);
    render(<StoryStudio hero={hero} onBack={() => {}} />);
    expect(screen.queryByRole('button', { name: /להביא חבר/ })).not.toBeInTheDocument();
  });

  it('villain: a button → picture tiles → only the chosen one; a typed villain is saved with ✓', async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
    saveHero(hero);
    generateStory.mockReset();
    generateStory.mockRejectedValue(new Error('stop here'));
    render(<StoryStudio hero={hero} onBack={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: /להוסיף נבל/ }));
    fireEvent.click(screen.getByRole('button', { name: 'רובוט שובב' }));
    expect(screen.queryByRole('button', { name: 'מכשף שאיבד את המשקפיים' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /רובוט שובב – לחצו כדי להחליף/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /רובוט שובב – לחצו/ }));
    fireEvent.click(screen.getByRole('button', { name: 'נבל אחר' }));
    fireEvent.change(screen.getByLabelText('נבל אחר'), { target: { value: 'ענן מזמזם' } });
    fireEvent.click(screen.getByRole('button', { name: 'שמירת הנבל' }));
    expect(screen.getByRole('button', { name: /ענן מזמזם – לחצו כדי להחליף/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /צרו את הספר/ }));
    await screen.findByText(/הסיפור התבלבל/);
    expect(generateStory.mock.calls[0][1]).toMatchObject({ villain: 'ענן מזמזם' });
  });

  it("the child's idea: a button → text box → ✓ saves a note that can be edited or removed", async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
    saveHero(hero);
    render(<StoryStudio hero={hero} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /לספר מה קורה בסיפור/ }));
    fireEvent.change(screen.getByLabelText('מה קורה בסיפור'), { target: { value: 'מוצאים ביצה זוהרת' } });
    fireEvent.click(screen.getByRole('button', { name: 'שמירת הרעיון' }));
    expect(screen.getByText(/מוצאים ביצה זוהרת/)).toBeInTheDocument();
    expect(screen.queryByLabelText('מה קורה בסיפור')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'לשנות' }));
    expect(screen.getByLabelText('מה קורה בסיפור')).toHaveValue('מוצאים ביצה זוהרת');
    fireEvent.click(screen.getByRole('button', { name: 'שמירת הרעיון' }));
    fireEvent.click(screen.getByRole('button', { name: 'למחוק' }));
    expect(screen.getByRole('button', { name: /לספר מה קורה בסיפור/ })).toBeInTheDocument();
  });
});

describe('StoryStudio – read-aloud ready with the book', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {}); // jsdom has no scrolling
    resetScreenHoldForTests(); // no App here to take the previous test's history guard away
  });

  it('opens the book once the cover + first two pages are recorded; the rest goes on in the book', async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
    saveHero(hero);
    const { generateStory: realGenerate } = await vi.importActual<typeof import('../../services/storyService')>('../../services/storyService');
    generateStory.mockReset();
    generateStory.mockImplementation((h, settings, options) => realGenerate(h, settings, { ...options, provider: null, mockDelayMs: 0 }));
    voiceQueues.length = 0;
    render(<StoryStudio hero={hero} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /צרו את הספר/ }));

    await waitFor(() => expect(voiceQueues).toHaveLength(1));
    const queue = voiceQueues[0];
    expect(queue.texts).toHaveLength(7); // cover + 5 pages + the end
    await screen.findByText(/מכינים את ההקראה 0 מתוך 3/);
    act(() => queue.pace.onPage?.(2, 7, true));
    expect(screen.getByText(/מכינים את ההקראה 2 מתוך 3/)).toBeInTheDocument();
    expect(queue.isCancelled()).toBe(false);
    act(() => queue.pace.onPage?.(3, 7, true));
    await waitFor(() => expect(screen.queryByText(/מכינים את ההקראה/)).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /צרו את הספר/ })).not.toBeInTheDocument(); // the book is open
    expect(queue.isCancelled()).toBe(true); // the book's own queue records pages 4–7 in the background
    expect(voiceQueues.length).toBeGreaterThan(1);
  });

  it('a page that cannot be recorded (voice service out) opens the book right away', async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
    saveHero(hero);
    voiceQueues.length = 0;
    render(<StoryStudio hero={hero} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /צרו את הספר/ }));
    await waitFor(() => expect(voiceQueues).toHaveLength(1));
    await screen.findByText(/מכינים את ההקראה 0 מתוך 3/);
    act(() => voiceQueues[0].pace.onPage?.(1, 7, false));
    await waitFor(() => expect(screen.queryByRole('button', { name: /צרו את הספר/ })).not.toBeInTheDocument());
  });

  it('🧩 a puzzle while waiting: the ready book never cuts it off – it opens by a tap', async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
    saveHero(hero);
    voiceQueues.length = 0;
    const onSaved = vi.fn();
    render(<StoryStudio hero={hero} onBack={() => {}} onSaved={onSaved} />);
    fireEvent.click(buttonNamed(/צרו את הספר/));
    await waitFor(() => expect(voiceQueues).toHaveLength(1));
    fireEvent.click(buttonNamed(/לשחק בפאזל בינתיים/));
    const board = () => screen.queryByRole('group', { name: /פאזל של/ });
    expect(board()).toBeInTheDocument();
    expect(screen.queryByText(/הספר מוכן/)).not.toBeInTheDocument();

    await screen.findByText(/מכינים את ההקראה 0 מתוך 3/);
    act(() => voiceQueues[0].pace.onPage?.(3, 7, true));
    await screen.findByText(/הספר מוכן/);
    expect(onSaved).toHaveBeenCalledTimes(1); // already saved, whatever happens next
    expect(board()).toBeInTheDocument();
    expect(voiceQueues[0].isCancelled()).toBe(false); // the voice goes on being recorded

    fireEvent.click(buttonNamed(/הספר מוכן/));
    await waitFor(() => expect(board()).not.toBeInTheDocument());
    expect(document.querySelector('.input-kid')).toBeNull();
    expect(screen.queryByText(/הספר מוכן/)).not.toBeInTheDocument();
    expect(voiceQueues[0].isCancelled()).toBe(true);
  });

  it('🧩 the back button opens a ready book', async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
    saveHero(hero);
    voiceQueues.length = 0;
    render(<StoryStudio hero={hero} onBack={() => {}} />);
    fireEvent.click(buttonNamed(/צרו את הספר/));
    await waitFor(() => expect(voiceQueues).toHaveLength(1));
    fireEvent.click(buttonNamed(/לשחק בפאזל בינתיים/));
    await screen.findByText(/מכינים את ההקראה 0 מתוך 3/);
    act(() => voiceQueues[0].pace.onPage?.(3, 7, true));
    await screen.findByText(/הספר מוכן/);
    act(() => void handleGuardPop());
    await waitFor(() => expect(screen.queryByText(/הספר מוכן/)).not.toBeInTheDocument());
    expect(screen.queryByRole('group', { name: /פאזל של/ })).not.toBeInTheDocument();
  });
});
