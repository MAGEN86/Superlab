import { ARENAS, CUSTOM_ARENA, STORY_TONES } from '../../data/adventureOptions';
import { POWERS } from '../../data/options';
import type { Lang } from '../../i18n';
import type { Hero, StorySettings, StoryTone } from '../../types/hero';
import type { SceneSpec } from '../promptBuilder';
import { softenText } from '../safety';
import type { StoryBeat } from './sceneImage';
import { STORY_WORDS_EN } from './storyTextsEn';

/**
 * Mock Mode story writer: warm, funny Hebrew stories (ages 4–9) that use the exact hero name,
 * animals and powers the child chose. Each page also gets an English scene for the illustrator.
 */

export interface StoryPlanPage {
  beat: StoryBeat;
  text: string;
  scene: SceneSpec;
}

export interface StoryPlan {
  title: string;
  pages: StoryPlanPage[];
  villainEmoji: string;
  powerEmoji: string;
  /** The read-aloud niqqud of the title and end page (`Story.speech`), kept so a resumed book has it too. */
  speech?: Record<string, string>;
}

const POWER_ACTIONS: Record<string, { he: string; en: string }> = {
  'תעופה': { he: 'הוא פרש כנפיים ונסק לשמיים בסיבוב מסחרר!', en: 'soaring into the sky in a happy loop' },
  'לייזר מהעיניים': { he: 'קרני לייזר צבעוניות יצאו מהעיניים שלו וציירו קשת ענקית בשמיים!', en: 'shooting harmless rainbow laser beams from the eyes' },
  'סופר חוזק': { he: 'הוא הרים את כל הבלגן באצבע אחת, וסידר הכול בשנייה!', en: 'lifting a huge pile of stuff with one finger' },
  'בלתי נראה': { he: 'הוא נעלם – פוף! – והופיע פתאום מאחורי הנבל: "בּוּ! תפסתי אותך!"', en: 'popping out of invisibility with a playful surprise' },
  'שליטה באש ומים': { he: 'הוא סובב מערבולת של אש ומים, והן יצרו יחד ענן נוצץ וורוד!', en: 'swirling a sparkly whirlpool of fire and water magic' },
  'מהירות על': { he: 'הוא רץ סביב כולם כל כך מהר, שכולם התגלגלו מצחוק מהרוח!', en: 'zooming around in a blur with lightning trails' },
  'ריקוד מהפנט': { he: 'הוא התחיל לרקוד ריקוד מהפנט, ותוך שנייה כולם רקדו איתו!', en: 'doing a hypnotizing dance that makes everyone dance along' },
  'קרח ושלג': { he: 'הוא נשף נשיפה קרירה, וכל הבלגן הפך לפסלי שלג מצחיקים!', en: 'blowing a sparkly cloud of snow that turns the mess into funny snowmen' },
  'שיגור': { he: 'פוף! הוא נעלם ממקום אחד והופיע בדיוק איפה שצריך!', en: 'teleporting in a pop of colorful sparkles' },
  'מגן כוח': { he: 'הוא פתח בועת מגן זוהרת, וכל מה שעף עליה קפץ חזרה כמו כדור!', en: 'holding up a glowing bubble shield as soft balls bounce off it' },
  'גדל וקטן': { he: 'הוא גדל להיות ענק – ואז התכווץ לגודל של נמלה, וכולם צחקו!', en: 'growing giant with a big friendly grin' },
  'מדבר עם חיות': { he: 'הוא קרא לכל החיות, וכולן באו לעזור ביחד!', en: 'calling a happy crowd of animals to help' },
  'קפיצת על': { he: 'הוא קפץ קפיצה כל כך גבוהה, שהגיע עד העננים!', en: 'making a huge happy jump up to the clouds' },
  'פרחים וצמחים': { he: 'הוא נגע באדמה, ופרחים ענקיים צמחו וסידרו הכול מחדש!', en: 'making giant colorful flowers and vines grow by magic' },
  'שליטה במזג האוויר': { he: 'הוא הניף יד, ורוח נעימה וקשת ענקית הופיעו בשמיים!', en: 'summoning a giant rainbow and a gentle breeze' },
  'גוף גמיש': { he: 'הידיים שלו נמתחו ונמתחו, עד שהגיעו לכל מקום!', en: 'stretching super long rubbery arms to grab everything' },
  'ריפוי': { he: 'נצנוצי ריפוי ורודים יצאו ממנו, וכולם הרגישו מיד טוב יותר!', en: 'spreading pink healing sparkles that make everyone smile' },
  'כוח מגנט': { he: 'הוא הפעיל כוח מגנט, וכל החלקים המפוזרים עפו אליו בבת אחת!', en: 'pulling scattered things together with a friendly magnet power' },
  'שירת קסם': { he: 'הוא שר שיר קסום, ותווים זוהרים ריחפו באוויר והרגיעו את כולם!', en: 'singing a magic song with glowing music notes floating around' },
};

