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

/** Body animals whose tail is part of the look (an upright hero keeps it). */
const TAILED_IDS: ReadonlySet<string> = new Set([
  'kangaroo', 'monkey', 'squirrel', 'beaver', 'raccoon', 'otter', 'dinosaur', 'peacock', 'rooster', 'mouse',
]);

export const bodyKindOf = (animal: AnimalChoice): BodyKind => ANIMAL_BODY[animal.id] ?? 'legs2';

/**
 * The anatomy sentence of the CharacterBible. `head` gives the head, face and arms; `body` gives the rest,
 * in the body plan that fits it (see BodyKind).
 */
export function bodyPlanSentence(headAnimal: AnimalChoice, head: string, bodyAnimal: AnimalChoice, body: string): string {
  const headWings = WINGED_IDS.has(headAnimal.id);
  const bodyWings = WINGED_IDS.has(bodyAnimal.id);
  const end = `The ${head} face is friendly and expressive, and the creature keeps exactly the same body plan in every scene.`;
  switch (bodyKindOf(bodyAnimal)) {
    case 'legs4': {
      const wings = headWings ? ', big colorful wings' : '';
      const backWings = bodyWings && !headWings ? `, with the big wings of the ${body} on its back` : '';
      return `A heroic cartoon hybrid with the head, arms${wings} and upper torso of a ${head}, joined centaur-style onto the athletic four-legged lower body of a ${body}${backWings}. ${end}`;
    }
    case 'crab':
      return `A heroic cartoon hybrid with the head, arms and upper torso of a ${head}, joined centaur-style onto the round shell and six little scuttling legs of a ${body}. ${end}`;
    case 'tail':
      return `A heroic cartoon hybrid like a merperson: the head, arms${headWings ? ', big colorful wings' : ''} and upper torso of a ${head}, flowing into the long sleek tail and fins of a ${body} instead of legs, so it swims through water and floats through the air. ${end}`;
    case 'tentacles':
      return `A heroic cartoon hybrid with the head, arms${headWings ? ', big colorful wings' : ''} and upper torso of a ${head}, standing on the wiggly tentacles of a ${body} instead of legs. ${end}`;
    case 'shell':
      return `A heroic cartoon hybrid with the head, arms${headWings ? ', big colorful wings' : ''} and upper torso of a ${head}, rising out of the soft body and big spiral shell of a ${body}, gliding along instead of walking. ${end}`;
    case 'legs2': {
      const wings = headWings || bodyWings ? `, with big colorful ${bodyWings ? `${body} ` : ''}wings on the back` : '';
      const tail = TAILED_IDS.has(bodyAnimal.id) ? ', tail' : '';
      return `A heroic cartoon hybrid that stands upright on two legs like a superhero: the head, face and arms of a ${head}, and the body, legs, feet${tail} and markings of a ${body}${wings}. ${end}`;
    }
  }
}

/** The simple body groups the hero poses are written for. */
export type PoseBody = 'legs4' | 'legs2' | 'float';

export const poseBodyOf = (kind: BodyKind): PoseBody =>
  kind === 'legs4' || kind === 'crab' ? 'legs4' : kind === 'legs2' ? 'legs2' : 'float';
