import { POWERS } from '../data/options';
import type { HeroDraft } from '../types/hero';
import { createRng, pick, type Rng } from './random';

/**
 * Variety for the hero picture: a pose, a camera angle and a setting that fit THIS hero.
 * - Pose: from the hero's powers / personality (flying hero → soaring, speedy → running…), else a dynamic hero pose.
 * - Camera: one of several cinematic angles.
 * - Setting: from the animals (sea animals → underwater, birds → among the clouds…), else a varied world.
 * Deterministic per seed (draft + variant): the same hero keeps its look, "new drawing" (new variant) gets a new one.
 * The CharacterBible (body plan, colors, outfit) is NOT touched – only the picture's moment changes.
 */

export interface HeroScene {
  pose: string;
  camera: string;
  setting: string;
}

/** Poses that show a power (power id → poses). */
const POWER_POSES: Record<string, readonly string[]> = {
  flight: ['soaring through the sky with arms stretched forward, cape flowing behind', 'flying upward in a swirl of wind, waving happily'],
  'super-speed': ['running at super speed with glowing lightning trails behind', 'zooming forward in a blur of speed lines, leaning into the run'],
  'super-strength': ['lifting a giant boulder over the head with one hand and a big grin', 'flexing both arms proudly next to a bent playground bar'],
  'fire-water': ['casting swirling fire and water magic from both hands', 'balancing a glowing ball of fire in one hand and water in the other'],
  ice: ['shooting sparkly snowflake magic from one hand, a small ice sculpture forming', 'surfing on a slide of glittering ice'],
  plants: ['making flowers and vines spiral up from the ground with a wave of the hand'],
  weather: ['conjuring a rainbow arc between both hands under gentle sparkly rain'],
  'magic-song': ['singing with glowing musical notes swirling all around'],
  teleport: ['popping out of a sparkly teleport portal, mid-wink'],
  healing: ['sending healing sparkles from cupped hands to a tiny happy bird'],
  shield: ['holding up a glowing bubble force shield, confident smile'],
  'super-jump': ['in the middle of a giant jump high above the rooftops, knees tucked'],
  'laser-eyes': ['looking ahead with gently glowing laser-beam eyes, hands on hips'],
  invisible: ['half faded into sparkles, playfully turning invisible'],
  'grow-shrink': ['growing giant-size next to tiny surprised birds, laughing'],
  'animal-talk': ['crouching to chat with a group of small cheerful animals'],
  stretch: ['stretching super long rubbery arms to reach a high kite'],
  magnet: ['pulling floating metal gadgets toward an outstretched hand with a friendly magnet glow'],
  'hypno-dance': ['in the middle of a swirly magical dance move, sparkles spinning around'],
};

/** Poses that show a personality (Hebrew trait text → poses). */
const PERSONALITY_POSES: readonly [RegExp, readonly string[]][] = [
  [/מצחיק|שובב|בדיחות|מבולגן/, ['making a goofy funny face and giving a big wink', 'laughing out loud while doing a silly victory dance']],
  [/ישנוני|רגוע|עצלן/, ['relaxing on a soft cloud with arms behind the head, calm smile']],
  [/לרקוד|רוקד/, ['striking a fun dance move mid-spin']],
  [/ממציא|חכם|סקרן/, ['inspecting a glowing gadget with a magnifying glass, curious look']],
  [/מנהיג|אמיץ/, ['standing tall on a rock with one fist raised to the sky']],
];

/** A dynamic hero pose when nothing specific fits. */
const HERO_POSES = [
  'landing heroically on one knee with one fist on the ground',
  'mid-jump in an action pose, arms wide',
  'standing on a rooftop edge with hands on hips, cape blowing in the wind',
  'running toward the viewer with a determined friendly smile',
  'leaping forward with one arm reaching out',
  'giving a big thumbs-up while striding forward',
  'spinning around with the cape swirling',
  'waving hello while hovering just above the ground',
];

const CAMERAS = [
  'dynamic low-angle camera looking up at the hero',
  'three-quarter view',
  'slightly high camera angle looking down',
  'dynamic diagonal composition',
  'wide cinematic shot',
  'eye-level side view in profile, turning toward the viewer',
];

/** Settings that fit the animals (animal id → setting group). */
const SETTING_GROUPS: readonly [ReadonlySet<string>, readonly string[]][] = [
  [new Set(['shark', 'octopus', 'dolphin', 'whale', 'jellyfish', 'squid', 'crab', 'seal', 'otter', 'turtle']), ['a bright underwater coral reef with bubbles and colorful fish', 'a sunny tropical beach with splashing waves']],
  [new Set(['eagle', 'parrot', 'owl', 'butterfly', 'bat', 'flamingo', 'swan', 'bee', 'ladybug', 'peacock', 'rooster', 'duck', 'dragon']), ['high among fluffy clouds at sunrise', 'a floating sky island with waterfalls']],
  [new Set(['tiger', 'gorilla', 'monkey', 'cheetah', 'sloth', 'frog', 'crocodile', 'lizard', 'snail']), ['a lush colorful jungle with giant leaves and sunbeams']],
  [new Set(['penguin', 'polar-bear', 'mammoth', 'moose']), ['a sparkling snowy glacier under a bright aurora']],
  [new Set(['lion', 'elephant', 'giraffe', 'zebra', 'rhino', 'hippo', 'camel', 'kangaroo']), ['a golden savanna at sunset with acacia trees']],
  [new Set(['dinosaur', 'brontosaurus']), ['a friendly prehistoric valley with ferns and a smiling volcano puffing pink clouds']],
  [new Set(['cow', 'pig', 'sheep', 'horse', 'llama', 'hamster', 'mouse', 'rabbit', 'hedgehog', 'squirrel', 'beaver', 'raccoon', 'fox', 'deer']), ['a cheerful countryside meadow with a rainbow', 'an enchanted forest clearing with glowing mushrooms']],
];

const ANY_SETTINGS = [
  'a colorful city rooftop at sunset',
  'outer space with friendly planets and twinkling stars',
  'a secret glowing science lab',
  'a rainbow meadow with floating bubbles',
  'a mountain top above the clouds',
  'a glowing neon city at night',
  'a magical candy land with lollipop trees',
];

const powerIdsOf = (draft: HeroDraft): string[] =>
  draft.powers.map((label) => POWERS.find((p) => p.labelHe === label)?.id).filter((id): id is string => Boolean(id));

function choosePose(draft: HeroDraft, rng: Rng): string {
  const options = [
    ...powerIdsOf(draft).flatMap((id) => POWER_POSES[id] ?? []),
    ...PERSONALITY_POSES.filter(([re]) => re.test(draft.personality ?? '')).flatMap(([, poses]) => poses),
  ];
  // Mostly a pose that shows the hero's own powers / personality; sometimes a classic hero pose for variety.
  return options.length && rng() < 0.8 ? pick(rng, options) : pick(rng, HERO_POSES);
}

function chooseSetting(draft: HeroDraft, rng: Rng): string {
  const fitting = SETTING_GROUPS.filter(([ids]) => draft.animals.some((a) => ids.has(a.id))).flatMap(([, settings]) => settings);
  return fitting.length && rng() < 0.75 ? pick(rng, fitting) : pick(rng, ANY_SETTINGS);
}

export function pickHeroScene(draft: HeroDraft, seed: number): HeroScene {
  const rng = createRng(seed ^ 0x5bd1e995);
  return { pose: choosePose(draft, rng), camera: pick(rng, CAMERAS), setting: chooseSetting(draft, rng) };
}