const stripEmoji = (text: string) => text.replace(/\p{Extended_Pictographic}|️/gu, '').trim();

/** Everything a demo story says, in one language (Hebrew here, English in storyTextsEn.ts). */
export interface StoryWords {
  intro: Record<StoryTone, (n: string, a: string, b: string, place: string) => string>;
  challenge: Record<StoryTone, (n: string, v: string) => string>;
  try: Record<StoryTone, (n: string) => string>;
  ending: Record<StoryTone, (n: string) => string>;
  titles: Record<StoryTone, (n: string) => string>;
  explore: (n: string, place: string, a: string, b: string) => string;
  helper: (n: string) => string;
  twist: (n: string, v: string) => string;
  teamwork: (n: string) => string;
  party: (v: string) => string;
  /** 3-page books meet the villain on the power page. */
  powerLead: (v: string) => string;
  power: (n: string, action: string) => string;
  /** What the first power does (by its Hebrew label); undefined = the child's own power. */
  powerAction: (labelHe: string) => string | undefined;
  ownPower: (power: string) => string;
  secretPower: string;
  /** "in the future city" – a preset place inside a sentence. */
  place: (arenaId: string) => string;
  /** The child's own place inside a sentence. */
  customPlace: (place: string) => string;
  defaultPlace: string;
  /** The place's default villain (a preset place), or one for the child's own place. */
  villain: (arenaId: string) => string;
  customPlaceVillain: string;
  /** Names in the language: an animal, the hero's first power. */
  animal: (hero: Hero, index: 0 | 1) => string;
  /** A villain the child picked or typed, as the story says it. */
  villainName: (villain: string) => string;
}

const HE_WORDS: StoryWords = {
  intro: {} as StoryWords['intro'],
  challenge: {} as StoryWords['challenge'],
  try: {} as StoryWords['try'],
  ending: {} as StoryWords['ending'],
  titles: {} as StoryWords['titles'],
  explore: (n, place, a, b) =>
    `${n} יצא לסיבוב ${place}. הוא הריח, הקשיב והסתכל לכל הכיוונים – הכנפיים, הזנב והרגליים של ה${a} וה${b} עזרו לו לגלות דברים מדהימים.`,
  helper: (n) => `בדרך ${n} פגש חבר קטן וחמוד שאיבד את הכדור שלו. "אני אעזור לך!" אמר ${n}, ותוך רגע הכדור חזר. החבר החדש קפץ משמחה.`,
  twist: (n, v) => `אבל ${v} לא ויתר! הוא ניסה תעלול חדש ומצחיק, ועשה בלגן גדול עוד יותר. ${n} גירד בראש: "הממ... צריך תוכנית חכמה."`,
  teamwork: (n) => `החבר הקטן לחש ל${n} רעיון מבריק. "ביחד אנחנו חזקים יותר!" הם אמרו, ונתנו כיף ענק.`,
  party: (v) => `${v} צחק ואמר: "סליחה על הבלגן, רק רציתי חברים!" אז כולם עשו מסיבה עם בלונים, עוגה וריקודים.`,
  powerLead: (v) => `פתאום הופיע ${v}! `,
  power: (n, action) => `אז ${n} נזכר בכוח-העל שלו. ${action}`,
  powerAction: (labelHe) => POWER_ACTIONS[labelHe]?.he,
  ownPower: (power) => `הוא השתמש בכוח-העל המיוחד שלו – ${power}! ✨`,
  secretPower: 'הוא השתמש בכוח-העל הסודי שלו: לב אמיץ וחיוך ענק!',
  place: (arenaId) => ARENAS.find((a) => a.id === arenaId)?.placeHe ?? '',
  customPlace: (place) => `ב${place.replace(/^ב/, '')}`,
  defaultPlace: 'ארץ הקסמים',
  villain: (arenaId) => ARENAS.find((a) => a.id === arenaId)?.villainHe ?? '',
  customPlaceVillain: 'שובב קטן שבלבל את כולם',
  animal: (hero, index) => hero.animals[index].nameHe,
  villainName: (villain) => villain,
};

