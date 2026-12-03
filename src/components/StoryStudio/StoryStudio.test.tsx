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
});
