import type { AnimalChoice } from '../types/hero';

/**
 * Which body plan fits the hero, decided by the BODY animal (the second flask / the lower body):
 * - legs4    – a four-legged animal → centaur-style (the head animal's upper torso on its four legs)
 * - legs2    – an animal that can stand up (bear, monkey, kangaroo, birds, insects…) or one we don't know →
 *              an upright superhero on two legs, with the body animal's legs, feet, markings (and tail / wings)
 * - tail     – a sea animal with a tail → merperson (fins and tail instead of legs)
 * - tentacles – octopus, squid, jellyfish → tentacles instead of legs
 * - shell    – snail → rises out of its shell
 * - crab     – crab → centaur-style on little crab legs
 */
export type BodyKind = 'legs4' | 'legs2' | 'tail' | 'tentacles' | 'shell' | 'crab';

/** Every built-in animal (a test checks the list is complete). Unknown / free-text animals → legs2. */
export const ANIMAL_BODY: Readonly<Record<string, BodyKind>> = {
  // four legs → centaur
  lion: 'legs4', deer: 'legs4', horse: 'legs4', tiger: 'legs4', wolf: 'legs4', unicorn: 'legs4', fox: 'legs4',
  dog: 'legs4', cat: 'legs4', elephant: 'legs4', giraffe: 'legs4', zebra: 'legs4', rhino: 'legs4', hippo: 'legs4',
  cow: 'legs4', pig: 'legs4', sheep: 'legs4', camel: 'legs4', llama: 'legs4', mammoth: 'legs4', 'polar-bear': 'legs4',
  moose: 'legs4', cheetah: 'legs4', brontosaurus: 'legs4', dragon: 'legs4', crocodile: 'legs4', lizard: 'legs4',
  turtle: 'legs4', hedgehog: 'legs4',
  // stands up → upright hero
  bear: 'legs2', panda: 'legs2', koala: 'legs2', raccoon: 'legs2', squirrel: 'legs2', mouse: 'legs2', hamster: 'legs2',
  rabbit: 'legs2', kangaroo: 'legs2', monkey: 'legs2', gorilla: 'legs2', beaver: 'legs2', otter: 'legs2', frog: 'legs2',
  sloth: 'legs2', eagle: 'legs2', parrot: 'legs2', owl: 'legs2', penguin: 'legs2', flamingo: 'legs2', peacock: 'legs2',
  rooster: 'legs2', duck: 'legs2', swan: 'legs2', dinosaur: 'legs2', bee: 'legs2', ladybug: 'legs2', butterfly: 'legs2',
  bat: 'legs2',
  // the sea
  shark: 'tail', dolphin: 'tail', whale: 'tail', seal: 'tail',
  octopus: 'tentacles', squid: 'tentacles', jellyfish: 'tentacles',
  snail: 'shell',
  crab: 'crab',
};

/** Animals with wings (by id) – the wings stay on the hero whichever part they give. */
export const WINGED_IDS: ReadonlySet<string> = new Set([
  'eagle', 'parrot', 'owl', 'dragon', 'bee', 'butterfly', 'bat', 'peacock', 'flamingo', 'ladybug', 'duck', 'swan', 'rooster',
]);

/**
 * What makes an upright hero's BODY animal recognizable (legs, feet, tail, belly, wings…). Without it the model draws
 * the head animal with a plain body (a lion+kangaroo came out as just a lion). A test checks every legs2 animal has one.
 */