const WORDS: Record<Lang, StoryWords> = { he: HE_WORDS, en: STORY_WORDS_EN };

function arenaInfo(settings: StorySettings, words: StoryWords) {
  const preset = ARENAS.find((a) => a.id === settings.arena);
  if (preset) return { ...preset, place: words.place(preset.id), villain: words.villain(preset.id) };
  const custom = stripEmoji(softenText(settings.customArena ?? '')) || words.defaultPlace;
  return {
    place: words.customPlace(custom),
    settingEn: CUSTOM_ARENA.settingEn,
    villain: words.customPlaceVillain,
    villainEn: CUSTOM_ARENA.villainEn,
    villainEmoji: CUSTOM_ARENA.villainEmoji,
  };
}

export function beatsFor(count: number): StoryBeat[] {
  if (count <= 3) return ['intro', 'power', 'ending'];
  if (count === 4) return ['intro', 'challenge', 'power', 'ending'];
  if (count <= 5) return ['intro', 'challenge', 'try', 'power', 'ending'];
  return ['intro', 'explore', 'helper', 'challenge', 'try', 'twist', 'teamwork', 'power', 'party', 'ending'];
}

const INTRO: Record<StoryTone, (n: string, a: string, b: string, place: string) => string> = {
  funny: (n, a, b, place) => `יום אחד ${place}, ${n} – חצי ${a} וחצי ${b} – התעורר עם שיהוקים של גיבור-על. "היק! היום יהיה יום מיוחד!" הוא צחק.`,
  adventurous: (n, a, b, place) => `${place}, הרחק הרחק מכאן, חי גיבור-על אמיץ בשם ${n}. יש לו לב של ${a} ורגליים של ${b}, והוא תמיד מוכן להרפתקה!`,
  bedtime: (n, a, b, place) => `${place}, כשהשמש התחילה לשקוע לאט לאט, ${n} – החבר הכי טוב של כולם, חצי ${a} וחצי ${b} – ישב ונשם עמוק. היה יום רגוע ונעים.`,
  magical: (n, a, b, place) => `${place} נפל פתאום גשם של נצנצים, ומכל טיפה צמח פרח זוהר. ${n} – חצי ${a} וחצי ${b} – פקח עיניים גדולות: "וואו, היום הכול קסום!"`,
  mystery: (n, a, b, place) => `${place} קרה דבר מוזר: כל הכובעים נעלמו בלילה! ${n} – חצי ${a} וחצי ${b} – הוציא זכוכית מגדלת. "יש לנו תעלומה לפתור!"`,
  friendship: (n, a, b, place) => `${place} גר ${n}, חצי ${a} וחצי ${b}. יש לו כוחות-על מדהימים, אבל הדבר שהוא הכי אוהב זה לעזור לחברים שלו.`,
};

