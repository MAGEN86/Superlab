import { animalName, heroItemName, villainName } from '../../i18n/options';
import { withArticle } from './heroTexts';
import type { StoryWords } from './storyTexts';

/** Demo stories in English (heroes' books made in the English app) – the same story beats as the Hebrew ones. */

/** What the first power does, by its Hebrew label (what the hero keeps). */
const POWER_ACTIONS_EN: Record<string, string> = {
  'תעופה': 'The hero spread out wide and zoomed into the sky in a dizzy loop!',
  'לייזר מהעיניים': 'Colorful laser beams came out of the hero’s eyes and painted a giant rainbow in the sky!',
  'סופר חוזק': 'The hero lifted the whole mess with one finger and tidied everything up in a second!',
  'בלתי נראה': 'The hero vanished – poof! – and popped up right behind the villain: "Boo! Got you!"',
  'שליטה באש ומים': 'The hero spun a whirlpool of fire and water, and together they made a sparkly pink cloud!',
  'מהירות על': 'The hero ran around everyone so fast that they all rolled over laughing in the wind!',
  'ריקוד מהפנט': 'The hero started a hypnotizing dance, and in a second everyone was dancing too!',
  'קרח ושלג': 'The hero blew a chilly breath, and the whole mess turned into funny snowmen!',
  'שיגור': 'Poof! The hero vanished from one place and appeared exactly where needed!',
  'מגן כוח': 'The hero opened a glowing bubble shield, and everything that flew at it bounced back like a ball!',
  'גדל וקטן': 'The hero grew as big as a giant – then shrank to the size of an ant, and everyone laughed!',
  'מדבר עם חיות': 'The hero called all the animals, and they all came to help together!',
  'קפיצת על': 'The hero jumped so high that they reached the clouds!',
  'פרחים וצמחים': 'The hero touched the ground, and giant flowers grew and put everything back in place!',
  'שליטה במזג האוויר': 'The hero waved a hand, and a gentle breeze and a giant rainbow appeared in the sky!',
  'גוף גמיש': 'The hero’s arms stretched and stretched until they reached everywhere!',
  'ריפוי': 'Pink healing sparkles came out of the hero, and everyone felt better right away!',
  'כוח מגנט': 'The hero switched on a magnet power, and all the scattered pieces flew back at once!',
  'שירת קסם': 'The hero sang a magic song, and glowing music notes floated in the air and calmed everyone down!',
};

const PLACES_EN: Record<string, { place: string; villain: string }> = {
  'future-city': { place: 'in the future city', villain: 'a confused robot who stole all the ice cream in town' },
  'magic-jungle': { place: 'in the magic jungle', villain: 'a giant naughty monkey who hid all the bananas' },
  space: { place: 'far away in space', villain: 'a tiny grumpy alien who switched off all the stars' },
  underwater: { place: 'under the sea', villain: 'a grumpy octopus who tied all the seaweed in knots' },
  'candy-land': { place: 'in candy land', villain: 'a giant gummy bear who licked all the candy' },
  'dino-island': { place: 'on dino island', villain: 'a small grumpy T-rex who can’t reach the cookies' },
  'snow-kingdom': { place: 'in the snow kingdom', villain: 'a mischievous snowman throwing snowballs at everyone' },
  'magic-castle': { place: 'in the magic castle', villain: 'a confused wizard who turned all the hats into frogs' },
};

const capital = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

