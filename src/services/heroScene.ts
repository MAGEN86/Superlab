import { POWERS } from '../data/options';
import type { HeroDraft, HeroScene } from '../types/hero';
import { bodyKindOf, poseBodyOf, type PoseBody } from './bodyPlan';
import { createRng, pick, type Rng } from './random';

export type { HeroScene };

/**
 * Variety for the hero picture – the MOMENT, never the character (the CharacterBible is untouched):
 * - pose: about half from the hero's powers / personality, half an action that fits its body plan
 *   (four legs → galloping / rearing, upright → cartwheel / skid, tail or tentacles → diving / swirling)
 * - expression, camera angle, framing (close / middle / wide), time of day, sometimes one small extra
 * - setting: from the animals (sea animals → underwater, birds → among the clouds…), else a varied world
 * Deterministic per seed (draft + variant): the same hero keeps its look, "new drawing" (new variant) gets a new one.
 * `avoid` = the user's recent heroes' scenes: their poses and cameras are not repeated when there is another choice.
 */

/** Poses that show a power (power id → poses). Written for any body (no "running" or "knees"). */
const POWER_POSES: Record<string, readonly string[]> = {
  flight: [
    'soaring through the sky with arms stretched forward',
    'flying upward in a swirl of wind, waving happily',
    'doing a loop-the-loop in the air, leaving a sparkly trail',
    'swooping down low over the ground, close to the camera',
  ],
  'super-speed': [
    'zooming forward in a blur of speed lines with glowing lightning trails',
    'zooming around in a circle so fast that a ring of lightning trails is left behind',
    'zooming past the camera, leaning into the turn, leaves whirling behind',
  ],
  'super-strength': [
    'lifting a giant boulder overhead with one hand and a big grin',
    'flexing both arms proudly next to a bent playground bar',
    'holding up a whole friendly bus full of cheering kids',
  ],
  'fire-water': [
    'casting swirling fire and water magic from both hands',
    'balancing a glowing ball of fire in one hand and water in the other',
    'riding a curling wave of water with a ribbon of friendly flames around it',
  ],
  ice: [
    'shooting sparkly snowflake magic from one hand, a small ice sculpture forming',
    'surfing on a slide of glittering ice',
    'blowing a swirl of glittering snowflakes from open hands',
  ],
  plants: ['making flowers and vines spiral up from the ground with a wave of the hand', 'riding up into the air on a giant growing beanstalk'],
  weather: ['conjuring a rainbow arc between both hands under gentle sparkly rain', 'spinning a small friendly tornado of leaves on one finger'],
  'magic-song': ['singing with glowing musical notes swirling all around', 'conducting a whirl of glowing music notes like an orchestra'],
  teleport: ['popping out of a sparkly teleport portal, mid-wink', 'halfway through a swirling portal, peeking out'],
  healing: ['sending healing sparkles from cupped hands to a tiny happy bird', 'holding a glowing heart of light up high'],
  shield: ['holding up a glowing bubble force shield, confident smile', 'bouncing a giant ball off a glowing force shield'],
  'super-jump': ['in the middle of a giant jump high above the rooftops', 'springing off a trampoline-like cloud high into the air'],
  'laser-eyes': ['looking ahead with gently glowing laser-beam eyes, hands on hips', 'drawing a glowing smiley face in the sky with laser-beam eyes'],
  invisible: ['playfully turning see-through at the edges in a swirl of sparkles, the face still clear', 'stepping out of a cloud of sparkles with a finger on the lips, giggling'],
  'grow-shrink': ['growing giant-size next to tiny surprised birds, laughing', 'tiny-sized, standing on a huge flower next to a friendly ladybug'],
  'animal-talk': ['crouching to chat with a group of small cheerful animals', 'listening to a tiny bird whispering in its ear'],
  stretch: ['stretching super long rubbery arms to reach a high kite', 'tying its stretchy arms into a playful bow'],
  magnet: ['pulling floating metal gadgets toward an outstretched hand with a friendly magnet glow'],
  'hypno-dance': ['in the middle of a swirly magical dance move, sparkles spinning around'],
};