const CHALLENGE: Record<StoryTone, (n: string, v: string) => string> = {
  funny: (n, v) => `פתאום – בום! הופיע ${v}! כולם הסתכלו על ${n}. "אל דאגה," הוא אמר וסידר את הגלימה, "אני כבר מטפל בזה!"`,
  adventurous: (n, v) => `אבל אז נשמע רעש גדול: הופיע ${v}! ${n} הידק את החגורה ואמר: "זו משימה בשבילי!"`,
  bedtime: (n, v) => `ואז, בשקט בשקט, הגיע ${v}. "אוי," לחש ${n}, "בוא נראה איך אפשר לעזור."`,
  magical: (n, v) => `אבל אז הופיע ${v}, והקסם התחיל להשתבש: פרחים התחילו לפהק ועננים התהפכו! "הקסם צריך עזרה," אמר ${n}.`,
  mystery: (n, v) => `${n} עקב אחרי עקבות קטנות ונוצצות... והן הובילו בדיוק אל ${v}! "אהה!" אמר ${n}, "הנה רמז ראשון."`,
  friendship: (n, v) => `יום אחד הוא פגש את ${v}. כולם ברחו ממנו, אבל ${n} שם לב שהוא בכלל עצוב ובודד.`,
};

const TRY: Record<StoryTone, (n: string) => string> = {
  funny: (n) => `${n} ניסה לעצור אותו עם תנועת קרטה מגניבה, אבל החליק על קליפת בננה – בּוּם! כולם צחקו, וגם ${n} צחק הכי חזק.`,
  adventurous: (n) => `${n} ניסה פעם אחת ועוד פעם, אבל זה לא הצליח. "גיבורים אמיתיים לא מוותרים!" אמר ונשם עמוק.`,
  bedtime: (n) => `${n} ניסה לדבר בעדינות, אבל כולם היו עייפים ומבולבלים. "צריך רעיון קטן ורך," חשב ${n}.`,
  magical: (n) => `${n} אמר מילת קסם – אבל במקום קשת יצאו ממנו בועות סבון בצורת ברווזים! כולם צחקו. "אוקיי, ננסה שוב," חייך ${n}.`,
  mystery: (n) => `${n} חיפש מתחת לשיחים, מאחורי העננים ואפילו בתוך גרב ישנה – אבל הכובעים לא היו שם. "בלש טוב לא מוותר!"`,
  friendship: (n) => `${n} ניסה לדבר איתו, אבל הוא התבייש והסתתר. "לפעמים צריך קצת סבלנות כדי להכיר חבר חדש," חשב ${n}.`,
};

const ENDING: Record<StoryTone, (n: string) => string> = {
  funny: (n) => `הנבל הבין שהרבה יותר כיף להיות חברים, וכולם עשו מסיבת ריקודים ענקית. ${n} רקד הכי מצחיק! הסוף! 🎉`,
  adventurous: (n) => `המשימה הצליחה! כולם הריעו ל${n}, והוא כבר הסתכל לאופק וחיכה להרפתקה הבאה. 🚀`,
  bedtime: (n) => `כשהכול נרגע, ${n} חזר הביתה, התכרבל בגלימה הרכה ועצם עיניים. לילה טוב, גיבור קטן. 🌙`,
  magical: (n) => `הקסם חזר להיות שמח ונוצץ, וכל השמיים התמלאו בזיקוקי צבעים. ${n} שלח נשיקה לירח: "תודה, קסם!" ✨`,
  mystery: (n) => `התעלומה נפתרה! הנבל רק רצה לבנות מגדל כובעים מצחיק. כולם קיבלו את הכובעים בחזרה, ו${n} קיבל מדליית בלש. 🔍`,
  friendship: (n) => `מאותו יום, הנבל כבר לא היה נבל – הוא היה החבר הכי טוב של ${n}. כי חבר אמיתי הוא הכוח הכי חזק שיש. 💞`,
};

const TITLES: Record<StoryTone, (n: string) => string> = {
  funny: (n) => `${n} והיום הכי מצחיק בעולם`,
  adventurous: (n) => `ההרפתקה הגדולה של ${n}`,
  bedtime: (n) => `לילה טוב, ${n}`,
  magical: (n) => `${n} ויום הקסמים`,
  mystery: (n) => `${n} והתעלומה הגדולה`,
  friendship: (n) => `${n} והחבר החדש`,
};