export const UPRIGHT_BODY_TRAITS: Readonly<Record<string, string>> = {
  bear: 'a big round furry bear belly, thick bear legs and huge padded bear paws as feet',
  panda: 'a round black-and-white panda body with a white belly, short black panda legs and fluffy black panda paws as feet',
  koala: 'a chubby grey koala body, fluffy grey fur and soft koala paws as feet',
  raccoon: 'a grey raccoon body and a big fluffy ringed black-and-grey raccoon tail',
  squirrel: 'a small reddish-brown squirrel body and a huge bushy curled squirrel tail',
  mouse: 'a small grey mouse body, little pink mouse feet and a long thin pink mouse tail',
  hamster: 'a round fluffy golden hamster body and tiny pink hamster feet',
  rabbit: 'a fluffy rabbit body, long rabbit feet and a round cotton-ball rabbit tail',
  kangaroo: 'big powerful kangaroo hind legs with long kangaroo feet, a kangaroo pouch on the belly and a thick long kangaroo tail',
  monkey: 'a brown monkey body, monkey feet that can grab, and a long curly monkey tail',
  gorilla: 'a huge broad black gorilla body with a silver back and short strong gorilla legs',
  beaver: 'a brown beaver body, webbed beaver feet and a big flat paddle-shaped beaver tail',
  otter: 'a sleek brown otter body, webbed otter feet and a long thick otter tail',
  frog: 'a green frog body with a pale belly and long bent frog legs with big webbed frog feet',
  sloth: 'a shaggy brown sloth body with long sloth limbs and long curved sloth claws',
  eagle: 'a feathered brown eagle body, yellow eagle legs with big talons and white eagle tail feathers',
  parrot: 'a bright feathered parrot body, grey parrot feet and long colorful parrot tail feathers',
  owl: 'a round fluffy feathered owl body, feathery owl legs with little talons',
  penguin: 'a round black-and-white penguin body with a white belly and orange webbed penguin feet',
  flamingo: 'a pink feathered flamingo body and very long thin pink flamingo legs',
  peacock: 'a blue feathered peacock body and a huge open fan of shimmering peacock tail feathers',
  rooster: 'a feathered rooster body, yellow rooster legs and a tall arched tail of shiny rooster feathers',
  duck: 'a feathered duck body and orange webbed duck feet',
  swan: 'a white feathered swan body and black webbed swan feet',
  dinosaur: 'big powerful green T-rex legs with three-toed dinosaur feet and a long thick dinosaur tail',
  bee: 'a round striped yellow-and-black bee body with a fuzzy bee belly and thin bee legs',
  ladybug: 'a round red ladybug shell with black spots on the back and little black ladybug legs',
  butterfly: 'a slim butterfly body with thin butterfly legs',
  bat: 'a furry dark bat body and little clawed bat feet',
};

export const bodyKindOf = (animal: AnimalChoice): BodyKind => ANIMAL_BODY[animal.id] ?? 'legs2';

/**
 * The anatomy sentence of the CharacterBible. `head` gives the head, face and arms; `body` gives the rest,
 * in the body plan that fits it (see BodyKind).
 */
export function bodyPlanSentence(headAnimal: AnimalChoice, head: string, bodyAnimal: AnimalChoice, body: string): string {
  const headWings = WINGED_IDS.has(headAnimal.id);
  const bodyWings = WINGED_IDS.has(bodyAnimal.id);
  const end = `The ${head} face is friendly and expressive, and the creature keeps exactly the same body plan in every scene.`;
  // Image models drop a limb now and then (one arm, three legs – Dec 2026): say the count out loud.
  const count = (limbs: string, wings: boolean) =>
    ` Limb count: exactly two arms${limbs}${wings ? ' and two wings' : ''} – all clearly visible, none missing.`;
  switch (bodyKindOf(bodyAnimal)) {
    case 'legs4': {
      const wings = headWings ? ', big colorful wings' : '';
      const backWings = bodyWings && !headWings ? `, with the big wings of the ${body} on its back` : '';
      return `A heroic hybrid with the head, arms${wings} and upper torso of a ${head}, joined centaur-style onto the athletic four-legged lower body of a ${body}${backWings}.${count(', exactly four legs (two front legs and two back legs)', headWings || bodyWings)} ${end}`;
    }
    case 'crab':
      return `A heroic hybrid with the head, arms and upper torso of a ${head}, joined centaur-style onto the round shell and six little scuttling legs of a ${body}.${count(' and six crab legs', false)} ${end}`;
    case 'tail':
      return `A heroic hybrid like a merperson: the head, arms${headWings ? ', big colorful wings' : ''} and upper torso of a ${head}, flowing into the long sleek tail and fins of a ${body} instead of legs, so it swims through water and floats through the air.${count('', headWings)} ${end}`;
    case 'tentacles':
      return `A heroic hybrid with the head, arms${headWings ? ', big colorful wings' : ''} and upper torso of a ${head}, standing on the wiggly tentacles of a ${body} instead of legs.${count('', headWings)} ${end}`;
    case 'shell':
      return `A heroic hybrid with the head, arms${headWings ? ', big colorful wings' : ''} and upper torso of a ${head}, rising out of the soft body and big spiral shell of a ${body}, gliding along instead of walking.${count('', headWings)} ${end}`;
    case 'legs2': {
      const wings = headWings || bodyWings ? `, with big colorful ${bodyWings ? `${body} ` : ''}wings on the back` : '';
      const traits = UPRIGHT_BODY_TRAITS[bodyAnimal.id] ?? `the body, legs, feet and markings of a ${body}`;
      return `A heroic hybrid that stands upright on two legs like a superhero, clearly half ${head} and half ${body}: the head, face and arms of a ${head}, and below the shoulders ${traits}${wings}.${count(', exactly two legs', headWings || bodyWings)} ${end}`;
    }
  }
}

/** The simple body groups the hero poses are written for. */
export type PoseBody = 'legs4' | 'legs2' | 'float';

export const poseBodyOf = (kind: BodyKind): PoseBody =>
  kind === 'legs4' || kind === 'crab' ? 'legs4' : kind === 'legs2' ? 'legs2' : 'float';
