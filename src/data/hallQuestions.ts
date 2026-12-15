/**
 * ⚔️ The hall duels' battle questions (the owner's list: 20 proposed, minus "friends", "guard a baby animal" and
 * "bedtime hug"). The server draws one per duel by id (api/lab.ts HALL_QUESTIONS – a test keeps them equal); the
 * words are in i18n (`duel.q.<id>`).
 */
export const HALL_QUESTIONS = [
  { id: 'battle', emoji: '💥' },
  { id: 'fast', emoji: '⚡' },
  { id: 'strong', emoji: '💪' },
  { id: 'jump', emoji: '🦘' },
  { id: 'city', emoji: '🛡️' },
  { id: 'underwater', emoji: '🌊' },
  { id: 'space', emoji: '🚀' },
  { id: 'volcano', emoji: '🌋' },
  { id: 'arctic', emoji: '❄️' },
  { id: 'jungle', emoji: '🌳' },
  { id: 'funny', emoji: '😂' },
  { id: 'outfit', emoji: '🎨' },
  { id: 'smart', emoji: '🧠' },
  { id: 'hide', emoji: '🕵️' },
  { id: 'dance', emoji: '🎉' },
  { id: 'pizza', emoji: '🍕' },
  { id: 'special', emoji: '🌟' },
] as const;

export type HallQuestionId = (typeof HALL_QUESTIONS)[number]['id'];

export const hallQuestion = (id: string) => HALL_QUESTIONS.find((q) => q.id === id) ?? HALL_QUESTIONS[0];

/**
 * 🦉 What פרופסור ינשופי reads: the Hebrew questions WITH niqqud, so the voice says every word right. Read aloud only –
 * the screen shows the plain words (i18n `duel.q.*`; a test checks the letters are the same).
 */
export const HALL_QUESTION_SPEECH_HE: Record<HallQuestionId, string> = {
  battle: 'מִי יְנַצֵּחַ בַּקְּרָב?',
  fast: 'מִי הֲכִי מָהִיר?',
  strong: 'מִי הֲכִי חָזָק?',
  jump: 'מִי קוֹפֵץ הֲכִי גָּבוֹהַּ?',
  city: 'מִי יַצִּיל אֶת הָעִיר?',
  underwater: 'מִי יְנַצֵּחַ בַּקְּרָב מִתַּחַת לַמַּיִם?',
  space: 'מִי יְנַצֵּחַ בַּקְּרָב בֶּחָלָל?',
  volcano: 'מִי יַעֲבוֹר רִאשׁוֹן אֶת הַר הַגַּעַשׁ?',
  arctic: 'מִי יִשְׂרוֹד הֲכִי טוֹב בַּקּוֹטֶב הַצְּפוֹנִי?',
  jungle: 'מִי יִמְצָא רִאשׁוֹן אֶת הָאוֹצָר בַּג׳וּנְגֶל?',
  funny: 'מִי יוֹתֵר מַצְחִיק?',
  outfit: 'לְמִי יֵשׁ אֶת הַתִּלְבּוֹשֶׁת הֲכִי מַגְנִיבָה?',
  smart: 'מִי הֲכִי חָכָם?',
  hide: 'מִי הֲכִי טוֹב בְּמַחְבּוֹאִים?',
  dance: 'מִי יִרְקוֹד הֲכִי טוֹב בַּמְּסִיבָּה?',
  pizza: 'מִי יֹאכַל הֲכִי הַרְבֵּה פִּיצָה?',
  special: 'מִי הַגִּיבּוֹר הֲכִי מְיוּחָד?',
};