/** Poses that show a personality (Hebrew trait text → poses). */
const PERSONALITY_POSES: readonly [RegExp, readonly string[]][] = [
  [/מצחיק|שובב|בדיחות|מבולגן/, ['making a goofy funny face and giving a big wink', 'doing a silly victory dance, laughing out loud']],
  [/ישנוני|רגוע|עצלן/, ['relaxing on a soft cloud with arms behind the head']],
  [/לרקוד|רוקד/, ['striking a fun dance move mid-spin']],
  [/ממציא|חכם|סקרן/, ['inspecting a glowing gadget with a magnifying glass']],
  [/מנהיג|אמיץ/, ['on top of a rock with one fist raised to the sky']],
];

/** Action poses that fit the body plan (so the model doesn't give up and draw a plain standing hero). */
const BODY_POSES: Record<PoseBody, readonly string[]> = {
  legs4: [
    'rearing up on the hind legs with the front legs kicking the air',
    'galloping at full speed with the legs stretched out, dust and sparkles flying',
    'leaping over a gap in mid-air with all four legs tucked in',
    'crouched low and ready to pounce, tail swishing',
    'skidding to a stop on all four legs, kicking up a cloud of sparkles',
    'lying on the belly with the chin propped on both hands, grinning',
    'trotting proudly with the head held high',
    'balancing on a narrow log over a stream with all four legs',
  ],
  legs2: [
    'landing heroically on one knee with one fist on the ground',
    'running toward the viewer with a determined friendly smile',
    'doing a cartwheel in mid-air',
    'sliding on the knees with both arms raised in victory',
    'sitting on a high ledge with the legs dangling, waving',
    'tiptoeing playfully like a sneaky spy',
    'leaping forward with one arm reaching out',
    'skateboarding down a ramp with arms out for balance',
  ],
  float: [
    'diving through a splash of water in a big arc',
    'leaping out of the water like a dolphin',
    'floating in the air surrounded by bubbles, curled up playfully',
    'spinning inside a sparkly swirl of water',
    'resting on a rock with waves splashing around, waving hello',
    'gliding along fast, leaving a trail of bubbles',
  ],
};

const EXPRESSIONS = [
  'laughing with joy',
  'with a big confident grin',
  'looking amazed, mouth open in a happy "wow"',
  'focused and determined, with a small smile',
  'giving a cheeky wink',
  'shouting a happy battle cry',
  'with a warm, kind smile',
  'giggling mischievously',
  'with sparkling excited eyes',
];

const CAMERAS = [
  'dynamic low-angle camera looking up at the hero',
  'three-quarter view',
  'high camera looking down from above',
  'dynamic diagonal composition, slightly tilted',
  'side view in profile, turning toward the viewer',
  'from a little behind, the hero turning back so the whole face and chest are clear', // the picture is also the reference of the hero's books
  "worm's-eye view from the ground",
];

/** How big the hero is in the square picture (the whole body always shows). */
const FRAMINGS = [
  'close to the camera, the hero fills most of the frame',
  'close to the camera, the hero fills most of the frame',
  'full body in the middle distance',
  'full body in the middle distance',
  'a wide shot: a smaller hero inside a big, detailed world',
];

const LIGHTS = ['at sunrise', 'on a bright sunny day', 'at sunset', 'at night under glowing lights', 'just after rain, with a rainbow', 'at magical twilight'];

const EXTRAS = [
  'a tiny cheerful sidekick bird flying nearby',
  'colorful confetti in the air',
  'a little friendly robot sidekick waving',
  'floating glowing stars around the hero',
  'a bunch of colorful balloons drifting by',
  'glowing fireflies',
];