const ENDING_SCENE: Record<StoryTone, string> = {
  funny: 'dancing at a joyful party with new friends and confetti',
  adventurous: 'celebrating victory while cheering friends wave',
  bedtime: 'cuddled up asleep in a soft cape under twinkling stars',
  magical: 'smiling under a sky full of colorful magic fireworks',
  mystery: 'proudly wearing a shiny detective medal next to a tall tower of hats',
  friendship: 'hugging a new best friend with little hearts floating around',
};

HE_WORDS.intro = INTRO;
HE_WORDS.challenge = CHALLENGE;
HE_WORDS.try = TRY;
HE_WORDS.ending = ENDING;
HE_WORDS.titles = TITLES;

export function mockStoryPlan(hero: Hero, settings: StorySettings, lang: Lang = 'he'): StoryPlan {
  const words = WORDS[lang];
  const tone = settings.tone;
  const arena = arenaInfo(settings, words);
  const toneInfo = STORY_TONES.find((t) => t.id === tone)!;
  const customVillain = stripEmoji(softenText(words.villainName(settings.villain ?? '')));
  const villainText = customVillain || arena.villain;
  const villainEn = customVillain ? 'goofy cartoon troublemaker' : arena.villainEn;

  const firstPower = hero.powers[0];
  const presetAction = firstPower ? words.powerAction(firstPower) : undefined;
  const power = {
    text: presetAction ?? (firstPower ? words.ownPower(firstPower) : words.secretPower),
    en: (firstPower && POWER_ACTIONS[firstPower]?.en) || 'using a glowing secret super-power',
  };
  const powerEmoji = POWERS.find((p) => p.labelHe === firstPower)?.emoji ?? '✨';

  const [a, b] = [words.animal(hero, 0), words.animal(hero, 1)];
  const n = hero.name;
  const base = { setting: arena.settingEn, mood: toneInfo.moodEn };

  const pageFor = (beat: StoryBeat): StoryPlanPage => {
    switch (beat) {
      case 'intro':
        return { beat, text: words.intro[tone](n, a, b, arena.place), scene: { ...base, action: 'standing proudly and waving hello' } };
      case 'challenge':
        return { beat, text: words.challenge[tone](n, villainText), scene: { ...base, action: `looking surprised as a ${villainEn} appears` } };
      case 'try':
        return { beat, text: words.try[tone](n), scene: { ...base, action: 'slipping on a banana peel in a funny slapstick moment' } };
      case 'explore':
        return {
          beat,
          text: words.explore(n, arena.place, a, b),
          scene: { ...base, action: 'exploring curiously with a big smile, looking around' },
        };
      case 'helper':
        return {
          beat,
          text: words.helper(n),
          scene: { ...base, action: 'kindly helping a tiny cute friend find a lost ball' },
        };
      case 'twist':
        return {
          beat,
          text: words.twist(n, villainText),
          scene: { ...base, action: `scratching his head thoughtfully while a ${villainEn} makes a silly mess` },
        };
      case 'teamwork':
        return {
          beat,
          text: words.teamwork(n),
          scene: { ...base, action: 'giving a high five to a tiny cute friend, planning together' },
        };
      case 'party':
        return {
          beat,
          text: words.party(villainText),
          scene: { ...base, action: `celebrating at a colorful party with balloons and the now-friendly ${villainEn}` },
        };
      case 'power': {
        const lead = settings.pageCount === 3 ? words.powerLead(villainText) : '';
        return {
          beat,
          text: `${lead}${words.power(n, power.text)}`,
          scene: { ...base, action: `${power.en}, cheerfully outsmarting a ${villainEn}` },
        };
      }
      case 'ending':
      default:
        return { beat: 'ending', text: words.ending[tone](n), scene: { ...base, action: ENDING_SCENE[tone] } };
    }
  };

  return {
    title: words.titles[tone](n),
    pages: beatsFor(settings.pageCount).map(pageFor),
    villainEmoji: customVillain ? CUSTOM_ARENA.villainEmoji : arena.villainEmoji,
    powerEmoji,
  };
}
