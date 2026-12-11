import { fireEvent, render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { suggestHeroName } from '../../services/aiService';
import { MAX_HERO_NAME } from '../../services/mock/heroTexts';
import { animal, kikiDraft } from '../../test/fixtures';
import type { HeroDraft } from '../../types/hero';
import { Creator } from './Creator';

/* Plain DOM lookups (fast – see AnimalGrid.test.tsx). */
const stepButton = (n: number) => {
  const found = document.querySelector<HTMLButtonElement>(`button[aria-label^="שלב ${n}:"]`);
  if (!found) throw new Error(`no step ${n}`);
  return found;
};
const nameBox = () => document.querySelector<HTMLInputElement>('input[aria-label="שם הגיבור"]');
const suggestButton = () => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('הצע לי שם'));

const open = (initial: HeroDraft) => render(<Creator initial={initial} onLaunch={vi.fn()} />);
/** Steps change through an exit animation: wait until the new step is on screen. */
const toNameStep = async () => {
  fireEvent.click(stepButton(6));
  await waitFor(() => expect(nameBox()).not.toBeNull());
};
const toFirstStep = async () => {
  fireEvent.click(stepButton(1));
  await waitFor(() => expect(nameBox()).toBeNull());
  await waitFor(() => expect(document.querySelector('button[aria-pressed]')).not.toBeNull());
};

describe('Creator – the name step already has a name', () => {
  it('fills in a suggested name on arriving, and "הצע לי שם" gives another', async () => {
    const draft = kikiDraft({ name: '' });
    open(draft);
    await toNameStep();
    const filled = nameBox()?.value ?? '';
    expect(filled).toBe(suggestHeroName(draft, 0));
    expect(filled.includes('תוכי') || filled.includes('אייל')).toBe(true);

    fireEvent.click(suggestButton()!);
    expect(nameBox()?.value).toBe(suggestHeroName(draft, 1));
    expect(nameBox()?.value).not.toBe(filled);
  });

  it("never replaces the child's own name", async () => {
    open(kikiDraft({ name: '' }));
    await toNameStep();
    fireEvent.change(nameBox()!, { target: { value: 'זוהר' } });
    await toFirstStep();
    await toNameStep();
    expect(nameBox()?.value).toBe('זוהר');
  });

  it('keeps the name of a hero being edited', async () => {
    open(kikiDraft());
    await toNameStep();
    expect(nameBox()?.value).toBe('קיקי');
  });

  it('a lab name is refreshed when the animals changed, so it never names the old animals', async () => {
    open(kikiDraft({ name: '' }));
    await toNameStep();
    expect(nameBox()?.value).not.toBe('');
    await toFirstStep();
    // Swap both animals: tap two new tiles (each replaces the older pick).
    for (const id of ['lion', 'eagle']) {
      const label = animal(id).nameHe;
      const tile = [...document.querySelectorAll('button[aria-pressed]')].find((b) => b.querySelector('span:nth-of-type(2)')?.textContent === label);
      fireEvent.click(tile!);
    }
    await toNameStep();
    const renamed = nameBox()?.value ?? '';
    expect(renamed.includes('אריה') || renamed.includes('נשר')).toBe(true);
    expect(renamed.includes('תוכי') || renamed.includes('אייל')).toBe(false);
  });
});

describe('Creator – art style', () => {
  const styleTiles = () => [...document.querySelectorAll('button[aria-pressed]')].filter((b) => b.textContent?.includes('גיבור על') || b.textContent?.includes('קומיקס'));
  const pressedStyle = () => styleTiles().find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent ?? '';

  it('"גיבור על" is the first style tile and a new hero starts with it', async () => {
    open({ ...kikiDraft({ name: '' }), artStyle: undefined } as unknown as HeroDraft); // no style yet, like a new hero
    await toNameStep();
    expect(styleTiles()[0].textContent).toContain('גיבור על');
    expect(pressedStyle()).toContain('גיבור על');
  });

  it('a hero being edited keeps its own style', async () => {
    open(kikiDraft({ artStyle: 'comic' }));
    await toNameStep();
    expect(pressedStyle()).toContain('קומיקס');
  });
});

describe('suggested names fit the name box', () => {
  it(`stay within ${MAX_HERO_NAME} characters, even with long animal names`, () => {
    const long = kikiDraft({ animals: [animal('crocodile'), animal('kangaroo')] });
    for (const lang of ['he', 'en'] as const) {
      for (let i = 0; i < 40; i++) expect(suggestHeroName(long, i, lang).length).toBeLessThanOrEqual(MAX_HERO_NAME);
    }
  });
});
