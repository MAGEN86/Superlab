import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { generateHero } from '../../services/aiService';
import { saveHero } from '../../services/storage';
import { animal, kikiDraft } from '../../test/fixtures';

const generateStory = vi.fn();
vi.mock('../../services/storyService', async (original) => ({
  ...(await original<typeof import('../../services/storyService')>()),
  generateStory: (...args: unknown[]) => generateStory(...args),
}));

const { StoryStudio } = await import('./StoryStudio');

describe('StoryStudio – bring a friend', () => {
  it('picks another gallery hero (folded, optional) and sends it to the story writer', async () => {
    const hero = await generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });
    const friend = await generateHero(kikiDraft({ name: 'בובו', animals: [animal('dolphin'), animal('cat')] }), { mockDelayMs: 0, provider: null });
    saveHero(hero);
    saveHero(friend);
    generateStory.mockRejectedValue(new Error('stop here'));

    render(<StoryStudio hero={hero} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /להביא חבר לסיפור/ }));
    // the hero itself is not offered as its own friend
    const choices = screen.getAllByRole('button', { pressed: false }).filter((b) => b.querySelector('img'));
    expect(choices.map((b) => b.textContent)).toEqual(['בובו']);
    fireEvent.click(choices[0]);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('קיקי ובובו');
    // only the chosen friend stays; tapping it opens the list again
    expect(document.querySelectorAll('img')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /בובו – לחצו כדי להחליף/ }));
    expect(screen.getByRole('button', { name: 'בובו', pressed: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'בובו', pressed: true })); // tap again = no friend
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveTextContent('בובו');
    expect(screen.getByRole('button', { name: /להביא חבר לסיפור/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /להביא חבר לסיפור/ }));
    fireEvent.click(screen.getByRole('button', { name: 'בובו' }));

    fireEvent.click(screen.getByRole('button', { name: /צרו את הספר/ }));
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

    fireEvent.click(screen.getByRole('button', { name: 'עריכת הרעיון' }));
    expect(screen.getByLabelText('מה קורה בסיפור')).toHaveValue('מוצאים ביצה זוהרת');
    fireEvent.click(screen.getByRole('button', { name: 'שמירת הרעיון' }));
    fireEvent.click(screen.getByRole('button', { name: 'מחיקת הרעיון' }));
    expect(screen.getByRole('button', { name: /לספר מה קורה בסיפור/ })).toBeInTheDocument();
  });
});
