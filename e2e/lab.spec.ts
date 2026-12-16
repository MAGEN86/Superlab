import { expect, test, type Page } from '@playwright/test';

/**
 * The main paths, in demo mode (no keys → mock pictures and texts, nothing is paid for).
 * Each test starts with an empty lab (a fresh browser profile).
 */

/** Home → lab → two random animals → through the wizard → launch → the intro movie (skipped) → the hero card. */
async function createHero(page: Page, { watchIntro = false } = {}) {
  await page.goto('/');
  await page.getByRole('button', { name: /כניסה למעבדה/ }).click();
  await page.getByRole('button', { name: 'תפתיע אותי – שתי חיות בהגרלה' }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^הבא/ }).click();
  await page.getByRole('button', { name: /שגרו את הגיבור/ }).click();
  const intro = page.getByRole('dialog', { name: /סרטון ההיכרות/ });
  await expect(intro).toBeVisible();
  if (!watchIntro) await intro.getByRole('button', { name: /דלגו/ }).click();
  // The card: "what now?" tiles under the picture.
  await expect(page.getByRole('region', { name: 'מה עושים עם הגיבור?' })).toBeVisible();
}

test('create a hero in demo mode and find it in the gallery', async ({ page }) => {
  await createHero(page);
  const name = (await page.getByRole('heading', { level: 2 }).first().textContent())?.trim() ?? '';
  expect(name.length).toBeGreaterThan(1);
  await page.getByRole('button', { name: /לעמוד הבית/ }).click();
  await page.getByRole('button', { name: /גיבורי-העל שלי/ }).first().click();
  await expect(page.getByText(name).first()).toBeVisible();
});

test('sharing needs no grown-up question', async ({ page }) => {
  await createHero(page);
  await page.getByRole('button', { name: 'שיתוף', exact: true }).click();
  await expect(page.getByRole('dialog', { name: /בשביל ההורים/ })).toHaveCount(0);
});

test('a grown-up question guards the privacy page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /מדיניות פרטיות/ }).click();
  const gate = page.getByRole('dialog', { name: /בשביל ההורים/ });
  await expect(gate).toBeVisible();
  // A wrong answer → a new question, the dialog stays.
  await gate.getByRole('button', { name: '1', exact: true }).click();
  await gate.getByRole('button', { name: 'אישור' }).click();
  await expect(gate.getByRole('alert')).toContainText('לא נכון');
  await gate.getByRole('button', { name: /ביטול/ }).click();
  await expect(gate).toBeHidden();
});

test('a demo story book opens', async ({ page }) => {
  await createHero(page);
  await page.getByRole('button', { name: /^📖|סיפור/ }).first().click();
  await page.getByRole('button', { name: /צרו את הספר/ }).click();
  await expect(page.getByRole('button', { name: /הקרא לי|לעמוד הבא/ }).first()).toBeVisible({ timeout: 45_000 });
});

test('coloring, puzzle and maze open from the card', async ({ page }) => {
  await createHero(page);
  for (const [tile, title] of [
    ['דף צביעה', /דף צביעה של/],
    ['פאזל', /פאזל של/],
    ['מבוך', /מבוך של/],
  ] as const) {
    await page.getByRole('button', { name: new RegExp(tile) }).first().click();
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await page.getByRole('button', { name: /חזרה לגיבור/ }).click();
  }
});

test('a new hero gets an intro movie, then the card', async ({ page }) => {
  await createHero(page, { watchIntro: true });
  await expect(page.getByRole('dialog', { name: /סרטון ההיכרות/ })).toBeHidden();
  // Nothing to save or share – no movie tile on the card.
  await expect(page.getByRole('button', { name: /סרטון/ })).toHaveCount(0);
});
