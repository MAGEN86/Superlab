import { OUTFIT, POWERS } from '../../data/options';
import type { HeroDraft } from '../../types/hero';
import type { HeroImageInput } from './heroImage';

const emojiFor = (label: string, options: readonly { labelHe: string; emoji: string }[]) =>
  options.find((o) => o.labelHe === label)?.emoji ?? '✨';

/** Single source of truth for how a hero is drawn in Mock Mode (card, preview and story scenes). */
export function heroArtInput(draft: HeroDraft, seed: number): HeroImageInput {
  return {
    emojis: [draft.animals[0].emoji, draft.animals[1].emoji],
    fusionLayout: draft.fusionLayout,
    artStyle: draft.artStyle,
    colors: draft.colors,
    initial: [...draft.name.trim()][0] ?? '★',
    extras: [...draft.powers.map((p) => emojiFor(p, POWERS)), ...draft.outfit.map((o) => emojiFor(o, OUTFIT))],
    seed,
  };
}
