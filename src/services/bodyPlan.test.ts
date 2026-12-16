import { describe, expect, it } from 'vitest';
import { ANIMALS } from '../data/options';
import { animal } from '../test/fixtures';
import { kikiDraft } from '../test/fixtures';
import { ANIMAL_BODY, bodyKindOf, UPRIGHT_BODY_TRAITS } from './bodyPlan';
import { buildCharacterBible } from './promptBuilder';

const summary = (head: string, body: string) => buildCharacterBible(kikiDraft({ animals: [animal(head), animal(body)] })).visualSummary;

describe('body plan follows the body animal', () => {
  it('every built-in animal has a body plan', () => {
    expect(ANIMALS.filter((a) => !ANIMAL_BODY[a.id]).map((a) => a.id)).toEqual([]);
  });

  it('every upright body animal has the traits that make it recognizable', () => {
    const upright = Object.entries(ANIMAL_BODY).filter(([, kind]) => kind === 'legs2').map(([id]) => id);
    expect(upright.filter((id) => !UPRIGHT_BODY_TRAITS[id])).toEqual([]);
  });

  it('four legs → centaur', () => {
    expect(summary('eagle', 'lion')).toContain('joined centaur-style onto the athletic four-legged lower body of a lion');
  });

  it('an animal that stands up → upright hero (no centaur)', () => {
    const s = summary('lion', 'kangaroo');
    expect(s).toContain('stands upright on two legs');
    expect(s).toContain('clearly half lion and half kangaroo');
    expect(s).toContain('kangaroo hind legs');
    expect(s).toContain('kangaroo tail');
    expect(s).not.toContain('centaur');
    expect(summary('lion', 'eagle')).toContain('eagle wings on the back');
  });

  it('sea animals → tail / tentacles; snail → shell; crab → crab legs', () => {
    expect(summary('lion', 'shark')).toMatch(/merperson.*tail and fins of a shark instead of legs/);
    expect(summary('lion', 'octopus')).toContain('tentacles of a octopus instead of legs');
    expect(summary('lion', 'snail')).toContain('spiral shell of a snail');
    expect(summary('lion', 'crab')).toContain('six little scuttling legs of a crab');
  });

  it('says how many arms and legs (a drawn hero must not lose one)', () => {
    expect(summary('eagle', 'lion')).toContain('Limb count: exactly two arms, exactly four legs (two front legs and two back legs) and two wings – all clearly visible, none missing.');
    expect(summary('lion', 'horse')).toContain('Limb count: exactly two arms, exactly four legs (two front legs and two back legs) – all clearly visible');
    expect(summary('lion', 'kangaroo')).toContain('Limb count: exactly two arms, exactly two legs – all clearly visible');
    expect(summary('lion', 'crab')).toContain('exactly two arms and six crab legs');
    expect(summary('lion', 'shark')).toContain('Limb count: exactly two arms – all clearly visible');
  });

  it('a winged body animal keeps its wings on a centaur (dragon)', () => {
    expect(summary('lion', 'dragon')).toContain('big wings of the dragon on its back');
  });

  it('an unknown / free-text animal stands upright', () => {
    expect(bodyKindOf({ id: 'custom', nameHe: 'יצור', emoji: '🐾' })).toBe('legs2');
  });
});