export const STORY_WORDS_EN: StoryWords = {
  intro: {
    funny: (n, a, b, place) => `One day ${place}, ${n} – half ${a} and half ${b} – woke up with superhero hiccups. "Hic! Today will be a special day!" ${n} laughed.`,
    adventurous: (n, a, b, place) => `${capital(place)}, far far away, lived a brave superhero named ${n}, with the heart of ${withArticle(a)} and the legs of ${withArticle(b)} – always ready for an adventure!`,
    bedtime: (n, a, b, place) => `${capital(place)}, as the sun slowly began to set, ${n} – everyone’s best friend, half ${a} and half ${b} – sat down and took a deep breath. It was a calm, cozy day.`,
    magical: (n, a, b, place) => `${capital(place)}, sparkles suddenly fell like rain, and a glowing flower grew from every drop. ${n} – half ${a} and half ${b} – opened wide eyes: "Wow, everything is magic today!"`,
    mystery: (n, a, b, place) => `${capital(place)}, something strange happened: all the hats disappeared in the night! ${n} – half ${a} and half ${b} – took out a magnifying glass. "We have a mystery to solve!"`,
    friendship: (n, a, b, place) => `${capital(place)} lived ${n}, half ${a} and half ${b}. ${n} has amazing superpowers, but loves helping friends most of all.`,
  },
  challenge: {
    funny: (n, v) => `Suddenly – BOOM! Along came ${v}! Everyone looked at ${n}. "Don’t worry," said ${n}, fixing the cape, "I’ll handle this!"`,
    adventurous: (n, v) => `But then there was a big noise: along came ${v}! ${n} tightened the belt and said: "This is a mission for me!"`,
    bedtime: (n, v) => `And then, very quietly, along came ${v}. "Oh," whispered ${n}, "let’s see how we can help."`,
    magical: (n, v) => `But then along came ${v}, and the magic went all wrong: flowers began to yawn and clouds turned upside down! "The magic needs help," said ${n}.`,
    mystery: (n, v) => `${n} followed tiny sparkly footprints... and they led right to ${v}! "Aha!" said ${n}, "here’s the first clue."`,
    friendship: (n, v) => `One day ${n} met ${v}. Everyone ran away, but ${n} noticed that the newcomer was actually sad and lonely.`,
  },
  try: {
    funny: (n) => `${n} tried a cool karate move – but slipped on a banana peel! BOOM! Everyone laughed, and ${n} laughed the loudest.`,
    adventurous: (n) => `${n} tried once and then again, but it didn’t work. "Real heroes never give up!" said ${n}, taking a deep breath.`,
    bedtime: (n) => `${n} tried to talk gently, but everyone was tired and muddled. "We need a small, soft idea," thought ${n}.`,
    magical: (n) => `${n} said a magic word – but instead of a rainbow, out came soap bubbles shaped like ducks! Everyone laughed. "Okay, let’s try again," smiled ${n}.`,
    mystery: (n) => `${n} searched under the bushes, behind the clouds and even inside an old sock – but the hats weren’t there. "A good detective never gives up!"`,
    friendship: (n) => `${n} tried to say hello, but the newcomer was shy and hid. "Sometimes it takes a little patience to make a new friend," thought ${n}.`,
  },
  ending: {
    funny: (n) => `The villain realized it’s much more fun to be friends, and everyone threw a giant dance party. ${n} danced the funniest of all! The end! 🎉`,
    adventurous: (n) => `Mission accomplished! Everyone cheered for ${n}, who was already looking at the horizon, waiting for the next adventure. 🚀`,
    bedtime: (n) => `When everything was calm, ${n} went home, snuggled into the soft cape and closed both eyes. Good night, little hero. 🌙`,
    magical: (n) => `The magic was happy and sparkly again, and the whole sky filled with colorful fireworks. ${n} blew a kiss to the moon: "Thank you, magic!" ✨`,
    mystery: (n) => `Mystery solved! The villain just wanted to build a funny tower of hats. Everyone got their hats back, and ${n} got a detective medal. 🔍`,
    friendship: (n) => `From that day on, the villain wasn’t a villain anymore – but ${n}’s best friend. Because a true friend is the strongest power there is. 💞`,
  },
  titles: {
    funny: (n) => `${n} and the Funniest Day Ever`,
    adventurous: (n) => `${n}’s Great Adventure`,
    bedtime: (n) => `Good Night, ${n}`,
    magical: (n) => `${n} and the Day of Magic`,
    mystery: (n) => `${n} and the Great Mystery`,
    friendship: (n) => `${n} and the New Friend`,
  },
  explore: (n, place, a, b) =>
    `${n} went for a walk ${place}, sniffing, listening and looking everywhere – the wings, tail and legs of the ${a} and the ${b} helped discover amazing things.`,
  helper: (n) => `On the way, ${n} met a cute little friend who had lost a ball. "I’ll help you!" said ${n}, and in a moment the ball was back. The new friend jumped for joy.`,
  twist: (n, v) => `But ${v} didn’t give up! A new silly trick made an even bigger mess. ${n} scratched their head: "Hmm... we need a clever plan."`,
  teamwork: (n) => `The little friend whispered a brilliant idea to ${n}. "Together we’re stronger!" they said, and gave each other a giant high five.`,
  party: (v) => `${capital(v)} laughed and said: "Sorry about the mess, I just wanted friends!" So everyone threw a party with balloons, cake and dancing.`,
  powerLead: (v) => `Suddenly, along came ${v}! `,
  power: (n, action) => `Then ${n} remembered the superpower. ${action}`,
  powerAction: (labelHe) => POWER_ACTIONS_EN[labelHe],
  ownPower: (power) => `The hero used a very special superpower – ${heroItemName(power, 'power', 'en')}! ✨`,
  secretPower: 'The hero used a secret superpower: a brave heart and a giant smile!',
  place: (arenaId) => PLACES_EN[arenaId]?.place ?? 'in a magic land',
  customPlace: (place) => (/^(in|on|at|under|inside)\s/i.test(place) ? place : `in ${place}`),
  defaultPlace: 'the land of magic',
  villain: (arenaId) => PLACES_EN[arenaId]?.villain ?? 'a little troublemaker who mixed everyone up',
  customPlaceVillain: 'a little troublemaker who mixed everyone up',
  animal: (hero, index) => animalName(hero.animals[index], 'en').toLowerCase(),
  villainName: (villain) => villainName(villain, 'en').replace(/^A /, 'a ').replace(/^An /, 'an '),
};