/** Settings that fit the animals (animal id → setting group). */
const SETTING_GROUPS: readonly [ReadonlySet<string>, readonly string[]][] = [
  [new Set(['shark', 'octopus', 'dolphin', 'whale', 'jellyfish', 'squid', 'crab', 'seal', 'otter', 'turtle']), ['a bright underwater coral reef with bubbles and colorful fish', 'a sunny tropical beach with splashing waves']],
  [new Set(['eagle', 'parrot', 'owl', 'butterfly', 'bat', 'flamingo', 'swan', 'bee', 'ladybug', 'peacock', 'rooster', 'duck', 'dragon']), ['high among fluffy clouds', 'a floating sky island with waterfalls']],
  [new Set(['tiger', 'gorilla', 'monkey', 'cheetah', 'sloth', 'frog', 'crocodile', 'lizard', 'snail']), ['a lush colorful jungle with giant leaves and sunbeams']],
  [new Set(['penguin', 'polar-bear', 'mammoth', 'moose']), ['a sparkling snowy glacier under a bright aurora']],
  [new Set(['lion', 'elephant', 'giraffe', 'zebra', 'rhino', 'hippo', 'camel', 'kangaroo']), ['a golden savanna with acacia trees']],
  [new Set(['dinosaur', 'brontosaurus']), ['a friendly prehistoric valley with ferns and a smiling volcano puffing pink clouds']],
  [new Set(['cow', 'pig', 'sheep', 'horse', 'llama', 'hamster', 'mouse', 'rabbit', 'hedgehog', 'squirrel', 'beaver', 'raccoon', 'fox', 'deer']), ['a cheerful countryside meadow with a rainbow', 'an enchanted forest clearing with glowing mushrooms']],
];

const ANY_SETTINGS = [
  'a colorful city rooftop',
  'outer space with friendly planets and twinkling stars',
  'a secret glowing science lab',
  'a rainbow meadow with floating bubbles',
  'a mountain top above the clouds',
  'a glowing neon city',
  'a magical candy land with lollipop trees',
  'a busy, cheerful amusement park',
];

/** A setting that already says when it is (no extra time of day then). */
const HAS_TIME = /sunrise|sunset|night|aurora|space|stars|neon|lab\b/;

const powerIdsOf = (draft: HeroDraft): string[] =>
  draft.powers.map((label) => POWERS.find((p) => p.labelHe === label)?.id).filter((id): id is string => Boolean(id));

/** The body that does the posing: the body animal (second flask, or the first in bottom-top). */
function poseBody(draft: HeroDraft): PoseBody {
  if (draft.fusionLayout === 'free') return 'legs2';
  return poseBodyOf(bodyKindOf(draft.animals[draft.fusionLayout === 'bottom-top' ? 0 : 1]));
}

/** Pick, preferring an option not in `avoid` (when every option was used recently, any will do). */
function pickFresh(rng: Rng, options: readonly string[], avoid: ReadonlySet<string>): string {
  const fresh = options.filter((o) => !avoid.has(o));
  return pick(rng, fresh.length ? fresh : options);
}

function choosePose(draft: HeroDraft, rng: Rng, avoid: ReadonlySet<string>): string {
  const own = [
    ...powerIdsOf(draft).flatMap((id) => POWER_POSES[id] ?? []),
    ...PERSONALITY_POSES.filter(([re]) => re.test(draft.personality ?? '')).flatMap(([, poses]) => poses),
  ];
  const fresh = own.filter((p) => !avoid.has(p));
  // About half a pose that shows the hero's own powers / personality, half an action of its body.
  return fresh.length && rng() < 0.55 ? pick(rng, fresh) : pickFresh(rng, BODY_POSES[poseBody(draft)], avoid);
}

function chooseSetting(draft: HeroDraft, rng: Rng, avoid: ReadonlySet<string>): string {
  const fitting = SETTING_GROUPS.filter(([ids]) => draft.animals.some((a) => ids.has(a.id))).flatMap(([, settings]) => settings);
  return fitting.length && rng() < 0.7 ? pick(rng, fitting) : pickFresh(rng, ANY_SETTINGS, avoid);
}

export function pickHeroScene(draft: HeroDraft, seed: number, avoid: readonly (HeroScene | undefined)[] = []): HeroScene {
  const rng = createRng(seed ^ 0x5bd1e995);
  const used = new Set(avoid.flatMap((s) => (s ? [s.pose, s.camera, s.setting] : [])));
  const setting = chooseSetting(draft, rng, used);
  return {
    pose: choosePose(draft, rng, used),
    expression: pick(rng, EXPRESSIONS),
    camera: pickFresh(rng, CAMERAS, used),
    framing: pick(rng, FRAMINGS),
    setting,
    light: HAS_TIME.test(setting) ? undefined : pick(rng, LIGHTS),
    extra: rng() < 0.4 ? pick(rng, EXTRAS) : undefined,
  };
}
