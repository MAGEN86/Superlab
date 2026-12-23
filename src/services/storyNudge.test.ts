import { describe, expect, it } from 'vitest';
import { defaultPageCount, inviteDue, warnDue, type NudgeState } from './storyNudge';

const base: NudgeState = { heroes: 2, stories: 0, credits: 3, seen: false, skip: false, storyOn: true, bookPrice: 3 };

describe('story invite (hero card, once ever)', () => {
  it('shows from the first hero with enough credits for a 3-page book and no book yet', () => {
    expect(inviteDue(base)).toBe(true);
    expect(inviteDue({ ...base, heroes: 1, credits: 4 })).toBe(true); // a new user right after the first hero
    expect(inviteDue({ ...base, heroes: 3, credits: 4 })).toBe(true);
  });
  it('stays away otherwise', () => {
    expect(inviteDue({ ...base, heroes: 0 })).toBe(false);
    expect(inviteDue({ ...base, stories: 1 })).toBe(false);
    expect(inviteDue({ ...base, credits: 2 })).toBe(false);
    expect(inviteDue({ ...base, credits: null })).toBe(false);
    expect(inviteDue({ ...base, seen: true })).toBe(false);
    expect(inviteDue({ ...base, skip: true })).toBe(false);
    expect(inviteDue({ ...base, storyOn: false })).toBe(false);
  });
});

describe('warning tip before another hero', () => {
  it('shows only when one more hero would leave too little for a book', () => {
    expect(warnDue(base)).toBe(true);
    expect(warnDue({ ...base, credits: 4 })).toBe(false); // 3 left after the hero – still a book
    expect(warnDue({ ...base, credits: 2 })).toBe(false); // already too little – nothing to save
    expect(warnDue({ ...base, stories: 1 })).toBe(false);
    expect(warnDue({ ...base, heroes: 0 })).toBe(false);
    expect(warnDue({ ...base, skip: true })).toBe(false);
  });
});

describe('story form page count', () => {
  it('starts at 3 pages only when 5 cannot be paid for but 3 can', () => {
    expect(defaultPageCount(null)).toBe(5);
    expect(defaultPageCount(10)).toBe(5);
    expect(defaultPageCount(5)).toBe(5);
    expect(defaultPageCount(4)).toBe(3);
    expect(defaultPageCount(3)).toBe(3);
    expect(defaultPageCount(1)).toBe(5);
  });
});
